/**
 * One-time operator recovery for a staff account that can no longer produce a
 * working authenticator code.
 *
 *   npm run auth:recover-2fa -- --email owner@example.com
 *   npm run auth:recover-2fa -- --email owner@example.com --confirm owner@example.com [--revoke-sessions]
 *
 * The first form reads and plans only. Nothing is written without --confirm
 * carrying the identical address, so the person running it has to state the
 * account they are destroying an enrolment for. No secret, code, hash or token
 * is ever printed; the backup file holds the encrypted enrolment so it can be
 * restored, and nothing else.
 */
import { loadEnvConfig } from "@next/env";
import { mkdirSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";

loadEnvConfig(process.cwd());

let closeMongoClient: (() => Promise<void>) | undefined;

function readFlags(argv: string[]): {
  email: string | null;
  confirm: string | null;
  revokeSessions: boolean;
} {
  const valueAfter = (flag: string): string | null => {
    const index = argv.indexOf(flag);
    if (index === -1) return null;
    const value = argv[index + 1]?.trim();
    return value && !value.startsWith("--") ? value : null;
  };
  return {
    email: valueAfter("--email"),
    confirm: valueAfter("--confirm"),
    revokeSessions: argv.includes("--revoke-sessions"),
  };
}

function safeFileName(email: string): string {
  return email.replace(/[^a-z0-9._-]/gi, "_");
}

async function main(): Promise<void> {
  const { email, confirm, revokeSessions } = readFlags(process.argv.slice(2));
  if (!email) {
    throw new Error("Pass the account to recover: --email owner@example.com");
  }

  const [{ getMongoClient, getDb }, recovery] = await Promise.all([
    import("../src/lib/mongodb"),
    import("../src/server/two-factor-recovery"),
  ]);
  closeMongoClient = async () => {
    await getMongoClient().close();
  };
  const db = await getDb();

  const inspection = await recovery.inspectTwoFactorRecovery(db, email);
  if (inspection.kind === "refused") {
    console.error(`Recovery refused (${inspection.code}): ${inspection.message}`);
    process.exitCode = 1;
    return;
  }

  const subject = inspection.subject;
  console.info("=== LAMAR FITNESS — 2FA recovery preview ===");
  console.info(`account          : ${subject.email}`);
  console.info(`user id          : ${subject.userId}`);
  console.info(`role             : ${subject.role}`);
  console.info(`twoFactorEnabled : ${subject.twoFactorEnabled}`);
  console.info(`enrolment row    : ${subject.enrolmentId ? "present" : "absent"}`);
  console.info(`enrolment verified: ${subject.enrolmentVerified}`);
  console.info(
    `secret readable with this environment's key: ${subject.enrolmentReadable}`,
  );
  console.info(`failed attempts  : ${subject.failedAttempts}`);
  console.info(
    `locked until     : ${subject.lockedUntil ? subject.lockedUntil.toISOString() : "not locked"}`,
  );

  if (subject.enrolmentReadable) {
    console.error(
      [
        "This environment can still decrypt the stored authenticator secret, so the",
        "enrolment is not broken here — signing in on this environment should work.",
        "Resetting anyway would re-encrypt the new enrolment with THIS key and lock",
        "out every other environment that shares the database. Make the deployment",
        "and this machine use one BETTER_AUTH_SECRET for one database, or run this",
        "recovery in the environment you intend to sign in from afterwards.",
      ].join(" "),
    );
    process.exitCode = 1;
    return;
  }

  if (!confirm || confirm.trim().toLowerCase() !== subject.email) {
    console.info("");
    console.info(
      `Dry run only. To clear this account's authenticator enrolment${revokeSessions ? " and sessions" : ""}, re-run with:`,
    );
    console.info(`  --confirm ${subject.email}`);
    return;
  }

  const result = await recovery.resetTwoFactorEnrollment(db, subject, { revokeSessions });

  const directory = resolve(process.cwd(), ".recovery");
  mkdirSync(directory, { recursive: true, mode: 0o700 });
  const file = join(directory, `${safeFileName(subject.email)}-${result.requestId}.json`);
  writeFileSync(file, JSON.stringify(result.backup, null, 2), { mode: 0o600 });

  console.info("");
  console.info("Recovery applied.");
  console.info(`enrolments deleted : ${result.deletedEnrolments}`);
  console.info(`flag cleared       : ${result.flagCleared}`);
  console.info(`sessions revoked   : ${result.revokedSessions}`);
  console.info(`audit request id   : ${result.requestId}`);
  console.info(`backup written to  : ${file}`);
  console.info("");
  console.info("Next, in the browser you will use from now on:");
  console.info("  1. Sign in at /login with the existing password.");
  console.info("  2. You will land on /admin/security — the authenticator gate.");
  console.info("  3. Set up authenticator, scan the QR, and confirm a live code.");
  console.info("  4. Save the ten backup codes this time; they are shown once.");
  console.info("  5. Sign out, sign back in, and check a code is demanded again.");
  console.info(`  6. Delete ${file} once the new enrolment works.`);
}

main()
  .catch((error: unknown) => {
    console.error("2FA recovery failed:", error instanceof Error ? error.name : "UnknownError");
    process.exitCode = 1;
  })
  .finally(async () => {
    if (!closeMongoClient) return;
    try {
      await closeMongoClient();
    } catch (error) {
      console.error(
        "Could not close MongoDB connection:",
        error instanceof Error ? error.name : "UnknownError",
      );
      process.exitCode = 1;
    }
  });
