import type { ClientConfig } from "@/config/client.config";

/** The offer at the top of the page, styled as a tear-off coupon. Tapping it starts a booking for that treatment. */
export function Voucher({ voucher }: { voucher: NonNullable<ClientConfig["voucher"]> }) {
  return (
    <a
      href={`#book:${voucher.serviceId}`}
      className="group relative flex overflow-hidden rounded-2xl bg-voucher text-voucher-ink transition-transform active:scale-[0.99]"
    >
      <div className="min-w-0 flex-1 px-4 py-3 sm:px-6 sm:py-4">
        <p className="text-[1.625rem] leading-none font-extrabold tracking-[-0.02em] sm:text-[2.25rem]">
          {voucher.headline}
        </p>
        <p className="mt-1 text-[0.9375rem] leading-snug font-bold sm:text-base">{voucher.detail}</p>
        <p className="mt-1 text-[0.8125rem] leading-snug opacity-80 sm:mt-1.5 sm:text-sm">{voucher.terms}</p>
      </div>
      <div className="voucher-stub relative flex w-[5.75rem] shrink-0 flex-col items-center justify-center border-l-2 border-dashed border-voucher-ink/35 px-2 text-center sm:w-36">
        <span className="text-xs opacity-80">Code</span>
        <span className="font-extrabold tracking-wide">{voucher.code}</span>
        <span className="mt-1.5 rounded-full bg-voucher-ink px-3.5 py-1.5 text-sm font-bold text-voucher group-hover:opacity-90">
          Claim
        </span>
      </div>
    </a>
  );
}
