/**
 * The atlas run: one start image, one clip per verb, tracked in atlas.json.
 *
 * Every cell has an explicit state:
 *   planned   -> nothing sent yet
 *   submitted -> a paid job exists at OpenRouter (job id saved); never submitted again
 *   done      -> clip saved
 *   failed    -> OpenRouter says the job failed, was cancelled or expired, or a submit
 *                ended with no answer (5xx or network) so a job may exist without an id;
 *                only a rerun with --retry-failed submits it again
 *
 * A submit rejected with a 4xx leaves the cell planned (nothing was billed). Any error
 * after submit that is not terminal (timeout, 429, 5xx, network) leaves it submitted, so
 * the next run polls the same job instead of paying for a new one.
 *
 * atlas.json is written after every change, so an interrupted run resumes where it
 * stopped: submitted cells are polled, not resubmitted, and done cells are skipped.
 */

import { copyFile, mkdir, readFile, rename, writeFile } from "node:fs/promises";
import { existsSync } from "node:fs";
import { extname, join } from "node:path";
import {
  MISCHIEF_MODEL,
  MischiefError,
  createBatchGuard,
  createBudget,
  download,
  estimateCostUsd,
  mapWithConcurrency,
  resumableJob,
  shouldStopBatch,
  poll,
  submit,
  type Approval,
  type ClientOptions,
  type Duration,
  type Reservation,
  type Resolution,
  type VideoJob,
} from "../mischief.ts";
import type { Verb } from "./verbs.ts";

export type CellStatus = "planned" | "submitted" | "done" | "failed";

export interface Cell extends Verb {
  status: CellStatus;
  job_id?: string;
  polling_url?: string;
  /** Path of the MP4, relative to the atlas folder. */
  clip?: string;
  cost_usd?: number | null;
  /** True when OpenRouter reported no cost and cost_usd is the price-table estimate. */
  cost_estimated?: boolean;
  wall_time_s?: number;
  error?: string;
}

export interface Manifest {
  model: string;
  /** The start image, copied into the atlas folder. */
  image: string;
  duration: Duration;
  resolution: Resolution;
  /** Sent with every cell. mischief does not promise the same clip for the same seed. */
  seed: number;
  /** Which verb list made this atlas ("scene", "character", or a --verbs file). */
  set?: string;
  /** True when the clips are free offline placeholders, not mischief output. */
  offline: boolean;
  created_at: string;
  cells: Cell[];
}

export interface PlanOptions {
  duration: Duration;
  resolution: Resolution;
  seed: number;
  offline?: boolean;
  set?: string;
}

/** The parts of the mischief client a run needs. Tests and --offline swap these out. */
export interface Engine {
  submit: typeof submit;
  poll: typeof poll;
  download: typeof download;
}

export const mischiefEngine: Engine = { submit, poll, download };

export const MANIFEST = "atlas.json";

/** Creates the atlas folder and its manifest, or loads the existing one so a run can resume. */
export async function openAtlas(dir: string, image: string, verbs: Verb[], opts: PlanOptions): Promise<Manifest> {
  const path = join(dir, MANIFEST);
  if (existsSync(path)) {
    const existing = await loadManifest(dir);
    if (opts.set && existing.set && existing.set !== opts.set) {
      throw new Error(`${dir} was made with the "${existing.set}" verbs, not "${opts.set}". Use --out to start a separate atlas.`);
    }
    // Cells with no clip yet (planned or failed) take the current wording, so a reworded
    // prompt is what a rerun sends. Done and submitted cells keep the prompt they were made with.
    for (const c of existing.cells) {
      const v = verbs.find((x) => x.id === c.id);
      if (v && (c.status === "planned" || c.status === "failed")) Object.assign(c, { verb: v.verb, group: v.group, prompt: v.prompt });
    }
    // New verbs added to the list since the last run join as planned cells.
    for (const v of verbs) {
      if (!existing.cells.some((c) => c.id === v.id)) existing.cells.push({ ...v, status: "planned" });
    }
    return existing;
  }
  assertUniqueIds(verbs);
  await mkdir(join(dir, "clips"), { recursive: true });
  const startImage = `start${extname(image).toLowerCase()}`;
  await copyFile(image, join(dir, startImage));
  const manifest: Manifest = {
    model: MISCHIEF_MODEL,
    image: startImage,
    duration: opts.duration,
    resolution: opts.resolution,
    seed: opts.seed,
    set: opts.set,
    offline: opts.offline ?? false,
    created_at: new Date().toISOString(),
    cells: verbs.map((v) => ({ ...v, status: "planned" })),
  };
  await saveManifest(dir, manifest);
  return manifest;
}

