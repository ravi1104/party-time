export const DEFAULT_ICE_SERVERS: RTCIceServer[] = [
  { urls: "stun:stun.l.google.com:19302" },
  { urls: "stun:global.stun.twilio.com:3478" },
];

export function normalizeIceServers(value: unknown): RTCIceServer[] {
  if (!Array.isArray(value)) return [];
  return value.filter((item): item is RTCIceServer => {
    if (!item || typeof item !== "object") return false;
    const urls = (item as RTCIceServer).urls;
    return typeof urls === "string" || (Array.isArray(urls) && urls.every((url) => typeof url === "string"));
  });
}

export async function loadIceServers() {
  try {
    const response = await fetch("/api/turn/credentials", { cache: "no-store" });
    const data = await response.json().catch(() => null);
    if (!response.ok) return DEFAULT_ICE_SERVERS;
    const servers = normalizeIceServers(data);
    return servers.length ? servers : DEFAULT_ICE_SERVERS;
  } catch {
    return DEFAULT_ICE_SERVERS;
  }
}

export function createLocalMediaPeer(iceServers: RTCIceServer[]) {
  return new RTCPeerConnection({ iceServers });
}

export async function getCandidateRoute(pc: RTCPeerConnection): Promise<"p2p" | "turn" | "unknown"> {
  const stats = await pc.getStats();
  let selectedPairId: string | undefined;
  const candidates = new Map<string, { candidateType?: string }>();

  stats.forEach((report) => {
    const entry = report as Record<string, unknown>;
    if (entry.type === "candidate-pair" && (entry.selected === true || entry.nominated === true)) {
      const pair = entry as { localCandidateId?: unknown };
      if (typeof pair.localCandidateId === "string") {
        selectedPairId = pair.localCandidateId;
      }
    }
    if (entry.type === "local-candidate") {
      candidates.set(String(report.id), entry as { candidateType?: string });
    }
  });

  if (!selectedPairId) return "unknown";
  const local = candidates.get(selectedPairId);
  if (!local) return "unknown";
  return local.candidateType === "relay" ? "turn" : "p2p";
}
