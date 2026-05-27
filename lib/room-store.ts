import { FieldValue } from "firebase-admin/firestore";
import { ZodError } from "zod";
import { getFirestoreDb, getRealtimeDb } from "@/lib/firebase";
import {
  createRoomSchema,
  createRoomMessageSchema,
  createRoomMessageReactionSchema,
  createRoomTemporaryItemSchema,
  createRoomTemporaryItemReactionSchema,
  roomDetailsSchema,
  roomMessageSchema,
  roomTemporaryItemSchema,
  type CreateRoomInput,
  type CreateRoomMessageInput,
  type CreateRoomMessageReactionInput,
  type RoomDetails,
  type RoomMember,
  type RoomPendingRequest,
  type RoomMessage,
  type RoomMessageReaction,
  type RoomTemporaryItem,
  type CreateRoomTemporaryItemInput,
  type CreateRoomTemporaryItemReactionInput,
  updateRoomDetailsSchema,
  type UpdateRoomDetailsInput,
} from "@/lib/room-schema";
import { extractYouTubeVideoId } from "@/lib/youtube";

// Firestore: room metadata (rooms/{roomId})
// Realtime DB: messages (rooms/{roomId}/messages/{messageId})
//              temporary items (rooms/{roomId}/temporaryItems/{itemId})

const roomsCollection = "rooms";

const inMemoryRooms = new Map<string, RoomDetails>();
const inMemoryRoomMessages = new Map<string, RoomMessage[]>();
const inMemoryRoomTemporaryItems = new Map<string, RoomTemporaryItem[]>();

// Presence: roomId -> (userKey -> { name, lastSeen })
const presenceByRoom = new Map<string, Map<string, { name: string; lastSeen: number }>>();
const PRESENCE_TTL_MS = 90_000;

function pingPresence(roomId: string, actor: RoomActor) {
  const key = actor.email ?? actor.name ?? "guest";
  const name = actor.name ?? "Guest";
  let room = presenceByRoom.get(roomId);
  if (!room) { room = new Map(); presenceByRoom.set(roomId, room); }
  room.set(key, { name, lastSeen: Date.now() });
}

function getOnlineUsers(roomId: string): { id: string; name: string }[] {
  const room = presenceByRoom.get(roomId);
  if (!room) return [];
  const now = Date.now();
  const online: { id: string; name: string }[] = [];
  for (const [key, entry] of room.entries()) {
    if (now - entry.lastSeen < PRESENCE_TTL_MS) {
      online.push({ id: key, name: entry.name });
    } else {
      room.delete(key);
    }
  }
  return online;
}

export { getOnlineUsers };

export function pingRoomPresence(roomId: string, actor: { name?: string | null; email?: string | null }) {
  pingPresence(normalizeRoomId(roomId), actor as RoomActor);
}

// In-memory pub/sub for SSE streaming (used when Firebase is unavailable)
export type RoomStreamEvent =
  | { type: "room"; room: RoomDetails }
  | { type: "temporaryItem"; item: RoomTemporaryItem }
  | { type: "temporaryItemsCleared" }
  | { type: "message"; message: RoomMessage };

const memoryRoomListeners = new Map<string, Set<(event: RoomStreamEvent) => void>>();

function emitMemoryRoomEvent(roomId: string, event: RoomStreamEvent) {
  memoryRoomListeners.get(roomId)?.forEach((fn) => fn(event));
}

function subscribeMemoryRoom(roomId: string, fn: (event: RoomStreamEvent) => void): () => void {
  let set = memoryRoomListeners.get(roomId);
  if (!set) { set = new Set(); memoryRoomListeners.set(roomId, set); }
  set.add(fn);
  return () => { memoryRoomListeners.get(roomId)?.delete(fn); };
}

type RoomStore =
  | { mode: "firebase" }
  | {
      mode: "memory";
      rooms: Map<string, RoomDetails>;
      messages: Map<string, RoomMessage[]>;
      temporaryItems: Map<string, RoomTemporaryItem[]>;
    };

interface RoomActor {
  name?: string | null;
  email?: string | null;
  id?: string | null;
}

type RoomDocument = Omit<RoomDetails, "messages" | "temporaryItems">;

let roomStorePromise: Promise<RoomStore> | null = null;

export function normalizeRoomId(roomId: string) {
  const normalized = roomId
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9_-]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 48);
  return normalized || "private";
}

function humanizeRoomId(roomId: string) {
  if (roomId === "private") return "Private Listening Room";
  return roomId
    .split(/[-_]+/)
    .filter(Boolean)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(" ");
}

function cloneRoom(room: RoomDetails) {
  return roomDetailsSchema.parse(JSON.parse(JSON.stringify(room)));
}

function withoutEmbeddedMessages(room: RoomDetails) {
  return roomDetailsSchema.parse({ ...room, messages: [], temporaryItems: [] });
}

function toRoomDocument(room: RoomDetails): RoomDocument {
  const { messages, temporaryItems, ...doc } = room;
  void messages;
  void temporaryItems;
  return doc;
}

function createDefaultRoom(roomId: string): RoomDetails {
  const id = normalizeRoomId(roomId);
  const now = new Date().toISOString();
  return {
    id,
    name: humanizeRoomId(id),
    theme: "midnight",
    buttonColor: null,
    youtubeUrl: "",
    youtubeVideoId: "",
    isPlaying: false,
    positionSeconds: 0,
    volume: 78,
    playlists: [
      { id: "love", name: "Love", tracks: [] },
      { id: "party", name: "Party", tracks: [] },
    ],
    youtubeHistory: [],
    activePlaylistId: null,
    activeTrackIndex: null,
    ownerId: "",
    ownerName: "",
    members: [],
    pendingRequests: [],
    memberIds: [],
    revision: 1,
    createdAt: now,
    updatedAt: now,
    updatedByName: null,
    updatedByEmail: null,
    temporaryItemsRevision: 0,
    messages: [],
    temporaryItems: [],
    backgroundImages: [],
    activeBackgroundUrl: null,
    chatBackgroundImages: [],
    activeChatBackgroundUrl: null,
  };
}

function getLivePositionSeconds(room: RoomDetails, now = Date.now()) {
  if (!room.isPlaying) return room.positionSeconds;
  const updatedAtMs = Date.parse(room.updatedAt);
  if (!Number.isFinite(updatedAtMs)) return room.positionSeconds;
  return Math.max(0, room.positionSeconds + (now - updatedAtMs) / 1000);
}