export async function loadManifest(dir: string): Promise<Manifest> {
  return JSON.parse(await readFile(join(dir, MANIFEST), "utf8")) as Manifest;
}

/** Writes atomically (temp file, then rename) so a crash never leaves half a manifest. */
export async function saveManifest(dir: string, manifest: Manifest): Promise<void> {
  const tmp = join(dir, `${MANIFEST}.tmp`);
  await writeFile(tmp, JSON.stringify(manifest, null, 2) + "\n");
  await rename(tmp, join(dir, MANIFEST));
}

/** The cells a run will work on, and what the new submits will cost. Polling a submitted job is free. */
export function pending(manifest: Manifest, opts: { only?: string[]; retryFailed?: boolean } = {}) {
  const cells = manifest.cells.filter((c) => {
    if (opts.only && !opts.only.includes(c.id)) return false;
    return c.status === "planned" || c.status === "submitted" || (opts.retryFailed && c.status === "failed");
  });
  const toSubmit = cells.filter((c) => c.status !== "submitted").length;
  const perClip = estimateCostUsd(manifest.duration, manifest.resolution);
  return { cells, toSubmit, perClip, plannedUsd: round(toSubmit * perClip) };
}

export interface RunOptions {
  engine?: Engine;
  client?: ClientOptions;
  concurrency?: number;
  only?: string[];
  retryFailed?: boolean;
  /** Asked once when the planned spend passes $5. */
  confirm?: (plannedUsd: number) => Promise<boolean> | boolean;
  confirmAboveUsd?: number;
  hardStopUsd?: number;
  onCell?: (cell: Cell, manifest: Manifest) => void;
}

/** Runs every pending cell, three at a time, inside the spend guard. Returns the updated manifest. */
export async function runAtlas(dir: string, manifest: Manifest, opts: RunOptions = {}): Promise<Manifest> {
  const engine = opts.engine ?? mischiefEngine;
  const { cells, plannedUsd, perClip } = pending(manifest, opts);
  const budget = createBudget({
    confirmAboveUsd: opts.confirmAboveUsd ?? 5,
    hardStopUsd: opts.hardStopUsd ?? 20,
    confirm: opts.confirm,
  });
  // Commits the whole batch up front (asks once above $5); close() returns what it did not use.
  const batch = await budget.approve(plannedUsd);
  try {
    return await runCells(dir, manifest, cells, perClip, engine, budget, batch, opts);
  } finally {
    batch.close();
  }
}

