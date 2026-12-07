import { spawnSync } from "node:child_process";
import path from "node:path";
import { describe, expect, it } from "vitest";

// The Claude Code guard hooks are code too: run them as Claude Code does (JSON on stdin,
// exit 2 = blocked) against commands and edits they must and must not stop.
const APP = path.resolve(__dirname, "../..");
const hook = (name: string, input: unknown) =>
  spawnSync("node", [path.join(APP, ".claude/hooks", name)], {
    input: JSON.stringify(input),
    encoding: "utf8",
  });

describe("guard-bash", () => {
  it.each([
    ["block", "pnpm exec drizzle-kit push"],
    ["block", "git push --force origin main"],
    ["block", "git push -f origin main"],
    ["block", "git commit -m wip --no-verify"],
    ["block", "cat .env"],
    ["block", "tail -n 5 clinic/.env.local"],
    ["block", "env | grep KEY"],
    ["block", "printenv"],
    ["allow", "git push --force-with-lease origin feature"],
    ["allow", "git push -u origin feature"],
    ["allow", "cat .env.example"],
    ["allow", 'grep -E "\\.env|tsbuildinfo" files.txt'],
    ["allow", "env FOO=1 node script.mjs"],
    ["allow", "pnpm db:generate && pnpm check"],
  ])("%s: %s", (want, command) => {
    const r = hook("guard-bash.mjs", { tool_input: { command } });
    expect(r.status === 2 ? "block" : "allow").toBe(want);
  });
});

describe("guard-edit", () => {
  const edit = (file: string, content: string) =>
    hook("guard-edit.mjs", { tool_input: { file_path: path.join(APP, file), content } });

  it("blocks env files but not the example", () => {
    expect(edit(".env", "X=1").status).toBe(2);
    expect(edit(".env.local", "X=1").status).toBe(2);
    expect(edit(".env.example", "X=").status).toBe(0);
  });

  it("blocks hand edits to the lockfile and to committed migrations", () => {
    expect(edit("pnpm-lock.yaml", "").status).toBe(2);
    const migration = edit("src/db/migrations/0000_init.sql", "-- changed");
    expect(migration.status).toBe(2);
    expect(migration.stderr).toContain("append-only");
    // A brand-new (uncommitted) migration file is fine.
    expect(edit("src/db/migrations/9999_new.sql", "select 1;").status).toBe(0);
  });

  it("blocks secret-shaped strings and says why without echoing them", () => {
    const key = ["sk_", "live_", "4eC39HqLyjWDarjtT1zdp7dc"].join("");
    const r = edit("src/lib/x.ts", `const k = "${key}";`);
    expect(r.status).toBe(2);
    expect(r.stderr).toContain("Stripe live key");
    expect(r.stderr).not.toContain(key);
  });

  it("allows ordinary edits and ignores files outside the app", () => {
    expect(edit("src/lib/x.ts", "export const a = 1;").status).toBe(0);
    const outside = hook("guard-edit.mjs", {
      tool_input: { file_path: path.join(APP, "../sites/demo/.env"), content: "X=1" },
    });
    expect(outside.status).toBe(0);
  });
});
