/**
 * Renders the atlas as one static HTML page: every verb as a looping clip with its
 * label, the exact prompt behind it, and what it cost. No framework, no build step;
 * open atlas.html in a browser or host the folder anywhere.
 */

import { GROUPS } from "./verbs.ts";
import { totals, type Cell, type Manifest } from "./atlas.ts";

export interface PageAssets {
  /** Clip URL for a done cell, relative to the page. */
  clip: (cell: Cell) => string;
  /** Poster image URL, or undefined when none was made. */
  poster: (cell: Cell) => string | undefined;
}

export function renderPage(manifest: Manifest, assets: PageAssets, title = "Motion atlas"): string {
  const t = totals(manifest);
  const groups = [...GROUPS, ...new Set(manifest.cells.map((c) => c.group).filter((g) => !GROUPS.includes(g)))];
  const sections = groups
    .map((group) => {
      const cells = manifest.cells.filter((c) => c.group === group);
      if (cells.length === 0) return "";
      return `
    <section aria-labelledby="g-${slug(group)}">
      <h2 id="g-${slug(group)}">${esc(group)}</h2>
      <ul class="grid">${cells.map((c) => renderCell(c, assets)).join("")}
      </ul>
    </section>`;
    })
    .join("");

  const facts = [
    `${manifest.cells.length} verbs`,
    `${manifest.model}`,
    `${manifest.duration} s at ${manifest.resolution}`,
    `seed ${manifest.seed}`,
    t.done ? `${money(t.costUsd)} for ${t.done} clips` : "no clips yet",
  ];
  const status = [
    t.failed ? `${t.failed} failed at OpenRouter; rerun with --retry-failed to try them again.` : "",
    t.waiting ? `${t.waiting} not generated yet; run the atlas again to finish them.` : "",
  ].filter(Boolean);

  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(title)}</title>
<style>
@font-face { font-family: "Bricolage Grotesque"; font-weight: 400; font-style: normal; font-display: swap; src: url("fonts/bricolage-400.woff2") format("woff2"); }
@font-face { font-family: "Bricolage Grotesque"; font-weight: 600; font-style: normal; font-display: swap; src: url("fonts/bricolage-600.woff2") format("woff2"); }
:root {
  /* A dark slate wall, taken from the ink line of the drawings, so the colour lives in the clips. */
  --paper: #1d2027;
  --paper-deep: #2a2e37;
  --ink: #f3f1ec;
  --ink-soft: #b8b5ad;
  --rust: #f29a55;
  --rule: #3a3f4a;
  --radius: 6px;
  color-scheme: dark;
}
* { box-sizing: border-box; }
html { background: var(--paper); color: var(--ink); -webkit-text-size-adjust: 100%; }
body { margin: 0; font: 400 1rem/1.5 "Bricolage Grotesque", ui-sans-serif, sans-serif; font-style: normal; }
::selection { background: var(--ink); color: var(--paper); }
a { color: var(--rust); text-underline-offset: 0.2em; }
:focus-visible { outline: 2px solid var(--rust); outline-offset: 3px; border-radius: 2px; }
.wrap { max-width: 1480px; margin: 0 auto; padding: 0 clamp(16px, 4vw, 48px); }
header { display: grid; gap: clamp(24px, 4vw, 56px); grid-template-columns: minmax(0, 1fr); padding: clamp(32px, 6vw, 72px) 0 clamp(24px, 4vw, 48px); border-bottom: 1px solid var(--rule); }
@media (min-width: 900px) { header { grid-template-columns: minmax(0, 1.1fr) minmax(0, 1fr); align-items: end; } }
h1 { font-weight: 600; font-size: clamp(2.6rem, 7vw, 5.5rem); line-height: 0.95; letter-spacing: -0.035em; margin: 0 0 20px; text-wrap: balance; }
.lede { font-size: clamp(1.05rem, 1.6vw, 1.25rem); max-width: 46ch; margin: 0 0 20px; color: var(--ink-soft); }
.facts { display: flex; flex-wrap: wrap; gap: 4px 18px; margin: 0; padding: 0; list-style: none; font-size: 0.9rem; font-variant-numeric: tabular-nums; }
.note { margin: 14px 0 0; font-size: 0.9rem; color: var(--rust); }
.start { margin: 0; }
.start img { display: block; width: 100%; height: auto; aspect-ratio: 16 / 9; object-fit: cover; border-radius: var(--radius); background: var(--paper-deep); }
.start figcaption { margin-top: 8px; font-size: 0.85rem; color: var(--ink-soft); }
section { padding: clamp(32px, 5vw, 56px) 0 8px; }
h2 { font-weight: 600; font-size: clamp(1.5rem, 2.6vw, 2rem); letter-spacing: -0.02em; margin: 0 0 20px; }
.grid { list-style: none; margin: 0; padding: 0; display: grid; gap: 28px 20px; grid-template-columns: repeat(auto-fill, minmax(min(100%, 260px), 1fr)); }
.cell { display: flex; flex-direction: column; gap: 10px; }
.frame { position: relative; aspect-ratio: 16 / 9; border-radius: var(--radius); overflow: hidden; background: var(--paper-deep); }
.frame video { display: block; width: 100%; height: 100%; object-fit: cover; }
.frame .empty { position: absolute; inset: 0; display: grid; place-items: center; padding: 16px; text-align: center; font-size: 0.9rem; color: var(--ink-soft); }
.frame.failed .empty { color: var(--rust); }
.verb { font-weight: 600; font-size: 1.15rem; line-height: 1.2; margin: 0; }
.prompt { margin: 0; font-size: 0.92rem; color: var(--ink-soft); }
.meta { margin-top: auto; display: flex; align-items: center; justify-content: space-between; gap: 12px; font-size: 0.82rem; color: var(--ink-soft); font-variant-numeric: tabular-nums; }
.copy { font: inherit; font-weight: 600; color: var(--ink); background: none; border: 1px solid var(--rule); border-radius: 999px; padding: 6px 14px; min-height: 32px; cursor: pointer; }
.copy:hover { border-color: var(--ink); }
.copy:active { background: var(--paper-deep); }
footer { margin-top: 56px; padding: 24px 0 48px; border-top: 1px solid var(--rule); font-size: 0.85rem; color: var(--ink-soft); }
@media (prefers-reduced-motion: reduce) { .frame video { cursor: pointer; } }
</style>
</head>
<body>
<div class="wrap">
  <header>
    <div>
      <h1>${esc(title)}</h1>
      <p class="lede">One start image, animated once per motion verb. Each clip shows what ${esc(manifest.model)} does with that prompt; copy the prompt to reuse the move.</p>
      <ul class="facts">${facts.map((f) => `<li>${esc(f)}</li>`).join("")}</ul>${
        manifest.offline ? `\n      <p class="note">Offline preview: these clips are zooms made locally, not ${esc(manifest.model)} output.</p>` : ""
      }${status.map((line) => `\n      <p class="note">${esc(line)}</p>`).join("")}
    </div>
    <figure class="start">
      <img src="${esc(manifest.image)}" alt="The start image every clip begins from" width="832" height="480">
      <figcaption>The first frame of every clip</figcaption>
    </figure>
  </header>${sections}
  <footer>Made with mischief-atlas. Wall time ${t.wallTimeS} s across ${t.done} clips. The seed is sent with every clip, but mischief does not promise the same clip twice.</footer>
