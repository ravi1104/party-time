"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { PresenceUser } from "@/components/movie-room/types";

export type MediaQuality = "auto" | "hd" | "data-saver";

export type RemoteMediaState = {
  userId: string;
  stream: MediaStream;
  hasAudio: boolean;
  hasVideo: boolean;
  hasScreen: boolean;
  muted: boolean;
};

type VoiceSignal =
  | { kind: "offer"; targetUserId: string; description: RTCSessionDescriptionInit }
  | { kind: "answer"; targetUserId: string; description: RTCSessionDescriptionInit }
  | { kind: "ice"; targetUserId: string; candidate: RTCIceCandidateInit }
  | { kind: "status"; targetUserId?: string; mic: boolean; camera: boolean; screen: boolean };

type PublishedState = {
  mic: boolean;
  camera: boolean;
  screen: boolean;
};

interface UseRoomVoiceChatOptions {
  roomId?: string;
  currentUserId: string | null | undefined;
  users: PresenceUser[];
  sendVoiceSignal: (payload: Record<string, unknown>) => void;
}

const iceServers: RTCIceServer[] = [
  { urls: "stun:stun.l.google.com:19302" },
  { urls: "stun:global.stun.twilio.com:3478" },
];

function isMobileBrowser() {
  if (typeof window === "undefined") return false;
  return window.matchMedia("(pointer: coarse)").matches || /Android|iPhone|iPad|iPod/i.test(navigator.userAgent);
}

function getVideoConstraints(quality: MediaQuality): MediaTrackConstraints {
  if (quality === "hd") {
    return { width: { ideal: 1280 }, height: { ideal: 720 }, frameRate: { ideal: 30, max: 30 } };
  }
  if (quality === "data-saver") {
    return { width: { ideal: 480, max: 640 }, height: { ideal: 270, max: 360 }, frameRate: { ideal: 12, max: 15 } };
  }
  return { width: { ideal: 854 }, height: { ideal: 480 }, frameRate: { ideal: 24, max: 30 } };
}

function stopStream(stream: MediaStream | null) {
  stream?.getTracks().forEach((track) => track.stop());
}

function getMediaDevices() {
  if (typeof navigator === "undefined" || !navigator.mediaDevices?.getUserMedia) {
    throw new Error("Media devices are not available in this browser.");
  }

  return navigator.mediaDevices;
}

