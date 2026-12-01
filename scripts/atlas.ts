/**
 * Builds a motion atlas: one start image, one mischief clip per verb, then the page,
 * the grid image and a few GIFs.
 *
 *   npm run atlas -- samples/robot.png --set character --dry-run   plan and price, no calls
 *   npm run atlas -- samples/robot.png --set character             all 50 verbs, 5 s at 480p (about $1.25)
 *   npm run atlas -- samples/robot.png --only orbit,melt,sneeze
 *   npm run atlas -- samples/robot.png --offline      free local placeholders, no key needed
 *
 * Rerun the same command to resume: finished cells are skipped and jobs already
 * submitted are polled, never paid for twice. Add --retry-failed to resubmit failures.
 */

import { existsSync } from "node:fs";
import { readdir, readFile } from "node:fs/promises";
import { basename, extname, join } from "node:path";
import { parseArgs } from "node:util";
import { createInterface } from "node:readline/promises";
import { DURATIONS, RESOLUTIONS, estimateCostUsd, type Duration, type Resolution } from "../src/mischief.ts";
import { MANIFEST, assertUniqueIds, loadManifest, openAtlas, pending, runAtlas, totals } from "../src/app/atlas.ts";
import { buildAtlas } from "../src/app/build.ts";
import { hasFfmpeg, offlineEngine } from "../src/app/media.ts";
import { VERB_SETS, type Verb } from "../src/app/verbs.ts";

if (existsSync(".env")) process.loadEnvFile(".env");

const { values, positionals } = parseArgs({
  allowPositionals: true,
  options: {
    out: { type: "string" },
    set: { type: "string", default: "scene" },
    verbs: { type: "string" },
    only: { type: "string" },
    duration: { type: "string", default: "5" },
    resolution: { type: "string", default: "480p" },
    seed: { type: "string", default: "7" },
    gifs: { type: "string", default: "orbit,sneeze,melt,wobble" },
    title: { type: "string" },
    "dry-run": { type: "boolean", default: false },
    offline: { type: "boolean", default: false },
    "retry-failed": { type: "boolean", default: false },
    yes: { type: "boolean", default: false },
  },
});

const duration = Number(values.duration) as Duration;
const resolution = values.resolution as Resolution;
if (!DURATIONS.includes(duration)) fail(`--duration must be ${DURATIONS.join(" or ")}.`);
if (!RESOLUTIONS.includes(resolution)) fail(`--resolution must be ${RESOLUTIONS.join(" or ")}.`);
const seed = Number(values.seed);
if (!Number.isInteger(seed)) fail("--seed must be a whole number.");

const image = positionals[0] ?? (await firstSample());
if (!existsSync(image)) fail(`No start image at ${image}.`);
if (!values.verbs && !VERB_SETS[values.set]) fail(`--set must be one of ${Object.keys(VERB_SETS).join(", ")}.`);
const verbs: Verb[] = values.verbs ? JSON.parse(await readFile(values.verbs, "utf8")) : VERB_SETS[values.set]!;
assertUniqueIds(verbs);
const only = values.only?.split(",").map((s) => s.trim()).filter(Boolean);
const unknown = only?.filter((id) => !verbs.some((v) => v.id === id)) ?? [];
if (unknown.length) fail(`Unknown verb ids: ${unknown.join(", ")}. See src/app/verbs.ts.`);

const name = basename(image, extname(image)) + (values.offline ? "-offline" : "");
const dir = values.out ?? join("media", "atlas", name);
const set = values.verbs ? `file:${basename(values.verbs)}` : values.set;

if (values["dry-run"]) {
  // An atlas already started here: show only what is left, at the settings it was started with.
  if (existsSync(join(dir, MANIFEST))) {
    const existing = await loadManifest(dir);
    if (existing.set && existing.set !== set) fail(`${dir} was made with the "${existing.set}" verbs, not "${set}". Use --out to start a separate atlas.`);
    const left = pending(existing, { only, retryFailed: values["retry-failed"] });
    console.log(`Plan for ${dir} (already started, ${existing.duration} s at ${existing.resolution}): ${left.cells.length} clips left, ${left.toSubmit} new submits`);
    for (const c of left.cells) console.log(`  ${c.id.padEnd(12)} ${c.status === "submitted" ? "(submitted, will be polled) " : ""}${c.prompt}`);
    console.log(`Would cost about $${left.plannedUsd.toFixed(3)} ($${left.perClip} per new clip). Nothing was sent.`);
    process.exit(0);
  }
  const cells = verbs.filter((v) => !only || only.includes(v.id));
  const per = estimateCostUsd(duration, resolution);
  console.log(`Plan for ${image}: ${cells.length} clips (${set} verbs), ${duration} s at ${resolution}, seed ${seed}`);
  for (const v of cells) console.log(`  ${v.id.padEnd(12)} ${v.prompt}`);
  console.log(`Would cost about $${(cells.length * per).toFixed(3)} ($${per} per clip). Nothing was sent.`);
  process.exit(0);
}

