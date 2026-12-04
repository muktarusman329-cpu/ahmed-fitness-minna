import { mkdir } from "node:fs/promises";
import path from "node:path";
import { MongoMemoryReplSet } from "mongodb-memory-server";

const PORT = Number(process.env.DEMO_DB_PORT ?? 27018);
const DB_PATH = path.join(process.cwd(), ".demo-data", "db");
const REPLICA_SET = "rs0";

async function main() {
  if (process.env.NODE_ENV === "production") {
    throw new Error("The demo database launcher refuses to run with NODE_ENV=production.");
  }

  await mkdir(DB_PATH, { recursive: true });

  const replSet = await MongoMemoryReplSet.create({
    replSet: {
      count: 1,
      name: REPLICA_SET,
      storageEngine: "wiredTiger",
      dbName: "ahmed_fitness_demo",
    },
    instanceOpts: [
      {
        port: PORT,
        dbPath: DB_PATH,
        storageEngine: "wiredTiger",
      },
    ],
  });

  const uri = replSet.getUri("ahmed_fitness_demo");
  console.info("Demo MongoDB replica set is running.");
  console.info(`  MONGODB_URI=${uri}`);
  console.info(`  MONGODB_DB=ahmed_fitness_demo`);
  console.info(`  Data directory: ${DB_PATH}`);
  console.info("Press Ctrl+C to stop. Data is kept for the next run.");

  async function shutdown(signal: string) {
    console.info(`\nStopping demo database (${signal})…`);
    try {
      await replSet.stop({ doCleanup: false, force: true });
    } finally {
      process.exit(0);
    }
  }

  process.on("SIGINT", () => void shutdown("SIGINT"));
  process.on("SIGTERM", () => void shutdown("SIGTERM"));
}

main().catch((error: unknown) => {
  console.error(
    "Demo database failed to start:",
    error instanceof Error ? error.message : "Unknown error",
  );
  process.exitCode = 1;
});