function getCurrentTrackTitle(room: RoomDetails) {
  if (room.activePlaylistId && room.activeTrackIndex !== null) {
    const playlist = room.playlists.find((item) => item.id === room.activePlaylistId);
    const track = playlist?.tracks[room.activeTrackIndex];

    if (track?.title) {
      return track.title;
    }
  }

  return room.youtubeHistory[0]?.title || "the current video";
}

function getRoomActivityNotice(action: string, room: RoomDetails) {
  const actorName = room.updatedByName || "Someone";
  const trackTitle = getCurrentTrackTitle(room);

  switch (action) {
    case "play":
    case "playlist-play":
    case "history-play":
      return `${actorName} played ${trackTitle}.`;
    case "pause":
      return `${actorName} paused ${trackTitle}.`;
    case "load":
      return `${actorName} loaded ${trackTitle}.`;
    case "ended":
      return `${trackTitle} ended.`;
    case "seek":
      return `${actorName} jumped to a new position.`;
    case "sync":
      return `${actorName} synced playback.`;
    case "rename":
      return `${actorName} renamed the room to ${room.name}.`;
    case "theme":
      return `${actorName} changed the room theme.`;
    case "playlist-create":
      return `${actorName} created a playlist.`;
    case "playlist-track-add":
      return `${actorName} added a song to the playlist.`;
    case "playlist-delete":
      return `${actorName} deleted a playlist.`;
    case "playlist-track-delete":
      return `${actorName} removed a song from the playlist.`;
    default:
      return "";
  }
}

function createRoomSystemMessage(text: string) {
  return roomMessageSchema.parse({
    id: crypto.randomUUID(),
    authorName: "Room",
    authorEmail: null,
    text,
    createdAt: new Date().toISOString(),
    reactions: [],
  });
}

async function getRoomStore() {
  if (!roomStorePromise) {
    roomStorePromise = (async () => {
      try {
        getFirestoreDb();
        getRealtimeDb();
        return { mode: "firebase" } as const;
      } catch (error) {
        console.warn("Firebase unavailable, using in-memory room store for local development.", error);
        return {
          mode: "memory",
          rooms: inMemoryRooms,
          messages: inMemoryRoomMessages,
          temporaryItems: inMemoryRoomTemporaryItems,
        } as const;
      }
    })();
  }
  return roomStorePromise;
}

function reactionsToRecord(
  reactions: RoomMessageReaction[]
): Record<string, RoomMessageReaction> | null {
  if (!reactions.length) return null;
  return Object.fromEntries(reactions.map((r) => [r.id, r]));
}

// Firebase RTDB drops null values on write, so nullable fields come back as undefined.
// Re-inject authorEmail: null as a default before Zod parses the raw node value.

function reactionsFromRecord(
  reactions: Record<string, unknown> | null | undefined
): Array<Record<string, unknown>> {
  if (!reactions) return [];
  return Object.values(reactions).map((r) => ({ authorEmail: null, ...(r as Record<string, unknown>) }));
}

async function getFirebaseMessages(
  roomId: string,
  options: { before?: string; limit?: number } = {}
) {
  const limit = Math.min(Math.max(Math.floor(options.limit ?? 40), 1), 80);
  const db = getFirestoreDb();
  const messagesCol = db.collection(roomsCollection).doc(roomId).collection("messages");

  let snapshot;
  try {
    snapshot = options.before
      ? await messagesCol.where("createdAt", "<", options.before).orderBy("createdAt", "desc").limit(limit).get()
      : await messagesCol.orderBy("createdAt", "desc").limit(limit).get();
  } catch (err) {
    console.warn("[room-store] Firestore messages query failed, returning empty:", err);
    return [];
  }

  const messages: RoomMessage[] = [];
  snapshot.forEach((doc) => {
    try {
      messages.push(roomMessageSchema.parse({ authorEmail: null, ...doc.data() }));
    } catch { /* skip malformed */ }
  });

  return messages.reverse();
}

async function deleteMessagesCollection(roomId: string) {
  const db = getFirestoreDb();
  const colRef = db.collection(roomsCollection).doc(roomId).collection("messages");
  let snap = await colRef.limit(500).get();
  while (!snap.empty) {
    const batch = db.batch();
    snap.docs.forEach((doc) => batch.delete(doc.ref));
    await batch.commit();
    if (snap.size < 500) break;
    snap = await colRef.limit(500).get();
  }
}

async function getFirebaseTemporaryItems(roomId: string, since?: string | null) {
  const snapshot = await getRealtimeDb().ref(`rooms/${roomId}/temporaryItems`).get();

  const items: RoomTemporaryItem[] = [];
  snapshot.forEach((child) => {
    const val = child.val() as Record<string, unknown>;
    const parsed = val.kind === "media"
      ? { authorEmail: null, ...val, reactions: reactionsFromRecord(val.reactions as Record<string, unknown> | null | undefined) }
      : { authorEmail: null, ...val };
    items.push(roomTemporaryItemSchema.parse(parsed));
  });

  items.sort((a, b) => a.createdAt.localeCompare(b.createdAt));

  const all = since ? items.filter((item) => item.createdAt > since) : items;
  return all.slice(0, 80);
}

async function attachRoomMessages(store: RoomStore, room: RoomDetails) {
  if (store.mode === "memory") {
    const messages = (store.messages.get(room.id) ?? room.messages).slice(-30);
    const temporaryItems = store.temporaryItems.get(room.id) ?? room.temporaryItems;
    return roomDetailsSchema.parse({ ...room, messages, temporaryItems });
  }

  const [messages, temporaryItems] = await Promise.all([
    getFirebaseMessages(room.id, { limit: 30 }),
    getFirebaseTemporaryItems(room.id),
  ]);
  return roomDetailsSchema.parse({ ...room, messages, temporaryItems });
}

async function ensureRoom(roomId: string) {
  const id = normalizeRoomId(roomId);
  const store = await getRoomStore();
  const defaultRoom = createDefaultRoom(id);

  if (store.mode === "memory") {
    if (!store.rooms.has(id)) {
      store.rooms.set(id, withoutEmbeddedMessages(defaultRoom));
    }
    return attachRoomMessages(store, roomDetailsSchema.parse(store.rooms.get(id) ?? defaultRoom));
  }

  const db = getFirestoreDb();
  const roomRef = db.collection(roomsCollection).doc(id);

  await db.runTransaction(async (t) => {
    const doc = await t.get(roomRef);
    if (!doc.exists) {
      t.set(roomRef, toRoomDocument(defaultRoom));
    }
  });

  const doc = await roomRef.get();
  return attachRoomMessages(
    store,
    roomDetailsSchema.parse({ ...doc.data(), messages: [], temporaryItems: [] })
  );
}

