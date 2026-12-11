import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { createHmac } from "node:crypto";
import { MongoClient, ObjectId, type Db } from "mongodb";
import { GYM_ID } from "@/server/identity";
import { MongoMemoryReplSet } from "mongodb-memory-server";

/**
 * These cases run a real Better Auth instance, with the real Mongo adapter, against a real
 * database. The configuration suites mock the library away, so they can prove what was asked for
 * but never that a password a user signed in with is the password the enrolment endpoint accepts.
 * That gap is exactly how "the 2FA screen rejects my valid password" reached a human being.
 */
const mongo = vi.hoisted(() => ({ client: null as unknown as MongoClient, db: null as unknown as Db }));

vi.mock("@/lib/mongodb", () => ({
  getMongoClient: () => mongo.client,
  getMongoDb: () => mongo.db,
  getDb: async () => mongo.db,
}));
vi.mock("@/lib/auth-email", () => ({
  isAuthEmailConfigured: () => false,
  sendAuthEmail: vi.fn(async () => undefined),
  trySendAuthEmail: vi.fn(async () => true),
}));

const BASE_URL = "http://127.0.0.1:4100";
const PASSWORD = "Lamar!Fitness 2026";
const SYMBOLS = "Tr0ub4dor& 3 x K!";
let counter = 0;

type AuthInstance = { handler: (request: Request) => Promise<Response> };

async function boot(mfaEnforcement: "true" | "false"): Promise<AuthInstance> {
  // Vitest runs with NODE_ENV=test, which is what keeps the production guards out of the way.
  process.env.BETTER_AUTH_SECRET = "integration-secret-at-least-32-characters-long";
  process.env.BETTER_AUTH_URL = BASE_URL;
  process.env.NEXT_PUBLIC_SITE_URL = BASE_URL;
  process.env.AUTH_MFA_ENFORCEMENT_ENABLED = mfaEnforcement;
  delete process.env.AUTH_EMAIL_VERIFICATION_ENABLED;
  delete process.env.TRUSTED_PROXY_CIDRS;
  delete process.env.TRUSTED_PROXY_HOPS;
  delete process.env.MONGODB_TRANSACTIONS_ENABLED;
  // getAuth() caches its instance per module, so a fresh module is the only way to re-read env.
  vi.resetModules();
  const { getAuth } = await import("@/lib/auth");
  return getAuth() as unknown as AuthInstance;
}

function cookieHeader(response: Response): string {
  return response.headers
    .getSetCookie()
    .map((entry) => entry.split(";")[0])
    .join("; ");
}

async function call(
  auth: AuthInstance,
  path: string,
  body: unknown,
  cookie?: string,
): Promise<{ status: number; json: Record<string, unknown> | null; cookie: string }> {
  const headers = new Headers({ "content-type": "application/json", origin: BASE_URL });
  if (cookie) headers.set("cookie", cookie);
  const response = await auth.handler(
    new Request(`${BASE_URL}/api/auth${path}`, { method: "POST", headers, body: JSON.stringify(body) }),
  );
  const json = (await response.json().catch(() => null)) as Record<string, unknown> | null;
  const issued = cookieHeader(response);
  return { status: response.status, json, cookie: issued || (cookie ?? "") };
}

async function signIn(email: string, password: string): Promise<{ auth: AuthInstance; cookie: string }> {
  const auth = await boot("true");
  const session = await call(auth, "/sign-in/email", { email, password });
  if (session.status !== 200) {
    throw new Error(`The sign-in that the regression cases depend on failed: ${session.status}`);
  }
  return { auth, cookie: session.cookie };
}

async function register(email: string, password: string): Promise<string> {
  const auth = await boot("true");
  const created = await call(auth, "/sign-up/email", {
    name: email.split("@")[0],
    email,
    password,
  });
  if (created.status !== 200) {
    throw new Error(`Account creation failed: ${created.status} ${JSON.stringify(created.json)}`);
  }
  return created.cookie;
}

function address(local: string): string {
  counter += 1;
  return `${local}.${counter}@lamar.test`;
}

/** The enrolment response carries the secret only inside the otpauth URI, base32-encoded. */
function secretFromUri(uri: unknown): string {
  expect(typeof uri).toBe("string");
  return new URL(String(uri)).searchParams.get("secret") ?? "";
}

const BASE32 = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";

function base32Decode(value: string): Buffer {
  let bits = 0;
  let accumulator = 0;
  const bytes: number[] = [];
  for (const character of value.toUpperCase().replace(/=+$/, "")) {
    const index = BASE32.indexOf(character);
    if (index === -1) throw new Error(`Not a base32 character: ${character}`);
    accumulator = (accumulator << 5) | index;
    bits += 5;
    if (bits >= 8) {
      bits -= 8;
      bytes.push((accumulator >> bits) & 0xff);
    }
  }
  return Buffer.from(bytes);
}

