"use client";

import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";

export type RealtimeUser = {
  userId: string;
  name: string;
  email: string | null;
  avatarUrl: string | null;
  joinedAt: string;
  lastSeen: string;
};

export type TypingUser = {
  userId: string;
  name: string;
  avatarUrl: string | null;
};

interface Options {
  roomId: string;
  userId: string | null | undefined;
  name: string | null | undefined;
  email: string | null | undefined;
  avatarUrl: string | null | undefined;
  onRoomSync?: (syncType: string, payload: Record<string, unknown>) => void;
  onRoomJoinState?: (state: { isPlaying: boolean; positionAtUpdate: number; updatedAtMs: number; youtubeUrl?: string }) => void;
  onVoiceSignal?: (payload: Record<string, unknown>) => void;
  onLocalMediaSignal?: (payload: Record<string, unknown>) => void;
}

const PING_INTERVAL = 15_000;
const MAX_RECONNECT_DELAY = 30_000;
const INITIAL_RECONNECT_DELAY = 500;

export function useRealtimeServer({ roomId, userId, name, email, avatarUrl, onRoomSync, onRoomJoinState, onVoiceSignal, onLocalMediaSignal }: Options) {
  const [onlineUsers, setOnlineUsers] = useState<RealtimeUser[]>([]);
  const [typingUsers, setTypingUsers] = useState<TypingUser[]>([]);
  const [connected, setConnected] = useState(false);

  const wsRef = useRef<WebSocket | null>(null);
  const connectRef = useRef<() => void>(() => {});
  const pingRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const reconnectRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const reconnectDelay = useRef(INITIAL_RECONNECT_DELAY);
  const mountedRef = useRef(true);
  const optionsRef = useRef({ roomId, userId, name, email, avatarUrl, onRoomSync, onRoomJoinState, onVoiceSignal, onLocalMediaSignal });
  useLayoutEffect(() => {
    optionsRef.current = { roomId, userId, name, email, avatarUrl, onRoomSync, onRoomJoinState, onVoiceSignal, onLocalMediaSignal };
  });

  const clearPing = () => {
    if (pingRef.current) { clearInterval(pingRef.current); pingRef.current = null; }
  };
  const clearReconnect = () => {
    if (reconnectRef.current) { clearTimeout(reconnectRef.current); reconnectRef.current = null; }
  };

  const connect = useCallback(() => {
    const url = process.env.NEXT_PUBLIC_REALTIME_URL;
    if (!url || !mountedRef.current) return;

    const { roomId: rid, userId: uid, name: n, email: e, avatarUrl: a } = optionsRef.current;
    if (!rid || !uid) return;

    try {
      const wsUrl = url.endsWith("/ws") ? url : `${url}/ws`;
      const ws = new WebSocket(wsUrl);
      wsRef.current = ws;

      ws.onopen = () => {
        if (!mountedRef.current) { ws.close(); return; }
        reconnectDelay.current = INITIAL_RECONNECT_DELAY; // reset backoff on success
        setConnected(true);

        ws.send(JSON.stringify({ type: "join", roomId: rid, userId: uid, name: n, email: e, avatarUrl: a }));

        // Ping every 30s — keeps Render server alive and updates lastSeen
        clearPing();
        pingRef.current = setInterval(() => {
          if (ws.readyState === ws.OPEN) {
            ws.send(JSON.stringify({ type: "ping" }));
          }
        }, PING_INTERVAL);
      };

      ws.onmessage = (event) => {
        try {
          const data = JSON.parse(event.data as string) as Record<string, unknown>;
          switch (data.type) {
            case "joined":
              if (Array.isArray(data.users)) setOnlineUsers(data.users as RealtimeUser[]);
              if (Array.isArray(data.typing)) setTypingUsers(data.typing as TypingUser[]);
              // Server sends the live play state when joining a room
              if (data.roomSync && typeof data.roomSync === "object") {
                optionsRef.current.onRoomJoinState?.(data.roomSync as Parameters<NonNullable<Options["onRoomJoinState"]>>[0]);
              }
              if (Array.isArray(data.subtitleLibrary)) {
                optionsRef.current.onRoomSync?.("subtitle-library", { items: data.subtitleLibrary as Record<string, unknown>[] });
              }
              break;
            case "presence":
              if (Array.isArray(data.users)) setOnlineUsers(data.users as RealtimeUser[]);
              break;
            case "typing":
              if (Array.isArray(data.users)) setTypingUsers(data.users as TypingUser[]);
              break;
            case "room-sync":
              if (typeof data.syncType === "string" && data.payload && typeof data.payload === "object") {
                optionsRef.current.onRoomSync?.(data.syncType, data.payload as Record<string, unknown>);
              }
              break;
            case "voice-signal":
              if (data.payload && typeof data.payload === "object") {
                optionsRef.current.onVoiceSignal?.(data.payload as Record<string, unknown>);
              }
              break;
            case "local-media-signal":
              if (data.payload && typeof data.payload === "object") {
                optionsRef.current.onLocalMediaSignal?.(data.payload as Record<string, unknown>);
              }
              break;
          }
        } catch { /* skip */ }
      };

      ws.onclose = () => {
        clearPing();
        setConnected(false);
        if (!mountedRef.current) return;
        // Exponential backoff reconnect
        reconnectRef.current = setTimeout(() => {
          reconnectDelay.current = Math.min(reconnectDelay.current * 2, MAX_RECONNECT_DELAY);
          connectRef.current();
        }, reconnectDelay.current);
      };

      ws.onerror = () => {
        ws.close();
      };
    } catch {
      // WebSocket constructor can throw if URL is invalid
    }
  }, []); // stable — reads from optionsRef
  useLayoutEffect(() => {
    connectRef.current = connect;
  });

  // Connect on mount, clean up on unmount
  useEffect(() => {
    mountedRef.current = true;
    connect();

    // On mobile, browsers throttle/suspend timers when backgrounded.
    // When the tab becomes visible again, send an immediate ping so
    // the server doesn't mark this user as offline from the gap.
    function handleVisibilityChange() {
      if (document.visibilityState !== "visible") return;
      const ws = wsRef.current;
      if (ws && ws.readyState === ws.OPEN) {
        ws.send(JSON.stringify({ type: "ping" }));
      } else {
        // WebSocket dropped while backgrounded — reconnect now
        clearReconnect();
        connect();
      }
    }
    document.addEventListener("visibilitychange", handleVisibilityChange);

    return () => {
      mountedRef.current = false;
      document.removeEventListener("visibilitychange", handleVisibilityChange);
      clearPing();
      clearReconnect();
      const ws = wsRef.current;
      if (ws) {
        ws.onclose = null; // prevent reconnect on intentional close
        ws.close();
        wsRef.current = null;
      }
      setOnlineUsers([]);
      setTypingUsers([]);
      setConnected(false);
    };
  }, [connect, roomId]); // reconnect when roomId changes

  // Re-join if user info changes while connected
  useEffect(() => {
    const ws = wsRef.current;
    if (!ws || ws.readyState !== ws.OPEN || !userId || !roomId) return;
    ws.send(JSON.stringify({ type: "join", roomId, userId, name, email, avatarUrl }));
  }, [roomId, userId, name, email, avatarUrl]);

  const sendTyping = useCallback(() => {
    const ws = wsRef.current;
    if (ws && ws.readyState === ws.OPEN) ws.send(JSON.stringify({ type: "typing" }));
  }, []);

  const sendStopTyping = useCallback(() => {
    const ws = wsRef.current;
    if (ws && ws.readyState === ws.OPEN) ws.send(JSON.stringify({ type: "stop-typing" }));
  }, []);

  const sendRoomSync = useCallback((syncType: string, payload: Record<string, unknown>) => {
    const ws = wsRef.current;
    if (ws && ws.readyState === ws.OPEN) ws.send(JSON.stringify({ type: "room-sync", syncType, payload }));
  }, []);

  const sendVoiceSignal = useCallback((payload: Record<string, unknown>) => {
    const ws = wsRef.current;
    if (ws && ws.readyState === ws.OPEN) ws.send(JSON.stringify({ type: "voice-signal", payload }));
  }, []);

  const sendLocalMediaSignal = useCallback((payload: Record<string, unknown>) => {
    const ws = wsRef.current;
    if (ws && ws.readyState === ws.OPEN) ws.send(JSON.stringify({ type: "local-media-signal", payload }));
  }, []);

  return { onlineUsers, typingUsers, connected, sendTyping, sendStopTyping, sendRoomSync, sendVoiceSignal, sendLocalMediaSignal };
}