function makeRoomSlug(value: string) {
  return normalizeRoomId(value).replace(/^-+|-+$/g, "") || `room-${crypto.randomUUID().slice(0, 8)}`;
}

async function createUniqueRoomId(baseId: string, store: RoomStore) {
  const base = makeRoomSlug(baseId).slice(0, 42) || "room";
  let candidate = base;
  let attempt = 0;

  while (attempt < 8) {
    let exists: boolean;
    if (store.mode === "memory") {
      exists = store.rooms.has(candidate);
    } else {
      const doc = await getFirestoreDb().collection(roomsCollection).doc(candidate).get();
      exists = doc.exists;
    }
    if (!exists) return candidate;
    attempt += 1;
    candidate = `${base}-${crypto.randomUUID().slice(0, 4)}`.slice(0, 48);
  }

  return `room-${crypto.randomUUID().slice(0, 12)}`;
}

export async function getRoomDetails(roomId: string) {
  return ensureRoom(roomId);
}

export async function listRoomMessages(
  roomId: string,
  options: { before?: string | null; limit?: number | null } = {}
) {
  const id = normalizeRoomId(roomId);
  const store = await getRoomStore();
  await ensureRoom(id);
  const limit = Math.min(Math.max(Math.floor(options.limit ?? 30), 1), 80);

  if (store.mode === "memory") {
    const allMessages = store.messages.get(id) ?? [];
    const filtered = options.before
      ? allMessages.filter((m) => m.createdAt < options.before!)
      : allMessages;
    const page = filtered.slice(-(limit + 1));
    const hasMore = page.length > limit;
    return { messages: hasMore ? page.slice(1) : page, hasMore };
  }

  const messages = await getFirebaseMessages(id, {
    before: options.before ?? undefined,
    limit: limit + 1,
  });
  const hasMore = messages.length > limit;
  return { messages: hasMore ? messages.slice(1) : messages, hasMore };
}

export async function listRoomTemporaryItems(roomId: string, since?: string | null, actor?: RoomActor) {
  const id = normalizeRoomId(roomId);
  const store = await getRoomStore();
  const room = await ensureRoom(id);

  if (actor) pingPresence(id, actor);
  const onlineUsers = getOnlineUsers(id);

  if (store.mode === "memory") {
    const items = store.temporaryItems.get(id) ?? [];
    return {
      temporaryItems: since ? items.filter((item) => item.createdAt > since) : items,
      temporaryItemsRevision: room.temporaryItemsRevision,
      onlineUsers,
    };
  }

  return {
    temporaryItems: await getFirebaseTemporaryItems(id, since),
    temporaryItemsRevision: room.temporaryItemsRevision,
    onlineUsers,
  };
}

export async function listRooms(userId?: string) {
  const store = await getRoomStore();

  if (store.mode === "memory") {
    const allRooms = await Promise.all(
      Array.from(store.rooms.values()).map((room) =>
        attachRoomMessages(store, roomDetailsSchema.parse(room))
      )
    );
    const filtered = userId
      ? allRooms.filter((room) => room.ownerId === userId || room.memberIds.includes(userId))
      : allRooms;
    return filtered.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  }

  if (!userId) {
    const snapshot = await getFirestoreDb()
      .collection(roomsCollection)
      .orderBy("updatedAt", "desc")
      .limit(60)
      .get();
    const rooms = snapshot.docs.map((doc) =>
      roomDetailsSchema.parse({ ...doc.data(), messages: [], temporaryItems: [] })
    );
    return Promise.all(rooms.map((room) => attachRoomMessages(store, room)));
  }

  // Firebase mode with userId: owned + member rooms only (no ownerless ghost rooms)
  const db = getFirestoreDb();
  const [ownedSnap, memberSnap] = await Promise.all([
    db.collection(roomsCollection).where("ownerId", "==", userId).get(),
    db.collection(roomsCollection).where("memberIds", "array-contains", userId).get(),
  ]);

  const seenIds = new Set<string>();
  const merged: RoomDetails[] = [];
  for (const doc of [...ownedSnap.docs, ...memberSnap.docs]) {
    if (!seenIds.has(doc.id)) {
      seenIds.add(doc.id);
      merged.push(roomDetailsSchema.parse({ ...doc.data(), messages: [], temporaryItems: [] }));
    }
  }
  merged.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  const limited = merged.slice(0, 60);
  return Promise.all(limited.map((room) => attachRoomMessages(store, room)));
}

export async function createRoom(input: CreateRoomInput, actor: RoomActor) {
  const payload = createRoomSchema.parse(input);
  const store = await getRoomStore();
  const now = new Date().toISOString();
  const id = await createUniqueRoomId(payload.id || payload.name, store);

  const baseRoom = roomDetailsSchema.parse({
    ...createDefaultRoom(id),
    name: payload.name,
    createdAt: now,
    updatedAt: now,
    updatedByName: actor.name ?? "Someone",
    updatedByEmail: actor.email ?? null,
  });

  const room: RoomDetails = actor.id
    ? {
        ...baseRoom,
        ownerId: actor.id,
        ownerName: actor.name ?? "Owner",
        members: [
          {
            userId: actor.id,
            email: actor.email ?? null,
            name: actor.name ?? "Owner",
            joinedAt: now,
            role: "owner" as const,
          },
        ],
        pendingRequests: [],
        memberIds: [actor.id],
      }
    : baseRoom;

  if (store.mode === "memory") {
    store.rooms.set(id, withoutEmbeddedMessages(room));
    return cloneRoom(room);
  }

  await getFirestoreDb().collection(roomsCollection).doc(id).set(toRoomDocument(room));
  return cloneRoom(room);
}

