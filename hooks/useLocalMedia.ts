"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { PresenceUser } from "@/components/movie-room/types";
import { createLocalMediaPeer, getCandidateRoute, loadIceServers } from "@/services/webrtc/localMediaPeer";

export type LocalMediaKind = "video" | "audio";

export type LocalMediaMetadata = {
  sessionId: string;
  name: string;
  type: string;
  kind: LocalMediaKind;
  size: number;
  duration: number;
  width?: number;
  height?: number;
  bitrateKbps?: number;
  thumbnail?: string;
  hostId: string;
  hostName: string;
  startedAtMs: number;
};

type LocalMediaSignal =
  | { kind: "offer"; sessionId: string; targetUserId: string; description: RTCSessionDescriptionInit }
  | { kind: "answer"; sessionId: string; targetUserId: string; description: RTCSessionDescriptionInit }
  | { kind: "ice"; sessionId: string; targetUserId: string; candidate: RTCIceCandidateInit }
  | { kind: "restart-request"; sessionId: string; targetUserId: string };

type LocalMediaSyncPayload = Partial<LocalMediaMetadata> & {
  sessionId?: string;
  currentTime?: number;
  duration?: number;
  isPlaying?: boolean;
  playbackRate?: number;
  volume?: number;
  muted?: boolean;
  loop?: boolean;
  sentAtMs?: number;
  message?: string;
};

type PeerStatus = {
  userId: string;
  name: string;
  connectionState: RTCPeerConnectionState;
  iceState: RTCIceConnectionState;
  route: "p2p" | "turn" | "unknown";
  bitrateKbps: number;
  latencyMs: number | null;
};

type PeerRecord = {
  pc: RTCPeerConnection;
  lastBytes: number;
  lastStatsAt: number;
};

type UseLocalMediaOptions = {
  currentUserId?: string | null;
  currentUserName: string;
  users: PresenceUser[];
  canHost: boolean;
  sendSignal: (payload: Record<string, unknown>) => void;
  sendSync: (syncType: string, payload: Record<string, unknown>) => void;
};

const SUPPORTED_TYPES = new Set([
  "video/mp4",
  "video/webm",
  "video/quicktime",
  "video/x-matroska",
  "audio/mpeg",
  "audio/wav",
  "audio/mp4",
  "audio/aac",
  "audio/ogg",
]);

