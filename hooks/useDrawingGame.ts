"use client";

import { useEffect, useRef, useState } from "react";
import { io, type Socket } from "socket.io-client";
import { getRandomWords } from "@/components/game/words";

export interface GamePlayer {
  id: string;
  name: string;
  points: number;
  avatar?: string;
}

export interface GameChatMessage {
  id: string;
  sender: string;
  message: string;
  isRightGuess: boolean;
  timestamp: number;
}

export interface GameInvite {
  requestedBy: string;
  requestedByName: string;
  turnDuration: number;
  totalRounds: number;
}

// Compact draw-command types — short keys minimise socket payload
export type DrawCommand =
  | { t: "s"; x1: number; y1: number; x2: number; y2: number; c: string; r: number; e: boolean }
  | { t: "l"; x1: number; y1: number; x2: number; y2: number; c: string; r: number }
  | { t: "f"; c: string }
  | { t: "clr" }
  | { t: "snap"; data: string }; // full canvas snapshot — sent on mouseup as a catch-up frame

function getSocketOrigin() {
  const configured = process.env.NEXT_PUBLIC_SOCKET_URL?.trim();
  const origin = configured || (typeof window !== "undefined" ? window.location.origin : "http://localhost:3000");

  return origin
    .replace(/^wss:\/\//, "https://")
    .replace(/^ws:\/\//, "http://")
    .replace(/\/$/, "");
}

export function useDrawingGame({
  roomId,
  viewerName,
  viewerAvatar,
  enabled,
  joined,
}: {
  roomId: string;
  viewerName: string;
  viewerAvatar?: string | null;
  enabled: boolean;
  joined: boolean;
}) {
  const socketRef = useRef<Socket | null>(null);
  const viewerNameRef = useRef(viewerName);
  viewerNameRef.current = viewerName;
  const viewerAvatarRef = useRef(viewerAvatar ?? "");
  viewerAvatarRef.current = viewerAvatar ?? "";

  // Callback registered by DrawingGame to apply incoming draw commands directly
  // to the canvas — bypasses React state entirely so nothing is ever batched/dropped.
  const receiveHandlerRef = useRef<((cmd: DrawCommand) => void) | null>(null);

  const [connected, setConnected] = useState(false);
  const [players, setPlayers] = useState<GamePlayer[]>([]);
  const [gameStarted, setGameStarted] = useState(false);
  const [gameEnded, setGameEnded] = useState(false);
  const [finalPlayers, setFinalPlayers] = useState<GamePlayer[]>([]);
  const [currentRound, setCurrentRound] = useState(1);
  const [totalRounds, setTotalRounds] = useState(10);
  const [turnDuration, setTurnDuration] = useState(45);
  const [currentUserDrawing, setCurrentUserDrawing] = useState(false);
  const [playerDrawing, setPlayerDrawing] = useState<GamePlayer | null>(null);
  const [showWords, setShowWords] = useState(false);
  const [wordChoices, setWordChoices] = useState<string[]>([]);
  const [selectedWord, setSelectedWord] = useState<string | null>(null);
  const [wordLen, setWordLen] = useState(0);
  const [guessedWord, setGuessedWord] = useState(false);
  const [timeLeft, setTimeLeft] = useState(45);
  const [showClock, setShowClock] = useState(false);
  const [clearCanvasSignal, setClearCanvasSignal] = useState(0);
  const [gameChatMessages, setGameChatMessages] = useState<GameChatMessage[]>([]);
  const [gameInvite, setGameInvite] = useState<GameInvite | null>(null);
  const [waitingForPlayers, setWaitingForPlayers] = useState(false);
  const [celebrateBursts, setCelebrateBursts] = useState<{ id: number; emoji: string }[]>([]);
  const celebrateIdRef = useRef(0);

  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const turnDurationRef = useRef(60); // keep in sync with state so startTimer closure always has latest value
  const joinedRef = useRef(joined);
  joinedRef.current = joined;

  // When joined transitions false→true on an already-connected socket,
  // emit join-room immediately (the connect handler only fires once at
  // connection time, so we need this separate path for late joins).
  useEffect(() => {
    if (!joined) return;
    const socket = socketRef.current;
    if (!socket?.connected) return;
    socket.emit("join-room", {
      roomId,
      username: viewerNameRef.current,
      avatar: viewerAvatarRef.current,
    });
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [joined]);

  useEffect(() => {
    if (!enabled) {
      socketRef.current?.disconnect();
      socketRef.current = null;
      setConnected(false);
      setPlayers([]);
      setGameStarted(false);
      setGameEnded(false);
      setFinalPlayers([]);
      setCurrentRound(1);
      setCurrentUserDrawing(false);
      setPlayerDrawing(null);
      setShowWords(false);
      setWordChoices([]);
      setSelectedWord(null);
      setWordLen(0);
      setGuessedWord(false);
      setTimeLeft(60);
      setShowClock(false);
      setClearCanvasSignal(0);
      setGameChatMessages([]);
      setGameInvite(null);
      setWaitingForPlayers(false);
      setCelebrateBursts([]);
      stopTimer();
      return;
    }

    // In production, NEXT_PUBLIC_SOCKET_URL can point to a separate Socket.IO server
    // (needed on serverless hosts like Vercel). Falls back to same origin (works on
    // Railway, Render, DigitalOcean, etc. where node server.js runs as the start command).
    const socket = io(`${getSocketOrigin()}/game`, {
      transports: ["polling", "websocket"],
      reconnectionAttempts: 10,
      reconnectionDelay: 1500,
    });
    socketRef.current = socket;

    socket.on("connect", () => {
      setConnected(true);
      socket.emit("watch-room", { roomId });
      if (joinedRef.current) {
        socket.emit("join-room", { roomId, username: viewerNameRef.current, avatar: viewerAvatarRef.current });
      }
    });

    socket.on("disconnect", () => setConnected(false));
    socket.on("connect_error", (err) => {
      setConnected(false);
      console.warn("[game] connect_error:", err.message);
    });

    socket.on("updated-players", (p: GamePlayer[]) => setPlayers([...p]));

    socket.on("game-state", ({ gameStarted: gs }: { gameStarted: boolean }) => {
      if (gs) setGameStarted(true);
    });

    socket.on("game-start", ({ turnDuration: td, totalRounds: tr }: { turnDuration: number; totalRounds: number }) => {
      setGameStarted(true);
      setGameEnded(false);
      setGameInvite(null);
      setWaitingForPlayers(false);
      setTurnDuration(td); turnDurationRef.current = td;
      setTotalRounds(tr);
    });

    socket.on("game-already-started", () => setGameStarted(true));

    // After play-again: server cleared scores and sends updated settings, but waits for request-start
    socket.on("game-ready", ({ turnDuration: td, totalRounds: tr }: { turnDuration: number; totalRounds: number }) => {
      setGameStarted(false);
      setTurnDuration(td);
      setTotalRounds(tr);
    });

    socket.on("game-stop", () => {
      setGameStarted(false);
      setShowClock(false);
      setCurrentUserDrawing(false);
      setPlayerDrawing(null);
      setShowWords(false);
      setWaitingForPlayers(false);
      stopTimer();
    });

    socket.on("game-invite", (invite: GameInvite) => {
      if (invite.requestedBy === socket.id) {
        setWaitingForPlayers(true);
        setGameInvite(null);
      } else {
        setGameInvite(invite);
      }
    });

    socket.on("start-turn", (player: GamePlayer) => {
      setGameStarted(true);
      setGuessedWord(false);
      setPlayerDrawing(player);
      setWordChoices(getRandomWords());
      setShowWords(true);
      setSelectedWord(null);
      setClearCanvasSignal((n) => n + 1);
      setCurrentUserDrawing(player.id === socket.id);
    });

    socket.on("word-len", (wl: number) => setWordLen(wl));

    socket.on("start-draw", (player: GamePlayer) => {
      setGameStarted(true);
      setShowWords(false);
      setShowClock(true);
      // DO NOT increment clearCanvasSignal here — start-turn already cleared the canvas.
      // Doing it again races with the first draw commands that arrive via the ref callback.
      startTimer();
      setCurrentUserDrawing(player.id === socket.id);
    });

    socket.on("end-turn", (player: GamePlayer) => {
      setGuessedWord(false);
      setPlayerDrawing(null);
      setShowClock(false);
      setSelectedWord(null);
      stopTimer();
      if (player.id === socket.id) setCurrentUserDrawing(false);
    });

    // Draw command arrives — call the canvas handler directly, no React state involved
    socket.on("receiving", (cmd: DrawCommand) => {
      receiveHandlerRef.current?.(cmd);
    });

    socket.on("round-info", ({ current, total }: { current: number; total: number }) => {
      setCurrentRound(current);
      setTotalRounds(total);
    });

    socket.on("recieve-chat", ({
      msg, player, rightGuess, players: updatedPlayers,
    }: { msg: string; player: GamePlayer | null; rightGuess: boolean; players: GamePlayer[] }) => {
      setPlayers([...updatedPlayers]);
      const isMe = player?.id === socket.id;
      if (rightGuess && isMe) setGuessedWord(true);
      setGameChatMessages((prev) => [
        ...prev,
        {
          id: `${Date.now()}-${Math.random()}`,
          sender: isMe ? "You" : (player?.name ?? "?"),
          message: rightGuess
            ? (isMe ? `🎉 You guessed it! (${msg})` : `🎉 ${player?.name} guessed it!`)
            : msg,
          isRightGuess: rightGuess,
          timestamp: Date.now(),
        },
      ]);
    });

    socket.on("all-guessed-correct", () => stopTimer());

    socket.on("celebrate", ({ emoji }: { emoji: string }) => {
      const id = ++celebrateIdRef.current;
      setCelebrateBursts((prev) => [...prev, { id, emoji }]);
    });

    socket.on("game-end", ({ players: sorted }: { players: GamePlayer[] }) => {
      setGameStarted(false);
      setGameEnded(true);
      setFinalPlayers(sorted);
      setGameInvite(null);
      setWaitingForPlayers(false);
      setShowClock(false);
      setCurrentUserDrawing(false);
      setPlayerDrawing(null);
      setShowWords(false);
      stopTimer();
    });

    return () => {
      socket.disconnect();
      stopTimer();
    };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [enabled, roomId]);

  useEffect(() => {
    if (!enabled || !joined) return;
    socketRef.current?.emit("join-room", { roomId, username: viewerNameRef.current, avatar: viewerAvatarRef.current });
  }, [enabled, joined, roomId]);

  function startTimer() {
    stopTimer();
    setTimeLeft(turnDurationRef.current);
    timerRef.current = setInterval(() => {
      setTimeLeft((t) => {
        if (t <= 1) { stopTimer(); return 0; }
        return t - 1;
      });
    }, 1000);
  }

  function stopTimer() {
    if (timerRef.current) { clearInterval(timerRef.current); timerRef.current = null; }
  }

  // Register the canvas draw-command handler from DrawingGame
  function setReceiveHandler(fn: ((cmd: DrawCommand) => void) | null) {
    receiveHandlerRef.current = fn;
  }

  function emitDraw(cmd: DrawCommand) {
    socketRef.current?.emit("sending", { roomId, data: cmd });
  }

  function handleWordSelect(word: string) {
    setShowWords(false);
    setSelectedWord(word);
    socketRef.current?.emit("word-select", { roomId, word });
    setWordChoices([]);
  }

  function handleSkipTurn() {
    // Don't pre-emptively clear showWords/wordChoices here — if we do and
    // the server's start-turn arrives in the same React batch the state
    // reset wins and the next player never sees the word picker.
    // Let end-turn + start-turn from the server drive all state transitions.
    socketRef.current?.emit("skip-turn", { roomId });
  }

  function sendGuess(text: string) {
    socketRef.current?.emit("sending-chat", { roomId, inputMessage: text.toLowerCase() });
  }

  function requestStart(settings: { duration: number; rounds: number }) {
    setWaitingForPlayers(players.length < 2);
    socketRef.current?.emit("request-start", { roomId, duration: settings.duration, rounds: settings.rounds });
  }

  function dismissInvite() {
    setGameInvite(null);
  }

  function stopGame() {
    socketRef.current?.emit("stop-game", { roomId });
  }

  function emitCelebrate(emoji: string) {
    socketRef.current?.emit("celebrate", { roomId, emoji });
  }

  function removeCelebrateBurst(id: number) {
    setCelebrateBursts((prev) => prev.filter((b) => b.id !== id));
  }

  function playAgain(settings: { duration: number; rounds: number }) {
    setGameEnded(false);
    setFinalPlayers([]);
    setGameChatMessages([]);
    setCurrentRound(1);
    socketRef.current?.emit("play-again", { roomId, duration: settings.duration, rounds: settings.rounds });
  }

  return {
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
    guessedWord,
    timeLeft,
    showClock,
    clearCanvasSignal,
    gameChatMessages,
    gameInvite,
    waitingForPlayers,
    celebrateBursts,
    setReceiveHandler,
    emitDraw,
    handleWordSelect,
    handleSkipTurn,
    sendGuess,
    requestStart,
    dismissInvite,
    stopGame,
    playAgain,
    emitCelebrate,
    removeCelebrateBurst,
  };
}
