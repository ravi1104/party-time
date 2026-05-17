import { type Collection } from "mongodb";
import { ZodError } from "zod";
import { getMongoDb } from "@/lib/mongodb";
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

const roomCollectionName = "rooms";
const roomMessagesCollectionName = "room_messages";
const roomTemporaryItemsCollectionName = "room_temporary_items";
const inMemoryRooms = new Map<string, RoomDetails>();
const inMemoryRoomMessages = new Map<string, RoomMessage[]>();
const inMemoryRoomTemporaryItems = new Map<string, RoomTemporaryItem[]>();

type RoomStore =
  | {
      mode: "mongo";
      collection: Collection<RoomDocument>;
      messagesCollection: Collection<RoomMessage & { roomId: string }>;
      temporaryItemsCollection: Collection<RoomTemporaryItem & { roomId: string }>;
    }
  | { mode: "memory"; rooms: Map<string, RoomDetails>; messages: Map<string, RoomMessage[]>; temporaryItems: Map<string, RoomTemporaryItem[]> };

interface RoomActor {
  name?: string | null;
  email?: string | null;
}

type RoomDocument = Omit<RoomDetails, "messages" | "temporaryItems"> & { messages?: RoomMessage[]; temporaryItems?: RoomTemporaryItem[] };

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
  if (roomId === "private") {
    return "Private Listening Room";
  }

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
  const { messages, temporaryItems, ...roomDocument } = room;
  void messages;
  void temporaryItems;
  return roomDocument;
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
  if (!room.isPlaying) {
    return room.positionSeconds;
  }

  const updatedAtMs = Date.parse(room.updatedAt);

  if (!Number.isFinite(updatedAtMs)) {
    return room.positionSeconds;
  }

  return Math.max(0, room.positionSeconds + (now - updatedAtMs) / 1000);
}

async function getRoomStore() {
  if (!roomStorePromise) {
    roomStorePromise = (async () => {
      try {
        const db = await getMongoDb();
        const collection = db.collection<RoomDocument>(roomCollectionName);
        const messagesCollection = db.collection<RoomMessage & { roomId: string }>(roomMessagesCollectionName);
        const temporaryItemsCollection = db.collection<RoomTemporaryItem & { roomId: string }>(roomTemporaryItemsCollectionName);
        await collection.createIndex({ id: 1 }, { unique: true, name: "unique_room_id" });
        await collection.createIndex({ updatedAt: -1 }, { name: "room_updated_desc" });
        await messagesCollection.createIndex({ roomId: 1, createdAt: -1 }, { name: "room_messages_recent" });
        await messagesCollection.createIndex({ id: 1 }, { unique: true, name: "unique_room_message_id" });
        await temporaryItemsCollection.createIndex({ roomId: 1, createdAt: -1 }, { name: "room_temporary_items_recent" });
        await temporaryItemsCollection.createIndex({ id: 1 }, { unique: true, name: "unique_room_temporary_item_id" });
        return { mode: "mongo", collection, messagesCollection, temporaryItemsCollection } as const;
      } catch (error) {
        console.warn("MongoDB is unavailable, using in-memory room store for local development.", error);
        return { mode: "memory", rooms: inMemoryRooms, messages: inMemoryRoomMessages, temporaryItems: inMemoryRoomTemporaryItems } as const;
      }
    })();
  }

  return roomStorePromise;
}

async function getRoomMessages(store: RoomStore, roomId: string, options: { before?: string; limit?: number } = {}) {
  const id = normalizeRoomId(roomId);
  const limit = Math.min(Math.max(Math.floor(options.limit ?? 40), 1), 80);

  if (store.mode === "memory") {
    const room = store.rooms.get(id);
    const messages = store.messages.get(id) ?? room?.messages ?? [];
    const filteredMessages = options.before
      ? messages.filter((message) => message.createdAt < options.before!)
      : messages;

    return filteredMessages.slice(-limit);
  }

  const query = options.before ? { roomId: id, createdAt: { $lt: options.before } } : { roomId: id };
  const messages = await store.messagesCollection
    .find(query, { projection: { _id: 0, roomId: 0 } })
    .sort({ createdAt: -1 })
    .limit(limit)
    .toArray();

  return messages.reverse();
}

async function attachRoomMessages(store: RoomStore, room: RoomDetails) {
  const messages = await getRoomMessages(store, room.id, { limit: 30 });
  const temporaryItems = await getRoomTemporaryItems(store, room.id);
  return roomDetailsSchema.parse({ ...room, messages, temporaryItems });
}

