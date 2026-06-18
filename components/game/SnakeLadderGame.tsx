"use client";

import { useRef, useState, useEffect } from "react";
import { Trophy, X, Dices } from "lucide-react";
import { cn, type MovieRoomTheme } from "@/components/movie-room/theme";
import type { SLPlayer, SLInvite, SLDiceRoll, SLArena, SLBoard } from "@/hooks/useSnakeLadderGame";
import { playDiceLandTone, playDiceRollTone, playWinSound } from "@/lib/sounds";
import { CelebratePad } from "./EmojiBurst";

// ── Difficulty ─────────────────────────────────────────────────────────────────
export type Difficulty = "easy" | "medium" | "hard";

const ARENAS: Record<SLArena, {
  label: string;
  icon: string;
  description: string;
  shell: string;
  cells: [string, string, string, string];
  text: string;
  line: string;
  glow: string;
}> = {
  classic: { label: "Royal", icon: "C", description: "Golden tournament", shell: "#3b1d08", cells: ["#fef3c7", "#fbbf24", "#fed7aa", "#fb923c"], text: "#5b2106", line: "#92400e", glow: "#f59e0b" },
  ice: { label: "Ice", icon: "I", description: "Frozen crystal", shell: "#082f49", cells: ["#e0f2fe", "#7dd3fc", "#cffafe", "#67e8f9"], text: "#083344", line: "#38bdf8", glow: "#bae6fd" },
  forest: { label: "Forest", icon: "F", description: "Ancient wilds", shell: "#052e16", cells: ["#dcfce7", "#86efac", "#d9f99d", "#84cc16"], text: "#14532d", line: "#15803d", glow: "#4ade80" },
  space: { label: "Space", icon: "S", description: "Galactic void", shell: "#0f082b", cells: ["#312e81", "#4c1d95", "#172554", "#581c87"], text: "#f5d0fe", line: "#a78bfa", glow: "#c084fc" },
  ocean: { label: "Ocean", icon: "O", description: "Deep blue realm", shell: "#042f2e", cells: ["#cffafe", "#22d3ee", "#ccfbf1", "#2dd4bf"], text: "#134e4a", line: "#0891b2", glow: "#67e8f9" },
};


// ── Board helpers ──────────────────────────────────────────────────────────────
// Row 0 = cells 1-10 (bottom), row 9 = cells 91-100 (top).
// Even rows go L→R, odd rows go R→L (classic snakes & ladders zigzag).
function ri(min: number, max: number) { return Math.floor(Math.random() * (max - min + 1)) + min; }
function rowOf(cell: number) { return Math.floor((cell - 1) / 10); }
function colOf(cell: number) { const r = rowOf(cell), p = (cell - 1) % 10; return r % 2 === 0 ? p : 9 - p; }
// Convert a (row, col) pair back to a cell number
function cellAt(row: number, col: number) { return row % 2 === 0 ? row * 10 + 1 + col : row * 10 + 1 + (9 - col); }

// Visual centre of a cell in SVG units (mirrors cellCenter below, used in generator)
function vcell(cell: number): [number, number] {
  const c = colOf(cell), r = rowOf(cell);
  return [(c + 0.5) * 10, (9 - r + 0.5) * 10];
}
function vdist(a: number, b: number) {
  const [ax, ay] = vcell(a), [bx, by] = vcell(b);
  return Math.sqrt((ax - bx) ** 2 + (ay - by) ** 2);
}

// ── Hard-coded base boards ─────────────────────────────────────────────────────
// Every piece is manually verified:
//   • rowDiff ≥ 1  — must cross at least one full row  (no horizontal pieces)
//   • colDiff ≥ 1  — must shift at least one column    (no vertical/straight pieces)
//   • colDiff ≤ rowDiff for ladders   (proportional — never stretched-diagonal)
//   • colDiff ≤ rowDiff+1 for snakes  (S-bend absorbs slight extra angle)
//   • Ladders max 5 rows, snakes max 6 rows
//   • No two pieces share an endpoint cell
// colRef(even): cell=row*10+1+col  colRef(odd): cell=row*10+1+(9-col)
// r0:1c0 2c1 3c2 4c3 5c4 6c5 7c6 8c7 9c8 10c9 | r1:20c0 19c1 18c2 17c3 16c4 15c5 14c6 13c7 12c8 11c9
// r2:21c0 22c1 23c2 24c3 25c4 26c5 27c6 28c7 29c8 30c9 | r3:40c0 39c1 38c2 37c3 36c4 35c5 34c6 33c7 32c8 31c9
// r4:41c0 42c1 43c2 44c3 45c4 46c5 47c6 48c7 49c8 50c9 | r5:60c0 59c1 58c2 57c3 56c4 55c5 54c6 53c7 52c8 51c9
// r6:61c0 62c1 63c2 64c3 65c4 66c5 67c6 68c7 69c8 70c9 | r7:80c0 79c1 78c2 77c3 76c4 75c5 74c6 73c7 72c8 71c9
// r8:81c0 82c1 83c2 84c3 85c4 86c5 87c6 88c7 89c8 90c9 | r9:99c1 98c2 97c3 96c4 95c5 94c6 93c7 92c8 91c9
const BASE_BOARDS: Record<Difficulty, SLBoard> = {
  easy: {
    ladders: { 4:54, 9:27, 20:42, 22:43, 32:51, 44:63, 66:85 },
    //         r0c3→r5c6(5r,3c) r0c8→r2c6(2r,2c) r1c0→r4c1(3r,1c)
    //         r2c1→r4c2(2r,1c) r3c8→r5c9(2r,1c) r4c3→r6c2(2r,1c) r6c5→r8c4(2r,1c)
    snakes: { 87:28, 73:55, 62:38, 97:78, 25:6, 40:18, 71:48 },
    //        r8c6→r2c7(6r,1c)lucky r7c7→r5c5(2r,2c) r6c1→r3c2(3r,1c) r9c3→r7c2(2r,1c)
    //        r2c4→r0c5(2r,1c) r3c0→r1c2(2r,2c) r7c9→r4c7(3r,2c)
  },
  medium: {
    ladders: { 4:43, 14:53, 30:68, 51:72, 67:86, 79:98 },
    //         r0c3→r4c2(4r,1c) r1c6→r5c7(4r,1c) r2c9→r6c7(4r,2c)
    //         r5c9→r7c8(2r,1c) r6c6→r8c5(2r,1c) r7c1→r9c2(2r,1c)
    snakes: { 85:26, 99:78, 45:24, 74:48, 62:23, 37:16 },
    //        r8c4→r2c5(6r,1c)lucky r9c1→r7c2(2r,1c) r4c4→r2c3(2r,1c)
    //        r7c6→r4c7(3r,1c) r6c1→r2c2(4r,1c) r3c3→r1c4(2r,1c)
  },
  hard: {
    ladders: { 6:45, 22:58, 48:67, 2:24 },
    //         r0c5→r4c4(4r,1c) r2c1→r5c2(3r,1c) r4c7→r6c6(2r,1c) r0c1→r2c3(2r,2c)
    snakes: { 90:29, 83:44, 71:32, 94:73, 64:43, 52:33, 86:57 },
    //        r8c9→r2c8(6r,1c)lucky r8c2→r4c3(4r,1c) r7c9→r3c8(4r,1c)
    //        r9c6→r7c7(2r,1c) r6c3→r4c2(2r,1c) r5c8→r3c7(2r,1c) r8c5→r5c3(3r,2c)
  },
};

