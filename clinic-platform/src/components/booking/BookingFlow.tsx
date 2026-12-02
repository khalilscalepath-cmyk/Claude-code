"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import { BackIcon, CheckIcon, WhatsAppIcon } from "@/components/icons";
import { normalizePhone, phoneError, phonePlaceholder } from "@/lib/phone";
import {
  dayLabel,
  upcomingDays,
  type DayOption,
  type TimeWindowId,
  type WeeklyHours,
} from "@/lib/schedule";
import { whatsappLink } from "@/lib/whatsapp";

export interface BookingService {
  id: string;
  name: string;
  priceLabel: string;
  duration: string;
}

export interface BookingFlowProps {
  clientId: string;
  clinicName: string;
  locale: "NG" | "US";
  channel: "whatsapp" | "sms";
  timeZone: string;
  hours: WeeklyHours;
  whatsapp: string;
  replyPromise: string;
  services: BookingService[];
  voucher?: { serviceId: string; code: string; headline: string };
}

type Step = 0 | 1 | 2 | 3;
type FieldErrors = Partial<Record<string, string[]>>;

const STEP_COUNT = 3;
const UTM_KEYS = ["source", "medium", "campaign", "content", "term"] as const;

function readUtm(): Partial<Record<(typeof UTM_KEYS)[number], string>> | undefined {
  const params = new URLSearchParams(window.location.search);
  const utm: Partial<Record<(typeof UTM_KEYS)[number], string>> = {};
  for (const key of UTM_KEYS) {
    const value = params.get(`utm_${key}`);
    if (value) utm[key] = value.slice(0, 120);
  }
  return Object.keys(utm).length ? utm : undefined;
}

/**
 * One question at a time: treatment → day and time → name and number.
 * Each answer is written onto the appointment card at the top, so the patient
 * always sees what they've chosen and can tap a line to change it.
 */