if (!values.offline && !process.env.OPENROUTER_API_KEY) {
  fail("OPENROUTER_API_KEY is not set. Copy .env.example to .env and add your key, or try --offline for a free preview.");
}
if (values.offline && !hasFfmpeg()) fail("--offline makes its placeholder clips with ffmpeg, which is not installed.");

const manifest = await openAtlas(dir, image, verbs, { duration, resolution, seed, offline: values.offline, set }).catch((err: Error) => fail(err.message));
if (manifest.duration !== duration || manifest.resolution !== resolution) {
  console.log(`Resuming ${dir}: it was started at ${manifest.duration} s ${manifest.resolution}, so it stays that way.`);
}
const plan = pending(manifest, { only, retryFailed: values["retry-failed"] });
if (plan.cells.length === 0) {
  console.log(`Nothing to generate in ${dir}${totals(manifest).failed ? " (add --retry-failed to resubmit failures)" : ""}. Rebuilding the page.`);
} else {
  const price = values.offline ? "free (offline)" : `about $${plan.plannedUsd.toFixed(3)}`;
  console.log(`${dir}: ${plan.cells.length} clips to make (${plan.toSubmit} new submits), ${price}. Three at a time.`);
}

const started = Date.now();
let finished = 0;
let runError: Error | undefined;
await runAtlas(dir, manifest, {
  engine: values.offline ? offlineEngine(dir, manifest) : undefined,
  only,
  retryFailed: values["retry-failed"],
  confirm: async (usd) => {
    if (values.yes) return true;
    if (!process.stdin.isTTY) return false;
    const rl = createInterface({ input: process.stdin, output: process.stdout });
    const answer = await rl.question(`This run is planned at $${usd}. Go ahead? (y/N) `);
    rl.close();
    return /^y(es)?$/i.test(answer.trim());
  },
  onCell: (cell) => {
    finished += 1;
    const what = cell.status === "done"
      ? `$${(cell.cost_usd ?? 0).toFixed(3)}${cell.cost_estimated ? " (estimated, not reported)" : ""}, ${cell.wall_time_s} s`
      : cell.status === "planned"
        ? `not sent: ${cell.error}`
        : cell.status === "submitted"
          ? `still at OpenRouter, rerun to collect it: ${cell.error}`
          : `failed: ${cell.error}`;
    console.log(`  [${String(finished).padStart(2)}/${plan.cells.length}] ${cell.id.padEnd(12)} ${what}`);
  },
}).catch((err: Error) => {
  runError = err;
});
if (runError) {
  console.error(runError.message);
  if (!totals(manifest).done) process.exit(1);
}

const t = totals(manifest);
const estimated = manifest.cells.some((c) => c.status === "done" && c.cost_estimated);
console.log(`Clips: ${t.done} done, ${t.failed} failed, ${t.waiting} waiting. Spent $${t.costUsd.toFixed(3)}${estimated ? " (partly estimated)" : ""}; run took ${((Date.now() - started) / 1000).toFixed(0)} s.`);
await buildAtlas(dir, {
  gifs: values.gifs.split(",").map((s) => s.trim()).filter(Boolean),
  title: values.title,
  log: (l) => console.log(l),
});
if (plan.cells.some((c) => c.status === "planned" || c.status === "submitted")) console.log("Some clips are not finished. Run the same command again: submitted jobs are polled, not paid for again.");
if (t.failed) console.log("Some jobs failed at OpenRouter. Rerun with --retry-failed to resubmit them (each is a new paid clip).");
if (runError) process.exit(1);

async function firstSample(): Promise<string> {
  const files = existsSync("samples") ? await readdir("samples") : [];
  const found = files.sort().find((f) => /\.(jpe?g|png|webp)$/i.test(f));
  if (!found) fail("No image in samples/. Add a 16:9 .jpg or .png, pass a path, or make one with npm run still.");
  return join("samples", found!);
}

function fail(message: string): never {
  console.error(message);
  process.exit(1);
}