function makeSessionId() {
  return `local-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}

function getMediaKind(file: File): LocalMediaKind | null {
  if (file.type.startsWith("video/")) return "video";
  if (file.type.startsWith("audio/")) return "audio";
  const name = file.name.toLowerCase();
  if (/\.(mp4|webm|mov|mkv)$/.test(name)) return "video";
  if (/\.(mp3|wav|m4a|aac|ogg)$/.test(name)) return "audio";
  return null;
}

function getCaptureStream(el: HTMLMediaElement) {
  const media = el as HTMLMediaElement & {
    captureStream?: () => MediaStream;
    mozCaptureStream?: () => MediaStream;
  };
  return media.captureStream?.() ?? media.mozCaptureStream?.() ?? null;
}

function formatUnsupported(file: File) {
  return `This browser cannot stream "${file.name}". Try MP4/WebM video or MP3/WAV/OGG audio.`;
}

async function loadMetadata(file: File, url: string, sessionId: string, hostId: string, hostName: string): Promise<LocalMediaMetadata> {
  const kind = getMediaKind(file);
  if (!kind || (file.type && !SUPPORTED_TYPES.has(file.type) && !file.type.startsWith(`${kind}/`))) {
    throw new Error(formatUnsupported(file));
  }

  const el = document.createElement(kind);
  el.preload = "metadata";
  el.muted = true;
  el.src = url;

  await new Promise<void>((resolve, reject) => {
    const cleanup = () => {
      el.onloadedmetadata = null;
      el.onerror = null;
    };
    el.onloadedmetadata = () => { cleanup(); resolve(); };
    el.onerror = () => { cleanup(); reject(new Error(formatUnsupported(file))); };
  });

  let thumbnail: string | undefined;
  if (kind === "video") {
    try {
      el.currentTime = Math.min(1, Math.max(0, (Number.isFinite(el.duration) ? el.duration : 1) / 10));
      await new Promise<void>((resolve) => {
        const done = () => {
          el.onseeked = null;
          resolve();
        };
        el.onseeked = done;
        window.setTimeout(done, 800);
      });
      const video = el as HTMLVideoElement;
      const canvas = document.createElement("canvas");
      canvas.width = 240;
      canvas.height = Math.max(1, Math.round((video.videoHeight || 9) / Math.max(1, video.videoWidth || 16) * 240));
      const ctx = canvas.getContext("2d");
      if (ctx && video.videoWidth && video.videoHeight) {
        ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
        thumbnail = canvas.toDataURL("image/jpeg", 0.72);
      }
    } catch {
      thumbnail = undefined;
    }
  }

  const duration = Number.isFinite(el.duration) ? el.duration : 0;
  const bitrateKbps = duration > 0 ? Math.round((file.size * 8) / duration / 1000) : undefined;

  return {
    sessionId,
    name: file.name,
    type: file.type || "application/octet-stream",
    kind,
    size: file.size,
    duration,
    width: kind === "video" ? (el as HTMLVideoElement).videoWidth || undefined : undefined,
    height: kind === "video" ? (el as HTMLVideoElement).videoHeight || undefined : undefined,
    bitrateKbps,
    thumbnail,
    hostId,
    hostName,
    startedAtMs: Date.now(),
  };
}

export function useLocalMedia({
  currentUserId,
  currentUserName,
  users,
  canHost,
  sendSignal,
  sendSync,
}: UseLocalMediaOptions) {
  const hostMediaRef = useRef<HTMLMediaElement | null>(null);
  const remoteMediaRef = useRef<HTMLMediaElement | null>(null);
  const peersRef = useRef(new Map<string, PeerRecord>());
  const streamRef = useRef<MediaStream | null>(null);
  const metadataRef = useRef<LocalMediaMetadata | null>(null);
  const iceServersRef = useRef<RTCIceServer[]>([]);
  const currentUserIdRef = useRef(currentUserId ?? null);
  const sendSignalRef = useRef(sendSignal);
  const sendSyncRef = useRef(sendSync);
  const usersRef = useRef(users);
  const isHostRef = useRef(isHost);

  const [localUrl, setLocalUrl] = useState<string | null>(null);
  const [metadata, setMetadata] = useState<LocalMediaMetadata | null>(null);
  const [remoteStream, setRemoteStream] = useState<MediaStream | null>(null);
  const [isHost, setIsHost] = useState(false);
  const [active, setActive] = useState(false);
  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [playbackRate, setPlaybackRate] = useState(1);
  const [volume, setVolumeState] = useState(80);
  const [muted, setMuted] = useState(false);
  const [loop, setLoop] = useState(false);
  const [buffering, setBuffering] = useState(false);
  const [error, setError] = useState("");
  const [peerStatuses, setPeerStatuses] = useState<PeerStatus[]>([]);
  const [status, setStatus] = useState<"idle" | "selecting" | "ready" | "streaming" | "ended" | "error">("idle");

  useEffect(() => {
    currentUserIdRef.current = currentUserId ?? null;
    sendSignalRef.current = sendSignal;
    sendSyncRef.current = sendSync;
    usersRef.current = users;
    metadataRef.current = metadata;
    isHostRef.current = isHost;
  }, [currentUserId, isHost, metadata, sendSignal, sendSync, users]);

  const remoteUserIds = useMemo(
    () => users.map((user) => user.id).filter((id) => id && id !== currentUserId),
    [users, currentUserId]
  );

  const sendMediaSync = useCallback((syncType: string, payload: LocalMediaSyncPayload = {}) => {
    const sessionId = metadataRef.current?.sessionId ?? payload.sessionId;
    if (!sessionId) return;
    sendSyncRef.current(syncType, { ...payload, sessionId, sentAtMs: Date.now() });
  }, []);

  const closePeer = useCallback((userId: string) => {
    peersRef.current.get(userId)?.pc.close();
    peersRef.current.delete(userId);
    setPeerStatuses((items) => items.filter((item) => item.userId !== userId));
  }, []);

  const stopAllPeers = useCallback(() => {
    for (const record of peersRef.current.values()) record.pc.close();
    peersRef.current.clear();
    setPeerStatuses([]);
  }, []);

  const updatePeerStatus = useCallback((userId: string, patch: Partial<PeerStatus>) => {
    const name = usersRef.current.find((user) => user.id === userId)?.name ?? "Peer";
    setPeerStatuses((items) => {
      const current = items.find((item) => item.userId === userId);
      const next: PeerStatus = {
        userId,
        name,
        connectionState: patch.connectionState ?? current?.connectionState ?? "new",
        iceState: patch.iceState ?? current?.iceState ?? "new",
        route: patch.route ?? current?.route ?? "unknown",
        bitrateKbps: patch.bitrateKbps ?? current?.bitrateKbps ?? 0,
        latencyMs: patch.latencyMs ?? current?.latencyMs ?? null,
      };
      return current ? items.map((item) => item.userId === userId ? next : item) : [...items, next];
    });
  }, []);

  const ensureIceServers = useCallback(async () => {
    if (!iceServersRef.current.length) iceServersRef.current = await loadIceServers();
    return iceServersRef.current;
  }, []);

  const sendOffer = useCallback(async (userId: string, iceRestart = false) => {
    const record = peersRef.current.get(userId);
    const sessionId = metadataRef.current?.sessionId;
    if (!record || !sessionId) return;
    try {
      const offer = await record.pc.createOffer({ iceRestart });
      await record.pc.setLocalDescription(offer);
      if (record.pc.localDescription) {
        sendSignalRef.current({ kind: "offer", sessionId, targetUserId: userId, description: record.pc.localDescription });
      }
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Could not start local media stream.");
    }
  }, []);

  const ensureHostPeer = useCallback(async (userId: string) => {
    if (!metadataRef.current || !streamRef.current || !currentUserIdRef.current || userId === currentUserIdRef.current) return null;
    const existing = peersRef.current.get(userId);
    if (existing) return existing.pc;

    const pc = createLocalMediaPeer(await ensureIceServers());
    const record: PeerRecord = { pc, lastBytes: 0, lastStatsAt: Date.now() };
    peersRef.current.set(userId, record);
    updatePeerStatus(userId, { connectionState: pc.connectionState, iceState: pc.iceConnectionState });

    streamRef.current.getTracks().forEach((track) => pc.addTrack(track, streamRef.current as MediaStream));

    pc.onicecandidate = (event) => {
      const sessionId = metadataRef.current?.sessionId;
      if (event.candidate && sessionId) {
        sendSignalRef.current({ kind: "ice", sessionId, targetUserId: userId, candidate: event.candidate.toJSON() });
      }
    };
    pc.onconnectionstatechange = () => {
      updatePeerStatus(userId, { connectionState: pc.connectionState });
      if (pc.connectionState === "failed") void sendOffer(userId, true);
      if (pc.connectionState === "closed") closePeer(userId);
    };
    pc.oniceconnectionstatechange = () => {
      updatePeerStatus(userId, { iceState: pc.iceConnectionState });
      if (pc.iceConnectionState === "failed") void pc.restartIce?.();
    };

    void sendOffer(userId);
    return pc;
  }, [closePeer, ensureIceServers, sendOffer, updatePeerStatus]);

  const ensureViewerPeer = useCallback(async (hostId: string, sessionId: string) => {
    const existing = peersRef.current.get(hostId);
    if (existing) return existing.pc;

    const pc = createLocalMediaPeer(await ensureIceServers());
    peersRef.current.set(hostId, { pc, lastBytes: 0, lastStatsAt: Date.now() });
    updatePeerStatus(hostId, { connectionState: pc.connectionState, iceState: pc.iceConnectionState });

    pc.onicecandidate = (event) => {
      if (event.candidate) {
        sendSignalRef.current({ kind: "ice", sessionId, targetUserId: hostId, candidate: event.candidate.toJSON() });
      }
    };
    pc.ontrack = (event) => {
      const stream = event.streams[0] ?? new MediaStream([event.track]);
      setRemoteStream(stream);
      setActive(true);
      setStatus("streaming");
      const el = remoteMediaRef.current;
      if (el) {
        el.srcObject = stream;
        void el.play().catch(() => undefined);
      }
    };
    pc.onconnectionstatechange = () => {
      updatePeerStatus(hostId, { connectionState: pc.connectionState });
      if (pc.connectionState === "failed") {
        sendSignalRef.current({ kind: "restart-request", sessionId, targetUserId: hostId });
      }
    };
    pc.oniceconnectionstatechange = () => {
      updatePeerStatus(hostId, { iceState: pc.iceConnectionState });
    };
    return pc;
  }, [ensureIceServers, updatePeerStatus]);

  const publishSelected = useCallback(() => {
    const item = metadataRef.current;
    if (!item) return;
    sendMediaSync("media:selected", item);
  }, [sendMediaSync]);

  const connectHostToPeers = useCallback(() => {
    if (!isHost || !streamRef.current || !metadataRef.current) return;
    publishSelected();
    for (const userId of remoteUserIds) void ensureHostPeer(userId);
    for (const userId of peersRef.current.keys()) {
      if (!remoteUserIds.includes(userId)) closePeer(userId);
    }
  }, [closePeer, ensureHostPeer, isHost, publishSelected, remoteUserIds]);

  const startCaptureFromHostElement = useCallback(() => {
    if (!isHostRef.current || !metadataRef.current) return;
    const el = hostMediaRef.current;
    if (!el) return;
    const stream = getCaptureStream(el);
    if (!stream) {
      setError("This browser does not support local media captureStream(). Try Chrome or Edge.");
      setStatus("error");
      return;
    }
    streamRef.current = stream;
    setDuration(Number.isFinite(el.duration) ? el.duration : metadataRef.current.duration);
    setStatus("ready");
    connectHostToPeers();
    window.requestAnimationFrame(() => {
      if (hostMediaRef.current && hostMediaRef.current.paused) {
        void hostMediaRef.current.play().catch(() => undefined);
      }
    });
  }, [connectHostToPeers]);

  const selectFile = useCallback(async (file: File) => {
    if (!canHost || !currentUserIdRef.current) {
      setError("Only the room host can start local media streaming.");
      return;
    }
    setStatus("selecting");
    setError("");
    stopAllPeers();
    if (localUrl) URL.revokeObjectURL(localUrl);

    const url = URL.createObjectURL(file);
    const sessionId = makeSessionId();
    try {
      const item = await loadMetadata(file, url, sessionId, currentUserIdRef.current, currentUserName);
      setLocalUrl(url);
      setMetadata(item);
      setIsHost(true);
      isHostRef.current = true;
      setActive(true);
      setCurrentTime(0);
      setDuration(item.duration);
      setIsPlaying(false);
      setStatus("ready");
      sendMediaSync("media:selected", item);
      window.requestAnimationFrame(() => {
        const el = hostMediaRef.current;
        if (!el) return;
        if (el.src !== url) el.src = url;
        void el.play().then(() => {
          setIsPlaying(true);
          setStatus("streaming");
          sendMediaSync("media:play", { currentTime: el.currentTime, duration: el.duration, isPlaying: true, playbackRate: el.playbackRate });
        }).catch(() => undefined);
      });
    } catch (caught) {
      URL.revokeObjectURL(url);
      setStatus("error");
      setError(caught instanceof Error ? caught.message : "Could not load local media.");
    }
  }, [canHost, currentUserName, localUrl, sendMediaSync, stopAllPeers]);

  const play = useCallback(() => {
    const el = hostMediaRef.current;
    if (!isHostRef.current || !el) return;
    void el.play().then(() => {
      setIsPlaying(true);
      setStatus("streaming");
      sendMediaSync("media:play", { currentTime: el.currentTime, duration: el.duration, isPlaying: true, playbackRate: el.playbackRate });
    }).catch((caught) => setError(caught instanceof Error ? caught.message : "Playback was blocked by the browser."));
  }, [sendMediaSync]);

  const pause = useCallback(() => {
    const el = hostMediaRef.current;
    if (!isHostRef.current || !el) return;
    el.pause();
    setIsPlaying(false);
    sendMediaSync("media:pause", { currentTime: el.currentTime, duration: el.duration, isPlaying: false, playbackRate: el.playbackRate });
  }, [sendMediaSync]);

  const seek = useCallback((time: number) => {
    const el = hostMediaRef.current;
    if (!isHostRef.current || !el) return;
    el.currentTime = Math.max(0, Math.min(time, Number.isFinite(el.duration) ? el.duration : time));
    setCurrentTime(el.currentTime);
    sendMediaSync("media:seek", { currentTime: el.currentTime, duration: el.duration, isPlaying: !el.paused, playbackRate: el.playbackRate });
  }, [sendMediaSync]);

  const setRate = useCallback((rate: number) => {
    const next = Math.max(0.25, Math.min(2, rate));
    setPlaybackRate(next);
    if (hostMediaRef.current) hostMediaRef.current.playbackRate = next;
    sendMediaSync("media:sync", { currentTime: hostMediaRef.current?.currentTime ?? currentTime, playbackRate: next, isPlaying });
  }, [currentTime, isPlaying, sendMediaSync]);

  const setVolume = useCallback((nextVolume: number) => {
    const next = Math.max(0, Math.min(100, nextVolume));
    setVolumeState(next);
    const el = isHostRef.current ? hostMediaRef.current : remoteMediaRef.current;
    if (el) el.volume = next / 100;
  }, []);

  const toggleMute = useCallback(() => {
    setMuted((value) => {
      const next = !value;
      const el = isHostRef.current ? hostMediaRef.current : remoteMediaRef.current;
      if (el) el.muted = next;
      return next;
    });
  }, []);

  const toggleLoop = useCallback(() => {
    if (!isHostRef.current) return;
    setLoop((value) => {
      const next = !value;
      if (hostMediaRef.current) hostMediaRef.current.loop = next;
      sendMediaSync("media:sync", { currentTime: hostMediaRef.current?.currentTime ?? currentTime, loop: next, isPlaying });
      return next;
    });
  }, [currentTime, isPlaying, sendMediaSync]);

  const markBuffering = useCallback(() => {
    if (!isHostRef.current) return;
    setBuffering(true);
    sendMediaSync("media:buffer", { currentTime: hostMediaRef.current?.currentTime ?? currentTime, isPlaying });
  }, [currentTime, isPlaying, sendMediaSync]);

  const markPlaying = useCallback(() => {
    if (!isHostRef.current) return;
    setBuffering(false);
    setIsPlaying(true);
    sendMediaSync("media:play", {
      currentTime: hostMediaRef.current?.currentTime ?? currentTime,
      duration: hostMediaRef.current?.duration ?? duration,
      isPlaying: true,
      playbackRate,
    });
  }, [currentTime, duration, playbackRate, sendMediaSync]);

  const noteTimeUpdate = useCallback((time: number) => {
    setCurrentTime(time);
  }, []);

  const stop = useCallback(() => {
    const sessionId = metadataRef.current?.sessionId;
    hostMediaRef.current?.pause();
    stopAllPeers();
    streamRef.current?.getTracks().forEach((track) => track.stop());
    streamRef.current = null;
    setRemoteStream(null);
    setActive(false);
    setIsHost(false);
    setIsPlaying(false);
    setBuffering(false);
    setStatus("ended");
    setMetadata(null);
    setCurrentTime(0);
    if (localUrl) {
      URL.revokeObjectURL(localUrl);
      setLocalUrl(null);
    }
    if (sessionId) sendSyncRef.current("media:ended", { sessionId, sentAtMs: Date.now() });
  }, [localUrl, stopAllPeers]);

  const handleSync = useCallback((syncType: string, payload: Record<string, unknown>) => {
    if (!syncType.startsWith("media:")) return;
    const data = payload as LocalMediaSyncPayload;
    const sessionId = typeof data.sessionId === "string" ? data.sessionId : "";
    if (!sessionId) return;
    if (metadataRef.current?.sessionId && metadataRef.current.sessionId !== sessionId && syncType !== "media:selected") return;

    if (syncType === "media:selected") {
      if (data.hostId === currentUserIdRef.current) return;
      const item = data as LocalMediaMetadata;
      setMetadata(item);
      setActive(true);
      setIsHost(false);
      setStatus("ready");
      setDuration(typeof item.duration === "number" ? item.duration : 0);
      setError("");
      return;
    }
    if (syncType === "media:ended") {
      setRemoteStream(null);
      setActive(false);
      setIsPlaying(false);
      setStatus("ended");
      setMetadata(null);
      stopAllPeers();
      return;
    }
    if (syncType === "media:error") {
      setError(typeof data.message === "string" ? data.message : "Local media stream failed.");
      setStatus("error");
      return;
    }
    if (typeof data.currentTime === "number") setCurrentTime(data.currentTime);
    if (typeof data.duration === "number") setDuration(data.duration);
    if (typeof data.playbackRate === "number") setPlaybackRate(data.playbackRate);
    if (typeof data.isPlaying === "boolean") setIsPlaying(data.isPlaying);
    if (typeof data.loop === "boolean") setLoop(data.loop);
    if (syncType === "media:buffer") setBuffering(true);
    if (syncType === "media:play") {
      setBuffering(false);
      void remoteMediaRef.current?.play().catch(() => undefined);
    }
    if (syncType === "media:pause") remoteMediaRef.current?.pause();
  }, [stopAllPeers]);

  const handleSignal = useCallback(async (payload: Record<string, unknown>) => {
    const signal = payload as Partial<LocalMediaSignal> & { fromUserId?: string };
    const fromUserId = signal.fromUserId;
    const myId = currentUserIdRef.current;
    if (!fromUserId || !myId || fromUserId === myId) return;
    if (signal.targetUserId && signal.targetUserId !== myId) return;
    if (!signal.sessionId) return;

    try {
      if (signal.kind === "offer" && signal.description) {
        const pc = await ensureViewerPeer(fromUserId, signal.sessionId);
        await pc.setRemoteDescription(signal.description);
        const answer = await pc.createAnswer();
        await pc.setLocalDescription(answer);
        if (pc.localDescription) {
          sendSignalRef.current({ kind: "answer", sessionId: signal.sessionId, targetUserId: fromUserId, description: pc.localDescription });
        }
      } else if (signal.kind === "answer" && signal.description) {
        const record = peersRef.current.get(fromUserId);
        if (record) await record.pc.setRemoteDescription(signal.description);
      } else if (signal.kind === "ice" && signal.candidate) {
        const record = peersRef.current.get(fromUserId);
        if (record) await record.pc.addIceCandidate(signal.candidate);
      } else if (signal.kind === "restart-request" && isHost) {
        await ensureHostPeer(fromUserId);
        await sendOffer(fromUserId, true);
      }
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Local media WebRTC connection failed.");
    }
  }, [ensureHostPeer, ensureViewerPeer, isHost, sendOffer]);

  useEffect(() => {
    if (!remoteMediaRef.current || !remoteStream) return;
    remoteMediaRef.current.srcObject = remoteStream;
    remoteMediaRef.current.volume = volume / 100;
    remoteMediaRef.current.muted = muted;
    void remoteMediaRef.current.play().catch(() => undefined);
  }, [muted, remoteStream, volume]);

  useEffect(() => {
    if (!isHost || !active) return;
    const id = window.setInterval(() => {
      const el = hostMediaRef.current;
      if (!el || !metadataRef.current) return;
      setCurrentTime(el.currentTime);
      setDuration(Number.isFinite(el.duration) ? el.duration : duration);
      sendMediaSync("media:sync", {
        currentTime: el.currentTime,
        duration: Number.isFinite(el.duration) ? el.duration : duration,
        isPlaying: !el.paused,
        playbackRate: el.playbackRate,
        loop: el.loop,
      });
    }, 2500);
    return () => window.clearInterval(id);
  }, [active, duration, isHost, sendMediaSync]);

  useEffect(() => {
    if (!active) return;
    const id = window.setInterval(() => {
      for (const [userId, record] of peersRef.current) {
        void record.pc.getStats().then(async (stats) => {
          let bytes = 0;
          let latencyMs: number | null = null;
          stats.forEach((report) => {
            const entry = report as RTCStats & Record<string, unknown>;
            if ((entry.type === "outbound-rtp" || entry.type === "inbound-rtp") && !entry.isRemote) {
              bytes += Number(entry.bytesSent ?? entry.bytesReceived ?? 0);
            }
            if (entry.type === "candidate-pair" && (entry as Record<string, unknown>).selected === true) {
              const rtt = entry.currentRoundTripTime;
              if (typeof rtt === "number") latencyMs = Math.round(rtt * 1000);
            }
          });
          const now = Date.now();
          const deltaSeconds = Math.max(0.5, (now - record.lastStatsAt) / 1000);
          const bitrateKbps = Math.max(0, Math.round(((bytes - record.lastBytes) * 8) / deltaSeconds / 1000));
          record.lastBytes = bytes;
          record.lastStatsAt = now;
          const route = await getCandidateRoute(record.pc).catch(() => "unknown" as const);
          updatePeerStatus(userId, { bitrateKbps, latencyMs, route });
        }).catch(() => undefined);
      }
    }, 2000);
    return () => window.clearInterval(id);
  }, [active, updatePeerStatus]);

  useEffect(() => () => {
    stopAllPeers();
    streamRef.current?.getTracks().forEach((track) => track.stop());
    if (localUrl) URL.revokeObjectURL(localUrl);
  }, [localUrl, stopAllPeers]);

  return {
    hostMediaRef,
    remoteMediaRef,
    localUrl,
    metadata,
    remoteStream,
    isHost,
    active,
    isPlaying,
    currentTime,
    duration,
    playbackRate,
    volume,
    muted,
    loop,
    buffering,
    error,
    status,
    peerStatuses,
    connectedPeerCount: peerStatuses.filter((peer) => peer.connectionState === "connected").length,
    selectFile,
    startCaptureFromHostElement,
    play,
    pause,
    seek,
    setRate,
    setVolume,
    toggleMute,
    toggleLoop,
    markBuffering,
    markPlaying,
    noteTimeUpdate,
    stop,
    handleSync,
    handleSignal,
  };
}

export type LocalMediaController = ReturnType<typeof useLocalMedia>;