export async function updateRoomDetails(
  roomId: string,
  input: UpdateRoomDetailsInput,
  actor: RoomActor,
  action?: string
) {
  const id = normalizeRoomId(roomId);
  const payload = updateRoomDetailsSchema.parse(input);
  const store = await getRoomStore();
  const now = new Date().toISOString();
  const current = await ensureRoom(id);

  const updates: Partial<RoomDocument> = {
    updatedAt: now,
    updatedByName: actor.name ?? "Someone",
    updatedByEmail: actor.email ?? null,
  };

  if ("name" in payload) updates.name = payload.name;
  if ("theme" in payload) updates.theme = payload.theme;
  if ("buttonColor" in payload) updates.buttonColor = payload.buttonColor;
  if ("youtubeUrl" in payload) {
    updates.youtubeUrl = payload.youtubeUrl ?? "";
    updates.youtubeVideoId = extractYouTubeVideoId(payload.youtubeUrl ?? "");
  }
  if ("isPlaying" in payload) updates.isPlaying = payload.isPlaying;
  if ("positionSeconds" in payload) {
    updates.positionSeconds = payload.positionSeconds;
  } else if (current.isPlaying) {
    updates.positionSeconds = getLivePositionSeconds(current, Date.parse(now));
  }
  if ("volume" in payload) updates.volume = payload.volume;
  if ("playlists" in payload) updates.playlists = payload.playlists;
  if ("youtubeHistory" in payload) updates.youtubeHistory = payload.youtubeHistory;
  if ("activePlaylistId" in payload) updates.activePlaylistId = payload.activePlaylistId;
  if ("activeTrackIndex" in payload) updates.activeTrackIndex = payload.activeTrackIndex;
  if ("activeBackgroundUrl" in payload) updates.activeBackgroundUrl = payload.activeBackgroundUrl;
  if ("activeChatBackgroundUrl" in payload) updates.activeChatBackgroundUrl = payload.activeChatBackgroundUrl;

  const notice = action ? getRoomActivityNotice(action, { ...current, ...updates }) : "";
  const systemMessage = notice ? createRoomSystemMessage(notice) : null;

  if (store.mode === "memory") {
    const nextRoom = roomDetailsSchema.parse({
      ...current,
      ...updates,
      messages: [],
      revision: current.revision + 1,
    });
    store.rooms.set(id, withoutEmbeddedMessages(nextRoom));

    if (systemMessage) {
      const currentMessages = store.messages.get(id) ?? current.messages;
      store.messages.set(id, [...currentMessages, systemMessage].slice(-80));
    }

    const result = await attachRoomMessages(store, nextRoom);
    emitMemoryRoomEvent(id, { type: "room", room: result });
    if (systemMessage) emitMemoryRoomEvent(id, { type: "message", message: systemMessage });
    return result;
  }

  const updateOps: Record<string, unknown> = { ...updates, revision: FieldValue.increment(1) };

  if (systemMessage) {
    await Promise.all([
      getFirestoreDb().collection(roomsCollection).doc(id).collection("messages").doc(systemMessage.id).set(systemMessage),
      getFirestoreDb().collection(roomsCollection).doc(id).update(updateOps),
    ]);
  } else {
    await getFirestoreDb().collection(roomsCollection).doc(id).update(updateOps);
  }

  const doc = await getFirestoreDb().collection(roomsCollection).doc(id).get();
  return attachRoomMessages(
    store,
    roomDetailsSchema.parse({ ...doc.data(), messages: [], temporaryItems: [] })
  );
}

export async function addRoomMessage(
  roomId: string,
  input: CreateRoomMessageInput,
  actor: RoomActor
) {
  const id = normalizeRoomId(roomId);
  const payload = createRoomMessageSchema.parse(input);
  const store = await getRoomStore();
  const now = new Date().toISOString();
  const message: RoomMessage = {
    id: crypto.randomUUID(),
    authorName: actor.name ?? "Guest",
    authorEmail: actor.email ?? null,
    text: payload.text,
    createdAt: now,
    reactions: [],
  };

  if (store.mode === "memory") {
    const current = await ensureRoom(id);
    const messages = [...(store.messages.get(id) ?? current.messages), message].slice(-100);
    const nextRoom = roomDetailsSchema.parse({
      ...current,
      messages: [],
      positionSeconds: getLivePositionSeconds(current, Date.parse(now)),
      revision: current.revision + 1,
      updatedAt: now,
      updatedByName: actor.name ?? "Someone",
      updatedByEmail: actor.email ?? null,
    });
    store.rooms.set(id, withoutEmbeddedMessages(nextRoom));
    store.messages.set(id, messages);
    emitMemoryRoomEvent(id, { type: "message", message });
    return attachRoomMessages(store, nextRoom);
  }

  const current = await ensureRoom(id);
  await Promise.all([
    getFirestoreDb()
      .collection(roomsCollection)
      .doc(id)
      .collection("messages")
      .doc(message.id)
      .set(message),
    getFirestoreDb()
      .collection(roomsCollection)
      .doc(id)
      .update({
        revision: FieldValue.increment(1),
        positionSeconds: getLivePositionSeconds(current, Date.parse(now)),
        updatedAt: now,
        updatedByName: actor.name ?? "Someone",
        updatedByEmail: actor.email ?? null,
      }),
  ]);

  const doc = await getFirestoreDb().collection(roomsCollection).doc(id).get();
  return attachRoomMessages(
    store,
    roomDetailsSchema.parse({ ...doc.data(), messages: [], temporaryItems: [] })
  );
}

export async function addRoomTemporaryItem(
  roomId: string,
  input: CreateRoomTemporaryItemInput,
  actor: RoomActor
) {
  const id = normalizeRoomId(roomId);
  const payload = createRoomTemporaryItemSchema.parse(input);
  const store = await getRoomStore();
  const now = new Date().toISOString();
  const item = roomTemporaryItemSchema.parse({
    id: crypto.randomUUID(),
    ...payload,
    authorName: actor.name ?? "Guest",
    authorEmail: actor.email ?? null,
    createdAt: now,
  });
  const current = await ensureRoom(id);

  if (store.mode === "memory") {
    store.temporaryItems.set(id, [...(store.temporaryItems.get(id) ?? []), item].slice(-80));
    const nextRoom = roomDetailsSchema.parse({
      ...current,
      temporaryItemsRevision: current.temporaryItemsRevision + 1,
    });
    store.rooms.set(id, withoutEmbeddedMessages(nextRoom));
    emitMemoryRoomEvent(id, { type: "temporaryItem", item });
    return attachRoomMessages(store, nextRoom);
  }

  await Promise.all([
    getRealtimeDb().ref(`rooms/${id}/temporaryItems/${item.id}`).set(item),
    getFirestoreDb()
      .collection(roomsCollection)
      .doc(id)
      .update({ temporaryItemsRevision: FieldValue.increment(1) }),
  ]);

  const doc = await getFirestoreDb().collection(roomsCollection).doc(id).get();
  return attachRoomMessages(
    store,
    roomDetailsSchema.parse({ ...doc.data(), messages: [], temporaryItems: [] })
  );
}

