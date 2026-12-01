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

Spend is guarded per process: one `npm run atlas` run gets its own $5 confirm line and $20 hard stop; separate runs are not added together. `runAtlas` calls `budget.approve(plannedTotal)` once (asks above $5, refuses past $20), then holds each clip's estimate with `budget.reserve()` before submit. A rejected submit releases its hold and leaves the cell planned; a 401, 402 or 403 stops the run so a bad key or empty balance does not hit every cell. A job that failed after submit keeps the estimate counted, since it may have been billed. Only a terminal job state (failed, cancelled, expired, or a 410 when downloading) marks a cell failed; any other error after submit leaves it submitted for the next run to poll. Polling an already-submitted job adds no spend.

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
- Probe results that change this kit are listed above. Real-run notes (keeper rate, verbs mischief ignores) go here after the first paid atlas.
