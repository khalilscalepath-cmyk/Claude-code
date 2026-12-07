#!/usr/bin/env node
// Stop: before Claude says it's done, the app must typecheck, lint and pass its tests.
// Runs only when clinic/ has uncommitted changes, and skips a tree it has already passed.
import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { APP_ROOT, readInput } from "./_lib.mjs";

const input = readInput();
if (input.stop_hook_active) process.exit(0); // already continuing because of this hook

const git = (...args) =>
  spawnSync("git", args, { cwd: APP_ROOT, encoding: "utf8", maxBuffer: 64 << 20 }).stdout ?? "";

if (!git("status", "--porcelain", "--untracked-files=all", "--", ".").trim()) process.exit(0);

// Fingerprint of the working tree: tracked diff + untracked file contents.
const hash = createHash("sha256").update(git("diff", "HEAD", "--binary", "--", "."));
for (const file of git("ls-files", "--others", "--exclude-standard", "--", ".").split("\n")) {
  const abs = join(APP_ROOT, file);
  if (file && existsSync(abs) && statSync(abs).size < 2 << 20) {
    hash.update(file).update(readFileSync(abs));
  }
}
const fingerprint = hash.digest("hex");

const cacheDir = join(APP_ROOT, ".claude/.cache");
const cacheFile = join(cacheDir, "stop-gate.txt");
if (existsSync(cacheFile) && readFileSync(cacheFile, "utf8") === fingerprint) process.exit(0);

const run = spawnSync("pnpm", ["check"], {
  cwd: APP_ROOT,
  encoding: "utf8",
  timeout: 240_000,
  env: { ...process.env, CI: "1", FORCE_COLOR: "0" },
});

if (run.status === 0) {
  mkdirSync(cacheDir, { recursive: true });
  writeFileSync(cacheFile, fingerprint);
  process.exit(0);
}

const output = `${run.stdout ?? ""}\n${run.stderr ?? ""}`
  .split("\n")
  .filter((l) => l.trim() && !l.startsWith('{"level"'))
  .slice(-40)
  .join("\n");
process.stdout.write(
  JSON.stringify({
    decision: "block",
    reason: `pnpm check failed in clinic/ (typecheck, lint or tests). Fix it before finishing — don't skip or loosen the check.\n\n${output || (run.error ? String(run.error) : "no output")}`,
  }),
);