export async function clearRoomTemporaryItems(roomId: string) {
  const id = normalizeRoomId(roomId);
  const store = await getRoomStore();
  const current = await ensureRoom(id);

  if (store.mode === "memory") {
    store.temporaryItems.set(id, []);
    // Also remove system notification messages (authorName === "Room")
    const existingMessages = store.messages.get(id) ?? current.messages;
    store.messages.set(id, existingMessages.filter((m) => m.authorName !== "Room"));
    const nextRoom = roomDetailsSchema.parse({
      ...current,
      temporaryItemsRevision: current.temporaryItemsRevision + 1,
    });
    store.rooms.set(id, withoutEmbeddedMessages(nextRoom));
    emitMemoryRoomEvent(id, { type: "temporaryItemsCleared" });
    return attachRoomMessages(store, nextRoom);
  }

  // Firebase: delete temp items + all system notification messages (authorName === "Room")
  const notificationSnap = await getFirestoreDb()
    .collection(roomsCollection)
    .doc(id)
    .collection("messages")
    .where("authorName", "==", "Room")
    .get();

  const notifBatch = getFirestoreDb().batch();
  notificationSnap.docs.forEach((doc) => notifBatch.delete(doc.ref));

  await Promise.all([
    getRealtimeDb().ref(`rooms/${id}/temporaryItems`).remove(),
    getFirestoreDb()
      .collection(roomsCollection)
      .doc(id)
      .update({ temporaryItemsRevision: FieldValue.increment(1) }),
    notifBatch.commit(),
  ]);

  const doc = await getFirestoreDb().collection(roomsCollection).doc(id).get();
  return attachRoomMessages(
    store,
    roomDetailsSchema.parse({ ...doc.data(), messages: [], temporaryItems: [] })
  );
}

function upsertMessageReaction(
  message: RoomMessage,
  input: CreateRoomMessageReactionInput,
  actor: RoomActor,
  now: string
) {
  const actorEmail = actor.email ?? null;
  const actorName = actor.name ?? "Guest";
  const existingReactions = message.reactions ?? [];
  const isActorReaction = (item: RoomMessageReaction) =>
    actorEmail ? item.authorEmail === actorEmail : item.authorName === actorName;

  if (input.remove) {
    const reactions = existingReactions.filter(
      (item) => !(isActorReaction(item) && item.emoji === input.emoji)
    );
    return roomMessageSchema.parse({ ...message, reactions });
  }

  const reaction: RoomMessageReaction = {
    id: crypto.randomUUID(),
    emoji: input.emoji,
    authorName: actorName,
    authorEmail: actorEmail,
    createdAt: now,
  };
  const reactions = [
    ...existingReactions.filter((item) => !isActorReaction(item)),
    reaction,
  ].slice(-20);

  return roomMessageSchema.parse({ ...message, reactions });
}

export async function addRoomMessageReaction(
  roomId: string,
  input: CreateRoomMessageReactionInput,
  actor: RoomActor
) {
  const id = normalizeRoomId(roomId);
  const payload = createRoomMessageReactionSchema.parse(input);
  const store = await getRoomStore();
  const now = new Date().toISOString();
  const current = await ensureRoom(id);

  if (store.mode === "memory") {
    const messages = store.messages.get(id) ?? current.messages;
    const messageIndex = messages.findIndex((m) => m.id === payload.messageId);
    if (messageIndex < 0) throw new Error("Message was not found.");

    const nextMessages = [...messages];
    nextMessages[messageIndex] = upsertMessageReaction(nextMessages[messageIndex], payload, actor, now);
    const nextRoom = roomDetailsSchema.parse({
      ...current,
      messages: [],
      revision: current.revision + 1,
      updatedAt: now,
      updatedByName: actor.name ?? "Someone",
      updatedByEmail: actor.email ?? null,
    });
    store.rooms.set(id, withoutEmbeddedMessages(nextRoom));
    store.messages.set(id, nextMessages);
    const reactionResult = await attachRoomMessages(store, nextRoom);
    emitMemoryRoomEvent(id, { type: "room", room: reactionResult });
    return reactionResult;
  }

  const msgDoc = await getFirestoreDb()
    .collection(roomsCollection)
    .doc(id)
    .collection("messages")
    .doc(payload.messageId)
    .get();

  if (!msgDoc.exists) throw new Error("Message was not found.");

  const message = roomMessageSchema.parse({ authorEmail: null, ...msgDoc.data() });
  const nextMessage = upsertMessageReaction(message, payload, actor, now);

  await Promise.all([
    getFirestoreDb()
      .collection(roomsCollection)
      .doc(id)
      .collection("messages")
      .doc(payload.messageId)
      .update({ reactions: nextMessage.reactions }),
    getFirestoreDb()
      .collection(roomsCollection)
      .doc(id)
      .update({
        revision: FieldValue.increment(1),
        updatedAt: now,
        updatedByName: actor.name ?? "Someone",
        updatedByEmail: actor.email ?? null,
      }),
  ]);

  const doc = await getFirestoreDb().collection(roomsCollection).doc(id).get();
  return attachRoomMessages(
    store,
    roomDetailsSchema.parse({ ...doc.data(), messages: [], temporaryItems: [] })
  );
}