async function runCells(
  dir: string,
  manifest: Manifest,
  cells: Cell[],
  perClip: number,
  engine: Engine,
  budget: ReturnType<typeof createBudget>,
  batch: Approval,
  opts: RunOptions,
): Promise<Manifest> {

  // One writer at a time: saves are chained so concurrent cells never interleave writes.
  let saving = Promise.resolve();
  const save = () => (saving = saving.then(() => saveManifest(dir, manifest)));

  // Stops the batch on a bad key or no credit (first error), after 3 submits in a row that
  // failed with a 5xx, network error or 429, or after 5 submits that may have been billed.
  // Cells already in flight finish; the rest stay planned.
  const guard = createBatchGuard();
  let stopCause: unknown;

  await mapWithConcurrency(cells, opts.concurrency ?? 3, async (cell) => {
    if (guard.stopped) return;
    const started = Date.now();
    // A new submit holds its estimate on the budget; resuming a submitted job adds no spend.
    let hold: Reservation | undefined;
    let job: VideoJob;
    if (cell.status !== "submitted") {
      hold = budget.reserve(perClip, batch);
      try {
        job = await engine.submit(
          { image: join(dir, manifest.image), prompt: cell.prompt, duration: manifest.duration, resolution: manifest.resolution, seed: manifest.seed },
          opts.client,
        );
      } catch (err) {
        // A 4xx on submit is not billed: the cell stays planned. A 5xx or network error may
        // have started a job we have no id for, so the cell is failed and only an explicit
        // --retry-failed sends it again.
        const outcome = hold.fail(err);
        if (guard.failed(err)) stopCause ??= err;
        Object.assign(cell, outcome === "not_billed"
          ? { status: "planned", error: message(err) }
          : { status: "failed", error: `${message(err)} (the submit got no answer, so a job may exist: check https://openrouter.ai/activity before --retry-failed)` });
        await save();
        opts.onCell?.(cell, manifest);
        return;
      }
      guard.succeeded();
      Object.assign(cell, { status: "submitted", job_id: job.id, polling_url: job.polling_url, error: undefined });
      await save();
    } else {
      job = { id: cell.job_id!, polling_url: cell.polling_url!, status: "pending" };
    }
    try {
      const done = await engine.poll(job, opts.client);
      const video = await engine.download(done, opts.client);
      const clip = join("clips", `${cell.id}.mp4`);
      await writeFile(join(dir, clip), video);
      const cost = typeof done.usage?.cost === "number" ? done.usage.cost : null;
      hold?.settle(cost);
      Object.assign(cell, { status: "done", clip, cost_usd: cost ?? perClip, cost_estimated: cost === null, wall_time_s: seconds(started), error: undefined });
    } catch (err) {
      hold?.fail(err); // releases only when OpenRouter says the job ended unbilled
      const resumable = resumableJob(err);
      if (resumable && !isTerminal(err)) Object.assign(cell, { job_id: resumable.id, polling_url: resumable.polling_url });
      Object.assign(cell, { status: isTerminal(err) ? "failed" : "submitted", error: message(err), wall_time_s: seconds(started) });
    }
    await save();
    opts.onCell?.(cell, manifest);
  });
  await saving;
  if (guard.stopped) {
    const status = stopCause instanceof MischiefError ? stopCause.status : undefined;
    const why = shouldStopBatch(stopCause)
      ? `OpenRouter refused the submit (${message(stopCause)}). Check the key and credits`
      : `submits kept failing (${message(stopCause)}), so OpenRouter may be down or rate limiting. Check https://openrouter.ai/activity for failed submits that were billed, then run again later`;
    throw new MischiefError(`Stopped: ${why}; the cells not sent are still planned.`, status);
  }
  return manifest;
}

/** True only when OpenRouter says the job is over: failed, cancelled or expired, or its output is gone (410). */
export function isTerminal(err: unknown): boolean {
  if (!(err instanceof MischiefError)) return false;
  if (err.phase === "job") return true;
  const status = err.job?.status;
  if (status === "failed" || status === "cancelled" || status === "expired") return true;
  return err.status === 410;
}

function message(err: unknown): string {
  return err instanceof Error ? err.message : String(err);
}

export function totals(manifest: Manifest) {
  const done = manifest.cells.filter((c) => c.status === "done");
  return {
    done: done.length,
    failed: manifest.cells.filter((c) => c.status === "failed").length,
    waiting: manifest.cells.filter((c) => c.status === "planned" || c.status === "submitted").length,
    costUsd: round(done.reduce((sum, c) => sum + (c.cost_usd ?? 0), 0)),
    wallTimeS: Math.round(done.reduce((sum, c) => sum + (c.wall_time_s ?? 0), 0)),
  };
}

export function assertUniqueIds(verbs: Verb[]): void {
  const seen = new Set<string>();
  for (const v of verbs) {
    if (!/^[a-z0-9-]+$/.test(v.id)) throw new Error(`Verb id "${v.id}" must be lowercase letters, digits and dashes.`);
    if (seen.has(v.id)) throw new Error(`Verb id "${v.id}" appears twice.`);
    if (!v.prompt?.trim()) throw new Error(`Verb "${v.id}" has no prompt; mischief needs one.`);
    seen.add(v.id);
  }
}

function seconds(since: number): number {
  return Math.round((Date.now() - since) / 100) / 10;
}

function round(usd: number): number {
  return Math.round(usd * 10_000) / 10_000;
}
