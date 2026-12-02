import type { ClientConfig } from "@/config/client.config";

/** The clinic's current offer. Tapping it starts a booking for that treatment. */
export function OfferCard({ voucher }: { voucher: NonNullable<ClientConfig["voucher"]> }) {
  return (
    <a
      href={`#book:${voucher.serviceId}`}
      className="group flex items-center gap-4 rounded-[1.5rem] border border-line bg-card p-4 shadow-[0_18px_40px_-24px_rgb(0_0_0/0.45)] sm:p-5"
    >
      <div className="min-w-0 flex-1">
        <p className="inline-block rounded-full bg-accent px-3 py-1 text-[1.375rem] leading-none font-extrabold tracking-[-0.02em] text-accent-ink sm:text-[1.625rem]">
          {voucher.headline}
        </p>
        <p className="mt-2 leading-snug font-bold">{voucher.detail}</p>
        <p className="mt-1 text-sm leading-snug text-muted">{voucher.terms}</p>
      </div>
      <div className="flex shrink-0 flex-col items-end gap-2">
        <span className="rounded-full bg-raised px-3 py-1 text-sm">
          <span className="text-muted">Code</span> <strong className="tracking-wide">{voucher.code}</strong>
        </span>
        <span className="rounded-full bg-fg px-4 py-2 text-sm font-bold text-card transition-transform group-active:scale-95">
          Claim offer
        </span>
      </div>
    </a>
  );
}
