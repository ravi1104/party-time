"use client";

import { useEffect, useRef, useState } from "react";
import { Eraser, Minus, Plus, RotateCcw, SkipForward, Square, Trash2, Trophy, X } from "lucide-react";
import { cn, type MovieRoomTheme } from "@/components/movie-room/theme";
import type { DrawCommand, GamePlayer } from "@/hooks/useDrawingGame";
import { playWinSound } from "@/lib/sounds";
import { CelebratePad } from "./EmojiBurst";

const PALETTE = [
  "#000000", "#ffffff", "#ef4444", "#f97316", "#eab308",
  "#22c55e", "#3b82f6", "#8b5cf6", "#ec4899", "#78716c",
  "#06b6d4", "#84cc16", "#14b8a6", "#f43f5e", "#a16207",
];
const ROUNDS_OPTIONS = [10, 18, 24, 50];
const DEFAULT_ROUNDS = 10;

function normalizeRoundOption(rounds: number) {
  return ROUNDS_OPTIONS.includes(rounds) ? rounds : DEFAULT_ROUNDS;
}

export interface DrawingGameProps {
  theme: MovieRoomTheme;
  connected: boolean;
  players: GamePlayer[];
  gameStarted: boolean;
  gameEnded: boolean;
  finalPlayers: GamePlayer[];
  currentRound: number;
  totalRounds: number;
  turnDuration: number;
  currentUserDrawing: boolean;
  playerDrawing: GamePlayer | null;
  showWords: boolean;
  wordChoices: string[];
  selectedWord: string | null;
  wordLen: number;
  timeLeft: number;
  showClock: boolean;
  clearCanvasSignal: number;
  waitingForPlayers: boolean;
  // Callbacks
  setReceiveHandler: (fn: ((cmd: DrawCommand) => void) | null) => void;
  onEmitDraw: (cmd: DrawCommand) => void;
  onWordSelect: (word: string) => void;
  onSkipTurn: () => void;
  onRequestStart: (settings: { duration: number; rounds: number }) => void;
  onStopGame: () => void;
  onPlayAgain: (settings: { duration: number; rounds: number }) => void;
  onExit: () => void;
  celebrateBursts: { id: number; emoji: string }[];
  onCelebrate: (emoji: string) => void;
  onCelebrateBurstDone: (id: number) => void;
}

// Apply a draw command to a canvas context (used by the receive handler).
// Coordinates are normalised to [0,1] — multiply back by canvas dimensions.
function applyCommand(
  ctx: CanvasRenderingContext2D,
  canvas: HTMLCanvasElement,
  cmd: DrawCommand,
) {
  const w = canvas.width;
  const h = canvas.height;
  const minDim = Math.min(w, h);

  if (cmd.t === "clr") {
    ctx.clearRect(0, 0, w, h);
  } else if (cmd.t === "f") {
    ctx.globalCompositeOperation = "source-over";
    ctx.fillStyle = cmd.c;
    ctx.fillRect(0, 0, w, h);
  } else if (cmd.t === "s" || cmd.t === "l") {
    if (w === 0 || h === 0) return; // canvas not sized yet — skip, snap will catch up
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    if (cmd.t === "s" && cmd.e) {
      ctx.globalCompositeOperation = "destination-out";
      ctx.lineWidth = cmd.r * minDim * 2.5;
      ctx.strokeStyle = "rgba(0,0,0,1)";
    } else {
      ctx.globalCompositeOperation = "source-over";
      ctx.lineWidth = cmd.r * minDim;
      ctx.strokeStyle = cmd.c;
    }
    ctx.beginPath();
    ctx.moveTo(cmd.x1 * w, cmd.y1 * h);
    ctx.lineTo(cmd.x2 * w, cmd.y2 * h);
    ctx.stroke();
  } else if (cmd.t === "snap") {
    // Full-canvas catch-up frame — apply as soon as the image decodes
    const img = new Image();
    img.onload = () => {
      ctx.globalCompositeOperation = "source-over";
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
    };
    img.src = cmd.data;
  }
}

