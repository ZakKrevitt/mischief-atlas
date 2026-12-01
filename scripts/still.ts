/**
 * Makes a start image from a prompt and saves it to samples/, with the prompt beside it.
 *
 *   npm run still -- --name village --prompt "A wide 16:9 ink illustration of ..."
 *   npm run still -- --name village --prompt-file prompts/village.txt --ref style.png   (match a drawing style)
 *
 * One paid image call (a few cents). Check the result before spending on the atlas.
 */

import { existsSync } from "node:fs";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { parseArgs } from "node:util";
import { makeStill } from "../src/app/still.ts";

if (existsSync(".env")) process.loadEnvFile(".env");

const { values } = parseArgs({
  options: {
    name: { type: "string", default: "start" },
    prompt: { type: "string" },
    "prompt-file": { type: "string" },
    model: { type: "string" },
    ref: { type: "string" },
  },
});
const prompt = values.prompt ?? (values["prompt-file"] ? (await readFile(values["prompt-file"], "utf8")).trim() : undefined);
if (!prompt) {
  console.error('Usage: npm run still -- --name village --prompt "..."  (or --prompt-file path.txt)');
  process.exit(1);
}

const started = Date.now();
const still = await makeStill(prompt, { model: values.model, reference: values.ref });
const ext = still.mime === "image/jpeg" ? "jpg" : still.mime === "image/webp" ? "webp" : "png";
await mkdir("samples", { recursive: true });
const out = join("samples", `${values.name}.${ext}`);
await writeFile(out, still.bytes);
await writeFile(join("samples", `${values.name}.prompt.txt`), `${still.model}${values.ref ? `, style reference ${values.ref}` : ""}\n\n${prompt}\n`);
console.log(`saved ${out} (${still.model}), cost ${still.costUsd === null ? "not reported" : `$${still.costUsd}`}, ${((Date.now() - started) / 1000).toFixed(1)} s`);
console.log("mischief only makes 16:9. If the image is not 16:9 it is center-cropped.");
