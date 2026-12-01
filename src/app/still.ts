/**
 * Makes a 16:9 start image from a text prompt with a cheap image model on OpenRouter,
 * for when you have no photo to start from. mischief is image to video only.
 *
 * Uses the chat completions endpoint with image output:
 *   POST /api/v1/chat/completions  { model, messages, modalities: ["image", "text"], image_config: { aspect_ratio: "16:9" } }
 *   -> choices[0].message.images[0].image_url.url  (a data: URL)
 */

import { OPENROUTER_BASE_URL, toImageUrl } from "../mischief.ts";

export const DEFAULT_IMAGE_MODEL = "google/gemini-2.5-flash-image";

export interface StillResult {
  bytes: Uint8Array;
  mime: string;
  costUsd: number | null;
  model: string;
}

export async function makeStill(
  prompt: string,
  opts: { model?: string; apiKey?: string; baseUrl?: string; /** A style reference image (path, URL or bytes). */ reference?: string | Uint8Array } = {},
): Promise<StillResult> {
  const apiKey = opts.apiKey ?? process.env.OPENROUTER_API_KEY;
  if (!apiKey) throw new Error("OPENROUTER_API_KEY is not set. Copy .env.example to .env and add your key.");
  const model = opts.model ?? DEFAULT_IMAGE_MODEL;
  // One paid call. Not retried automatically.
  const res = await fetch(new URL("/api/v1/chat/completions", opts.baseUrl ?? OPENROUTER_BASE_URL), {
    method: "POST",
    headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json", "X-Title": "mischief-atlas" },
    body: JSON.stringify({
      model,
      messages: [{
        role: "user",
        content: opts.reference
          ? [
              { type: "text", text: `${prompt}\n\nMatch the drawing style of the attached reference image. Do not copy its scene or characters.` },
              { type: "image_url", image_url: { url: await toImageUrl(opts.reference) } },
            ]
          : prompt,
      }],
      modalities: ["image", "text"],
      image_config: { aspect_ratio: "16:9" },
    }),
  });
  const text = await res.text();
  if (!res.ok) throw new Error(`OpenRouter ${res.status}: ${text.slice(0, 500)}`);
  const body = JSON.parse(text);
  const url: string | undefined = body?.choices?.[0]?.message?.images?.[0]?.image_url?.url;
  const match = url?.match(/^data:(image\/[a-z+]+);base64,(.+)$/);
  if (!match) throw new Error(`No image in the response from ${model}. Reply was: ${String(body?.choices?.[0]?.message?.content ?? "").slice(0, 300)}`);
  return {
    bytes: new Uint8Array(Buffer.from(match[2]!, "base64")),
    mime: match[1]!,
    costUsd: typeof body?.usage?.cost === "number" ? body.usage.cost : null,
    model,
  };
}
