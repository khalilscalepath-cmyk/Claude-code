"use client";

import { formatClock } from "@/lib/schedule";
import type { DeskDay } from "./types";

const STEP = 30;

/** Clinic-local minutes after midnight right now. */
export function clinicMinutes(timeZone: string, at: Date = new Date()): number {
  const parts = new Intl.DateTimeFormat("en-GB", { timeZone, hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).formatToParts(at);
  const get = (type: string) => Number(parts.find((p) => p.type === type)?.value ?? 0);
  return get("hour") * 60 + get("minute");
}

/** Every half hour the clinic is open that day, leaving out times that have passed today. */
export function timesFor(day: DeskDay | undefined, today: string, nowMinutes: number): number[] {
  if (!day) return [];
  const times: number[] = [];
  for (let m = Math.ceil(day.open / STEP) * STEP; m <= day.close - STEP; m += STEP) {
    if (day.date === today && m <= nowMinutes) continue;
    times.push(m);
  }
  return times;
}

const WINDOW_START = { morning: 0, afternoon: 12 * 60, evening: 16 * 60 } as const;

/** The first open time in the window the patient asked for, else the first open time. */
export function suggestedTime(times: number[], window: keyof typeof WINDOW_START | undefined): number | null {
  if (!times.length) return null;
  const from = window ? WINDOW_START[window] : 0;
  return times.find((m) => m >= from) ?? times[0];
}

export function SlotPicker({
  days,
  today,
  nowMinutes,
  date,
  minutes,
  onDate,
  onMinutes,
}: {
  days: DeskDay[];
  today: string;
  nowMinutes: number;
  date: string;
  minutes: number | null;
  onDate: (date: string) => void;
  onMinutes: (minutes: number) => void;
}) {
  const day = days.find((d) => d.date === date);
  const times = timesFor(day, today, nowMinutes);
  return (
    <div className="flex flex-col gap-4">
      <fieldset>
        <legend className="text-sm font-medium">Day</legend>
        <div className="-mx-5 mt-2 flex gap-2 overflow-x-auto px-5 pb-1 [scrollbar-width:none]">
          {days.map((d) => {
            const on = d.date === date;
            const empty = timesFor(d, today, nowMinutes).length === 0;
            return (
              <button
                key={d.date}
                type="button"
                aria-pressed={on}
                disabled={empty}
                onClick={() => onDate(d.date)}
                className={`h-11 shrink-0 whitespace-nowrap rounded-lg border px-4 text-sm font-medium transition-colors disabled:opacity-40 ${
                  on ? "border-frame bg-frame text-frame-fg" : "border-line bg-raised text-fg hover:border-field"
                }`}
              >
                {d.label}
              </button>
            );
          })}
        </div>
      </fieldset>
      <fieldset>
        <legend className="text-sm font-medium">Time</legend>
        {times.length === 0 ? (
          <p className="mt-2 text-sm text-muted">No times left on this day. Pick another day.</p>
        ) : (
          <div className="mt-2 grid grid-cols-4 gap-2 sm:grid-cols-5">
            {times.map((m) => {
              const on = m === minutes;
              return (
                <button
                  key={m}
                  type="button"
                  aria-pressed={on}
                  onClick={() => onMinutes(m)}
                  className={`h-11 rounded-lg border text-sm font-medium tabular-nums transition-colors ${
                    on ? "border-frame bg-frame text-frame-fg" : "border-line bg-raised text-fg hover:border-field"
                  }`}
                >
                  {formatClock(m)}
                </button>
              );
            })}
          </div>
        )}
      </fieldset>
    </div>
  );
}