// ── Shuffle board generator ────────────────────────────────────────────────────
// Used only when the Shuffle button is pressed. Generates a random board that
// follows the same visual-quality rules as the hard-coded boards above.
function generateBoard(diff: Difficulty): SLBoard {
  const occ = new Set<number>([1, 100]);
  const snakes: Record<number, number> = {};
  const ladders: Record<number, number> = {};

  function free(cell: number, minD: number): boolean {
    if (occ.has(cell) || cell < 1 || cell > 99) return false;
    for (const c of occ) if (vdist(cell, c) < minD) return false;
    return true;
  }

  // Snake: head in [h1,h2], drops minRows..maxRows rows.
  // Column shift is capped at rowDiff+1 so the image never looks stretched-diagonal.
  function ts(h1: number, h2: number, minRows: number, maxRows: number, minD = 13) {
    for (let i = 0; i < 300; i++) {
      const h = ri(h1, h2); if (!free(h, minD)) continue;
      const hRow = rowOf(h), hCol = colOf(h);
      if (hRow < minRows) continue;
      const rDiff = ri(minRows, Math.min(maxRows, hRow));
      const tRow  = hRow - rDiff;
      // colDiff must be 1..rDiff+1 — no straight vertical
      const maxC  = Math.min(9, hCol + (rDiff + 1));
      const minC  = Math.max(0, hCol - (rDiff + 1));
      let tCol    = ri(minC, maxC);
      if (tCol === hCol) tCol = (hCol > 0) ? hCol - 1 : hCol + 1;
      if (tCol < 0 || tCol > 9 || tCol === hCol) continue;
      const t     = cellAt(tRow, tCol);
      if (!free(t, minD) || t >= h) continue;
      snakes[h] = t; occ.add(h); occ.add(t); return;
    }
  }

  // Ladder: bottom in [b1,b2], climbs minRows..maxRows rows.
  // Column shift is capped at rowDiff so ladders stay proportional (not diagonal).
  function tl(b1: number, b2: number, minRows: number, maxRows: number, minD = 13) {
    for (let i = 0; i < 300; i++) {
      const b = ri(b1, b2); if (!free(b, minD)) continue;
      const bRow = rowOf(b), bCol = colOf(b);
      const minTR = bRow + minRows, maxTR = Math.min(9, bRow + maxRows);
      if (minTR > 9) continue;
      const tRow  = ri(minTR, maxTR);
      const rDiff = tRow - bRow;
      // colDiff must be 1..rowDiff — no straight vertical, proportional only
      const maxC  = Math.min(9, bCol + rDiff);
      const minC  = Math.max(0, bCol - rDiff);
      let tCol    = ri(minC, maxC);
      if (tCol === bCol) tCol = (bCol > 0) ? bCol - 1 : bCol + 1;
      if (tCol < 0 || tCol > 9 || tCol === bCol) continue;
      const t     = cellAt(tRow, tCol);
      if (t === 100 || !free(t, minD) || t <= b) continue;
      ladders[b] = t; occ.add(b); occ.add(t); return;
    }
  }

  if (diff === "easy") {
    ts(72, 95, 4, 6, 16);                          // lucky snake (6 rows)
    ts(21, 45, 1, 2); ts(46, 68, 1, 2); ts(60, 87, 1, 2);
    ts(11, 30, 1, 2); ts(48, 65, 2, 3); ts(68, 88, 2, 3);
    tl(11, 50, 3, 5, 16);                          // lucky ladder (5 rows)
    tl(1, 18, 1, 2); tl(19, 36, 1, 2); tl(37, 54, 1, 2); tl(55, 68, 1, 2); tl(65, 79, 1, 2);
  } else if (diff === "medium") {
    ts(75, 95, 5, 7, 16);
    ts(16, 38, 1, 3); ts(35, 55, 1, 3); ts(52, 68, 1, 3); ts(65, 80, 1, 3); ts(74, 88, 1, 3);
    tl(21, 55, 3, 5, 16);
    tl(1, 22, 1, 2); tl(23, 44, 1, 2); tl(45, 62, 1, 2); tl(60, 78, 1, 2); tl(1, 20, 1, 2);
  } else {
    ts(78, 95, 6, 8, 16);
    ts(15, 30, 2, 4); ts(28, 45, 2, 4); ts(43, 58, 2, 4);
    ts(64, 76, 2, 4); ts(72, 84, 2, 4); ts(80, 90, 2, 4);
    tl(31, 60, 2, 3, 16);
    tl(1, 30, 1, 2); tl(31, 65, 1, 2); tl(1, 29, 1, 2);
  }
  return { snakes, ladders };
}

// ── Board constants ────────────────────────────────────────────────────────────
// All in SVG user units (viewBox 0 0 100 100)
const LADDER_W = 6;    // ladder image width
const LADDER_H_MIN = LADDER_W * 2.4; // minimum height
const SNAKE_H = 6;     // snake image height (perpendicular to body)
const DICE_EMOJI = ["", "⚀", "⚁", "⚂", "⚃", "⚄", "⚅"];

// ── Ladder image selection ─────────────────────────────────────────────────────
function ladderSrc(bottom: number, top: number): string {
  const diff = top - bottom;
  if (diff <= 8) return "/games/snake-ladder/3-step-ladder.png";
  if (diff <= 17) return "/games/snake-ladder/7-step-ladder.png";
  if (diff <= 25) return "/games/snake-ladder/8-step-ladder.png";
  if (diff <= 40) return "/games/snake-ladder/10-step-ladder.png";
  return "/games/snake-ladder/20-step-ladder.png";
}

// ── Geometry ───────────────────────────────────────────────────────────────────
function cellCenter(cell: number): { cx: number; cy: number } {
  const boardRow = Math.floor((cell - 1) / 10);
  const posInRow = (cell - 1) % 10;
  const col = boardRow % 2 === 0 ? posInRow : 9 - posInRow;
  return { cx: (col + 0.5) * 10, cy: (9 - boardRow + 0.5) * 10 };
}

// ── Grid cell data ─────────────────────────────────────────────────────────────
const SORTED_CELLS = (() => {
  const out: { cell: number; svgRow: number; col: number }[] = [];
  for (let row = 1; row <= 10; row++) {
    for (let col = 1; col <= 10; col++) {
      const boardRow = 10 - row;
      const posInRow = boardRow % 2 === 0 ? col - 1 : 10 - col;
      const cell = boardRow * 10 + posInRow + 1;
      out.push({ cell, svgRow: row - 1, col: col - 1 });
    }
  }
  return out;
})();

