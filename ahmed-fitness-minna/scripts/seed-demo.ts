import { loadEnvConfig } from "@next/env";
import { ObjectId } from "mongodb";
import { demoGymConfig, demoPlans, demoSiteContent, DEMO_SEED_TAG } from "./demo-content";

loadEnvConfig(process.cwd());

type DemoConnection = {
  uri: string;
  dbName: string;
};

type SeedDocument = {
  _id: string;
  gymId?: string;
  settings?: unknown;
  updatedAt?: Date;
  updatedBy?: string;
  createdAt?: Date;
  revision?: number;
  seededAt?: Date;
  programs?: unknown;
  schedule?: unknown;
  trainers?: unknown;
};

function resolveDemoConnection(): DemoConnection {
  if (process.env.NODE_ENV === "production") {
    throw new Error("The demo seed refuses to run with NODE_ENV=production.");
  }

  const uri = process.env.MONGODB_URI?.trim();
  if (!uri) {
    throw new Error("MONGODB_URI is not set. Point it at the local demo replica set.");
  }

  let parsed: URL;
  try {
    parsed = new URL(uri);
  } catch {
    throw new Error("MONGODB_URI is not a valid MongoDB connection string.");
  }

  const hostname = parsed.hostname.toLowerCase();
  if (!["127.0.0.1", "localhost", "::1"].includes(hostname)) {
    throw new Error(
      "The demo seed only runs against a local MongoDB host. Refusing a remote connection.",
    );
  }

  const uriDatabase = decodeURIComponent(parsed.pathname.replace(/^\//, ""));
  const configuredDatabase = process.env.MONGODB_DB?.trim() || uriDatabase || "ahmed_fitness";
  const databases = [configuredDatabase, uriDatabase].filter(Boolean);
  if (databases.some((name) => !name.endsWith("_demo"))) {
    throw new Error(
      `The demo seed only writes to a database ending in _demo. Refusing "${databases.join(
        ", ",
      )}".`,
    );
  }

  // getMongoDb() uses MONGODB_DB directly, so make the guard authoritative.
  process.env.MONGODB_DB = configuredDatabase;
  return { uri, dbName: configuredDatabase };
}

async function main() {
  const connection = resolveDemoConnection();

  process.env.AUTH_EMAIL_VERIFICATION_ENABLED = "false";

  const [
    { gymConfigSchema },
    { settingsFromConfig },
    { initializeDatabase },
    mongodb,
    identity,
  ] = await Promise.all([
    import("../src/config/schema"),
    import("../src/config/gym-settings"),
    import("../src/lib/database-initialization"),
    import("../src/lib/mongodb"),
    import("../src/server/identity"),
  ]);

  const parsedConfig = gymConfigSchema.parse(demoGymConfig);
  const settings = settingsFromConfig(parsedConfig);
  const db = await mongodb.getDb();

  const hello = await db.admin().command({ hello: 1 });
  if (typeof hello.setName !== "string" || !hello.setName) {
    throw new Error("The demo database must be a replica set.");
  }

  await initializeDatabase(db);
  await identity.ensureIdentityIndexes(db);
  await identity.ensureGymIdentity(db);

  const now = new Date();
  const settingsCollection = db.collection<SeedDocument>("gymSettings");
  await settingsCollection.updateOne(
    { _id: identity.GYM_ID },
    {
      $set: {
        gymId: identity.GYM_ID,
        settings,
        updatedAt: now,
        updatedBy: DEMO_SEED_TAG,
      },
      $setOnInsert: { createdAt: now },
      $inc: { revision: 1 },
    },
    { upsert: true },
  );

  const demoContentCollection = db.collection<SeedDocument>("demoSiteContent");
  await demoContentCollection.replaceOne(
    { _id: "primary", gymId: identity.GYM_ID },
    {
      gymId: identity.GYM_ID,
      ...demoSiteContent,
      seededAt: now,
    },
    { upsert: true },
  );

  const planCollection = db.collection("membershipPlans");
  const planIds = [
    "64f000000000000000000001",
    "64f000000000000000000002",
    "64f000000000000000000003",
  ];
  for (const [index, plan] of demoPlans.entries()) {
    const planId = ObjectId.createFromHexString(planIds[index]);
    await planCollection.replaceOne(
      { _id: planId, gymId: identity.GYM_ID },
      {
        ...plan,
        _id: planId,
        gymId: identity.GYM_ID,
        createdBy: DEMO_SEED_TAG,
        createdAt: now,
        updatedAt: now,
        demoSeed: DEMO_SEED_TAG,
      },
      { upsert: true },
    );
  }

  let ownerMessage = "Demo owner not requested.";
  const ownerEmail = process.env.DEMO_OWNER_EMAIL?.trim().toLowerCase();
  const ownerPassword = process.env.DEMO_OWNER_PASSWORD;
  const ownerName = process.env.DEMO_OWNER_NAME?.trim() || "Sample Owner";
  if (ownerEmail && ownerPassword) {
    if (ownerPassword.length < 12) {
      throw new Error("DEMO_OWNER_PASSWORD must be at least 12 characters.");
    }

    const { getAuth } = await import("../src/lib/auth");
    const users = db.collection("user");
    const assignments = db.collection("roleAssignments");
    const existingOwner = await assignments.findOne({
      gymId: identity.GYM_ID,
      role: "Owner",
    });
    const existingUser = await users.findOne({ email: ownerEmail });

    if (existingOwner) {
      if (!existingUser || String(existingUser._id) !== existingOwner.userId) {
        throw new Error(
          "A different demo Owner already exists. Use its email or reset the demo database.",
        );
      }
      ownerMessage = "Demo Owner already exists.";
    } else {
      let userId = existingUser ? String(existingUser._id) : null;
      if (!existingUser) {
        const result = await getAuth().api.signUpEmail({
          body: { name: ownerName, email: ownerEmail, password: ownerPassword },
        });
        userId = result.user.id;
      }
      if (!userId) throw new Error("The demo Owner account could not be created.");
      await users.updateOne(
        { email: ownerEmail },
        { $set: { emailVerified: true, updatedAt: now } },
      );
      await identity.assignRole(userId, "Owner", [], null, db);
      ownerMessage = "Demo Owner account is ready.";
    }
  }

  console.info(`Demo seed completed in database "${connection.dbName}".`);
  console.info(`  Website settings revision: ${(await settingsCollection.findOne({ _id: identity.GYM_ID }))?.revision ?? 0}`);
  console.info(`  Programs: ${demoSiteContent.programs.length}`);
  console.info(`  Schedule slots: ${demoSiteContent.schedule.length}`);
  console.info(`  Trainers: ${demoSiteContent.trainers.length}`);
  console.info(`  Membership plans: ${demoPlans.length}`);
  console.info(`  Gallery images: ${demoGymConfig.gallery.length}`);
  console.info(`  ${ownerMessage}`);
  if (!ownerEmail || !ownerPassword) {
    console.info(
      "  Set DEMO_OWNER_EMAIL and DEMO_OWNER_PASSWORD (12+ characters) to create a demo Owner for the admin pages.",
    );
  }

  await mongodb.getMongoClient().close();
}

main().catch((error: unknown) => {
  console.error(
    "Demo seed failed:",
    error instanceof Error ? error.message : "Unknown error",
  );
  process.exitCode = 1;
});
