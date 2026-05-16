import { type Collection } from "mongodb";
import { ZodError } from "zod";
import { getMongoDb } from "@/lib/mongodb";
import {
  createRoomSchema,
  createRoomMessageSchema,
  roomDetailsSchema,
  type CreateRoomInput,
  type CreateRoomMessageInput,
  type RoomDetails,
  type RoomMessage,
  updateRoomDetailsSchema,
  type UpdateRoomDetailsInput,
} from "@/lib/room-schema";
import { extractYouTubeVideoId } from "@/lib/youtube";

const roomCollectionName = "rooms";
const inMemoryRooms = new Map<string, RoomDetails>();

type RoomStore =
  | { mode: "mongo"; collection: Collection<RoomDetails> }
  | { mode: "memory"; rooms: Map<string, RoomDetails> };

interface RoomActor {
  name?: string | null;
  email?: string | null;
}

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
    revision: 1,
    createdAt: now,
    updatedAt: now,
    updatedByName: null,
    updatedByEmail: null,
    messages: [],
  };
}

async function getRoomStore() {
  if (!roomStorePromise) {
    roomStorePromise = (async () => {
      try {
        const db = await getMongoDb();
        const collection = db.collection<RoomDetails>(roomCollectionName);
        await collection.createIndex({ id: 1 }, { unique: true, name: "unique_room_id" });
        await collection.createIndex({ updatedAt: -1 }, { name: "room_updated_desc" });
        return { mode: "mongo", collection } as const;
      } catch (error) {
        console.warn("MongoDB is unavailable, using in-memory room store for local development.", error);
        return { mode: "memory", rooms: inMemoryRooms } as const;
      }
    })();
  }

  return roomStorePromise;
}

async function ensureRoom(roomId: string) {
  const id = normalizeRoomId(roomId);
  const store = await getRoomStore();
  const defaultRoom = createDefaultRoom(id);

  if (store.mode === "memory") {
    if (!store.rooms.has(id)) {
      store.rooms.set(id, defaultRoom);
    }

    return cloneRoom(store.rooms.get(id) ?? defaultRoom);
  }

  await store.collection.updateOne({ id }, { $setOnInsert: defaultRoom }, { upsert: true });
  const room = await store.collection.findOne({ id }, { projection: { _id: 0 } });
  return roomDetailsSchema.parse(room ?? defaultRoom);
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

export async function listRooms() {
  const store = await getRoomStore();
  await ensureRoom("private");

  if (store.mode === "memory") {
    return Array.from(store.rooms.values())
      .map((room) => cloneRoom(room))
      .sort((left, right) => right.updatedAt.localeCompare(left.updatedAt));
  }

  const rooms = await store.collection
    .find({}, { projection: { _id: 0 } })
    .sort({ updatedAt: -1 })
    .limit(60)
    .toArray();

  return rooms.map((room) => roomDetailsSchema.parse(room));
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
    store.rooms.set(id, room);
    return cloneRoom(room);
  }

  await store.collection.insertOne(room);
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
  }

  if ("volume" in payload) {
    set.volume = payload.volume;
  }

  if (store.mode === "memory") {
    const current = await ensureRoom(id);
    const nextRoom = roomDetailsSchema.parse({
      ...current,
      ...set,
      revision: current.revision + 1,
    });
    store.rooms.set(id, nextRoom);
    return cloneRoom(nextRoom);
  }

  await ensureRoom(id);
  const room = await store.collection.findOneAndUpdate(
    { id },
    {
      $set: set,
      $inc: { revision: 1 },
    },
    { returnDocument: "after", projection: { _id: 0 } }
  );

  return roomDetailsSchema.parse(room);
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
  };

  if (store.mode === "memory") {
    const current = await ensureRoom(id);
    const nextRoom = roomDetailsSchema.parse({
      ...current,
      messages: [...current.messages, message].slice(-100),
      revision: current.revision + 1,
      updatedAt: now,
      updatedByName: actor.name ?? "Someone",
      updatedByEmail: actor.email ?? null,
    });
    store.rooms.set(id, nextRoom);
    return cloneRoom(nextRoom);
  }

  await ensureRoom(id);
  const room = await store.collection.findOneAndUpdate(
    { id },
    {
      $push: { messages: { $each: [message], $slice: -100 } },
      $inc: { revision: 1 },
      $set: {
        updatedAt: now,
        updatedByName: actor.name ?? "Someone",
        updatedByEmail: actor.email ?? null,
      },
    },
    { returnDocument: "after", projection: { _id: 0 } }
  );

  return roomDetailsSchema.parse(room);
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
