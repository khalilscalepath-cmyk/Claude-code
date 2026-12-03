/**
 * Clinic-time helpers for the server: turning "Thu 3 Dec, 9:30am in Lagos" into an exact
 * moment and back, the start of the clinic's month, and quiet hours. The booking form uses
 * src/lib/schedule.ts; this file adds what only the server needs.
 */
import { addDays, nowInTimeZone } from "./schedule";

/** Milliseconds the time zone is ahead of UTC at this moment (Lagos: +1 hour). */
function offsetMs(utcMs: number, timeZone: string): number {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hourCycle: "h23",
  }).formatToParts(new Date(utcMs));
  const get = (type: string) => Number(parts.find((p) => p.type === type)?.value ?? 0);
  const asUtc = Date.UTC(get("year"), get("month") - 1, get("day"), get("hour"), get("minute"), get("second"));
  return asUtc - Math.floor(utcMs / 1000) * 1000;
}

/** The exact moment of a clinic-local date and time ("2026-12-03", 570 = 9:30am). */
export function zonedTime(date: string, minutes: number, timeZone: string): Date {
  const [y, m, d] = date.split("-").map(Number);
  const guess = Date.UTC(y, m - 1, d, Math.floor(minutes / 60), minutes % 60);
  let at = guess - offsetMs(guess, timeZone);
  const second = offsetMs(at, timeZone);
  if (guess - second !== at) at = guess - second; // the guess crossed a clock change
  return new Date(at);
}

/** Clinic-local date and minutes for a moment. */
export function localParts(at: Date, timeZone: string): { date: string; minutes: number } {
  return nowInTimeZone(timeZone, at);
}

/** Start of the clinic's local day, as an exact moment. */
export function startOfDay(date: string, timeZone: string): Date {
  return zonedTime(date, 0, timeZone);
}

/**
 * This month so far and the same stretch of last month, in clinic time, so "this month vs
 * last month" compares like with like (the 1st to the 3rd against the 1st to the 3rd).
 */
export function monthWindows(timeZone: string, now: Date) {
  const today = localParts(now, timeZone).date;
  const [y, m] = today.split("-").map(Number);
  const thisMonth = `${y}-${String(m).padStart(2, "0")}-01`;
  const prevY = m === 1 ? y - 1 : y;
  const prevM = m === 1 ? 12 : m - 1;
  const lastMonth = `${prevY}-${String(prevM).padStart(2, "0")}-01`;
  const start = startOfDay(thisMonth, timeZone);
  const prevStart = startOfDay(lastMonth, timeZone);
  const elapsed = now.getTime() - start.getTime();
  const prevEnd = new Date(Math.min(prevStart.getTime() + elapsed, start.getTime()));
  return { start, prevStart, prevEnd, monthLabel: new Intl.DateTimeFormat("en-GB", { month: "long", timeZone: "UTC" }).format(new Date(Date.UTC(y, m - 1, 1))) };
}

/** No patient messages between 8pm and 8am clinic time. */
export const QUIET_START = 20 * 60;
export const QUIET_END = 8 * 60;

export function isQuietHours(timeZone: string, now: Date): boolean {
  const { minutes } = localParts(now, timeZone);
  return minutes >= QUIET_START || minutes < QUIET_END;
}

/** 9am clinic time on the day `days` after `date`: when morning messages become due. */
export function morningOf(date: string, days: number, timeZone: string): Date {
  return zonedTime(addDays(date, days), 9 * 60, timeZone);
}
