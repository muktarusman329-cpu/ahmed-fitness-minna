import { rawConfig } from "../gym.active.config";
import { gymConfigSchema } from "../src/config/schema";
import { createTheme } from "../src/config/theme";

const parsed = gymConfigSchema.safeParse(rawConfig);

if (!parsed.success) {
  console.error("\nConfig validation failed:\n");
  for (const issue of parsed.error.issues) {
    console.error(`  ${issue.path.join(".") || "(root)"}: ${issue.message}`);
  }
  console.error("\nFix gym.config.ts and run this command again.\n");
  process.exit(1);
}

let theme;
try {
  theme = createTheme(parsed.data.colors);
} catch (error) {
  console.error(`\n${error instanceof Error ? error.message : String(error)}\n`);
  process.exit(1);
}

console.log(`Config valid: ${parsed.data.brand.name}`);
console.log(
  `Content: ${parsed.data.programs.length} programs, ${parsed.data.plans.length} plans, ` +
    `${parsed.data.schedule.length} schedule entries, ${parsed.data.trainers.length} trainers.`,
);
console.log("Theme contrast checks:");
for (const item of theme.checks) {
  console.log(
    `  ${item.passes ? "PASS" : "FAIL"} ${item.label}: ${item.ratio}:1 (needs ${item.minimum}:1)`,
  );
}

if (parsed.data.isDemo) {
  const line = "=".repeat(78);
  console.warn(`\n${line}`);
  console.warn("  DEMO CONFIG: this build uses sample gym data.");
  console.warn("  Set isDemo to false and replace all sample content before selling or launching.");
  console.warn("  Set STRICT_DEMO=1 to make this check fail in CI for client builds.");
  console.warn(`${line}\n`);
  if (process.argv.includes("--strict") || process.env.STRICT_DEMO === "1") {
    process.exit(1);
  }
}