export async function addRoomTemporaryItemReaction(
  roomId: string,
  input: CreateRoomTemporaryItemReactionInput,
  actor: RoomActor
) {
  const id = normalizeRoomId(roomId);
  const payload = createRoomTemporaryItemReactionSchema.parse(input);
  const store = await getRoomStore();
  const now = new Date().toISOString();
  const current = await ensureRoom(id);

  if (store.mode === "memory") {
    const items = store.temporaryItems.get(id) ?? current.temporaryItems;
    const itemIndex = items.findIndex((item) => item.id === payload.itemId && item.kind === "media");
    if (itemIndex < 0) throw new Error("Media item was not found.");

    const item = items[itemIndex] as Extract<RoomTemporaryItem, { kind: "media" }>;
    const actorEmail = actor.email ?? null;
    const actorName = actor.name ?? "Guest";
    const isActorReaction = (r: RoomMessageReaction) =>
      actorEmail ? r.authorEmail === actorEmail : r.authorName === actorName;

    let nextReactions: RoomMessageReaction[];
    if (payload.remove) {
      nextReactions = (item.reactions ?? []).filter((r) => !(isActorReaction(r) && r.emoji === payload.emoji));
    } else {
      const reaction: RoomMessageReaction = {
        id: crypto.randomUUID(),
        emoji: payload.emoji,
        authorName: actorName,
        authorEmail: actorEmail,
        createdAt: now,
      };
      nextReactions = [...(item.reactions ?? []).filter((r) => !isActorReaction(r)), reaction].slice(-20);
    }

    const updatedItem = roomTemporaryItemSchema.parse({ ...item, reactions: nextReactions });
    const nextItems = [...items];
    nextItems[itemIndex] = updatedItem;
    store.temporaryItems.set(id, nextItems);

    const nextRoom = roomDetailsSchema.parse({
      ...current,
      temporaryItemsRevision: current.temporaryItemsRevision + 1,
    });
    store.rooms.set(id, withoutEmbeddedMessages(nextRoom));
    emitMemoryRoomEvent(id, { type: "temporaryItem", item: updatedItem });
    return attachRoomMessages(store, nextRoom);
  }

  const itemSnap = await getRealtimeDb().ref(`rooms/${id}/temporaryItems/${payload.itemId}`).get();
  if (!itemSnap.exists()) throw new Error("Media item was not found.");

  const val = itemSnap.val() as Record<string, unknown>;
  if (val.kind !== "media") throw new Error("Reactions are only supported on media items.");

  const item = roomTemporaryItemSchema.parse({
    authorEmail: null,
    ...val,
    reactions: reactionsFromRecord(val.reactions as Record<string, unknown> | null | undefined),
  }) as Extract<RoomTemporaryItem, { kind: "media" }>;

  const actorEmail = actor.email ?? null;
  const actorName = actor.name ?? "Guest";
  const isActorReaction = (r: RoomMessageReaction) =>
    actorEmail ? r.authorEmail === actorEmail : r.authorName === actorName;

  let nextReactions: RoomMessageReaction[];
  if (payload.remove) {
    nextReactions = (item.reactions ?? []).filter((r) => !(isActorReaction(r) && r.emoji === payload.emoji));
  } else {
    const reaction: RoomMessageReaction = {
      id: crypto.randomUUID(),
      emoji: payload.emoji,
      authorName: actorName,
      authorEmail: actorEmail,
      createdAt: now,
    };
    nextReactions = [...(item.reactions ?? []).filter((r) => !isActorReaction(r)), reaction].slice(-20);
  }

  await Promise.all([
    getRealtimeDb()
      .ref(`rooms/${id}/temporaryItems/${payload.itemId}/reactions`)
      .set(reactionsToRecord(nextReactions)),
    getFirestoreDb()
      .collection(roomsCollection)
      .doc(id)
      .update({
        temporaryItemsRevision: FieldValue.increment(1),
      }),
  ]);

  const doc = await getFirestoreDb().collection(roomsCollection).doc(id).get();
  return attachRoomMessages(
    store,
    roomDetailsSchema.parse({ ...doc.data(), messages: [], temporaryItems: [] })
  );
}

export async function clearRoomMessages(roomId: string, actor: RoomActor) {
  const id = normalizeRoomId(roomId);
  const store = await getRoomStore();
  const now = new Date().toISOString();
  const current = await ensureRoom(id);
  const livePositionSeconds = getLivePositionSeconds(current, Date.parse(now));

  if (store.mode === "memory") {
    const nextRoom = roomDetailsSchema.parse({
      ...current,
      messages: [],
      positionSeconds: livePositionSeconds,
      revision: current.revision + 1,
      updatedAt: now,
      updatedByName: actor.name ?? "Someone",
      updatedByEmail: actor.email ?? null,
    });
    store.rooms.set(id, withoutEmbeddedMessages(nextRoom));
    store.messages.set(id, []);
    const clearMsgResult = await attachRoomMessages(store, nextRoom);
    emitMemoryRoomEvent(id, { type: "room", room: clearMsgResult });
    return clearMsgResult;
  }

  await Promise.all([
    deleteMessagesCollection(id),
    getFirestoreDb()
      .collection(roomsCollection)
      .doc(id)
      .update({
        revision: FieldValue.increment(1),
        positionSeconds: livePositionSeconds,
        updatedAt: now,
        updatedByName: actor.name ?? "Someone",
        updatedByEmail: actor.email ?? null,
      }),
  ]);

  const doc = await getFirestoreDb().collection(roomsCollection).doc(id).get();
  return attachRoomMessages(
    store,
    roomDetailsSchema.parse({ ...doc.data(), messages: [], temporaryItems: [] })
  );
}

export function getReadableRoomError(error: unknown) {
  if (error instanceof ZodError) {
    return error.issues[0]?.message ?? "Please review the room details and try again.";
  }
  if (error instanceof Error) return error.message;
  return "Something went wrong while updating the room.";
}

export async function updateRoomBackgroundImages(
  roomId: string,
  backgroundImages: string[],
  activeBackgroundUrl: string | null
): Promise<{ room: RoomDetails; removedImages: string[] }> {
  const id = normalizeRoomId(roomId);
  const store = await getRoomStore();
  const current = await ensureRoom(id);
  const now = new Date().toISOString();

  // Trim to 10, collecting URLs that were removed
  const trimmed = backgroundImages.slice(-10);
  const removedImages = backgroundImages.slice(0, backgroundImages.length - trimmed.length);

  const updates: Partial<RoomDocument> = {
    backgroundImages: trimmed,
    activeBackgroundUrl,
    updatedAt: now,
  };

  if (store.mode === "memory") {
    const nextRoom = roomDetailsSchema.parse({ ...current, ...updates, messages: [], revision: current.revision + 1 });
    store.rooms.set(id, withoutEmbeddedMessages(nextRoom));
    const result = await attachRoomMessages(store, nextRoom);
    emitMemoryRoomEvent(id, { type: "room", room: result });
    return { room: result, removedImages };
  }

  await getFirestoreDb().collection(roomsCollection).doc(id).update({ ...updates, revision: FieldValue.increment(1) });
  const doc = await getFirestoreDb().collection(roomsCollection).doc(id).get();
  const room = await attachRoomMessages(store, roomDetailsSchema.parse({ ...doc.data(), messages: [], temporaryItems: [] }));
  return { room, removedImages };
}

