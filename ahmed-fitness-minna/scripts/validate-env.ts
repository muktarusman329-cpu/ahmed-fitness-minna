import { loadEnvConfig } from "@next/env";
import { collectProductionConfigProblems } from "../src/lib/production-config";

// Reports which production variables are configured and which are not. It never
// prints a value, so the output is safe to paste into a build log or ticket.
loadEnvConfig(process.cwd());

type Check = {
  variable: string;
  /** Alternative names the application also accepts, so an alias still counts. */
  aliases?: string[];
};

const REQUIRED: Check[] = [
  { variable: "NEXT_PUBLIC_SITE_URL" },
  { variable: "BETTER_AUTH_URL" },
  { variable: "BETTER_AUTH_SECRET" },
  { variable: "MONGODB_URI" },
  { variable: "TRUSTED_PROXY_HOPS" },
  { variable: "SMTP_HOST" },
  { variable: "SMTP_PORT" },
  { variable: "SMTP_USER" },
  { variable: "SMTP_PASSWORD", aliases: ["SMTP_PASS"] },
  { variable: "SMTP_FROM", aliases: ["SMTP_FROM_EMAIL"] },
];

// Only required when a proxy chain is declared.
const CONDITIONAL: Check[] = [{ variable: "TRUSTED_PROXY_CIDRS" }];

function isSet(check: Check): boolean {
  const names = [check.variable, ...(check.aliases ?? [])];
  return names.some((name) => Boolean(process.env[name]?.trim()));
}

const hops = Number(process.env.TRUSTED_PROXY_HOPS?.trim());
const cidrsRequired = Number.isSafeInteger(hops) && hops > 0;

const problems = collectProductionConfigProblems({
  ...process.env,
  NODE_ENV: "production",
});
const failing = new Set(problems.map((problem) => problem.variable));

console.log("Production environment pre-flight (validated as NODE_ENV=production)");
console.log("");

console.log("Required variables:");
for (const check of REQUIRED) {
  const set = isSet(check);
  const valid = set && !failing.has(check.variable);
  const aliases = check.aliases ? ` (or ${check.aliases.join(", ")})` : "";
  console.log(`  ${valid ? "OK     " : set ? "INVALID" : "MISSING"}  ${check.variable}${aliases}`);
}

console.log("");
console.log("Conditional variables:");
for (const check of CONDITIONAL) {
  const set = isSet(check);
  const valid = set && !failing.has(check.variable);
  if (!cidrsRequired) {
    console.log(`  ${set ? "SET    " : "unset  "}  ${check.variable} (not required: TRUSTED_PROXY_HOPS is not greater than 0)`);
    continue;
  }
  console.log(`  ${valid ? "OK     " : set ? "INVALID" : "MISSING"}  ${check.variable} (required: TRUSTED_PROXY_HOPS is greater than 0)`);
}

console.log("");

if (problems.length === 0) {
  console.log("All production environment checks passed.");
  process.exit(0);
}

console.error(`${problems.length} problem(s) found. The server will refuse to start:`);
for (const problem of problems) {
  console.error(`  ${problem.variable}: ${problem.message}`);
}
console.error("");
console.error("Fix these in your host's environment settings, then redeploy.");
console.error("Copy .env.example for the full documented list and safe examples.");
process.exit(1);