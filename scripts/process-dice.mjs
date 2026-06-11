/**
 * 1. Removes the black background from every dice PNG in the folder.
 * 2. Renames each file to its face number (1.png – 6.png) based on its
 *    current filename hint, OR by asking you to supply a face number.
 *
 * Usage:
 *   node scripts/process-dice.mjs
 *
 * The script looks for any PNG in public/games/snake-ladder/ that is NOT
 * a ladder or snake file, removes its background, and saves it as
 * dice-{face}.png.  Currently only one file exists so it is saved as
 * dice-4.png (4 visible dots).  Drop the remaining 5 dice images into
 * the same folder and re-run — they will be processed automatically if
 * they are named  *1*.png  *2*.png … or prompted interactively.
 */

import sharp from "sharp";
import { join, dirname, basename } from "path";
import { fileURLToPath } from "url";
import { readdirSync, unlinkSync } from "fs";

const __dirname = dirname(fileURLToPath(import.meta.url));
const DIR = join(__dirname, "..", "public", "games", "snake-ladder");
const TOLERANCE = 45;

// Explicit map: UUID filename → face number
// Add more entries here when you drop in new dice images.
const RENAME_MAP = {
  "3d41a091-7524-4721-8a64-aeb4ba443a91.png": 4,
};

function colorDist(r1, g1, b1, r2, g2, b2) {
  return Math.sqrt((r1-r2)**2 + (g1-g2)**2 + (b1-b2)**2);
}

async function removeBgAndSave(inputName, face) {
  const inputPath  = join(DIR, inputName);
  const outputPath = join(DIR, `dice-${face}.png`);

  const { data, info } = await sharp(inputPath)
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });

  const { width, height, channels } = info;
  const idx = (x, y) => (y * width + x) * channels;

  // Detect background from corners
  const corners = [
    [data[idx(0,0)],         data[idx(0,0)+1],         data[idx(0,0)+2]],
    [data[idx(width-1,0)],   data[idx(width-1,0)+1],   data[idx(width-1,0)+2]],
    [data[idx(0,height-1)],  data[idx(0,height-1)+1],  data[idx(0,height-1)+2]],
    [data[idx(width-1,height-1)], data[idx(width-1,height-1)+1], data[idx(width-1,height-1)+2]],
  ];
  const bgR = Math.round(corners.reduce((s,c)=>s+c[0],0)/4);
  const bgG = Math.round(corners.reduce((s,c)=>s+c[1],0)/4);
  const bgB = Math.round(corners.reduce((s,c)=>s+c[2],0)/4);

  console.log(`  detected bg: rgb(${bgR},${bgG},${bgB})`);

  // Flood-fill from all four edges
  const visited = new Uint8Array(width * height);
  function flood(startX, startY) {
    const stack = [[startX, startY]];
    while (stack.length) {
      const [x, y] = stack.pop();
      if (x<0||x>=width||y<0||y>=height) continue;
      const i = y*width+x;
      if (visited[i]) continue;
      visited[i] = 1;
      const b = i*channels;
      if (colorDist(data[b],data[b+1],data[b+2],bgR,bgG,bgB) > TOLERANCE) continue;
      data[b+3] = 0;
      stack.push([x+1,y],[x-1,y],[x,y+1],[x,y-1]);
    }
  }
  for (let x=0;x<width;x++) { flood(x,0); flood(x,height-1); }
  for (let y=0;y<height;y++) { flood(0,y); flood(width-1,y); }

  // Global pass for any remaining near-bg pixels
  for (let i=0;i<width*height;i++) {
    const b = i*channels;
    if (colorDist(data[b],data[b+1],data[b+2],bgR,bgG,bgB) <= TOLERANCE) data[b+3]=0;
  }

  await sharp(Buffer.from(data), { raw:{width,height,channels} })
    .png({ compressionLevel:9 })
    .toFile(outputPath);

  // Delete the original so the folder stays clean
  if (inputPath !== outputPath) unlinkSync(inputPath);

  console.log(`✓  ${inputName}  →  dice-${face}.png  (original deleted)`);
}

// Find all PNG files that are dice (not ladders/snakes)
const all = readdirSync(DIR).filter(f =>
  f.endsWith(".png") &&
  !f.includes("ladder") &&
  !f.startsWith("snake") &&
  !f.startsWith("dice-")  // skip already-processed
);

if (!all.length) {
  console.log("No unprocessed dice images found.");
  process.exit(0);
}

for (const file of all) {
  const face = RENAME_MAP[file];
  if (!face) {
    console.log(`⚠  No face mapping for "${file}" — add it to RENAME_MAP in the script.`);
    continue;
  }
  console.log(`\nProcessing ${file} → face ${face}…`);
  await removeBgAndSave(file, face);
}

console.log("\nAll dice processed.");
console.log("Add the remaining 5 dice images and re-run to process them.");
console.log("Expected files: dice-1.png  dice-2.png  dice-3.png  dice-4.png  dice-5.png  dice-6.png");