export async function updateRoomChatBackgroundImages(
  roomId: string,
  chatBackgroundImages: string[],
  activeChatBackgroundUrl: string | null
): Promise<{ room: RoomDetails; removedImages: string[] }> {
  const id = normalizeRoomId(roomId);
  const store = await getRoomStore();
  const current = await ensureRoom(id);
  const now = new Date().toISOString();

  // Trim to 5, collecting URLs that were removed
  const trimmed = chatBackgroundImages.slice(-5);
  const removedImages = chatBackgroundImages.slice(0, chatBackgroundImages.length - trimmed.length);

  const updates: Partial<RoomDocument> = {
    chatBackgroundImages: trimmed,
    activeChatBackgroundUrl,
    updatedAt: now,
  };

  if (store.mode === "memory") {
    const nextRoom = roomDetailsSchema.parse({ ...current, ...updates, messages: [], revision: current.revision + 1 });
    store.rooms.set(id, withoutEmbeddedMessages(nextRoom));
    const result = await attachRoomMessages(store, nextRoom);
    emitMemoryRoomEvent(id, { type: "room", room: result });
    return { room: result, removedImages };
  }

  await getFirestoreDb().collection(roomsCollection).doc(id).update({ ...updates, revision: FieldValue.increment(1) });
  const doc = await getFirestoreDb().collection(roomsCollection).doc(id).get();
  const room = await attachRoomMessages(store, roomDetailsSchema.parse({ ...doc.data(), messages: [], temporaryItems: [] }));
  return { room, removedImages };
}

export async function getRoomAccess(
  roomId: string,
  userId: string
): Promise<"owner" | "member" | "open" | "pending" | "none"> {
  const id = normalizeRoomId(roomId);
  const room = await getRoomDetails(id);
  if (room.ownerId === userId) return "owner";
  if (room.memberIds.includes(userId)) return "member";
  if (room.pendingRequests.find((r) => r.userId === userId)) return "pending";
  if (!room.ownerId || room.ownerId === "") return "open";
  return "none";
}

export async function countOwnedRooms(userId: string): Promise<number> {
  const store = await getRoomStore();
  if (store.mode === "memory") {
    return Array.from(store.rooms.values()).filter((r) => r.ownerId === userId).length;
  }
  const snap = await getFirestoreDb()
    .collection(roomsCollection)
    .where("ownerId", "==", userId)
    .count()
    .get();
  return snap.data().count;
}

export async function addRoomJoinRequest(
  roomId: string,
  userId: string,
  email: string | null,
  name: string
): Promise<RoomDetails> {
  const id = normalizeRoomId(roomId);
  const store = await getRoomStore();
  const current = await ensureRoom(id);

  const request: RoomPendingRequest = {
    requestId: crypto.randomUUID(),
    userId,
    email,
    name,
    requestedAt: new Date().toISOString(),
  };

  if (store.mode === "memory") {
    const nextRoom = roomDetailsSchema.parse({
      ...current,
      messages: [],
      pendingRequests: [...current.pendingRequests, request],
    });
    store.rooms.set(id, withoutEmbeddedMessages(nextRoom));
    const result = await attachRoomMessages(store, nextRoom);
    emitMemoryRoomEvent(id, { type: "room", room: result });
    return result;
  }

  await getFirestoreDb()
    .collection(roomsCollection)
    .doc(id)
    .update({ pendingRequests: FieldValue.arrayUnion(request) });
  const doc = await getFirestoreDb().collection(roomsCollection).doc(id).get();
  return attachRoomMessages(
    store,
    roomDetailsSchema.parse({ ...doc.data(), messages: [], temporaryItems: [] })
  );
}

export async function approveRoomJoinRequest(
  roomId: string,
  requestId: string
): Promise<RoomDetails> {
  const id = normalizeRoomId(roomId);
  const store = await getRoomStore();
  const current = await ensureRoom(id);

  const request = current.pendingRequests.find((r) => r.requestId === requestId);
  if (!request) throw new Error("Join request not found.");

  const now = new Date().toISOString();
  const newMember: RoomMember = {
    userId: request.userId,
    email: request.email,
    name: request.name,
    joinedAt: now,
    role: "member",
  };

  const nextPending = current.pendingRequests.filter((r) => r.requestId !== requestId);
  const nextMembers = [...current.members, newMember];
  const nextMemberIds = [...current.memberIds, request.userId];

  if (store.mode === "memory") {
    const nextRoom = roomDetailsSchema.parse({
      ...current,
      messages: [],
      pendingRequests: nextPending,
      members: nextMembers,
      memberIds: nextMemberIds,
    });
    store.rooms.set(id, withoutEmbeddedMessages(nextRoom));
    const result = await attachRoomMessages(store, nextRoom);
    emitMemoryRoomEvent(id, { type: "room", room: result });
    return result;
  }

  await getFirestoreDb()
    .collection(roomsCollection)
    .doc(id)
    .update({
      pendingRequests: FieldValue.arrayRemove(request),
      members: FieldValue.arrayUnion(newMember),
      memberIds: FieldValue.arrayUnion(request.userId),
    });
  const doc = await getFirestoreDb().collection(roomsCollection).doc(id).get();
  return attachRoomMessages(
    store,
    roomDetailsSchema.parse({ ...doc.data(), messages: [], temporaryItems: [] })
  );
}

export async function rejectRoomJoinRequest(
  roomId: string,
  requestId: string
): Promise<RoomDetails> {
  const id = normalizeRoomId(roomId);
  const store = await getRoomStore();
  const current = await ensureRoom(id);

  const request = current.pendingRequests.find((r) => r.requestId === requestId);
  if (!request) throw new Error("Join request not found.");

  const nextPending = current.pendingRequests.filter((r) => r.requestId !== requestId);

  if (store.mode === "memory") {
    const nextRoom = roomDetailsSchema.parse({
      ...current,
      messages: [],
      pendingRequests: nextPending,
    });
    store.rooms.set(id, withoutEmbeddedMessages(nextRoom));
    const result = await attachRoomMessages(store, nextRoom);
    emitMemoryRoomEvent(id, { type: "room", room: result });
    return result;
  }

  await getFirestoreDb()
    .collection(roomsCollection)
    .doc(id)
    .update({ pendingRequests: FieldValue.arrayRemove(request) });
  const doc = await getFirestoreDb().collection(roomsCollection).doc(id).get();
  return attachRoomMessages(
    store,
    roomDetailsSchema.parse({ ...doc.data(), messages: [], temporaryItems: [] })
  );
}