async function getRoomTemporaryItems(store: RoomStore, roomId: string, since?: string | null) {
  const id = normalizeRoomId(roomId);

  if (store.mode === "memory") {
    const items = store.temporaryItems.get(id) ?? [];
    return since ? items.filter((item) => item.createdAt > since) : items;
  }

  const query = since ? { roomId: id, createdAt: { $gt: since } } : { roomId: id };
  return store.temporaryItemsCollection
    .find(query, { projection: { _id: 0, roomId: 0 } })
    .sort({ createdAt: 1 })
    .limit(80)
    .toArray();
}

export async function listRoomTemporaryItems(roomId: string, since?: string | null) {
  const id = normalizeRoomId(roomId);
  const store = await getRoomStore();
  const room = await ensureRoom(id);
  return {
    temporaryItems: await getRoomTemporaryItems(store, id, since),
    temporaryItemsRevision: room.temporaryItemsRevision,
  };
}

async function migrateEmbeddedMessages(store: RoomStore, room: RoomDetails) {
  if (store.mode !== "mongo" || !room.messages.length) {
    return;
  }

  const existingMessage = await store.messagesCollection.findOne(
    { roomId: room.id },
    { projection: { _id: 1 } }
  );

  if (!existingMessage) {
    await store.messagesCollection.insertMany(
      room.messages.map((message) => ({ ...message, roomId: room.id })),
      { ordered: false }
    );
  }

  await store.collection.updateOne({ id: room.id }, { $unset: { messages: "" } });
}

async function ensureRoom(roomId: string) {
  const id = normalizeRoomId(roomId);
  const store = await getRoomStore();
  const defaultRoom = createDefaultRoom(id);

  if (store.mode === "memory") {
    if (!store.rooms.has(id)) {
      store.rooms.set(id, withoutEmbeddedMessages(defaultRoom));
    }

    const room = roomDetailsSchema.parse(store.rooms.get(id) ?? defaultRoom);
    return attachRoomMessages(store, room);
  }

  await store.collection.updateOne({ id }, { $setOnInsert: toRoomDocument(defaultRoom) }, { upsert: true });
  const room = await store.collection.findOne({ id }, { projection: { _id: 0 } });
  const parsedRoom = roomDetailsSchema.parse(room ?? defaultRoom);
  await migrateEmbeddedMessages(store, parsedRoom);
  return attachRoomMessages(store, withoutEmbeddedMessages(parsedRoom));
}

function makeRoomSlug(value: string) {
  return normalizeRoomId(value).replace(/^-+|-+$/g, "") || `room-${crypto.randomUUID().slice(0, 8)}`;
}

async function createUniqueRoomId(baseId: string, store: RoomStore) {
  const base = makeRoomSlug(baseId).slice(0, 42) || "room";
  let candidate = base;
  let attempt = 0;

  while (attempt < 8) {
    const exists =
      store.mode === "memory"
        ? store.rooms.has(candidate)
        : Boolean(await store.collection.findOne({ id: candidate }, { projection: { _id: 1 } }));

    if (!exists) {
      return candidate;
    }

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
  const messages = await getRoomMessages(store, id, {
    before: options.before ?? undefined,
    limit: limit + 1,
  });
  const hasMore = messages.length > limit;

  return {
    messages: hasMore ? messages.slice(1) : messages,
    hasMore,
  };
}

export async function listRooms() {
  const store = await getRoomStore();
  await ensureRoom("private");

  if (store.mode === "memory") {
    const rooms = await Promise.all(
      Array.from(store.rooms.values()).map((room) => attachRoomMessages(store, roomDetailsSchema.parse(room)))
    );

    return rooms.sort((left, right) => right.updatedAt.localeCompare(left.updatedAt));
  }

  const rooms = await store.collection
    .find({}, { projection: { _id: 0, messages: 0 } })
    .sort({ updatedAt: -1 })
    .limit(60)
    .toArray();

  return Promise.all(rooms.map((room) => attachRoomMessages(store, roomDetailsSchema.parse(room))));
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

  await store.collection.insertOne(toRoomDocument(room));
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
  const set: Partial<RoomDetails> = {
    updatedAt: now,
    updatedByName: actor.name ?? "Someone",
    updatedByEmail: actor.email ?? null,
  };

  if ("name" in payload) {
    set.name = payload.name;
  }

  if ("theme" in payload) {
    set.theme = payload.theme;
  }

  if ("youtubeUrl" in payload) {
    set.youtubeUrl = payload.youtubeUrl ?? "";
    set.youtubeVideoId = extractYouTubeVideoId(payload.youtubeUrl ?? "");
  }

  if ("isPlaying" in payload) {
    set.isPlaying = payload.isPlaying;
  }

  if ("positionSeconds" in payload) {
    set.positionSeconds = payload.positionSeconds;
  } else if (current.isPlaying) {
    set.positionSeconds = getLivePositionSeconds(current, Date.parse(now));
  }

  if ("volume" in payload) {
    set.volume = payload.volume;
  }

  if ("playlists" in payload) {
    set.playlists = payload.playlists;
  }

  if ("youtubeHistory" in payload) {
    set.youtubeHistory = payload.youtubeHistory;
  }

  if ("activePlaylistId" in payload) {
    set.activePlaylistId = payload.activePlaylistId;
  }

  if ("activeTrackIndex" in payload) {
    set.activeTrackIndex = payload.activeTrackIndex;
  }

  if (store.mode === "memory") {
    const nextRoom = roomDetailsSchema.parse({
      ...current,
      ...set,
      messages: [],
      revision: current.revision + 1,
    });
    store.rooms.set(id, withoutEmbeddedMessages(nextRoom));
    return attachRoomMessages(store, nextRoom);
  }

  const room = await store.collection.findOneAndUpdate(
    { id },
    {
      $set: set,
      $inc: { revision: 1 },
    },
    { returnDocument: "after", projection: { _id: 0 } }
  );

  return attachRoomMessages(store, roomDetailsSchema.parse(room));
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
    const livePositionSeconds = getLivePositionSeconds(current, Date.parse(now));
    const messages = [...(store.messages.get(id) ?? current.messages), message].slice(-100);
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
    store.messages.set(id, messages);
    return attachRoomMessages(store, nextRoom);
  }

  const current = await ensureRoom(id);
  await store.messagesCollection.insertOne({ ...message, roomId: id });
  const room = await store.collection.findOneAndUpdate(
    { id },
    {
      $inc: { revision: 1 },
      $set: {
        positionSeconds: getLivePositionSeconds(current, Date.parse(now)),
        updatedAt: now,
        updatedByName: actor.name ?? "Someone",
        updatedByEmail: actor.email ?? null,
      },
    },
    { returnDocument: "after", projection: { _id: 0 } }
  );

  return attachRoomMessages(store, roomDetailsSchema.parse(room));
}