export function useRoomVoiceChat({ roomId, currentUserId, users, sendVoiceSignal }: UseRoomVoiceChatOptions) {
  const [micEnabled, setMicEnabled] = useState(false);
  const [cameraEnabled, setCameraEnabled] = useState(false);
  const [screenEnabled, setScreenEnabled] = useState(false);
  const [echoCancellation, setEchoCancellation] = useState(true);
  const [noiseSuppression, setNoiseSuppression] = useState(true);
  const [micSensitivity, setMicSensitivity] = useState(100);
  const [voiceVolume, setVoiceVolume] = useState(85);
  const [quality, setQuality] = useState<MediaQuality>("auto");
  const [permissionError, setPermissionError] = useState("");
  const [remoteMedia, setRemoteMedia] = useState<RemoteMediaState[]>([]);
  const [localPreviewStream, setLocalPreviewStream] = useState<MediaStream | null>(null);
  const [localScreenStream, setLocalScreenStream] = useState<MediaStream | null>(null);
  const [remoteScreenStream, setRemoteScreenStream] = useState<MediaStream | null>(null);

  const peersRef = useRef(new Map<string, RTCPeerConnection>());
  const remoteStreamsRef = useRef(new Map<string, MediaStream>());
  const remoteStatusRef = useRef(new Map<string, PublishedState>());
  const pendingIceCandidatesRef = useRef(new Map<string, RTCIceCandidateInit[]>());
  const makingOfferRef = useRef(new Set<string>());
  const micRawStreamRef = useRef<MediaStream | null>(null);
  const micPublishedStreamRef = useRef<MediaStream | null>(null);
  const cameraStreamRef = useRef<MediaStream | null>(null);
  const screenStreamRef = useRef<MediaStream | null>(null);
  const audioContextRef = useRef<AudioContext | null>(null);
  const micGainRef = useRef<GainNode | null>(null);
  const usersRef = useRef(users);
  const currentUserIdRef = useRef(currentUserId ?? null);
  const publishedRef = useRef<PublishedState>({ mic: false, camera: false, screen: false });

  usersRef.current = users;
  currentUserIdRef.current = currentUserId ?? null;

  const remoteUserIds = useMemo(
    () => users.map((user) => user.id).filter((id) => id && id !== currentUserId),
    [users, currentUserId]
  );

  const [canShareScreen, setCanShareScreen] = useState(false);
  useEffect(() => {
    setCanShareScreen(!!navigator.mediaDevices?.getDisplayMedia && !isMobileBrowser());
  }, []);

  const hasAnyLocalMedia = micEnabled || cameraEnabled || screenEnabled;

  const emitStatus = useCallback((targetUserId?: string) => {
    sendVoiceSignal({
      kind: "status",
      targetUserId,
      mic: publishedRef.current.mic,
      camera: publishedRef.current.camera,
      screen: publishedRef.current.screen,
    });
  }, [sendVoiceSignal]);

  const refreshRemoteMedia = useCallback(() => {
    const entries = Array.from(remoteStreamsRef.current.entries()).map(([userId, stream]) => {
      const status = remoteStatusRef.current.get(userId);
      return {
        userId,
        stream,
        hasAudio: status?.mic ?? stream.getAudioTracks().some((track) => track.readyState === "live"),
        hasVideo: (status?.camera || status?.screen) ?? stream.getVideoTracks().some((track) => track.readyState === "live"),
        hasScreen: status?.screen ?? false,
        muted: !(status?.mic ?? stream.getAudioTracks().some((track) => track.enabled)),
      };
    });
    setRemoteMedia(entries);
    const screenEntry = entries.find((e) => e.hasScreen && e.stream.getVideoTracks().some((t) => t.readyState === "live"));
    setRemoteScreenStream(screenEntry?.stream ?? null);
  }, []);

  const updateLocalPreview = useCallback(() => {
    const stream = new MediaStream();
    cameraStreamRef.current?.getVideoTracks().forEach((track) => stream.addTrack(track));
    screenStreamRef.current?.getVideoTracks().forEach((track) => stream.addTrack(track));
    setLocalPreviewStream(stream.getTracks().length ? stream : null);
  }, []);

  const getPublishedTracks = useCallback(() => {
    return [
      ...(micPublishedStreamRef.current?.getAudioTracks() ?? []),
      ...(screenStreamRef.current?.getTracks() ?? []),
      ...(cameraStreamRef.current?.getVideoTracks() ?? []),
    ].filter((track) => track.readyState === "live");
  }, []);

  const sendOffer = useCallback(async (userId: string) => {
    const pc = peersRef.current.get(userId);
    if (!pc || !currentUserIdRef.current || makingOfferRef.current.has(userId)) return;
    if (pc.signalingState !== "stable") return;
    makingOfferRef.current.add(userId);
    try {
      const offer = await pc.createOffer();
      await pc.setLocalDescription(offer);
      if (pc.localDescription) {
        sendVoiceSignal({ kind: "offer", targetUserId: userId, description: pc.localDescription });
      }
    } catch {
      // The next media toggle or ICE restart can retry.
    } finally {
      makingOfferRef.current.delete(userId);
    }
  }, [sendVoiceSignal]);

  const syncTracksToPeer = useCallback((userId: string) => {
    const pc = peersRef.current.get(userId);
    if (!pc) return;
    pc.getSenders().forEach((sender) => {
      if (sender.track) pc.removeTrack(sender);
    });
    const stream = new MediaStream(getPublishedTracks());
    stream.getTracks().forEach((track) => pc.addTrack(track, stream));
  }, [getPublishedTracks]);

  const closePeerConnections = useCallback(() => {
    for (const pc of peersRef.current.values()) pc.close();
    peersRef.current.clear();
    remoteStreamsRef.current.clear();
    remoteStatusRef.current.clear();
    pendingIceCandidatesRef.current.clear();
    makingOfferRef.current.clear();
    setRemoteMedia([]);
    setRemoteScreenStream(null);
  }, []);

  const ensurePeer = useCallback((userId: string) => {
    if (!currentUserIdRef.current || userId === currentUserIdRef.current) return null;
    const existing = peersRef.current.get(userId);
    if (existing) return existing;

    const pc = new RTCPeerConnection({ iceServers });
    peersRef.current.set(userId, pc);

    pc.onicecandidate = (event) => {
      if (event.candidate) {
        sendVoiceSignal({ kind: "ice", targetUserId: userId, candidate: event.candidate.toJSON() });
      }
    };

    pc.ontrack = (event) => {
      const stream = remoteStreamsRef.current.get(userId) ?? new MediaStream();
      if (!stream.getTracks().some((track) => track.id === event.track.id)) {
        stream.addTrack(event.track);
      }
      remoteStreamsRef.current.set(userId, stream);
      event.track.onended = () => {
        stream.removeTrack(event.track);
        if (!stream.getTracks().length) remoteStreamsRef.current.delete(userId);
        refreshRemoteMedia();
      };
      refreshRemoteMedia();
    };

    pc.onconnectionstatechange = () => {
      if (pc.connectionState === "failed" || pc.connectionState === "disconnected" || pc.connectionState === "closed") {
        if (pc.connectionState === "closed") return;
        void pc.restartIce?.();
      }
    };

    syncTracksToPeer(userId);
    return pc;
  }, [refreshRemoteMedia, sendVoiceSignal, syncTracksToPeer]);

  const renegotiateAll = useCallback(() => {
    for (const userId of remoteUserIds) {
      ensurePeer(userId);
      syncTracksToPeer(userId);
      void sendOffer(userId);
    }
    emitStatus();
  }, [emitStatus, ensurePeer, remoteUserIds, sendOffer, syncTracksToPeer]);

  const flushPendingIceCandidates = useCallback(async (userId: string, pc: RTCPeerConnection) => {
    const pending = pendingIceCandidatesRef.current.get(userId);
    if (!pending?.length || !pc.remoteDescription) return;
    pendingIceCandidatesRef.current.delete(userId);
    for (const candidate of pending) {
      try {
        await pc.addIceCandidate(candidate);
      } catch {
        // Ignore stale candidates from older negotiations.
      }
    }
  }, []);

  const rebuildMicPipeline = useCallback(async () => {
    stopStream(micRawStreamRef.current);
    stopStream(micPublishedStreamRef.current);
    micRawStreamRef.current = null;
    micPublishedStreamRef.current = null;

    if (!publishedRef.current.mic) return;

    const raw = await getMediaDevices().getUserMedia({
      audio: {
        echoCancellation,
        noiseSuppression,
        autoGainControl: true,
      },
    });
    micRawStreamRef.current = raw;

    const AudioCtor = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (AudioCtor) {
      const context = audioContextRef.current ?? new AudioCtor();
      audioContextRef.current = context;
      if (context.state === "suspended") {
        await context.resume().catch(() => undefined);
      }
      const source = context.createMediaStreamSource(raw);
      const gain = context.createGain();
      gain.gain.value = micSensitivity / 100;
      const destination = context.createMediaStreamDestination();
      source.connect(gain);
      gain.connect(destination);
      micGainRef.current = gain;
      micPublishedStreamRef.current = destination.stream;
    } else {
      micPublishedStreamRef.current = raw;
    }
  }, [echoCancellation, micSensitivity, noiseSuppression]);

  const toggleMic = useCallback(async () => {
    setPermissionError("");
    const next = !publishedRef.current.mic;
    publishedRef.current = { ...publishedRef.current, mic: next };
    setMicEnabled(next);
    try {
      if (next) {
        await rebuildMicPipeline();
      } else {
        stopStream(micRawStreamRef.current);
        stopStream(micPublishedStreamRef.current);
        micRawStreamRef.current = null;
        micPublishedStreamRef.current = null;
      }
      renegotiateAll();
    } catch (error) {
      publishedRef.current = { ...publishedRef.current, mic: false };
      setMicEnabled(false);
      setPermissionError(error instanceof Error ? error.message : "Microphone permission failed.");
    }
  }, [rebuildMicPipeline, renegotiateAll]);

  const toggleCamera = useCallback(async () => {
    setPermissionError("");
    const next = !publishedRef.current.camera;
    publishedRef.current = { ...publishedRef.current, camera: next };
    setCameraEnabled(next);
    try {
      if (next) {
        cameraStreamRef.current = await getMediaDevices().getUserMedia({ video: getVideoConstraints(quality), audio: false });
      } else {
        stopStream(cameraStreamRef.current);
        cameraStreamRef.current = null;
      }
      updateLocalPreview();
      renegotiateAll();
    } catch (error) {
      publishedRef.current = { ...publishedRef.current, camera: false };
      setCameraEnabled(false);
      setPermissionError(error instanceof Error ? error.message : "Camera permission failed.");
    }
  }, [quality, renegotiateAll, updateLocalPreview]);

  const toggleScreen = useCallback(async () => {
    if (!canShareScreen) return;
    setPermissionError("");
    const next = !publishedRef.current.screen;
    publishedRef.current = { ...publishedRef.current, screen: next };
    setScreenEnabled(next);
    try {
      if (next) {
        const stream = await navigator.mediaDevices.getDisplayMedia({
          video: getVideoConstraints(quality),
          audio: true,
        });
        screenStreamRef.current = stream;
        setLocalScreenStream(stream);
        stream.getVideoTracks()[0]?.addEventListener("ended", () => {
          publishedRef.current = { ...publishedRef.current, screen: false };
          setScreenEnabled(false);
          stopStream(screenStreamRef.current);
          screenStreamRef.current = null;
          setLocalScreenStream(null);
          updateLocalPreview();
          renegotiateAll();
        });
      } else {
        stopStream(screenStreamRef.current);
        screenStreamRef.current = null;
        setLocalScreenStream(null);
      }
      updateLocalPreview();
      renegotiateAll();
    } catch (error) {
      publishedRef.current = { ...publishedRef.current, screen: false };
      setScreenEnabled(false);
      setPermissionError(error instanceof Error ? error.message : "Screen share failed.");
    }
  }, [canShareScreen, quality, renegotiateAll, updateLocalPreview]);

  const handleVoiceSignal = useCallback(async (payload: Record<string, unknown>) => {
    const signal = payload as Partial<VoiceSignal> & { fromUserId?: string };
    const fromUserId = signal.fromUserId;
    const myId = currentUserIdRef.current;
    if (!fromUserId || !myId || fromUserId === myId) return;
    if (signal.targetUserId && signal.targetUserId !== myId) return;

    if (signal.kind === "status") {
      remoteStatusRef.current.set(fromUserId, {
        mic: signal.mic === true,
        camera: signal.camera === true,
        screen: signal.screen === true,
      });
      refreshRemoteMedia();
      return;
    }

    const pc = ensurePeer(fromUserId);
    if (!pc) return;

    try {
      if (signal.kind === "offer" && signal.description) {
        const offerCollision = pc.signalingState !== "stable";
        const polite = myId > fromUserId;

        if (offerCollision && !polite) {
          return;
        }

        if (pc.signalingState !== "stable") {
          await pc.setLocalDescription({ type: "rollback" }).catch(() => undefined);
        }
        await pc.setRemoteDescription(signal.description);
        await flushPendingIceCandidates(fromUserId, pc);
        syncTracksToPeer(fromUserId);
        const answer = await pc.createAnswer();
        await pc.setLocalDescription(answer);
        if (pc.localDescription) {
          sendVoiceSignal({ kind: "answer", targetUserId: fromUserId, description: pc.localDescription });
        }
      } else if (signal.kind === "answer" && signal.description) {
        await pc.setRemoteDescription(signal.description);
        await flushPendingIceCandidates(fromUserId, pc);
      } else if (signal.kind === "ice" && signal.candidate) {
        if (!pc.remoteDescription) {
          const pending = pendingIceCandidatesRef.current.get(fromUserId) ?? [];
          pending.push(signal.candidate);
          pendingIceCandidatesRef.current.set(fromUserId, pending);
          return;
        }
        await pc.addIceCandidate(signal.candidate);
      }
    } catch {
      // Ignore stale negotiation messages; the next offer will repair the connection.
    }
  }, [ensurePeer, flushPendingIceCandidates, refreshRemoteMedia, sendVoiceSignal, syncTracksToPeer]);

  useEffect(() => {
    if (micGainRef.current) micGainRef.current.gain.value = micSensitivity / 100;
  }, [micSensitivity]);

  useEffect(() => {
    closePeerConnections();
  }, [roomId, currentUserId, closePeerConnections]);

  useEffect(() => {
    if (!publishedRef.current.mic) return;
    void rebuildMicPipeline().then(renegotiateAll).catch((error) => {
      setPermissionError(error instanceof Error ? error.message : "Microphone settings failed.");
    });
  }, [echoCancellation, noiseSuppression, rebuildMicPipeline, renegotiateAll]);

  useEffect(() => {
    if (!publishedRef.current.camera) return;
    void (async () => {
      stopStream(cameraStreamRef.current);
      cameraStreamRef.current = await getMediaDevices().getUserMedia({ video: getVideoConstraints(quality), audio: false });
      updateLocalPreview();
      renegotiateAll();
    })().catch(() => setPermissionError("Camera quality change failed."));
  }, [quality, renegotiateAll, updateLocalPreview]);

  useEffect(() => {
    for (const userId of remoteUserIds) {
      ensurePeer(userId);
      emitStatus(userId);
      if (hasAnyLocalMedia) void sendOffer(userId);
    }

    for (const [userId, pc] of peersRef.current.entries()) {
      if (!remoteUserIds.includes(userId)) {
        pc.close();
        peersRef.current.delete(userId);
        remoteStreamsRef.current.delete(userId);
        remoteStatusRef.current.delete(userId);
        pendingIceCandidatesRef.current.delete(userId);
      }
    }
    refreshRemoteMedia();
  }, [emitStatus, ensurePeer, hasAnyLocalMedia, refreshRemoteMedia, remoteUserIds, sendOffer]);

  useEffect(() => () => {
    closePeerConnections();
    stopStream(micRawStreamRef.current);
    stopStream(micPublishedStreamRef.current);
    stopStream(cameraStreamRef.current);
    stopStream(screenStreamRef.current);
    void audioContextRef.current?.close();
  }, [closePeerConnections]);

  return {
    micEnabled,
    cameraEnabled,
    screenEnabled,
    echoCancellation,
    noiseSuppression,
    micSensitivity,
    voiceVolume,
    quality,
    permissionError,
    remoteMedia,
    localPreviewStream,
    localScreenStream,
    remoteScreenStream,
    canShareScreen,
    setEchoCancellation,
    setNoiseSuppression,
    setMicSensitivity,
    setVoiceVolume,
    setQuality,
    toggleMic,
    toggleCamera,
    toggleScreen,
    handleVoiceSignal,
  };
}

export type RoomVoiceChat = ReturnType<typeof useRoomVoiceChat>;
