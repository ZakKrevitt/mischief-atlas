// Offline tests for the atlas: the engine and fetch are faked, so nothing is billed.
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, readFile, writeFile } from "node:fs/promises";
import { existsSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { MischiefError } from "../src/mischief.ts";
import { isTerminal, loadManifest, openAtlas, pending, runAtlas, totals, type Engine } from "../src/app/atlas.ts";
import { renderPage } from "../src/app/page.ts";
import { makeStill } from "../src/app/still.ts";
import { CHARACTER_VERBS, GROUPS, VERBS, VERB_SETS, type Verb } from "../src/app/verbs.ts";

const PNG = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
const opts = { duration: 5 as const, resolution: "480p" as const, seed: 7 };
const three: Verb[] = VERBS.slice(0, 3);

async function fixture(verbs: Verb[] = three) {
  const root = await mkdtemp(join(tmpdir(), "atlas-"));
  const image = join(root, "village.png");
  await writeFile(image, PNG);
  const dir = join(root, "atlas");
  const manifest = await openAtlas(dir, image, verbs, opts);
  return { dir, image, manifest };
}

/** A fake mischief: counts submits and in-flight jobs, can fail or time out by prompt. */
function fakeEngine(behaviour: { fail?: string[]; timeout?: string[]; pollOutage?: string[]; downloadStatus?: Record<string, number>; noCost?: boolean } = {}) {
  const log = { submits: [] as string[], polls: [] as string[], inFlight: 0, maxInFlight: 0 };
  const engine: Engine = {
    async submit(req) {
      log.submits.push(req.prompt!);
      log.inFlight++;
      log.maxInFlight = Math.max(log.maxInFlight, log.inFlight);
      return { id: `job-${log.submits.length}`, polling_url: `/api/v1/videos/job-${log.submits.length}`, status: "pending", prompt: req.prompt } as any;
    },
    async poll(job) {
      log.polls.push(job.id);
      await new Promise((r) => setTimeout(r, 5));
      log.inFlight = Math.max(0, log.inFlight - 1);
      const prompt = (job as any).prompt as string | undefined;
      if (prompt && behaviour.timeout?.includes(prompt)) throw new Error(`Timed out waiting for job ${job.id}.`);
      if (prompt && behaviour.fail?.includes(prompt)) {
        throw new MischiefError(`Job ${job.id} failed: provider error`, undefined, undefined, { ...job, status: "failed" });
      }
      if (prompt && behaviour.pollOutage?.includes(prompt)) throw new MischiefError("OpenRouter 503 on GET /api/v1/videos/x: busy", 503, "busy");
      return { ...job, status: "completed", ...(behaviour.noCost ? {} : { usage: { cost: 0.025 } }) };
    },
    async download(job) {
      const status = behaviour.downloadStatus?.[(job as any).prompt];
      if (status) throw new MischiefError(`OpenRouter ${status} on GET /content`, status, "");
      return new Uint8Array([0, 0, 0, 24]);
    },
  };
  return { engine, log };
}

test("each verb set has 50 unique verbs with prompts, in known groups", () => {
  assert.deepEqual(Object.keys(VERB_SETS), ["scene", "character"]);
  for (const set of [VERBS, CHARACTER_VERBS]) {
    assert.equal(set.length, 50);
    assert.equal(new Set(set.map((v) => v.id)).size, 50);
    assert.equal(new Set(set.map((v) => v.verb)).size, 50);
    for (const v of set) {
      assert.match(v.id, /^[a-z0-9-]+$/);
      assert.ok(v.prompt.length > 20, `${v.id} prompt is too short`);
      assert.ok((GROUPS as readonly string[]).includes(v.group));
    }
  }
  assert.ok(!CHARACTER_VERBS.some((v) => v.group === "World"), "the character set needs no surroundings");
});

test("50 verbs at 5 s 480p are planned at $1.25", async () => {
  const { manifest } = await fixture(VERBS);
  const plan = pending(manifest);
  assert.equal(plan.cells.length, 50);
  assert.equal(plan.plannedUsd, 1.25);
});

test("a run makes every clip, three at a time, and records cost", async () => {
  const { dir, manifest } = await fixture(VERBS.slice(0, 7));
  const { engine, log } = fakeEngine();
  await runAtlas(dir, manifest, { engine });
  assert.equal(log.submits.length, 7);
  assert.ok(log.maxInFlight <= 3, `max in flight was ${log.maxInFlight}`);
  const saved = await loadManifest(dir);
  assert.ok(saved.cells.every((c) => c.status === "done" && existsSync(join(dir, c.clip!))));
  assert.equal(totals(saved).costUsd, 0.175);
  assert.ok(existsSync(join(dir, saved.image)), "start image is copied into the atlas folder");
});

test("a rerun skips finished cells and polls submitted jobs instead of paying again", async () => {
  const { dir, image, manifest } = await fixture();
  const first = fakeEngine({ timeout: [three[1]!.prompt] });
  await runAtlas(dir, manifest, { engine: first.engine });
  let saved = await loadManifest(dir);
  assert.equal(saved.cells[1]!.status, "submitted", "a timed-out job stays submitted");
  assert.equal(saved.cells[1]!.job_id, "job-2");

  const reopened = await openAtlas(dir, image, three, opts);
  const second = fakeEngine();
  await runAtlas(dir, reopened, { engine: second.engine });
  assert.equal(second.log.submits.length, 0, "no new submits");
  assert.deepEqual(second.log.polls, ["job-2"]);
  saved = await loadManifest(dir);
  assert.ok(saved.cells.every((c) => c.status === "done"));
});

test("failed cells are only resubmitted with retryFailed", async () => {
  const { dir, manifest } = await fixture();
  await runAtlas(dir, manifest, { engine: fakeEngine({ fail: [three[0]!.prompt] }).engine });
  assert.equal(manifest.cells[0]!.status, "failed");
  assert.match(manifest.cells[0]!.error!, /provider error/);

  const again = fakeEngine();
  await runAtlas(dir, manifest, { engine: again.engine });
  assert.equal(again.log.submits.length, 0);
  await runAtlas(dir, manifest, { engine: again.engine, retryFailed: true });
  assert.deepEqual(again.log.submits, [three[0]!.prompt]);
  assert.equal(manifest.cells[0]!.status, "done");
});

test("--only limits the run to the named cells", async () => {
  const { dir, manifest } = await fixture();
  const { engine, log } = fakeEngine();
  await runAtlas(dir, manifest, { engine, only: [three[2]!.id] });
  assert.deepEqual(log.submits, [three[2]!.prompt]);
});

test("the real client sends prompt, seed, duration and the start image", async () => {
  const { dir, manifest } = await fixture(three.slice(0, 1));
  const bodies: any[] = [];
  globalThis.fetch = (async (input: URL, init: RequestInit = {}) => {
    const url = String(input);
    if (init.method === "POST") {
      bodies.push(JSON.parse(String(init.body)));
      return Response.json({ id: "v1", polling_url: "/api/v1/videos/v1", status: "pending" });
    }
    if (url.includes("/content")) return new Response(new Uint8Array([1, 2, 3]));
    return Response.json({ id: "v1", polling_url: "/api/v1/videos/v1", status: "completed", usage: { cost: 0.0253 } });
  }) as typeof fetch;
  await runAtlas(dir, manifest, { client: { apiKey: "test-key", pollIntervalMs: 1 } });
  assert.equal(bodies.length, 1);
  assert.equal(bodies[0].model, "tbc/mischief-1");
  assert.equal(bodies[0].prompt, three[0]!.prompt);
  assert.equal(bodies[0].seed, 7);
  assert.equal(bodies[0].duration, 5);
  assert.equal(bodies[0].resolution, "480p");
  assert.match(bodies[0].frame_images[0].image_url.url, /^data:image\/png;base64,/);
  assert.equal(manifest.cells[0]!.cost_usd, 0.0253);
  assert.deepEqual([...(await readFile(join(dir, manifest.cells[0]!.clip!)))], [1, 2, 3]);
});

test("the page escapes prompts and shows every cell state", async () => {
  const { manifest } = await fixture();
  manifest.cells[0]!.prompt = 'Push <b>in</b> & "out"';
  Object.assign(manifest.cells[0]!, { status: "done", clip: "clips/push-in.mp4", cost_usd: 0.025, wall_time_s: 21 });
  Object.assign(manifest.cells[1]!, { status: "failed", error: "provider error" });
  manifest.offline = true;
  const html = renderPage(manifest, { clip: (c) => `web/${c.id}.mp4`, poster: (c) => `web/${c.id}.jpg` });
  assert.ok(!html.includes("<b>in</b>"));
  assert.ok(html.includes("Push &lt;b&gt;in&lt;/b&gt; &amp; &quot;out&quot;"));
  assert.ok(html.includes('src="web/push-in.mp4"'));
  assert.ok(html.includes("Failed: provider error"));
  assert.ok(html.includes("Not generated yet"));
  assert.ok(html.includes("Offline preview"));
  assert.ok(!/font-style:\s*italic|<em>|<i>/.test(html), "no italics");
  assert.ok(!html.includes("\u2014"), "no em dashes");
});

test("makeStill reads the image out of the chat response", async () => {
  let sent: any;
  globalThis.fetch = (async (_: URL, init: RequestInit = {}) => {
    sent = JSON.parse(String(init.body));
    return Response.json({
      choices: [{ message: { content: "", images: [{ type: "image_url", image_url: { url: `data:image/png;base64,${Buffer.from(PNG).toString("base64")}` } }] } }],
      usage: { cost: 0.039 },
    });
  }) as typeof fetch;
  const still = await makeStill("a village", { apiKey: "test-key" });
  assert.deepEqual([...still.bytes], [...PNG]);
  assert.equal(still.costUsd, 0.039);
  assert.deepEqual(sent.modalities, ["image", "text"]);
  assert.equal(sent.image_config.aspect_ratio, "16:9");

  globalThis.fetch = (async () => Response.json({ choices: [{ message: { content: "I cannot draw that." } }] })) as typeof fetch;
  await assert.rejects(makeStill("a village", { apiKey: "test-key" }), /No image in the response/);
});

test("a run submits every pending cell once, without asking", async () => {
  const { dir, manifest } = await fixture(VERBS.slice(0, 6));
  const { engine, log } = fakeEngine();
  await runAtlas(dir, manifest, { engine });
  assert.equal(log.submits.length, 6);
  assert.ok(manifest.cells.every((c) => c.status === "done"));
});

function rejectingEngine(status: number) {
  const log = { submits: 0 };
  const engine: Engine = {
    ...fakeEngine().engine,
    async submit() {
      log.submits++;
      throw new MischiefError(`OpenRouter ${status} on POST /api/v1/videos: rejected`, status, "", undefined, "submit");
    },
  };
  return { engine, log };
}

test("a submit rejected with 400 leaves the cell planned and the run goes on", async () => {
  const { dir, manifest } = await fixture(VERBS.slice(0, 4));
  const { engine, log } = rejectingEngine(400);
  await runAtlas(dir, manifest, { engine, concurrency: 1 });
  assert.equal(log.submits, 4);
  assert.ok(manifest.cells.every((c) => c.status === "planned" && /400/.test(c.error!)));
});

test("a submit refused with 401 or 402 stops the run and leaves the rest planned", async () => {
  for (const status of [401, 402]) {
    const { dir, manifest } = await fixture(VERBS.slice(0, 10));
    const { engine, log } = rejectingEngine(status);
    await assert.rejects(runAtlas(dir, manifest, { engine }), /Stopped: OpenRouter refused the submit/);
    assert.ok(log.submits <= 3, `${log.submits} submits after a ${status}`);
    assert.ok(manifest.cells.every((c) => c.status === "planned"));
  }
});

test("a poll outage after submit keeps the cell submitted, and no rerun pays for it twice", async () => {
  const { dir, image, manifest } = await fixture();
  const first = fakeEngine({ pollOutage: three.map((v) => v.prompt) });
  await runAtlas(dir, manifest, { engine: first.engine });
  assert.equal(first.log.submits.length, 3);
  assert.ok(manifest.cells.every((c) => c.status === "submitted" && c.job_id), "outage is not a failure");

  const second = fakeEngine();
  await runAtlas(dir, await openAtlas(dir, image, three, opts), { engine: second.engine, retryFailed: true });
  assert.equal(second.log.submits.length, 0, "retry-failed does not resubmit submitted jobs");
  assert.equal(second.log.polls.length, 3);
  assert.ok((await loadManifest(dir)).cells.every((c) => c.status === "done"));
});

test("a download error keeps the cell submitted; only a 410 (output gone) fails it", async () => {
  const { dir, manifest } = await fixture();
  const { engine } = fakeEngine({ downloadStatus: { [three[0]!.prompt]: 500, [three[1]!.prompt]: 410 } });
  await runAtlas(dir, manifest, { engine });
  assert.deepEqual(manifest.cells.map((c) => c.status), ["submitted", "failed", "done"]);
});

test("an atlas folder refuses a different verb set", async () => {
  const root = await mkdtemp(join(tmpdir(), "atlas-"));
  const image = join(root, "robot.png");
  await writeFile(image, PNG);
  const dir = join(root, "atlas");
  await openAtlas(dir, image, VERBS, { ...opts, set: "scene" });
  await assert.rejects(openAtlas(dir, image, CHARACTER_VERBS, { ...opts, set: "character" }), /made with the "scene" verbs/);
  const same = await openAtlas(dir, image, VERBS, { ...opts, set: "scene" });
  assert.equal(same.cells.length, 50);
});

test("a clip with no reported cost is marked as estimated", async () => {
  const { dir, manifest } = await fixture(three.slice(0, 1));
  await runAtlas(dir, manifest, { engine: fakeEngine({ noCost: true }).engine });
  assert.equal(manifest.cells[0]!.cost_usd, 0.025);
  assert.equal(manifest.cells[0]!.cost_estimated, true);
  const html = renderPage(manifest, { clip: (c) => c.clip!, poster: () => undefined });
  assert.ok(html.includes("about $0.025"));
});

test("character prompts stay generic: no parts a given character may not have", () => {
  for (const v of CHARACTER_VERBS) {
    assert.doesNotMatch(v.prompt, /\b(hat|wire|yarn|sleepy|solar|robot|felt)\b/i, v.id);
  }
});

test("makeStill sends a style reference as a second content part", async () => {
  let sent: any;
  globalThis.fetch = (async (_: URL, init: RequestInit = {}) => {
    sent = JSON.parse(String(init.body));
    return Response.json({ choices: [{ message: { images: [{ image_url: { url: "data:image/png;base64,iVBORw0KGgo=" } }] } }] });
  }) as typeof fetch;
  await makeStill("a village", { apiKey: "test-key", reference: PNG });
  const content = sent.messages[0].content;
  assert.equal(content[0].type, "text");
  assert.match(content[0].text, /Match the drawing style/);
  assert.match(content[1].image_url.url, /^data:image\/png;base64,/);
});

test("a rerun sends the current wording for cells that have no clip yet", async () => {
  const { dir, image, manifest } = await fixture();
  await runAtlas(dir, manifest, { engine: fakeEngine({ fail: [three[0]!.prompt] }).engine });
  const reworded = three.map((v, i) => (i === 0 ? { ...v, prompt: "A reworded prompt for this verb." } : { ...v, prompt: "Changed after it was done." }));
  const reopened = await openAtlas(dir, image, reworded, opts);
  assert.equal(reopened.cells[0]!.prompt, "A reworded prompt for this verb.");
  assert.equal(reopened.cells[1]!.prompt, three[1]!.prompt, "a done cell keeps the prompt it was made with");
  const again = fakeEngine();
  await runAtlas(dir, reopened, { engine: again.engine, retryFailed: true });
  assert.deepEqual(again.log.submits, ["A reworded prompt for this verb."]);
});

test("a submit with no answer (5xx) marks the cell failed so a plain rerun does not pay twice", async () => {
  const { dir, image, manifest } = await fixture(three.slice(0, 1));
  const { engine, log } = rejectingEngine(502);
  await runAtlas(dir, manifest, { engine });
  assert.equal(manifest.cells[0]!.status, "failed");
  assert.match(manifest.cells[0]!.error!, /openrouter.ai\/activity/);
  const again = fakeEngine();
  await runAtlas(dir, await openAtlas(dir, image, three.slice(0, 1), opts), { engine: again.engine });
  assert.equal(again.log.submits.length, 0);
  assert.equal(log.submits, 1);
});

test("an outage stops the batch after 3 submits in a row fail with a 5xx; the rest stay planned", async () => {
  const { dir, manifest } = await fixture(VERBS.slice(0, 10));
  const { engine, log } = rejectingEngine(502);
  await assert.rejects(runAtlas(dir, manifest, { engine, concurrency: 1 }), /Stopped: submits kept failing/);
  assert.equal(log.submits, 3);
  assert.equal(manifest.cells.filter((c) => c.status === "failed").length, 3);
  assert.equal(manifest.cells.filter((c) => c.status === "planned" && !c.error).length, 7);
});

test("a 429 storm stops the batch too, and leaves every cell planned", async () => {
  const { dir, manifest } = await fixture(VERBS.slice(0, 10));
  const { engine, log } = rejectingEngine(429);
  await assert.rejects(runAtlas(dir, manifest, { engine, concurrency: 1 }), /Stopped: submits kept failing/);
  assert.equal(log.submits, 3);
  assert.ok(manifest.cells.every((c) => c.status === "planned"));
});

test("an on-and-off outage stops the batch after 5 submits that may have been billed", async () => {
  const { dir, manifest } = await fixture(VERBS.slice(0, 20));
  const base = fakeEngine();
  let n = 0;
  const engine: Engine = {
    ...base.engine,
    async submit(req, client) {
      if (n++ % 2) throw new MischiefError("OpenRouter 503 on POST /api/v1/videos: unavailable", 503, "", undefined, "submit");
      return base.engine.submit(req, client);
    },
  };
  await assert.rejects(runAtlas(dir, manifest, { engine, concurrency: 1 }), /Stopped: submits kept failing/);
  assert.equal(n, 10, "5 good submits, 5 failed, then stop");
  assert.equal(manifest.cells.filter((c) => c.status === "done").length, 5);
  assert.equal(manifest.cells.filter((c) => c.status === "failed").length, 5);
  assert.equal(manifest.cells.filter((c) => c.status === "planned").length, 10);
});

test("a download error after the job's expires_at is terminal, so the cell is not retried forever", () => {
  const job = { id: "j1", polling_url: "/api/v1/videos/j1", status: "completed" as const, usage: { cost: 0.025 } };
  const after = new MischiefError("OpenRouter 403 on GET /content", 403, undefined, { ...job, expires_at: 1 }, "download");
  const before = new MischiefError("OpenRouter 403 on GET /content", 403, undefined, { ...job, expires_at: Date.now() / 1000 + 3600 }, "download");
  assert.equal(isTerminal(after), true, "past expires_at: the output is gone");
  assert.equal(isTerminal(before), false, "still within expires_at: resume it");
  assert.equal(isTerminal(new MischiefError("Not found", 404, undefined, job, "download")), false, "a bare 404 stays resumable");
});
