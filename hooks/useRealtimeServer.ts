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
}

const PING_INTERVAL = 15_000;
const MAX_RECONNECT_DELAY = 30_000;

export function useRealtimeServer({ roomId, userId, name, email, avatarUrl }: Options) {
  const [onlineUsers, setOnlineUsers] = useState<RealtimeUser[]>([]);
  const [typingUsers, setTypingUsers] = useState<TypingUser[]>([]);
  const [connected, setConnected] = useState(false);

  const wsRef = useRef<WebSocket | null>(null);
  const connectRef = useRef<() => void>(() => {});
  const pingRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const reconnectRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const reconnectDelay = useRef(2000);
  const mountedRef = useRef(true);
  const optionsRef = useRef({ roomId, userId, name, email, avatarUrl });
  useLayoutEffect(() => {
    optionsRef.current = { roomId, userId, name, email, avatarUrl };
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
        reconnectDelay.current = 2000; // reset backoff on success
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
          const data = JSON.parse(event.data as string) as {
            type: string;
            users?: RealtimeUser[];
            typing?: TypingUser[];
          };
          switch (data.type) {
            case "joined":
              if (data.users) setOnlineUsers(data.users);
              if (data.typing) setTypingUsers(data.typing);
              break;
            case "presence":
              if (data.users) setOnlineUsers(data.users);
              break;
            case "typing":
              if (data.users !== undefined) setTypingUsers(data.users as TypingUser[]);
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

  return { onlineUsers, typingUsers, connected, sendTyping, sendStopTyping };
}
