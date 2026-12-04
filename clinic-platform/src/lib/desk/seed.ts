/**
 * [DEMO DATA] bookings for the front-desk screen on the demo site, so it shows a believable
 * day on a sales call: two new requests, today's visits, the week ahead and the last few days.
 *
 * Demo clinics only, in the sandbox or the database. Once per clinic per day (clinic time): the
 * next day's first desk load swaps the old [DEMO DATA] patients for a fresh set, so the demo day
 * is always today. Reset on the Demo page clears them and the next desk load seeds again.
 * Bookings made on the demo pages are never touched by the daily swap.
 *
 * The patients and numbers are made up, and messages to them are only ever recorded, even when
 * WhatsApp keys are set (see DEMO_SEED_SOURCE in dispatch.ts).
 */
import type { ClientConfig } from "@/config/client.config";
import { DEMO_SEED_SOURCE } from "@/lib/followup/dispatch";
import { fixedReference, makeReference, randomCode } from "@/lib/leads/reference";
import type { Lead, LeadStatus, NewLead, VisitKind, Store } from "@/lib/leads/types";
import { visitMessage } from "@/lib/messaging/visit-templates";
import { addDays, toMinutes, weekdayOf, type TimeWindowId } from "@/lib/schedule";
import { localParts, monthWindows, morningOf, zonedTime } from "@/lib/zoned";

const MIN = 60_000;
const HOUR = 60 * MIN;
const DAY = 24 * HOUR;

/** [DEMO DATA] made-up patients. Numbers are in a range no mobile uses. */
const PEOPLE = [
  "Amaka Obi",
  "Tunde Bakare",
  "Zainab Musa",
  "Chidi Okafor",
  "Halima Bello",
  "Ifeoma Nwosu",
  "Segun Adeyemi",
  "Musa Danjuma",
  "Ngozi Eze",
  "Emeka Nnaji",
  "Bola Adeleke",
  "Kemi Lawal",
  "Grace Okon",
  "Yusuf Garba",
  "Funmi Alade",
  "Obinna Uche",
  "Aisha Sani",
] as const;
const phoneOf = (i: number) => `+234800000${String(1000 + i).slice(-4)}`;

function windowFor(minutes: number): TimeWindowId {
  return minutes < 12 * 60 ? "morning" : minutes < 16 * 60 ? "afternoon" : "evening";
}

/** The nth open day from `today` (0 = today if open), or going back with negative n. */
function openDay(client: ClientConfig, today: string, n: number): string {
  const step = n < 0 ? -1 : 1;
  let found = 0;
  for (let i = n < 0 ? -1 : 0; Math.abs(i) < 60; i += step) {
    const date = addDays(today, i);
    if (!client.hours[weekdayOf(date)]) continue;
    if (found === Math.abs(n) - (n < 0 ? 1 : 0)) return date;
    found++;
  }
  return addDays(today, n);
}

/** A time on that day inside opening hours: `fraction` of the way from opening to an hour before closing. */
function timeOn(client: ClientConfig, date: string, fraction: number): Date {
  const hours = client.hours[weekdayOf(date)] ?? { open: "09:00", close: "17:00" };
  const open = toMinutes(hours.open);
  const last = Math.max(open, toMinutes(hours.close) - 60);
  const minutes = Math.round((open + (last - open) * fraction) / 30) * 30;
  return zonedTime(date, minutes, client.timeZone);
}

const running = ((globalThis as unknown as { __deskSeeding?: Map<string, Promise<boolean>> }).__deskSeeding ??= new Map());

/**
 * The reference of the day's first [DEMO DATA] patient. It is the same for a clinic all day, and
 * references are unique, so with several servers running only the one that saves it seeds.
 */
export function seedMarker(client: ClientConfig, today: string): string {
  return fixedReference(client.clinic.shortName, `demo-seed|${client.id}|${today}`);
}

/**
 * Seed once per demo clinic per day; two screens opening at the same moment share one run on a
 * server, and the day's marker stops a second server from seeding too. True when it seeded.
 */
export function seedDeskDemo(store: Store, client: ClientConfig, now: Date = new Date()): Promise<boolean> {
  if (client.mode !== "demo") return Promise.resolve(false);
  const inFlight = running.get(client.id);
  if (inFlight) return inFlight;
  const job = seedOnce(store, client, now).finally(() => running.delete(client.id));
  running.set(client.id, job);
  return job;
}

