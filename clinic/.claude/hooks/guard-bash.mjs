#!/usr/bin/env node
// PreToolUse (Bash): refuse the few commands that do lasting damage or leak secrets.
import { block, readInput } from "./_lib.mjs";

const cmd = String(readInput().tool_input?.command ?? "");

const RULES = [
  [
    /\bdrizzle-kit\s+push\b/,
    "Never push the schema straight to a database. Run pnpm db:generate, review the SQL, commit it, then pnpm db:migrate.",
  ],
  [
    /\bgit\s+push\b[^;&|]*\s(--force(?!-with-lease)\b|-f\b)/,
    "No force pushes. If the branch moved, fetch and merge instead.",
  ],
  [
    /\bgit\s+(commit|push)\b[^;&|]*--no-verify\b/,
    "Git hooks are the safety net (secret scan, lint, tests). Fix what they report instead of skipping them.",
  ],
  [
    /\b(cat|less|more|head|tail|bat|nl|strings|xxd|source)\s+[^;&|]*\.env(?!\.example)(\.[\w-]+)?(?=[\s"']|$)/,
    "Don't print .env files: their values would land in the transcript. Check variable names in .env.example or src/lib/env.ts.",
  ],
  [
    // `env` / `printenv` run as a command with no arguments — not ".env|…" inside a
    // pattern, and not `env FOO=1 cmd`.
    /(?:^|[;&|(]\s*|\s)(?:printenv|env)\s*(?=$|[|;&)])/,
    "Don't dump the environment: it may contain secrets. Ask for a specific, non-secret variable instead.",
  ],
];

for (const [re, reason] of RULES) if (re.test(cmd)) block(reason);
