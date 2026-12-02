/**
 * Works out which days and times a patient can pick, from the clinic's opening
 * hours, in the clinic's own time zone (not the visitor's).
 * Pure functions with no config imports, so the booking form can use them in
 * the browser without pulling in the config validator.
 */

export type Weekday = "sun" | "mon" | "tue" | "wed" | "thu" | "fri" | "sat";
export type DayHours = { open: string; close: string } | null;
export type WeeklyHours = Record<Weekday, DayHours>;
export type TimeWindowId = "morning" | "afternoon" | "evening";

export const WEEKDAY_ORDER: Weekday[] = ["sun", "mon", "tue", "wed", "thu", "fri", "sat"];

const WINDOW_BOUNDS: { id: TimeWindowId; label: string; start: number; end: number }[] = [
  { id: "morning", label: "Morning", start: 0, end: 12 * 60 },
  { id: "afternoon", label: "Afternoon", start: 12 * 60, end: 16 * 60 },
  { id: "evening", label: "Evening", start: 16 * 60, end: 24 * 60 },
];

/** A window must offer at least this much bookable time to be shown. */
const MIN_WINDOW_MINUTES = 60;
/** Leave time to confirm and travel before a same-day visit. */
const SAME_DAY_LEAD_MINUTES = 90;

export interface TimeWindowOption {
  id: TimeWindowId;
  label: string;
  /** e.g. "8am–12pm" */
  range: string;
}

export interface DayOption {
  /** "YYYY-MM-DD" in the clinic's time zone */
  date: string;
  weekday: Weekday;
  isToday: boolean;
  isTomorrow: boolean;
  windows: TimeWindowOption[];
}

export function toMinutes(hhmm: string): number {
  const [h, m] = hhmm.split(":").map(Number);
  return h * 60 + m;
}

/** 480 → "8am", 750 → "12:30pm" */
export function formatClock(minutes: number): string {
  const h24 = Math.floor(minutes / 60) % 24;
  const m = minutes % 60;
  const suffix = h24 < 12 ? "am" : "pm";
  const h12 = h24 % 12 === 0 ? 12 : h24 % 12;
  return m === 0 ? `${h12}${suffix}` : `${h12}:${String(m).padStart(2, "0")}${suffix}`;
}

/** The date and time right now in the given time zone. */
export function nowInTimeZone(timeZone: string, now: Date = new Date()) {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(now);
  const get = (type: string) => parts.find((p) => p.type === type)?.value ?? "00";
  return {
    date: `${get("year")}-${get("month")}-${get("day")}`,
    minutes: Number(get("hour")) * 60 + Number(get("minute")),
  };
}

function utcDate(isoDate: string): Date {
  const [y, m, d] = isoDate.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d));
}

export function addDays(isoDate: string, days: number): string {
  const d = utcDate(isoDate);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

export function weekdayOf(isoDate: string): Weekday {
  return WEEKDAY_ORDER[utcDate(isoDate).getUTCDay()];
}

/** The time windows a clinic offers on a given day's hours. */
export function windowsForHours(
  hours: DayHours,
  earliestMinute = 0,
): TimeWindowOption[] {
  if (!hours) return [];
  const open = toMinutes(hours.open);
  const close = toMinutes(hours.close);
  const result: TimeWindowOption[] = [];
  for (const w of WINDOW_BOUNDS) {
    const start = Math.max(open, w.start);
    const end = Math.min(close, w.end);
    if (end - start < MIN_WINDOW_MINUTES) continue;
    if (end - Math.max(start, earliestMinute) < MIN_WINDOW_MINUTES) continue;
    result.push({ id: w.id, label: w.label, range: `${formatClock(start)}–${formatClock(end)}` });
  }
  return result;
}

/** The next `count` days the clinic is open, starting today when there's still time. */
export function upcomingDays(
  hours: WeeklyHours,
  timeZone: string,
  now: Date = new Date(),
  count = 7,
): DayOption[] {
  const today = nowInTimeZone(timeZone, now);
  const days: DayOption[] = [];
  for (let offset = 0; offset < 28 && days.length < count; offset++) {
    const date = addDays(today.date, offset);
    const weekday = weekdayOf(date);
    const earliest = offset === 0 ? today.minutes + SAME_DAY_LEAD_MINUTES : 0;
    const windows = windowsForHours(hours[weekday], earliest);
    if (windows.length === 0) continue;
    days.push({ date, weekday, isToday: offset === 0, isTomorrow: offset === 1, windows });
  }
  return days;
}

/** True when the clinic offers this day and window (used to check submitted bookings). */
export function isBookable(
  hours: WeeklyHours,
  timeZone: string,
  date: string,
  windowId: TimeWindowId,
  now: Date = new Date(),
  maxDaysAhead = 60,
): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || Number.isNaN(utcDate(date).getTime())) return false;
  const today = nowInTimeZone(timeZone, now).date;
  if (date < today || date > addDays(today, maxDaysAhead)) return false;
  return windowsForHours(hours[weekdayOf(date)]).some((w) => w.id === windowId);
}

/** "Today", "Tomorrow" or "Thu 4 Dec" (NG) / "Thu, Dec 4" (US). */
export function dayLabel(day: Pick<DayOption, "date" | "isToday" | "isTomorrow">, locale: "NG" | "US"): string {
  if (day.isToday) return "Today";
  if (day.isTomorrow) return "Tomorrow";
  return formatDate(day.date, locale);
}

export function formatDate(isoDate: string, locale: "NG" | "US"): string {
  return new Intl.DateTimeFormat(locale === "NG" ? "en-GB" : "en-US", {
    weekday: "short",
    day: "numeric",
    month: "short",
    timeZone: "UTC",
  }).format(utcDate(isoDate));
}

const SHORT_DAY: Record<Weekday, string> = {
  mon: "Mon", tue: "Tue", wed: "Wed", thu: "Thu", fri: "Fri", sat: "Sat", sun: "Sun",
};
const MON_FIRST: Weekday[] = ["mon", "tue", "wed", "thu", "fri", "sat", "sun"];

/** "Mon–Sat", "Tue–Sun", "Mon–Fri, Sun": the days a clinic opens, for the quick-info strip. */
export function openDaysSummary(hours: WeeklyHours): string {
  const runs: Weekday[][] = [];
  for (const day of MON_FIRST) {
    if (!hours[day]) continue;
    const last = runs.at(-1);
    const prev = last?.at(-1);
    if (last && prev && MON_FIRST.indexOf(prev) === MON_FIRST.indexOf(day) - 1) last.push(day);
    else runs.push([day]);
  }
  if (runs.length === 0) return "Closed";
  if (runs.length === 1 && runs[0].length === 7) return "Every day";
  return runs
    .map((r) => (r.length === 1 ? SHORT_DAY[r[0]] : `${SHORT_DAY[r[0]]}–${SHORT_DAY[r.at(-1)!]}`))
    .join(", ");
}
