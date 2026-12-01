# mischief-atlas

One start image, 50 motion verbs, one clip each: a labeled atlas of what [tbc/mischief-1](https://openrouter.ai/tbc/mischief-1) does with each prompt, as a static page you can open or host anywhere. Use it to learn the model's motion vocabulary on your own image before you write prompts for real.

![The atlas grid: one needle-felt robot, 50 motion verbs, each cell labeled](media/atlas/robot/atlas.svg)

<p>
  <img src="media/atlas/robot/gifs/spotlight.gif" width="32%" alt="Spotlight: the light dims to one spotlight on the robot">
  <img src="media/atlas/robot/gifs/multiply.gif" width="32%" alt="Multiply: copies of the robot pop into view">
  <img src="media/atlas/robot/gifs/levitate.gif" width="32%" alt="Levitate: the robot floats upward">
</p>

The sample atlas uses `--set character`, 3 s clips at 480p: 50 clips for $0.75, about 18 s each. Two prompts were blocked by the content policy on the first pass; reworded, they went through on a `--retry-failed` run. Open [media/atlas/robot/atlas.html](media/atlas/robot/atlas.html) locally for the full page with every prompt.

## Copy for AI

```text
Build a motion atlas generator in this project using tbc/mischief-1 on OpenRouter:
one start image, a list of motion verbs, one clip per verb, and a static HTML page
that shows each clip with its label and the exact prompt behind it.
Use https://github.com/ZakKrevitt/mischief-atlas as the reference implementation,
especially src/mischief.ts (copy it in as-is), src/app/atlas.ts and AGENTS.md.
mischief is image to video only: every clip needs the start image AND a prompt.
It returns 3 or 5 second 16:9 clips at 480p or 720p, with no audio.
The API is async: POST /api/v1/videos, poll the returned polling_url until status is
completed, then download /api/v1/videos/{id}/content?index=0 (within 24 hours).
Read the key from OPENROUTER_API_KEY in .env and never hardcode it.
Run at most 3 clips at a time, ask before spending more than $5, stop hard at $20.
Save each job id as soon as it is submitted, so a rerun polls it instead of paying again.
Show the cost and wall time of every clip and the total.
```

## Quickstart

Needs Node 20.12 or newer and ffmpeg (for the web clips, grid image and GIFs; the page still works without it).

```bash
git clone https://github.com/ZakKrevitt/mischief-atlas && cd mischief-atlas
npm install
npm run atlas -- samples/robot.png --set character --offline   # free: local placeholder clips, no key
cp .env.example .env                                            # then paste your key from openrouter.ai/settings/keys
npm run atlas -- samples/robot.png --set character --dry-run   # the 50 prompts and the price, nothing sent
npm run atlas -- samples/robot.png --set character             # the real atlas, about $1.25
```

Open `media/atlas/robot/atlas.html` in a browser.

Pick the verb set that fits your image: `--set scene` (the default) for a scene with surroundings such as water, smoke, cloth and sky, or `--set character` for one soft character (puppet, plush or felt toy) on a plain backdrop.

No start image? Make one (one image call, a few cents), then check it before spending on the atlas:

```bash
npm run still -- --name robot --prompt "A wide 16:9 photo of a ..."
npm run still -- --name robot --prompt-file my-prompt.txt --ref my-style.png   # match a drawing style
```

## Options

```bash
npm run atlas -- samples/robot.png --only orbit,melt,sneeze   # just these cells
npm run atlas -- samples/robot.png --duration 3               # 3 s clips, $0.75 for 50
npm run atlas -- samples/robot.png --resolution 720p          # $2.50 for 50
npm run atlas -- samples/robot.png --verbs my-verbs.json      # your own verb list
npm run atlas -- samples/robot.png --gifs orbit,gust          # which cells get a GIF
npm run atlas -- samples/robot.png --retry-failed             # resubmit failed cells
npm run page -- media/atlas/robot --title "Robot atlas"     # rebuild the page, free
```

Stopped halfway? Run the same command again. Finished cells are skipped, and jobs that were already submitted are polled, not paid for twice.

## What you get

```text
media/atlas/robot/
  atlas.html        the page: every clip with its label, prompt, cost and a Copy prompt button
  atlas.png         every cell as one labeled grid image
  gifs/             GIF previews of the cells you picked (default: orbit, sneeze, melt, wobble)
  web/              light clips and posters the page plays
  clips/            the full-size clips (git ignores these)
  atlas.json        every cell's prompt, state, job id, cost and wall time
  start.png         the start image
```

## The verbs

Two sets of 50, both in [src/app/verbs.ts](src/app/verbs.ts). Each prompt describes only motion, so it works on any image that fits the set.

`--set scene` (default), for a scene with a main character and surroundings:

- Camera: push in, pull out, pan left, pan right, tilt up, tilt down, orbit, crane up, dolly zoom, handheld, whip pan, rack focus, roll, fly through
- Subject: wave, laugh, turn, nod, blink, shrug, dance, jump, sneeze, startle, stretch, point, whisper, doze off
- World: gust, rain, snow, ripple, steam, flicker, sway, drift, scatter, spill, bloom, crumble
- Time and mischief: timelapse, slow motion, freeze, melt, wobble, inflate, shrink, glitch, spin, levitate

`--set character`, for one soft character on a plain backdrop: a puppet, plush or felt toy. There is no world to move, so the World verbs become verbs about the soft material the character is made of:

- Camera: push in, pull out, pan left, pan right, tilt up, tilt down, orbit, crane up, dolly zoom, handheld, whip pan, roll
- Character: wake up, yawn, blink, stretch, wave, nod, shake head, shrug, look around, dance, jump, sneeze, startle, doze off, bow, walk
- Material: bristle, unravel, knit, squish, sag, shed, spring, glint, static, stop motion, spotlight, puff
- Time and mischief: slow motion, freeze, melt, wobble, inflate, shrink, spin, levitate, glitch, multiply

## What it costs

| Atlas | Cost |
| --- | --- |
| 50 clips, 3 s at 480p | $0.75 |
| 50 clips, 5 s at 480p (default) | $1.25 |
| 50 clips, 5 s at 720p | $2.50 |
| Start image from `npm run still` | a few cents |

Each clip takes about 16 to 27 seconds; with three at a time, 50 clips take about 6 minutes. Every clip's cost and wall time is printed and saved in `atlas.json`; the total is on the page.

## When not to use it

The atlas is a reference, not a finished film. mischief makes quick, cheap 16:9 drafts of 3 or 5 seconds with no audio. The seed is sent with every clip but does not make clips repeatable, so a second run gives different takes. For the final take of a move you like, use [Seedance](https://openrouter.ai/bytedance/seedance-2.0) on OpenRouter with the same start frame and prompt.

## Layout

```text
src/mischief.ts        the shared client (copied from mischief-template)
src/app/verbs.ts       the 50 verbs and their prompts
src/app/atlas.ts       the run: cell states, resume, spend guard, three at a time
src/app/page.ts        the static page
src/app/media.ts       ffmpeg: web clips, grid image, GIFs, offline placeholders
src/app/build.ts       turns an atlas folder into the page, grid and GIFs
src/app/still.ts       makes a start image from a prompt
scripts/               the npm run commands
samples/               start images
assets/fonts/          Bricolage Grotesque (SIL Open Font License)
```

## Keys

The key lives only in `.env`, which git ignores. `npm install` turns on a pre-push hook that refuses to push anything that looks like a key, in the files or in history. Run it by hand with `npm run check-keys`.

## License

MIT. The bundled font is under the SIL Open Font License (assets/fonts/OFL.txt).
