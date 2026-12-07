"use client";

import { useId, useState } from "react";
import { cn } from "./cn";

export type SlotDay = {
  id: string;
  weekday: string;
  /** Day of month, e.g. "12". */
  date: string;
  month: string;
  times: string[];
};

/**
 * Day strip + times. Starts on the first day that has times (earliest first);
 * days with nothing free are shown but disabled, so gaps are honest.
 */
export function SlotPicker({
  name,
  legend,
  days,
}: {
  name: string;
  legend: string;
  days: SlotDay[];
}) {
  const firstOpen = days.find((d) => d.times.length > 0) ?? days[0];
  const [dayId, setDayId] = useState(firstOpen?.id);
  const day = days.find((d) => d.id === dayId);
  const timesId = useId();

  return (
    <fieldset className="flex min-w-0 flex-col gap-5">
      <legend className="sr-only">{legend}</legend>
      <fieldset className="min-w-0">
        <legend className="sr-only">Day</legend>
        <div className="relative flex gap-2 overflow-x-auto pb-1 [scrollbar-width:none]">
          {days.map((d) => {
            const selected = d.id === dayId;
            const open = d.times.length > 0;
            return (
              <button
                key={d.id}
                type="button"
                aria-pressed={selected}
                aria-controls={timesId}
                disabled={!open}
                onClick={() => setDayId(d.id)}
                className={cn(
                  "flex min-h-18 min-w-16 shrink-0 flex-col items-center justify-center gap-0.5 rounded-md border px-2 transition-colors duration-150",
                  selected
                    ? "border-accent bg-accent-soft"
                    : "border-line-strong hover:border-ink-subtle hover:bg-raised",
                  !open && "border-line opacity-45",
                )}
              >
                <span className="text-xs font-semibold text-ink-muted">{d.weekday}</span>
                <span className="tabular font-display text-2xl leading-none text-ink">
                  {d.date}
                </span>
                <span className="sr-only">{d.month}</span>
                {!open ? <span className="sr-only">, fully booked</span> : null}
              </button>
            );
          })}
        </div>
      </fieldset>

      <div id={timesId} aria-live="polite">
        {day && day.times.length > 0 ? (
          <div className="grid grid-cols-3 gap-2 sm:grid-cols-4">
            {day.times.map((t) => (
              <label
                key={`${day.id}-${t}`}
                className="relative flex min-h-12 cursor-pointer items-center justify-center rounded-md border border-line-strong font-display text-xl text-ink transition-colors duration-150 hover:bg-raised has-[:checked]:border-accent has-[:checked]:bg-accent-soft has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-accent"
              >
                <input
                  type="radio"
                  name={name}
                  value={`${day.id}T${t}`}
                  required
                  className="sr-only"
                  aria-label={`${day.weekday} ${day.month} ${day.date}, ${t}`}
                />
                <span className="tabular">{t}</span>
              </label>
            ))}
          </div>
        ) : (
          <p className="text-base text-ink-muted">No times left this day. Try another day.</p>
        )}
      </div>
    </fieldset>
  );
}
