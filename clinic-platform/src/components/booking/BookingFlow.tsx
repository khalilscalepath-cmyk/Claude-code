"use client";

import { DemoTag } from "@/components/DemoTag";
import { LazyPhoto } from "@/components/LazyPhoto";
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
import type { MessagePreview } from "@/lib/leads/submit";
import { whatsappLink } from "@/lib/whatsapp";

export interface BookingService {
  id: string;
  name: string;
  priceLabel: string;
  duration: string;
  /** Optional photo shown as a thumbnail next to the treatment. */
  image?: string;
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
  /** Demo pages label the message preview as demo data. */
  demo: boolean;
  /** Words the reminders checkbox: "next check-up" (dental) or "next treatment" (med spa). */
  category: "dental" | "medspa";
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
  /** Second, optional yes: a message when their next visit is due. Never ticked for them. */
  const [reminders, setReminders] = useState(false);
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [reference, setReference] = useState<string | null>(null);
  const [sent, setSent] = useState<{ message: MessagePreview | null; at: string } | null>(null);

  const cardRef = useRef<HTMLElement>(null);
  const headingRef = useRef<HTMLHeadingElement>(null);
  const honeypotRef = useRef<HTMLInputElement>(null);
  const startedAt = useRef(0);
  /** A friend's referral code from "?ref=", sent with the booking. */
  const referral = useRef<string | undefined>(undefined);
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
    setSent(null);
    setFormError(null);
    setFieldErrors({});
  }

  // Start the spam timer when the form is first shown.
  useEffect(() => {
    startedAt.current = Date.now();
    const ref = new URLSearchParams(window.location.search).get("ref");
    if (ref && /^[a-z0-9]{1,16}$/i.test(ref)) referral.current = ref.toLowerCase();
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
    if (name.trim().length < 2) errors.name = ["Enter your name"];
    if (!normalizePhone(phone, locale)) errors.phone = [phoneError(locale)];
    if (!consent) errors.consent = ["Tick the box so we can message you about this booking"];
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
          remindersConsent: reminders,
          ref: referral.current,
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
        setSent({ message: data.message ?? null, at: data.lead.receivedAt });
        setStep(3);
        return;
      }
      if (data?.fieldErrors) setFieldErrors(data.fieldErrors);
      if (data?.fieldErrors?.treatmentId || data?.fieldErrors?.preferredDate) {
        setFormError(data.error);
        setStep(data.fieldErrors.treatmentId ? 0 : 1);
        return;
      }
      setFormError(data?.error ?? "Your request didn't go through. Try again in a moment.");
    } catch {
      setFormError("Your request didn't go through. Check your connection and try again.");
    } finally {
      setSubmitting(false);
    }
  }

  const errorBox = (spacing: string) => (
    <p role="alert" className={`${spacing} rounded-[10px] border border-danger/25 bg-danger/[0.06] px-4 py-3 text-sm text-danger`}>
      {formError}{" "}
      <a href={whatsappLink(props.whatsapp, fallbackMessage)} className="font-medium underline">
        Message us on WhatsApp
      </a>
    </p>
  );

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
      className="scroll-mt-4 rounded-[20px] border border-line bg-card shadow-[0_8px_24px_rgb(0_0_0/0.06)]"
    >
      <header className="flex items-center justify-between gap-3 px-5 pt-5">
        <p className="text-lg font-medium">{step === 3 ? "Request sent" : "Your appointment"}</p>
        {step < 3 ? (
          <p className="text-sm text-muted tabular-nums" aria-live="polite">
            Step {step + 1} of {STEP_COUNT}
          </p>
        ) : (
          <span className="grid size-8 place-items-center rounded-full bg-fg text-card">
            <CheckIcon className="size-4" />
          </span>
        )}
      </header>
      <div aria-hidden="true" className="mt-3 flex gap-2 px-5">
        {[0, 1, 2].map((i) => (
          <span
            key={i}
            className={`h-1 flex-1 rounded-full transition-colors ${i <= Math.min(step, 2) || step === 3 ? "bg-fg" : "bg-raised"}`}
          />
        ))}
      </div>

      {/* The appointment card: answers are written onto these lines. */}
      <dl className="px-5 pt-1 sm:pt-2">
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

      <div className="px-5 pt-5 pb-5">
        {step > 0 && step < 3 && (
          <button
            type="button"
            onClick={() => goTo((step - 1) as Step)}
            className="-ml-1 mb-3 inline-flex items-center gap-1 rounded-full px-2 py-1 text-sm font-medium text-fg hover:bg-raised"
          >
            <BackIcon /> Back
          </button>
        )}

        {formError && step < 2 && errorBox("mb-4")}

        {step === 0 && (
          <div key="step-0">
            <h2 ref={headingRef} tabIndex={-1} className="text-[1.375rem] leading-tight font-medium outline-none">
              What would you like to book?
            </h2>
            <ul className="mt-4 space-y-2">
              {services.map((s) => (
                <li key={s.id}>
                  <OptionButton selected={treatmentId === s.id} onClick={() => chooseTreatment(s.id)}>
                    {s.image && (
                      <LazyPhoto
                        src={s.image}
                        sizes="56px"
                        wrapperClassName="relative size-14 shrink-0 rounded-md bg-line"
                      />
                    )}
                    <span className="min-w-0 flex-1">
                      <span className="block leading-snug font-medium break-words">{s.name}</span>
                      <span className="mt-1 flex items-end justify-between gap-3 text-sm">
                        <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
                          <span className="text-muted group-aria-pressed:text-accent-ink">{s.duration}</span>
                          {voucher?.serviceId === s.id && (
                            <span className="rounded-md bg-accent px-2 py-0.5 text-xs font-medium text-accent-ink group-aria-pressed:bg-accent-ink group-aria-pressed:text-accent">
                              {voucher.headline}
                            </span>
                          )}
                        </span>
                        <span className="shrink-0 text-base font-medium tabular-nums">{s.priceLabel}</span>
                      </span>
                    </span>
                  </OptionButton>
                </li>
              ))}
            </ul>
            <p className="mt-4 text-sm text-muted">
              Not sure what you need?{" "}
              <a
                href={whatsappLink(props.whatsapp, `Hi ${clinicName}, I'm not sure which treatment I need.`)}
                className="font-medium text-fg underline underline-offset-4 hover:no-underline"
              >
                Ask us on WhatsApp
              </a>
            </p>
          </div>
        )}

        {step === 1 && (
          <div key="step-1">
            <h2 ref={headingRef} tabIndex={-1} className="text-[1.375rem] leading-tight font-medium outline-none">
              When suits you?
            </h2>
            {days.length === 0 ? (
              <p className="mt-3">
                No online times this week.{" "}
                <a href={whatsappLink(props.whatsapp, fallbackMessage)} className="font-medium text-fg underline">
                  Message us on WhatsApp
                </a>{" "}
                and we&apos;ll find you a slot.
              </p>
            ) : (
              <>
                <div role="group" aria-label="Day" className="mt-4 flex flex-wrap gap-2">
                  {days.map((d) => (
                    <Chip key={d.date} selected={date === d.date} onClick={() => chooseDay(d.date)}>
                      {dayLabel(d, locale)}
                    </Chip>
                  ))}
                </div>
                {day && (
                  <div role="group" aria-label="Time of day" className="mt-5">
                    <p className="text-sm font-medium text-muted">Time of day</p>
                    <ul className="mt-2 space-y-2">
                      {day.windows.map((w) => (
                        <li key={w.id}>
                          <OptionButton selected={windowId === w.id} onClick={() => chooseWindow(w.id)}>
                            <span className="font-medium">{w.label}</span>
                            <span className="tabular-nums text-muted group-aria-pressed:text-accent-ink">{w.range}</span>
                          </OptionButton>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
                <p className="mt-4 text-sm text-muted">We&apos;ll confirm the exact time with you</p>
              </>
            )}
          </div>
        )}

        {step === 2 && (
          <form key="step-2" onSubmit={submit} noValidate>
            <h2 ref={headingRef} tabIndex={-1} className="text-[1.375rem] leading-tight font-medium outline-none">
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

            <div className="mt-5">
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
                  className="mt-0.5 size-5 shrink-0 accent-[var(--fg)]"
                />
                <span className="text-[0.9375rem] leading-snug">
                  {channel === "whatsapp"
                    ? "Message me on WhatsApp about this booking."
                    : "Text me about this booking."}{" "}
                  <span className="text-muted">Reply STOP any time to opt out.</span>
                </span>
              </label>
              {fieldErrors.consent && (
                <p id="book-consent-error" className="mt-2 text-sm font-medium text-danger">
                  {fieldErrors.consent[0]}
                </p>
              )}
              <label className="mt-4 flex cursor-pointer items-start gap-3">
                <input
                  type="checkbox"
                  checked={reminders}
                  onChange={(e) => setReminders(e.target.checked)}
                  className="mt-0.5 size-5 shrink-0 accent-[var(--fg)]"
                />
                <span className="text-[0.9375rem] leading-snug">
                  Also remind me when my {props.category === "dental" ? "next check-up" : "next treatment"} is due.{" "}
                  <span className="text-muted">Optional.</span>
                </span>
              </label>
            </div>

            {/* Next to the button, so a phone user sees it without scrolling back up. */}
            {formError && errorBox("mt-6")}
            <button
              type="submit"
              disabled={submitting}
              className="mt-6 h-14 w-full rounded-full bg-accent px-5 text-lg font-medium text-accent-ink ring-1 ring-fg/10 transition-[opacity,transform] hover:opacity-90 active:scale-[0.98] disabled:opacity-60"
            >
              {submitting ? "Sending request…" : "Request appointment"}
            </button>
            <p className="mt-3 text-sm text-muted">
              We only use your details for this booking{" "}
              <a href="#privacy" className="text-fg underline underline-offset-4">
                How we use your details
              </a>
            </p>
          </form>
        )}

        {step === 3 && (
          <div key="step-3">
            <h2 ref={headingRef} tabIndex={-1} className="text-[1.375rem] leading-tight font-medium outline-none">
              We&apos;ve got your request{name.trim() ? `, ${name.trim().split(/\s+/)[0]}` : ""}
            </h2>
            {sent?.message && reference && (
              <MessageReceipt
                message={sent.message}
                reference={reference}
                clinicName={clinicName}
                time={new Date(sent.at).toLocaleTimeString(locale === "NG" ? "en-NG" : "en-US", {
                  hour: "numeric",
                  minute: "2-digit",
                  timeZone: props.timeZone,
                })}
                demo={props.demo}
              />
            )}
            <p className="mt-4 text-muted">{props.replyPromise}</p>
            {channel === "whatsapp" && (
              <a
                href={whatsappLink(props.whatsapp, confirmMessage)}
                className="mt-5 flex h-14 w-full items-center justify-center gap-2 rounded-full bg-accent px-5 text-lg font-medium text-accent-ink hover:opacity-95"
              >
                <WhatsAppIcon /> Message us on WhatsApp
              </a>
            )}
            <button
              type="button"
              onClick={startAgain}
              className="mt-3 h-12 w-full rounded-full border border-field px-5 font-medium text-fg hover:bg-raised"
            >
              Book another visit
            </button>
          </div>
        )}
      </div>
    </section>
  );
}

function seconds(value: number): string {
  return value < 10 ? value.toFixed(1) : String(Math.round(value));
}

/** What the patient was just sent, drawn as it looks in their WhatsApp. */
function MessageReceipt({
  message,
  reference,
  clinicName,
  time,
  demo,
}: {
  message: MessagePreview;
  reference: string;
  clinicName: string;
  time: string;
  demo: boolean;
}) {
  if (message.status === "skipped" || message.status === "failed") {
    const text =
      message.status === "failed"
        ? "Your WhatsApp confirmation didn't go out. The front desk has your request and will message you"
        : message.reason === "opted out"
          ? "You asked us to stop WhatsApp messages, so we didn't send a confirmation. Your request is saved"
          : "We sent your WhatsApp confirmation a moment ago, so we didn't send it again";
    return <p className="mt-3 text-muted">{text}</p>;
  }

  const status =
    message.status === "sent" && message.seconds !== null
      ? `Sent to your WhatsApp in ${seconds(message.seconds)} seconds`
      : message.status === "sending"
        ? "Sending to your WhatsApp now"
        : "Preview of the WhatsApp confirmation. Nothing was sent in the demo";
  const [before, after] = message.preview.split(reference);

  return (
    <figure className="ink-in mt-5">
      <figcaption className="flex items-center gap-2 text-sm text-muted">
        {message.status === "sent" ? <CheckIcon className="size-4 shrink-0 text-fg" /> : <WhatsAppIcon className="size-4 shrink-0" />}
        <span>
          {status}
          {message.status === "sandbox" && <DemoTag show={demo} />}
        </span>
      </figcaption>
      <div role="group" className="mt-3 rounded-2xl bg-[#EFEAE2] p-3" aria-label={`WhatsApp message from ${clinicName}`}>
        <div className="max-w-[92%] rounded-lg rounded-tl-none bg-white text-[0.9375rem] leading-snug text-[#111B21] shadow-[0_1px_1px_rgb(0_0_0/0.08)]">
          <p className="px-3 pt-2 text-xs font-medium text-[#54656F]">{clinicName}</p>
          <p className="px-3 pt-1 whitespace-pre-line">
            {after === undefined ? (
              message.preview
            ) : (
              <>
                {before}
                <mark className="rounded bg-accent px-1 font-medium whitespace-nowrap text-accent-ink">{reference}</mark>
                {after}
              </>
            )}
          </p>
          <p className="px-3 pt-1 pb-2 text-right text-[0.6875rem] text-[#667781] tabular-nums">{time}</p>
          <ul aria-label="Reply buttons in the message" className="border-t border-black/10">
            {message.buttons.map((label) => (
              <li
                key={label}
                className="border-b border-black/10 py-2 text-center text-sm font-medium text-[#00719F] last:border-b-0"
              >
                {label}
              </li>
            ))}
          </ul>
        </div>
      </div>
    </figure>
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
    <span key={value} className="ink-in inline-flex flex-wrap items-center gap-x-2 gap-y-1">
      <span className={strong ? "rounded-md bg-accent px-2 py-0.5 font-medium tracking-wide text-accent-ink" : "font-medium"}>{value}</span>
      {extra && <span className="rounded-md bg-accent px-2 py-0.5 text-xs font-medium text-accent-ink">{extra}</span>}
    </span>
  ) : (
    <span className="sr-only">Not chosen yet</span>
  );
  return (
    <div className={`${value ? "flex" : "hidden sm:flex"} min-h-12 items-end gap-3 border-b border-line py-3`}>
      <dt className="w-24 shrink-0 pb-px text-sm text-muted">{label}</dt>
      <dd className="min-w-0 flex-1 leading-snug">{content}</dd>
      {onEdit && value && (
        <button
          type="button"
          onClick={onEdit}
          className="shrink-0 rounded-full px-2 pb-px text-sm font-medium text-fg underline underline-offset-4 hover:no-underline"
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
      className={`group flex min-h-14 w-full items-center justify-between gap-3 rounded-[10px] border px-4 py-3 text-left transition-colors ${
        selected
          ? "border-fg bg-accent text-accent-ink"
          : "border-line bg-raised hover:border-field"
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
      className={`min-h-11 rounded-full border px-4 text-[0.9375rem] font-medium transition-colors ${
        selected ? "border-fg bg-accent text-accent-ink" : "border-line bg-raised hover:border-field"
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
    <div className="mt-5">
      <label htmlFor={id} className="block font-medium">
        {label}
      </label>
      <div className="mt-2">{children}</div>
      {error && (
        <p id={`${id}-error`} className="mt-2 text-sm font-medium text-danger">
          {error}
        </p>
      )}
    </div>
  );
}

function inputClass(invalid: boolean): string {
  return `h-14 w-full rounded-[10px] border bg-card px-4 text-lg text-fg placeholder:text-muted/80 ${
    invalid ? "border-danger" : "border-field focus:border-fg"
  }`;
}
