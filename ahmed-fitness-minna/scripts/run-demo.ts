import { spawnSync } from "node:child_process";

const command = process.argv[2] ?? "dev";
const result = spawnSync("npm", ["run", command], {
  stdio: "inherit",
  shell: true,
  env: { ...process.env, SITE_CONFIG: "demo" },
});

if (result.error) {
  console.error(result.error.message);
  process.exit(1);
}
process.exit(result.status ?? 1);