export function BookingFlow(props: BookingFlowProps) {
  const { services, voucher, locale, channel, clinicName } = props;

  const [step, setStep] = useState<Step>(0);
  const [treatmentId, setTreatmentId] = useState<string | null>(null);
  const [days, setDays] = useState<DayOption[]>([]);
  const [date, setDate] = useState<string | null>(null);
  const [windowId, setWindowId] = useState<TimeWindowId | null>(null);
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [consent, setConsent] = useState(false);
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [reference, setReference] = useState<string | null>(null);

  const cardRef = useRef<HTMLElement>(null);
  const headingRef = useRef<HTMLHeadingElement>(null);
  const honeypotRef = useRef<HTMLInputElement>(null);
  const startedAt = useRef(0);
  const movedFocus = useRef(false);

  const service = services.find((s) => s.id === treatmentId) ?? null;
  const day = days.find((d) => d.date === date) ?? null;
  const timeWindow = day?.windows.find((w) => w.id === windowId) ?? null;
  const voucherApplies = Boolean(voucher && treatmentId === voucher.serviceId);
  const numberLabel = channel === "whatsapp" ? "WhatsApp number" : "Mobile number";

  function clearError(field: string) {
    if (fieldErrors[field]) setFieldErrors((prev) => ({ ...prev, [field]: undefined }));
  }

  function chooseTreatment(id: string) {
    setTreatmentId(id);
    // Work out the days when the patient reaches this step, so "Today" is always right.
    const next = upcomingDays(props.hours, props.timeZone);
    setDays(next);
    if (date && !next.some((d) => d.date === date)) {
      setDate(null);
      setWindowId(null);
    }
    setStep(1);
  }

  function chooseDay(next: string) {
    setDate(next);
    const chosen = days.find((d) => d.date === next);
    if (windowId && !chosen?.windows.some((w) => w.id === windowId)) setWindowId(null);
  }

  function chooseWindow(id: TimeWindowId) {
    setWindowId(id);
    setStep(2);
  }

  function goTo(target: Step) {
    if (target === 1 && !treatmentId) return;
    if (target === 2 && (!date || !windowId)) return;
    setFormError(null);
    setStep(target);
  }

  function startAgain() {
    setStep(0);
    setTreatmentId(null);
    setDate(null);
    setWindowId(null);
    setReference(null);
    setFormError(null);
    setFieldErrors({});
  }

  // Start the spam timer when the form is first shown.
  useEffect(() => {
    startedAt.current = Date.now();
  }, []);

  // The voucher and price list link to "#book:<treatment>": start a booking for that treatment.
  useEffect(() => {
    function onHash() {
      const match = window.location.hash.match(/^#book:([a-z0-9-]+)$/);
      if (!match || !services.some((s) => s.id === match[1])) return;
      history.replaceState(null, "", window.location.pathname + window.location.search);
      chooseTreatment(match[1]);
      const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      cardRef.current?.scrollIntoView({ behavior: reduce ? "auto" : "smooth", block: "start" });
    }
    window.addEventListener("hashchange", onHash);
    const initial = window.setTimeout(onHash, 0);
    return () => {
      window.removeEventListener("hashchange", onHash);
      window.clearTimeout(initial);
    };
    // chooseTreatment only reads props that don't change on this page.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [services]);

  // After each step change, move focus to the new question so screen readers and keyboards follow.
  useEffect(() => {
    if (!movedFocus.current) {
      movedFocus.current = true;
      return;
    }
    headingRef.current?.focus({ preventScroll: false });
  }, [step]);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!service || !date || !windowId) return;

    const errors: FieldErrors = {};
    if (name.trim().length < 2) errors.name = ["Enter your name."];
    if (!normalizePhone(phone, locale)) errors.phone = [phoneError(locale)];
    if (!consent) errors.consent = ["Tick the box so we can message you about this booking."];
    setFieldErrors(errors);
    setFormError(null);
    if (Object.keys(errors).length) return;

    setSubmitting(true);
    try {
      const response = await fetch("/api/leads", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          clientId: props.clientId,
          treatmentId: service.id,
          preferredDate: date,
          preferredWindow: windowId,
          name: name.trim(),
          phone,
          consent: true,
          voucherCode: voucherApplies ? voucher?.code : undefined,
          source: "website",
          landingPath: window.location.pathname,
          utm: readUtm(),
          website: honeypotRef.current?.value || undefined,
          startedAt: startedAt.current || undefined,
        }),
      });
      const data = await response.json().catch(() => null);
      if (response.ok && data?.ok) {
        setReference(data.lead.reference);
        setStep(3);
        return;
      }
      if (data?.fieldErrors) setFieldErrors(data.fieldErrors);
      if (data?.fieldErrors?.treatmentId || data?.fieldErrors?.preferredDate) {
        setFormError(data.error);
        setStep(data.fieldErrors.treatmentId ? 0 : 1);
        return;
      }
      setFormError(data?.error ?? "Your request didn't go through. Try again, or message us on WhatsApp.");
    } catch {
      setFormError("Your request didn't go through. Check your connection and try again, or message us on WhatsApp.");
    } finally {
      setSubmitting(false);
    }
  }

  const whenText = day && timeWindow ? `${dayLabel(day, locale)}, ${timeWindow.label.toLowerCase()} (${timeWindow.range})` : "";
  const fallbackMessage = service
    ? `Hi ${clinicName}, I'd like to book ${service.name}${whenText ? ` for ${whenText}` : ""}.`
    : `Hi ${clinicName}, I'd like to book a visit.`;
  const confirmMessage = `Hi ${clinicName}, I just requested ${service?.name ?? "a visit"}${whenText ? ` for ${whenText}` : ""}. My reference is ${reference}.`;

  return (
    <section
      id="book"
      ref={cardRef}
      aria-label="Book a visit"
      className="scroll-mt-4 overflow-hidden rounded-[1.25rem] border border-line bg-card shadow-[0_18px_40px_-24px_color-mix(in_oklab,var(--ink)_45%,transparent)]"
    >
      <header className="flex items-center justify-between gap-3 bg-brand px-5 py-3 text-white">
        <p className="font-bold">{step === 3 ? "Request sent" : "Your appointment"}</p>
        {step < 3 ? (
          <p className="text-sm opacity-90" aria-live="polite">
            Step {step + 1} of {STEP_COUNT}
          </p>
        ) : (
          <CheckIcon className="size-5" />
        )}
      </header>

      {/* The appointment card: answers are written onto these lines. */}
      <dl className="px-5 sm:pt-1.5">
        <CardLine
          label="Treatment"
          value={service ? service.name : ""}
          extra={voucherApplies && voucher ? voucher.headline : undefined}
          onEdit={step > 0 && step < 3 ? () => goTo(0) : undefined}
        />
        <CardLine
          label="Day and time"
          value={whenText}
          onEdit={step > 1 && step < 3 ? () => goTo(1) : undefined}
        />
        <CardLine label="Name" value={name.trim()} />
        {reference && <CardLine label="Reference" value={reference} strong />}
      </dl>

      <div className="px-5 pt-4 pb-5">
        {step > 0 && step < 3 && (
          <button
            type="button"
            onClick={() => goTo((step - 1) as Step)}
            className="-ml-1 mb-2 inline-flex items-center gap-1 rounded-md px-1 py-0.5 text-sm font-bold text-brand hover:underline"
          >
            <BackIcon /> Back
          </button>
        )}

        {formError && step < 3 && (
          <p role="alert" className="mb-3 rounded-lg border border-red-700/25 bg-red-50 px-3 py-2 text-sm text-red-900">
            {formError}{" "}
            <a href={whatsappLink(props.whatsapp, fallbackMessage)} className="font-bold underline">
              Message us on WhatsApp
            </a>
          </p>
        )}

        {step === 0 && (
          <div key="step-0">
            <h2 ref={headingRef} tabIndex={-1} className="text-xl leading-tight font-bold outline-none">
              What would you like to book?
            </h2>
            <ul className="mt-3 space-y-2">
              {services.map((s) => (
                <li key={s.id}>
                  <OptionButton selected={treatmentId === s.id} onClick={() => chooseTreatment(s.id)}>
                    <span className="min-w-0">
                      <span className="block leading-snug font-bold">{s.name}</span>
                      <span className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-sm opacity-75">
                        <span>{s.duration}</span>
                        {voucher?.serviceId === s.id && (
                          <span className="rounded bg-voucher px-1.5 text-xs font-bold text-voucher-ink opacity-100">
                            {voucher.headline}
                          </span>
                        )}
                      </span>
                    </span>
                    <span className="shrink-0 font-bold tabular-nums">{s.priceLabel}</span>
                  </OptionButton>
                </li>
              ))}
            </ul>
            <p className="mt-4 text-sm">
              Not sure what you need?{" "}
              <a
                href={whatsappLink(props.whatsapp, `Hi ${clinicName}, I'm not sure which treatment I need.`)}
                className="font-bold text-brand underline-offset-2 hover:underline"
              >
                Ask us on WhatsApp
              </a>
            </p>
          </div>
        )}

        {step === 1 && (
          <div key="step-1">
            <h2 ref={headingRef} tabIndex={-1} className="text-xl leading-tight font-bold outline-none">
              When suits you?
            </h2>
            {days.length === 0 ? (
              <p className="mt-3">
                No online times this week.{" "}
                <a href={whatsappLink(props.whatsapp, fallbackMessage)} className="font-bold text-brand underline">
                  Message us on WhatsApp
                </a>{" "}
                and we&apos;ll find you a slot.
              </p>
            ) : (
              <>
                <div role="group" aria-label="Day" className="mt-3 grid grid-cols-3 gap-2 sm:grid-cols-4">
                  {days.map((d) => (
                    <Chip key={d.date} selected={date === d.date} onClick={() => chooseDay(d.date)}>
                      {dayLabel(d, locale)}
                    </Chip>
                  ))}
                </div>
                {day && (
                  <div role="group" aria-label="Time of day" className="mt-4">
                    <p className="text-sm font-bold">Time of day</p>
                    <ul className="mt-2 space-y-2">
                      {day.windows.map((w) => (
                        <li key={w.id}>
                          <OptionButton selected={windowId === w.id} onClick={() => chooseWindow(w.id)}>
                            <span className="font-bold">{w.label}</span>
                            <span className="tabular-nums opacity-80">{w.range}</span>
                          </OptionButton>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
                <p className="mt-3 text-sm opacity-75">We&apos;ll confirm the exact time with you.</p>
              </>
            )}
          </div>
        )}

        {step === 2 && (
          <form key="step-2" onSubmit={submit} noValidate>
            <h2 ref={headingRef} tabIndex={-1} className="text-xl leading-tight font-bold outline-none">
              Where should we confirm your visit?
            </h2>

            <Field id="book-name" label="Your name" error={fieldErrors.name?.[0]}>
              <input
                id="book-name"
                name="name"
                autoComplete="name"
                value={name}
                onChange={(e) => {
                  setName(e.target.value);
                  clearError("name");
                }}
                maxLength={80}
                aria-invalid={Boolean(fieldErrors.name)}
                aria-describedby={fieldErrors.name ? "book-name-error" : undefined}
                className={inputClass(Boolean(fieldErrors.name))}
              />
            </Field>

            <Field id="book-phone" label={numberLabel} error={fieldErrors.phone?.[0]}>
              <input
                id="book-phone"
                name="phone"
                type="tel"
                inputMode="tel"
                autoComplete="tel"
                placeholder={phonePlaceholder(locale)}
                value={phone}
                onChange={(e) => {
                  setPhone(e.target.value);
                  clearError("phone");
                }}
                maxLength={24}
                aria-invalid={Boolean(fieldErrors.phone)}
                aria-describedby={fieldErrors.phone ? "book-phone-error" : undefined}
                className={inputClass(Boolean(fieldErrors.phone))}
              />
            </Field>

            {/* Spam trap: hidden from people, filled in by bots. */}
            <div aria-hidden="true" className="absolute -left-[9999px] h-px w-px overflow-hidden">
              <label htmlFor="book-website">Website</label>
              <input id="book-website" ref={honeypotRef} name="website" tabIndex={-1} autoComplete="off" />
            </div>

            <div className="mt-4">
              <label className="flex cursor-pointer items-start gap-3">
                <input
                  type="checkbox"
                  checked={consent}
                  onChange={(e) => {
                    setConsent(e.target.checked);
                    clearError("consent");
                  }}
                  aria-invalid={Boolean(fieldErrors.consent)}
                  aria-describedby={fieldErrors.consent ? "book-consent-error" : undefined}
                  className="mt-1 size-5 shrink-0 accent-[var(--brand)]"
                />
                <span className="text-[0.9375rem] leading-snug">
                  {channel === "whatsapp"
                    ? "Message me on WhatsApp about this booking."
                    : "Text me about this booking."}{" "}
                  Reply STOP any time to opt out.
                </span>
              </label>
              {fieldErrors.consent && (
                <p id="book-consent-error" className="mt-1 text-sm font-bold text-red-800">
                  {fieldErrors.consent[0]}
                </p>
              )}
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="mt-5 w-full rounded-xl bg-brand px-5 py-3.5 text-lg font-bold text-white transition-opacity hover:opacity-95 disabled:opacity-60"
            >
              {submitting ? "Sending request…" : "Request appointment"}
            </button>
            <p className="mt-2.5 text-sm opacity-75">
              We only use your details for this booking.{" "}
              <a href="#privacy" className="underline underline-offset-2">
                How we use your details
              </a>
            </p>
          </form>
        )}

        {step === 3 && (
          <div key="step-3">
            <h2 ref={headingRef} tabIndex={-1} className="text-xl leading-tight font-bold outline-none">
              Thanks{name.trim() ? `, ${name.trim().split(/\s+/)[0]}` : ""}. We&apos;ve got your request.
            </h2>
            <p className="mt-2">{props.replyPromise}</p>
            {channel === "whatsapp" && (
              <a
                href={whatsappLink(props.whatsapp, confirmMessage)}
                className="mt-4 flex w-full items-center justify-center gap-2 rounded-xl bg-brand px-5 py-3.5 text-lg font-bold text-white hover:opacity-95"
              >
                <WhatsAppIcon /> Message us on WhatsApp
              </a>
            )}
            <button
              type="button"
              onClick={startAgain}
              className="mt-3 w-full rounded-xl border border-line px-5 py-3 font-bold text-brand hover:border-brand"
            >
              Book another visit
            </button>
          </div>
        )}
      </div>
    </section>
  );
}

function CardLine({
  label,
  value,
  extra,
  strong,
  onEdit,
}: {
  label: string;
  value: string;
  extra?: string;
  strong?: boolean;
  onEdit?: () => void;
}) {
  const content = value ? (
    <span key={value} className="ink-in inline-flex flex-wrap items-center gap-x-2">
      <span className={strong ? "font-extrabold tracking-wide" : "font-bold"}>{value}</span>
      {extra && (
        <span className="rounded bg-voucher px-1.5 text-xs font-bold text-voucher-ink">{extra}</span>
      )}
    </span>
  ) : (
    <span className="sr-only">Not chosen yet</span>
  );
  return (
    <div className={`${value ? "flex" : "hidden sm:flex"} min-h-11 items-end gap-3 border-b border-line py-2`}>
      <dt className="w-24 shrink-0 pb-px text-sm text-ink/75">{label}</dt>
      <dd className="min-w-0 flex-1 leading-snug">{content}</dd>
      {onEdit && value && (
        <button
          type="button"
          onClick={onEdit}
          className="shrink-0 pb-px text-sm font-bold text-brand underline underline-offset-2 hover:no-underline"
          aria-label={`Change ${label.toLowerCase()}`}
        >
          Change
        </button>
      )}
    </div>
  );
}

function OptionButton({
  selected,
  onClick,
  children,
}: {
  selected: boolean;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={selected}
      className={`flex min-h-14 w-full items-center justify-between gap-3 rounded-xl border px-4 py-3 text-left transition-colors ${
        selected
          ? "border-brand bg-brand text-white"
          : "border-line bg-card hover:border-brand hover:bg-surface/60"
      }`}
    >
      {children}
    </button>
  );
}

function Chip({
  selected,
  onClick,
  children,
}: {
  selected: boolean;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={selected}
      className={`min-h-12 rounded-xl border px-2 py-2 text-[0.9375rem] font-bold transition-colors ${
        selected ? "border-brand bg-brand text-white" : "border-line bg-card hover:border-brand"
      }`}
    >
      {children}
    </button>
  );
}

function Field({
  id,
  label,
  error,
  children,
}: {
  id: string;
  label: string;
  error?: string;
  children: React.ReactNode;
}) {
  return (
    <div className="mt-4">
      <label htmlFor={id} className="block font-bold">
        {label}
      </label>
      <div className="mt-1.5">{children}</div>
      {error && (
        <p id={`${id}-error`} className="mt-1 text-sm font-bold text-red-800">
          {error}
        </p>
      )}
    </div>
  );
}

function inputClass(invalid: boolean): string {
  return `w-full rounded-xl border bg-white px-4 py-3 text-lg placeholder:text-ink/35 ${
    invalid ? "border-red-700" : "border-line focus:border-brand"
  }`;
}
