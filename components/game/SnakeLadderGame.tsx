"use client";

import { useRef, useState, useEffect } from "react";
import { Trophy, X, Dices } from "lucide-react";
import { cn, type MovieRoomTheme } from "@/components/movie-room/theme";
import type { SLPlayer, SLInvite, SLDiceRoll } from "@/hooks/useSnakeLadderGame";

// ── Difficulty ─────────────────────────────────────────────────────────────────
export type Difficulty = "easy" | "medium" | "hard";

const BOARDS: Record<Difficulty, { snakes: Record<number, number>; ladders: Record<number, number> }> = {
  easy: {
    snakes:  { 8:4, 18:1, 26:10, 54:36, 60:23, 75:28, 90:48 },
    ladders: { 3:20, 6:14, 11:28, 15:34, 17:74, 22:37, 38:59, 49:67, 57:76, 61:78, 73:86, 81:98, 88:91 },
  },
  medium: {
    snakes:  { 8:4, 18:1, 26:10, 51:6, 54:36, 56:1, 60:23, 75:28, 83:45, 85:59, 90:48, 92:25, 97:87, 99:63 },
    ladders: { 3:20, 6:14, 11:28, 15:34, 17:74, 22:37, 38:59, 49:67, 57:76, 61:78, 73:86, 81:98, 88:91 },
  },
  hard: {
    snakes:  { 8:4, 18:1, 26:10, 51:6, 54:36, 56:1, 60:23, 75:28, 83:45, 85:59, 90:48, 92:25, 97:87, 99:63 },
    ladders: { 3:20, 17:74, 22:37, 38:59, 81:98 },
  },
};

// ── Board constants ────────────────────────────────────────────────────────────
// All in SVG user units (viewBox 0 0 100 100)
const LADDER_W   = 13;    // ladder image width
const LADDER_H_MIN = LADDER_W * 2.4; // minimum height
const SNAKE_H    = 9;     // snake image height (perpendicular to body)
const DICE_EMOJI = ["", "⚀", "⚁", "⚂", "⚃", "⚄", "⚅"];

// ── Ladder image selection ─────────────────────────────────────────────────────
function ladderSrc(bottom: number, top: number): string {
  const diff = top - bottom;
  if (diff <= 8)  return "/games/snake-ladder/3-step-ladder.png";
  if (diff <= 17) return "/games/snake-ladder/7-step-ladder.png";
  if (diff <= 25) return "/games/snake-ladder/8-step-ladder.png";
  if (diff <= 40) return "/games/snake-ladder/10-step-ladder.png";
  return "/games/snake-ladder/20-step-ladder.png";
}

// ── Geometry ───────────────────────────────────────────────────────────────────
function cellCenter(cell: number): { cx: number; cy: number } {
  const boardRow = Math.floor((cell - 1) / 10);
  const posInRow = (cell - 1) % 10;
  const col      = boardRow % 2 === 0 ? posInRow : 9 - posInRow;
  return { cx: (col + 0.5) * 10, cy: (9 - boardRow + 0.5) * 10 };
}

// ── Grid cell data ─────────────────────────────────────────────────────────────
const ROW_PAIR_A = ["#fef08a", "#fde047"];
const ROW_PAIR_B = ["#fed7aa", "#fdba74"];
const SORTED_CELLS = (() => {
  const out: { cell: number; svgRow: number; col: number }[] = [];
  for (let row = 1; row <= 10; row++) {
    for (let col = 1; col <= 10; col++) {
      const boardRow = 10 - row;
      const posInRow = boardRow % 2 === 0 ? col - 1 : 10 - col;
      const cell     = boardRow * 10 + posInRow + 1;
      out.push({ cell, svgRow: row - 1, col: col - 1 });
    }
  }
  return out;
})();