export async function removeRoomMember(
  roomId: string,
  userId: string
): Promise<RoomDetails> {
  const id = normalizeRoomId(roomId);
  const store = await getRoomStore();
  const current = await ensureRoom(id);

  const member = current.members.find((m) => m.userId === userId);
  if (!member) throw new Error("Member not found.");
  if (member.role === "owner") throw new Error("Cannot remove the room owner.");

  const nextMembers = current.members.filter((m) => m.userId !== userId);
  const nextMemberIds = current.memberIds.filter((mid) => mid !== userId);

  if (store.mode === "memory") {
    const nextRoom = roomDetailsSchema.parse({
      ...current,
      messages: [],
      members: nextMembers,
      memberIds: nextMemberIds,
    });
    store.rooms.set(id, withoutEmbeddedMessages(nextRoom));
    const result = await attachRoomMessages(store, nextRoom);
    emitMemoryRoomEvent(id, { type: "room", room: result });
    return result;
  }

  await getFirestoreDb()
    .collection(roomsCollection)
    .doc(id)
    .update({
      members: FieldValue.arrayRemove(member),
      memberIds: FieldValue.arrayRemove(userId),
    });
  const doc = await getFirestoreDb().collection(roomsCollection).doc(id).get();
  return attachRoomMessages(
    store,
    roomDetailsSchema.parse({ ...doc.data(), messages: [], temporaryItems: [] })
  );
}

export async function subscribeToRoomStream(
  roomId: string,
  actor: { name?: string | null; email?: string | null } | null,
  onEvent: (event: RoomStreamEvent) => void,
  signal: AbortSignal
): Promise<RoomDetails> {
  const id = normalizeRoomId(roomId);
  const store = await getRoomStore();

  if (actor) pingPresence(id, actor);
  const initial = await ensureRoom(id);

  if (store.mode === "memory") {
    const unsub = subscribeMemoryRoom(id, onEvent);
    signal.addEventListener("abort", unsub, { once: true });
    return initial;
  }

  // Firebase mode: Firestore onSnapshot + RTDB listeners
  const cleanups: Array<() => void> = [];

  // Firestore onSnapshot for room metadata changes
  const unsubFirestore = getFirestoreDb()
    .collection(roomsCollection)
    .doc(id)
    .onSnapshot((snap) => {
      if (!snap.exists) return;
      try {
        const room = roomDetailsSchema.parse({ ...snap.data(), messages: [], temporaryItems: [] });
        onEvent({ type: "room", room });
      } catch { /* skip malformed */ }
    });
  cleanups.push(unsubFirestore);

  // Firestore: real-time messages listener — runs independently of RTDB
  const connectionTime = new Date().toISOString();
  const unsubMessages = getFirestoreDb()
    .collection(roomsCollection)
    .doc(id)
    .collection("messages")
    .where("createdAt", ">", connectionTime)
    .orderBy("createdAt", "asc")
    .onSnapshot(
      (snap) => {
        snap.docChanges().forEach((change) => {
          if (change.type === "added") {
            try {
              const message = roomMessageSchema.parse({ authorEmail: null, ...change.doc.data() });
              onEvent({ type: "message", message });
            } catch { /* skip malformed */ }
          }
        });
      },
      (err) => { console.warn("[room-store] Firestore messages listener error:", err.message); }
    );
  cleanups.push(unsubMessages);

  // RTDB: real-time temporary items (emoji/media) — wrapped in try-catch so RTDB quota
  // exhaustion or unavailability does not kill Firestore updates or presence heartbeats.
  try {
    const rtdb = getRealtimeDb();

    const tempRef = rtdb.ref(`rooms/${id}/temporaryItems`);
    let tempFirstCall = true;
    const seenTempIds = new Set<string>(initial.temporaryItems.map((i) => i.id));
    const seenTempReactions = new Map<string, string>(
      initial.temporaryItems
        .filter((i) => i.kind === "media")
        .map((i) => [i.id, JSON.stringify((i as Extract<RoomTemporaryItem, { kind: "media" }>).reactions)])
    );

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const tempHandler: any = tempRef.on(
      "value",
      (snap: { val(): unknown; exists(): boolean }) => {
        const val = snap?.val() as Record<string, unknown> | null;

        if (tempFirstCall) {
          tempFirstCall = false;
          if (val) Object.keys(val).forEach((k) => seenTempIds.add(k));
          return;
        }

        if (!val) {
          seenTempIds.clear();
          seenTempReactions.clear();
          onEvent({ type: "temporaryItemsCleared" });
          return;
        }

        for (const [key, rawItem] of Object.entries(val)) {
          const raw = rawItem as Record<string, unknown>;
          const isNew = !seenTempIds.has(key);
          const reactionsJson = raw.kind === "media" ? JSON.stringify(raw.reactions ?? null) : null;
          const reactionsChanged = !isNew && raw.kind === "media" && seenTempReactions.get(key) !== reactionsJson;

          if (isNew) seenTempIds.add(key);
          if (raw.kind === "media") seenTempReactions.set(key, reactionsJson!);

          if (isNew || reactionsChanged) {
            try {
              const parsed = raw.kind === "media"
                ? { authorEmail: null, ...raw, reactions: reactionsFromRecord(raw.reactions as Record<string, unknown> | null | undefined) }
                : { authorEmail: null, ...raw };
              const item = roomTemporaryItemSchema.parse(parsed);
              onEvent({ type: "temporaryItem", item });
            } catch { /* skip malformed */ }
          }
        }
      },
      (err: Error) => { console.warn("[room-store] RTDB temp items listener error (presence still active):", err.message); }
    );
    cleanups.push(() => tempRef.off("value", tempHandler));
  } catch (rtdbError) {
    // RTDB unavailable (quota exceeded, misconfigured, etc.) — emoji/media temp items are
    // degraded but messages, room state, and presence still work via Firestore + SSE.
    console.warn("[room-store] RTDB unavailable, skipping real-time temp items listener:", rtdbError);
  }

  const cleanup = () => cleanups.forEach((fn) => fn());
  signal.addEventListener("abort", cleanup, { once: true });

  return initial;
}
