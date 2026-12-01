/**
 * ffmpeg helpers: small web clips and posters for the page, the labeled grid image,
 * GIF previews, and free offline placeholder clips. Each one is skipped with a
 * warning when ffmpeg is not installed; the atlas page still works from the raw clips.
 */

import { execFileSync } from "node:child_process";
import { mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { existsSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import type { Engine, Manifest } from "./atlas.ts";

const HERE = dirname(fileURLToPath(import.meta.url));
export const FONT_DIR = resolve(HERE, "../../assets/fonts");
const LABEL_FONT = join(FONT_DIR, "bricolage-600.ttf");

/** The page's wall and text colours, shared with the grid image. */
export const PAPER = "0x1D2027";
export const INK = "0xF3F1EC";

export function hasFfmpeg(): boolean {
  try {
    execFileSync("ffmpeg", ["-hide_banner", "-version"], { stdio: "ignore" });
    return true;
  } catch {
    return false;
  }
}

export function hasDrawtext(): boolean {
  try {
    return execFileSync("ffmpeg", ["-hide_banner", "-filters"], { encoding: "utf8" }).includes("drawtext");
  } catch {
    return false;
  }
}

function ffmpeg(args: string[]): void {
  execFileSync("ffmpeg", ["-hide_banner", "-loglevel", "error", "-y", ...args], { stdio: ["ignore", "ignore", "pipe"] });
}

/** A light H.264 copy for the page (about 150 to 300 KB for 5 s) plus a poster frame. */
export function webClip(input: string, mp4: string, poster: string, posterAtS: number): void {
  ffmpeg([
    "-i", input, "-an",
    "-vf", "scale=480:-2:flags=lanczos",
    "-c:v", "libx264", "-preset", "slow", "-crf", "30", "-pix_fmt", "yuv420p", "-movflags", "+faststart",
    mp4,
  ]);
  ffmpeg(["-ss", String(posterAtS), "-i", input, "-frames:v", "1", "-vf", "scale=480:-2:flags=lanczos", "-q:v", "4", poster]);
}

/** A looping GIF preview for READMEs, kept under a few MB. */
export function gif(input: string, output: string, width = 400): void {
  ffmpeg([
    "-i", input,
    "-vf", `fps=10,scale=${width}:-1:flags=lanczos,split[a][b];[a]palettegen=max_colors=96[p];[b][p]paletteuse=dither=sierra2_4a`,
    "-loop", "0", output,
  ]);
}

export interface Tile {
  verb: string;
  /** Video to take the frame from, relative to the atlas folder. */
  src: string;
}

/**
 * The atlas as one image: a frame from each clip with its verb underneath, in a grid.
 * Labels need ffmpeg built with drawtext (libfreetype). Without it the PNG has no labels;
 * use gridSvg for a labeled version.
 */
export async function gridImage(dir: string, tiles: Tile[], atS: number, output: string, columns = 10): Promise<{ labeled: boolean; cells: number }> {
  if (tiles.length === 0) return { labeled: false, cells: 0 };
  const labeled = hasDrawtext();
  const tmp = join(dir, ".tiles");
  await rm(tmp, { recursive: true, force: true });
  await mkdir(tmp, { recursive: true });
  for (const [i, tile] of tiles.entries()) {
    const textFile = join(tmp, `${i}.txt`);
    await writeFile(textFile, tile.verb);
    const label = labeled
      ? `,pad=320:228:0:0:color=${PAPER},drawtext=fontfile='${esc(LABEL_FONT)}':textfile='${esc(textFile)}':fontcolor=${INK}:fontsize=22:x=12:y=192`
      : "";
    ffmpeg(["-ss", String(atS), "-i", join(dir, tile.src), "-frames:v", "1", "-vf", `scale=320:180:flags=lanczos${label}`, join(tmp, `${String(i).padStart(3, "0")}.png`)]);
  }
  const rows = Math.ceil(tiles.length / columns);
  ffmpeg([
    "-framerate", "1", "-i", join(tmp, "%03d.png"),
    "-vf", `tile=${columns}x${rows}:margin=16:padding=8:color=${PAPER}`,
    "-frames:v", "1", output,
  ]);
  await rm(tmp, { recursive: true, force: true });
  return { labeled, cells: tiles.length };
}

/**
 * A labeled grid as SVG, with each poster frame embedded, for when ffmpeg cannot draw text.
 * Opens in any browser and renders on GitHub.
 */
export async function gridSvg(dir: string, tiles: { verb: string; poster: string }[], output: string, columns = 10): Promise<number> {
  const w = 320, h = 180, label = 48, gap = 8, margin = 16;
  const rows = Math.ceil(tiles.length / columns);
  const width = margin * 2 + columns * w + (columns - 1) * gap;
  const height = margin * 2 + rows * (h + label) + (rows - 1) * gap;
  const bg = `#${PAPER.slice(2)}`, fg = `#${INK.slice(2)}`;
  const cells: string[] = [];
  for (const [i, t] of tiles.entries()) {
    const x = margin + (i % columns) * (w + gap);
    const y = margin + Math.floor(i / columns) * (h + label + gap);
    const data = (await readFile(join(dir, t.poster))).toString("base64");
    cells.push(`<image x="${x}" y="${y}" width="${w}" height="${h}" preserveAspectRatio="xMidYMid slice" href="data:image/jpeg;base64,${data}"/>` +
      `<text x="${x + 12}" y="${y + h + 32}">${xml(t.verb)}</text>`);
  }
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">` +
    `<rect width="100%" height="100%" fill="${bg}"/>` +
    `<g font-family="Bricolage Grotesque, ui-sans-serif, sans-serif" font-weight="600" font-size="22" fill="${fg}">${cells.join("")}</g></svg>\n`;
  await writeFile(output, svg);
  return tiles.length;
}

function xml(s: string): string {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

/** Escapes a path for an ffmpeg filter argument. */
function esc(path: string): string {
  return path.replace(/\\/g, "/").replace(/:/g, "\\:").replace(/'/g, "\\'");
}

/**
 * A free stand-in for mischief, for trying the pipeline and the page without a key.
 * It makes a slow zoom on the start image with "offline preview" written on it, so
 * nobody mistakes it for real output. Nothing is sent anywhere.
 */
export function offlineEngine(dir: string, manifest: Manifest): Engine {
  let n = 0;
  return {
    async submit(req) {
      n += 1;
      const id = `offline-${n}`;
      const out = join(dir, ".offline", `${id}.mp4`);
      await mkdir(dirname(out), { recursive: true });
      const frames = manifest.duration * 16;
      const zoom = n % 2 ? `min(zoom+0.0025,1.3)` : `if(eq(on,0),1.3,max(zoom-0.0025,1))`;
      const caption = hasDrawtext()
        ? `,drawtext=fontfile='${esc(LABEL_FONT)}':text='offline preview':fontcolor=white:fontsize=28:box=1:boxcolor=black@0.55:boxborderw=10:x=20:y=h-th-24`
        : "";
      ffmpeg([
        "-loop", "1", "-i", String(req.image),
        "-vf", `scale=1664:960,zoompan=z='${zoom}':x='iw/2-(iw/zoom/2)':y='ih/2-(ih/zoom/2)':d=${frames}:s=832x480:fps=16${caption}`,
        "-frames:v", String(frames), "-c:v", "libx264", "-pix_fmt", "yuv420p", out,
      ]);
      return { id, polling_url: out, status: "completed", usage: { cost: 0 } };
    },
    async poll(job) {
      return job;
    },
    async download(job) {
      const { readFile } = await import("node:fs/promises");
      return new Uint8Array(await readFile(job.polling_url));
    },
  };
}
