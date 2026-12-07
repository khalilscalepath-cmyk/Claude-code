import { eq } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { type DbHandle, openDb } from "@/db/client";
import { outboundMessages } from "@/db/schema";
import { createGate } from "@/modules/messaging/gate";
import { devProvider } from "@/modules/messaging/providers/dev";
import { makeClinic, makeContact } from "../support/db";

/**
 * The gate's per-contact lock and dedupe index under real concurrency: several
 * connections racing. In-memory PGlite runs one query at a time, so this needs a real
 * server — set TEST_DATABASE_URL (CI does). Skipped otherwise.
 */
const url = process.env.TEST_DATABASE_URL;

describe.skipIf(!url)("gate under real concurrency (Postgres)", () => {
  let h: DbHandle;
  const clock = () => new Date("2026-03-10T17:00:00Z"); // midday Chicago, a Tuesday
  beforeAll(async () => {
    h = openDb({ url: url as string });
    await h.migrate();
  });
  afterAll(async () => {
    await h?.close();
  });

  it("records one logical message once, however many callers race", async () => {
    const gate = createGate({ db: h.db, provider: devProvider, clock });
    const clinicId = await makeClinic(h, { slug: `race-dedupe-${Date.now()}` });
    const contactId = await makeContact(h, clinicId);
    const results = await Promise.all(
      Array.from({ length: 25 }, () =>
        gate.send({
          clinicId,
          contactId,
          kind: "appointment_reminder",
          channel: "sms",
          body: "Reminder",
          dedupeKey: "reminder:appt-1:24h",
        }),
      ),
    );
    const rows = await h.db
      .select()
      .from(outboundMessages)
      .where(eq(outboundMessages.contactId, contactId));
    expect(rows).toHaveLength(1);
    expect(results.filter((r) => r.status === "sent")).toHaveLength(1);
  });

  it("never exceeds the contact's daily cap when sends race", async () => {
    const gate = createGate({ db: h.db, provider: devProvider, clock });
    const clinicId = await makeClinic(h, { slug: `race-cap-${Date.now()}`, contactDailyCap: 6 });
    const contactId = await makeContact(h, clinicId);
    await Promise.all(
      Array.from({ length: 20 }, (_, i) =>
        gate.send({
          clinicId,
          contactId,
          kind: "appointment_reminder",
          channel: "sms",
          body: `Reminder ${i}`,
          dedupeKey: `reminder:appt-${i}:24h`,
        }),
      ),
    );
    const rows = await h.db
      .select()
      .from(outboundMessages)
      .where(eq(outboundMessages.contactId, contactId));
    expect(rows.filter((r) => r.status === "sent")).toHaveLength(6);
    expect(
      rows.filter((r) => r.status === "deferred" && r.reason === "contact_daily_cap"),
    ).toHaveLength(14);
  });
});
