import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { getClient } from "@/config/client.config";
import { dayLabel, formatClock, isBookable, nowInTimeZone, upcomingDays, windowsForHours } from "@/lib/schedule";

const dental = getClient("demo-dental");
const medspa = getClient("demo-medspa");
// Wednesday 2 December 2026, 09:00 in Abuja (UTC+1).
const WED_9AM = new Date("2026-12-02T08:00:00Z");

describe("schedule", () => {
  it("reads the clock in the clinic's time zone", () => {
    assert.deepEqual(nowInTimeZone("Africa/Lagos", WED_9AM), { date: "2026-12-02", minutes: 9 * 60 });
    // Late evening in New York is already the next day in Lagos.
    assert.equal(nowInTimeZone("Africa/Lagos", new Date("2026-12-03T04:30:00Z")).date, "2026-12-03");
  });

  it("formats clock times the way patients read them", () => {
    assert.equal(formatClock(8 * 60), "8am");
    assert.equal(formatClock(12 * 60), "12pm");
    assert.equal(formatClock(12 * 60 + 30), "12:30pm");
    assert.equal(formatClock(18 * 60), "6pm");
  });

  it("offers the next 7 open days and skips days the clinic is closed", () => {
    const days = upcomingDays(dental.hours, dental.timeZone, WED_9AM);
    assert.deepEqual(
      days.map((d) => d.date),
      ["2026-12-02", "2026-12-03", "2026-12-04", "2026-12-05", "2026-12-07", "2026-12-08", "2026-12-09"],
    );
    assert.equal(days[0].isToday, true);
    assert.equal(days[1].isTomorrow, true);
    assert.equal(dayLabel(days[0], "NG"), "Today");
    assert.equal(dayLabel(days[2], "NG"), "Fri 4 Dec");
    assert.equal(dayLabel(days[2], "US"), "Fri, Dec 4");
  });

  it("only shows time windows inside opening hours", () => {
    const sat = upcomingDays(dental.hours, dental.timeZone, WED_9AM).find((d) => d.weekday === "sat")!;
    assert.deepEqual(
      sat.windows.map((w) => `${w.label} ${w.range}`),
      ["Morning 9am–12pm", "Afternoon 12pm–3pm"],
    );
    assert.deepEqual(
      windowsForHours(medspa.hours.sun).map((w) => w.id),
      ["afternoon", "evening"],
    );
    assert.deepEqual(windowsForHours(medspa.hours.mon), []);
  });

  it("drops today once there isn't time left to fit a visit in", () => {
    const lateWednesday = new Date("2026-12-02T16:30:00Z"); // 17:30 in Abuja, clinic closes at 18:00
    const days = upcomingDays(dental.hours, dental.timeZone, lateWednesday);
    assert.equal(days[0].date, "2026-12-03");
    assert.equal(days[0].isTomorrow, true);
  });

  it("checks submitted bookings against the real hours", () => {
    assert.equal(isBookable(dental.hours, dental.timeZone, "2026-12-03", "morning", WED_9AM), true);
    assert.equal(isBookable(dental.hours, dental.timeZone, "2026-12-06", "morning", WED_9AM), false, "Sunday closed");
    assert.equal(isBookable(dental.hours, dental.timeZone, "2026-12-05", "evening", WED_9AM), false, "Sat closes 3pm");
    assert.equal(isBookable(dental.hours, dental.timeZone, "2026-12-01", "morning", WED_9AM), false, "in the past");
    assert.equal(isBookable(dental.hours, dental.timeZone, "2026-13-45", "morning", WED_9AM), false, "not a date");
  });
});
