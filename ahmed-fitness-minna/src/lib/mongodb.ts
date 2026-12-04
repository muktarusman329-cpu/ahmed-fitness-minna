import { MongoClient, type ClientSession, type Db, type ObjectId } from "mongodb";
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

const transactionSupport = new WeakMap<Db, Promise<void>>();

export function assertTransactionSupport(db: Db): Promise<void> {
  const existing = transactionSupport.get(db);
  if (existing) return existing;
  const check = db
    .admin()
    .command({ hello: 1 })
    .then((info: { setName?: unknown }) => {
      if (typeof info.setName !== "string" || !info.setName) {
        throw new Error(
          "MongoDB transactions require a replica set. Point MONGODB_URI at Atlas or a local replica set; see docs/mongodb-setup.md.",
        );
      }
    })
    .catch((error: unknown) => {
      transactionSupport.delete(db);
      throw error;
    });
  transactionSupport.set(db, check);
  return check;
}

// All money-path writes go through one transaction; there is no
// non-transactional fallback, so a standalone MongoDB fails loudly here.
export async function withDatabaseTransaction<T>(
  db: Db,
  operation: (session: ClientSession) => Promise<T>,
): Promise<T> {
  await assertTransactionSupport(db);
  const session = db.client.startSession();
  try {
    return await session.withTransaction(async () => operation(session), {
      readConcern: { level: "snapshot" },
      writeConcern: { w: "majority" },
    });
  } finally {
    await session.endSession();
  }
}

export type LeadEntry = {
  _id?: ObjectId;
  name: string;
  phone: string;
  email?: string;
  interest: string;
  message?: string;
  dedupeKey?: string;
  createdAt: Date;
};

export async function getLeadsCollection() {
  const db = await getDb();
  const col = db.collection<LeadEntry>("leads");
  await ensureDatabaseIndexGroup(db, "leads");
  return col;
}
