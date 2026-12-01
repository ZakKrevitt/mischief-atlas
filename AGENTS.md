# AGENTS.md

Notes for coding agents working in this repo or building an atlas into another project.

## What this repo is

A static page generator: one start image, one tbc/mischief-1 clip per motion verb, then a page, a labeled grid image and a few GIFs. The model facts and API flow are in [mischief-template's AGENTS.md](https://github.com/ZakKrevitt/mischief-template/blob/main/AGENTS.md); `src/mischief.ts` is a copy of that client and stays unchanged here. If the client needs a change, make it in the template first.

## Model facts this kit depends on

- Image AND prompt are both required. A request without a prompt is a 400.
- 16:9 only: 480p is 832x480, 720p is 1280x720, 16 fps. Other shapes are center-cropped.
- 3 or 5 seconds (3.06 or 5.06 s of video). API default is 3 s at 480p; the atlas always sends both explicitly (default 5 s at 480p).
- $0.005 per second at 480p, $0.01 at 720p. 50 clips at 5 s 480p is $1.25.
- The seed is accepted but not deterministic. The atlas sends one seed for every cell as a label; do not claim clips are repeatable.
- A clip takes about 16 to 27 s. Outputs can be downloaded for about 24 hours.

## How a run works

`src/app/atlas.ts` keeps every cell in `atlas.json` with an explicit state:

| State | Meaning | What a rerun does |
| --- | --- | --- |
| `planned` | nothing sent | submits it |
| `submitted` | a paid job exists; `job_id` and `polling_url` saved | polls it, never resubmits |
| `done` | clip saved under `clips/` | skips it |
| `failed` | the job failed or the submit was rejected | skips it, unless `--retry-failed` |

The manifest is written after every state change (temp file, then rename), and writes are chained so the three concurrent cells never interleave. A local timeout or network error after submit leaves the cell `submitted`, so the money already spent is not spent again.

Spend is guarded per process: one `npm run atlas` run gets its own $5 confirm line and $20 hard stop; separate runs are not added together. `runAtlas` calls `const batch = await budget.approve(plannedTotal)` once (asks above $5, refuses past $20), holds each clip's estimate with `budget.reserve(estimate, batch)` before submit, settles it with the reported cost, and calls `batch.close()` when the run ends, also when it stops early. A failed clip calls `hold.fail(err)`, which releases or keeps the estimate by the client's `billingOutcome(err)`. A submit rejected with a 4xx leaves the cell planned. Every submit outcome goes to the client's `createBatchGuard()`, which stops the run at the first 401, 402, 403 or missing key, after 3 submits in a row that failed with a 5xx, network error or 429, or after 5 submits in the run that may have been billed. Cells already in flight finish; the rest stay planned for the next run. A submit that got no answer (5xx or network) may have started a job with no id we know, so that cell is marked failed with a pointer to https://openrouter.ai/activity, and only `--retry-failed` sends it again. After submit, only a terminal job state (failed, cancelled, expired, or a 410 when downloading) marks a cell failed; any other error leaves it submitted, with the job from `resumableJob(err)`, for the next run to poll. The client itself keeps polling through 429, 5xx and network outages until its 10 minute timeout. Polling an already-submitted job adds no spend.

`--offline` swaps the engine for `offlineEngine` in `src/app/media.ts`: ffmpeg zooms on the start image, captioned "offline preview", nothing sent. The page says so too. Use it to work on the page without a key.

## Extending

- Verb sets: `scene` (default) and `character` (one soft character on a plain backdrop, no World verbs; its prompts never name parts a character may not have) in `src/app/verbs.ts`, picked with `--set`. More or different verbs: edit that file or pass `--verbs file.json` with the same shape (`id`, `verb`, `group`, `prompt`). Ids must be unique, lowercase, dashes only. New verbs added to an existing atlas join as `planned` cells on the next run. An atlas folder remembers its set and refuses a different one; use `--out` for a second atlas of the same image.
- Prompts describe motion only (camera and what moves), never what the image shows, so the list works on any image.
- The page is plain HTML and CSS from `renderPage()`; no framework. Keep it static so the folder can be hosted as-is.
- Run `npm test` (offline: the engine and fetch are faked) and `npm run typecheck` before pushing.

## Page design

The page is a gallery (Impeccable visitor mode: Experience). Direction: a dark slate wall taken from the ink line of the drawings, so all the colour comes from the clips. Intensity: quiet. One typeface, Bricolage Grotesque, bundled in `assets/fonts` and copied next to the page. No italics, no eyebrows above headings. Clips play only while on screen; with reduced motion they wait for a click.

## What broke or surprised

- The first page draft used a warm cream background; the Impeccable detector flagged it as a reflex palette. The slate wall also makes the clips read better.
- ffmpeg's drawtext needs a font file and libfreetype. The grid uses the bundled TTF; an ffmpeg without drawtext still makes the grid, without labels, and says so.
- Homebrew's ffmpeg on the Mac had no drawtext, so the first sample grid came out without labels. The build now writes a labeled `atlas.svg` (poster frames embedded) whenever the PNG cannot be labeled. The sample's PNG was rebuilt on the Mac after the retry and has no labels, so the README shows `atlas.svg`.
- On a fresh clone only `web/` exists (full clips are gitignored). `npm run page` falls back to the web copies, so the page, grid and GIFs can be rebuilt from a clone.

## First paid run (felt robot, `--set character`, 3 s at 480p)

- First pass: 48 of 50 clips made, $0.72 reported by OpenRouter, about 18 s wall time per clip. After rewording, `--retry-failed` made the last 2 for $0.03: 50 of 50 for $0.75 in all.
- Two jobs failed with "the prompt was blocked by the content policy": `squish` ("An unseen hand presses down on the character's head, squishing it...") and `melt` ("...slowly melts and droops downward like warm wax"). A failed job reported no cost. Both prompts were reworded (no hand on the head; a candle drooping in the sun instead of melting) and both went through on the retry. The scene set's `melt` got the same rewording.
- Keeper rate, measured as pixel change (mean frame-to-frame difference and first-to-last-frame difference on the web clips): 38 of the first 48 clips show clear motion. 10 barely move: blink, shed, unravel, yawn, knit, wake up, wave, shrug, bristle, static. This is a pixel measure, not a taste judgement; Zak's look at the page agreed that the small verbs barely move.
- What reads: big changes of light, count, size or position (spotlight, multiply, shrink, levitate, inflate, walk) and camera moves (tilt, crane, roll, push, pull, dolly zoom). What does not, at 3 s: small facial and material motions. Try 5 s or a bigger version of the motion ("yawns hugely, mouth wide open") for those.
