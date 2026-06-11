"use client";

import { useEffect, useRef, useState } from "react";
import { io, type Socket } from "socket.io-client";

export interface SLPlayer {
  id: string;
  name: string;
  avatar: string;
  pos: number;
  color: string;
}

export interface SLInvite {
  requestedBy: string;
  requestedByName: string;
}

export interface SLDiceRoll {
  roll: number;
  playerId: string;
  fromPos: number;
  toPos: number;
  event: "snake" | "ladder" | "bounce" | "none";
  players: SLPlayer[];
  nextTurnIndex: number;
}

function getSocketOrigin() {
  const configured = process.env.NEXT_PUBLIC_SOCKET_URL?.trim();
  const origin =
    configured ||
    (typeof window !== "undefined" ? window.location.origin : "http://localhost:3000");
  return origin
    .replace(/^wss:\/\//, "https://")
    .replace(/^ws:\/\//, "http://")
    .replace(/\/$/, "");
}

export function useSnakeLadderGame({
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
  const joinedRef = useRef(joined);
  joinedRef.current = joined;
  const pendingBotStartRef = useRef(false);

  const [connected, setConnected] = useState(false);
  const [players, setPlayers] = useState<SLPlayer[]>([]);
  const [gameStarted, setGameStarted] = useState(false);
  const [gameEnded, setGameEnded] = useState(false);
  const [winner, setWinner] = useState<SLPlayer | null>(null);
  const [currentTurnIndex, setCurrentTurnIndex] = useState(0);
  const [mySocketId, setMySocketId] = useState<string>("");
  const [lastRoll, setLastRoll] = useState<SLDiceRoll | null>(null);
  const [waitingForPlayers, setWaitingForPlayers] = useState(false);
  const [gameInvite, setGameInvite] = useState<SLInvite | null>(null);
  const [startError, setStartError] = useState("");

  // When joined flips to true on an already-connected socket, emit join-room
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
      setWinner(null);
      setCurrentTurnIndex(0);
      setMySocketId("");
      setLastRoll(null);
      setWaitingForPlayers(false);
      setGameInvite(null);
      setStartError("");
      return;
    }

    const socket = io(`${getSocketOrigin()}/snakeladder`, {
      transports: ["polling", "websocket"],
      reconnectionAttempts: 10,
      reconnectionDelay: 1500,
    });
    socketRef.current = socket;

    socket.on("connect", () => {
      setConnected(true);
      setMySocketId(socket.id ?? "");
      socket.emit("watch-room", { roomId });
      if (joinedRef.current) {
        socket.emit("join-room", {
          roomId,
          username: viewerNameRef.current,
          avatar: viewerAvatarRef.current,
        });
      }
    });

    socket.on("disconnect", () => setConnected(false));
    socket.on("connect_error", (err) => {
      setConnected(false);
      console.warn("[snakeladder] connect_error:", err.message);
    });

    socket.on("updated-players", (p: SLPlayer[]) => setPlayers([...p]));

    socket.on("game-state", ({ gameStarted: gs }: { gameStarted: boolean }) => {
      if (gs) setGameStarted(true);
    });

    socket.on("game-start", () => {
      pendingBotStartRef.current = false;
      setGameStarted(true);
      setGameEnded(false);
      setWinner(null);
      setLastRoll(null);
      setWaitingForPlayers(false);
      setGameInvite(null);
      setStartError("");
      setCurrentTurnIndex(0);
    });

    socket.on("game-already-started", ({ currentTurnIndex: cti }: { currentTurnIndex: number }) => {
      setGameStarted(true);
      setCurrentTurnIndex(cti);
    });

    socket.on("game-ready", () => {
      setGameStarted(false);
      setGameEnded(false);
      setWinner(null);
      setLastRoll(null);
    });

    socket.on("game-stop", () => {
      setGameStarted(false);
      setLastRoll(null);
      setWaitingForPlayers(false);
    });

    socket.on("game-invite", (invite: SLInvite) => {
      if (pendingBotStartRef.current) {
        pendingBotStartRef.current = false;
        setWaitingForPlayers(false);
        setGameInvite(null);
        setStartError("Bot mode is unavailable on the connected realtime server. Redeploy or restart the realtime server.");
        return;
      }
      if (invite.requestedBy === socket.id) {
        setWaitingForPlayers(true);
        setGameInvite(null);
      } else {
        setGameInvite(invite);
      }
    });

    socket.on("start-result", ({ ok, error }: { ok: boolean; error?: string }) => {
      if (ok) return;
      pendingBotStartRef.current = false;
      setWaitingForPlayers(false);
      setStartError(error ?? "Could not start Snake & Ladder.");
    });

    socket.on("dice-rolled", (data: SLDiceRoll) => {
      setPlayers([...data.players]);
      setLastRoll(data);
      setCurrentTurnIndex(data.nextTurnIndex);
    });

    socket.on("game-end", ({ winner: w, players: finalPlayers }: { winner: SLPlayer; players: SLPlayer[] }) => {
      setGameStarted(false);
      setGameEnded(true);
      setWinner(w);
      setPlayers([...finalPlayers]);
      setWaitingForPlayers(false);
    });

    return () => {
      socket.disconnect();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [enabled, roomId]);

  function rollDice() {
    socketRef.current?.emit("roll-dice", { roomId });
  }

  function requestStart(difficulty: "easy" | "medium" | "hard" = "medium", withBot = false) {
    pendingBotStartRef.current = withBot;
    setStartError("");
    setGameInvite(null);
    setWaitingForPlayers(!withBot && players.length < 2);
    socketRef.current?.emit("request-start", { roomId, difficulty, withBot });
  }

  function playAgain() {
    setGameEnded(false);
    setWinner(null);
    setLastRoll(null);
    setCurrentTurnIndex(0);
    socketRef.current?.emit("play-again", { roomId });
  }

  function stopGame() {
    socketRef.current?.emit("stop-game", { roomId });
  }

  function dismissInvite() {
    setGameInvite(null);
  }

  return {
    connected,
    players,
    gameStarted,
    gameEnded,
    winner,
    currentTurnIndex,
    mySocketId,
    lastRoll,
    waitingForPlayers,
    gameInvite,
    startError,
    rollDice,
    requestStart,
    playAgain,
    stopGame,
    dismissInvite,
  };
}
