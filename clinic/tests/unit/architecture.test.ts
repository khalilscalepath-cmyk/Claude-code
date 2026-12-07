import { readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import { is } from "drizzle-orm";
import { getTableConfig, PgTable } from "drizzle-orm/pg-core";
import { describe, expect, it } from "vitest";
import * as schema from "@/db/schema";
import { TENANT_TABLES } from "@/db/tenant";

/**
 * Guards for the rules in CLAUDE.md that are easy to break by accident.
 * If one of these fails, fix the code — don't loosen the test without a decision record.
 */

const ROOT = process.cwd();
const SRC = path.join(ROOT, "src");

function filesUnder(dir: string, exts: string[]): string[] {
  return readdirSync(dir).flatMap((name) => {
    const full = path.join(dir, name);
    if (statSync(full).isDirectory()) return filesUnder(full, exts);
    return exts.some((e) => name.endsWith(e)) ? [full] : [];
  });
}

const rel = (f: string) => path.relative(ROOT, f);
const tables = (Object.values(schema) as unknown[]).filter((v): v is PgTable => is(v, PgTable));

describe("architecture", () => {
  it("only the messaging module can reach a provider (everything else goes through the gate)", () => {
    const offenders = filesUnder(SRC, [".ts", ".tsx"])
      .filter((f) => !rel(f).startsWith(path.join("src", "modules", "messaging")))
      .filter((f) => /from\s+["'][^"']*messaging\/providers/.test(readFileSync(f, "utf8")))
      .map(rel);
    // The seed replays the sample day with the dev adapter on a fake clock.
    expect(offenders.filter((f) => f !== path.join("src", "db", "seed.ts"))).toEqual([]);
  });

  it("every table except clinics is tenant-scoped with a NOT NULL clinic_id", () => {
    for (const table of tables) {
      const { name, columns } = getTableConfig(table);
      if (name === "clinics") continue;
      const clinicId = columns.find((c) => c.name === "clinic_id");
      expect(clinicId, `${name} needs clinic_id`).toBeDefined();
      expect(clinicId?.notNull, `${name}.clinic_id must be NOT NULL`).toBe(true);
    }
  });

  it("TENANT_TABLES lists every tenant table", () => {
    const listed = new Set(Object.values(TENANT_TABLES).map((t) => getTableConfig(t).name));
    const actual = tables.map((t) => getTableConfig(t).name).filter((n) => n !== "clinics");
    expect([...listed].sort()).toEqual(actual.sort());
  });

  it("every table enables row-level security", () => {
    for (const table of tables) {
      expect(getTableConfig(table).enableRLS, getTableConfig(table).name).toBe(true);
    }
  });

  it("no raw colours outside the token file (tokens only)", () => {
    const offenders = filesUnder(SRC, [".tsx", ".ts", ".css"])
      .filter((f) => !f.endsWith(path.join("ui", "tokens.css")))
      .filter((f) => !f.endsWith(path.join("ui", "contrast.ts")))
      .filter((f) => !f.endsWith(path.join("ui", "theme-color.ts")))
      .flatMap((f) => {
        const text = readFileSync(f, "utf8");
        const hits = text.match(/#[0-9a-fA-F]{3,8}\b|rgba?\(|hsla?\(|oklch\(/g) ?? [];
        return hits.length ? [`${rel(f)}: ${hits.join(", ")}`] : [];
      });
    expect(offenders).toEqual([]);
  });

  it("no tech buzzwords in user-facing UI copy", () => {
    const banned =
      /\b(AI|A\.I\.|chatbot|bot|automated|automation|robot|smart|powered by|seamless|effortless|leverage|revolutioni[sz]e|supercharge|unlock)\b/i;
    const offenders = filesUnder(path.join(SRC, "app"), [".tsx"])
      .concat(filesUnder(path.join(SRC, "ui"), [".tsx"]))
      .filter((f) => !f.includes(`${path.sep}(internal)${path.sep}`))
      .flatMap((f) => {
        // Look at JSX text and string literals only, not comments.
        const text = readFileSync(f, "utf8")
          .replace(/\/\*[\s\S]*?\*\//g, "")
          .replace(/^\s*\/\/.*$/gm, "");
        const m = text.match(banned);
        return m ? [`${rel(f)}: "${m[0]}"`] : [];
      });
    expect(offenders).toEqual([]);
  });

  it("migrations are committed SQL, and nobody uses drizzle-kit push", () => {
    const pkg = readFileSync(path.join(ROOT, "package.json"), "utf8");
    expect(pkg).not.toMatch(/drizzle-kit push/);
    const journal = JSON.parse(
      readFileSync(path.join(SRC, "db", "migrations", "meta", "_journal.json"), "utf8"),
    ) as { entries: { tag: string }[] };
    for (const { tag } of journal.entries) {
      expect(statSync(path.join(SRC, "db", "migrations", `${tag}.sql`)).isFile()).toBe(true);
    }
  });
});