// ── Dice display ───────────────────────────────────────────────────────────────
function DiceDisplay({ face, rolling, arenaGlow = "#f59e0b" }: {
  face: number;
  rolling: boolean;
  arenaGlow?: string;
}) {
  const [imgOk, setImgOk] = useState(true);
  const [prevFace, setPrevFace] = useState(face);
  if (prevFace !== face) { setPrevFace(face); setImgOk(true); }

  if (!face) return <div className="flex h-14 w-14 items-center justify-center text-4xl select-none">🎲</div>;
  return (
    <div
      className="relative flex h-14 w-14 items-center justify-center"
      style={rolling ? { filter: `drop-shadow(0 0 10px ${arenaGlow})` } : undefined}
    >
      {imgOk ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img key={face} src={`/games/dice/dice-${face}.png`} alt={`Dice ${face}`}
          className="h-full w-full object-contain" onError={() => setImgOk(false)} />
      ) : (
        <span className="text-4xl select-none">{DICE_EMOJI[face]}</span>
      )}
    </div>
  );
}

// ── Types ──────────────────────────────────────────────────────────────────────
export interface SnakeLadderGameProps {
  theme: MovieRoomTheme;
  connected: boolean;
  players: SLPlayer[];
  gameStarted: boolean;
  gameEnded: boolean;
  winner: SLPlayer | null;
  currentTurnIndex: number;
  mySocketId: string;
  lastRoll: SLDiceRoll | null;
  waitingForPlayers: boolean;
  gameInvite: SLInvite | null;
  startError: string;
  serverDifficulty?: Difficulty;
  serverArena?: SLArena;
  serverBoard?: SLBoard;
  boardShuffleKey?: number;
  onRollDice: () => void;
  onRequestStart: (difficulty: Difficulty, withBot: boolean, board: SLBoard, arena: SLArena) => void;
  onShuffle: (board: SLBoard, difficulty: Difficulty) => void;
  onDismissInvite?: () => void;
  onStopGame: () => void;
  onPlayAgain: () => void;
  onExit: () => void;
}

// ── Animated player tokens (HTML overlay — stable keys → CSS left/top transition) ──
function PlayerTokensOverlay({
  players, displayPositions, teleportOutId, teleportInId, bouncingId, currentTurnId,
}: {
  players: SLPlayer[];
  displayPositions: Record<string, number>;
  teleportOutId: string | null;
  teleportInId: string | null;
  bouncingId: string | null;
  currentTurnId: string | null;
}) {
  // Build cell→players map so we can compute per-cell offsets.
  const posToPlayers: Record<number, SLPlayer[]> = {};
  for (const p of players) {
    const pos = displayPositions[p.id] ?? p.pos;
    if (!posToPlayers[pos]) posToPlayers[pos] = [];
    posToPlayers[pos].push(p);
  }
  const OFFSETS = [{ x: -1.6, y: -1.6 }, { x: 1.6, y: -1.6 }, { x: -1.6, y: 1.6 }, { x: 1.6, y: 1.6 }];

  return (
    // Exact same inset as the <svg> so left/top % maps to SVG coordinates.
    <div className="pointer-events-none absolute inset-1 h-[calc(100%-0.5rem)] w-[calc(100%-0.5rem)] rounded-lg overflow-visible">
      {players.map(p => {
        const pos = displayPositions[p.id] ?? p.pos;
        const cellmates = posToPlayers[pos] ?? [];
        const idx = cellmates.indexOf(p);
        const off = cellmates.length > 1 ? OFFSETS[idx] : { x: 0, y: 0 };
        const { cx, cy } = cellCenter(pos);
        const left = cx + off.x;
        const top = cy + off.y;
        const isTeleporting = teleportOutId === p.id || teleportInId === p.id;
        const animClass =
          teleportOutId === p.id ? "sl-token-tele-out" :
            teleportInId === p.id ? "sl-token-tele-in" :
              bouncingId === p.id ? "sl-token-bouncing" : "";

        return (
          // Outer: handles position. Key is STABLE (no pos) → CSS transition animates movement.
          <div
            key={`token-${p.id}`}
            style={{
              position: "absolute",
              left: `${left}%`,
              top: `${top}%`,
              width: "5.6%",
              height: "5.6%",
              transform: "translate(-50%, -50%)",
              transition: isTeleporting
                ? "none"
                : "left 220ms cubic-bezier(0.34,1.56,0.64,1), top 220ms cubic-bezier(0.34,1.56,0.64,1)",
              zIndex: p.id === currentTurnId ? 10 : 1,
            }}
          >
            {/* Inner: receives scale animations (tele-out/in/bounce) without fighting position */}
            <div
              className={`sl-token-inner${animClass ? ` ${animClass}` : ""}`}
              style={{ position: "relative", width: "100%", height: "100%" }}
            >
              {/* Pulsing ring for current-turn player */}
              {p.id === currentTurnId && (
                <div
                  className="sl-token-ring-html"
                  style={{
                    position: "absolute",
                    inset: "-22%",
                    borderRadius: "50%",
                    border: `2px solid ${p.color}`,
                  }}
                />
              )}
              {/* Drop shadow */}
              <div style={{
                position: "absolute",
                inset: 0,
                borderRadius: "50%",
                background: "rgba(0,0,0,0.38)",
                transform: "translate(6%,8%)",
                filter: "blur(1px)",
              }} />
              {/* Token circle with avatar */}
              <div style={{
                position: "absolute",
                inset: 0,
                borderRadius: "50%",
                background: p.color,
                border: "2px solid white",
                overflow: "hidden",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                boxShadow: "0 1px 5px rgba(0,0,0,0.45)",
              }}>
                {p.id !== "sl-bot" && p.avatar ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={p.avatar}
                    alt={p.name}
                    style={{ width: "100%", height: "100%", objectFit: "cover", display: "block" }}
                    draggable={false}
                  />
                ) : (
                  <span style={{
                    color: "white",
                    fontWeight: "bold",
                    fontSize: "55%",
                    lineHeight: 1,
                    userSelect: "none",
                  }}>
                    {p.id === "sl-bot" ? "🤖" : p.name[0]?.toUpperCase()}
                  </span>
                )}
              </div>
            </div>
          </div>
        );
      })}
    </div>
  );
}

