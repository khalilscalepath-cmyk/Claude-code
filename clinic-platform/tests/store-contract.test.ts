/**
 * The same checks against the in-memory sandbox and, when TEST_DATABASE_URL is set, a real
 * Postgres database (migrated from drizzle/). Guards the "never sent twice" promises.
 */
import assert from "node:assert/strict";
import { after, describe, it } from "node:test";
import type { Store } from "@/lib/leads/types";

delete process.env.WHATSAPP_TOKEN;
delete process.env.RESEND_API_KEY;
const TEST_DB = process.env.TEST_DATABASE_URL;
delete process.env.DATABASE_URL;

async function memoryStore(): Promise<Store> {
  const { createMemoryStore } = await import("@/lib/leads/memory-store");
  return createMemoryStore();
}

async function databaseStore(): Promise<Store> {
  process.env.DATABASE_URL = TEST_DB;
  const { drizzle } = await import("drizzle-orm/postgres-js");
  const { migrate } = await import("drizzle-orm/postgres-js/migrator");
  const { default: postgres } = await import("postgres");
  const sql = postgres(TEST_DB!, { prepare: false, max: 1, onnotice: () => {} });
  await migrate(drizzle(sql), { migrationsFolder: "drizzle" });
  await sql.end();
  const { createPostgresStore } = await import("@/lib/leads/postgres-store");
  return createPostgresStore();
}

let seq = 0;
const newLead = (clientId = "demo-dental") => ({
  reference: `BSD-T${String(Date.now()).slice(-4)}${seq++}`,
  clientId,
  locationId: null,
  createdAt: new Date("2026-12-01T09:00:00Z"),
  source: "website",
  landingPath: null,
  utm: null,
  treatmentId: "scale-polish",
  treatmentName: "Check-up, scale and polish",
  preferredDate: "2026-12-03",
  preferredWindow: "morning" as const,
  voucherCode: null,
  name: "Test Patient",
  phone: `+23480312${String(Date.now()).slice(-3)}${seq}`.slice(0, 14),
  channel: "whatsapp" as const,
  consent: true,
  consentAt: new Date("2026-12-01T09:00:00Z"),
});

for (const [name, make] of [
  ["sandbox", memoryStore],
  ["database", databaseStore],
] as const) {
  describe(`store contract: ${name}`, { skip: name === "database" && !TEST_DB ? "set TEST_DATABASE_URL to run" : false }, () => {
    let store: Store;
    after(async () => {
      if (name === "database") {
        const { getDb } = await import("@/lib/db/client");
        await (getDb() as unknown as { $client: { end(): Promise<void> } } | null)?.$client.end();
      }
    });

    it("creates a lead with the later fields empty, and updates them", async () => {
      store = await make();
      const lead = await store.leads.create(newLead());
      assert.equal(lead.status, "new");
      assert.equal(lead.remindersConsent, false);
      assert.equal(lead.consentSource, "website");
      assert.equal(lead.appointmentAt, null);
      const at = new Date("2026-12-03T09:30:00Z");
      const updated = await store.leads.update(lead.id, { status: "booked", appointmentAt: at, reviewCode: `rc${lead.id.slice(0, 8)}` });
      assert.equal(updated?.status, "booked");
      assert.equal(updated?.appointmentAt?.toISOString(), at.toISOString());
      assert.equal((await store.leads.byReviewCode(`rc${lead.id.slice(0, 8)}`))?.id, lead.id);
      const between = await store.leads.appointmentsBetween(new Date("2026-12-03T00:00:00Z"), new Date("2026-12-04T00:00:00Z"), ["demo-dental"]);
      assert.ok(between.some((l) => l.id === lead.id));
    });

    it("queues once, lets one run claim, and re-queues after undo", async () => {
      const lead = await store.leads.create(newLead());
      const key = `${lead.id}:review`;
      const due = new Date("2026-12-03T10:00:00Z");
      const first = await store.scheduled.enqueue({ clientId: "demo-dental", leadId: lead.id, kind: "review", dueAt: due, dedupeKey: key });
      assert.ok(first);
      assert.equal(await store.scheduled.enqueue({ clientId: "demo-dental", leadId: lead.id, kind: "review", dueAt: due, dedupeKey: key }), null, "double tap");
      const [row] = (await store.scheduled.due(new Date("2026-12-03T10:00:01Z"))).filter((r) => r.leadId === lead.id);
      assert.equal(row.id, first.id);
      const claims = await Promise.all([store.scheduled.claim(row.id, due), store.scheduled.claim(row.id, due)]);
      assert.deepEqual(claims.sort(), [false, true], "only one run wins");
      await store.scheduled.finish(row.id, { status: "sent" }, due);
      assert.equal(await store.scheduled.enqueue({ clientId: "demo-dental", leadId: lead.id, kind: "review", dueAt: due, dedupeKey: key }), null, "sent stays sent");

      const other = await store.leads.create(newLead());
      const k2 = `${other.id}:review`;
      await store.scheduled.enqueue({ clientId: "demo-dental", leadId: other.id, kind: "review", dueAt: due, dedupeKey: k2 });
      assert.equal(await store.scheduled.cancel(other.id, ["review", "recall"], due), 1);
      assert.equal((await store.scheduled.due(new Date("2026-12-04T00:00:00Z"))).filter((r) => r.leadId === other.id).length, 0);
      const again = await store.scheduled.enqueue({ clientId: "demo-dental", leadId: other.id, kind: "review", dueAt: due, dedupeKey: k2 });
      assert.equal(again?.status, "queued", "Visit completed again after Undo");
    });

    it("filters messages by kind and counts several kinds at once", async () => {
      const lead = await store.leads.create(newLead());
      const since = new Date("2026-12-01T00:00:00Z");
      for (const kind of ["recall", "review_reminder", "faq"] as const) {
        await store.messages.create({
          clientId: "demo-dental", leadId: lead.id, direction: "out", channel: "whatsapp", kind, to: lead.phone,
          body: "x", template: null, provider: "sandbox", providerMessageId: null, status: "sandbox", error: null,
          createdAt: new Date("2026-12-02T09:00:00Z"),
        });
      }
      assert.equal(await store.messages.countSince({ to: lead.phone, kind: ["recall", "review_reminder"], since, statuses: ["sandbox"] }), 2);
      const listed = await store.messages.list({ leadId: lead.id, kinds: ["recall"], since });
      assert.equal(listed.length, 1);
    });
  });
}