export async function addRoomTemporaryItem(roomId: string, input: CreateRoomTemporaryItemInput, actor: RoomActor) {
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

  await store.temporaryItemsCollection.insertOne({ ...item, roomId: id });
  const room = await store.collection.findOneAndUpdate(
    { id },
    { $inc: { temporaryItemsRevision: 1 } },
    { returnDocument: "after", projection: { _id: 0 } }
  );
  return attachRoomMessages(store, roomDetailsSchema.parse(room));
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

  await store.temporaryItemsCollection.deleteMany({ roomId: id });
  const room = await store.collection.findOneAndUpdate(
    { id },
    { $inc: { temporaryItemsRevision: 1 } },
    { returnDocument: "after", projection: { _id: 0 } }
  );
  return attachRoomMessages(store, roomDetailsSchema.parse(room));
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
    const reactions = existingReactions.filter((item) => !(isActorReaction(item) && item.emoji === input.emoji));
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
    const messageIndex = messages.findIndex((message) => message.id === payload.messageId);

    if (messageIndex < 0) {
      throw new Error("Message was not found.");
    }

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

  const message = await store.messagesCollection.findOne(
    { roomId: id, id: payload.messageId },
    { projection: { _id: 0, roomId: 0 } }
  );

  if (!message) {
    throw new Error("Message was not found.");
  }

  const nextMessage = upsertMessageReaction(roomMessageSchema.parse(message), payload, actor, now);
  await store.messagesCollection.updateOne(
    { roomId: id, id: payload.messageId },
    { $set: { reactions: nextMessage.reactions } }
  );
  const room = await store.collection.findOneAndUpdate(
    { id },
    {
      $inc: { revision: 1 },
      $set: {
        updatedAt: now,
        updatedByName: actor.name ?? "Someone",
        updatedByEmail: actor.email ?? null,
      },
    },
    { returnDocument: "after", projection: { _id: 0 } }
  );

  return attachRoomMessages(store, roomDetailsSchema.parse(room));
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

  await store.messagesCollection.deleteMany({ roomId: id });
  const room = await store.collection.findOneAndUpdate(
    { id },
    {
      $inc: { revision: 1 },
      $set: {
        positionSeconds: livePositionSeconds,
        updatedAt: now,
        updatedByName: actor.name ?? "Someone",
        updatedByEmail: actor.email ?? null,
      },
    },
    { returnDocument: "after", projection: { _id: 0 } }
  );

  return attachRoomMessages(store, roomDetailsSchema.parse(room));
}

export function getReadableRoomError(error: unknown) {
  if (error instanceof ZodError) {
    return error.issues[0]?.message ?? "Please review the room details and try again.";
  }

  if (error instanceof Error) {
    return error.message;
  }

  return "Something went wrong while updating the room.";
}
