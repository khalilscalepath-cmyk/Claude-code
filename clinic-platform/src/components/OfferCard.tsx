import type { ClientConfig } from "@/config/client.config";

/** The clinic's current offer. Tapping it starts a booking for that treatment. */
export function OfferCard({ voucher }: { voucher: NonNullable<ClientConfig["voucher"]> }) {
  return (
    <a
      href={`#book:${voucher.serviceId}`}
      className="group flex items-center gap-4 rounded-2xl border border-line bg-card p-4 shadow-[0_8px_24px_rgb(0_0_0/0.08)] sm:p-5"
    >
      <div className="min-w-0 flex-1">
        <p className="inline-block rounded-md bg-accent px-2 py-1 text-[1.5rem] leading-none font-medium text-accent-ink sm:text-[1.75rem]">
          {voucher.headline}
        </p>
        <p className="mt-2 leading-snug font-medium">{voucher.detail}</p>
        <p className="mt-1 text-sm leading-snug text-muted">{voucher.terms}</p>
      </div>
      <div className="flex shrink-0 flex-col items-end gap-2">
        <span className="text-sm">
          <span className="text-muted">Code</span> <strong className="font-medium tracking-wide">{voucher.code}</strong>
        </span>
        <span className="rounded-full bg-fg px-4 py-2 text-sm font-medium text-card transition-transform group-active:scale-[0.98]">
          Claim offer
        </span>
      </div>
    </a>
  );
}
