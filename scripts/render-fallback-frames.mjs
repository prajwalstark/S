#!/usr/bin/env node
/**
 * Renders stills of the real 3D story for the non-WebGL fallback and the poster.
 *
 *   npm run build && npm start            # in one terminal
 *   npm run render:fallback               # in another (BASE_URL defaults to http://localhost:3000)
 *
 * Options (env): BASE_URL, WIDTH (1600), HEIGHT (900), QUALITY (jpeg, 78), ONLY ("0,3,5").
 */
import { createRequire } from "node:module";
import { mkdir, readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const require = createRequire(import.meta.url);
let chromium;
try {
  ({ chromium } = require("playwright"));
} catch {
  ({ chromium } = require("@playwright/test"));
}

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const framesSource = await readFile(path.join(root, "src/components/landing/story-frames.ts"), "utf8");
const points = JSON.parse(`[${framesSource.match(/STORY_FRAME_POINTS = \[([^\]]+)\]/)[1]}]`);

const base = process.env.BASE_URL ?? "http://localhost:3000";
const width = Number(process.env.WIDTH ?? 1600);
const height = Number(process.env.HEIGHT ?? 900);
const quality = Number(process.env.QUALITY ?? 78);
const only = process.env.ONLY ? new Set(process.env.ONLY.split(",").map(Number)) : null;
const outDir = path.join(root, "public/story");
await mkdir(outDir, { recursive: true });

const browser = await chromium.launch({
  args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"],
});
const page = await browser.newPage({ viewport: { width, height }, deviceScaleFactor: 1 });
page.on("pageerror", (e) => console.error("[pageerror]", e.message));

for (const [i, p] of points.entries()) {
  if (only && !only.has(i)) continue;
  const started = Date.now();
  await page.goto(`${base}/?quality=high&frame=${p}`, { waitUntil: "networkidle", timeout: 180_000 });
  await page.waitForSelector("html[data-scene-ready]", { state: "attached", timeout: 180_000 });
  // let the environment map, bloom and depth of field settle
  await page.waitForTimeout(Number(process.env.SETTLE ?? 6000));
  const file = path.join(outDir, `frame-${String(i).padStart(2, "0")}.jpg`);
  await page.screenshot({ path: file, type: "jpeg", quality });
  console.log(`✔ frame ${i} (p=${p}) → ${path.relative(root, file)} in ${((Date.now() - started) / 1000).toFixed(1)}s`);
}

await browser.close();
