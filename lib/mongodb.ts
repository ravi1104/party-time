import { MongoClient, type Db } from "mongodb";

const mongoDbName = process.env.MONGODB_DB ?? "partytime";

declare global {
  // keep a global client promise to reuse during development
  var __partyTimeMongoClientPromise: Promise<MongoClient> | undefined;
}

let clientPromise: Promise<MongoClient> | null = null;

function getClientPromise() {
  if (clientPromise) {
    return clientPromise;
  }

  const mongoUri = process.env.MONGODB_URI;

  if (!mongoUri) {
    throw new Error("Missing MONGODB_URI in the environment.");
  }

  if (process.env.NODE_ENV === "development") {
    if (!global.__partyTimeMongoClientPromise) {
      const client = new MongoClient(mongoUri);
      global.__partyTimeMongoClientPromise = client.connect();
    }

    clientPromise = global.__partyTimeMongoClientPromise;
    return clientPromise;
  }

  const client = new MongoClient(mongoUri);
  clientPromise = client.connect();
  return clientPromise;
}

export async function getMongoDb(): Promise<Db> {
  const client = await getClientPromise();
  return client.db(mongoDbName);
}