// ── Winner screen component ────────────────────────────────────────────────────
function WinnerScreen({ winner, players, theme, onPlayAgain, onExit }: {
  winner: SLPlayer;
  players: SLPlayer[];
  theme: MovieRoomTheme;
  onPlayAgain: () => void;
  onExit: () => void;
}) {
  useEffect(() => { playWinSound(); }, []);

  return (
    <div className="relative flex h-full w-full flex-col items-center justify-center gap-4 rounded-xl bg-slate-950 text-white">
      <button className="absolute right-3 top-3 rounded-full p-1.5 text-white/50 hover:bg-white/10 hover:text-white" onClick={onExit}><X size={15} /></button>
      <Trophy size={48} className="text-yellow-400" />
      <p className="text-2xl font-black tracking-tight">{winner.name} wins!</p>
      <div className="flex w-56 flex-col gap-1">
        {[...players].sort((a, b) => a.id === winner.id ? -1 : b.id === winner.id ? 1 : b.pos - a.pos).map((p, i) => (
          <div key={p.id} className="flex items-center gap-2 rounded-lg bg-white/10 px-3 py-1.5 text-sm font-semibold">
            <span>{i === 0 ? "🥇" : i === 1 ? "🥈" : i === 2 ? "🥉" : `${i + 1}.`}</span>
            <span className="h-3 w-3 shrink-0 rounded-full border border-white/30" style={{ backgroundColor: p.color }} />
            <span className="flex-1 truncate">{p.name}</span>
            <span className="text-xs opacity-50">sq {p.pos}</span>
          </div>
        ))}
      </div>
      <CelebratePad className="flex flex-wrap justify-center gap-2 rounded-xl border border-white/10 bg-white/5 px-3 py-2" />
      <div className="flex gap-2">
        <button className={cn("rounded-lg px-5 py-2 text-sm font-bold active:scale-95", theme.button)} onClick={onPlayAgain}>Play again</button>
        <button className={cn("rounded-lg border px-4 py-2 text-sm font-bold hover:bg-white/10", theme.softButton)} onClick={onExit}>Exit</button>
      </div>
    </div>
  );
}

