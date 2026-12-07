import { describe, expect, it } from "vitest";
import {
  formatMinute,
  isValidTimeZone,
  isWithinWindow,
  localMinuteOfDay,
  nextWindowStart,
  startOfLocalDay,
} from "@/lib/time";

const W = { startMinute: 540, endMinute: 1200 };

describe("time helpers", () => {
  it("reads local wall-clock minutes", () => {
    expect(localMinuteOfDay(new Date("2026-07-01T14:30:00Z"), "America/New_York")).toBe(
      10 * 60 + 30,
    );
    expect(localMinuteOfDay(new Date("2026-07-01T14:30:00Z"), "Australia/Sydney")).toBe(30);
  });

  it("knows valid and invalid zones", () => {
    expect(isValidTimeZone("Europe/London")).toBe(true);
    expect(isValidTimeZone("Mars/Olympus")).toBe(false);
  });

  it("returns the same instant when already inside the window", () => {
    const t = new Date("2026-07-01T15:00:00Z"); // 11:00 New York
    expect(isWithinWindow(t, "America/New_York", W)).toBe(true);
    expect(nextWindowStart(t, "America/New_York", W)).toEqual(t);
  });

  it("rolls over month and year boundaries", () => {
    // 2026-12-31 22:00 London → 2027-01-01 09:00 London.
    expect(nextWindowStart(new Date("2026-12-31T22:00:00Z"), "Europe/London", W)).toEqual(
      new Date("2027-01-01T09:00:00Z"),
    );
  });

  it("handles zones east of UTC across the date line", () => {
    // 2026-07-01 23:30 UTC = 2026-07-02 09:30 Sydney (inside).
    expect(isWithinWindow(new Date("2026-07-01T23:30:00Z"), "Australia/Sydney", W)).toBe(true);
    // 2026-07-01 11:00 UTC = 21:00 Sydney → next morning 09:00 Sydney = 23:00 UTC.
    expect(nextWindowStart(new Date("2026-07-01T11:00:00Z"), "Australia/Sydney", W)).toEqual(
      new Date("2026-07-01T23:00:00Z"),
    );
  });

  it("finds local midnight, including on a 23-hour DST day", () => {
    expect(startOfLocalDay(new Date("2026-03-08T18:00:00Z"), "America/Chicago")).toEqual(
      new Date("2026-03-08T06:00:00Z"),
    );
  });

  it("formats minutes for people", () => {
    expect(formatMinute(540)).toBe("9:00 AM");
    expect(formatMinute(0)).toBe("12:00 AM");
    expect(formatMinute(1200)).toBe("8:00 PM");
    expect(formatMinute(725)).toBe("12:05 PM");
  });
});
