import { writeFileSync, mkdirSync } from "fs";
import { join } from "path";

// Snake head cell → { body color, highlight color }
const SNAKES = {
  8:  { color: "#3b82f6", light: "#93c5fd" },
  18: { color: "#a855f7", light: "#d8b4fe" },
  26: { color: "#22c55e", light: "#86efac" },
  51: { color: "#06b6d4", light: "#67e8f9" },
  54: { color: "#f59e0b", light: "#fcd34d" },
  56: { color: "#ec4899", light: "#f9a8d4" },
  60: { color: "#14b8a6", light: "#5eead4" },
  75: { color: "#ef4444", light: "#fca5a5" },
  83: { color: "#8b5cf6", light: "#c4b5fd" },
  85: { color: "#f97316", light: "#fdba74" },
  90: { color: "#10b981", light: "#6ee7b7" },
  92: { color: "#e11d48", light: "#fda4af" },
  97: { color: "#0ea5e9", light: "#7dd3fc" },
  99: { color: "#84cc16", light: "#bef264" },
};

// Ladder bottom → top pairs
const LADDER_PAIRS = {
  3: 20, 6: 14, 11: 28, 15: 34, 17: 74, 22: 37,
  38: 59, 49: 67, 57: 76, 61: 78, 73: 86, 81: 98, 88: 91,
};

// Step count based on how many board cells the ladder spans
// diff ≤ 8   → 3 rungs  (very short)
// diff ≤ 17  → 7 rungs  (medium)
// diff ≤ 25  → 8 rungs  (long)
// diff > 25  → 10 rungs (longest)
function getLadderRungs(bottom, top) {
  const diff = top - bottom;
  if (diff <= 8)  return 3;
  if (diff <= 17) return 7;
  if (diff <= 25) return 8;
  return 10;
}