/** Mirrors the library's own HOTP: SHA-1 over an eight-byte big-endian counter, 30s window, 6 digits. */
function totpCode(base32Secret: string, at: number = Date.now()): string {
  const counter = Math.floor(at / 30_000);
  const input = Buffer.alloc(8);
  input.writeUInt32BE(Math.floor(counter / 2 ** 32), 0);
  input.writeUInt32BE(counter >>> 0, 4);
  const digest = createHmac("sha1", base32Decode(base32Secret)).update(input).digest();
  const offset = digest[digest.length - 1] & 0x0f;
  const value =
    ((digest[offset] & 0x7f) << 24 |
      (digest[offset + 1] & 0xff) << 16 |
      (digest[offset + 2] & 0xff) << 8 |
      (digest[offset + 3] & 0xff)) %
    1_000_000;
  return String(value).padStart(6, "0");
}

async function enrolmentCount(email: string): Promise<number> {
  const user = await mongo.db.collection<{ _id: ObjectId }>("user").findOne({ email });
  if (!user) throw new Error(`The test account ${email} was never created.`);
  return await mongo.db.collection("twoFactor").countDocuments({ userId: user._id });
}

beforeAll(async () => {
  const replSet = await MongoMemoryReplSet.create({
    replSet: { count: 1, storageEngine: "wiredTiger" },
    instanceOpts: [{ args: ["--oplogSize", "64"] }],
  });
  mongo.client = await MongoClient.connect(replSet.getUri());
  mongo.db = mongo.client.db(`two-factor-${Date.now()}`);
  (globalThis as { __replSet?: MongoMemoryReplSet }).__replSet = replSet;
}, 240_000);

afterAll(async () => {
  await mongo.client?.close();
  await (globalThis as { __replSet?: MongoMemoryReplSet }).__replSet?.stop();
}, 120_000);

