/**
 * Removes the solid background from dice-1.png … dice-6.png in
 * public/games/dice/ — same algorithm as remove-ladder-bg.mjs.
 */

import sharp from "sharp";
import { join, dirname } from "path";
import { fileURLToPath } from "url";

const __dirname = dirname(fileURLToPath(import.meta.url));
const DIR = join(__dirname, "..", "public", "games", "dice");

const FILES = ["dice-1.png", "dice-2.png", "dice-3.png", "dice-4.png", "dice-5.png", "dice-6.png"];

const TOLERANCE = 50;

function colorDist(r1, g1, b1, r2, g2, b2) {
  return Math.sqrt((r1 - r2) ** 2 + (g1 - g2) ** 2 + (b1 - b2) ** 2);
}

async function removeBg(filename) {
  const filePath = join(DIR, filename);

  const { data, info } = await sharp(filePath)
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });

  const { width, height, channels } = info;
  const idx = (x, y) => (y * width + x) * channels;

  // Detect background from corners
  const corners = [
    [data[idx(0, 0)],           data[idx(0, 0) + 1],           data[idx(0, 0) + 2]],
    [data[idx(width-1, 0)],     data[idx(width-1, 0) + 1],     data[idx(width-1, 0) + 2]],
    [data[idx(0, height-1)],    data[idx(0, height-1) + 1],    data[idx(0, height-1) + 2]],
    [data[idx(width-1, height-1)], data[idx(width-1, height-1)+1], data[idx(width-1, height-1)+2]],
  ];
  const bgR = Math.round(corners.reduce((s, c) => s + c[0], 0) / 4);
  const bgG = Math.round(corners.reduce((s, c) => s + c[1], 0) / 4);
  const bgB = Math.round(corners.reduce((s, c) => s + c[2], 0) / 4);

  console.log(`  bg detected: rgb(${bgR}, ${bgG}, ${bgB})`);

  // Flood-fill transparency from all four edges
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
      if (colorDist(data[base], data[base+1], data[base+2], bgR, bgG, bgB) > TOLERANCE) continue;
      data[base + 3] = 0;
      stack.push([x+1, y], [x-1, y], [x, y+1], [x, y-1]);
    }
  }
  for (let x = 0; x < width; x++) { floodFill(x, 0); floodFill(x, height - 1); }
  for (let y = 0; y < height; y++) { floodFill(0, y); floodFill(width - 1, y); }

  // Also kill any remaining near-background pixels globally
  for (let i = 0; i < width * height; i++) {
    const base = i * channels;
    if (colorDist(data[base], data[base+1], data[base+2], bgR, bgG, bgB) <= TOLERANCE) {
      data[base + 3] = 0;
    }
  }

  await sharp(Buffer.from(data), { raw: { width, height, channels } })
    .png({ compressionLevel: 9 })
    .toFile(filePath);

  console.log(`✓ ${filename} — background removed`);
}

for (const file of FILES) {
  console.log(`\nProcessing ${file}…`);
  await removeBg(file);
}

console.log("\nAll dice backgrounds removed!");
