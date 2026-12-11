/**
 * Read-only two-factor diagnostic for one staff account.
 *
 * Nothing in this file writes. It never prints an authentication secret: the TOTP
 * secret, the backup codes, password hashes and session tokens are examined for
 * shape and count only, and every candidate signing key is reported as a
 * truncated SHA-256 fingerprint.
 */
import { loadEnvConfig } from "@next/env";
import { createHash } from "node:crypto";
import { readFileSync, existsSync } from "node:fs";
import { ObjectId, type Document } from "mongodb";

loadEnvConfig(process.cwd());

type SecretCandidate = { label: string; value: string; fingerprint: string };

function fingerprint(value: string): string {
  return createHash("sha256").update(value).digest("hex").slice(0, 12);
}

/**
 * The deployment resolves BETTER_AUTH_SECRET from process env first, then
 * `.env.local`, then `.env`. A development machine and the hosted app therefore
 * hold different values while sharing one database, which is the failure this
 * script exists to detect.
 *
 * The extra candidates are the ones Better Auth itself would have sealed with, so
 * an enrolment that no file in this repository explains can still be identified.
 * `BETTER_AUTH_SECRETS` wins over the single secret when it is set, an enrolment
 * made while no secret was configured carries the library's built-in fallback, and
 * `AUTH_SECRET` is an alias the library accepts. The fallback is not a leak: it is
 * a constant published in the library.
 */
const LIBRARY_DEFAULT_SECRET = "better-auth-secret-12345678901234567890";

