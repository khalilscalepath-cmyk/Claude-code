export type Currency = "NGN" | "USD";

const NUMBER_LOCALE: Record<Currency, string> = { NGN: "en-NG", USD: "en-US" };

/** ₦35,000 / $120 — whole units, no decimals. */
export function formatMoney(amount: number, currency: Currency): string {
  return new Intl.NumberFormat(NUMBER_LOCALE[currency], {
    style: "currency",
    currency,
    currencyDisplay: "narrowSymbol",
    minimumFractionDigits: 0,
    maximumFractionDigits: 0,
  }).format(amount);
}

/** "Free", "₦35,000" or "From ₦150,000". */
export function priceLabel(
  service: { price: number; priceFrom?: boolean },
  currency: Currency,
): string {
  if (service.price === 0) return "Free";
  const amount = formatMoney(service.price, currency);
  return service.priceFrom ? `From ${amount}` : amount;
}
