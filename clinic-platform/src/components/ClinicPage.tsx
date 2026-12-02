import Image from "next/image";
import { BookingFlow } from "@/components/booking/BookingFlow";
import { DemoBar, type DemoLink } from "@/components/DemoBar";
import { DemoTag } from "@/components/DemoTag";
import { PhoneIcon, PinIcon, StarIcon, WhatsAppIcon } from "@/components/icons";
import { OfferCard } from "@/components/OfferCard";
import { StickyBookBar } from "@/components/StickyBookBar";
import type { ClientConfig } from "@/config/client.config";
import { priceLabel } from "@/lib/money";
import { formatPhone } from "@/lib/phone";
import { formatClock, toMinutes, type Weekday } from "@/lib/schedule";
import { themeStyle } from "@/lib/theme";
import { telLink, whatsappLink } from "@/lib/whatsapp";

const DAY_NAMES: { key: Weekday; label: string }[] = [
  { key: "mon", label: "Monday" },
  { key: "tue", label: "Tuesday" },
  { key: "wed", label: "Wednesday" },
  { key: "thu", label: "Thursday" },
  { key: "fri", label: "Friday" },
  { key: "sat", label: "Saturday" },
  { key: "sun", label: "Sunday" },
];

function initials(name: string): string {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]!.toUpperCase())
    .join("");
}

function durationLabel(minutes: number): string {
  if (minutes < 60) return `${minutes} min`;
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return m ? `${h} hr ${m} min` : `${h} hr`;
}

function SectionHeading({ id, children }: { id: string; children: React.ReactNode }) {
  return (
    <h2 id={id} className="text-[1.625rem] leading-tight font-extrabold tracking-[-0.02em]">
      {children}
    </h2>
  );
}

