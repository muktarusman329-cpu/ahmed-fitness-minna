import { loadEnvConfig } from "@next/env";
import { createHmac, randomUUID } from "node:crypto";
import { isEmailVerificationEnabled } from "../src/lib/auth-config";
import { getPasswordValidationError } from "../src/lib/password-policy";

loadEnvConfig(process.cwd());

let closeMongoClient: (() => Promise<void>) | undefined;

async function main() {
  const name = process.env.OWNER_BOOTSTRAP_NAME?.trim();
  const email = process.env.OWNER_BOOTSTRAP_EMAIL?.trim().toLowerCase();
  const password = process.env.OWNER_BOOTSTRAP_PASSWORD;
  const passwordProblem = password
    ? getPasswordValidationError(password)
    : "OWNER_BOOTSTRAP_PASSWORD is required.";
  if (!name || !email || !password || passwordProblem) {
    throw new Error(
      passwordProblem ??
        "Set OWNER_BOOTSTRAP_NAME and OWNER_BOOTSTRAP_EMAIL plus a password that meets the account policy.",
    );
  }

  const [{ getAuth }, { assertEmailDeliveryConfigured }, mongodb, identity] = await Promise.all([
    import("../src/lib/auth"),
    import("../src/lib/auth-email"),
    import("../src/lib/mongodb"),
    import("../src/server/identity"),
  ]);
  closeMongoClient = () => mongodb.getMongoClient().close();
  const emailVerificationEnabled = isEmailVerificationEnabled();
  if (emailVerificationEnabled) assertEmailDeliveryConfigured();
  const db = await mongodb.getDb();
  await identity.ensureIdentityIndexes(db);
  await identity.ensureGymIdentity(db);
  const assignments = db.collection<{ gymId: string; userId: string; role: string }>("roleAssignments");
  const users = db.collection("user");
  const existingUser = await users.findOne({ email }, { projection: { _id: 1 } });
  const emailHash = createHmac(
    "sha256",
    process.env.BETTER_AUTH_SECRET ?? "local-development-owner-bootstrap-key",
  )
    .update(email)
    .digest("hex");
  const previousBootstrap = await db
    .collection<{ _id: string; emailHash: string; userId?: string; state: string }>("ownerBootstrap")
    .findOne({ _id: identity.GYM_ID });
  const existingOwner = await assignments.findOne({ gymId: identity.GYM_ID, role: "Owner" });
  if (
    existingOwner &&
    (!previousBootstrap ||
      previousBootstrap.emailHash !== emailHash ||
      previousBootstrap.userId !== existingOwner.userId)
  ) {
    throw new Error("An owner account is already provisioned.");
  }
  if (!previousBootstrap && existingUser) {
    throw new Error("That email already has an account. Use a new owner email.");
  }
  const leaseToken = randomUUID();
  const bootstrap = await identity.claimOwnerBootstrap(emailHash, leaseToken, db);
  let userId = bootstrap.userId;
  try {
    await identity.writeAuditEntry({
      actorUserId: null,
      action: "owner.bootstrap.attempted",
      ...(userId ? { targetUserId: userId } : {}),
    }, db);

    const activeOwner = await assignments.findOne({ gymId: identity.GYM_ID, role: "Owner" });
    if (activeOwner) {
      if (!userId || activeOwner.userId !== userId) {
        throw new Error("An owner account is already provisioned.");
      }
    } else {
      if (!userId) {
        const existingUser = await users.findOne({ email }, { projection: { _id: 1 } });
        if (existingUser) {
          throw new Error("That email already has an account. Use a new owner email.");
        }

        const result = await getAuth().api.signUpEmail({
          body: { name, email, password },
        });
        const createdUser = await users.findOne({ email }, { projection: { _id: 1 } });
        if (!createdUser || String(createdUser._id) !== result.user.id) {
          throw new Error("Owner bootstrap did not create a new account.");
        }
        userId = result.user.id;
        await identity.updateOwnerBootstrap(leaseToken, { state: "running", userId }, db);
      } else {
        const existingUser = await users.findOne({ email }, { projection: { _id: 1 } });
        if (!existingUser || String(existingUser._id) !== userId) {
          throw new Error("The recorded owner account could not be found for a safe retry.");
        }
      }

      await identity.assignRole(userId, "Owner", [], null, db);
    }

    await identity.writeAuditEntry({
      actorUserId: null,
      targetUserId: userId,
      action: "owner.bootstrap.succeeded",
    }, db);
    await identity.updateOwnerBootstrap(leaseToken, { state: "completed", userId }, db);
    console.info(
      emailVerificationEnabled
        ? "Owner account created. Complete email verification, then enroll in TOTP at /admin/security."
        : "Owner account created. Email verification is disabled; enroll in TOTP at /admin/security.",
    );
  } catch (error) {
    try {
      await identity.updateOwnerBootstrap(
        leaseToken,
        { state: "failed", ...(userId ? { userId } : {}) },
        db,
      );
    } catch (leaseError) {
      console.error(
        "Could not update owner bootstrap state:",
        leaseError instanceof Error ? leaseError.name : "UnknownError",
      );
    }
    try {
      await identity.writeAuditEntry({
        actorUserId: null,
        ...(userId ? { targetUserId: userId } : {}),
        action: "owner.bootstrap.failed",
      }, db);
    } catch (auditError) {
      console.error(
        "Could not record owner bootstrap failure:",
        auditError instanceof Error ? auditError.name : "UnknownError",
      );
    }
    throw error;
  }
}

main().catch((error: unknown) => {
  console.error(
    "Owner bootstrap failed:",
    error instanceof Error ? error.name : "UnknownError",
  );
  process.exitCode = 1;
}).finally(async () => {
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
