import Image from "next/image";
import { BookingFlow } from "@/components/booking/BookingFlow";
import { DemoBar, type DemoLink } from "@/components/DemoBar";
import { DemoTag } from "@/components/DemoTag";
import { LazyPhoto } from "@/components/LazyPhoto";
import {
  CalendarIcon,
  ClockIcon,
  PhoneIcon,
  PinIcon,
  StarIcon,
  WhatsAppIcon,
} from "@/components/icons";
import { OfferCard } from "@/components/OfferCard";
import { StickyBookBar } from "@/components/StickyBookBar";
import type { ClientConfig } from "@/config/client.config";
import { formatMoney, priceLabel } from "@/lib/money";
import { formatPhone } from "@/lib/phone";
import { formatClock, openDaysSummary, toMinutes, type Weekday } from "@/lib/schedule";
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
    <h2 id={id} className="text-[1.625rem] leading-tight font-medium">
      {children}
    </h2>
  );
}

/** The whole clinic landing page, built entirely from one client config. */
export function ClinicPage({ client, demoLinks }: { client: ClientConfig; demoLinks: DemoLink[] }) {
  const { clinic, copy, voucher } = client;
  const isDemo = client.mode === "demo";
  const whatsappHref = whatsappLink(clinic.whatsapp, `Hi ${clinic.name}, I'd like to book a visit.`);

  // Quick facts under the headline: rating, reply time, opening days.
  const quickInfo: { icon: React.ReactNode; value: string; label: string }[] = [];
  if (clinic.googleRating && clinic.googleReviewCount) {
    quickInfo.push({
      icon: <StarIcon />,
      value: clinic.googleRating.toFixed(1),
      label: `${clinic.googleReviewCount} reviews`,
    });
  }
  if (copy.replyTime) {
    quickInfo.push({
      icon: <ClockIcon />,
      value: copy.replyTime,
      label: client.primaryChannel === "whatsapp" ? "WhatsApp reply" : "Text reply",
    });
  }
  quickInfo.push({ icon: <CalendarIcon />, value: openDaysSummary(client.hours), label: "Open days" });

  // Three small photos under the headline, from the treatments that have one.
  const photoStrip = client.services.filter((svc) => svc.image).slice(0, 3);

  const lowest = Math.min(...client.services.map((s) => s.price).filter((p) => p > 0));
  const barOffer = voucher
    ? { title: voucher.headline, detail: voucher.terms.split(". ")[0].replace(/\.$/, "") }
    : { title: `From ${formatMoney(lowest, client.currency)}`, detail: "Book in under a minute" };

  return (
    <div style={themeStyle(client.theme)} className="min-h-dvh bg-canvas text-fg">
      {/* Dark frame: header, headline and quick facts */}
      <div className="frame-surface relative isolate overflow-hidden rounded-b-3xl text-frame-fg">
        {isDemo && <DemoBar links={demoLinks} />}

        <header className="mx-auto flex max-w-6xl items-center justify-between gap-3 px-4 py-4 sm:py-5">
          <div className="flex min-w-0 items-center gap-3">
            {clinic.logo ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={clinic.logo.src} alt={clinic.logo.alt} className="h-11 w-auto" />
            ) : (
              <span
                aria-hidden="true"
                className="grid size-11 shrink-0 place-items-center rounded-full border border-white/15 bg-white/10 text-[0.9375rem] font-medium text-frame-fg"
              >
                {initials(clinic.name)}
              </span>
            )}
            <div className="min-w-0 leading-tight">
              <p className="truncate font-medium">{clinic.name}</p>
              <p className="truncate text-sm text-frame-muted">{clinic.area}</p>
            </div>
          </div>
          <a
            href={client.primaryChannel === "whatsapp" ? whatsappHref : telLink(clinic.phone)}
            aria-label={
              client.primaryChannel === "whatsapp" ? `Chat with ${clinic.name} on WhatsApp` : `Call ${clinic.name}`
            }
            className="grid size-11 shrink-0 place-items-center rounded-full border border-white/15 bg-white/[0.06] hover:bg-white/10"
          >
            {client.primaryChannel === "whatsapp" ? <WhatsAppIcon /> : <PhoneIcon />}
          </a>
        </header>

        <div className="mx-auto max-w-6xl px-4 pt-3 pb-16 sm:pt-6 lg:grid lg:grid-cols-[minmax(0,1fr)_27rem] lg:gap-x-10 lg:pb-24">
          {/* Words first: on phones the photo follows the headline; on desktop it sits on the right */}
          <div className="lg:col-start-1 lg:row-start-1 lg:self-end">
            <h1 className="text-[2.5rem] leading-[1.05] font-medium tracking-[-0.02em] sm:max-w-[15ch] sm:text-5xl lg:text-[3.75rem] lg:tracking-[-0.03em]">
              {copy.headline}
            </h1>
            <p className="mt-3 max-w-[44ch] leading-relaxed text-frame-muted sm:mt-4 sm:text-lg">{copy.subheadline}</p>
          </div>
          {clinic.heroImage && (
            <figure className="relative mt-6 h-[17rem] overflow-hidden rounded-[20px] border border-white/10 sm:h-[22rem] lg:col-start-2 lg:row-span-2 lg:row-start-1 lg:mt-0 lg:h-full lg:min-h-[26rem]">
              <Image
                src={clinic.heroImage.src}
                alt={clinic.heroImage.alt}
                fill
                loading="eager"
                fetchPriority="high"
                quality={60}
                sizes="(min-width: 1024px) 432px, calc(100vw - 32px)"
                className="object-cover object-[50%_30%]"
              />
              {isDemo && (
                <span className="absolute top-3 right-3 rounded-md bg-frame/85 px-2 py-0.5 text-[0.6875rem] font-medium text-frame-muted backdrop-blur">
                  [DEMO DATA]
                </span>
              )}
            </figure>
          )}
          <div className="lg:col-start-1 lg:row-start-2 lg:self-start">
            {photoStrip.length === 3 && (
              <ul className="mt-6 grid max-w-lg grid-cols-3 gap-2" aria-label="Popular treatments">
                {photoStrip.map((svc, i) => (
                  <li key={svc.id}>
                    <a
                      href={i < 2 ? `#book:${svc.id}` : "#prices"}
                      aria-label={i < 2 ? `Book ${svc.name}` : `See all ${client.services.length} treatments`}
                      className="on-frame relative block aspect-[4/3] overflow-hidden rounded-xl border border-white/15"
                    >
                      <LazyPhoto src={svc.image!.src} sizes="160px" rootMargin="0px" wrapperClassName="absolute inset-0 bg-white/10" />
                      {i === 2 && client.services.length > 3 && (
                        <span className="absolute inset-0 grid place-items-center bg-black/55 text-lg font-medium text-white">
                          +{client.services.length - 2}
                        </span>
                      )}
                    </a>
                  </li>
                ))}
              </ul>
            )}

            <dl className={`${photoStrip.length === 3 ? "mt-3" : "mt-6"} grid grid-cols-3 divide-x divide-white/10 rounded-2xl border border-white/10 bg-white/[0.05] py-3 sm:max-w-lg`}>
              {quickInfo.map((item) => (
                <div key={item.label} className="flex flex-col items-center px-2 text-center">
                  <dt className="order-2 mt-0.5 text-xs text-frame-muted">{item.label}</dt>
                  <dd className="order-1 flex items-center gap-2 font-medium">
                    <span className="text-frame-muted">{item.icon}</span>
                    {item.value}
                  </dd>
                </div>
              ))}
            </dl>
            {isDemo && (
              <p className="mt-2">
                <DemoTag show tone="frame" />
              </p>
            )}
          </div>
        </div>
      </div>

      <main className="mx-auto max-w-6xl px-4 pb-28 lg:grid lg:grid-cols-[minmax(0,1fr)_27rem] lg:gap-x-10 lg:pb-0">
        <div className="lg:col-start-1">
          {/* The offer overlaps the frame, like a ticket pulled out of it */}
          {voucher && (
            <div className="relative -mt-10">
              <OfferCard voucher={voucher} />
            </div>
          )}

          {/* Treatments: swipeable cards on phones, a grid on desktop */}
          <section aria-labelledby="prices" className={`render-later ${voucher ? "mt-12" : "mt-8"}`}>
            <div className="flex items-end justify-between gap-4">
              <SectionHeading id="prices">Treatments and prices</SectionHeading>
              <p className="shrink-0 pb-1 text-sm text-muted lg:hidden">Swipe to see all</p>
            </div>
            <ul className="-mx-4 mt-4 flex snap-x snap-mandatory gap-3 overflow-x-auto px-4 pb-2 [scrollbar-width:none] lg:mx-0 lg:grid lg:grid-cols-2 lg:overflow-visible lg:px-0 xl:grid-cols-3 [&::-webkit-scrollbar]:hidden">
              {client.services.map((s) => (
                <li key={s.id} className="flex w-[15rem] shrink-0 snap-start lg:w-auto">
                  <a
                    href={`#book:${s.id}`}
                    className="group flex w-full flex-col overflow-hidden rounded-2xl border border-line bg-card transition-colors hover:border-field"
                  >
                    {s.image && (
                      <span className="relative block h-36 overflow-hidden bg-raised">
                        <LazyPhoto
                          src={s.image.src}
                          sizes="(min-width: 1280px) 220px, (min-width: 1024px) 320px, 240px"
                          className="object-cover"
                        />
                      </span>
                    )}
                    <span className="flex flex-1 flex-col p-4">
                      <span className="flex flex-wrap items-center gap-2">
                        <span className="text-sm text-muted tabular-nums">{durationLabel(s.durationMinutes)}</span>
                        {voucher?.serviceId === s.id && (
                          <span className="rounded-md bg-accent px-2 py-0.5 text-xs font-medium text-accent-ink">
                            {voucher.headline}
                          </span>
                        )}
                      </span>
                      <span className="mt-2 text-lg leading-tight font-medium">{s.name}</span>
                      {s.description && (
                        <span className="mt-2 line-clamp-3 text-sm leading-snug text-muted">{s.description}</span>
                      )}
                      <span className="mt-auto flex items-center justify-between gap-2 pt-4">
                        <span className="font-medium tabular-nums">{priceLabel(s, client.currency)}</span>
                        <span className="rounded-full border border-line bg-raised px-4 py-2 text-sm font-medium text-fg transition-transform group-active:scale-[0.98]">
                          Book
                        </span>
                      </span>
                    </span>
                  </a>
                </li>
              ))}
            </ul>
            <p className="mt-3 text-sm text-muted">
              You&apos;ll always know the full price before treatment starts
              <DemoTag show={isDemo} />
            </p>
          </section>
        </div>

        {/* Booking card: pulled up into the frame on desktop, after the treatments on phones */}
        <div
          className={`render-later mt-12 lg:relative lg:z-10 lg:col-start-2 lg:row-span-2 lg:row-start-1 lg:[content-visibility:visible] ${
            clinic.heroImage ? "lg:mt-0 lg:pt-10" : "lg:-mt-[22rem]"
          }`}
        >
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
              demo={client.mode === "demo"}
              category={client.category}
              voucher={voucher ? { serviceId: voucher.serviceId, code: voucher.code, headline: voucher.headline } : undefined}
              services={client.services.map((s) => ({
                id: s.id,
                name: s.name,
                priceLabel: priceLabel(s, client.currency),
                duration: durationLabel(s.durationMinutes),
                image: s.image?.src,
              }))}
            />
          </div>
        </div>

        <div className="lg:col-start-1">
          {/* Visit */}
          <section aria-labelledby="visit" className="render-later mt-12">
            <SectionHeading id="visit">Visit us</SectionHeading>
            <div className="mt-4 grid gap-6 rounded-2xl border border-line bg-card p-5 sm:grid-cols-2 sm:p-6">
              <div className="space-y-4">
                <p className="flex gap-3">
                  <PinIcon className="mt-1 size-[18px] shrink-0 text-muted" />
                  <span>
                    {clinic.address}
                    <DemoTag show={isDemo} />
                    <a href={clinic.mapsUrl} className="mt-1 block font-medium underline underline-offset-4 hover:no-underline">
                      Get directions
                    </a>
                  </span>
                </p>
                <p className="flex gap-3">
                  <PhoneIcon className="mt-1 size-[18px] shrink-0 text-muted" />
                  <a href={telLink(clinic.phone)} className="font-medium underline-offset-4 hover:underline">
                    {formatPhone(clinic.phone)}
                  </a>
                </p>
                {client.primaryChannel === "whatsapp" && (
                  <p className="flex gap-3">
                    <WhatsAppIcon className="mt-1 size-[18px] shrink-0 text-muted" />
                    <a href={whatsappHref} className="font-medium underline-offset-4 hover:underline">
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
                        <td className={`py-2 text-right tabular-nums ${h ? "font-medium" : "text-muted"}`}>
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
            <section aria-labelledby="faq" className="render-later mt-12 lg:mb-16">
              <SectionHeading id="faq">Questions</SectionHeading>
              <div className="mt-4 divide-y divide-line overflow-hidden rounded-2xl border border-line bg-card">
                {client.faqs.map((f) => (
                  <details key={f.q} className="group">
                    <summary className="flex cursor-pointer items-center justify-between gap-4 px-5 py-4 font-medium">
                      {f.q}
                      <span
                        aria-hidden="true"
                        className="grid size-8 shrink-0 place-items-center text-2xl leading-none font-normal text-muted transition-transform group-open:rotate-45"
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

      {/* Dark frame again at the bottom */}
      <footer className="frame-surface mt-12 rounded-t-3xl pb-24 text-frame-fg lg:pb-0">
        <div className="mx-auto max-w-6xl px-4 py-10 text-[0.9375rem]">
          <details id="privacy" className="max-w-[65ch]">
            <summary className="on-frame cursor-pointer font-medium underline-offset-4 hover:underline">
              How we use your details
            </summary>
            <div className="mt-2 space-y-2 text-frame-muted">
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
          <p className="mt-6 text-frame-muted">
            © {clinic.name}, {clinic.address}
            <DemoTag show={isDemo} tone="frame" />
          </p>
        </div>
      </footer>

      <StickyBookBar offerTitle={barOffer.title} offerDetail={barOffer.detail} />
    </div>
  );
}