/** The whole clinic landing page, built entirely from one client config. */
export function ClinicPage({ client, demoLinks }: { client: ClientConfig; demoLinks: DemoLink[] }) {
  const { clinic, copy, voucher } = client;
  const isDemo = client.mode === "demo";
  const whatsappHref = whatsappLink(clinic.whatsapp, `Hi ${clinic.name}, I'd like to book a visit.`);

  return (
    <div style={themeStyle(client.theme)} className="min-h-dvh bg-canvas pb-28 text-fg lg:pb-0">
      {isDemo && <DemoBar links={demoLinks} />}

      {/* Clinic header */}
      <header className="mx-auto flex max-w-6xl items-center justify-between gap-3 px-4 py-4 sm:py-5">
        <div className="flex min-w-0 items-center gap-3">
          {clinic.logo ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={clinic.logo.src} alt={clinic.logo.alt} className="h-11 w-auto" />
          ) : (
            <span
              aria-hidden="true"
              className="grid size-11 shrink-0 place-items-center rounded-full bg-accent text-[0.9375rem] font-extrabold tracking-tight text-accent-ink"
            >
              {initials(clinic.name)}
            </span>
          )}
          <div className="min-w-0 leading-tight">
            <p className="truncate font-bold">{clinic.name}</p>
            <p className="truncate text-sm text-muted">{clinic.area}</p>
          </div>
        </div>
        {client.primaryChannel === "whatsapp" ? (
          <a
            href={whatsappHref}
            aria-label={`Chat with ${clinic.name} on WhatsApp`}
            className="grid size-11 shrink-0 place-items-center rounded-full border border-line bg-card text-fg hover:border-field"
          >
            <WhatsAppIcon />
          </a>
        ) : (
          <a
            href={telLink(clinic.phone)}
            aria-label={`Call ${clinic.name}`}
            className="grid size-11 shrink-0 place-items-center rounded-full border border-line bg-card text-fg hover:border-field"
          >
            <PhoneIcon />
          </a>
        )}
      </header>

      <main className="mx-auto max-w-6xl px-4 lg:grid lg:grid-cols-[minmax(0,1fr)_27rem] lg:gap-x-10">
        {/* Headline panel and offer */}
        <div className="lg:col-start-1">
          <section
            aria-label={clinic.name}
            className={`relative overflow-hidden rounded-[1.75rem] border border-line ${clinic.heroImage ? "bg-card" : "hero-surface"}`}
          >
            {clinic.heroImage && (
              <>
                <Image
                  src={clinic.heroImage.src}
                  alt={clinic.heroImage.alt}
                  fill
                  loading="eager"
                  fetchPriority="high"
                  sizes="(min-width: 1024px) 60vw, 100vw"
                  className="object-cover"
                />
                <div aria-hidden="true" className="hero-shade absolute inset-0" />
              </>
            )}
            <div className={`relative px-5 pb-6 sm:px-8 sm:pb-9 ${clinic.heroImage ? "pt-40 sm:pt-56" : "pt-6 sm:pt-10"}`}>
              {clinic.googleRating && clinic.googleReviewCount ? (
                <p className="flex flex-wrap items-center gap-2 text-sm">
                  <span className="inline-flex items-center gap-1.5 rounded-full border border-line bg-canvas/70 px-3 py-1">
                    <StarIcon className="size-4 text-accent" />
                    <strong>{clinic.googleRating.toFixed(1)}</strong>
                    <span className={clinic.heroImage ? "text-fg" : "text-muted"}>
                      {clinic.googleReviewCount} Google reviews
                    </span>
                  </span>
                  <DemoTag show={isDemo} />
                </p>
              ) : null}
              <h1 className="mt-5 text-[2.25rem] leading-[1.02] font-extrabold tracking-[-0.035em] sm:max-w-[15ch] sm:text-5xl lg:text-[3.6rem]">
                {copy.headline}
              </h1>
              <p className={`mt-3 max-w-[44ch] leading-relaxed sm:mt-4 sm:text-lg ${clinic.heroImage ? "text-fg" : "text-muted"}`}>
                {copy.subheadline}
              </p>
            </div>
          </section>

          {voucher && (
            <div className="mt-3">
              <OfferCard voucher={voucher} />
            </div>
          )}
        </div>

        {/* Booking card: right column on desktop, straight after the offer on phones */}
        <div className="mt-3 lg:col-start-2 lg:row-span-2 lg:row-start-1 lg:mt-0">
          <div className="lg:sticky lg:top-6">
            <BookingFlow
              clientId={client.id}
              clinicName={clinic.name}
              locale={client.locale}
              channel={client.primaryChannel}
              timeZone={client.timeZone}
              hours={client.hours}
              whatsapp={clinic.whatsapp}
              replyPromise={copy.replyPromise}
              voucher={voucher ? { serviceId: voucher.serviceId, code: voucher.code, headline: voucher.headline } : undefined}
              services={client.services.map((s) => ({
                id: s.id,
                name: s.name,
                priceLabel: priceLabel(s, client.currency),
                duration: durationLabel(s.durationMinutes),
              }))}
            />
          </div>
        </div>

        <div className="lg:col-start-1">
          {/* Price list */}
          <section aria-labelledby="prices" className="mt-12 lg:mt-10">
            <SectionHeading id="prices">Treatments and prices</SectionHeading>
            <ul className="mt-4 divide-y divide-line overflow-hidden rounded-[1.5rem] border border-line bg-card">
              {client.services.map((s) => (
                <li key={s.id}>
                  <a
                    href={`#book:${s.id}`}
                    className="group flex items-start justify-between gap-4 px-5 py-4 transition-colors hover:bg-raised"
                  >
                    <span className="min-w-0">
                      <span className="font-bold">{s.name}</span>
                      {s.description && (
                        <span className="mt-0.5 block text-[0.9375rem] leading-snug text-muted">{s.description}</span>
                      )}
                    </span>
                    <span className="shrink-0 text-right">
                      <span className="block font-bold tabular-nums">{priceLabel(s, client.currency)}</span>
                      <span className="block text-sm text-muted">{durationLabel(s.durationMinutes)}</span>
                    </span>
                  </a>
                </li>
              ))}
            </ul>
            <p className="mt-3 text-sm text-muted">
              You&apos;ll always know the full price before treatment starts.
              <DemoTag show={isDemo} />
            </p>
          </section>

          {/* Visit */}
          <section aria-labelledby="visit" className="mt-12">
            <SectionHeading id="visit">Visit us</SectionHeading>
            <div className="mt-4 grid gap-6 rounded-[1.5rem] border border-line bg-card p-5 sm:grid-cols-2 sm:p-6">
              <div className="space-y-3.5">
                <p className="flex gap-3">
                  <PinIcon className="mt-0.5 size-5 shrink-0 text-accent" />
                  <span>
                    {clinic.address}
                    <DemoTag show={isDemo} />
                    <a href={clinic.mapsUrl} className="mt-1 block font-bold text-accent underline-offset-4 hover:underline">
                      Get directions
                    </a>
                  </span>
                </p>
                <p className="flex gap-3">
                  <PhoneIcon className="mt-0.5 size-5 shrink-0 text-accent" />
                  <a href={telLink(clinic.phone)} className="font-bold underline-offset-4 hover:underline">
                    {formatPhone(clinic.phone)}
                  </a>
                </p>
                {client.primaryChannel === "whatsapp" && (
                  <p className="flex gap-3">
                    <WhatsAppIcon className="mt-0.5 size-5 shrink-0 text-accent" />
                    <a href={whatsappHref} className="font-bold underline-offset-4 hover:underline">
                      Chat on WhatsApp
                    </a>
                  </p>
                )}
              </div>
              <table className="w-full text-[0.9375rem]">
                <caption className="sr-only">Opening hours</caption>
                <tbody>
                  {DAY_NAMES.map(({ key, label }) => {
                    const h = client.hours[key];
                    return (
                      <tr key={key} className="border-b border-line last:border-0">
                        <th scope="row" className="py-2 pr-4 text-left font-normal text-muted">
                          {label}
                        </th>
                        <td className={`py-2 text-right tabular-nums ${h ? "font-bold" : "text-muted"}`}>
                          {h ? `${formatClock(toMinutes(h.open))}–${formatClock(toMinutes(h.close))}` : "Closed"}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </section>

          {/* FAQ */}
          {client.faqs.length > 0 && (
            <section aria-labelledby="faq" className="mt-12">
              <SectionHeading id="faq">Questions</SectionHeading>
              <div className="mt-4 divide-y divide-line overflow-hidden rounded-[1.5rem] border border-line bg-card">
                {client.faqs.map((f) => (
                  <details key={f.q} className="group">
                    <summary className="flex cursor-pointer items-center justify-between gap-4 px-5 py-4 font-bold">
                      {f.q}
                      <span
                        aria-hidden="true"
                        className="grid size-8 shrink-0 place-items-center rounded-full bg-raised text-xl leading-none font-normal text-accent transition-transform group-open:rotate-45"
                      >
                        +
                      </span>
                    </summary>
                    <p className="max-w-[60ch] px-5 pb-5 text-muted">{f.a}</p>
                  </details>
                ))}
              </div>
            </section>
          )}
        </div>
      </main>

      <footer className="mt-16 border-t border-line">
        <div className="mx-auto max-w-6xl px-4 py-8 text-[0.9375rem] text-muted">
          <details id="privacy" className="max-w-[65ch]">
            <summary className="cursor-pointer font-bold text-fg underline-offset-4 hover:underline">
              How we use your details
            </summary>
            <div className="mt-2 space-y-2">
              <p>
                We use your name, phone number and booking choices only to arrange your appointment and send
                messages about it. We don&apos;t sell or share your details.
              </p>
              <p>
                We keep booking requests for up to 12 months unless you become a patient. To see, correct or
                delete your details, contact {clinic.privacyContact}. Reply STOP to any message to stop hearing from us.
              </p>
            </div>
          </details>
          <p className="mt-6">
            © {clinic.name}, {clinic.address}
            <DemoTag show={isDemo} />
          </p>
        </div>
      </footer>

      <StickyBookBar whatsappHref={whatsappHref} whatsappLabel={`Chat with ${clinic.name} on WhatsApp`} />
    </div>
  );
}
