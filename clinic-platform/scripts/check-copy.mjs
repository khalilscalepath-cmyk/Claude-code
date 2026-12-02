#!/usr/bin/env node
/**
 * Copy guard: "sell fixed leaks and outcomes, never AI buzzwords".
 *
 * Scans every piece of text a patient or clinic could see (string literals and
 * JSX text under src/, including clinic configs) and fails if it uses words
 * like "AI", "chatbot", "agent", "bot", "dashboard" or "automation".
 * Code comments, imports, class names and console logs are ignored.
 * Internal pages (src/app/agency/**) are excluded.
 *
 * To allow a specific internal string, put `copy-guard: allow` in a comment on that line.
 * Run: npm run check:copy  (also runs automatically before every build)
 */
import { readdirSync, readFileSync, statSync } from "node:fs";
import { dirname, join, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import ts from "typescript";

export const BANNED = [
  { word: "AI", pattern: /\bA\.?I\b/ },
  { word: "artificial intelligence", pattern: /\bartificial intelligence\b/i },
  { word: "chatbot", pattern: /\bchat[\s-]?bots?\b/i },
  { word: "bot", pattern: /\bbots?\b/i },
  { word: "agent", pattern: /\bagents?\b/i },
  { word: "dashboard", pattern: /\bdashboards?\b/i },
  { word: "automation", pattern: /\bautomat(?:ion|ions|ed|es|ing)\b/i },
  { word: "machine learning", pattern: /\bmachine learning\b/i },
  { word: "LLM", pattern: /\bLLMs?\b/ },
  { word: "GPT", pattern: /\b(?:Chat)?GPT\b/i },
  { word: "algorithm", pattern: /\balgorithms?\b/i },
];

const EXCLUDED_DIRS = ["src/app/agency", "src/lib/db"];

function isConsoleCall(node) {
  return (
    ts.isCallExpression(node) &&
    ts.isPropertyAccessExpression(node.expression) &&
    ts.isIdentifier(node.expression.expression) &&
    node.expression.expression.text === "console"
  );
}

/** Returns every banned word found in the user-visible text of one source file. */
export function findBannedCopy(source, fileName = "file.tsx") {
  const kind = fileName.endsWith(".tsx") || fileName.endsWith(".jsx") ? ts.ScriptKind.TSX : ts.ScriptKind.TS;
  const sf = ts.createSourceFile(fileName, source, ts.ScriptTarget.Latest, true, kind);
  const lines = source.split("\n");
  const hits = [];

  function check(text, node) {
    const { line } = sf.getLineAndCharacterOfPosition(node.getStart(sf));
    if (/copy-guard:\s*allow/.test(lines[line] ?? "")) return;
    for (const { word, pattern } of BANNED) {
      if (pattern.test(text)) hits.push({ line: line + 1, word, text: text.trim().replace(/\s+/g, " ").slice(0, 90) });
    }
  }

  function visit(node) {
    if (ts.isImportDeclaration(node) || ts.isExportDeclaration(node) || isConsoleCall(node)) return;
    if (ts.isJsxAttribute(node) && node.name.getText(sf) === "className") return;
    if (
      ts.isStringLiteral(node) ||
      ts.isNoSubstitutionTemplateLiteral(node) ||
      ts.isTemplateHead(node) ||
      ts.isTemplateMiddle(node) ||
      ts.isTemplateTail(node) ||
      ts.isJsxText(node)
    ) {
      check(node.text, node);
    }
    ts.forEachChild(node, visit);
  }

  visit(sf);
  return hits;
}

function listSourceFiles(dir, root) {
  const out = [];
  for (const name of readdirSync(dir)) {
    const full = join(dir, name);
    const rel = relative(root, full).split("\\").join("/");
    if (EXCLUDED_DIRS.some((d) => rel === d || rel.startsWith(`${d}/`))) continue;
    if (statSync(full).isDirectory()) out.push(...listSourceFiles(full, root));
    else if (/\.(ts|tsx)$/.test(name) && !/\.test\.tsx?$/.test(name)) out.push(full);
  }
  return out;
}

/** Scan the project; returns hits grouped by file. */
export function scanProject(root) {
  const results = [];
  for (const file of listSourceFiles(join(root, "src"), root)) {
    const hits = findBannedCopy(readFileSync(file, "utf8"), file);
    if (hits.length) results.push({ file: relative(root, file), hits });
  }
  return results;
}

const isMain = process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
  const results = scanProject(root);
  if (results.length) {
    console.error("Copy guard failed: patient-facing text must describe outcomes, not technology.\n");
    for (const { file, hits } of results) {
      for (const h of hits) console.error(`  ${file}:${h.line}  "${h.word}" in: ${h.text}`);
    }
    console.error('\nRewrite these as outcomes ("We reply on WhatsApp in 5 minutes"), or add a `copy-guard: allow` comment for internal-only text.');
    process.exit(1);
  }
  console.log("Copy guard passed: no banned words in patient-facing text.");
}
