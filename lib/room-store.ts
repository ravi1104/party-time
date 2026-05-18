import { FieldValue } from "firebase-admin/firestore";
import { ZodError } from "zod";
import { getFirestoreDb, getRealtimeDb } from "@/lib/firebase";
import {
  createRoomSchema,
  createRoomMessageSchema,
  createRoomMessageReactionSchema,
  createRoomTemporaryItemSchema,
  roomDetailsSchema,
  roomMessageSchema,
  roomTemporaryItemSchema,
  type CreateRoomInput,
  type CreateRoomMessageInput,
  type CreateRoomMessageReactionInput,
  type RoomDetails,
  type RoomMessage,
  type RoomMessageReaction,
  type RoomTemporaryItem,
  type CreateRoomTemporaryItemInput,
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
const PRESENCE_TTL_MS = 12_000;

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
    revision: 1,
    createdAt: now,
    updatedAt: now,
    updatedByName: null,
    updatedByEmail: null,
    temporaryItemsRevision: 0,
    messages: [],
    temporaryItems: [],
  };
}

function getLivePositionSeconds(room: RoomDetails, now = Date.now()) {
  if (!room.isPlaying) return room.positionSeconds;
  const updatedAtMs = Date.parse(room.updatedAt);
  if (!Number.isFinite(updatedAtMs)) return room.positionSeconds;
  return Math.max(0, room.positionSeconds + (now - updatedAtMs) / 1000);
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
  const snapshot = await getRealtimeDb().ref(`rooms/${roomId}/messages`).get();

  const messages: RoomMessage[] = [];
  snapshot.forEach((child) => {
    const val = child.val() as Record<string, unknown>;
    messages.push(
      roomMessageSchema.parse({
        authorEmail: null,
        ...val,
        reactions: reactionsFromRecord(val.reactions as Record<string, unknown> | null | undefined),
      })
    );
  });

  messages.sort((a, b) => a.createdAt.localeCompare(b.createdAt));

  const filtered = options.before
    ? messages.filter((m) => m.createdAt < options.before!)
    : messages;

  return filtered.slice(-limit);
}

async function getFirebaseTemporaryItems(roomId: string, since?: string | null) {
  const snapshot = await getRealtimeDb().ref(`rooms/${roomId}/temporaryItems`).get();

  const items: RoomTemporaryItem[] = [];
  snapshot.forEach((child) => {
    const val = child.val() as Record<string, unknown>;
    items.push(roomTemporaryItemSchema.parse({ authorEmail: null, ...val }));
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

export async function listRooms() {
  const store = await getRoomStore();
  await ensureRoom("private");

  if (store.mode === "memory") {
    const rooms = await Promise.all(
      Array.from(store.rooms.values()).map((room) =>
        attachRoomMessages(store, roomDetailsSchema.parse(room))
      )
    );
    return rooms.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  }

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

export async function createRoom(input: CreateRoomInput, actor: RoomActor) {
  const payload = createRoomSchema.parse(input);
  const store = await getRoomStore();
  const now = new Date().toISOString();
  const id = await createUniqueRoomId(payload.id || payload.name, store);
  const room = roomDetailsSchema.parse({
    ...createDefaultRoom(id),
    name: payload.name,
    createdAt: now,
    updatedAt: now,
    updatedByName: actor.name ?? "Someone",
    updatedByEmail: actor.email ?? null,
  });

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
  actor: RoomActor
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

  if (store.mode === "memory") {
    const nextRoom = roomDetailsSchema.parse({
      ...current,
      ...updates,
      messages: [],
      revision: current.revision + 1,
    });
    store.rooms.set(id, withoutEmbeddedMessages(nextRoom));
    return attachRoomMessages(store, nextRoom);
  }

  await getFirestoreDb()
    .collection(roomsCollection)
    .doc(id)
    .update({ ...updates, revision: FieldValue.increment(1) });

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
    return attachRoomMessages(store, nextRoom);
  }

  const current = await ensureRoom(id);
  await Promise.all([
    getRealtimeDb()
      .ref(`rooms/${id}/messages/${message.id}`)
      .set({ ...message, reactions: null }),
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
    const nextRoom = roomDetailsSchema.parse({
      ...current,
      temporaryItemsRevision: current.temporaryItemsRevision + 1,
    });
    store.rooms.set(id, withoutEmbeddedMessages(nextRoom));
    return attachRoomMessages(store, nextRoom);
  }

  await Promise.all([
    getRealtimeDb().ref(`rooms/${id}/temporaryItems`).remove(),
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
    return attachRoomMessages(store, nextRoom);
  }

  const msgSnapshot = await getRealtimeDb()
    .ref(`rooms/${id}/messages/${payload.messageId}`)
    .get();

  if (!msgSnapshot.exists()) throw new Error("Message was not found.");

  const val = msgSnapshot.val() as Record<string, unknown>;
  const message = roomMessageSchema.parse({
    authorEmail: null,
    ...val,
    reactions: reactionsFromRecord(val.reactions as Record<string, unknown> | null | undefined),
  });
  const nextMessage = upsertMessageReaction(message, payload, actor, now);

  await Promise.all([
    getRealtimeDb()
      .ref(`rooms/${id}/messages/${payload.messageId}/reactions`)
      .set(reactionsToRecord(nextMessage.reactions)),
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
    return attachRoomMessages(store, nextRoom);
  }

  await Promise.all([
    getRealtimeDb().ref(`rooms/${id}/messages`).remove(),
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
