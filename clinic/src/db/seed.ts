import { TZDate } from "@date-fns/tz";
import { eq } from "drizzle-orm";
import { optOut, recordConsent } from "@/modules/consent";
import { createGate, type GateResult } from "@/modules/messaging/gate";
import { devProvider } from "@/modules/messaging/providers/dev";
import { SAMPLE_CLINIC, SAMPLE_CONTACTS, SAMPLE_STAFF } from "@/sample/clinic";
import type { Db } from "./client";
import { auditLog, clinics, contacts, staffMembers } from "./schema";
import { asClinicId, type ClinicId } from "./tenant";

/**
 * Seeds the synthetic sample clinic and replays one sample day of messages through the real
 * gate, so /dev/outbox shows every kind of decision: sent, held for sending hours, held for
 * the marketing gap, blocked for STOP, blocked for no consent, and a duplicate.
 *
 * Idempotent: deletes the sample clinic (cascading to its rows) and recreates it.
 */
export async function seedSampleClinic(db: Db, options: { day?: Date } = {}) {
  await db.delete(clinics).where(eq(clinics.slug, SAMPLE_CLINIC.slug));

  const [clinic] = await db
    .insert(clinics)
    .values({
      slug: SAMPLE_CLINIC.slug,
      name: SAMPLE_CLINIC.name,
      timezone: SAMPLE_CLINIC.timezone,
      phone: SAMPLE_CLINIC.phone,
      reviewUrl: SAMPLE_CLINIC.reviewUrl,
    })
    .returning();
  if (!clinic) throw new Error("seed: clinic insert failed");
  const clinicId = asClinicId(clinic.id);

  await db.insert(staffMembers).values(SAMPLE_STAFF.map((s) => ({ ...s, clinicId })));

  const ids: Record<string, string> = {};
  for (const c of SAMPLE_CONTACTS) {
    const [row] = await db
      .insert(contacts)
      .values({
        clinicId,
        kind: c.kind,
        firstName: c.firstName,
        lastName: c.lastName,
        phoneE164: c.phone,
        email: c.email ?? null,
        timezone: c.timezone ?? null,
        firstTouch: { source: c.kind === "lead" ? "website" : "import", at: "sample" },
      })
      .returning({ id: contacts.id });
    if (!row) throw new Error("seed: contact insert failed");
    ids[c.key] = row.id;
    for (const purpose of c.consent) {
      await recordConsent(db, {
        clinicId,
        contactId: row.id,
        channel: "sms",
        purpose,
        status: "granted",
        method: purpose === "marketing" ? "web_form" : "booking_form",
        evidence:
          purpose === "marketing"
            ? "Sample form v1: 'Text me about openings and offers' (unchecked by default)"
            : "Sample booking form v1: 'Text me about this appointment'",
        recordedBy: "system:seed",
        capturedAt: new Date(Date.UTC(2026, 0, 15)),
      });
    }
  }

  const devon = SAMPLE_CONTACTS.find((c) => c.optedOut);
  if (devon) {
    await optOut(db, {
      clinicId,
      channel: "sms",
      address: devon.phone,
      reason: "stop_keyword",
      at: new Date(Date.UTC(2026, 5, 1)),
    });
  }

  const results = await replaySampleDay(db, clinicId, ids, options.day ?? new Date());

  await db.insert(auditLog).values({
    clinicId,
    actor: "system",
    action: "sample.seeded",
    metadata: { contacts: SAMPLE_CONTACTS.length, messages: results.length },
  });

  return { clinicId, contactIds: ids, results };
}

