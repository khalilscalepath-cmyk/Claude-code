import { TZDate } from "@date-fns/tz";
import { asc, eq } from "drizzle-orm";
import type { Metadata } from "next";
import { getDb } from "@/db/client";
import { clinics, contacts, outboundMessages } from "@/db/schema";
import { asClinicId, inClinic } from "@/db/tenant";
import { requireInternalRoutes } from "@/lib/internal";
import { maskPhone } from "@/lib/phone";
import { reasonLabel } from "@/modules/messaging/reasons";
import { SAMPLE_CLINIC } from "@/sample/clinic";
import { Stat, StatGrid } from "@/ui/Stat";
import { Tag, type TagTone } from "@/ui/Tag";

export const metadata: Metadata = { title: "Outbox" };
export const dynamic = "force-dynamic";

const KIND_LABELS: Record<string, string> = {
  booking_confirmation: "Booking confirmation",
  appointment_reminder: "Reminder",
  appointment_change: "Appointment change",
  inquiry_reply: "Reply to inquiry",
  missed_call_reply: "Missed-call reply",
  follow_up: "Follow-up",
  feedback_request: "Feedback request",
  referral_thanks: "Referral thank-you",
  reactivation: "Past-patient invite",
};

const STATUS: Record<string, { label: string; tone: TagTone }> = {
  sent: { label: "Sent", tone: "positive" },
  sending: { label: "Sending", tone: "accent" },
  deferred: { label: "Held", tone: "caution" },
  blocked: { label: "Not sent", tone: "neutral" },
  failed: { label: "Failed", tone: "critical" },
};

function clock(d: Date, tz: string): string {
  const t = new TZDate(d.getTime(), tz);
  const h = t.getHours();
  return `${h % 12 === 0 ? 12 : h % 12}:${String(t.getMinutes()).padStart(2, "0")} ${h < 12 ? "AM" : "PM"}`;
}

function dayAndClock(d: Date, tz: string): string {
  const t = new TZDate(d.getTime(), tz);
  const day = t.toLocaleDateString("en-US", { weekday: "short", timeZone: tz });
  return `${day} ${clock(d, tz)}`;
}

export default async function OutboxPage() {
  requireInternalRoutes();
  const db = getDb();
  const [clinic] = await db
    .select()
    .from(clinics)
    .where(eq(clinics.slug, SAMPLE_CLINIC.slug))
    .limit(1);

  if (!clinic) {
    return (
      <main className="mx-auto max-w-reading px-5 py-20">
        <h1 className="font-display text-4xl">Outbox</h1>
        <p className="mt-4 text-lg text-ink-muted">
          No sample data yet. Run <code className="text-ink">pnpm db:reset</code>, then reload.
        </p>
      </main>
    );
  }

  const clinicId = asClinicId(clinic.id);
  const rows = await db
    .select({
      id: outboundMessages.id,
      kind: outboundMessages.kind,
      status: outboundMessages.status,
      reason: outboundMessages.reason,
      body: outboundMessages.body,
      notBefore: outboundMessages.notBefore,
      createdAt: outboundMessages.createdAt,
      firstName: contacts.firstName,
      lastName: contacts.lastName,
      phone: contacts.phoneE164,
      contactTz: contacts.timezone,
    })
    .from(outboundMessages)
    .innerJoin(contacts, eq(contacts.id, outboundMessages.contactId))
    .where(inClinic(outboundMessages, clinicId))
    .orderBy(asc(outboundMessages.createdAt));

  const count = (s: string) => rows.filter((r) => r.status === s).length;
  const tz = clinic.timezone;

  return (
    <div className="mx-auto max-w-page px-5 md:px-10">
      <header className="flex flex-col gap-4 border-b border-line pt-14 pb-10 md:pt-20">
        <div className="flex flex-wrap items-center gap-3">
          <p className="text-sm text-ink-muted">Internal · {clinic.name}</p>
          <Tag tone="caution">Sample data</Tag>
        </div>
        <h1 className="font-display text-5xl text-ink">Outbox</h1>
        <p className="max-w-reading text-lg text-ink-muted">
          One sample day, replayed through the real send rules. Every message is recorded once, with
          what happened and why. Times are the clinic’s ({tz.replace("_", " ")}).
        </p>
      </header>

      <section aria-label="Summary" className="border-b border-line py-10">
        <StatGrid>
          <Stat label="Sent" value={count("sent")} />
          <Stat label="Held for later" value={count("deferred")} />
          <Stat label="Not sent" value={count("blocked")} note="Opted out or no permission" />
          <Stat label="Failed" value={count("failed")} />
        </StatGrid>
      </section>

      <main className="py-10">
        <ol className="flex flex-col divide-y divide-line border-y border-line">
          {rows.map((r) => {
            const status = STATUS[r.status] ?? { label: r.status, tone: "neutral" as TagTone };
            const held = r.status === "deferred";
            return (
              <li
                key={r.id}
                className="grid gap-3 py-6 md:grid-cols-[6.5rem_minmax(0,14rem)_minmax(0,1fr)] md:gap-8"
              >
                <p className="tabular text-base text-ink-muted">{clock(r.createdAt, tz)}</p>
                <div className="flex flex-col gap-1.5">
                  <p className="text-lg font-semibold text-ink">
                    {r.firstName} {r.lastName?.[0] ? `${r.lastName[0]}.` : ""}
                  </p>
                  <p className="tabular text-sm text-ink-subtle">
                    {r.phone ? maskPhone(r.phone) : "No phone"}
                    {r.contactTz ? ` · ${r.contactTz.split("/")[1]?.replace("_", " ")} time` : ""}
                  </p>
                  <p className="text-sm text-ink-muted">{KIND_LABELS[r.kind] ?? r.kind}</p>
                </div>
                <div className="flex min-w-0 flex-col gap-2.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <Tag tone={status.tone}>{status.label}</Tag>
                    {r.reason ? (
                      <span className="text-sm text-ink-muted">
                        {reasonLabel(r.reason)}
                        {held ? ` · ${dayAndClock(r.notBefore, tz)}` : ""}
                      </span>
                    ) : null}
                  </div>
                  <p className="text-base break-words text-ink">{r.body}</p>
                </div>
              </li>
            );
          })}
        </ol>
        <p className="mt-6 max-w-reading text-sm text-ink-subtle">
          Not shown: one duplicate reminder for Luis, refused before it was recorded — the same
          reminder can only ever exist once.
        </p>
      </main>
    </div>
  );
}
