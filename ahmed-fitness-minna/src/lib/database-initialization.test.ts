import { describe, expect, it, vi } from "vitest";
import type { Db } from "mongodb";
import {
  DATABASE_COLLECTIONS,
  DATABASE_INDEX_INVENTORY,
  initializeDatabase,
} from "@/lib/database-initialization";

function createDatabaseMock() {
  const collections = new Map<string, { name: string; type: string }>([
    ["waitlist", { name: "waitlist", type: "collection" }],
  ]);
  const indexes = new Map<string, Map<string, Record<string, unknown>>>();
  const createdCollectionNames: string[] = [];
  const createdIndexNames: string[] = [];
  const db = {
    listCollections: vi.fn((filter?: { name?: string }) => ({
      toArray: async () =>
        [...collections.values()].filter(
          (collection) => !filter?.name || collection.name === filter.name,
        ),
    })),
    createCollection: vi.fn(async (name: string) => {
      collections.set(name, { name, type: "collection" });
      createdCollectionNames.push(name);
      return {};
    }),
    collection: vi.fn((name: string) => ({
      createIndex: vi.fn(async (keys: unknown, options?: Record<string, unknown>) => {
        const indexName =
          typeof options?.name === "string"
            ? options.name
            : Object.entries(keys as Record<string, unknown>)
                .map(([field, direction]) => `${field}_${direction}`)
                .join("_");
        const collectionIndexes = indexes.get(name) ?? new Map();
        collectionIndexes.set(indexName, {
          name: indexName,
          key: keys,
          ...options,
        });
        indexes.set(name, collectionIndexes);
        createdIndexNames.push(`${name}:${indexName}`);
        return indexName;
      }),
      listIndexes: vi.fn(() => ({
        toArray: async () => [
          { name: "_id_", key: { _id: 1 }, unique: true },
          ...[...(indexes.get(name)?.values() ?? [])],
        ],
      })),
    })),
  } as unknown as Db;

  return { db, collections, createdCollectionNames, createdIndexNames };
}

describe("database initialization", () => {
  it("creates required namespaces and indexes without touching existing collections on rerun", async () => {
    const { db, collections, createdCollectionNames, createdIndexNames } = createDatabaseMock();
    const first = await initializeDatabase(db);
    const second = await initializeDatabase(db);
    const expectedIndexCount = Object.values(DATABASE_INDEX_INVENTORY).reduce(
      (count, indexes) => count + indexes.length,
      0,
    );

    expect(first.createdCollections).toEqual([...DATABASE_COLLECTIONS]);
    expect(second.createdCollections).toEqual([]);
    expect(second.existingCollections).toEqual([...DATABASE_COLLECTIONS]);
    expect(createdCollectionNames).toEqual([...DATABASE_COLLECTIONS]);
    expect(first.indexesVerified).toBe(expectedIndexCount);
    expect(second.indexesVerified).toBe(expectedIndexCount);
    expect(createdIndexNames).toHaveLength(expectedIndexCount);
    expect(collections.has("waitlist")).toBe(true);
  });

  it("fails when a required namespace is not a collection", async () => {
    const { db } = createDatabaseMock();
    const listCollections = db.listCollections as unknown as ReturnType<typeof vi.fn>;
    listCollections.mockImplementation((filter?: { name?: string }) => ({
      toArray: async () =>
        [
          { name: "user", type: "view" },
          ...[...DATABASE_COLLECTIONS]
            .filter((name) => name !== "user")
            .map((name) => ({ name, type: "collection" })),
          { name: "waitlist", type: "collection" },
        ].filter((collection) => !filter?.name || collection.name === filter.name),
    }));

    await expect(initializeDatabase(db)).rejects.toThrow(
      'Required MongoDB namespace "user" exists as a view, not a collection.',
    );
  });
});
