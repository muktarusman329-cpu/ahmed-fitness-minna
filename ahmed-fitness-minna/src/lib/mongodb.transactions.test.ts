import { describe, expect, it, vi } from "vitest";
import type { Db } from "mongodb";
import { assertTransactionSupport, withDatabaseTransaction } from "@/lib/mongodb";

function standaloneDb(): Db {
  return {
    admin: () => ({ command: async () => ({ ok: 1 }) }),
  } as unknown as Db;
}

describe("transaction support", () => {
  it("rejects a deployment that is not a replica set with a clear message", async () => {
    await expect(assertTransactionSupport(standaloneDb())).rejects.toThrow(/replica set/i);
    await expect(assertTransactionSupport(standaloneDb())).rejects.toThrow(/MONGODB_URI/);
  });

  it("refuses to run a transaction on a standalone deployment", async () => {
    const operation = vi.fn();
    await expect(withDatabaseTransaction(standaloneDb(), operation)).rejects.toThrow(/replica set/i);
    expect(operation).not.toHaveBeenCalled();
  });
});
