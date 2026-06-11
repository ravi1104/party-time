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
function snakeSVG(color, light) {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 40">
  <!-- Drop shadow -->
  <path d="M 22 22 Q 52 7 82 22 Q 112 37 142 22 Q 162 10 174 22"
        stroke="rgba(0,0,0,0.2)" stroke-width="20" fill="none"
        stroke-linecap="round" stroke-linejoin="round"/>
  <!-- Body -->
  <path d="M 22 20 Q 52 5 82 20 Q 112 35 142 20 Q 162 8 174 20"
        stroke="${color}" stroke-width="17" fill="none"
        stroke-linecap="round" stroke-linejoin="round"/>
  <!-- Body sheen -->
  <path d="M 22 20 Q 52 5 82 20 Q 112 35 142 20 Q 162 8 174 20"
        stroke="${light}" stroke-width="7" fill="none"
        stroke-linecap="round" stroke-linejoin="round" opacity="0.45"/>
  <!-- Scale dots along body -->
  <circle cx="52"  cy="11" r="2.5" fill="${light}" opacity="0.6"/>
  <circle cx="82"  cy="20" r="2.5" fill="${light}" opacity="0.6"/>
  <circle cx="112" cy="29" r="2.5" fill="${light}" opacity="0.6"/>
  <circle cx="142" cy="20" r="2.5" fill="${light}" opacity="0.6"/>
  <!-- Head oval -->
  <ellipse cx="186" cy="20" rx="15" ry="13" fill="${color}"/>
  <ellipse cx="186" cy="20" rx="15" ry="13" fill="white" opacity="0.12"/>
  <!-- Eye white + pupil + shine -->
  <circle cx="192" cy="13" r="5.5" fill="white"/>
  <circle cx="193" cy="13" r="2.8" fill="#1e1b4b"/>
  <circle cx="194" cy="12" r="1.1" fill="white"/>
  <!-- Nostril -->
  <circle cx="198" cy="20" r="1.8" fill="${color}" opacity="0.6"/>
  <!-- Tongue -->
  <path d="M 172 22 L 163 22" stroke="#ef4444" stroke-width="2.6" stroke-linecap="round"/>
  <path d="M 163 22 L 157 16" stroke="#ef4444" stroke-width="2"   stroke-linecap="round"/>
  <path d="M 163 22 L 157 28" stroke="#ef4444" stroke-width="2"   stroke-linecap="round"/>
  <!-- Tail taper -->
  <path d="M 22 20 Q 11 18 4 23" stroke="${color}" stroke-width="9"
        fill="none" stroke-linecap="round"/>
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

for (const [head, { color, light }] of Object.entries(SNAKES)) {
  const file = join(dir, `snake-${head}.svg`);
  writeFileSync(file, snakeSVG(color, light), "utf8");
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
