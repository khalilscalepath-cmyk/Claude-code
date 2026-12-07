#!/usr/bin/env node
// PostToolUse (Edit|Write|MultiEdit): format the touched file with Biome so diffs stay
// clean. Silent and never blocking; lint findings are left to `pnpm lint` and the stop gate.
import { spawnSync } from "node:child_process";
import { join } from "node:path";
import { APP_ROOT, appRelative, readInput } from "./_lib.mjs";

const input = readInput();
const rel = appRelative(input.tool_input?.file_path, input.cwd);
if (!rel || !/\.(m?[jt]sx?|jsonc?)$/.test(rel) || rel.startsWith("src/db/migrations/")) {
  process.exit(0);
}
spawnSync(join(APP_ROOT, "node_modules/.bin/biome"), ["format", "--write", rel], {
  cwd: APP_ROOT,
  stdio: "ignore",
  timeout: 15_000,
});