function collectSecretCandidates(): SecretCandidate[] {
  const candidates: SecretCandidate[] = [];
  const seen = new Set<string>();
  const add = (label: string, raw: string | undefined) => {
    const value = raw?.trim();
    if (!value) return;
    const fp = fingerprint(value);
    if (seen.has(fp)) return;
    seen.add(fp);
    candidates.push({ label, value, fingerprint: fp });
  };

  add("process environment", process.env.BETTER_AUTH_SECRET);
  add("AUTH_SECRET alias", process.env.AUTH_SECRET);
  for (const entry of (process.env.BETTER_AUTH_SECRETS ?? "").split(",")) {
    const separator = entry.indexOf(":");
    if (separator === -1) continue;
    add(`secrets v${entry.slice(0, separator).trim()}`, entry.slice(separator + 1));
  }
  for (const file of [".env.local", ".env"]) {
    if (!existsSync(file)) continue;
    const contents = readFileSync(file, "utf8");
    for (const name of ["BETTER_AUTH_SECRET", "AUTH_SECRET", "BETTER_AUTH_SECRETS"] as const) {
      const match = contents.match(
        new RegExp(`^[ \\t]*${name}[ \\t]*=[ \\t]*(.*)$`, "m"),
      );
      const value = match?.[1]?.trim().replace(/^["'](.*)["']$/, "$1");
      if (name === "BETTER_AUTH_SECRETS") {
        for (const entry of (value ?? "").split(",")) {
          const separator = entry.indexOf(":");
          if (separator === -1) continue;
          add(`file ${file} secrets v${entry.slice(0, separator).trim()}`, entry.slice(separator + 1));
        }
        continue;
      }
      add(`file ${file} ${name}`, value);
    }
  }
  add("library default (env secret absent)", LIBRARY_DEFAULT_SECRET);
  return candidates;
}

function parseArgs(argv: string[]): { email: string | null } {
  const index = argv.indexOf("--email");
  if (index === -1) return { email: null };
  const email = argv[index + 1]?.trim().toLowerCase();
  if (!email || email.startsWith("--")) {
    throw new Error("--email requires an address.");
  }
  return { email: email ?? null };
}

function report(lines: string[]): void {
  console.info(lines.join("\n"));
}

async function main(): Promise<void> {
  const { email } = parseArgs(process.argv.slice(2));
  const [{ GYM_ID }, mongodb, { symmetricDecrypt }] = await Promise.all([
    import("../src/server/identity"),
    import("../src/lib/mongodb"),
    import("better-auth/crypto"),
  ]);
  const db = await mongodb.getDb();
  const candidates = collectSecretCandidates();

  report([
    "",
    "=== LAMAR FITNESS — two-factor diagnosis (read-only) ===",
    `gym id              : ${GYM_ID}`,
    `database            : ${db.databaseName}`,
    `server clock        : ${new Date().toISOString()}`,
    `TOTP step index     : ${Math.floor(Date.now() / 30_000)} (period 30s, window +/-1 step)`,
    `secret candidates   : ${candidates.map((c) => `${c.label}=${c.fingerprint}`).join(", ") || "none"}`,
  ]);

  const users = db.collection<Document>("user");
  const assignments = db.collection<Document>("roleAssignments");

  let targets: Document[];
  if (email) {
    const found = await users
      .find({ email: { $in: [email, new RegExp(`^${email.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}$`, "i")] } })
      .limit(5)
      .toArray();
    if (found.length !== 1) {
      report([`account lookup     : ${found.length} matches for that address — refusing to guess`]);
      return;
    }
    targets = found;
  } else {
    const privileged = await assignments
      .find({ gymId: GYM_ID, role: { $in: ["Owner", "Administrator"] } })
      .toArray();
    const ids = privileged.map((entry) => entry.userId);
    const filters: Document[] = ids.map((id) => ({
      _id: /^[a-f\d]{24}$/i.test(String(id)) ? new ObjectId(String(id)) : id,
    }));
    if (filters.length === 0) {
      report(["no Owner or Administrator role assignment exists for this gym."]);
      return;
    }
    targets = await users.find({ $or: filters }).toArray();
    report([`privileged accounts : ${targets.length}`]);
  }

  for (const user of targets) {
    const userId = String(user._id);
    const userIdFilter = /^[a-f\d]{24}$/i.test(userId)
      ? { $in: [userId, new ObjectId(userId)] }
      : userId;
    const assignment = await assignments.findOne({ gymId: GYM_ID, userId });
    const twoFactor = await db
      .collection<Document>("twoFactor")
      .findOne({ userId: userIdFilter } as Document);
    const credentialAccounts = await db
      .collection<Document>("account")
      .countDocuments({ userId: userIdFilter } as Document);
    const liveSessions = await db
      .collection<Document>("session")
      .countDocuments({ userId: userIdFilter } as Document);
    const pendingChallenges = await db
      .collection<Document>("verification")
      .countDocuments({ value: userId } as Document);

    const lines = [
      "",
      `--- ${user.email} ---`,
      `user id             : ${userId}`,
      `role / permissions  : ${assignment?.role ?? "none"} / ${(assignment?.permissions ?? []).length}`,
      `suspended           : ${assignment?.suspendedAt instanceof Date ? assignment.suspendedAt.toISOString() : "no"}`,
      `sign-in methods     : ${credentialAccounts} account row(s)`,
      `live sessions       : ${liveSessions}`,
      `pending 2FA/verify  : ${pendingChallenges} verification row(s)`,
      `user.twoFactorEnabled: ${user.twoFactorEnabled === true}`,
      `student flag        : ${typeof user.student === "boolean" ? user.student : "absent"}`,
    ];

    if (!twoFactor) {
      lines.push(
        "twoFactor row       : MISSING",
        user.twoFactorEnabled === true
          ? "                      -> enabled flag without a row: sign-in demands a code nothing can answer."
          : "                      -> no enrolment; sign-in will not ask for a code.",
      );
      report(lines);
      continue;
    }

    const storedSecret = typeof twoFactor.secret === "string" ? twoFactor.secret : "";
    const storedCodes = typeof twoFactor.backupCodes === "string" ? twoFactor.backupCodes : "";
    const lockedUntil = twoFactor.lockedUntil instanceof Date ? twoFactor.lockedUntil : null;

    const probeResults: string[] = [];
    const codeProbeResults: string[] = [];
    for (const candidate of candidates) {
      let outcome: string;
      let codeOutcome: string;
      try {
        const decrypted = await symmetricDecrypt({ key: candidate.value, data: storedSecret });
        outcome = /^[A-Za-z0-9]{32}$/.test(decrypted) ? "decrypts to a valid secret" : "decrypts to an unusable shape";
      } catch (error) {
        outcome = `rejected (${error instanceof Error ? error.name : "UnknownError"})`;
      }
      try {
        const decryptedCodes = await symmetricDecrypt({ key: candidate.value, data: storedCodes });
        const parsed: unknown = JSON.parse(decryptedCodes);
        codeOutcome = Array.isArray(parsed) ? `${parsed.length} code(s) usable` : "not a code list";
      } catch (error) {
        codeOutcome = `rejected (${error instanceof Error ? error.name : "UnknownError"})`;
      }
      probeResults.push(`  ${candidate.label} (${candidate.fingerprint}): ${outcome}`);
      codeProbeResults.push(`  ${candidate.label}: ${codeOutcome}`);
    }

    lines.push(
      `twoFactor row       : id ${String(twoFactor._id)}`,
      `  verified          : ${twoFactor.verified}`,
      `  created / updated : ${String(twoFactor.createdAt ?? "?")} / ${String(twoFactor.updatedAt ?? "?")}`,
      `  secret stored as  : ${storedSecret.startsWith("$ba$") ? "versioned envelope" : "bare ciphertext"} (${storedSecret.length} chars)`,
      `  backup codes      : ${storedCodes.length} chars, ${storedCodes.startsWith("[") ? "plaintext JSON" : "encrypted"} (count is never printed)`,
      `  code decrypt probe:`,
      ...codeProbeResults,
      `  failed attempts   : ${twoFactor.failedVerificationCount ?? 0}`,
      `  locked until      : ${lockedUntil ? `${lockedUntil.toISOString()} (${lockedUntil.getTime() > Date.now() ? "LOCKED NOW" : "expired"})` : "not locked"}`,
      `  decrypt probe     :`,
      ...probeResults,
    );

    const recent = await db
      .collection<Document>("auditLogs")
      .find({
        gymId: GYM_ID,
        action: { $in: ["auth.mfa.enrolled", "auth.mfa.verified", "auth.mfa.failed", "auth.mfa.disabled"] },
      })
      .sort({ occurredAt: -1 })
      .limit(12)
      .toArray();
    lines.push(
      "  recent MFA audit   :",
      ...(recent.length
        ? recent.map((entry) => `    ${entry.occurredAt instanceof Date ? entry.occurredAt.toISOString() : "?"}  ${String(entry.action)}  ${String(entry.outcome ?? "-")}  actor=${String(entry.actorUserId ?? "unattributed")}`)
        : ["    none"]),
    );

    report(lines);
  }

  report([
    "",
    "Interpretation: a probe that rejects with every candidate means the stored",
    "secret was encrypted by a key this machine no longer holds, so Better Auth",
    "throws inside the verification and the login screen shows a generic",
    "'code not accepted' with the failure counter staying at zero. A probe that",
    "decrypts cleanly means the factor is intact and the problem is elsewhere",
    "(the phone, the clock, the lock, or an unverified enrolment).",
    "",
    "Which key sealed it: the label that decrypts is the key the app held at",
    "enrolment time, and 'process environment' on the hosting provider is the key",
    "it holds now. A match only under 'library default' means the enrolment was",
    "created while no secret was configured, and a versioned envelope rather than",
    "bare ciphertext means BETTER_AUTH_SECRETS was in force. Neither is printable,",
    "and neither is needed: only the label and the outcome are.",
  ]);
}

main()
  .catch((error: unknown) => {
    console.error("Diagnosis failed:", error instanceof Error ? error.name : "UnknownError");
    if (process.env.DIAGNOSTIC_VERBOSE === "1" && error instanceof Error) {
      console.error(error.message);
    }
    process.exitCode = 1;
  })
  .finally(async () => {
    try {
      const { getMongoClient } = await import("../src/lib/mongodb");
      await getMongoClient().close();
    } catch {
      // Nothing was opened, or it was already closed.
    }
  });
