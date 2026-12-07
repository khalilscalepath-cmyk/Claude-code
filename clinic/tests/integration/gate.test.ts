import { eq } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { DbHandle } from "@/db/client";
import { clinics, outboundMessages } from "@/db/schema";
import { optOut, recordConsent } from "@/modules/consent";
import { createGate, GateError } from "@/modules/messaging/gate";
import { devProvider } from "@/modules/messaging/providers/dev";
import type { MessagingProvider } from "@/modules/messaging/providers/types";
import { freshDb, makeClinic, makeContact } from "../support/db";

/** Chicago, 2026-03-10 (CDT, UTC-5). */
const chicago = (h: number, m = 0, day = 10) => new Date(Date.UTC(2026, 2, day, h + 5, m));

let h: DbHandle;
beforeAll(async () => {
  h = await freshDb();
});
afterAll(async () => {
  await h.close();
});

function gateAt(start: Date, provider: MessagingProvider = devProvider, paused = false) {
  let now = start;
  const gate = createGate({ db: h.db, provider, clock: () => now, globalPaused: () => paused });
  return { gate, setNow: (d: Date) => (now = d) };
}

const rowsFor = (contactId: string) =>
  h.db.select().from(outboundMessages).where(eq(outboundMessages.contactId, contactId));

describe("gate.send", () => {
  it("sends during hours and records the provider id", async () => {
    const clinicId = await makeClinic(h);
    const contactId = await makeContact(h, clinicId);
    const { gate } = gateAt(chicago(11));
    const r = await gate.send({
      clinicId,
      contactId,
      kind: "appointment_reminder",
      channel: "sms",
      body: "Reminder",
    });
    expect(r.status).toBe("sent");
    const [row] = await rowsFor(contactId);
    expect(row).toMatchObject({ status: "sent", provider: "dev", attempts: 1, purpose: "service" });
    expect(row?.providerMessageId).toBe(`dev_${row?.id}`);
    expect(row?.sentAt).toEqual(chicago(11));
  });

  it("holds a night-time reminder, then the dispatcher sends it at 9:00 — not before", async () => {
    const clinicId = await makeClinic(h);
    const contactId = await makeContact(h, clinicId);
    const { gate, setNow } = gateAt(chicago(21, 40));
    const r = await gate.send({
      clinicId,
      contactId,
      kind: "appointment_reminder",
      channel: "sms",
      body: "Reminder",
    });
    expect(r).toMatchObject({
      status: "deferred",
      reason: "quiet_hours",
      until: chicago(9, 0, 11),
    });

    setNow(chicago(8, 59, 11));
    expect((await gate.dispatchDue()).processed).toBe(0);

    setNow(chicago(9, 0, 11));
    expect(await gate.dispatchDue()).toMatchObject({ processed: 1, sent: 1 });
    const [row] = await rowsFor(contactId);
    expect(row).toMatchObject({ status: "sent", reason: null });
  });

  it("re-checks at dispatch: a STOP received overnight blocks the held message", async () => {
    const clinicId = await makeClinic(h);
    const contactId = await makeContact(h, clinicId, { phone: "+13125550177" });
    const { gate, setNow } = gateAt(chicago(22, 0));
    await gate.send({
      clinicId,
      contactId,
      kind: "reactivation",
      channel: "sms",
      body: "Come back",
    });
    await optOut(h.db, {
      clinicId,
      channel: "sms",
      address: "+13125550177",
      reason: "stop_keyword",
      at: chicago(23, 0),
    });

    setNow(chicago(9, 0, 11));
    expect(await gate.dispatchDue()).toMatchObject({ processed: 1, blocked: 1, sent: 0 });
    const [row] = await rowsFor(contactId);
    expect(row).toMatchObject({ status: "blocked", reason: "opted_out" });
  });

  it("re-checks at dispatch: consent withdrawn before a scheduled send blocks it", async () => {
    const clinicId = await makeClinic(h);
    const contactId = await makeContact(h, clinicId);
    const { gate, setNow } = gateAt(chicago(10));
    const r = await gate.send({
      clinicId,
      contactId,
      kind: "feedback_request",
      channel: "sms",
      body: "How was it?",
      notBefore: chicago(15),
    });
    expect(r).toMatchObject({ status: "deferred", reason: "scheduled" });
    await recordConsent(h.db, {
      clinicId,
      contactId,
      channel: "sms",
      purpose: "feedback",
      status: "revoked",
      method: "staff_entry",
      evidence: "Asked at front desk not to be texted for feedback",
      recordedBy: "staff:test",
      capturedAt: chicago(12),
    });
    setNow(chicago(15));
    await gate.dispatchDue();
    const [row] = await rowsFor(contactId);
    expect(row).toMatchObject({ status: "blocked", reason: "no_consent" });
  });

  it("records a logical message once, even when sent twice at the same moment", async () => {
    const clinicId = await makeClinic(h);
    const contactId = await makeContact(h, clinicId);
    const { gate } = gateAt(chicago(11));
    const req = {
      clinicId,
      contactId,
      kind: "appointment_reminder" as const,
      channel: "sms" as const,
      body: "Reminder",
      dedupeKey: "reminder:24h:appt-1",
    };
    const results = await Promise.all([gate.send(req), gate.send(req), gate.send(req)]);
    expect(results.filter((r) => r.status === "sent")).toHaveLength(1);
    expect(results.filter((r) => r.status === "blocked" && r.reason === "duplicate")).toHaveLength(
      2,
    );
    expect(await rowsFor(contactId)).toHaveLength(1);
  });

  it("allows the same dedupe key in two different clinics", async () => {
    const a = await makeClinic(h);
    const b = await makeClinic(h);
    const ca = await makeContact(h, a);
    const cb = await makeContact(h, b);
    const { gate } = gateAt(chicago(11));
    const base = {
      kind: "appointment_reminder" as const,
      channel: "sms" as const,
      body: "Hi",
      dedupeKey: "shared",
    };
    expect((await gate.send({ ...base, clinicId: a, contactId: ca })).status).toBe("sent");
    expect((await gate.send({ ...base, clinicId: b, contactId: cb })).status).toBe("sent");
  });

  it("spaces marketing to one person by the clinic's gap", async () => {
    const clinicId = await makeClinic(h);
    const contactId = await makeContact(h, clinicId);
    const { gate } = gateAt(chicago(10, 15));
    expect(
      (await gate.send({ clinicId, contactId, kind: "reactivation", channel: "sms", body: "One" }))
        .status,
    ).toBe("sent");
    const second = await gate.send({
      clinicId,
      contactId,
      kind: "reactivation",
      channel: "sms",
      body: "Two",
    });
    expect(second).toMatchObject({
      status: "deferred",
      reason: "marketing_gap",
      until: chicago(10, 15, 13),
    });
  });

  it("stops marketing at the clinic's daily cap but keeps service messages flowing", async () => {
    const clinicId = await makeClinic(h, { dailyMarketingCap: 1 });
    const p1 = await makeContact(h, clinicId);
    const p2 = await makeContact(h, clinicId);
    const { gate } = gateAt(chicago(11));
    await gate.send({ clinicId, contactId: p1, kind: "reactivation", channel: "sms", body: "Hi" });
    const capped = await gate.send({
      clinicId,
      contactId: p2,
      kind: "reactivation",
      channel: "sms",
      body: "Hi",
    });
    expect(capped).toMatchObject({
      status: "deferred",
      reason: "clinic_daily_cap",
      until: chicago(9, 0, 11),
    });
    const service = await gate.send({
      clinicId,
      contactId: p2,
      kind: "appointment_reminder",
      channel: "sms",
      body: "Reminder",
    });
    expect(service.status).toBe("sent");
  });

  it("caps messages per person per day; a direct reply over the cap is blocked as a loop", async () => {
    const clinicId = await makeClinic(h, { contactDailyCap: 2 });
    const contactId = await makeContact(h, clinicId);
    const { gate } = gateAt(chicago(11));
    const send = (kind: "appointment_reminder" | "inquiry_reply") =>
      gate.send({
        clinicId,
        contactId,
        kind,
        channel: "sms",
        body: "x",
        respondsToInboundAt: chicago(10, 59),
      });
    expect((await send("appointment_reminder")).status).toBe("sent");
    expect((await send("appointment_reminder")).status).toBe("sent");
    expect(await send("appointment_reminder")).toMatchObject({
      status: "deferred",
      reason: "contact_daily_cap",
    });
    expect(await send("inquiry_reply")).toMatchObject({
      status: "blocked",
      reason: "contact_daily_cap",
    });
  });

  it("honours both kill switches", async () => {
    const clinicId = await makeClinic(h);
    const contactId = await makeContact(h, clinicId);
    const paused = gateAt(chicago(11), devProvider, true).gate;
    expect(
      await paused.send({
        clinicId,
        contactId,
        kind: "appointment_reminder",
        channel: "sms",
        body: "x",
      }),
    ).toMatchObject({ status: "blocked", reason: "sending_paused" });

    await h.db.update(clinics).set({ sendingPaused: true }).where(eq(clinics.id, clinicId));
    const { gate } = gateAt(chicago(11));
    expect(
      await gate.send({
        clinicId,
        contactId,
        kind: "appointment_reminder",
        channel: "sms",
        body: "y",
      }),
    ).toMatchObject({ status: "blocked", reason: "sending_paused" });
  });

  it("blocks when the contact has no phone for an SMS", async () => {
    const clinicId = await makeClinic(h);
    const contactId = await makeContact(h, clinicId, { phone: null });
    const { gate } = gateAt(chicago(11));
    expect(
      await gate.send({
        clinicId,
        contactId,
        kind: "appointment_reminder",
        channel: "sms",
        body: "x",
      }),
    ).toMatchObject({ status: "blocked", reason: "no_address" });
  });

  it("records a provider failure without leaking the number into the error", async () => {
    const clinicId = await makeClinic(h);
    const contactId = await makeContact(h, clinicId, { phone: "+13125550188" });
    const failing: MessagingProvider = {
      name: "failing",
      send: async (p) => {
        throw new Error(`Carrier rejected ${p.to}`);
      },
    };
    const { gate } = gateAt(chicago(11), failing);
    const r = await gate.send({
      clinicId,
      contactId,
      kind: "appointment_reminder",
      channel: "sms",
      body: "x",
    });
    expect(r).toMatchObject({ status: "failed", reason: "provider_error" });
    const [row] = await rowsFor(contactId);
    expect(row?.lastError).toBe("Carrier rejected [phone]");
    expect(row?.attempts).toBe(1);
  });

  it("refuses a contact from another clinic (tenant separation)", async () => {
    const a = await makeClinic(h);
    const b = await makeClinic(h);
    const contactInB = await makeContact(h, b);
    const { gate } = gateAt(chicago(11));
    await expect(
      gate.send({
        clinicId: a,
        contactId: contactInB,
        kind: "appointment_reminder",
        channel: "sms",
        body: "x",
      }),
    ).rejects.toBeInstanceOf(GateError);
  });

  it("rejects malformed requests before touching the database", async () => {
    const clinicId = await makeClinic(h);
    const contactId = await makeContact(h, clinicId);
    const { gate } = gateAt(chicago(11));
    await expect(
      gate.send({ clinicId, contactId, kind: "appointment_reminder", channel: "sms", body: "   " }),
    ).rejects.toThrow();
    await expect(
      gate.send({
        clinicId,
        contactId,
        kind: "appointment_reminder",
        channel: "sms",
        body: "x".repeat(1601),
      }),
    ).rejects.toThrow();
  });
});
