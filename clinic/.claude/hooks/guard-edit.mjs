#!/usr/bin/env node
// PreToolUse (Edit|Write|MultiEdit): keep secrets, env files, committed migrations
// and the lockfile out of hand edits. Files outside clinic/ are not governed here.
import { execFileSync } from "node:child_process";
import { findSecrets, isForbiddenFile } from "../../scripts/secret-patterns.mjs";
import { APP_ROOT, appRelative, block, readInput } from "./_lib.mjs";

const input = readInput();
const tool = input.tool_input ?? {};
const rel = appRelative(tool.file_path, input.cwd);
if (!rel) process.exit(0);

if (isForbiddenFile(rel)) {
  block(
    `${rel} holds real secrets and is never edited by Claude. Add the variable name to .env.example and its schema to src/lib/env.ts; the person sets the value.`,
  );
}

if (rel === "pnpm-lock.yaml") block("Don't hand-edit the lockfile. Use pnpm add / pnpm remove.");

if (rel.startsWith("src/db/migrations/")) {
  let tracked = false;
  try {
    execFileSync("git", ["ls-files", "--error-unmatch", rel], { cwd: APP_ROOT, stdio: "ignore" });
    tracked = true;
  } catch {}
  if (tracked) {
    block(
      `${rel} is a committed migration and migrations are append-only. Change src/db/schema.ts and run pnpm db:generate (or pnpm db:generate --custom for data/SQL-only changes).`,
    );
  }
}

const added = [tool.content, tool.new_string, ...(tool.edits ?? []).map((e) => e.new_string)]
  .filter((t) => typeof t === "string")
  .join("\n");
const secrets = findSecrets(added);
if (secrets.length) {
  block(
    `This edit to ${rel} contains what looks like a ${secrets[0].name}. Real credentials live in .env (ignored) and are read through src/lib/env.ts. If it's a fake, make that obvious (e.g. include "example" or "test").`,
  );
}
