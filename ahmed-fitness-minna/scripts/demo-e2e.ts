import { spawn } from "node:child_process";
import { randomUUID } from "node:crypto";
import { mkdir, rm } from "node:fs/promises";
import net from "node:net";
import path from "node:path";
import { MongoMemoryReplSet } from "mongodb-memory-server";

/**
 * Runs Playwright against a throwaway replica set seeded from
 * `scripts/demo-content.ts`, so content-dependent specs assert on known SAMPLE
 * data instead of the live CMS. The project database is never connected to.
 */
const DB_NAME = "ahmed_fitness_demo";
const REPLICA_SET = "rs0";
// A replica set remembers the host:port it was initiated with, so the data directory must never
// be shared between runs; each run gets its own and is removed afterwards.
const DB_PATH = path.join(process.cwd(), ".demo-data", "e2e-runs", String(process.pid));
const PORT = Number(process.env.DEMO_E2E_PORT ?? 3100);
const BASE_URL = `http://127.0.0.1:${PORT}`;

// A fresh credential per run keeps a test password out of the repository and out of pasted logs.
// The seed process and Playwright receive the same value through the env object below, and the
// database that holds it is deleted when the run ends.
const ACCOUNT_PASSWORD =
  process.env.DEMO_ACCOUNT_PASSWORD ??
  process.env.DEMO_PASSWORD ??
  `Demo-${randomUUID().slice(0, 8)}-7q`;
const ACCOUNT_EMAILS = {
  owner: process.env.DEMO_OWNER_EMAIL ?? "demo.owner@sample.ahmedfitness.example",
  member: process.env.DEMO_MEMBER_EMAIL ?? "demo.member@sample.ahmedfitness.example",
  trainer: process.env.DEMO_TRAINER_EMAIL ?? "demo.trainer@sample.ahmedfitness.example",
  reception: process.env.DEMO_RECEPTION_EMAIL ?? "demo.reception@sample.ahmedfitness.example",
};

const DEFAULT_SPECS = [
  "e2e/plans.spec.ts",
  "e2e/gallery.spec.ts",
  "e2e/lead-form.spec.ts",
  "e2e/toasts.spec.ts",
  "e2e/motion.spec.ts",
  "e2e/demo-content.spec.ts",
];

