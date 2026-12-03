"use client";

import { useMemo, useState } from "react";
import { addDays, formatClock } from "@/lib/schedule";
import { Sheet } from "./Sheet";
import { clinicMinutes, SlotPicker, suggestedTime, timesFor } from "./SlotPicker";
import { primaryButton, quietButton, type DeskClinic, type DeskDay, type DeskRow } from "./types";

const first = (name: string) => name.trim().split(/\s+/)[0] ?? name;

/** Template B as the patient will see it, so the front desk knows what goes out. */
function bookedPreview(clinic: DeskClinic, row: DeskRow, dayLabel: string, minutes: number): string {
  const params = [row.treatment, dayLabel, formatClock(minutes), clinic.name, clinic.address, clinic.mapsUrl];
  return clinic.bookedTemplate.replace(/\{\{(\d+)\}\}/g, (_, n: string) => params[Number(n) - 1] ?? "");
}

/** Confirm a request, change a confirmed time, or book a missed visit again. */
export function TimeSheet({
  mode,
  row,
  clinic,
  days,
  today,
  busy,
  error,
  onSubmit,
  onClose,
}: {
  mode: "confirm" | "change";
  row: DeskRow;
  clinic: DeskClinic;
  days: DeskDay[];
  today: string;
  busy: boolean;
  error: string | null;
  onSubmit: (date: string, minutes: number) => void;
  onClose: () => void;
}) {
  const nowMinutes = useMemo(() => clinicMinutes(clinic.timeZone), [clinic.timeZone]);
  const startDate = useMemo(() => {
    const wanted = mode === "change" && row.appointment ? row.appointment.date : row.requestedDate;
    const pick = days.find((d) => d.date === wanted && timesFor(d, today, nowMinutes).length > 0);
    return (pick ?? days.find((d) => timesFor(d, today, nowMinutes).length > 0) ?? days[0])?.date ?? today;
  }, [days, mode, nowMinutes, row, today]);
  const [date, setDate] = useState(startDate);
  const [minutes, setMinutes] = useState<number | null>(() => {
    const times = timesFor(days.find((d) => d.date === startDate), today, nowMinutes);
    if (mode === "change" && row.appointment && row.appointment.date === startDate && times.includes(row.appointment.minutes)) return row.appointment.minutes;
    return suggestedTime(times, row.requestedWindow);
  });

  const day = days.find((d) => d.date === date);
  const chooseDate = (next: string) => {
    setDate(next);
    const times = timesFor(days.find((d) => d.date === next), today, nowMinutes);
    setMinutes((m) => (m !== null && times.includes(m) ? m : suggestedTime(times, row.requestedWindow)));
  };

  const title = mode === "confirm" ? `Confirm a time for ${first(row.name)}` : row.status === "no_show" ? `Book ${first(row.name)} again` : `Change ${first(row.name)}'s time`;
  const sub =
    mode === "confirm" ? (
      <>
        {row.treatment} · asked for {row.requested}
      </>
    ) : row.appointment ? (
      <>
        {row.treatment} · {row.status === "no_show" ? "missed" : "now"} {row.appointment.day}, {row.appointment.time}
      </>
    ) : (
      row.treatment
    );
  const dayLabel = day ? (day.label === "Today" || day.label === "Tomorrow" ? day.label.toLowerCase() : day.label) : "";
  const ready = minutes !== null && Boolean(day);

  return (
    <Sheet
      title={title}
      sub={sub}
      onClose={onClose}
      footer={
        <div className="flex flex-col gap-2">
          {error && (
            <p role="alert" className="text-sm text-danger">
              {error}
            </p>
          )}
          <div className="flex justify-end gap-2">
            <button type="button" onClick={onClose} className={quietButton}>
              Close
            </button>
            <button type="button" disabled={!ready || busy} onClick={() => minutes !== null && onSubmit(date, minutes)} className={primaryButton}>
              {busy ? "Saving…" : ready ? `${mode === "confirm" ? "Confirm" : "Book"} ${day?.label === "Today" ? "today" : day?.label === "Tomorrow" ? "tomorrow" : day?.label}, ${formatClock(minutes!)}` : "Pick a time"}
            </button>
          </div>
        </div>
      }
    >
      <SlotPicker days={days} today={today} nowMinutes={nowMinutes} date={date} minutes={minutes} onDate={chooseDate} onMinutes={setMinutes} />
      <div className="mt-6 rounded-xl border border-line bg-raised px-4 py-3">
        <p className="text-sm font-medium">What {first(row.name)} gets on WhatsApp</p>
        {row.consent ? (
          <p className="mt-2 text-sm leading-relaxed text-muted">{ready ? bookedPreview(clinic, row, dayLabel, minutes!) : "Pick a time to see the message."}</p>
        ) : (
          <p className="mt-2 text-sm text-muted">Nothing. They didn&apos;t agree to messages, so call to let them know.</p>
        )}
        {row.consent && ready && date > addDays(today, 1) && <p className="mt-2 text-xs text-muted">A reminder follows the morning before the visit.</p>}
      </div>
    </Sheet>
  );
}
