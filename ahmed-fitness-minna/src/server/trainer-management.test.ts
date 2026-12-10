import { describe, expect, it, vi } from "vitest";
import type { Db, Document } from "mongodb";
import type { AuthActor } from "@/lib/authorization";
import { getTrainerAssignments } from "./trainer-management";

vi.mock("@/server/member-management", () => ({
  ensurePeopleIndexes: vi.fn(),
}));

function createActor(permissions: AuthActor["permissions"]): AuthActor {
  return {
    userId: "admin-1",
    name: "Admin",
    email: "admin@example.test",
    role: "Administrator",
    permissions,
    twoFactorEnabled: true,
  };
}

function createDb(candidatePipelines: Document[][]): Db {
  return {
    collection: (name: string) => {
      if (name !== "roleAssignments") {
        return {
          findOne: vi.fn(),
          aggregate: vi.fn(() => ({ toArray: vi.fn(async () => []) })),
        };
      }
      return {
        findOne: vi.fn(async () => ({ userId: "trainer-1", role: "Trainer" })),
        aggregate: vi.fn((pipeline: Document[]) => {
          candidatePipelines.push(pipeline);
          return { toArray: vi.fn(async () => []) };
        }),
      };
    },
  } as unknown as Db;
}

function searchMatch(pipeline: Document[]): Document | undefined {
  return pipeline.find(
    (stage) =>
      typeof stage.$match === "object" &&
      stage.$match !== null &&
      "$or" in (stage.$match as Record<string, unknown>),
  );
}

describe("trainer assignment candidate search", () => {
  it("does not match on member email without members:private:read", async () => {
    const pipelines: Document[][] = [];
    await getTrainerAssignments(
      createActor(["assignments:manage", "members:read"]),
      "trainer-1",
      "member@example.test",
      createDb(pipelines),
    );

    const match = searchMatch(pipelines[0]);
    expect(JSON.stringify(match)).not.toContain("authUser.email");
    expect(JSON.stringify(match)).toContain("authUser.name");
    expect(JSON.stringify(match)).toContain("profile.memberNumber");
  });

  it("allows email matching when the actor can read private member fields", async () => {
    const pipelines: Document[][] = [];
    await getTrainerAssignments(
      createActor(["assignments:manage", "members:read", "members:private:read"]),
      "trainer-1",
      "member@example.test",
      createDb(pipelines),
    );

    const match = searchMatch(pipelines[0]);
    expect(JSON.stringify(match)).toContain("authUser.email");
  });

  it("never returns email addresses in candidate results", async () => {
    const pipelines: Document[][] = [];
    await getTrainerAssignments(
      createActor(["assignments:manage", "members:read", "members:private:read"]),
      "trainer-1",
      "",
      createDb(pipelines),
    );

    const project = pipelines[0].at(-1) as { $project: Record<string, unknown> };
    expect(Object.keys(project.$project)).toEqual([
      "_id",
      "userId",
      "memberNumber",
      "fullName",
    ]);
  });
});
