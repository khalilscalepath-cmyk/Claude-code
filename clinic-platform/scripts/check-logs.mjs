#!/usr/bin/env node
/**
 * Log guard: "logs never contain names or numbers".
 *
 * Vercel keeps every log line. This fails the build when a console call under src/ could print
 * personal data:
 *   - a raw error message (`error.message`, or the error object itself): database and provider
 *     errors can quote the phone number or name involved. Use logFailure() from src/lib/log.ts,
 *     which strips them.
 *   - anything named like personal data: name, phone, email, body, text, to, address, note,
 *     input, patient, whatsapp, ip…
 *   - a provider's failure `reason`, unless it goes through scrub().
 * src/lib/log.ts itself is the one place allowed to print an error, after scrubbing it.
 *
 * To allow a specific line after checking it, put `log-guard: allow` in a comment on that line.
 * Run: npm run check:logs  (also runs automatically before every build)
 */
import { readdirSync, readFileSync, statSync } from "node:fs";
import { dirname, join, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import ts from "typescript";

export const PERSONAL = /^(name|names|firstName|lastName|fullName|phone|phones|phoneNumber|number|email|emails|body|text|to|from|address|note|notes|input|patient|patients|whatsapp|ip|ipAddress|message|messages|contact|params|payload|raw)$/i;
const ERROR_NAMES = /^(error|err|e|cause|reason)$/;
const LOG_METHODS = new Set(["log", "info", "warn", "error", "debug", "trace"]);

/** Is this node inside a scrub(...) or logFailure(...) call (both strip personal details)? */
function insideScrub(node, stop) {
  for (let n = node.parent; n && n !== stop; n = n.parent) {
    if (ts.isCallExpression(n) && ts.isIdentifier(n.expression) && (n.expression.text === "scrub" || n.expression.text === "logFailure")) return true;
  }
  return false;
}

export function findUnsafeLogs(source, fileName = "file.ts") {
  const sf = ts.createSourceFile(fileName, source, ts.ScriptTarget.Latest, true, fileName.endsWith("x") ? ts.ScriptKind.TSX : ts.ScriptKind.TS);
  const lines = source.split("\n");
  const hits = [];
  const report = (node, why) => {
    const line = sf.getLineAndCharacterOfPosition(node.getStart(sf)).line;
    if (/log-guard:\s*allow/.test(lines[line] ?? "")) return;
    if (hits.some((h) => h.line === line + 1 && h.why === why)) return;
    hits.push({ line: line + 1, why, text: (lines[line] ?? "").trim().slice(0, 140) });
  };

  const visit = (node) => {
    if (
      ts.isCallExpression(node) &&
      ts.isPropertyAccessExpression(node.expression) &&
      ts.isIdentifier(node.expression.expression) &&
      node.expression.expression.text === "console" &&
      LOG_METHODS.has(node.expression.name.text)
    ) {
      const call = node;
      const check = (n) => {
        if (ts.isPropertyAccessExpression(n)) {
          // Only the last name matters: lead.reference is fine, lead.phone is not.
          if (n.name.text === "message" && !insideScrub(n, call)) report(n, "prints a raw error message; use logFailure() or scrub()");
          else if (PERSONAL.test(n.name.text) && !insideScrub(n, call)) report(n, `prints "${n.name.text}", which can be personal data`);
          // lead.kind: the object's own name doesn't matter. getLead(x).kind: still check x.
          if (!ts.isIdentifier(n.expression) && !ts.isPropertyAccessExpression(n.expression)) check(n.expression);
          return;
        }
        if (ts.isIdentifier(n)) {
          const parent = n.parent;
          // Skip names that are not values: property names, call targets like JSON.stringify.
          if (ts.isPropertyAccessExpression(parent) && parent.name === n) return;
          if (ts.isCallExpression(parent) && parent.expression === n) return;
          if (insideScrub(n, call)) return;
          if (ERROR_NAMES.test(n.text)) report(n, `prints "${n.text}" as is; use logFailure() or scrub()`);
          else if (PERSONAL.test(n.text)) report(n, `prints "${n.text}", which can be personal data`);
          return;
        }
        ts.forEachChild(n, check);
      };
      for (const arg of call.arguments) check(arg);
    }
    ts.forEachChild(node, visit);
  };
  visit(sf);
  return hits;
}

function walk(dir, out = []) {
  for (const name of readdirSync(dir)) {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) walk(path, out);
    else if (/\.(ts|tsx|mjs)$/.test(name) && !name.endsWith(".d.ts")) out.push(path);
  }
  return out;
}

export function scanProject(root) {
  const hits = [];
  for (const file of walk(join(root, "src"))) {
    const rel = relative(root, file);
    if (rel === join("src", "lib", "log.ts")) continue;
    for (const hit of findUnsafeLogs(readFileSync(file, "utf8"), file)) hits.push({ file: rel, ...hit });
  }
  return hits;
}

const isMain = process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
  const hits = scanProject(root);
  if (hits.length) {
    console.error(`Log guard failed: ${hits.length} log line(s) could print personal data.\n`);
    for (const h of hits) console.error(`  ${h.file}:${h.line}  ${h.why}\n    ${h.text}`);
    console.error("\nUse logFailure()/scrub() from src/lib/log.ts, or log a reference or count instead.");
    process.exit(1);
  }
  console.log("Log guard passed: no log line can print names, numbers or raw error text.");
}
