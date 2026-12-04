/**
 * The same checks against the in-memory sandbox and, when TEST_DATABASE_URL is set, a real
 * Postgres database (migrated from drizzle/). Guards the "never sent twice" promises.
 */
import assert from "node:assert/strict";
import { after, describe, it } from "node:test";
import { getClient } from "@/config/client.config";
import { seedDeskDemo, seedMarker } from "@/lib/desk/seed";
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

    it("createUnique saves a reference once and never retries with another", async () => {
      const input = newLead();
      const first = await store.leads.createUnique(input);
      assert.equal(first?.reference, input.reference);
      const phone = `+23480900${String(Date.now()).slice(-5)}`;
      assert.equal(await store.leads.createUnique({ ...input, phone }), null);
      assert.equal((await store.leads.listByPhone(input.clientId, phone)).length, 0, "nothing saved under a new reference");
    });

    it("clearBookings removes only what it's asked to, and keeps opt-outs", async () => {
      const [A, B] = ["clear-test-a", "clear-test-b"];
      await store.clearBookings({ clientIds: [A, B] }); // leftovers from an earlier run (database)
      const seeded = await store.leads.create({ ...newLead(A), source: "demo_seed_instagram_ad" });
      const marker = await store.leads.create({ ...newLead(A), source: "demo_seed" });
      const real = await store.leads.create(newLead(A));
      const lookalike = await store.leads.create({ ...newLead(A), source: "demoXseed_ad" }); // "_" is not a wildcard
      const other = await store.leads.create(newLead(B));
      const at = new Date("2026-12-02T09:00:00Z");
      const note = (clientId: string, leadId: string | null, to: string) =>
        store.messages.create({
          clientId, leadId, direction: leadId ? "out" : "in", channel: "whatsapp", kind: leadId ? "booked" : "inbound", to,
          body: "x", template: null, provider: "sandbox", providerMessageId: null, status: "sandbox", error: null, createdAt: at,
        });
      for (const lead of [seeded, marker, real, lookalike, other]) {
        await note(lead.clientId, lead.id, lead.phone);
        await store.scheduled.enqueue({ clientId: lead.clientId, leadId: lead.id, kind: "reminder", dueAt: at, dedupeKey: `${lead.id}:reminder:test` });
      }
      await note(A, null, real.phone); // a simulated reply with no booking
      await store.optOuts.add(A, real.phone, "test");

      // The daily swap: earlier [DEMO DATA] patients go, today's marker stays.
      assert.deepEqual(await store.clearBookings({ clientIds: [A], source: "demo_seed", keepLeadId: marker.id }), { leads: 1, messages: 1, scheduled: 1 });
      const left = (await store.leads.list({ clientId: A, limit: 50 })).map((l) => l.id).sort();
      assert.deepEqual(left, [marker.id, real.id, lookalike.id].sort());

      // Reset: everything at the demo clinic, including the reply with no booking.
      assert.deepEqual(await store.clearBookings({ clientIds: [A] }), { leads: 3, messages: 4, scheduled: 3 });
      assert.equal((await store.leads.list({ clientId: A })).length, 0);
      assert.equal((await store.messages.list({ clientId: A })).length, 0);
      assert.equal((await store.scheduled.list({ clientId: A })).length, 0);
      assert.equal(await store.optOuts.has(A, real.phone), true, "consent records stay");

      // Another clinic is untouched.
      assert.equal((await store.leads.list({ clientId: B })).length, 1);
      assert.equal((await store.messages.list({ clientId: B })).length, 1);
      assert.equal((await store.scheduled.list({ clientId: B })).length, 1);
      await store.clearBookings({ clientIds: [B] });
    });

    it("seeds the demo desk once a day, swaps in a fresh day, and only one server seeds", async () => {
      const clinic = { ...getClient("demo-dental"), id: "seed-test" };
      await store.clearBookings({ clientIds: [clinic.id] });
      const day1 = new Date("2026-12-03T10:00:00Z");

      // Two servers at once: each has its own in-process guard, so clear it between the calls.
      const one = seedDeskDemo(store, clinic, day1);
      (globalThis as { __deskSeeding?: Map<string, unknown> }).__deskSeeding?.clear();
      const two = seedDeskDemo(store, clinic, day1);
      assert.deepEqual((await Promise.all([one, two])).sort(), [false, true]);
      const first = await store.leads.list({ clientId: clinic.id, limit: 500 });
      assert.ok(first.length >= 15, `${first.length} made-up patients`);
      assert.equal(first.filter((l) => l.reference === seedMarker(clinic, "2026-12-03")).length, 1);
      assert.equal(await seedDeskDemo(store, clinic, new Date(day1.getTime() + 3 * 3_600_000)), false, "same day: kept");

      // The next day: a fresh set; a booking made on the demo page stays.
      const real = await store.leads.create(newLead(clinic.id));
      assert.equal(await seedDeskDemo(store, clinic, new Date("2026-12-04T09:00:00Z")), true);
      const second = await store.leads.list({ clientId: clinic.id, limit: 500 });
      assert.equal(second.length, first.length + 1, "the same number of made-up patients, plus the real booking");
      assert.ok(second.some((l) => l.id === real.id));
      assert.ok(second.every((l) => !first.some((f) => f.id === l.id)), "the earlier day's patients are gone");
      assert.ok(second.some((l) => l.reference === seedMarker(clinic, "2026-12-04")));
      const ids = new Set(second.map((l) => l.id));
      assert.ok((await store.messages.list({ clientId: clinic.id, limit: 500 })).every((m) => m.leadId === null || ids.has(m.leadId)));
      assert.ok((await store.scheduled.list({ clientId: clinic.id, limit: 500 })).every((r) => ids.has(r.leadId)));
      await store.clearBookings({ clientIds: [clinic.id] });
    });

    it("Reset on the Demo page clears the demo clinics only", { skip: name === "database" ? false : "the sandbox reset is in agency.test.ts" }, async () => {
      const { POST } = await import("@/app/api/agency/demo/reset/route");
      const { createSession, SESSION_COOKIE } = await import("@/lib/agency/auth");
      process.env.AGENCY_PIN = "fern-4821-lagoon";
      try {
        const demo = await store.leads.create(newLead("demo-medspa"));
        const live = await store.leads.create(newLead("reset-test-live"));
        await store.optOuts.add("demo-medspa", demo.phone, "test");
        const cookie = `${SESSION_COOKIE}=${(await createSession("fern-4821-lagoon")).value}`;
        const res = await POST(new Request("https://hub.test/api/agency/demo/reset", { method: "POST", headers: { cookie } }));
        assert.equal(res.status, 200);
        const body = await res.json();
        assert.equal(body.storage, "database");
        assert.ok(body.cleared.leads >= 1);
        assert.equal(await store.leads.get(demo.id), null);
        assert.equal((await store.leads.get(live.id))?.id, live.id, "a clinic that isn't a demo is never touched");
        assert.equal(await store.optOuts.has("demo-medspa", demo.phone), true);
        await store.clearBookings({ clientIds: ["reset-test-live"] });
      } finally {
        delete process.env.AGENCY_PIN;
      }
    });
  });
}
