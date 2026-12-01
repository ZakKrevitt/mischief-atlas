# Copy for AI

Paste this into your coding agent.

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
