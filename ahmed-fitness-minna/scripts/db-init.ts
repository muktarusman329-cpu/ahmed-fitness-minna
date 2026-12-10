import { loadEnvConfig } from "@next/env";
import { getDb, getMongoClient } from "../src/lib/mongodb";
import { initializeDatabase } from "../src/lib/database-initialization";

loadEnvConfig(process.cwd());

async function main(): Promise<void> {
  let client: ReturnType<typeof getMongoClient> | undefined;
  try {
    client = getMongoClient();
    const db = await getDb();
    const result = await initializeDatabase(db);
    console.info(
      `Database "${db.databaseName}" initialized: ` +
        `${result.createdCollections.length} collections created, ` +
        `${result.existingCollections.length} preserved, ` +
        `${result.indexesVerified} indexes verified.`,
    );
    if (result.createdCollections.length > 0) {
      console.info(`Created: ${result.createdCollections.join(", ")}`);
    }
  } catch (error) {
    const message =
      error instanceof Error
        ? error.message.replace(/mongodb(?:\+srv)?:\/\/\S+/gi, "[redacted MongoDB URI]")
        : "Unknown error";
    console.error(`Database initialization failed: ${message}`);
    process.exitCode = 1;
  } finally {
    if (client) {
      try {
        await client.close();
      } catch (error) {
        console.error(
          "Database connection cleanup failed:",
          error instanceof Error ? error.name : "UnknownError",
        );
        process.exitCode = 1;
      }
    }
  }
}

void main();
