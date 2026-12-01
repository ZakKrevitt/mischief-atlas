/**
 * Rebuilds the page, grid image and GIFs of an existing atlas. Free: no API calls.
 *
 *   npm run page -- media/atlas/village
 *   npm run page -- media/atlas/village --gifs orbit,melt --title "Village atlas"
 */

import { parseArgs } from "node:util";
import { buildAtlas } from "../src/app/build.ts";

const { values, positionals } = parseArgs({
  allowPositionals: true,
  options: { gifs: { type: "string" }, title: { type: "string" } },
});
const dir = positionals[0];
if (!dir) {
  console.error("Usage: npm run page -- media/atlas/<name> [--gifs id,id] [--title text]");
  process.exit(1);
}
await buildAtlas(dir, {
  gifs: values.gifs?.split(",").map((s) => s.trim()).filter(Boolean),
  title: values.title,
  log: (l) => console.log(l),
});