// ── Snake SVG ─────────────────────────────────────────────────────────────────
// viewBox = 200 × 40. Snake points RIGHT → (head on right, tail on left).
// The component will rotate + stretch this image to span head→tail on the board.
function snakeSVG(color, light, variant = 0) {
  const bodies = [
    "M 13 38 C 30 8, 50 10, 64 35 S 98 66, 116 38 S 150 8, 174 35 S 190 43, 196 36",
    "M 13 35 C 28 62, 50 62, 65 36 S 98 5, 115 34 S 145 65, 166 38 S 187 20, 196 35",
    "M 13 40 C 28 14, 49 8, 65 34 S 91 62, 108 42 S 133 11, 151 29 S 177 58, 196 35",
  ];
  const body = bodies[variant % bodies.length];

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 228 72">
  <defs>
    <linearGradient id="headShade" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="${light}" stop-opacity="0.7"/>
      <stop offset="0.45" stop-color="${color}" stop-opacity="0"/>
      <stop offset="1" stop-color="#111827" stop-opacity="0.2"/>
    </linearGradient>
    <linearGradient id="tailFade">
      <stop offset="0" stop-color="black"/>
      <stop offset="0.17" stop-color="white"/>
      <stop offset="1" stop-color="white"/>
    </linearGradient>
    <mask id="tailTaper">
      <rect width="228" height="72" fill="url(#tailFade)"/>
    </mask>
  </defs>
  <!-- Curved spine and soft shadow -->
  <path d="${body}" transform="translate(0 3)" stroke="rgba(0,0,0,0.25)"
        stroke-width="20" fill="none" stroke-linecap="round" stroke-linejoin="round" mask="url(#tailTaper)"/>
  <path d="${body}" stroke="${color}" stroke-width="17" fill="none"
        stroke-linecap="round" stroke-linejoin="round" mask="url(#tailTaper)"/>
  <!-- Highlight and scales follow the full curve -->
  <path d="${body}" stroke="${light}" stroke-width="4.5" fill="none"
        stroke-linecap="round" stroke-linejoin="round" opacity="0.38" mask="url(#tailTaper)"/>
  <path d="${body}" stroke="${light}" stroke-width="6.5" fill="none"
        stroke-linecap="round" stroke-dasharray="2 15" opacity="0.7" mask="url(#tailTaper)"/>
  <!-- Broad, slightly pointed top-view head -->
  <path d="M 192 24 C 204 20, 217 25, 220 36 C 217 47, 204 52, 192 47 C 186 44, 184 28, 192 24 Z"
        fill="${color}" stroke="rgba(17,24,39,0.2)" stroke-width="1.2"/>
  <path d="M 192 24 C 204 20, 217 25, 220 36 C 217 47, 204 52, 192 47 C 186 44, 184 28, 192 24 Z"
        fill="url(#headShade)"/>
  <!-- Eyes and nostrils -->
  <ellipse cx="207" cy="29.5" rx="3.8" ry="3.2" fill="#f8fafc"/>
  <ellipse cx="207" cy="42.5" rx="3.8" ry="3.2" fill="#f8fafc"/>
  <ellipse cx="208.5" cy="29.5" rx="1.3" ry="2.5" fill="#111827"/>
  <ellipse cx="208.5" cy="42.5" rx="1.3" ry="2.5" fill="#111827"/>
  <circle cx="216" cy="32.5" r="1.1" fill="#111827" opacity="0.55"/>
  <circle cx="216" cy="39.5" r="1.1" fill="#111827" opacity="0.55"/>
  <!-- Forked tongue -->
  <path d="M 219 36 L 223 36 M 223 36 L 224 32 M 223 36 L 224 40"
        stroke="#ef4444" stroke-width="1.7" fill="none" stroke-linecap="round"/>
</svg>`;
}

// ── Ladder SVG ────────────────────────────────────────────────────────────────
// viewBox = 30 × 116. Ladder points UP ↑.
// rungCount controls how many steps appear (3 / 7 / 8 / 10).
function ladderSVG(rungCount) {
  const rail   = "#6b3a1f";
  const rung   = "#a0522d";
  const shadow = "rgba(0,0,0,0.25)";

  // Evenly distribute rungCount rungs between y=8 and y=108
  const top  = 8;
  const bot  = 108;
  const ys   = rungCount === 1
    ? [58]
    : Array.from({ length: rungCount }, (_, i) =>
        Math.round(top + (bot - top) * (i / (rungCount - 1)))
      );

  const rungLines = ys
    .map(y => `  <line x1="7" y1="${y}" x2="23" y2="${y}" stroke="${rung}" stroke-width="2.6" stroke-linecap="round"/>`)
    .join("\n");

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 30 116">
  <!-- Rail shadows -->
  <line x1="9.5"  y1="3" x2="9.5"  y2="113" stroke="${shadow}" stroke-width="4"   stroke-linecap="round"/>
  <line x1="22.5" y1="3" x2="22.5" y2="113" stroke="${shadow}" stroke-width="4"   stroke-linecap="round"/>
  <!-- Rails -->
  <line x1="8"  y1="2" x2="8"  y2="112" stroke="${rail}" stroke-width="3.8" stroke-linecap="round"/>
  <line x1="22" y1="2" x2="22" y2="112" stroke="${rail}" stroke-width="3.8" stroke-linecap="round"/>
  <!-- Rail wood grain -->
  <line x1="8"  y1="2" x2="8"  y2="112" stroke="rgba(255,255,255,0.15)" stroke-width="1.2" stroke-linecap="round"/>
  <line x1="22" y1="2" x2="22" y2="112" stroke="rgba(255,255,255,0.15)" stroke-width="1.2" stroke-linecap="round"/>
  <!-- Rungs (${rungCount}) -->
${rungLines}
</svg>`;
}

// ── Write files ───────────────────────────────────────────────────────────────
const dir = join(process.cwd(), "public", "games", "snake-ladder");
mkdirSync(dir, { recursive: true });

for (const [index, [head, { color, light }]] of Object.entries(SNAKES).entries()) {
  const file = join(dir, `snake-${head}.svg`);
  writeFileSync(file, snakeSVG(color, light, index), "utf8");
  console.log(`✓ snake-${head}.svg  (${color})`);
}

for (const [bottomStr, top] of Object.entries(LADDER_PAIRS)) {
  const bottom = parseInt(bottomStr);
  const rungs  = getLadderRungs(bottom, top);
  const file   = join(dir, `ladder-${bottom}.svg`);
  writeFileSync(file, ladderSVG(rungs), "utf8");
  console.log(`✓ ladder-${bottom}.svg  (${bottom}→${top}, diff=${top - bottom}, rungs=${rungs})`);
}

console.log(`\nDone — ${Object.keys(SNAKES).length} snakes + ${Object.keys(LADDER_PAIRS).length} ladders written to public/games/snake-ladder/`);
