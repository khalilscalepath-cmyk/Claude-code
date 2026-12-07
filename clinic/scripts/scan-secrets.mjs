#!/usr/bin/env node
/**
 * Secret scan. `--staged` checks what is about to be committed (pre-commit);
 * `--all` checks every tracked or new, non-ignored file (CI). Exit 1 on any finding.
 * Prints file, line and kind — never the value.
 */
import { execFileSync } from "node:child_process";
import { readFileSync, statSync } from "node:fs";
import { findSecrets, isForbiddenFile } from "./secret-patterns.mjs";

const mode = process.argv.includes("--staged") ? "staged" : "all";
const SKIP =
  /(^|\/)(node_modules|\.next|\.data|\.verify|test-results|playwright-report)\/|pnpm-lock\.yaml$|\.(png|jpe?g|gif|webp|ico|woff2?|ttf|pdf|zip)$/i;

const git = (...args) => execFileSync("git", args, { encoding: "utf8", maxBuffer: 64 << 20 });

const files = (
  mode === "staged"
    ? git("diff", "--cached", "--name-only", "--diff-filter=ACMR", "--relative")
    : git("ls-files", "--cached", "--others", "--exclude-standard")
)
  .split("\n")
  .filter((f) => f && !SKIP.test(f));

function read(file) {
  if (mode === "staged") return git("show", `:./${file}`);
  if (statSync(file).size > 2 << 20) return "";
  return readFileSync(file, "utf8");
}

const problems = [];
for (const file of files) {
  if (isForbiddenFile(file)) {
    problems.push(`${file}: this kind of file must never be committed`);
    continue;
  }
  let text;
  try {
    text = read(file);
  } catch {
    continue; // deleted or unreadable
  }
  if (text.includes("\u0000")) continue; // binary
  for (const f of findSecrets(text)) problems.push(`${file}:${f.line}: looks like a ${f.name}`);
}

if (problems.length) {
  console.error(`Secret scan (${mode}) found ${problems.length} problem(s):`);
  for (const p of problems) console.error(`  ${p}`);
  console.error("Move real values to .env (ignored) and reference them via src/lib/env.ts.");
  process.exit(1);
}
console.log(`Secret scan (${mode}): ${files.length} files clean.`);