</div>
<p class="sr-only" id="copied" aria-live="polite" style="position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0)"></p>
<script>
const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
const videos = document.querySelectorAll("video");
if (reduce) {
  videos.forEach((v) => {
    v.removeAttribute("autoplay");
    v.addEventListener("click", () => (v.paused ? v.play() : v.pause()));
  });
} else if ("IntersectionObserver" in window) {
  const io = new IntersectionObserver((entries) => {
    for (const e of entries) e.isIntersecting ? e.target.play().catch(() => {}) : e.target.pause();
  }, { rootMargin: "200px" });
  videos.forEach((v) => io.observe(v));
}
const live = document.getElementById("copied");
document.addEventListener("click", async (e) => {
  const btn = e.target.closest(".copy");
  if (!btn) return;
  try {
    await navigator.clipboard.writeText(btn.dataset.prompt);
    btn.textContent = "Copied";
    live.textContent = "Prompt copied";
  } catch {
    btn.textContent = "Select the prompt to copy";
  }
  setTimeout(() => (btn.textContent = "Copy prompt"), 1600);
});
</script>
</body>
</html>
`;
}

function renderCell(cell: Cell, assets: PageAssets): string {
  let frame: string;
  if (cell.status === "done" && cell.clip) {
    const poster = assets.poster(cell);
    frame = `<div class="frame"><video src="${esc(assets.clip(cell))}"${poster ? ` poster="${esc(poster)}"` : ""} muted loop playsinline preload="none" aria-label="${esc(cell.verb)}: ${esc(cell.prompt)}"></video></div>`;
  } else if (cell.status === "failed") {
    frame = `<div class="frame failed"><p class="empty">Failed: ${esc(shorten(cell.error ?? "no reason given"))}</p></div>`;
  } else {
    const text = cell.status === "submitted" ? "Still generating" : cell.error ? `Not sent: ${shorten(cell.error)}` : "Not generated yet";
    frame = `<div class="frame"><p class="empty">${esc(text)}</p></div>`;
  }
  const cost = cell.status === "done" ? `${cell.cost_estimated ? "about " : ""}${money(cell.cost_usd ?? 0)}${cell.wall_time_s ? ` · ${Math.round(cell.wall_time_s)} s` : ""}` : "";
  return `
        <li class="cell" id="${esc(cell.id)}">
          ${frame}
          <h3 class="verb">${esc(cell.verb)}</h3>
          <p class="prompt">${esc(cell.prompt)}</p>
          <div class="meta"><button type="button" class="copy" data-prompt="${esc(cell.prompt)}">Copy prompt</button><span>${esc(cost)}</span></div>
        </li>`;
}

export function esc(s: string): string {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");
}

function money(usd: number): string {
  return `$${usd.toFixed(usd < 0.1 && usd > 0 ? 3 : 2)}`;
}

function slug(s: string): string {
  return s.toLowerCase().replace(/[^a-z0-9]+/g, "-");
}

function shorten(s: string): string {
  return s.length > 140 ? `${s.slice(0, 137)}...` : s;
}
