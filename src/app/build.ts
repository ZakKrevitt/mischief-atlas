/**
 * Turns an atlas folder (atlas.json plus clips/) into what people look at:
 *   atlas.html          the page
 *   web/<id>.mp4, .jpg  light clips and posters for the page
 *   fonts/              the page's font
 *   atlas.png           every cell as one labeled grid image
 *   gifs/<id>.gif       GIF previews of the cells you pick
 * Free: no API calls. Safe to run again at any time.
 */

import { copyFile, mkdir, readdir, writeFile } from "node:fs/promises";
import { existsSync } from "node:fs";
import { join } from "node:path";
import { loadManifest, type Cell } from "./atlas.ts";
import { FONT_DIR, gif, gridImage, hasFfmpeg, webClip } from "./media.ts";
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

  const done = manifest.cells.filter((c) => c.status === "done" && c.clip && existsSync(join(dir, c.clip)));
  const web = new Set<string>();
  if (ffmpeg) {
    await mkdir(join(dir, "web"), { recursive: true });
    for (const cell of done) {
      const mp4 = join(dir, "web", `${cell.id}.mp4`);
      const jpg = join(dir, "web", `${cell.id}.jpg`);
      if (!existsSync(mp4) || !existsSync(jpg)) webClip(join(dir, cell.clip!), mp4, jpg, manifest.duration * 0.6);
      web.add(cell.id);
    }
  }

  const html = renderPage(
    manifest,
    {
      clip: (c: Cell) => (web.has(c.id) ? `web/${c.id}.mp4` : c.clip!),
      poster: (c: Cell) => (web.has(c.id) ? `web/${c.id}.jpg` : undefined),
    },
    opts.title,
  );
  await writeFile(join(dir, "atlas.html"), html);
  log(`page: ${join(dir, "atlas.html")}`);

  let grid: { labeled: boolean; cells: number } | undefined;
  if (ffmpeg && done.length) {
    grid = await gridImage(dir, manifest, join(dir, "atlas.png"));
    log(`grid: ${join(dir, "atlas.png")} (${grid.cells} cells${grid.labeled ? "" : ", no labels: this ffmpeg has no drawtext"})`);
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
      gif(join(dir, cell.clip!), out);
      gifs.push(out);
    }
    if (gifs.length) log(`gifs: ${gifs.join(", ")}`);
  }
  return { manifest, done: done.length, grid, gifs };
}
