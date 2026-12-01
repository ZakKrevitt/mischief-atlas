/**
 * Turns an atlas folder (atlas.json plus clips/) into what people look at:
 *   atlas.html          the page
 *   web/<id>.mp4, .jpg  light clips and posters for the page
 *   fonts/              the page's font
 *   atlas.png           every cell as one labeled grid image
 *   atlas.svg           the same grid as SVG, when this ffmpeg cannot draw the labels
 *   gifs/<id>.gif       GIF previews of the cells you pick
 * Free: no API calls. Safe to run again at any time.
 */

import { copyFile, mkdir, readdir, writeFile } from "node:fs/promises";
import { existsSync } from "node:fs";
import { join } from "node:path";
import { loadManifest, type Cell } from "./atlas.ts";
import { FONT_DIR, gif, gridImage, gridSvg, hasFfmpeg, webClip } from "./media.ts";
import { renderPage } from "./page.ts";

export interface BuildOptions {
  /** Cell ids to export as GIFs. */
  gifs?: string[];
  title?: string;
  log?: (line: string) => void;
}

export async function buildAtlas(dir: string, opts: BuildOptions = {}) {
  const log = opts.log ?? (() => {});
  const manifest = await loadManifest(dir);
  const ffmpeg = hasFfmpeg();
  if (!ffmpeg) log("ffmpeg not found: the page will use the full-size clips, and the grid image and GIFs are skipped.");

  await mkdir(join(dir, "fonts"), { recursive: true });
  for (const f of await readdir(FONT_DIR)) {
    if (f.endsWith(".woff2") || f === "OFL.txt") await copyFile(join(FONT_DIR, f), join(dir, "fonts", f));
  }

  // The full-size clip when it is here, else the light web copy (a fresh clone has only web/).
  const has = (path: string) => existsSync(join(dir, path));
  const source = (c: Cell) => (c.clip && has(c.clip) ? c.clip : has(`web/${c.id}.mp4`) ? `web/${c.id}.mp4` : undefined);
  const done = manifest.cells.filter((c) => c.status === "done" && source(c));
  const at = manifest.duration * 0.6;
  if (ffmpeg) {
    await mkdir(join(dir, "web"), { recursive: true });
    for (const cell of done) {
      if (!has(`web/${cell.id}.mp4`) || !has(`web/${cell.id}.jpg`)) {
        webClip(join(dir, source(cell)!), join(dir, "web", `${cell.id}.mp4`), join(dir, "web", `${cell.id}.jpg`), at);
      }
    }
  }
  const web = new Set(done.filter((c) => has(`web/${c.id}.mp4`)).map((c) => c.id));

  const html = renderPage(
    manifest,
    {
      clip: (c: Cell) => (web.has(c.id) ? `web/${c.id}.mp4` : source(c) ?? c.clip!),
      poster: (c: Cell) => (has(`web/${c.id}.jpg`) ? `web/${c.id}.jpg` : undefined),
    },
    opts.title,
  );
  await writeFile(join(dir, "atlas.html"), html);
  log(`page: ${join(dir, "atlas.html")}`);

  let grid: { labeled: boolean; cells: number } | undefined;
  if (ffmpeg && done.length) {
    grid = await gridImage(dir, done.map((c) => ({ verb: c.verb, src: source(c)! })), at, join(dir, "atlas.png"));
    if (grid.labeled) {
      log(`grid: ${join(dir, "atlas.png")} (${grid.cells} cells)`);
    } else {
      const svg = join(dir, "atlas.svg");
      await gridSvg(dir, done.filter((c) => has(`web/${c.id}.jpg`)).map((c) => ({ verb: c.verb, poster: `web/${c.id}.jpg` })), svg);
      log(`grid: ${join(dir, "atlas.png")} has no labels (this ffmpeg has no drawtext); labeled version: ${svg}`);
    }
  }

  const gifs: string[] = [];
  if (ffmpeg && opts.gifs?.length) {
    await mkdir(join(dir, "gifs"), { recursive: true });
    for (const id of opts.gifs) {
      const cell = done.find((c) => c.id === id);
      if (!cell) {
        log(`gif: skipped ${id}, no finished clip with that id`);
        continue;
      }
      const out = join(dir, "gifs", `${id}.gif`);
      gif(join(dir, source(cell)!), out);
      gifs.push(out);
    }
    if (gifs.length) log(`gifs: ${gifs.join(", ")}`);
  }
  return { manifest, done: done.length, grid, gifs };
}
