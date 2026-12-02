export type PhoneLocale = "NG" | "US";

// Nigerian mobile numbers: 070x, 080x, 081x, 090x, 091x → 10 digits after the 0.
const NG_MOBILE = /^[789][01]\d{8}$/;
// North American numbers: area code and exchange can't start with 0 or 1.
const US_NUMBER = /^[2-9]\d{2}[2-9]\d{6}$/;

/**
 * Turn what a patient types into an international (E.164) number, or null if it
 * isn't a number we can message.
 *   NG: "0803 123 4567", "803-123-4567", "+234 803 123 4567" → "+2348031234567"
 *   US: "(202) 555-0147", "1 202 555 0147" → "+12025550147"
 * Numbers typed with "+" or "00" in front are accepted from any country.
 */
export function normalizePhone(input: string, locale: PhoneLocale): string | null {
  const trimmed = input.trim();
  if (!trimmed || /[a-z]/i.test(trimmed)) return null;
  const digits = trimmed.replace(/\D/g, "");

  const international = trimmed.startsWith("+") || digits.startsWith("00");
  if (international) {
    const d = trimmed.startsWith("+") ? digits : digits.slice(2);
    if (d.startsWith("234")) return NG_MOBILE.test(d.slice(3)) ? `+${d}` : null;
    if (d.startsWith("1")) return US_NUMBER.test(d.slice(1)) ? `+${d}` : null;
    return d.length >= 8 && d.length <= 15 ? `+${d}` : null;
  }

  if (locale === "NG") {
    let national = digits;
    if (national.length === 13 && national.startsWith("234")) national = national.slice(3);
    else if (national.length === 11 && national.startsWith("0")) national = national.slice(1);
    return NG_MOBILE.test(national) ? `+234${national}` : null;
  }

  let national = digits;
  if (national.length === 11 && national.startsWith("1")) national = national.slice(1);
  return US_NUMBER.test(national) ? `+1${national}` : null;
}

/** "+234 803 123 4567" / "+1 202 555 0147" for display. */
export function formatPhone(e164: string): string {
  const d = e164.replace(/\D/g, "");
  if (d.startsWith("234") && d.length === 13) {
    return `+234 ${d.slice(3, 6)} ${d.slice(6, 9)} ${d.slice(9)}`;
  }
  if (d.startsWith("1") && d.length === 11) {
    return `+1 ${d.slice(1, 4)} ${d.slice(4, 7)} ${d.slice(7)}`;
  }
  return `+${d}`;
}

export function phonePlaceholder(locale: PhoneLocale): string {
  return locale === "NG" ? "0803 123 4567" : "(202) 555-0147";
}

export function phoneError(locale: PhoneLocale): string {
  return locale === "NG"
    ? "Enter a Nigerian mobile number, like 0803 123 4567, or add + and your country code."
    : "Enter a US mobile number, like (202) 555-0147, or add + and your country code.";
}