// ── Main component ─────────────────────────────────────────────────────────────
export function SnakeLadderGame({
  theme, connected, players, gameStarted, gameEnded, winner,
  currentTurnIndex, mySocketId, lastRoll, waitingForPlayers, gameInvite,
  startError, serverDifficulty, serverArena, serverBoard, boardShuffleKey,
  onRollDice, onRequestStart, onShuffle, onDismissInvite, onStopGame, onPlayAgain, onExit,
}: SnakeLadderGameProps) {
  // ── Difficulty / bot ────────────────────────────────────────────────────────
  const [difficulty, setDifficulty] = useState<Difficulty>("medium");
  const [gameDifficulty, setGameDifficulty] = useState<Difficulty>("medium");
  const [arena, setArena] = useState<SLArena>("classic");
  const [gameArena, setGameArena] = useState<SLArena>("classic");
  const [preparingArena, setPreparingArena] = useState(false);
  const [localBoard, setLocalBoard] = useState<SLBoard>(BASE_BOARDS.medium);

  // ── My dice ─────────────────────────────────────────────────────────────────
  const [rolling, setRolling] = useState(false);
  const [displayFace, setDisplayFace] = useState(0);
  const shuffleRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const rollRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const pendingRollRef = useRef<number | null>(null);
  const rollActiveRef = useRef(false);
  const pendingMoveRef = useRef<(() => void) | null>(null);

  // ── Opponent / bot dice (left corner) ───────────────────────────────────────
  const [opponentFace, setOpponentFace]           = useState(0);
  const [opponentRolling, setOpponentRolling]     = useState(false);
  const [opponentAnimating, setOpponentAnimating] = useState(false);
  const opponentShuffleRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const opponentRollRef    = useRef<ReturnType<typeof setTimeout>  | null>(null);

  // ── Token animation ─────────────────────────────────────────────────────────
  const [displayPositions, setDisplayPositions] = useState<Record<string, number>>({});
  const [teleportOutId, setTeleportOutId] = useState<string | null>(null);
  const [teleportInId, setTeleportInId] = useState<string | null>(null);
  const [bouncingId, setBouncingId] = useState<string | null>(null);
  const [activeLandingCell, setActiveLandingCell] = useState<number | null>(null);
  const [teleportAnimKey, setTeleportAnimKey] = useState(0);
  const timers = useRef<ReturnType<typeof setTimeout>[]>([]);

  // ── Delayed event message (shown only after animation completes) ─────────────
  const [displayMsg, setDisplayMsg] = useState<{ text: string; event: string } | null>(null);

  function cancelAllTimers() { timers.current.forEach(clearTimeout); timers.current = []; }

  useEffect(() => {
    setDisplayPositions(prev => {
      const next: Record<string, number> = {};
      for (const p of players) next[p.id] = prev[p.id] ?? p.pos;
      return next;
    });
  }, [players]);

  useEffect(() => {
    if (!gameStarted) return;
    cancelAllTimers();
    setLocalBoard(BASE_BOARDS[difficulty]);
    setGameDifficulty(serverDifficulty ?? difficulty);
    setGameArena(serverArena ?? arena);
    setTeleportOutId(null); setTeleportInId(null); setBouncingId(null); setActiveLandingCell(null);
    const init: Record<string, number> = {};
    for (const p of players) init[p.id] = p.pos;
    setDisplayPositions(init);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [gameStarted]);

  async function prepareAndStart(useBot: boolean) {
    if (preparingArena) return;
    setPreparingArena(true);
    const sources = [
      "/games/snake-ladder/snake.svg",
      "/games/snake-ladder/snake-lucky.svg",
      ...[8, 18, 26, 51, 54, 56, 60, 75, 83, 85, 90, 92, 97, 99]
        .map(head => `/games/snake-ladder/snake-${head}.svg`),
      ...Array.from({ length: 6 }, (_, i) => `/games/dice/dice-${i + 1}.png`),
      "/games/snake-ladder/3-step-ladder.png",
      "/games/snake-ladder/7-step-ladder.png",
      "/games/snake-ladder/8-step-ladder.png",
      "/games/snake-ladder/10-step-ladder.png",
      "/games/snake-ladder/20-step-ladder.png",
    ];
    await Promise.all([
      ...sources.map(src => new Promise<void>(resolve => {
        const image = new Image();
        image.onload = image.onerror = () => resolve();
        image.src = src;
      })),
      new Promise(resolve => setTimeout(resolve, 1100)),
    ]);
    onRequestStart(difficulty, useBot, localBoard, arena);
    setPreparingArena(false);
  }

  useEffect(() => {
    if (!lastRoll) return;
    playDiceLandTone();
    cancelAllTimers();
    setDisplayMsg(null);
    setTeleportOutId(null); setTeleportInId(null); setBouncingId(null); setActiveLandingCell(null);

    const { playerId, fromPos, toPos, event, roll } = lastRoll;

    const pname = players.find(p => p.id === playerId)?.name ?? "";
    const landed = fromPos + roll;
    const msgText =
      event === "snake"  ? `🐍 ${pname} hit a snake! ${landed}→${toPos}` :
      event === "ladder" ? `🪜 ${pname} climbed a ladder! ${landed}→${toPos}` :
      event === "bounce" ? `🚫 ${pname} stays — too close to 100!` :
      `${pname} moved to ${toPos}`;

    const move = () => {
      if (event === "bounce") {
        setBouncingId(playerId);
        setDisplayMsg({ text: msgText, event });
        return;
      }

      const STEP_MS = 260;
      for (let i = 1; i <= roll; i++) {
        const cell = fromPos + i;
        timers.current.push(setTimeout(() => {
          setDisplayPositions(prev => ({ ...prev, [playerId]: cell }));
        }, i * STEP_MS));
      }

      if (event === "snake" || event === "ladder") {
        const landingCell = fromPos + roll;
        const arrivalMs = roll * STEP_MS;
        timers.current.push(setTimeout(() => {
          setTeleportOutId(playerId);
          setActiveLandingCell(landingCell);
          setTeleportAnimKey(k => k + 1);
        }, arrivalMs + 500));
        timers.current.push(setTimeout(() => {
          setTeleportOutId(null); setActiveLandingCell(null);
          setDisplayPositions(prev => ({ ...prev, [playerId]: toPos }));
          setTeleportInId(playerId);
        }, arrivalMs + 500 + 650));
        timers.current.push(setTimeout(() => {
          setTeleportInId(null);
          setDisplayMsg({ text: msgText, event }); // show after teleport lands
        }, arrivalMs + 500 + 650 + 900));
      } else {
        // Normal move: show message when token reaches final cell
        timers.current.push(setTimeout(() => {
          setDisplayMsg({ text: msgText, event });
        }, roll * STEP_MS));
      }
    };

    const isMyRoll = playerId === mySocketId;

    if (isMyRoll && rollActiveRef.current) {
      // My dice is animating — queue my move; only reset my own starting position
      pendingRollRef.current = roll;
      setDisplayPositions(prev => ({ ...prev, [playerId]: fromPos }));
      pendingMoveRef.current = move;
    } else if (!isMyRoll && rollActiveRef.current) {
      // Opponent/bot rolled while MY dice is still animating.
      // Don't touch pendingMoveRef (my move is queued) or pendingRollRef (my roll result).
      // Position opponent at their start cell and run their dice animation independently.
      setDisplayPositions(prev => ({ ...prev, [playerId]: fromPos }));
      setOpponentFace(0);
      setOpponentRolling(true);
      setOpponentAnimating(true);
      if (opponentShuffleRef.current) clearInterval(opponentShuffleRef.current);
      opponentShuffleRef.current = setInterval(() => {
        setOpponentFace(Math.floor(Math.random() * 6) + 1);
      }, 180);
      if (opponentRollRef.current) clearTimeout(opponentRollRef.current);
      opponentRollRef.current = setTimeout(() => {
        if (opponentShuffleRef.current) { clearInterval(opponentShuffleRef.current); opponentShuffleRef.current = null; }
        setOpponentFace(roll);
        setOpponentRolling(false);
        move();
        const moveDuration = roll * 260 +
          (event === "snake" || event === "ladder" ? 500 + 650 + 900 : 0);
        timers.current.push(setTimeout(() => setOpponentAnimating(false), moveDuration));
      }, 1500);
    } else {
      // Opponent / bot roll with my dice NOT animating — normal flow
      pendingRollRef.current = roll;
      setDisplayPositions(prev => {
        const next = { ...prev };
        for (const p of players) { if (p.id !== playerId) next[p.id] = p.pos; }
        next[playerId] = fromPos;
        return next;
      });
      rollActiveRef.current = true;
      pendingMoveRef.current = move;
      setOpponentFace(0);
      setOpponentRolling(true);
      setOpponentAnimating(true);
      if (opponentShuffleRef.current) clearInterval(opponentShuffleRef.current);
      opponentShuffleRef.current = setInterval(() => {
        setOpponentFace(Math.floor(Math.random() * 6) + 1);
      }, 180);
      if (opponentRollRef.current) clearTimeout(opponentRollRef.current);
      opponentRollRef.current = setTimeout(() => {
        rollActiveRef.current = false;
        if (opponentShuffleRef.current) { clearInterval(opponentShuffleRef.current); opponentShuffleRef.current = null; }
        setOpponentFace(pendingRollRef.current ?? roll);
        setOpponentRolling(false);
        if (pendingMoveRef.current) {
          pendingMoveRef.current();
          pendingMoveRef.current = null;
        }
        const moveDuration = roll * 260 +
          (event === "snake" || event === "ladder" ? 500 + 650 + 900 : 0);
        timers.current.push(setTimeout(() => setOpponentAnimating(false), moveDuration));
      }, 1500);
    }

    return cancelAllTimers;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lastRoll]);

  useEffect(() => () => {
    if (shuffleRef.current) clearInterval(shuffleRef.current);
    if (rollRef.current) clearTimeout(rollRef.current);
    if (opponentShuffleRef.current) clearInterval(opponentShuffleRef.current);
    if (opponentRollRef.current) clearTimeout(opponentRollRef.current);
    cancelAllTimers();
  }, []);

  // ── Full reset when board is shuffled ───────────────────────────────────────
  useEffect(() => {
    if (!boardShuffleKey) return;
    cancelAllTimers();
    if (shuffleRef.current) { clearInterval(shuffleRef.current); shuffleRef.current = null; }
    if (rollRef.current) { clearTimeout(rollRef.current); rollRef.current = null; }
    if (opponentShuffleRef.current) { clearInterval(opponentShuffleRef.current); opponentShuffleRef.current = null; }
    if (opponentRollRef.current) { clearTimeout(opponentRollRef.current); opponentRollRef.current = null; }
    rollActiveRef.current = false;
    pendingRollRef.current = null;
    pendingMoveRef.current = null;
    setRolling(false);
    setDisplayFace(0);
    setOpponentFace(0);
    setOpponentRolling(false);
    setOpponentAnimating(false);
    setTeleportOutId(null);
    setTeleportInId(null);
    setBouncingId(null);
    setActiveLandingCell(null);
    const init: Record<string, number> = {};
    for (const p of players) init[p.id] = 1;
    setDisplayPositions(init);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [boardShuffleKey]);

  function handleRoll() {
    if (!isMyTurn || rolling) return;
    setRolling(true);
    rollActiveRef.current = true;
    pendingRollRef.current = null;
    playDiceRollTone();
    onRollDice();

    if (shuffleRef.current) clearInterval(shuffleRef.current);
    shuffleRef.current = setInterval(() => {
      setDisplayFace(Math.floor(Math.random() * 6) + 1);
    }, 180);

    if (rollRef.current) clearTimeout(rollRef.current);
    rollRef.current = setTimeout(() => {
      rollActiveRef.current = false;
      if (shuffleRef.current) { clearInterval(shuffleRef.current); shuffleRef.current = null; }
      if (pendingRollRef.current !== null) {
        setDisplayFace(pendingRollRef.current);
        setRolling(false);
      }
      // else server hasn't responded yet — useEffect will finish when it arrives
      if (pendingMoveRef.current) {
        const fn = pendingMoveRef.current;
        pendingMoveRef.current = null;
        // pause so the result shows before the token starts moving (mirrors bot server delay)
        setTimeout(fn, 500);
      }
    }, 1500);
  }

  const currentPlayer = players[currentTurnIndex];
  const isMyTurn = currentPlayer?.id === mySocketId;
  const isBotTurn = currentPlayer?.id === "sl-bot";

  const boardData = gameStarted
    ? (serverBoard ?? localBoard)
    : localBoard;
  const activeSnakes = boardData.snakes;
  const activeLadders = boardData.ladders;


  // ── Connecting ──────────────────────────────────────────────────────────────
  if (!connected) return (
    <div className="flex h-full w-full flex-col items-center justify-center gap-3 rounded-xl bg-slate-950 text-white">
      <Dices className="animate-pulse opacity-40" size={40} />
      <p className="text-sm font-semibold opacity-50">Connecting…</p>
    </div>
  );

  // ── Winner screen ───────────────────────────────────────────────────────────
  if (gameEnded && winner) return (
    <WinnerScreen winner={winner} players={players} theme={theme} onPlayAgain={onPlayAgain} onExit={onExit} />
  );

  // ── Pre-game ────────────────────────────────────────────────────────────────
  if (preparingArena) {
    const selectedArena = ARENAS[arena];
    return (
      <div className="relative flex h-full w-full flex-col items-center justify-center overflow-hidden rounded-xl text-white"
        style={{ background: `radial-gradient(circle at 50% 35%, ${selectedArena.glow}55, ${selectedArena.shell} 58%, #020617)` }}>
        <div className="absolute h-52 w-52 animate-ping rounded-full border border-white/10" />
        <div className="relative mb-5 grid h-24 w-24 animate-pulse place-items-center rounded-3xl border border-white/20 bg-white/10 text-4xl font-black"
          style={{ boxShadow: `0 0 50px ${selectedArena.glow}66` }}>
          {selectedArena.icon}
        </div>
        <p className="text-xl font-black">Building {selectedArena.label} Arena</p>
        <p className="mt-1 animate-pulse text-xs font-semibold uppercase tracking-[0.3em] text-white/50">Battlefield getting ready</p>
        <div className="mt-5 h-1.5 w-44 overflow-hidden rounded-full bg-white/10">
          <div className="arena-loading-bar h-full rounded-full" style={{ backgroundColor: selectedArena.glow }} />
        </div>
      </div>
    );
  }

  if (!gameStarted) return (
    <div className="relative flex h-full w-full flex-col items-center justify-center gap-2.5 overflow-y-auto rounded-xl bg-slate-950 px-3 py-4 text-white">
      <button className="absolute right-3 top-3 rounded-full p-1.5 text-white/50 hover:bg-white/10 hover:text-white" onClick={onExit}><X size={15} /></button>
      <Dices size={44} className="opacity-70" />
      <p className="text-xl font-black">Snake &amp; Ladder</p>
      <p className="text-xs opacity-40">2–4 players · first to reach 100 wins</p>

      {/* Arena */}
      <div className="flex w-full max-w-md flex-col items-center gap-1.5">
        <p className="text-[10px] font-semibold uppercase tracking-widest opacity-40">Choose Arena</p>
        <div className="grid w-full grid-cols-5 gap-1.5">
          {(Object.entries(ARENAS) as [SLArena, (typeof ARENAS)[SLArena]][]).map(([id, item]) => (
            <button key={id} onClick={() => setArena(id)}
              className={cn("flex min-w-0 flex-col items-center gap-1 rounded-xl border px-1 py-2 transition active:scale-95",
                arena === id ? "border-white/50 bg-white/15 shadow-lg" : "border-white/10 bg-white/5 opacity-55 hover:opacity-100")}
              style={arena === id ? { boxShadow: `0 0 18px ${item.glow}55` } : undefined}>
              <span className="grid h-7 w-7 place-items-center rounded-lg text-xs font-black text-white shadow-inner"
                style={{ background: `linear-gradient(145deg, ${item.cells[0]}, ${item.shell})` }}>{item.icon}</span>
              <span className="truncate text-[10px] font-black">{item.label}</span>
              <span className="hidden truncate text-[8px] opacity-50 sm:block">{item.description}</span>
            </button>
          ))}
        </div>
      </div>

      {/* Difficulty cycling button */}
      <button
        onClick={() => {
          const next: Difficulty = difficulty === "easy" ? "medium" : difficulty === "medium" ? "hard" : "easy";
          setDifficulty(next);
          setLocalBoard(BASE_BOARDS[next]);
        }}
        className={cn(
          "flex items-center gap-2 rounded-xl border px-5 py-2 text-sm font-black transition active:scale-95",
          difficulty === "easy"
            ? "border-green-500/50 bg-green-500/15 text-green-300 shadow-lg shadow-green-500/20"
            : difficulty === "medium"
              ? "border-amber-500/50 bg-amber-500/15 text-amber-300 shadow-lg shadow-amber-500/20"
              : "border-red-500/50 bg-red-500/15 text-red-300 shadow-lg shadow-red-500/20"
        )}>
        <span>{difficulty === "easy" ? "🟢" : difficulty === "medium" ? "🟡" : "🔴"}</span>
        <span className="capitalize">{difficulty}</span>
        <span className="text-[10px] font-normal opacity-60">tap to change</span>
      </button>

      {/* Bot — single click starts immediately */}
      <button onClick={() => prepareAndStart(true)}
        className="flex items-center gap-2 rounded-lg bg-white/10 px-4 py-1.5 text-xs font-bold text-white/50 transition active:scale-95 hover:bg-white/20">
        <span>🤖</span><span>Play vs Bot</span>
      </button>

      {players.length > 0 && (
        <div className="flex w-52 flex-col gap-1">
          {players.filter(p => p.id !== "sl-bot").map(p => (
            <div key={p.id} className="flex items-center gap-2 rounded-lg bg-white/10 px-3 py-1.5 text-sm">
              <span className="h-3 w-3 shrink-0 rounded-full" style={{ backgroundColor: p.color }} />
              <span className="flex-1 truncate font-semibold">{p.name}</span>
              {p.id === mySocketId && <span className="text-[10px] opacity-50">(you)</span>}
            </div>
          ))}
        </div>
      )}

      {startError ? (
        <p className="max-w-sm rounded-lg border border-red-400/30 bg-red-500/10 px-3 py-2 text-center text-xs font-semibold text-red-200">
          {startError}
        </p>
      ) : null}

      {waitingForPlayers ? (
        <p className="animate-pulse text-sm font-semibold opacity-60">Waiting for another player…</p>
      ) : gameInvite ? (
        <div className="flex w-full max-w-xs flex-col items-center gap-3 rounded-2xl border border-white/10 bg-white/5 px-5 py-4 shadow-xl backdrop-blur-sm">
          {/* Avatar / icon */}
          <div className="flex h-12 w-12 items-center justify-center rounded-full border-2 border-purple-400/40 bg-purple-500/20 text-xl">
            🎮
          </div>
          {/* Text */}
          <div className="text-center">
            <p className="text-sm font-bold text-white">{gameInvite.requestedByName}</p>
            <p className="mt-0.5 text-xs text-white/55">is inviting you for a match</p>
          </div>
          {/* Action buttons */}
          <div className="flex w-full gap-2">
            <button
              className="flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-emerald-500/20 py-2 text-xs font-bold text-emerald-300 transition hover:bg-emerald-500/35 active:scale-95 border border-emerald-500/25"
              onClick={() => prepareAndStart(false)}
            >
              ✓ Join
            </button>
            <button
              className="flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-red-500/15 py-2 text-xs font-bold text-red-300 transition hover:bg-red-500/30 active:scale-95 border border-red-500/20"
              onClick={onDismissInvite}
            >
              ✕ Ignore
            </button>
          </div>
        </div>
      ) : (
        <button className={cn("rounded-lg px-6 py-2.5 text-sm font-bold active:scale-95 disabled:opacity-40", theme.button)}
          onClick={() => prepareAndStart(false)}
          disabled={players.length < 1}>
          {players.length < 2 ? "Invite players & Start" : "Start Game"}
        </button>
      )}
    </div>
  );

  // ── In-game ─────────────────────────────────────────────────────────────────
  const diffColor = gameDifficulty === "easy" ? "text-green-400" : gameDifficulty === "hard" ? "text-red-400" : "text-amber-400";
  const activeArena = ARENAS[gameArena];

  return (
    <div className="relative flex h-full w-full flex-col overflow-hidden rounded-xl text-white"
      style={{ background: `radial-gradient(circle at 50% 40%, ${activeArena.glow}22, ${activeArena.shell} 62%, #020617)` }}>

      {/* Header */}
      <div className="flex shrink-0 items-center justify-between gap-2 border-b border-white/10 px-3 py-1.5">
        <div className="flex items-center gap-2">
          <span className="flex items-center gap-1.5 text-xs font-bold opacity-70">
            <Dices size={13} /> Snake &amp; Ladder
          </span>
          <span className={cn("text-[10px] font-black uppercase tracking-wide", diffColor)}>{gameDifficulty}</span>
          <span className="rounded-full border border-white/15 bg-white/10 px-2 py-0.5 text-[9px] font-black uppercase tracking-wider"
            style={{ color: activeArena.glow }}>{activeArena.label} arena</span>
        </div>
        <div className="flex items-center gap-1">
          <button
            className="rounded border border-white/20 px-2 py-0.5 text-[10px] font-bold hover:bg-white/10 transition disabled:cursor-not-allowed disabled:opacity-30"
            disabled={lastRoll !== null}
            onClick={() => { const b = generateBoard(gameDifficulty); onShuffle(b, gameDifficulty); }}>
            🔀 Shuffle
          </button>
          <button className="rounded border border-white/20 px-2 py-0.5 text-[10px] font-bold hover:bg-white/10 transition" onClick={onStopGame}>End</button>
          <button className="rounded-full p-1 text-white/50 hover:bg-white/10 hover:text-white transition" onClick={onExit}><X size={13} /></button>
        </div>
      </div>

      {/* Board — single unified SVG so coordinates are pixel-perfect on all screens */}
      <div className="relative flex min-h-0 flex-1 items-center justify-center overflow-hidden p-1.5">
        <div className="relative overflow-hidden rounded-xl border border-white/20 p-1 shadow-2xl"
          style={{ height: "100%", aspectRatio: "1/1", maxWidth: "100%", background: activeArena.shell, boxShadow: `0 0 35px ${activeArena.glow}44, inset 0 0 20px #0008` }}>
          <svg className="absolute inset-1 h-[calc(100%-0.5rem)] w-[calc(100%-0.5rem)] rounded-lg" viewBox="0 0 100 100" preserveAspectRatio="none">
            <defs>
              <linearGradient id="arenaCellA" x1="0" y1="0" x2="1" y2="1">
                <stop offset="0" stopColor={activeArena.cells[0]} />
                <stop offset="1" stopColor={activeArena.cells[1]} />
              </linearGradient>
              <linearGradient id="arenaCellB" x1="0" y1="0" x2="1" y2="1">
                <stop offset="0" stopColor={activeArena.cells[2]} />
                <stop offset="1" stopColor={activeArena.cells[3]} />
              </linearGradient>
              <radialGradient id="goalCell">
                <stop offset="0" stopColor="#fff7ae" />
                <stop offset="0.55" stopColor="#fbbf24" />
                <stop offset="1" stopColor="#b45309" />
              </radialGradient>
              <pattern id="arenaTexture" width="10" height="10" patternUnits="userSpaceOnUse">
                <path d="M 0 10 L 10 0 M -2 2 L 2 -2 M 8 12 L 12 8" stroke="white" strokeWidth="0.15" opacity={gameArena === "ice" ? "0.35" : "0.1"} />
                <circle cx="2" cy="2" r={gameArena === "space" ? "0.35" : "0.18"} fill="white" opacity={gameArena === "space" ? "0.75" : "0.16"} />
                <circle cx="7" cy="6" r={gameArena === "ocean" ? "0.45" : "0.15"} fill="white" opacity={gameArena === "ocean" ? "0.3" : "0.12"} />
              </pattern>
              <filter id="boardDepth">
                <feDropShadow dx="0" dy="0.35" stdDeviation="0.35" floodColor={activeArena.shell} floodOpacity="0.6" />
              </filter>
            </defs>

            {/* Layer 1: Cell backgrounds + numbers */}
            {SORTED_CELLS.map(({ cell, svgRow, col }) => {
              const { cx, cy } = cellCenter(cell);
              const isSnake = activeSnakes[cell] !== undefined;
              const isLadder = activeLadders[cell] !== undefined;
              const isGoal = cell === 100;
              const fill = isGoal ? "url(#goalCell)" : isSnake ? "#fecaca" : isLadder ? "#bbf7d0" : (svgRow + col) % 2 ? "url(#arenaCellA)" : "url(#arenaCellB)";
              const numColor = isGoal ? "#78350f" : isSnake ? "#991b1b" : isLadder ? "#14532d" : activeArena.text;
              return (
                <g key={cell}>
                  <rect x={cx - 5} y={cy - 5} width={10} height={10} fill={fill} stroke={activeArena.line} strokeWidth="0.22" filter="url(#boardDepth)" />
                  <text x={cx} y={cy} textAnchor="middle" dominantBaseline="central"
                    fontSize="3" fill={numColor} fontWeight="900" stroke="white" strokeOpacity="0.16" strokeWidth="0.25" paintOrder="stroke"
                    style={{ userSelect: "none", fontFamily: "sans-serif" }}>
                    {isGoal ? "★" : cell}
                  </text>
                </g>
              );
            })}

            {/* Layer 2: Arena material overlay */}
            <rect x="0" y="0" width="100" height="100" fill="url(#arenaTexture)" pointerEvents="none" />
            <rect x="0.5" y="0.5" width="99" height="99" fill="none" stroke={activeArena.glow} strokeWidth="1" opacity="0.75" pointerEvents="none" />

            {/* Layer 3: Ladders */}
            {Object.entries(activeLadders).map(([bottomStr, top]) => {
              const bottom = parseInt(bottomStr);
              const { cx: bx, cy: by } = cellCenter(bottom);
              const { cx: tx, cy: ty } = cellCenter(top);
              const dx = tx - bx, dy = ty - by;
              const span = Math.sqrt(dx * dx + dy * dy);
              const h = Math.max(span, LADDER_H_MIN);
              const angle = Math.atan2(dy, dx) * (180 / Math.PI) + 90;
              const mx = (bx + tx) / 2, my = (by + ty) / 2;
              const isActive = activeLandingCell === bottom;
              return (
                <image
                  key={isActive ? `ladder-${bottom}-${teleportAnimKey}` : `ladder-${bottom}`}
                  href={ladderSrc(bottom, top)}
                  x={-LADDER_W / 2} y={-h / 2} width={LADDER_W} height={h}
                  transform={`translate(${mx},${my}) rotate(${angle})`}
                  preserveAspectRatio="none"
                  className={isActive ? "ladder-active" : undefined}
                />
              );
            })}

            {/* Layer 4: Snakes — each gets a distinct hue via CSS hue-rotate */}
            {Object.entries(activeSnakes).map(([headStr], idx) => {
              const head = parseInt(headStr);
              const tail = activeSnakes[head];
              const { cx: hx, cy: hy } = cellCenter(head);
              const { cx: tx, cy: ty } = cellCenter(tail);
              const dx = tx - hx, dy = ty - hy;
              const len = Math.sqrt(dx * dx + dy * dy);
              const angle = Math.atan2(dy, dx) * (180 / Math.PI) + 180;
              const mx = (hx + tx) / 2, my = (hy + ty) / 2;
              const isActive = activeLandingCell === head;
              const isLucky = (head - tail) > 35;
              // 8 visually distinct hues cycling across snakes (blue base → red/pink/green/purple/orange/teal/magenta/amber)
              const HUES = [0, 120, 240, 60, 300, 180, 330, 150];
              const hue = isLucky ? 40 : HUES[idx % HUES.length]; // lucky snake → amber/gold
              // Snake SVG body spans x=12→x=221 in 228-wide viewBox (209 units).
              // Scale image so that 209-unit body span fills exactly `len`, then
              // shift left so the tail tip (x=12) lands on the tail cell center.
              const snakeW = len * 228 / 209;
              const snakeX = -(len / 2) - (12 / 228) * snakeW;
              return (
                <image
                  key={isActive ? `snake-${head}-${teleportAnimKey}` : `snake-${head}`}
                  href={isLucky ? "/games/snake-ladder/snake-lucky.svg" : "/games/snake-ladder/snake.svg"}
                  x={snakeX} y={-SNAKE_H / 2} width={snakeW} height={SNAKE_H}
                  transform={`translate(${mx},${my}) rotate(${angle})`}
                  preserveAspectRatio="none"
                  style={{ filter: `hue-rotate(${hue}deg)` }}
                  className={isActive ? "snake-active" : undefined}
                />
              );
            })}

          </svg>
          {/* Layer 5: Player tokens — HTML overlay for smooth CSS left/top transitions */}
          <PlayerTokensOverlay
            players={players}
            displayPositions={displayPositions}
            teleportOutId={teleportOutId}
            teleportInId={teleportInId}
            bouncingId={bouncingId}
            currentTurnId={currentPlayer?.id ?? null}
          />
        </div>
      </div>


      {/* Bottom controls */}
      <div className="flex shrink-0 items-center gap-2 border-t border-white/10 px-2 py-1.5">

        {/* Left — opponent / bot dice (always visible) */}
        {(() => {
          const opp = players.find(p => p.id !== mySocketId);
          return (
            <div className="flex w-14 shrink-0 flex-col items-center gap-0.5">
              <span className="max-w-14 truncate text-center text-[9px] font-semibold leading-none opacity-60">
                {opp ? (opp.id === "sl-bot" ? "🤖 Bot" : opp.name) : "Opponent"}
              </span>
              <DiceDisplay face={opponentFace} rolling={opponentRolling} arenaGlow={activeArena.glow} />
            </div>
          );
        })()}

        {/* Middle — player chips + last message */}
        <div className="flex flex-1 flex-col items-center gap-0.5 overflow-hidden">
          {displayMsg && (
            <p className={cn("max-w-full truncate text-center text-[10px] font-semibold",
              displayMsg.event === "snake" ? "text-red-400" : displayMsg.event === "ladder" ? "text-green-400" : "text-white/50")}>
              {displayMsg.text}
            </p>
          )}
          <div className="flex flex-wrap justify-center gap-1 overflow-hidden">
            {players.map((p, i) => (
              <div key={p.id}
                className={cn("flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-semibold transition",
                  i === currentTurnIndex ? "opacity-100 ring-1 ring-white/30" : "opacity-50")}
                style={{ backgroundColor: `${p.color}22`, borderColor: `${p.color}88` }}>
                <span className="h-2 w-2 shrink-0 rounded-full" style={{ backgroundColor: p.color }}/>
                <span className="max-w-14 truncate">{p.name}{p.id === mySocketId ? " ★" : ""}</span>
                <span className="opacity-60">{displayPositions[p.id] ?? p.pos}</span>
              </div>
            ))}
          </div>
        </div>

        {/* Right — my dice + name + roll button */}
        <div className="flex shrink-0 flex-col items-center gap-0.5">
          <span className="max-w-14 truncate text-center text-[9px] font-semibold leading-none opacity-60">
            {players.find(p => p.id === mySocketId)?.name ?? "You"}
          </span>
          <div className="flex items-center gap-2">
            <DiceDisplay face={displayFace} rolling={rolling} arenaGlow={activeArena.glow} />
            <button
              className={cn("w-20 rounded-lg px-3 py-2 text-xs font-black active:scale-95 disabled:opacity-40 disabled:cursor-not-allowed", theme.button)}
              onClick={handleRoll}
              disabled={!isMyTurn || rolling || opponentAnimating}>
              {rolling && isMyTurn ? "Rolling…" : (!isMyTurn || opponentAnimating) ? (isBotTurn ? "Bot…" : "Wait…") : "Roll!"}
            </button>
          </div>
        </div>

      </div>
    </div>
  );
}
