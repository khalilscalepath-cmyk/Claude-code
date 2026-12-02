import { normalizePhone } from "@/lib/phone";
import { nowInTimeZone } from "@/lib/schedule";
import { prospectFields } from "./defaults";
import type { ProspectInput, ProspectPatch } from "./input";
import { ABUJA_AREAS, type AgencyStore, type ClinicType, type Prospect, type ProspectFields } from "./types";

export const AGENCY_TZ = "Africa/Lagos";
export const agencyToday = (now: Date = new Date()) => nowInTimeZone(AGENCY_TZ, now).date;

/** "+2348031234567" when it's a Nigerian mobile we can message, otherwise as typed. */
export function cleanPhone(value: string | null | undefined): string | null {
  if (!value) return null;
  return normalizePhone(value, "NG") ?? value.trim();
}

/** "https://instagram.com/foo/" → "@foo" */
export function cleanInstagram(value: string | null | undefined): string | null {
  if (!value) return null;
  const v = value.trim();
  const fromUrl = v.match(/instagram\.com\/([A-Za-z0-9._]+)/i);
  if (fromUrl) return `@${fromUrl[1]}`;
  return v.startsWith("@") ? v : /^[A-Za-z0-9._]+$/.test(v) ? `@${v}` : v;
}

function clean(input: ProspectInput | ProspectPatch): Partial<ProspectFields> {
  const out: Partial<ProspectFields> = {};
  for (const [key, value] of Object.entries(input)) {
    if (value === undefined || key === "tick") continue;
    (out as Record<string, unknown>)[key] = value;
  }
  if ("whatsapp" in out) out.whatsapp = cleanPhone(out.whatsapp);
  if ("phone" in out) out.phone = cleanPhone(out.phone);
  if ("instagram" in out) out.instagram = cleanInstagram(out.instagram);
  return out;
}

export async function createProspect(store: AgencyStore, input: ProspectInput, now: Date): Promise<Prospect> {
  const fields = clean(input) as Partial<ProspectFields> & Pick<ProspectFields, "name" | "type" | "area">;
  return store.prospects.create(prospectFields(fields, now), now);
}

export async function updateProspect(store: AgencyStore, id: string, patch: ProspectPatch, now: Date): Promise<Prospect | null> {
  const current = await store.prospects.get(id);
  if (!current) return null;
  const fields = clean(patch);
  if (fields.stage && fields.stage !== current.stage) {
    fields.stageHistory = [...current.stageHistory, { stage: fields.stage, at: now.toISOString() }];
    if (fields.stage !== "lost" && fields.lostReason === undefined) fields.lostReason = null;
  }
  if (patch.tick) {
    const checklist = { ...current.checklist };
    if (patch.tick.done) checklist[patch.tick.id] ??= now.toISOString();
    else delete checklist[patch.tick.id];
    fields.checklist = checklist;
  }
  return store.prospects.update(id, fields, now);
}

/**
 * Read a pasted list (from a spreadsheet, notes or Google Maps), one clinic per line.
 * Columns can be in any order, split by tabs, commas or " | ": the name, an area, phone
 * numbers (first is WhatsApp), an Instagram handle and a website are recognised.
 */
export function parsePastedList(textInput: string, defaults: { type: ClinicType; area: string }): ProspectInput[] {
  const areas = new Map(ABUJA_AREAS.map((a) => [a.toLowerCase(), a]));
  const out: ProspectInput[] = [];
  for (const raw of textInput.split(/\r?\n/)) {
    const line = raw.trim();
    if (!line) continue;
    const cells = (line.includes("\t") ? line.split("\t") : line.includes(" | ") ? line.split(" | ") : line.split(","))
      .map((c) => c.trim())
      .filter(Boolean);
    const item: ProspectInput = { name: "", type: defaults.type, area: defaults.area };
    const phones: string[] = [];
    const rest: string[] = [];
    for (const cell of cells) {
      const lower = cell.toLowerCase();
      if (/instagram\.com\//i.test(cell) || /^@[A-Za-z0-9._]+$/.test(cell)) item.instagram = cell;
      else if (/^(https?:\/\/|www\.)/i.test(cell) || /^[a-z0-9-]+(\.[a-z0-9-]+)+(\/\S*)?$/i.test(cell)) item.website = cell;
      else if ((cell.match(/\d/g)?.length ?? 0) >= 7 && /^[+\d\s()-]+$/.test(cell)) phones.push(cell);
      else if (areas.has(lower)) item.area = areas.get(lower) ?? defaults.area;
      else if (/^(dental|dentist|dental clinic)$/i.test(cell)) item.type = "dental";
      else if (/^(med ?spa|aesthetics?|skin)$/i.test(cell)) item.type = "medspa";
      else rest.push(cell);
    }
    item.name = rest[0] ?? "";
    if (!item.name || item.name.length < 2) continue;
    if (/(spa|aesthetic|skin|laser|glow)/i.test(item.name) && !/dent/i.test(item.name)) item.type = "medspa";
    if (phones[0]) item.whatsapp = phones[0];
    if (phones[1]) item.phone = phones[1];
    if (rest[1] && !item.notes) item.notes = rest.slice(1).join(", ");
    out.push(item);
  }
  return out;
}

/** CSV with one row per clinic. Cells that could run as spreadsheet formulas are made safe. */
export function prospectsCsv(prospects: Prospect[], leakTotals: Record<string, number>): string {
  const header = [
    "name", "type", "area", "stage", "contact", "role", "whatsapp", "phone", "instagram", "website",
    "google_rating", "google_reviews", "source", "next_action", "next_action_date", "setup_fee_ngn",
    "monthly_fee_ngn", "leak_estimate_ngn_month", "lost_reason", "notes", "created", "updated",
  ];
  const cell = (value: unknown) => {
    let s = value === null || value === undefined ? "" : String(value);
    if (/^[=@\t\r]/.test(s) || /^[+-][^\d]/.test(s)) s = `'${s}`;
    return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  const rows = prospects.map((p) =>
    [
      p.name, p.type, p.area, p.stage, p.contactName, p.contactRole, p.whatsapp, p.phone,
      p.instagram?.replace(/^@/, ""), p.website, p.googleRating, p.googleReviews, p.source, p.nextAction,
      p.nextActionDate, p.setupFee, p.monthlyFee, leakTotals[p.id] ?? "", p.lostReason, p.notes,
      p.createdAt.toISOString(), p.updatedAt.toISOString(),
    ].map(cell).join(","),
  );
  return [header.join(","), ...rows].join("\r\n") + "\r\n";
}