export function DrawingGame({
  theme,
  connected,
  players,
  gameStarted,
  gameEnded,
  finalPlayers,
  currentRound,
  totalRounds,
  turnDuration,
  currentUserDrawing,
  playerDrawing,
  showWords,
  wordChoices,
  selectedWord,
  wordLen,
  timeLeft,
  showClock,
  clearCanvasSignal,
  waitingForPlayers,
  setReceiveHandler,
  onEmitDraw,
  onWordSelect,
  onSkipTurn,
  onRequestStart,
  onStopGame,
  onPlayAgain,
  onExit,
  celebrateBursts,
  onCelebrate,
  onCelebrateBurstDone,
}: DrawingGameProps) {
  // Canvas
  const canvasContainerRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const isPaintingRef = useRef(false);
  const lastPosRef = useRef<{ x: number; y: number } | null>(null);
  const startPointRef = useRef<{ x: number; y: number } | null>(null);
  // Incremented each time the canvas is cleared; snap callbacks check this to
  // avoid drawing stale previous-turn snapshots onto a fresh canvas.
  const clearGenRef = useRef(0);

  // Tool state — handlers are re-created each render so closures are always fresh
  const [color, setColor] = useState("#000000");
  const [radius, setRadius] = useState(6);
  const [isEraser, setIsEraser] = useState(false);
  const [straightLineMode, setStraightLineMode] = useState(false);

  // Play win sound once when game ends
  useEffect(() => { if (gameEnded) playWinSound(); }, [gameEnded]);

  // Pre-game settings (shown before the Start button)
  const [settingDuration, setSettingDuration] = useState(turnDuration);
  const [settingRounds, setSettingRounds] = useState(() => normalizeRoundOption(totalRounds));
  // Keep settings in sync if server sends updated values (after play-again)
  useEffect(() => { setSettingDuration(turnDuration); }, [turnDuration]);
  useEffect(() => { setSettingRounds(normalizeRoundOption(totalRounds)); }, [totalRounds]);

  // ── Receive handler: apply draw commands directly to canvas (no React state) ──
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    setReceiveHandler((cmd) => {
      const ctx = canvas.getContext("2d");
      if (!ctx) return;
      if (cmd.t === "snap") {
        // Capture generation before async image decode — if the canvas is cleared
        // between now and onload, skip drawing the stale snapshot.
        const gen = clearGenRef.current;
        const img = new Image();
        img.onload = () => {
          if (clearGenRef.current !== gen) return;
          ctx.globalCompositeOperation = "source-over";
          ctx.clearRect(0, 0, canvas.width, canvas.height);
          ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        };
        img.src = cmd.data;
        return;
      }
      applyCommand(ctx, canvas, cmd);
    });

    return () => setReceiveHandler(null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []); // stable — canvasRef never changes after mount

  // ── Resize canvas to fill container ──
  useEffect(() => {
    const container = canvasContainerRef.current;
    const canvas = canvasRef.current;
    if (!container || !canvas) return;
    const obs = new ResizeObserver(() => {
      const { width, height } = container.getBoundingClientRect();
      canvas.width = Math.floor(width);
      canvas.height = Math.floor(height);
    });
    obs.observe(container);
    return () => obs.disconnect();
  }, []);

  // ── Clear canvas between turns ──
  useEffect(() => {
    if (clearCanvasSignal === 0) return;
    clearGenRef.current++;
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext("2d");
    if (ctx && canvas) ctx.clearRect(0, 0, canvas.width, canvas.height);
  }, [clearCanvasSignal]);

  // ── Canvas helpers ──
  function getCoords(e: React.MouseEvent<HTMLCanvasElement>) {
    const rect = canvasRef.current!.getBoundingClientRect();
    return { x: e.clientX - rect.left, y: e.clientY - rect.top };
  }

  function getTouchPos(e: React.TouchEvent<HTMLCanvasElement>) {
    const rect = canvasRef.current!.getBoundingClientRect();
    // touches is empty on touchend — fall back to changedTouches
    const touch = e.touches[0] ?? e.changedTouches[0];
    return { x: touch.clientX - rect.left, y: touch.clientY - rect.top };
  }

  function normCoord(pos: { x: number; y: number }, canvas: HTMLCanvasElement) {
    return { nx: pos.x / canvas.width, ny: pos.y / canvas.height };
  }

  // Shared: draw one stroke segment locally and emit the delta
  function applyStroke(
    ctx: CanvasRenderingContext2D,
    canvas: HTMLCanvasElement,
    from: { x: number; y: number },
    to: { x: number; y: number },
  ) {
    const minDim = Math.min(canvas.width, canvas.height);
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    if (isEraser) {
      ctx.globalCompositeOperation = "destination-out";
      ctx.lineWidth = radius * 2.5;
      ctx.strokeStyle = "rgba(0,0,0,1)";
    } else {
      ctx.globalCompositeOperation = "source-over";
      ctx.lineWidth = radius;
      ctx.strokeStyle = color;
    }
    ctx.beginPath();
    ctx.moveTo(from.x, from.y);
    ctx.lineTo(to.x, to.y);
    ctx.stroke();
    const { nx: x1, ny: y1 } = normCoord(from, canvas);
    const { nx: x2, ny: y2 } = normCoord(to, canvas);
    onEmitDraw({ t: "s", x1, y1, x2, y2, c: color, r: radius / minDim, e: isEraser });
  }

  // Shared: send snapshot at end of each stroke
  function emitSnapshot() {
    const canvas = canvasRef.current;
    if (canvas) onEmitDraw({ t: "snap", data: canvas.toDataURL("image/png") });
  }

  // Shared: draw straight line from startPoint to pos and emit
  function applyStraightLine(
    ctx: CanvasRenderingContext2D,
    canvas: HTMLCanvasElement,
    to: { x: number; y: number },
  ) {
    if (!startPointRef.current) return;
    const minDim = Math.min(canvas.width, canvas.height);
    ctx.globalCompositeOperation = "source-over";
    ctx.lineCap = "round";
    ctx.lineWidth = radius;
    ctx.strokeStyle = color;
    ctx.beginPath();
    ctx.moveTo(startPointRef.current.x, startPointRef.current.y);
    ctx.lineTo(to.x, to.y);
    ctx.stroke();
    const { nx: x1, ny: y1 } = normCoord(startPointRef.current, canvas);
    const { nx: x2, ny: y2 } = normCoord(to, canvas);
    onEmitDraw({ t: "l", x1, y1, x2, y2, c: color, r: radius / minDim });
    startPointRef.current = null;
  }

  // ── Mouse drawing ──
  function onMouseDown(e: React.MouseEvent<HTMLCanvasElement>) {
    if (!currentUserDrawing) return;
    isPaintingRef.current = true;
    const pos = getCoords(e);
    lastPosRef.current = pos;
    if (straightLineMode) startPointRef.current = pos;
  }

  function onMouseMove(e: React.MouseEvent<HTMLCanvasElement>) {
    if (!isPaintingRef.current || !currentUserDrawing || straightLineMode) return;
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext("2d");
    if (!ctx || !lastPosRef.current || !canvas) return;
    const pos = getCoords(e);
    applyStroke(ctx, canvas, lastPosRef.current, pos);
    lastPosRef.current = pos;
  }

  function onMouseUp(e: React.MouseEvent<HTMLCanvasElement>) {
    if (!currentUserDrawing) return;
    if (straightLineMode && startPointRef.current) {
      const canvas = canvasRef.current;
      const ctx = canvas?.getContext("2d");
      if (ctx && canvas) applyStraightLine(ctx, canvas, getCoords(e));
    }
    isPaintingRef.current = false;
    lastPosRef.current = null;
    emitSnapshot();
  }

  function onMouseLeave() {
    isPaintingRef.current = false;
    lastPosRef.current = null;
    startPointRef.current = null;
  }

  // ── Touch drawing ──
  function onTouchStart(e: React.TouchEvent<HTMLCanvasElement>) {
    if (!currentUserDrawing) return;
    isPaintingRef.current = true;
    const pos = getTouchPos(e);
    lastPosRef.current = pos;
    if (straightLineMode) startPointRef.current = pos;
  }

  function onTouchMove(e: React.TouchEvent<HTMLCanvasElement>) {
    if (!isPaintingRef.current || !currentUserDrawing || straightLineMode) return;
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext("2d");
    if (!ctx || !lastPosRef.current || !canvas) return;
    const pos = getTouchPos(e);
    applyStroke(ctx, canvas, lastPosRef.current, pos);
    lastPosRef.current = pos;
  }

  function onTouchEnd(e: React.TouchEvent<HTMLCanvasElement>) {
    if (!currentUserDrawing) return;
    if (straightLineMode && startPointRef.current) {
      const canvas = canvasRef.current;
      const ctx = canvas?.getContext("2d");
      if (ctx && canvas) applyStraightLine(ctx, canvas, getTouchPos(e));
    }
    isPaintingRef.current = false;
    lastPosRef.current = null;
    emitSnapshot();
  }

  function onTouchCancel() {
    isPaintingRef.current = false;
    lastPosRef.current = null;
    startPointRef.current = null;
  }

  function doFillCanvas() {
    if (!currentUserDrawing) return;
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext("2d");
    if (!ctx || !canvas) return;
    ctx.globalCompositeOperation = "source-over";
    ctx.fillStyle = color;
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    onEmitDraw({ t: "f", c: color });
  }

  function doClearCanvas() {
    if (!currentUserDrawing) return;
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext("2d");
    if (!ctx || !canvas) return;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    onEmitDraw({ t: "clr" });
  }

  // ── Render ──
  const medalEmoji = ["🥇", "🥈", "🥉"];
  const DURATIONS = [30, 45, 60, 90];
  return (
    <div className="relative flex h-full flex-col gap-1.5 overflow-hidden">

      {/* Results overlay */}
      {gameEnded && (
        <div className="absolute inset-0 z-30 flex flex-col items-center justify-center gap-4 rounded-xl bg-black/80 backdrop-blur-sm animate-fade-in">
          <div className="flex items-center gap-2 text-white animate-slide-up">
            <Trophy size={22} className="text-yellow-300" />
            <span className="text-lg font-bold">Game Over!</span>
          </div>
          <div className="w-full max-w-xs space-y-2 px-4">
            {finalPlayers.map((p, i) => (
              <div key={p.id} className={cn(
                "flex items-center gap-3 rounded-xl border px-3 py-2.5",
                i === 0 ? "border-yellow-400/40 bg-yellow-400/10" : "border-white/10 bg-white/5"
              )}>
                <span className="text-xl leading-none">{medalEmoji[i] ?? `${i + 1}.`}</span>
                <span className="flex-1 truncate text-sm font-bold text-white">{p.name}</span>
                <span className={cn("text-sm font-bold tabular-nums", i === 0 ? "text-yellow-300" : theme.textMuted)}>
                  {p.points} pts
                </span>
              </div>
            ))}
          </div>
          <CelebratePad
            className="flex justify-center rounded-xl border border-white/10 bg-white/5 px-3 py-2"
            bursts={celebrateBursts}
            onCelebrate={onCelebrate}
            onBurstDone={onCelebrateBurstDone}
          />
          <div className="flex gap-2">
            <button
              className={cn("flex items-center gap-1.5 rounded-xl px-5 py-2 text-sm font-bold transition active:scale-95", theme.button)}
              onClick={() => onPlayAgain({ duration: settingDuration, rounds: settingRounds })}
              type="button"
            >
              <RotateCcw size={14} /> Play Again
            </button>
            <button
              className={cn("flex items-center gap-1.5 rounded-xl border px-4 py-2 text-sm font-bold transition hover:bg-white/10", theme.softButton)}
              onClick={onExit}
              type="button"
            >
              <X size={14} /> Exit
            </button>
          </div>
        </div>
      )}

      {/* Status bar */}
      <div className="flex shrink-0 items-center gap-2 rounded-xl border border-white/10 bg-white/5 px-3 py-2">
        <div className="min-w-0 flex-1 text-sm font-semibold">
          {!gameStarted && !gameEnded && <span className={theme.textMuted}>Waiting…</span>}
          {gameEnded && <span className={theme.textMuted}>Game finished</span>}
          {gameStarted && showWords && playerDrawing && (
            <span>{currentUserDrawing ? "✏️ Pick a word!" : `${playerDrawing.name} is choosing…`}</span>
          )}
          {gameStarted && showClock && !showWords && (
            <span className="flex items-center gap-2">
              {currentUserDrawing && selectedWord
                ? <span className="font-bold tracking-widest">{selectedWord.toUpperCase()}</span>
                : " "
              }
              <span className={cn("text-xs", theme.textMuted)}>
                {currentUserDrawing ? "Draw it!" : "Guess in chat →"}
              </span>
            </span>
          )}
          {gameStarted && !showClock && !showWords && !playerDrawing && (
            <span className={theme.textMuted}>Next turn…</span>
          )}
        </div>

        {gameStarted && (
          <span className={cn("shrink-0 text-[10px] font-bold tabular-nums", theme.textMuted)}>
            R{currentRound}/{totalRounds}
          </span>
        )}

        {showClock && (
          <div className={cn(
            "flex h-9 w-9 shrink-0 items-center justify-center rounded-full border text-sm font-bold tabular-nums",
            timeLeft <= 10 ? "border-red-400/50 bg-red-500/20 text-red-300" : "border-white/20 bg-white/10"
          )}>
            {timeLeft}
          </div>
        )}

        {gameStarted && (
          <button
            className={cn("shrink-0 flex items-center gap-1 rounded-lg border px-2 py-1.5 text-xs font-bold transition hover:bg-red-500/20 hover:border-red-400/40", theme.softButton)}
            onClick={onStopGame} title="End game" type="button"
          >
            <Square size={12} /> End Game
          </button>
        )}
        <button
          className={cn("shrink-0 rounded-lg border p-1.5 transition hover:bg-white/10", theme.softButton)}
          onClick={onExit} title="Exit" type="button"
        >
          <X size={14} />
        </button>
      </div>

      {/* Canvas + player list */}
      <div className="flex min-h-0 flex-1 flex-col gap-1.5 lg:flex-row">

        {/* Canvas — full width on mobile (order-1), right side on desktop (lg:order-2) */}
        <div ref={canvasContainerRef} className="relative order-1 min-h-0 min-w-0 flex-1 overflow-hidden rounded-xl border border-black/20 bg-white lg:order-2">
          <canvas
            ref={canvasRef}
            className={cn("absolute inset-0", currentUserDrawing ? "touch-none" : "touch-auto")}
            style={{ cursor: currentUserDrawing ? (isEraser ? "cell" : "crosshair") : "default" }}
            onMouseDown={onMouseDown}
            onMouseMove={onMouseMove}
            onMouseUp={onMouseUp}
            onMouseLeave={onMouseLeave}
            onTouchStart={onTouchStart}
            onTouchMove={onTouchMove}
            onTouchEnd={onTouchEnd}
            onTouchCancel={onTouchCancel}
          />

          {/* Word picker overlay */}
          {showWords && playerDrawing && (
            <div className="absolute inset-0 z-20 flex flex-col items-center justify-center gap-4 bg-black/70 backdrop-blur-sm animate-fade-in">
              {currentUserDrawing ? (
                <>
                  <p className="text-sm font-bold text-white">Choose a word to draw:</p>
                  <div className="flex flex-wrap justify-center gap-3">
                    {wordChoices.map((w) => (
                      <button
                        key={w}
                        className={cn("rounded-xl px-5 py-2.5 text-sm font-bold transition animate-pop-spring", theme.button)}
                        onClick={() => onWordSelect(w)}
                        type="button"
                      >
                        {w}
                      </button>
                    ))}
                  </div>
                  <button
                    className={cn("flex items-center gap-1.5 rounded-xl border px-4 py-2 text-xs font-bold text-white transition hover:bg-white/10 active:scale-95", theme.softButton)}
                    onClick={onSkipTurn}
                    type="button"
                  >
                    <SkipForward size={14} /> Skip my turn
                  </button>
                </>
              ) : (
                <p className="rounded-xl bg-black/40 px-6 py-3 text-sm font-bold text-white">
                  {playerDrawing.name} is choosing a word…
                </p>
              )}
            </div>
          )}

          {/* Waiting / settings overlay */}
          {!gameStarted && !gameEnded && (
            <div className="absolute inset-0 z-20 flex flex-col items-center justify-center gap-3 overflow-y-auto bg-white/95 p-4 backdrop-blur-sm animate-fade-in">
              {!connected ? (
                <>
                  <div className="h-6 w-6 animate-spin rounded-full border-2 border-slate-300 border-t-slate-700" />
                  <p className="text-sm font-bold text-slate-700">Connecting to game server…</p>
                  <p className="text-xs text-slate-400 text-center">
                    This can take a moment if the realtime service is waking up.
                  </p>
                </>
              ) : players.length < 2 ? (
                <>
                  <p className="text-sm font-bold text-slate-800">Waiting for another player…</p>
                  <p className="text-xs text-slate-500">Both players need to click the 🖌️ icon</p>
                  <p className="rounded-full bg-slate-100 px-3 py-1 text-xs font-semibold text-slate-600">
                    {players.length}/2 players ready
                  </p>
                  <button
                    className={cn("mt-1 rounded-xl px-8 py-2.5 text-sm font-bold transition active:scale-95 disabled:cursor-not-allowed disabled:opacity-60", theme.button)}
                    onClick={() => onRequestStart({ duration: settingDuration, rounds: settingRounds })}
                    disabled={waitingForPlayers}
                    type="button"
                  >
                    {waitingForPlayers ? "Waiting..." : "Start Game"}
                  </button>
                </>
              ) : (
                <>
                  <p className="text-sm font-bold text-slate-800">Both players ready!</p>

                  {/* Settings */}
                  <div className="w-full max-w-55 space-y-3">
                    <div>
                      <p className="mb-1.5 text-[10px] font-bold uppercase tracking-wide text-slate-500">Timer per turn</p>
                      <div className="flex gap-1.5">
                        {DURATIONS.map((d) => (
                          <button
                            key={d}
                            className={cn(
                              "flex-1 rounded-lg border py-1.5 text-xs font-bold transition",
                              settingDuration === d ? theme.button : "border-slate-200 bg-slate-50 text-slate-600 hover:bg-slate-100"
                            )}
                            onClick={() => setSettingDuration(d)}
                            type="button"
                          >
                            {d}s
                          </button>
                        ))}
                      </div>
                    </div>
                    <div>
                      <p className="mb-1.5 text-[10px] font-bold uppercase tracking-wide text-slate-500">Rounds</p>
                      <div className="flex gap-1.5">
                        {ROUNDS_OPTIONS.map((r) => (
                          <button
                            key={r}
                            className={cn(
                              "flex-1 rounded-lg border py-1.5 text-xs font-bold transition",
                              settingRounds === r ? theme.button : "border-slate-200 bg-slate-50 text-slate-600 hover:bg-slate-100"
                            )}
                            onClick={() => setSettingRounds(r)}
                            type="button"
                          >
                            {r}
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>

                  <button
                    className={cn("mt-1 rounded-xl px-8 py-2.5 text-sm font-bold transition active:scale-95", theme.button)}
                    onClick={() => onRequestStart({ duration: settingDuration, rounds: settingRounds })}
                    type="button"
                  >
                    Start Game
                  </button>
                </>
              )}
            </div>
          )}
        </div>

        {/* Player list — compact vertical column on mobile (order-2), sidebar on desktop (lg:order-1) */}
        <div className="order-2 flex shrink-0 flex-col gap-1 overflow-y-auto no-scrollbar
                        lg:order-1 lg:w-18 lg:overflow-y-auto">
          {players.length === 0 && (
            <p className={cn("p-2 text-center text-[9px] leading-snug", theme.textMuted)}>—</p>
          )}
          {players.map((p) => {
            const isDrawing = p.id === playerDrawing?.id;
            return (
              <div key={p.id} className={cn(
                "rounded-lg border transition",
                // Mobile: compact horizontal row
                "flex items-center gap-1.5 px-1.5 py-1",
                // Desktop: centered column card
                "lg:flex-col lg:items-center lg:gap-0.5 lg:p-1.5 lg:text-center",
                isDrawing ? "border-current/40 bg-white/10" : "border-white/10 bg-white/5"
              )}>
                {/* Avatar — smaller on mobile */}
                <div className={cn(
                  "shrink-0 overflow-hidden rounded-full font-bold",
                  "flex h-6 w-6 items-center justify-center text-[10px]",
                  "lg:h-8 lg:w-8 lg:text-sm",
                  isDrawing ? "bg-white/20" : "bg-white/10"
                )}>
                  {p.avatar ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={p.avatar} alt={p.name} className="h-full w-full object-cover" />
                  ) : (
                    p.name.charAt(0).toUpperCase()
                  )}
                </div>

                {/* Name + points — inline on mobile, stacked on desktop */}
                <div className="flex min-w-0 flex-1 items-center justify-between gap-1 lg:flex-col lg:items-center lg:gap-0 lg:w-full">
                  <span className="truncate text-[9px] font-semibold leading-tight">{p.name}</span>
                  <span className={cn("shrink-0 text-[9px] font-bold tabular-nums", theme.textMuted)}>
                    {p.points} pts
                  </span>
                </div>

                {/* Drawing badge — emoji on mobile to save space, text on desktop */}
                {isDrawing && (
                  <>
                    <span className="shrink-0 text-[11px] lg:hidden">✏️</span>
                    <span className={cn("hidden rounded px-1 py-px text-[8px] font-bold uppercase leading-none lg:block", theme.chip)}>
                      Drawing
                    </span>
                  </>
                )}
              </div>
            );
          })}
        </div>
      </div>

      {/* Drawing toolbar — drawer only */}
      {currentUserDrawing && (
        <div className="flex shrink-0 flex-wrap items-center gap-2 rounded-xl border border-white/10 bg-white/5 px-2.5 py-2">
          <div className="flex flex-wrap gap-1">
            {PALETTE.map((c) => (
              <button
                key={c}
                className={cn("h-5 w-5 rounded-full border-2 transition hover:scale-110 active:scale-95",
                  color === c && !isEraser ? "border-white scale-110 shadow-md" : "border-white/30")}
                style={{ backgroundColor: c }}
                onClick={() => { setColor(c); setIsEraser(false); }}
                type="button"
              />
            ))}
            <input
              type="color" value={color}
              className="h-5 w-5 cursor-pointer rounded-full border-0 bg-transparent p-0"
              onChange={(e) => { setColor(e.target.value); setIsEraser(false); }}
            />
          </div>

          <div className="flex items-center gap-1">
            <button className={cn("flex h-6 w-6 items-center justify-center rounded border", theme.softButton)}
              onClick={() => setRadius((r) => Math.max(1, r - 2))} type="button"><Minus size={10} /></button>
            <span className="w-5 text-center text-[10px] font-bold tabular-nums">{radius}</span>
            <button className={cn("flex h-6 w-6 items-center justify-center rounded border", theme.softButton)}
              onClick={() => setRadius((r) => Math.min(40, r + 2))} type="button"><Plus size={10} /></button>
          </div>

          <button className={cn("flex h-6 items-center gap-1 rounded border px-2 text-[10px] font-bold", isEraser ? theme.button : theme.softButton)}
            onClick={() => setIsEraser((v) => !v)} type="button"><Eraser size={10} /> Eraser</button>

          <button className={cn("flex h-6 items-center gap-1 rounded border px-2 text-[10px] font-bold", straightLineMode ? theme.button : theme.softButton)}
            onClick={() => setStraightLineMode((v) => !v)} type="button">Line</button>

          <button className={cn("flex h-6 items-center gap-1 rounded border px-2 text-[10px] font-bold", theme.softButton)}
            onClick={doFillCanvas} type="button">Fill</button>

          <button className={cn("flex h-6 items-center gap-1 rounded border px-2 text-[10px] font-bold", theme.softButton)}
            onClick={doClearCanvas} type="button"><Trash2 size={10} /> Clear</button>
        </div>
      )}
    </div>
  );
}
