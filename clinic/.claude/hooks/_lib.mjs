import { readFileSync } from "node:fs";
import { dirname, isAbsolute, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";

/** The clinic app root (two levels up from .claude/hooks). */
export const APP_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "../..");

export function readInput() {
  try {
    return JSON.parse(readFileSync(0, "utf8") || "{}");
  } catch {
    return {};
  }
}

/** Path relative to the app root, or null when the file is outside the app. */
export function appRelative(filePath, cwd = process.cwd()) {
  if (!filePath) return null;
  const abs = isAbsolute(filePath) ? filePath : resolve(cwd, filePath);
  const rel = relative(APP_ROOT, abs);
  return rel.startsWith("..") || isAbsolute(rel) ? null : rel.split("\\").join("/");
}

/** Exit 2 blocks the tool call; stderr is shown to Claude as the reason. */
export function block(reason) {
  process.stderr.write(`${reason}\n`);
  process.exit(2);
}