// ── Dice display ───────────────────────────────────────────────────────────────
function DiceDisplay({ face, rolling }: { face: number; rolling: boolean }) {
  const [imgOk, setImgOk] = useState(true);
  const [prevFace, setPrevFace] = useState(face);
  if (prevFace !== face) { setPrevFace(face); setImgOk(true); }

  if (!face) return <div className="flex h-14 w-14 items-center justify-center text-4xl select-none">🎲</div>;
  return (
    <div
      className={cn("relative flex h-14 w-14 items-center justify-center", rolling && "dice-tumble")}
      style={rolling ? { filter: "drop-shadow(0 0 10px #fbbf24)" } : undefined}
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
  onRollDice: () => void;
  onRequestStart: (difficulty: Difficulty, withBot: boolean) => void;
  onStopGame: () => void;
  onPlayAgain: () => void;
  onExit: () => void;
}

// ── Animated player tokens ─────────────────────────────────────────────────────
function PlayerTokensSVG({
  players, displayPositions, teleportOutId, teleportInId, bouncingId,
}: {
  players: SLPlayer[];
  displayPositions: Record<string, number>;
  teleportOutId: string | null;
  teleportInId: string | null;
  bouncingId: string | null;
}) {
  const byPos = new Map<number, { p: SLPlayer; animClass: string; itemKey: string }[]>();
  for (const p of players) {
    const pos = displayPositions[p.id] ?? p.pos;
    const animClass =
      teleportOutId === p.id ? "sl-token-tele-out" :
      teleportInId  === p.id ? "sl-token-tele-in"  :
      bouncingId    === p.id ? "sl-token-bouncing"  : "sl-token";
    const keySuffix =
      teleportOutId === p.id ? "-out" :
      teleportInId  === p.id ? "-in"  :
      bouncingId    === p.id ? "-bnc" : "";
    const itemKey = `${p.id}-${pos}${keySuffix}`;
    const arr = byPos.get(pos) ?? [];
    arr.push({ p, animClass, itemKey });
    byPos.set(pos, arr);
  }
  const offsets = [{ x:-1.6,y:-1.6 },{ x:1.6,y:-1.6 },{ x:-1.6,y:1.6 },{ x:1.6,y:1.6 }];
  return (
    <>
      {Array.from(byPos.entries()).flatMap(([pos, items]) =>
        items.map(({ p, animClass, itemKey }, i) => {
          const { cx, cy } = cellCenter(pos);
          const off = items.length > 1 ? offsets[i] : { x:0, y:0 };
          return (
            <g key={itemKey} className={animClass}>
              <circle cx={cx+off.x+0.3} cy={cy+off.y+0.4} r="2.8" fill="rgba(0,0,0,0.35)" />
              <circle cx={cx+off.x} cy={cy+off.y} r="2.8" fill={p.color} stroke="white" strokeWidth="0.7" />
              <text x={cx+off.x} y={cy+off.y} textAnchor="middle" dominantBaseline="central"
                fontSize="2.5" fill="white" fontWeight="bold"
                style={{ userSelect:"none", pointerEvents:"none" }}>
                {p.id === "sl-bot" ? "🤖" : p.name[0]?.toUpperCase()}
              </text>
            </g>
          );
        })
      )}
    </>
  );
}

// ── Main component ─────────────────────────────────────────────────────────────
export function SnakeLadderGame({
  theme, connected, players, gameStarted, gameEnded, winner,
  currentTurnIndex, mySocketId, lastRoll, waitingForPlayers, gameInvite,
  startError,
  onRollDice, onRequestStart, onStopGame, onPlayAgain, onExit,
}: SnakeLadderGameProps) {
  // ── Difficulty / bot ────────────────────────────────────────────────────────
  const [difficulty, setDifficulty]         = useState<Difficulty>("medium");
  const [gameDifficulty, setGameDifficulty] = useState<Difficulty>("medium");
  const [withBot, setWithBot]               = useState(false);

  // ── Dice ────────────────────────────────────────────────────────────────────
  const [rolling, setRolling]         = useState(false);
  const [displayFace, setDisplayFace] = useState(0);
  const shuffleRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const rollRef    = useRef<ReturnType<typeof setTimeout>  | null>(null);

  // ── Token animation ─────────────────────────────────────────────────────────
  const [displayPositions, setDisplayPositions] = useState<Record<string, number>>({});
  const [teleportOutId, setTeleportOutId]       = useState<string | null>(null);
  const [teleportInId, setTeleportInId]         = useState<string | null>(null);
  const [bouncingId, setBouncingId]             = useState<string | null>(null);
  const [activeLandingCell, setActiveLandingCell] = useState<number | null>(null);
  const [teleportAnimKey, setTeleportAnimKey]     = useState(0);
  const timers = useRef<ReturnType<typeof setTimeout>[]>([]);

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
    setGameDifficulty(difficulty);
    setTeleportOutId(null); setTeleportInId(null); setBouncingId(null); setActiveLandingCell(null);
    const init: Record<string, number> = {};
    for (const p of players) init[p.id] = p.pos;
    setDisplayPositions(init);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [gameStarted]);

  useEffect(() => {
    if (!lastRoll) return;
    cancelAllTimers();
    setTeleportOutId(null); setTeleportInId(null); setBouncingId(null); setActiveLandingCell(null);

    const { playerId, fromPos, toPos, event, roll } = lastRoll;

    setDisplayPositions(prev => {
      const next = { ...prev };
      for (const p of players) { if (p.id !== playerId) next[p.id] = p.pos; }
      next[playerId] = fromPos;
      return next;
    });

    if (event === "bounce") { setBouncingId(playerId); return cancelAllTimers; }

    const STEP_MS = 240;
    for (let i = 1; i <= roll; i++) {
      const cell = fromPos + i;
      timers.current.push(setTimeout(() => {
        setDisplayPositions(prev => ({ ...prev, [playerId]: cell }));
      }, i * STEP_MS));
    }

    if (event === "snake" || event === "ladder") {
      const landingCell = fromPos + roll;
      const arrivalMs   = roll * STEP_MS;
      timers.current.push(setTimeout(() => {
        setTeleportOutId(playerId);
        setActiveLandingCell(landingCell);
        setTeleportAnimKey(k => k + 1);
      }, arrivalMs + 340));
      timers.current.push(setTimeout(() => {
        setTeleportOutId(null); setActiveLandingCell(null);
        setDisplayPositions(prev => ({ ...prev, [playerId]: toPos }));
        setTeleportInId(playerId);
      }, arrivalMs + 340 + 420));
      timers.current.push(setTimeout(() => { setTeleportInId(null); }, arrivalMs + 340 + 420 + 540));
    }

    return cancelAllTimers;
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lastRoll]);

  useEffect(() => () => {
    if (shuffleRef.current) clearInterval(shuffleRef.current);
    if (rollRef.current)    clearTimeout(rollRef.current);
    cancelAllTimers();
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (!lastRoll?.roll) return;
    if (shuffleRef.current) { clearInterval(shuffleRef.current); shuffleRef.current = null; }
    setDisplayFace(lastRoll.roll);
    setRolling(false);
  }, [lastRoll]);

  function handleRoll() {
    if (!isMyTurn || rolling) return;
    setRolling(true);
    onRollDice();
    let frame = 0;
    if (shuffleRef.current) clearInterval(shuffleRef.current);
    shuffleRef.current = setInterval(() => {
      setDisplayFace(Math.floor(Math.random() * 6) + 1);
      if (++frame >= 24) {
        clearInterval(shuffleRef.current!); shuffleRef.current = null;
        if (lastRoll?.roll) setDisplayFace(lastRoll.roll);
      }
    }, 100);
  }

  const currentPlayer = players[currentTurnIndex];
  const isMyTurn      = currentPlayer?.id === mySocketId;
  const isBotTurn     = currentPlayer?.id === "sl-bot";

  const boardData     = gameStarted ? BOARDS[gameDifficulty] : BOARDS[difficulty];
  const activeSnakes  = boardData.snakes;
  const activeLadders = boardData.ladders;

  const lastMsg = lastRoll ? (() => {
    const pname  = players.find(p => p.id === lastRoll.playerId)?.name ?? "";
    const landed = lastRoll.fromPos + lastRoll.roll;
    if (lastRoll.event === "snake")  return `🐍 ${pname} hit a snake! ${landed}→${lastRoll.toPos}`;
    if (lastRoll.event === "ladder") return `🪜 ${pname} climbed a ladder! ${landed}→${lastRoll.toPos}`;
    if (lastRoll.event === "bounce") return `🚫 ${pname} stays — too close to 100!`;
    return `${pname} moved to ${lastRoll.toPos}`;
  })() : null;

  // ── Connecting ──────────────────────────────────────────────────────────────
  if (!connected) return (
    <div className="flex h-full w-full flex-col items-center justify-center gap-3 rounded-xl bg-slate-950 text-white">
      <Dices className="animate-pulse opacity-40" size={40} />
      <p className="text-sm font-semibold opacity-50">Connecting…</p>
    </div>
  );

  // ── Winner screen ───────────────────────────────────────────────────────────
  if (gameEnded && winner) return (
    <div className="relative flex h-full w-full flex-col items-center justify-center gap-4 rounded-xl bg-slate-950 text-white">
      <button className="absolute right-3 top-3 rounded-full p-1.5 text-white/50 hover:bg-white/10 hover:text-white" onClick={onExit}><X size={15} /></button>
      <Trophy size={48} className="text-yellow-400" />
      <p className="text-2xl font-black">{winner.name} wins! 🎉</p>
      <div className="flex w-56 flex-col gap-1">
        {[...players].sort((a,b) => a.id===winner.id?-1:b.id===winner.id?1:b.pos-a.pos).map((p,i)=>(
          <div key={p.id} className="flex items-center gap-2 rounded-lg bg-white/10 px-3 py-1.5 text-sm font-semibold">
            <span>{i===0?"🥇":i===1?"🥈":i===2?"🥉":`${i+1}.`}</span>
            <span className="h-3 w-3 shrink-0 rounded-full border border-white/30" style={{backgroundColor:p.color}}/>
            <span className="flex-1 truncate">{p.name}</span>
            <span className="text-xs opacity-50">sq {p.pos}</span>
          </div>
        ))}
      </div>
      <div className="flex gap-2">
        <button className={cn("rounded-lg px-5 py-2 text-sm font-bold active:scale-95",theme.button)} onClick={onPlayAgain}>Play again</button>
        <button className={cn("rounded-lg border px-4 py-2 text-sm font-bold hover:bg-white/10",theme.softButton)} onClick={onExit}>Exit</button>
      </div>
    </div>
  );

  // ── Pre-game ────────────────────────────────────────────────────────────────
  if (!gameStarted) return (
    <div className="relative flex h-full w-full flex-col items-center justify-center gap-4 rounded-xl bg-slate-950 text-white">
      <button className="absolute right-3 top-3 rounded-full p-1.5 text-white/50 hover:bg-white/10 hover:text-white" onClick={onExit}><X size={15}/></button>
      <Dices size={44} className="opacity-70"/>
      <p className="text-xl font-black">Snake &amp; Ladder</p>
      <p className="text-xs opacity-40">2–4 players · first to reach 100 wins</p>

      {/* Difficulty */}
      <div className="flex flex-col items-center gap-1.5">
        <p className="text-[10px] font-semibold uppercase tracking-widest opacity-40">Difficulty</p>
        <div className="flex gap-1.5">
          {(["easy","medium","hard"] as Difficulty[]).map(d => (
            <button key={d} onClick={()=>setDifficulty(d)}
              className={cn("rounded-lg px-3 py-1 text-xs font-bold capitalize transition active:scale-95",
                difficulty===d
                  ? d==="easy" ?"bg-green-500 text-white shadow-lg shadow-green-500/40"
                  : d==="medium"?"bg-amber-500 text-white shadow-lg shadow-amber-500/40"
                  :              "bg-red-500 text-white shadow-lg shadow-red-500/40"
                  :"bg-white/10 text-white/50 hover:bg-white/20")}>
              {d}
            </button>
          ))}
        </div>
        <p className="text-[10px] opacity-30">
          {difficulty==="easy"?"13 ladders · 7 snakes":difficulty==="medium"?"13 ladders · 14 snakes":"5 ladders · 14 snakes"}
        </p>
      </div>

      {/* Bot toggle */}
      <button onClick={()=>setWithBot(w=>!w)}
        className={cn("flex items-center gap-2 rounded-lg px-4 py-1.5 text-xs font-bold transition active:scale-95",
          withBot?"bg-violet-500 text-white shadow-lg shadow-violet-500/40":"bg-white/10 text-white/50 hover:bg-white/20")}>
        <span>🤖</span><span>Play vs Bot</span>
      </button>

      {players.length > 0 && (
        <div className="flex w-52 flex-col gap-1">
          {players.filter(p=>p.id!=="sl-bot").map(p=>(
            <div key={p.id} className="flex items-center gap-2 rounded-lg bg-white/10 px-3 py-1.5 text-sm">
              <span className="h-3 w-3 shrink-0 rounded-full" style={{backgroundColor:p.color}}/>
              <span className="flex-1 truncate font-semibold">{p.name}</span>
              {p.id===mySocketId&&<span className="text-[10px] opacity-50">(you)</span>}
            </div>
          ))}
        </div>
      )}

      {startError ? (
        <p className="max-w-sm rounded-lg border border-red-400/30 bg-red-500/10 px-3 py-2 text-center text-xs font-semibold text-red-200">
          {startError}
        </p>
      ) : null}

      {waitingForPlayers && !withBot ? (
        <p className="animate-pulse text-sm font-semibold opacity-60">Waiting for more players…</p>
      ) : gameInvite && !withBot ? (
        <div className="flex flex-col items-center gap-2">
          <p className="text-sm opacity-70">{gameInvite.requestedByName} wants to play!</p>
          <button className={cn("rounded-lg px-5 py-2 text-sm font-bold active:scale-95",theme.button)} onClick={()=>onRequestStart(difficulty,false)}>
            Join &amp; Start
          </button>
        </div>
      ) : (
        <button className={cn("rounded-lg px-6 py-2.5 text-sm font-bold active:scale-95 disabled:opacity-40",theme.button)}
          onClick={()=>onRequestStart(difficulty,withBot)}
          disabled={players.length<1}>
          {withBot?"Play vs Bot":players.length<2?"Invite players & Start":"Start Game"}
        </button>
      )}
    </div>
  );

  // ── In-game ─────────────────────────────────────────────────────────────────
  const diffColor = gameDifficulty==="easy"?"text-green-400":gameDifficulty==="hard"?"text-red-400":"text-amber-400";

  return (
    <div className="flex h-full w-full flex-col overflow-hidden rounded-xl bg-slate-950 text-white">

      {/* Header */}
      <div className="flex shrink-0 items-center justify-between gap-2 border-b border-white/10 px-3 py-1.5">
        <div className="flex items-center gap-2">
          <span className="flex items-center gap-1.5 text-xs font-bold opacity-70">
            <Dices size={13}/> Snake &amp; Ladder
          </span>
          <span className={cn("text-[10px] font-black uppercase tracking-wide",diffColor)}>{gameDifficulty}</span>
        </div>
        <div className="flex items-center gap-1">
          <button className="rounded border border-white/20 px-2 py-0.5 text-[10px] font-bold hover:bg-white/10 transition" onClick={onStopGame}>End</button>
          <button className="rounded-full p-1 text-white/50 hover:bg-white/10 hover:text-white transition" onClick={onExit}><X size={13}/></button>
        </div>
      </div>

      {/* Board — single unified SVG so coordinates are pixel-perfect on all screens */}
      <div className="relative flex min-h-0 flex-1 items-center justify-center overflow-hidden p-1.5">
        <div className="relative overflow-hidden rounded" style={{height:"100%",aspectRatio:"1/1",maxWidth:"100%"}}>
          <svg className="absolute inset-0 h-full w-full" viewBox="0 0 100 100" preserveAspectRatio="none">

            {/* Layer 1: Cell backgrounds + numbers */}
            {SORTED_CELLS.map(({cell,svgRow,col})=>{
              const {cx,cy}=cellCenter(cell);
              const isSnake =activeSnakes[cell] !==undefined;
              const isLadder=activeLadders[cell]!==undefined;
              const isGoal  =cell===100;
              const pair    =svgRow%2===0?ROW_PAIR_A:ROW_PAIR_B;
              const fill    =isGoal?"#fbbf24":isSnake?"#fecaca":isLadder?"#bbf7d0":pair[(svgRow+col)%2];
              const numColor=isGoal?"#78350f":isSnake?"#991b1b":isLadder?"#14532d":"#78350f";
              return (
                <g key={cell}>
                  <rect x={cx-5} y={cy-5} width={10} height={10} fill={fill} stroke="#92400e" strokeWidth="0.1"/>
                  <text x={cx} y={cy} textAnchor="middle" dominantBaseline="central"
                    fontSize="3" fill={numColor} fontWeight="900"
                    style={{userSelect:"none",fontFamily:"sans-serif"}}>
                    {isGoal?"★":cell}
                  </text>
                </g>
              );
            })}

            {/* Layer 2: Board SVG overlay (decorative) */}
            <image href="/games/snake-ladder/board.svg" x="0" y="0" width="100" height="100" preserveAspectRatio="none"/>

            {/* Layer 3: Ladders */}
            {Object.entries(activeLadders).map(([bottomStr,top])=>{
              const bottom=parseInt(bottomStr);
              const {cx:bx,cy:by}=cellCenter(bottom);
              const {cx:tx,cy:ty}=cellCenter(top);
              const dx=tx-bx,dy=ty-by;
              const span  =Math.sqrt(dx*dx+dy*dy);
              const h     =Math.max(span,LADDER_H_MIN);
              const angle =Math.atan2(dy,dx)*(180/Math.PI)+90;
              const mx    =(bx+tx)/2,my=(by+ty)/2;
              const isActive=activeLandingCell===bottom;
              return (
                <image
                  key={isActive?`ladder-${bottom}-${teleportAnimKey}`:`ladder-${bottom}`}
                  href={ladderSrc(bottom,top)}
                  x={-LADDER_W/2} y={-h/2} width={LADDER_W} height={h}
                  transform={`translate(${mx},${my}) rotate(${angle})`}
                  preserveAspectRatio="none"
                  className={isActive?"ladder-active":undefined}
                />
              );
            })}

            {/* Layer 4: Snakes */}
            {Object.entries(activeSnakes).map(([headStr])=>{
              const head=parseInt(headStr);
              const tail=activeSnakes[head];
              const {cx:hx,cy:hy}=cellCenter(head);
              const {cx:tx,cy:ty}=cellCenter(tail);
              const dx=tx-hx,dy=ty-hy;
              const len  =Math.sqrt(dx*dx+dy*dy);
              const angle=Math.atan2(dy,dx)*(180/Math.PI)+180;
              const mx   =(hx+tx)/2,my=(hy+ty)/2;
              const isActive=activeLandingCell===head;
              return (
                <image
                  key={isActive?`snake-${head}-${teleportAnimKey}`:`snake-${head}`}
                  href={`/games/snake-ladder/snake-${head}.svg`}
                  x={-len/2} y={-SNAKE_H/2} width={len} height={SNAKE_H}
                  transform={`translate(${mx},${my}) rotate(${angle})`}
                  preserveAspectRatio="none"
                  className={isActive?"snake-active":undefined}
                />
              );
            })}

            {/* Layer 5: Player tokens */}
            <PlayerTokensSVG
              players={players}
              displayPositions={displayPositions}
              teleportOutId={teleportOutId}
              teleportInId={teleportInId}
              bouncingId={bouncingId}
            />
          </svg>
        </div>
      </div>

      {/* Bottom controls */}
      <div className="flex shrink-0 items-center gap-2 border-t border-white/10 px-2 py-1.5">

        {/* Player chips */}
        <div className="flex flex-1 flex-wrap gap-1 overflow-hidden">
          {players.map((p,i)=>(
            <div key={p.id}
              className={cn("flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-semibold transition",
                i===currentTurnIndex?"opacity-100 ring-1 ring-white/30":"opacity-50")}
              style={{backgroundColor:`${p.color}22`,borderColor:`${p.color}88`}}>
              <span className="h-2 w-2 shrink-0 rounded-full" style={{backgroundColor:p.color}}/>
              <span className="max-w-16 truncate">{p.name}{p.id===mySocketId?" ★":""}</span>
              <span className="opacity-60">{p.pos}</span>
            </div>
          ))}
        </div>

        {/* Dice + message + roll button */}
        <div className="flex shrink-0 flex-col items-end gap-0.5">
          {lastMsg&&(
            <p className={cn("max-w-40 truncate text-right text-[10px] font-semibold",
              lastRoll?.event==="snake"?"text-red-400":lastRoll?.event==="ladder"?"text-green-400":"text-white/50")}>
              {lastMsg}
            </p>
          )}
          <div className="flex items-center gap-2">
            <DiceDisplay face={displayFace} rolling={rolling}/>
            {isMyTurn ? (
              <button className={cn("rounded-lg px-3 py-2 text-xs font-black active:scale-95 disabled:opacity-40",theme.button)}
                onClick={handleRoll} disabled={rolling}>
                {rolling?"Rolling…":"Roll!"}
              </button>
            ) : isBotTurn ? (
              <span className="animate-pulse text-[11px] font-semibold opacity-60">Bot thinking…</span>
            ) : (
              <span className="max-w-20 truncate text-[11px] font-semibold opacity-50">
                {currentPlayer?.name}&apos;s turn
              </span>
            )}
          </div>
        </div>

      </div>
    </div>
  );
}
