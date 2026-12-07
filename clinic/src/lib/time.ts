import { TZDate } from "@date-fns/tz";

/**
 * Time rules: store instants in UTC; decide anything human ("is it a decent hour to text?")
 * in the recipient's own IANA time zone. Minutes-of-day are 0..1439 local wall-clock time.
 */

export type SendWindow = { startMinute: number; endMinute: number };

export function isValidTimeZone(tz: string): boolean {
  try {
    new Intl.DateTimeFormat("en-US", { timeZone: tz });
    return true;
  } catch {
    return false;
  }
}

export function localMinuteOfDay(instant: Date, tz: string): number {
  const local = new TZDate(instant.getTime(), tz);
  return local.getHours() * 60 + local.getMinutes();
}

function atLocalMinute(instant: Date, tz: string, minute: number, dayOffset = 0): Date {
  const local = new TZDate(instant.getTime(), tz);
  const at = new TZDate(
    local.getFullYear(),
    local.getMonth(),
    local.getDate() + dayOffset,
    Math.floor(minute / 60),
    minute % 60,
    0,
    0,
    tz,
  );
  return new Date(at.getTime());
}

export function isWithinWindow(instant: Date, tz: string, window: SendWindow): boolean {
  const m = localMinuteOfDay(instant, tz);
  return m >= window.startMinute && m < window.endMinute;
}

/** The instant itself if it is inside the window, otherwise the next time the window opens. */
export function nextWindowStart(instant: Date, tz: string, window: SendWindow): Date {
  const m = localMinuteOfDay(instant, tz);
  if (m >= window.startMinute && m < window.endMinute) return instant;
  const dayOffset = m < window.startMinute ? 0 : 1;
  return atLocalMinute(instant, tz, window.startMinute, dayOffset);
}

/** Local midnight (start of the calendar day) for `instant` in `tz`, as a UTC instant. */
export function startOfLocalDay(instant: Date, tz: string): Date {
  return atLocalMinute(instant, tz, 0, 0);
}

export function formatMinute(minute: number): string {
  const h = Math.floor(minute / 60);
  const m = minute % 60;
  const suffix = h < 12 ? "AM" : "PM";
  const h12 = h % 12 === 0 ? 12 : h % 12;
  return `${h12}:${String(m).padStart(2, "0")} ${suffix}`;
}
