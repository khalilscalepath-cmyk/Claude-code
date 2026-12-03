"use client";

import { useMemo, useState } from "react";
import { phonePlaceholder } from "@/lib/phone";
import { formatClock } from "@/lib/schedule";
import { Sheet } from "./Sheet";
import { clinicMinutes, SlotPicker, timesFor } from "./SlotPicker";
import { inputClass, primaryButton, quietButton, type DeskClinic, type DeskDay } from "./types";

export interface NewVisitInput {
  name: string;
  phone: string;
  treatmentId: string;
  date: string;
  minutes: number;
  consent: boolean;
  remindersConsent: boolean;
}

/** Add a visit booked by phone, Instagram or in person, so it gets the same messages. */
export function AddVisitSheet({
  clinic,
  days,
  today,
  busy,
  error,
  fieldErrors,
  onSubmit,
  onClose,
}: {
  clinic: DeskClinic;
  days: DeskDay[];
  today: string;
  busy: boolean;
  error: string | null;
  fieldErrors: Record<string, string[] | undefined>;
  onSubmit: (input: NewVisitInput) => void;
  onClose: () => void;
}) {
  const nowMinutes = useMemo(() => clinicMinutes(clinic.timeZone), [clinic.timeZone]);
  const firstDay = days.find((d) => timesFor(d, today, nowMinutes).length > 0)?.date ?? today;
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [treatmentId, setTreatmentId] = useState("");
  const [date, setDate] = useState(firstDay);
  const [minutes, setMinutes] = useState<number | null>(null);
  const [consent, setConsent] = useState(false);
  const [reminders, setReminders] = useState(false);
  const [missing, setMissing] = useState<Record<string, string>>({});

  const chooseDate = (next: string) => {
    setDate(next);
    const times = timesFor(days.find((d) => d.date === next), today, nowMinutes);
    setMinutes((m) => (m !== null && times.includes(m) ? m : null));
  };

  function submit() {
    const errs: Record<string, string> = {};
    if (name.trim().length < 2) errs.name = "Enter the patient's name";
    if (phone.trim().length < 6) errs.phone = "Enter a phone number";
    if (!treatmentId) errs.treatmentId = "Choose a treatment";
    if (minutes === null) errs.minutes = "Pick a time";
    setMissing(errs);
    if (Object.keys(errs).length || minutes === null) return;
    onSubmit({ name: name.trim(), phone: phone.trim(), treatmentId, date, minutes, consent, remindersConsent: consent && reminders });
  }

  const err = (field: string) => missing[field] ?? fieldErrors[field]?.[0];
  const nextVisit = clinic.category === "dental" ? "next check-up" : "next treatment";
  const day = days.find((d) => d.date === date);

  return (
    <Sheet
      title="Add a visit"
      sub="For bookings by phone, Instagram or in person"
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
            <button type="button" disabled={busy} onClick={submit} className={primaryButton}>
              {busy ? "Saving…" : minutes !== null && day ? `Add visit, ${day.label === "Today" || day.label === "Tomorrow" ? day.label.toLowerCase() : day.label} ${formatClock(minutes)}` : "Add visit"}
            </button>
          </div>
        </div>
      }
    >
      <div className="flex flex-col gap-4">
        <label className="flex flex-col gap-1">
          <span className="text-sm font-medium">Name</span>
          <input value={name} onChange={(e) => setName(e.target.value)} autoComplete="off" aria-invalid={err("name") ? true : undefined} className={inputClass} />
          {err("name") && <span className="text-xs text-danger">{err("name")}</span>}
        </label>
        <label className="flex flex-col gap-1">
          <span className="text-sm font-medium">WhatsApp number</span>
          <input
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            inputMode="tel"
            autoComplete="off"
            placeholder={phonePlaceholder(clinic.locale)}
            aria-invalid={err("phone") ? true : undefined}
            className={inputClass}
          />
          {err("phone") && <span className="text-xs text-danger">{err("phone")}</span>}
        </label>
        <label className="flex flex-col gap-1">
          <span className="text-sm font-medium">Treatment</span>
          <select value={treatmentId} onChange={(e) => setTreatmentId(e.target.value)} aria-invalid={err("treatmentId") ? true : undefined} className={inputClass}>
            <option value="">Choose…</option>
            {clinic.treatments.map((t) => (
              <option key={t.id} value={t.id}>
                {t.name}
              </option>
            ))}
          </select>
          {err("treatmentId") && <span className="text-xs text-danger">{err("treatmentId")}</span>}
        </label>
        <SlotPicker days={days} today={today} nowMinutes={nowMinutes} date={date} minutes={minutes} onDate={chooseDate} onMinutes={setMinutes} />
        {err("minutes") && <span className="-mt-2 text-xs text-danger">{err("minutes")}</span>}

        <div className="flex flex-col gap-3 rounded-xl border border-line bg-raised px-4 py-3">
          <label className="flex items-start gap-3">
            <input type="checkbox" checked={consent} onChange={(e) => setConsent(e.target.checked)} className="mt-1 size-5 shrink-0 accent-[var(--frame)]" />
            <span className="text-sm">
              They agreed to WhatsApp messages about this visit
              <span className="block text-muted">The booked message and a reminder the day before</span>
            </span>
          </label>
          <label className={`flex items-start gap-3 ${consent ? "" : "opacity-50"}`}>
            <input
              type="checkbox"
              checked={consent && reminders}
              disabled={!consent}
              onChange={(e) => setReminders(e.target.checked)}
              className="mt-1 size-5 shrink-0 accent-[var(--frame)]"
            />
            <span className="text-sm">
              They&apos;d also like a reminder when their {nextVisit} is due
              <span className="block text-muted">Only if they said yes. Leave it unticked otherwise.</span>
            </span>
          </label>
        </div>
      </div>
    </Sheet>
  );
}
