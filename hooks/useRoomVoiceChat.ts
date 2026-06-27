"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { PresenceUser } from "@/components/movie-room/types";
import { playCallConnectedTone, playCallEndTone, playIncomingRingTone, playRingTone, stopRingTone } from "@/lib/sounds";

export type MediaQuality = "balanced" | "hd" | "saver" | "super-saver";

export type RemoteMediaState = {
  userId: string;
  stream: MediaStream;
  hasAudio: boolean;
  hasVideo: boolean;
  hasScreen: boolean;
  muted: boolean;
};

export type IncomingCall = { callerId: string; callerName: string };

type VoiceSignal =
  | { kind: "offer"; targetUserId: string; description: RTCSessionDescriptionInit }
  | { kind: "answer"; targetUserId: string; description: RTCSessionDescriptionInit }
  | { kind: "ice"; targetUserId: string; candidate: RTCIceCandidateInit }
  | { kind: "status"; targetUserId?: string; mic: boolean; camera: boolean; screen: boolean }
  | { kind: "call-invite" }
  | { kind: "call-accept" }
  | { kind: "call-end" };

type PublishedState = {
  mic: boolean;
  camera: boolean;
  screen: boolean;
};

type PeerSenders = {
  mic: RTCRtpSender;
  camera: RTCRtpSender;
  screenVideo: RTCRtpSender;
  screenAudio: RTCRtpSender;
};

type PeerMediaSlot = keyof PeerSenders;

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

// Backend utility function (e.g., in a server action or API route)
export function getIceServers() {
  // Read the secure server-side environment variables
  const turnUrls = process.env.TURN_URLS?.split(",").map((url) => url.trim()).filter(Boolean) ?? [];
  const username = process.env.TURN_USERNAME;
  const credential = process.env.TURN_CREDENTIAL;

  if (!turnUrls.length || !username || !credential) {
    return iceServers;
  }

  // Combine STUN and TURN
  return [
    ...iceServers,
    {
      urls: turnUrls,
      username: username,
      credential: credential,
    },
  ];
}
function normalizeIceServers(value: unknown): RTCIceServer[] {
  if (!Array.isArray(value)) return [];
  return value.filter((item): item is RTCIceServer => {
    if (!item || typeof item !== "object") return false;
    const urls = (item as RTCIceServer).urls;
    return typeof urls === "string" || (Array.isArray(urls) && urls.every((url) => typeof url === "string"));
  });
}

function isMobileBrowser() {
  if (typeof window === "undefined") return false;
  return window.matchMedia("(pointer: coarse)").matches || /Android|iPhone|iPad|iPod/i.test(navigator.userAgent);
}