/** One sample day in the clinic's zone, replayed with a controllable clock. */
async function replaySampleDay(
  db: Db,
  clinicId: ClinicId,
  ids: Record<string, string>,
  day: Date,
): Promise<GateResult[]> {
  const local = new TZDate(day.getTime(), SAMPLE_CLINIC.timezone);
  const at = (h: number, m: number) =>
    new Date(
      new TZDate(
        local.getFullYear(),
        local.getMonth(),
        local.getDate(),
        h,
        m,
        0,
        0,
        SAMPLE_CLINIC.timezone,
      ).getTime(),
    );
  let now = at(7, 0);
  const gate = createGate({ db, provider: devProvider, clock: () => now });
  const id = (key: string) => {
    const v = ids[key];
    if (!v) throw new Error(`seed: unknown contact ${key}`);
    return v;
  };
  const name = SAMPLE_CLINIC.shortName;
  const results: GateResult[] = [];
  const run = async (time: Date, req: Parameters<typeof gate.send>[0]) => {
    now = time;
    results.push(await gate.send(req));
  };

  // 7:52 — Maya books online before work; confirmation goes immediately (reply to her action).
  await run(at(7, 52), {
    clinicId,
    contactId: id("maya"),
    kind: "booking_confirmation",
    channel: "sms",
    body: `${name}: You're booked for a cleaning on Thu at 9:30 AM. Change or add to calendar: https://example.com/a/sample`,
    dedupeKey: "confirm:sample-appt-1",
    respondsToInboundAt: at(7, 51),
  });
  // 8:30 Chicago = 6:30 in Los Angeles: Amara's reactivation waits for her own 9:00 AM.
  await run(at(8, 30), {
    clinicId,
    contactId: id("amara"),
    kind: "reactivation",
    channel: "sms",
    body: `${name}: Hi Amara, your skin check-in is due. Book a time: https://example.com/b/sample. Reply STOP to opt out.`,
    dedupeKey: "reactivation:sample-campaign:amara",
  });
  // 9:00 — reminder for Luis's appointment tomorrow.
  await run(at(9, 0), {
    clinicId,
    contactId: id("luis"),
    kind: "appointment_reminder",
    channel: "sms",
    body: `${name}: Reminder — your exam is tomorrow at 2:00 PM. Reply C to confirm or R to reschedule.`,
    dedupeKey: "reminder:24h:sample-appt-2",
  });
  // 9:01 — the same reminder fires again (retry bug) → recorded once, second is a duplicate.
  await run(at(9, 1), {
    clinicId,
    contactId: id("luis"),
    kind: "appointment_reminder",
    channel: "sms",
    body: `${name}: Reminder — your exam is tomorrow at 2:00 PM. Reply C to confirm or R to reschedule.`,
    dedupeKey: "reminder:24h:sample-appt-2",
  });
  // 10:15 — reactivation to Hannah (opted in to marketing) → sent.
  await run(at(10, 15), {
    clinicId,
    contactId: id("hannah"),
    kind: "reactivation",
    channel: "sms",
    body: `${name}: Hi Hannah, it's been about a year since your last cleaning. Book a time that suits you: https://example.com/b/sample. Reply STOP to opt out.`,
    dedupeKey: "reactivation:sample-campaign:hannah",
  });
  // 10:16 — a second marketing message to Hannah → held for the marketing gap.
  await run(at(10, 16), {
    clinicId,
    contactId: id("hannah"),
    kind: "reactivation",
    channel: "sms",
    body: `${name}: Whitening consults are free this month. Book here: https://example.com/b/sample. Reply STOP to opt out.`,
    dedupeKey: "reactivation:sample-whitening:hannah",
  });
  // 10:20 — reactivation to Devon, who texted STOP in June → blocked.
  await run(at(10, 20), {
    clinicId,
    contactId: id("devon"),
    kind: "reactivation",
    channel: "sms",
    body: `${name}: Hi Devon, it's been a while. Book a cleaning: https://example.com/b/sample. Reply STOP to opt out.`,
    dedupeKey: "reactivation:sample-campaign:devon",
  });
  // 10:25 — reactivation to Luis, who never opted in to marketing → blocked.
  await run(at(10, 25), {
    clinicId,
    contactId: id("luis"),
    kind: "reactivation",
    channel: "sms",
    body: `${name}: Hi Luis, it's been a while. Book a cleaning: https://example.com/b/sample. Reply STOP to opt out.`,
    dedupeKey: "reactivation:sample-campaign:luis",
  });
  // 16:40 — post-visit feedback request to Teresa → sent.
  await run(at(16, 40), {
    clinicId,
    contactId: id("teresa"),
    kind: "feedback_request",
    channel: "sms",
    body: `${name}: Thanks for coming in today, Teresa. How was your visit? It takes 10 seconds: https://example.com/f/sample`,
    dedupeKey: "feedback:sample-visit-3",
  });
  // 21:40 — Owen's inquiry came in at 18:05; the follow-up is held until morning.
  await run(at(21, 40), {
    clinicId,
    contactId: id("owen"),
    kind: "follow_up",
    channel: "sms",
    body: `${name}: Hi Owen, following up on your question about whitening. Want us to hold a time this week? https://example.com/b/sample`,
    dedupeKey: "followup:sample-inquiry-4:1",
  });
  // 21:55 — Sofia's web inquiry arrives at night; the instant reply goes out, but she gave
  // no permission for texts on the form → blocked (staff will see it and call instead).
  await run(at(21, 55), {
    clinicId,
    contactId: id("sofia"),
    kind: "inquiry_reply",
    channel: "sms",
    body: `${name}: Thanks, Sofia — we got your message and will call you after 8 AM. Book now if you like: https://example.com/b/sample`,
    dedupeKey: "inquiry:sample-5",
    respondsToInboundAt: at(21, 54),
  });
  // 22:10 — Grace calls after hours and hangs up; the missed-call reply goes out right away.
  await run(at(22, 10), {
    clinicId,
    contactId: id("grace"),
    kind: "missed_call_reply",
    channel: "sms",
    body: `${name}: Sorry we missed your call. Reply here with a good time, or book online: https://example.com/b/sample`,
    dedupeKey: "missedcall:sample-6",
    respondsToInboundAt: at(22, 9),
  });

  return results;
}
