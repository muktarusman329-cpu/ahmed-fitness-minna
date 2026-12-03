import { MongoClient, type Db } from "mongodb";
import { ensureDatabaseIndexGroup } from "@/lib/database-initialization";

declare global {
  var _gymMongoClient: MongoClient | undefined;
  var _gymMongoClientPromise: Promise<MongoClient> | undefined;
}

export function getMongoClient(): MongoClient {
  const uri = process.env.MONGODB_URI;
  if (!uri) {
    throw new Error("MONGODB_URI is not set. Copy .env.example to .env.local and fill it in.");
  }
  if (!global._gymMongoClient) {
    global._gymMongoClient = new MongoClient(uri, {
      serverSelectionTimeoutMS: 5000,
    });
  }
  return global._gymMongoClient;
}

function getClientPromise(): Promise<MongoClient> {
  if (!global._gymMongoClientPromise) {
    global._gymMongoClientPromise = getMongoClient()
      .connect()
      .catch((error: unknown) => {
        global._gymMongoClientPromise = undefined;
        throw error;
      });
  }
  return global._gymMongoClientPromise;
}

export function getMongoDb(): Db {
  return getMongoClient().db(process.env.MONGODB_DB ?? "ahmed_fitness");
}

export async function getDb(): Promise<Db> {
  await getClientPromise();
  return getMongoDb();
}

export type LeadEntry = {
  name: string;
  phone: string;
  email?: string;
  interest: string;
  message?: string;
  createdAt: Date;
};

export async function getLeadsCollection() {
  const db = await getDb();
  const col = db.collection<LeadEntry>("leads");
  await ensureDatabaseIndexGroup(db, "leads");
  return col;
}