async function seedOnce(store: Store, client: ClientConfig, now: Date): Promise<boolean> {
  const today = localParts(now, client.timeZone).date;
  const marker = seedMarker(client, today);
  const existing = await store.leads.list({ clientId: client.id, limit: 500 });
  if (existing.some((l) => l.reference === marker)) return false;

  const services = client.services;
  const service = (i: number) => services[i % services.length];
  const recallService = services.find((s) => s.recallAfterDays) ?? services[0];
  const { start } = monthWindows(client.timeZone, now);

  let person = 0;
  type AddOptions = {
    status: LeadStatus;
    createdAt: Date;
    serviceIndex?: number;
    serviceId?: string;
    appointmentAt?: Date | null;
    preferred?: { date: string; window: TimeWindowId };
    source?: string;
    reply?: number | null;
    remindersConsent?: boolean;
    consent?: boolean;
    name?: string;
    phoneIndex?: number;
    extra?: Partial<Lead>;
  };
  /** The booking to save (takes the next made-up patient unless phoneIndex is given). */
  function build(opts: AddOptions): NewLead {
    const index = opts.phoneIndex ?? person++;
    const svc = opts.serviceId ? services.find((s) => s.id === opts.serviceId) ?? service(0) : service(opts.serviceIndex ?? index);
    const appointmentAt = opts.appointmentAt ?? null;
    const preferred = opts.preferred ?? {
      date: appointmentAt ? localParts(appointmentAt, client.timeZone).date : today,
      window: appointmentAt ? windowFor(localParts(appointmentAt, client.timeZone).minutes) : "morning",
    };
    const confirmed = appointmentAt && opts.status !== "new" ? new Date(Math.min(opts.createdAt.getTime() + 25 * MIN, now.getTime())) : null;
    return {
      reference: makeReference(client.clinic.shortName),
      clientId: client.id,
      locationId: null,
      createdAt: opts.createdAt,
      // Always a demo_seed source, so these made-up patients are never messaged for real.
      source: opts.source ? `${DEMO_SEED_SOURCE}_${opts.source}` : DEMO_SEED_SOURCE,
      landingPath: null,
      utm: null,
      treatmentId: svc.id,
      treatmentName: svc.name,
      preferredDate: preferred.date,
      preferredWindow: preferred.window,
      voucherCode: null,
      name: opts.name ?? PEOPLE[index % PEOPLE.length],
      phone: phoneOf(index),
      channel: client.primaryChannel,
      consent: opts.consent ?? true,
      consentAt: opts.createdAt,
      consentSource: opts.source === "desk" ? "desk" : "website",
      remindersConsent: opts.remindersConsent ?? false,
      remindersConsentAt: opts.remindersConsent ? opts.createdAt : null,
      status: opts.status,
      appointmentAt,
      confirmedAt: confirmed,
      statusChangedAt: confirmed ?? opts.createdAt,
      ...opts.extra,
    };
  }
  /** Record how fast the clinic replied, then read the booking back. */
  async function finish(lead: Lead, opts: AddOptions): Promise<Lead> {
    if (opts.reply != null) await store.leads.recordResponse(lead.id, new Date(opts.createdAt.getTime() + opts.reply * 1000), opts.reply);
    return (await store.leads.get(lead.id)) ?? lead;
  }
  async function add(opts: AddOptions): Promise<Lead> {
    return finish(await store.leads.create(build(opts)), opts);
  }

  /** A message that already went out: a recorded message plus a finished queue row. */
  async function sent(kind: VisitKind, lead: Lead, at: Date) {
    const msg = visitMessage(kind, client, lead, at, { recallDays: recallService.recallAfterDays ?? 182 });
    const message = await store.messages.create({
      clientId: client.id,
      leadId: lead.id,
      direction: "out",
      channel: client.primaryChannel,
      kind,
      to: lead.phone,
      body: msg.preview,
      template: null,
      provider: "sandbox",
      providerMessageId: null,
      status: "sandbox",
      error: null,
      createdAt: at,
      sentAt: at,
    });
    const row = await store.scheduled.enqueue({
      clientId: client.id,
      leadId: lead.id,
      kind,
      dueAt: at,
      dedupeKey: `${lead.id}:${kind}:${lead.appointmentAt?.toISOString() ?? "seed"}`,
      appointmentAt: lead.appointmentAt,
    });
    if (row && (await store.scheduled.claim(row.id, at))) await store.scheduled.finish(row.id, { status: "sent", messageId: message.id }, at);
  }
  async function queue(kind: VisitKind, lead: Lead, dueAt: Date) {
    await store.scheduled.enqueue({
      clientId: client.id,
      leadId: lead.id,
      kind,
      dueAt,
      dedupeKey: `${lead.id}:${kind}:${lead.appointmentAt?.toISOString() ?? "seed"}`,
      appointmentAt: lead.appointmentAt,
    });
  }

  // ---- Earlier patients: last month and before (for the numbers, not the list) ----
  const earlier = (daysAgo: number, i: number): AddOptions => ({
    status: "completed",
    createdAt: new Date(now.getTime() - daysAgo * DAY),
    serviceIndex: i,
    reply: 5 + (i % 4),
    appointmentAt: new Date(now.getTime() - (daysAgo - 2) * DAY),
    extra: { completedAt: new Date(now.getTime() - (daysAgo - 2) * DAY) },
  });
  const prev = (daysAgo: number, i: number) => add(earlier(daysAgo, i));
  person = 13;
  // The first patient carries the day's marker. If it's taken, another server is seeding today.
  const first = earlier(31, 1);
  const claimed = await store.leads.createUnique({ ...build(first), reference: marker });
  if (!claimed) return false;
  await finish(claimed, first);
  // An earlier day's [DEMO DATA] patients, and anything done to them, make way for today's.
  await store.clearBookings({ clientIds: [client.id], source: DEMO_SEED_SOURCE, keepLeadId: claimed.id });
  await prev(33, 2);
  await prev(36, 3);

  // ---- Recall: two past patients reminded this month, one booked again ----
  const recallAt = new Date(Math.max(start.getTime() + 2 * HOUR, now.getTime() - 30 * HOUR));
  const musaOld = await add({
    status: "completed",
    createdAt: new Date(now.getTime() - 190 * DAY),
    serviceId: recallService.id,
    phoneIndex: 7,
    remindersConsent: true,
    appointmentAt: new Date(now.getTime() - 188 * DAY),
    extra: { completedAt: new Date(now.getTime() - 188 * DAY), statusChangedAt: new Date(now.getTime() - 188 * DAY) },
  });
  await sent("recall", musaOld, recallAt);
  const graceOld = await add({
    status: "completed",
    createdAt: new Date(now.getTime() - 200 * DAY),
    serviceId: recallService.id,
    phoneIndex: 12,
    remindersConsent: true,
    appointmentAt: new Date(now.getTime() - 198 * DAY),
    extra: { completedAt: new Date(now.getTime() - 198 * DAY), statusChangedAt: new Date(now.getTime() - 198 * DAY) },
  });
  await sent("recall", graceOld, new Date(recallAt.getTime() + 5 * MIN));

  // ---- Recent: the last few days ----
  const d1 = openDay(client, today, -1);
  const d2 = openDay(client, today, -2);
  const ngoziAt = timeOn(client, d2, 0.3);
  const ngozi = await add({
    status: "completed",
    createdAt: new Date(ngoziAt.getTime() - 3 * DAY),
    phoneIndex: 8,
    serviceId: recallService.id,
    reply: 4,
    remindersConsent: true,
    appointmentAt: ngoziAt,
    extra: {
      completedAt: new Date(ngoziAt.getTime() + 50 * MIN),
      statusChangedAt: new Date(ngoziAt.getTime() + 50 * MIN),
      reviewCode: randomCode(10),
      referralCode: randomCode(7),
      feedback: "great",
      feedbackAt: new Date(ngoziAt.getTime() + 2 * HOUR),
    },
  });
  await sent("review", ngozi, new Date(ngoziAt.getTime() + 52 * MIN));
  const ngoziOpened = await store.leads.update(ngozi.id, { reviewOpenedAt: new Date(ngoziAt.getTime() + 2 * HOUR + 3 * MIN) });
  if (ngozi.remindersConsent && recallService.recallAfterDays) await queue("recall", ngoziOpened ?? ngozi, morningOf(d2, recallService.recallAfterDays, client.timeZone));

  const emekaAt = timeOn(client, d1, 0.6);
  const emeka = await add({
    status: "completed",
    createdAt: new Date(emekaAt.getTime() - 2 * DAY),
    phoneIndex: 9,
    serviceIndex: 2,
    reply: 7,
    appointmentAt: emekaAt,
    extra: { completedAt: new Date(emekaAt.getTime() + 40 * MIN), statusChangedAt: new Date(emekaAt.getTime() + 40 * MIN), reviewCode: randomCode(10) },
  });
  await sent("review", emeka, new Date(emekaAt.getTime() + 42 * MIN));
  await queue("review_reminder", emeka, morningOf(localParts(emekaAt, client.timeZone).date, 3, client.timeZone));

  const bolaAt = timeOn(client, d1, 0.2);
  const bola = await add({
    status: "no_show",
    createdAt: new Date(bolaAt.getTime() - 4 * DAY),
    phoneIndex: 10,
    serviceIndex: 3,
    reply: 6,
    appointmentAt: bolaAt,
    extra: { statusChangedAt: new Date(bolaAt.getTime() + 90 * MIN) },
  });
  await sent("no_show", bola, new Date(bolaAt.getTime() + 92 * MIN));

  const kemiAt = timeOn(client, openDay(client, today, 2), 0.5);
  await add({
    status: "cancelled",
    createdAt: new Date(now.getTime() - 3 * DAY),
    phoneIndex: 11,
    serviceIndex: 4,
    reply: 5,
    appointmentAt: kemiAt,
    extra: { statusChangedAt: new Date(now.getTime() - 26 * HOUR) },
  });

  // ---- Coming up ----
  const ifeomaAt = timeOn(client, openDay(client, today, 1), 0.1);
  const ifeoma = await add({ status: "booked", createdAt: new Date(now.getTime() - 2 * DAY - 3 * HOUR), phoneIndex: 5, serviceIndex: 0, reply: 5, appointmentAt: ifeomaAt, remindersConsent: true });
  await sent("booked", ifeoma, ifeoma.confirmedAt ?? new Date(now.getTime() - 2 * DAY));
  await queue("reminder", ifeoma, morningOf(localParts(ifeomaAt, client.timeZone).date, -1, client.timeZone));

  const segunAt = timeOn(client, openDay(client, today, 3), 0.5);
  const segun = await add({ status: "booked", createdAt: new Date(now.getTime() - 20 * HOUR), phoneIndex: 6, serviceIndex: 5, source: "desk", appointmentAt: segunAt });
  await sent("booked", segun, segun.confirmedAt ?? new Date(now.getTime() - 20 * HOUR));
  await queue("reminder", segun, morningOf(localParts(segunAt, client.timeZone).date, -1, client.timeZone));

  const musaAt = timeOn(client, openDay(client, today, 5), 0.7);
  const musa = await add({
    status: "booked",
    createdAt: new Date(recallAt.getTime() + 40 * MIN),
    phoneIndex: 7,
    serviceId: recallService.id,
    reply: 3,
    appointmentAt: musaAt,
    remindersConsent: true,
  });
  await sent("booked", musa, musa.confirmedAt ?? new Date(recallAt.getTime() + HOUR));
  await queue("reminder", musa, morningOf(localParts(musaAt, client.timeZone).date, -1, client.timeZone));

  // ---- Today ----
  if (client.hours[weekdayOf(today)]) {
    const zainab = await add({
      status: "booked",
      createdAt: new Date(now.getTime() - 3 * DAY),
      phoneIndex: 2,
      serviceIndex: 0,
      reply: 4,
      appointmentAt: timeOn(client, today, 0.15),
      remindersConsent: true,
      extra: { patientConfirmedAt: new Date(now.getTime() - 20 * HOUR) },
    });
    await sent("reminder", zainab, new Date(now.getTime() - 22 * HOUR));
    const chidi = await add({ status: "booked", createdAt: new Date(now.getTime() - 4 * DAY), phoneIndex: 3, serviceIndex: 2, reply: 8, appointmentAt: timeOn(client, today, 0.5) });
    await sent("reminder", chidi, new Date(now.getTime() - 22 * HOUR));
    await add({
      status: "booked",
      createdAt: new Date(now.getTime() - 26 * HOUR),
      phoneIndex: 4,
      serviceIndex: 1,
      reply: 5,
      appointmentAt: timeOn(client, today, 0.85),
      extra: { referredByLeadId: ngozi.id },
    });
  }

  // ---- New requests waiting for a time ----
  const tomorrow = openDay(client, today, 1);
  await add({ status: "new", createdAt: new Date(now.getTime() - 50 * MIN), phoneIndex: 1, serviceIndex: 1, reply: 6, preferred: { date: openDay(client, today, 2), window: "afternoon" } });
  await add({ status: "new", createdAt: new Date(now.getTime() - 6 * MIN), phoneIndex: 0, serviceIndex: 0, reply: 4, preferred: { date: tomorrow, window: "morning" } });
  return true;
}
