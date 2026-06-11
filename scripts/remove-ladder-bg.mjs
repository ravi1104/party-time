/**
 * Removes the solid background from the 4 ladder PNGs and saves them
 * as transparent PNGs (in-place).
 *
 * Algorithm:
 *  1. Sample the top-left, top-right, bottom-left, bottom-right corners.
 *  2. Pick the most-common corner colour as the background.
 *  3. Walk every pixel — if its Euclidean RGB distance from the background
 *     is within `tolerance`, set alpha = 0 (fully transparent).
 *  4. Also flood-fill from all four edges so interior pockets of background
 *     colour (between rungs etc.) are caught as well.
 */

import sharp from "sharp";
import { join, dirname } from "path";
import { fileURLToPath } from "url";

const __dirname = dirname(fileURLToPath(import.meta.url));
const DIR = join(__dirname, "..", "public", "games", "snake-ladder");

const FILES = [
  "3-step-ladder.png",
  "7-step-ladder.png",
  "8-step-ladder.png",
  "10-step-ladder.png",
];

const TOLERANCE = 40; // colour distance threshold (0-255 Euclidean)

function colorDist(r1, g1, b1, r2, g2, b2) {
  return Math.sqrt((r1 - r2) ** 2 + (g1 - g2) ** 2 + (b1 - b2) ** 2);
}

async function removeBg(filename) {
  const filePath = join(DIR, filename);

  const { data, info } = await sharp(filePath)
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });

  const { width, height, channels } = info; // channels = 4 (RGBA)
  const idx = (x, y) => (y * width + x) * channels;

  // ── Step 1: detect background colour from corners ─────────────────────────
  const corners = [
    [data[idx(0, 0)],         data[idx(0, 0) + 1],         data[idx(0, 0) + 2]],
    [data[idx(width-1, 0)],   data[idx(width-1, 0) + 1],   data[idx(width-1, 0) + 2]],
    [data[idx(0, height-1)],  data[idx(0, height-1) + 1],  data[idx(0, height-1) + 2]],
    [data[idx(width-1, height-1)], data[idx(width-1, height-1)+1], data[idx(width-1, height-1)+2]],
  ];

  // Average the corner colours for a robust background estimate
  const bgR = Math.round(corners.reduce((s, c) => s + c[0], 0) / corners.length);
  const bgG = Math.round(corners.reduce((s, c) => s + c[1], 0) / corners.length);
  const bgB = Math.round(corners.reduce((s, c) => s + c[2], 0) / corners.length);

  console.log(`  bg detected: rgb(${bgR}, ${bgG}, ${bgB})`);

  // ── Step 2: flood-fill transparency from all four edges ───────────────────
  const visited = new Uint8Array(width * height);

  function floodFill(startX, startY) {
    const stack = [[startX, startY]];
    while (stack.length) {
      const [x, y] = stack.pop();
      if (x < 0 || x >= width || y < 0 || y >= height) continue;
      const i = y * width + x;
      if (visited[i]) continue;
      visited[i] = 1;

      const base = i * channels;
      const r = data[base], g = data[base + 1], b = data[base + 2];
      if (colorDist(r, g, b, bgR, bgG, bgB) > TOLERANCE) continue;

      // Make transparent
      data[base + 3] = 0;
      stack.push([x + 1, y], [x - 1, y], [x, y + 1], [x, y - 1]);
    }
  }

  // Flood from all edge pixels
  for (let x = 0; x < width; x++) {
    floodFill(x, 0);
    floodFill(x, height - 1);
  }
  for (let y = 0; y < height; y++) {
    floodFill(0, y);
    floodFill(width - 1, y);
  }

  // ── Step 3: also kill any remaining near-background pixels globally ────────
  for (let i = 0; i < width * height; i++) {
    const base = i * channels;
    const r = data[base], g = data[base + 1], b = data[base + 2];
    if (colorDist(r, g, b, bgR, bgG, bgB) <= TOLERANCE) {
      data[base + 3] = 0;
    }
  }

  // ── Step 4: save back ──────────────────────────────────────────────────────
  await sharp(Buffer.from(data), { raw: { width, height, channels } })
    .png({ compressionLevel: 9 })
    .toFile(filePath);

  console.log(`✓ ${filename} — background removed`);
}

for (const file of FILES) {
  console.log(`\nProcessing ${file}…`);
  await removeBg(file);
}

console.log("\nAll done!");
