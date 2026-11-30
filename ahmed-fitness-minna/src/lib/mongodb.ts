import { MongoClient, type Db } from "mongodb";

declare global {
  var _gymMongoClientPromise: Promise<MongoClient> | undefined;
  var _leadIndexPromise: Promise<void> | undefined;
}

function getClientPromise(): Promise<MongoClient> {
  const uri = process.env.MONGODB_URI;
  if (!uri) {
    throw new Error("MONGODB_URI is not set. Copy .env.example to .env.local and fill it in.");
  }
  if (!global._gymMongoClientPromise) {
    global._gymMongoClientPromise = new MongoClient(uri, {
      serverSelectionTimeoutMS: 5000,
    }).connect();
  }
  return global._gymMongoClientPromise;
}

export async function getDb(): Promise<Db> {
  const client = await getClientPromise();
  return client.db(process.env.MONGODB_DB ?? "gym_template");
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
  if (!global._leadIndexPromise) {
    global._leadIndexPromise = col
      .createIndex({ phone: 1, interest: 1, createdAt: -1 })
      .then(() => undefined)
      .catch((error) => {
        global._leadIndexPromise = undefined;
        throw error;
      });
  }
  await global._leadIndexPromise;
  return col;
}