function demoUri(replSet: MongoMemoryReplSet): string {
  const hosts = replSet.getUri().replace(/^mongodb:\/\//, "").split("/")[0];
  return `mongodb://${hosts}/${DB_NAME}?replicaSet=${REPLICA_SET}&directConnection=true`;
}

function run(command: string, args: string[], env: NodeJS.ProcessEnv): Promise<number> {
  return new Promise((resolve, reject) => {
    const child = spawn(command, args, { stdio: "inherit", env });
    child.on("error", reject);
    child.on("close", (code) => resolve(code ?? 1));
  });
}

function startDevServer(env: NodeJS.ProcessEnv) {
  const nextBin = path.join(process.cwd(), "node_modules", "next", "dist", "bin", "next");
  const child = spawn(process.execPath, [nextBin, "dev", "--port", String(PORT)], {
    stdio: "ignore",
    env,
  });
  return child;
}

async function waitForApp(url: string, budgetMs = 180_000): Promise<void> {
  const deadline = Date.now() + budgetMs;
  while (Date.now() < deadline) {
    try {
      const response = await fetch(url);
      if (response.ok || response.status === 404) return;
    } catch {
      // The dev server has not bound the port yet.
    }
    await new Promise((resolve) => setTimeout(resolve, 1_000));
  }
  throw new Error(`The demo development server did not answer on ${url} within ${budgetMs / 1000}s.`);
}

async function assertPortFree(): Promise<void> {
  return new Promise((resolve, reject) => {
    const probe = net.connect(PORT, "127.0.0.1");
    probe.on("connect", () => {
      probe.destroy();
      reject(
        new Error(
          `Port ${PORT} is already serving, so this harness would test someone else's server: ` +
            "`next dev` moves to the next free port while the specs keep pointing at PORT, and that " +
            "server has a different generated demo password. Stop it, or set DEMO_E2E_PORT.",
        ),
      );
    });
    probe.on("error", () => resolve());
  });
}

function isPortServing(port: number): Promise<boolean> {
  return new Promise((resolve) => {
    const probe = net.connect(port, "127.0.0.1");
    probe.on("connect", () => {
      probe.destroy();
      resolve(true);
    });
    probe.on("error", () => resolve(false));
  });
}

async function main(): Promise<number> {
  if (process.env.NODE_ENV === "production") {
    throw new Error("The demo end-to-end harness refuses to run with NODE_ENV=production.");
  }
  await assertPortFree();

  // The default dev port is not the harness port, so a server there passes assertPortFree while
  // still sharing this project's .next. Two dev servers on one build directory invalidate each
  // other's webpack cache: routes intermittently answer their own not-found page and compiles
  // stretch past test timeouts, which reads as product failure rather than a contended checkout.
  if (await isPortServing(3000)) {
    console.warn(
      "  warning:          something already serves port 3000. If that is `next dev` for this " +
        "project, the two servers share .next and these results are not trustworthy. Stop it, or " +
        "point the other session at its own checkout.",
    );
  }

  await mkdir(DB_PATH, { recursive: true });
  const requestedPort = process.env.DEMO_DB_PORT ? Number(process.env.DEMO_DB_PORT) : 0;
  const replSet = await MongoMemoryReplSet.create({
    replSet: { count: 1, name: REPLICA_SET, storageEngine: "wiredTiger", dbName: DB_NAME },
    instanceOpts: [
      {
        ...(requestedPort ? { port: requestedPort } : {}),
        dbPath: DB_PATH,
        storageEngine: "wiredTiger",
      },
    ],
  });

  const uri = demoUri(replSet);
  const env: NodeJS.ProcessEnv = {
    ...process.env,
    NODE_ENV: "development",
    MONGODB_URI: uri,
    MONGODB_DB: DB_NAME,
    BETTER_AUTH_URL: BASE_URL,
    NEXT_PUBLIC_SITE_URL: BASE_URL,
    AUTH_EMAIL_VERIFICATION_ENABLED: "true",
    DEMO_E2E: "1",
    PLAYWRIGHT_BASE_URL: BASE_URL,
    PLAYWRIGHT_EXTERNAL_SERVER: "1",
    // Seeded sessions are what make the authenticated suites possible here; without them those
    // specs can only report themselves skipped. assignRole keeps one role per user, so a demo
    // account is created per role rather than one account wearing several hats.
    // The suites stay behind SKELETON_HARNESS_AUTH, which the operator passes rather than the
    // harness setting: reception specs need membership fixtures this seed does not create, and a
    // default-on flag would turn their skips into failures for every other run.
    // DEMO_E2E_ACCOUNTS=0 skips provisioning entirely.
    ...(process.env.DEMO_E2E_ACCOUNTS === "0"
      ? {}
      : {
          DEMO_ACCOUNTS: "1",
          DEMO_ACCOUNT_PASSWORD: ACCOUNT_PASSWORD,
          DEMO_PASSWORD: ACCOUNT_PASSWORD,
          DEMO_OWNER_EMAIL: ACCOUNT_EMAILS.owner,
          DEMO_OWNER_PASSWORD: ACCOUNT_PASSWORD,
          DEMO_MEMBER_EMAIL: ACCOUNT_EMAILS.member,
          DEMO_TRAINER_EMAIL: ACCOUNT_EMAILS.trainer,
          DEMO_RECEPTION_EMAIL: ACCOUNT_EMAILS.reception,
        }),
  };

  console.info("Demo end-to-end harness");
  console.info(`  isolated database: ${DB_NAME} (${uri})`);
  console.info(`  data directory:    ${DB_PATH}`);
  console.info(`  app under test:    ${BASE_URL}`);
  console.info("  the project database is not contacted by this harness.");
  console.info(
    process.env.DEMO_E2E_ACCOUNTS === "0"
      ? "  demo sessions:     not provisioned (DEMO_E2E_ACCOUNTS=0)."
      : `  demo sessions:     ${Object.values(ACCOUNT_EMAILS).join(" ")} (password generated per run, not printed;` +
        ` authenticated suites still need SKELETON_HARNESS_AUTH=1)`,
  );

  const seedCode = await run(
    process.execPath,
    ["--conditions=react-server", "--import", "tsx", "scripts/seed-demo.ts"],
    env,
  );
  if (seedCode !== 0) {
    console.error("Demo seeding failed; skipping Playwright.");
    await replSet.stop({ doCleanup: false, force: true });
    await rm(DB_PATH, { recursive: true, force: true });
    return seedCode;
  }

  const dev = startDevServer(env);
  let exitCode = 1;
  try {
    await waitForApp(`${BASE_URL}/`);
    const specs = process.argv.slice(2).length > 0 ? process.argv.slice(2) : DEFAULT_SPECS;
    console.info(`  specs: ${specs.join(" ")}`);
    exitCode = await run(
      process.execPath,
      [path.join(process.cwd(), "node_modules", "@playwright", "test", "cli.js"), "test", ...specs],
      env,
    );
  } finally {
    dev.kill("SIGTERM");
    await replSet.stop({ doCleanup: false, force: true });
    await rm(DB_PATH, { recursive: true, force: true });
    console.info("Demo database stopped and its data directory removed.");
  }
  return exitCode;
}

main()
  .then((code) => {
    process.exitCode = code;
  })
  .catch((error: unknown) => {
    console.error(
      "Demo end-to-end harness failed:",
      error instanceof Error ? error.message : "Unknown error",
    );
    process.exitCode = 1;
  });
