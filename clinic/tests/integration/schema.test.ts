import { sql } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { DbHandle } from "@/db/client";
import { clinics, contacts } from "@/db/schema";
import { seedSampleClinic } from "@/db/seed";
import { freshDb, makeClinic } from "../support/db";

let h: DbHandle;
beforeAll(async () => {
  h = await freshDb();
});
afterAll(async () => {
  await h.close();
});

describe("schema", () => {
  it("has row-level security switched on for every table", async () => {
    const result = await h.db.execute(sql`
      select c.relname as name, c.relrowsecurity as rls
      from pg_class c join pg_namespace n on n.oid = c.relnamespace
      where n.nspname = 'public' and c.relkind = 'r'`);
    const rows = (result as unknown as { rows: { name: string; rls: boolean }[] }).rows;
    expect(rows.length).toBeGreaterThanOrEqual(8);
    expect(rows.filter((r) => !r.rls)).toEqual([]);
  });

  it("rejects an invalid sending window and slug", async () => {
    await expect(
      h.db.insert(clinics).values({
        slug: "bad-window",
        name: "x",
        timezone: "UTC",
        sendWindowStartMinute: 1200,
        sendWindowEndMinute: 540,
      }),
    ).rejects.toThrow();
    await expect(
      h.db.insert(clinics).values({ slug: "Not A Slug", name: "x", timezone: "UTC" }),
    ).rejects.toThrow();
  });

  it("only stores phone numbers in E.164", async () => {
    const clinicId = await makeClinic(h);
    await expect(
      h.db
        .insert(contacts)
        .values({ clinicId, kind: "lead", firstName: "A", phoneE164: "312-555-0142" }),
    ).rejects.toThrow();
  });

  it("keeps one contact per phone number per clinic", async () => {
    const clinicId = await makeClinic(h);
    const row = { clinicId, kind: "lead" as const, firstName: "A", phoneE164: "+13125550111" };
    await h.db.insert(contacts).values(row);
    await expect(h.db.insert(contacts).values(row)).rejects.toThrow();
  });
});

describe("sample seed", () => {
  it("replays the sample day with every kind of decision", async () => {
    const { results } = await seedSampleClinic(h.db, { day: new Date("2026-03-10T17:00:00Z") });
    const summary = results.map((r) => `${r.status}${"reason" in r ? `:${r.reason}` : ""}`);
    expect(summary).toEqual([
      "sent",
      "deferred:quiet_hours",
      "sent",
      "blocked:duplicate",
      "sent",
      "deferred:marketing_gap",
      "blocked:opted_out",
      "blocked:no_consent",
      "sent",
      "deferred:quiet_hours",
      "blocked:no_consent",
      "sent",
    ]);
  });

  it("is idempotent", async () => {
    await seedSampleClinic(h.db, { day: new Date("2026-03-10T17:00:00Z") });
    const { results } = await seedSampleClinic(h.db, { day: new Date("2026-03-10T17:00:00Z") });
    expect(results).toHaveLength(12);
  });
});