function getVideoConstraints(quality: MediaQuality): MediaTrackConstraints {
  if (quality === "hd") {
    return { width: { ideal: 1280 }, height: { ideal: 720 }, frameRate: { ideal: 30, max: 30 } };
  }
  if (quality === "saver") {
    return { width: { ideal: 480, max: 640 }, height: { ideal: 270, max: 360 }, frameRate: { ideal: 12, max: 15 } };
  }
  if (quality === "super-saver") {
    return { width: { ideal: 320, max: 320 }, height: { ideal: 180, max: 180 }, frameRate: { ideal: 8, max: 10 } };
  }
  // balanced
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

function isNegotiationSignal(kind: unknown) {
  return kind === "offer" || kind === "answer" || kind === "ice";
}

function hasActiveRemoteScreen(statuses: Map<string, PublishedState>) {
  return Array.from(statuses.values()).some((status) => status.screen);
}

export function useRoomVoiceChat({ roomId, currentUserId, users, sendVoiceSignal }: UseRoomVoiceChatOptions) {
  const [micEnabled, setMicEnabled] = useState(false);
  const [cameraEnabled, setCameraEnabled] = useState(false);
  const [screenEnabled, setScreenEnabled] = useState(false);
  const [micSensitivity, setMicSensitivity] = useState(100);
  const [voiceVolume, setVoiceVolume] = useState(85);
  const [speakerMuted, setSpeakerMuted] = useState(false);
  const [quality, setQuality] = useState<MediaQuality>("hd");
  const [permissionError, setPermissionError] = useState("");
  const [remoteMedia, setRemoteMedia] = useState<RemoteMediaState[]>([]);
  const [localPreviewStream, setLocalPreviewStream] = useState<MediaStream | null>(null);
  const [localScreenStream, setLocalScreenStream] = useState<MediaStream | null>(null);
  const [remoteScreenStream, setRemoteScreenStream] = useState<MediaStream | null>(null);
  const [remoteScreenActive, setRemoteScreenActive] = useState(false); // true when any remote user is sharing
  const [callActive, setCallActive] = useState(false);
  const [joining, setJoining] = useState(false);
  const [calling, setCalling] = useState(false);
  const [incomingCall, setIncomingCall] = useState<IncomingCall | null>(null);

  const peersRef = useRef(new Map<string, RTCPeerConnection>());
  const peerSendersRef = useRef(new Map<string, PeerSenders>());
  const peerSlotsRef = useRef(new Map<string, WeakMap<RTCRtpTransceiver, PeerMediaSlot>>());
  const remoteStreamsRef = useRef(new Map<string, MediaStream>());
  const remoteScreenStreamsRef = useRef(new Map<string, MediaStream>());
  const remoteStatusRef = useRef(new Map<string, PublishedState>());
  const pendingIceCandidatesRef = useRef(new Map<string, RTCIceCandidateInit[]>());
  const makingOfferRef = useRef(new Set<string>());
  const reconnectTimeoutsRef = useRef(new Map<string, ReturnType<typeof setTimeout>>());
  const recoverPeerRef = useRef<(userId: string) => void>(() => {});
  const micRawStreamRef = useRef<MediaStream | null>(null);
  const micPublishedStreamRef = useRef<MediaStream | null>(null);
  const cameraStreamRef = useRef<MediaStream | null>(null);
  const screenStreamRef = useRef<MediaStream | null>(null);
  const audioContextRef = useRef<AudioContext | null>(null);
  const micGainRef = useRef<GainNode | null>(null);
  const iceServersRef = useRef<RTCIceServer[]>(getIceServers());
  const usersRef = useRef(users);
  const currentUserIdRef = useRef(currentUserId ?? null);
  const publishedRef = useRef<PublishedState>({ mic: false, camera: false, screen: false });
  const callActiveRef = useRef(false);
  const screenEnabledRef = useRef(false);
  const remoteScreenActiveRef = useRef(false);
  const callingRef = useRef(false);
  const incomingCallRef = useRef<IncomingCall | null>(null);
  const joiningTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [iceServerVersion, setIceServerVersion] = useState(0);

  usersRef.current = users;
  currentUserIdRef.current = currentUserId ?? null;
  callActiveRef.current = callActive;
  screenEnabledRef.current = screenEnabled;
  remoteScreenActiveRef.current = remoteScreenActive;
  callingRef.current = calling;
  incomingCallRef.current = incomingCall;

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
    const userIds = new Set([
      ...remoteStreamsRef.current.keys(),
      ...remoteScreenStreamsRef.current.keys(),
      ...remoteStatusRef.current.keys(),
    ]);
    const entries = Array.from(userIds).map((userId) => {
      const stream = remoteStreamsRef.current.get(userId) ?? new MediaStream();
      const screenStream = remoteScreenStreamsRef.current.get(userId);
      const status = remoteStatusRef.current.get(userId);
      const hasLiveAudio = stream.getAudioTracks().some((track) => track.readyState === "live");
      const hasLiveVideo = stream.getVideoTracks().some((track) => track.readyState === "live");
      const hasLiveScreen = screenStream?.getVideoTracks().some((track) => track.readyState === "live") ?? false;
      return {
        userId,
        stream,
        hasAudio: hasLiveAudio,
        hasVideo: hasLiveVideo,
        hasScreen: hasLiveScreen,
        muted: !(status?.mic ?? stream.getAudioTracks().some((track) => track.enabled)),
      };
    });
    setRemoteMedia(entries);
    const screenEntry = entries.find((e) => e.hasScreen);
    setRemoteScreenStream(screenEntry ? remoteScreenStreamsRef.current.get(screenEntry.userId) ?? null : null);
  }, []);

  const updateLocalPreview = useCallback(() => {
    const stream = new MediaStream();
    cameraStreamRef.current?.getVideoTracks().forEach((track) => stream.addTrack(track));
    setLocalPreviewStream(stream.getTracks().length ? stream : null);
  }, []);

  const getLiveTrack = useCallback((track: MediaStreamTrack | undefined) => (
    track?.readyState === "live" ? track : null
  ), []);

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
    const senders = peerSendersRef.current.get(userId);
    if (!senders) return;
    void senders.mic.replaceTrack(getLiveTrack(micPublishedStreamRef.current?.getAudioTracks()[0]));
    void senders.camera.replaceTrack(getLiveTrack(cameraStreamRef.current?.getVideoTracks()[0]));
    void senders.screenVideo.replaceTrack(getLiveTrack(screenStreamRef.current?.getVideoTracks()[0]));
    void senders.screenAudio.replaceTrack(getLiveTrack(screenStreamRef.current?.getAudioTracks()[0]));
  }, [getLiveTrack]);

  const closePeer = useCallback((userId: string) => {
    const timeout = reconnectTimeoutsRef.current.get(userId);
    if (timeout) clearTimeout(timeout);
    reconnectTimeoutsRef.current.delete(userId);
    peersRef.current.get(userId)?.close();
    peersRef.current.delete(userId);
    peerSendersRef.current.delete(userId);
    peerSlotsRef.current.delete(userId);
    remoteStreamsRef.current.delete(userId);
    remoteScreenStreamsRef.current.delete(userId);
    remoteStatusRef.current.delete(userId);
    pendingIceCandidatesRef.current.delete(userId);
    makingOfferRef.current.delete(userId);
    const anyScreen = hasActiveRemoteScreen(remoteStatusRef.current);
    remoteScreenActiveRef.current = anyScreen;
    setRemoteScreenActive(anyScreen);
    refreshRemoteMedia();
  }, [refreshRemoteMedia]);

  const closePeerConnections = useCallback(() => {
    for (const timeout of reconnectTimeoutsRef.current.values()) clearTimeout(timeout);
    for (const pc of peersRef.current.values()) pc.close();
    reconnectTimeoutsRef.current.clear();
    peersRef.current.clear();
    peerSendersRef.current.clear();
    peerSlotsRef.current.clear();
    remoteStreamsRef.current.clear();
    remoteScreenStreamsRef.current.clear();
    remoteStatusRef.current.clear();
    pendingIceCandidatesRef.current.clear();
    makingOfferRef.current.clear();
    remoteScreenActiveRef.current = false;
    setRemoteMedia([]);
    setRemoteScreenStream(null);
    setRemoteScreenActive(false);
  }, []);

  useEffect(() => {
    // Only fetch TURN credentials when there is someone to connect to.
    // Solo sessions use local STUN only — no relay quota consumed.
    if (!currentUserId || remoteUserIds.length === 0) return;
    let canceled = false;

    void (async () => {
      try {
        const response = await fetch("/api/turn/credentials", { cache: "no-store" });
        const data = await response.json().catch(() => null);
        if (!response.ok || canceled) return;
        const fetchedIceServers = normalizeIceServers(data);
        if (!fetchedIceServers.length) return;
        iceServersRef.current = fetchedIceServers;
        setIceServerVersion((version) => version + 1);
      } catch {
        // Static STUN/TURN env config remains the fallback.
      }
    })();

    return () => { canceled = true; };
  }, [currentUserId, remoteUserIds.length]);

  const ensurePeer = useCallback((userId: string) => {
    if (!currentUserIdRef.current || userId === currentUserIdRef.current) return null;
    const existing = peersRef.current.get(userId);
    if (existing) return existing;

    const pc = new RTCPeerConnection({ iceServers: iceServersRef.current });
    peersRef.current.set(userId, pc);
    const slots = new WeakMap<RTCRtpTransceiver, PeerMediaSlot>();
    const micTransceiver = pc.addTransceiver("audio", { direction: "sendrecv" });
    const cameraTransceiver = pc.addTransceiver("video", { direction: "sendrecv" });
    const screenVideoTransceiver = pc.addTransceiver("video", { direction: "sendrecv" });
    const screenAudioTransceiver = pc.addTransceiver("audio", { direction: "sendrecv" });
    slots.set(micTransceiver, "mic");
    slots.set(cameraTransceiver, "camera");
    slots.set(screenVideoTransceiver, "screenVideo");
    slots.set(screenAudioTransceiver, "screenAudio");
    peerSlotsRef.current.set(userId, slots);
    peerSendersRef.current.set(userId, {
      mic: micTransceiver.sender,
      camera: cameraTransceiver.sender,
      screenVideo: screenVideoTransceiver.sender,
      screenAudio: screenAudioTransceiver.sender,
    });

    pc.onicecandidate = (event) => {
      if (event.candidate) {
        sendVoiceSignal({ kind: "ice", targetUserId: userId, candidate: event.candidate.toJSON() });
      }
    };

    pc.ontrack = (event) => {
      const slot = peerSlotsRef.current.get(userId)?.get(event.transceiver);
      const isScreenTrack = slot === "screenVideo" || slot === "screenAudio";
      const streamMap = isScreenTrack ? remoteScreenStreamsRef.current : remoteStreamsRef.current;
      const stream = streamMap.get(userId) ?? new MediaStream();
      if (!stream.getTracks().some((track) => track.id === event.track.id)) {
        stream.addTrack(event.track);
      }
      streamMap.set(userId, stream);
      event.track.onended = () => {
        stream.removeTrack(event.track);
        if (!stream.getTracks().length) streamMap.delete(userId);
        refreshRemoteMedia();
      };
      event.track.onmute = refreshRemoteMedia;
      event.track.onunmute = refreshRemoteMedia;
      refreshRemoteMedia();
    };

    pc.onconnectionstatechange = () => {
      if (pc.connectionState === "connected") {
        const timeout = reconnectTimeoutsRef.current.get(userId);
        if (timeout) clearTimeout(timeout);
        reconnectTimeoutsRef.current.delete(userId);
        if (joiningTimeoutRef.current) {
          clearTimeout(joiningTimeoutRef.current);
          joiningTimeoutRef.current = null;
        }
        // Only play call tone for actual voice/video calls — not screen-share-only connections
        if (callActiveRef.current) playCallConnectedTone();
        setJoining(false);
        return;
      }
      if (pc.connectionState === "failed") {
        recoverPeerRef.current(userId);
        return;
      }
      if (pc.connectionState === "disconnected") {
        void pc.restartIce?.();
        if (!reconnectTimeoutsRef.current.has(userId)) {
          const timeout = setTimeout(() => {
            const current = peersRef.current.get(userId);
            if (current?.connectionState === "disconnected" || current?.connectionState === "failed") {
              recoverPeerRef.current(userId);
            }
          }, 3000);
          reconnectTimeoutsRef.current.set(userId, timeout);
        }
      }
    };

    syncTracksToPeer(userId);
    return pc;
  }, [refreshRemoteMedia, sendVoiceSignal, syncTracksToPeer]);

  const renegotiateAll = useCallback(() => {
    if (!callActiveRef.current && !screenEnabledRef.current && !remoteScreenActiveRef.current) return;
    emitStatus();
    for (const userId of remoteUserIds) {
      ensurePeer(userId);
      syncTracksToPeer(userId);
      void sendOffer(userId);
    }
  }, [emitStatus, ensurePeer, remoteUserIds, sendOffer, syncTracksToPeer]);

  useEffect(() => {
    recoverPeerRef.current = (userId: string) => {
      if (!remoteUserIds.includes(userId)) return;
      closePeer(userId);
      ensurePeer(userId);
      syncTracksToPeer(userId);
      void sendOffer(userId);
      emitStatus(userId);
    };
  }, [closePeer, emitStatus, ensurePeer, remoteUserIds, sendOffer, syncTracksToPeer]);

  useEffect(() => {
    if (iceServerVersion === 0 || (!callActive && !screenEnabled && !remoteScreenActive)) return;
    for (const userId of remoteUserIds) {
      if (peersRef.current.has(userId)) closePeer(userId);
      ensurePeer(userId);
      syncTracksToPeer(userId);
      if (hasAnyLocalMedia) void sendOffer(userId);
      emitStatus(userId);
    }
  }, [callActive, screenEnabled, remoteScreenActive, closePeer, emitStatus, ensurePeer, hasAnyLocalMedia, iceServerVersion, remoteUserIds, sendOffer, syncTracksToPeer]);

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
      audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true },
    });
    micRawStreamRef.current = raw;

    const AudioCtor = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (AudioCtor) {
      const context = audioContextRef.current ?? new AudioCtor();
      audioContextRef.current = context;
      if (context.state === "suspended") await context.resume().catch(() => undefined);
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
  }, [micSensitivity]);

  const stopAllLocalMedia = useCallback(() => {
    stopStream(micRawStreamRef.current);
    stopStream(micPublishedStreamRef.current);
    stopStream(cameraStreamRef.current);
    stopStream(screenStreamRef.current);
    micRawStreamRef.current = null;
    micPublishedStreamRef.current = null;
    cameraStreamRef.current = null;
    screenStreamRef.current = null;
    publishedRef.current = { mic: false, camera: false, screen: false };
    setMicEnabled(false);
    setCameraEnabled(false);
    setScreenEnabled(false);
    setLocalPreviewStream(null);
    setLocalScreenStream(null);
  }, []);

  // Internal: activate WebRTC call (no sound, no broadcast)
  const activateCall = useCallback(() => {
    setCallActive(true);
    setJoining(true);
    if (joiningTimeoutRef.current) clearTimeout(joiningTimeoutRef.current);
    joiningTimeoutRef.current = setTimeout(() => {
      setJoining(false);
      joiningTimeoutRef.current = null;
    }, 30000);
  }, []);

  // Internal: clean up all call state (no broadcast, no call-end tone)
  const endCallLocal = useCallback(() => {
    stopRingTone();
    if (joiningTimeoutRef.current) {
      clearTimeout(joiningTimeoutRef.current);
      joiningTimeoutRef.current = null;
    }
    setCallActive(false);
    setJoining(false);
    setCalling(false);
    setIncomingCall(null);
    closePeerConnections();
    stopAllLocalMedia();
    setVoiceVolume(85);
    setSpeakerMuted(false);
    setPermissionError("");
  }, [closePeerConnections, stopAllLocalMedia]);

  // Caller: broadcast invite + play outgoing ringback
  const sendCallInvite = useCallback(() => {
    if (callingRef.current || callActiveRef.current) return;
    setCalling(true);
    playRingTone();
    sendVoiceSignal({ kind: "call-invite" });
  }, [sendVoiceSignal]);

  // Receiver: accept an incoming call
  const acceptCall = useCallback(() => {
    stopRingTone();
    setIncomingCall(null);
    sendVoiceSignal({ kind: "call-accept" });
    activateCall();
  }, [activateCall, sendVoiceSignal]);

  // Receiver: decline, or Caller: cancel before accepted
  const declineCall = useCallback(() => {
    stopRingTone();
    setIncomingCall(null);
    setCalling(false);
    sendVoiceSignal({ kind: "call-end" });
  }, [sendVoiceSignal]);

  // Hang up an active call — plays tone, notifies peers
  const endCall = useCallback(() => {
    playCallEndTone();
    sendVoiceSignal({ kind: "call-end" });
    endCallLocal();
  }, [endCallLocal, sendVoiceSignal]);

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
          video: { width: { ideal: 1920 }, height: { ideal: 1080 }, frameRate: { ideal: 15, max: 30 } },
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
          emitStatus();
          if (callActiveRef.current || remoteScreenActiveRef.current) {
            renegotiateAll();
          }
        });
      } else {
        stopStream(screenStreamRef.current);
        screenStreamRef.current = null;
        setLocalScreenStream(null);
      }
      updateLocalPreview();
      if (next) {
        renegotiateAll();
      } else {
        emitStatus();
        if (callActiveRef.current || remoteScreenActiveRef.current) {
          renegotiateAll();
        }
      }
    } catch (error) {
      publishedRef.current = { ...publishedRef.current, screen: false };
      setScreenEnabled(false);
      emitStatus();
      setPermissionError(error instanceof Error ? error.message : "Screen share failed.");
    }
  }, [canShareScreen, emitStatus, renegotiateAll, updateLocalPreview]);

  const handleVoiceSignal = useCallback(async (payload: Record<string, unknown>) => {
    const signal = payload as Partial<VoiceSignal> & { fromUserId?: string; fromName?: string };
    const fromUserId = signal.fromUserId;
    const myId = currentUserIdRef.current;
    if (!fromUserId || !myId || fromUserId === myId) return;
    if ((signal as { targetUserId?: string }).targetUserId && (signal as { targetUserId?: string }).targetUserId !== myId) return;

    if (signal.kind === "status") {
      remoteStatusRef.current.set(fromUserId, {
        mic: signal.mic === true,
        camera: signal.camera === true,
        screen: signal.screen === true,
      });
      // When any remote user starts/stops screen share, update remoteScreenActive so
      // this client creates (or tears down) peer connections to receive the stream.
      const anyScreen = hasActiveRemoteScreen(remoteStatusRef.current);
      if (anyScreen !== remoteScreenActiveRef.current) {
        remoteScreenActiveRef.current = anyScreen;
        setRemoteScreenActive(anyScreen);
      }
      refreshRemoteMedia();
      return;
    }

    if (signal.kind === "call-invite") {
      if (callActiveRef.current) return; // already in a call
      if (callingRef.current) {
        // Simultaneous call — auto-connect
        stopRingTone();
        setCalling(false);
        sendVoiceSignal({ kind: "call-accept" });
        activateCall();
      } else {
        setIncomingCall({ callerId: fromUserId, callerName: signal.fromName ?? fromUserId });
        playIncomingRingTone();
      }
      return;
    }

    if (signal.kind === "call-accept") {
      stopRingTone();
      setCalling(false);
      if (!callActiveRef.current) activateCall();
      return;
    }

    if (signal.kind === "call-end") {
      if (callingRef.current || callActiveRef.current || incomingCallRef.current) {
        playCallEndTone();
        endCallLocal();
      }
      return;
    }

    if (isNegotiationSignal(signal.kind) && !callActiveRef.current && !screenEnabledRef.current && !remoteScreenActiveRef.current) {
      remoteStatusRef.current.set(fromUserId, {
        mic: false,
        camera: false,
        screen: signal.kind === "offer",
      });
      remoteScreenActiveRef.current = true;
      setRemoteScreenActive(true);
      refreshRemoteMedia();
    }

    if (!callActiveRef.current && !screenEnabledRef.current && !remoteScreenActiveRef.current) return;

    const pc = ensurePeer(fromUserId);
    if (!pc) return;

    try {
      if (signal.kind === "offer" && signal.description) {
        const offerCollision = pc.signalingState !== "stable";
        const polite = myId > fromUserId;
        if (offerCollision && !polite) return;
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
  }, [activateCall, endCallLocal, ensurePeer, flushPendingIceCandidates, refreshRemoteMedia, sendVoiceSignal, syncTracksToPeer]);

  useEffect(() => {
    if (micGainRef.current) micGainRef.current.gain.value = micSensitivity / 100;
  }, [micSensitivity]);

  useEffect(() => {
    closePeerConnections();
  }, [roomId, currentUserId, closePeerConnections]);

  useEffect(() => {
    const shouldConnect = callActive || screenEnabled || remoteScreenActive;
    if (!shouldConnect) {
      for (const userId of peersRef.current.keys()) closePeer(userId);
      return;
    }
    for (const userId of remoteUserIds) {
      ensurePeer(userId);
      emitStatus(userId);
      if (hasAnyLocalMedia) void sendOffer(userId);
    }
    for (const userId of peersRef.current.keys()) {
      if (!remoteUserIds.includes(userId)) closePeer(userId);
    }
    refreshRemoteMedia();
  }, [callActive, screenEnabled, remoteScreenActive, closePeer, emitStatus, ensurePeer, hasAnyLocalMedia, refreshRemoteMedia, remoteUserIds, sendOffer]);

  useEffect(() => {
    if (!publishedRef.current.camera) return;
    void (async () => {
      stopStream(cameraStreamRef.current);
      cameraStreamRef.current = await getMediaDevices().getUserMedia({ video: getVideoConstraints(quality), audio: false });
      updateLocalPreview();
      renegotiateAll();
    })().catch(() => setPermissionError("Camera quality change failed."));
  }, [quality, renegotiateAll, updateLocalPreview]);

  useEffect(() => () => {
    closePeerConnections();
    stopStream(micRawStreamRef.current);
    stopStream(micPublishedStreamRef.current);
    stopStream(cameraStreamRef.current);
    stopStream(screenStreamRef.current);
    void audioContextRef.current?.close();
    if (joiningTimeoutRef.current) clearTimeout(joiningTimeoutRef.current);
  }, [closePeerConnections]);

  return {
    micEnabled,
    cameraEnabled,
    screenEnabled,
    micSensitivity,
    voiceVolume,
    speakerMuted,
    quality,
    permissionError,
    remoteMedia,
    localPreviewStream,
    localScreenStream,
    remoteScreenStream,
    canShareScreen,
    callActive,
    joining,
    calling,
    incomingCall,
    setMicSensitivity,
    setVoiceVolume,
    setSpeakerMuted,
    setQuality,
    toggleMic,
    toggleCamera,
    toggleScreen,
    handleVoiceSignal,
    sendCallInvite,
    acceptCall,
    declineCall,
    endCall,
  };
}

export type RoomVoiceChat = ReturnType<typeof useRoomVoiceChat>;