describe("the password that opened the session is the password enrolment accepts", () => {
  it("signs in and starts authenticator setup with the same credentials", async () => {
    const email = address("owner");
    await register(email, PASSWORD);
    const { auth, cookie } = await signIn(email, PASSWORD);

    const enabled = await call(auth, "/two-factor/enable", { password: PASSWORD, method: "totp" }, cookie);

    expect(enabled.status).toBe(200);
    expect(enabled.json).toMatchObject({ method: "totp" });
    expect(String(enabled.json?.totpURI)).toContain("otpauth://totp/");
    expect(Array.isArray(enabled.json?.backupCodes)).toBe(true);

    const user = await mongo.db.collection("user").findOne({ email });
    expect(user?.twoFactorEnabled).not.toBe(true);
  });

  it("lets an administrator enrol with the password that signed them in", async () => {
    // The reported symptom was an administrator needing a fresh account or a
    // password reset to get a second factor. Neither is required here.
    const email = address("admin");
    await register(email, PASSWORD);
    const user = await mongo.db.collection("user").findOne({ email });
    await mongo.db.collection("roleAssignments").updateOne(
      { gymId: GYM_ID, userId: String(user?._id) },
      { $set: { role: "Administrator" }, $setOnInsert: { gymId: GYM_ID, userId: String(user?._id) } },
      { upsert: true },
    );
    const { auth, cookie } = await signIn(email, PASSWORD);

    const enabled = await call(auth, "/two-factor/enable", { password: PASSWORD, method: "totp" }, cookie);

    expect(enabled.status).toBe(200);
    expect(enabled.json?.message ?? JSON.stringify(enabled.json)).not.toMatch(/password/i);
    const role = await mongo.db.collection("roleAssignments").findOne({ userId: String(user?._id) });
    expect(role?.role).toBe("Administrator");
  });

  it("refuses a different password and enrols nothing", async () => {
    const email = address("wrong");
    await register(email, PASSWORD);
    const { auth, cookie } = await signIn(email, PASSWORD);

    const attempt = await call(auth, "/two-factor/enable", { password: "An0ther!password", method: "totp" }, cookie);

    expect(attempt.status).toBe(400);
    expect(attempt.json).toMatchObject({ code: "INVALID_PASSWORD" });
    expect(await enrolmentCount(email)).toBe(0);
  });

  it("refuses an empty password", async () => {
    const email = address("blank");
    await register(email, PASSWORD);
    const { auth, cookie } = await signIn(email, PASSWORD);

    const attempt = await call(auth, "/two-factor/enable", { password: "", method: "totp" }, cookie);

    expect(attempt.status).toBe(400);
    expect(attempt.json).toMatchObject({ code: "INVALID_PASSWORD" });
  });

  it("refuses the password belonging to a different account", async () => {
    const email = address("mine");
    const other = address("theirs");
    await register(email, PASSWORD);
    await register(other, SYMBOLS);
    const { auth, cookie } = await signIn(email, PASSWORD);

    const attempt = await call(auth, "/two-factor/enable", { password: SYMBOLS, method: "totp" }, cookie);

    expect(attempt.status).toBe(400);
    expect(attempt.json).toMatchObject({ code: "INVALID_PASSWORD" });
  });

  it("accepts a password holding spaces and symbols", async () => {
    const email = address("spaces");
    await register(email, SYMBOLS);
    const { auth, cookie } = await signIn(email, SYMBOLS);

    const attempt = await call(auth, "/two-factor/enable", { password: SYMBOLS, method: "totp" }, cookie);

    expect(attempt.status).toBe(200);
  });

  it("refuses an unauthenticated request", async () => {
    const auth = await boot("true");
    const attempt = await call(auth, "/two-factor/enable", { password: PASSWORD, method: "totp" });

    expect([401, 403]).toContain(attempt.status);
  });

  it("enrols the session account and ignores a user id in the body", async () => {
    const email = address("self");
    const victim = address("victim");
    await register(email, PASSWORD);
    const victimCookie = await register(victim, PASSWORD);
    const victimId = String((await mongo.db.collection("user").findOne({ email: victim }))?._id);
    const { auth, cookie } = await signIn(email, PASSWORD);

    const attempt = await call(
      auth,
      "/two-factor/enable",
      { password: PASSWORD, method: "totp", userId: victimId },
      cookie,
    );

    expect(attempt.status).toBe(200);
    expect(await mongo.db.collection("twoFactor").countDocuments({ userId: new ObjectId(victimId) })).toBe(0);
    expect(victimCookie).toBeTruthy();
  });

  it("keeps two-factor switched off when the authenticator code is wrong", async () => {
    const email = address("badcode");
    await register(email, PASSWORD);
    const { auth, cookie } = await signIn(email, PASSWORD);
    const enabled = await call(auth, "/two-factor/enable", { password: PASSWORD, method: "totp" }, cookie);
    expect(enabled.status).toBe(200);

    const verified = await call(
      auth,
      "/two-factor/verify-totp",
      { code: "000000" },
      enabled.cookie,
    );

    expect(verified.status).toBe(401);
    expect(verified.json).toMatchObject({ code: "INVALID_CODE" });
    const user = await mongo.db.collection("user").findOne({ email });
    expect(user?.twoFactorEnabled).not.toBe(true);
  });

  it("switches two-factor on only after the authenticator code is confirmed", async () => {
    const email = address("goodcode");
    await register(email, PASSWORD);
    const { auth, cookie } = await signIn(email, PASSWORD);
    const enabled = await call(auth, "/two-factor/enable", { password: PASSWORD, method: "totp" }, cookie);
    expect(enabled.status).toBe(200);

    const verified = await call(
      auth,
      "/two-factor/verify-totp",
      { code: totpCode(secretFromUri(enabled.json?.totpURI)) },
      enabled.cookie,
    );

    expect(verified.status).toBe(200);
    const user = await mongo.db.collection("user").findOne({ email });
    expect(user?.twoFactorEnabled).toBe(true);
    const row = await mongo.db
      .collection<{ verified?: boolean }>("twoFactor")
      .findOne({ userId: new ObjectId(String(user?._id)) });
    expect(row?.verified).toBe(true);
  });

  it("refuses enrolment for an account that has no password of its own", async () => {
    const email = address("google");
    const cookie = await register(email, PASSWORD);
    const auth = await boot("true");
    const user = await mongo.db.collection("user").findOne({ email });
    await mongo.db
      .collection("account")
      .deleteMany({ userId: new ObjectId(String(user?._id)), providerId: "credential" });

    const attempt = await call(auth, "/two-factor/enable", { password: PASSWORD, method: "totp" }, cookie);

    expect(attempt.status).toBe(400);
    expect(attempt.json).toMatchObject({ code: "INVALID_PASSWORD" });
    expect(
      await mongo.db.collection("twoFactor").countDocuments({ userId: new ObjectId(String(user?._id)) }),
    ).toBe(0);
  });

  it("names the real reason when a confirmed authenticator is already enrolled", async () => {
    const email = address("twice");
    await register(email, PASSWORD);
    const { auth, cookie } = await signIn(email, PASSWORD);
    const first = await call(auth, "/two-factor/enable", { password: PASSWORD, method: "totp" }, cookie);
    expect(first.status).toBe(200);
    const confirmed = await call(
      auth,
      "/two-factor/verify-totp",
      { code: totpCode(secretFromUri(first.json?.totpURI)) },
      first.cookie,
    );
    expect(confirmed.status).toBe(200);

    // Confirming the code rotates the session token, so the enrolment is retried
    // with the cookie the browser would be holding afterwards.
    const again = await call(auth, "/two-factor/enable", { password: PASSWORD, method: "totp" }, confirmed.cookie);

    // A pending enrolment is replaced rather than refused, so the case that matters
    // is the one a locked-out account is actually in: a verified authenticator.
    expect(again.status).toBe(400);
    expect(again.json).toMatchObject({ code: "TOTP_ALREADY_ENABLED" });
  });
});

describe("enrolment availability", () => {
  it("serves the enrolment endpoint even where a second factor is not mandatory", async () => {
    const email = address("optional");
    await register(email, PASSWORD);
    const auth = await boot("false");
    const session = await call(auth, "/sign-in/email", { email, password: PASSWORD });
    expect(session.status).toBe(200);

    const attempt = await call(
      auth,
      "/two-factor/enable",
      { password: PASSWORD, method: "totp" },
      session.cookie,
    );

    expect(attempt.status).toBe(200);
    expect(attempt.json).toMatchObject({ method: "totp" });
  });
});
