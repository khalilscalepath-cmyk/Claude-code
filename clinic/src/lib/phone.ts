import { type CountryCode, parsePhoneNumberFromString } from "libphonenumber-js/max";

export type PhoneResult =
  | { ok: true; e164: string; type: string | undefined }
  | { ok: false; reason: "empty" | "unparseable" | "invalid" };

/**
 * Normalise to E.164 using full metadata, so typos and junk in imports are caught.
 * `defaultCountry` applies only to numbers written without a +country code.
 */
export function normalizePhone(input: string, defaultCountry?: CountryCode): PhoneResult {
  const trimmed = input.trim();
  if (!trimmed) return { ok: false, reason: "empty" };
  const parsed = parsePhoneNumberFromString(trimmed, defaultCountry);
  if (!parsed) return { ok: false, reason: "unparseable" };
  if (!parsed.isValid()) return { ok: false, reason: "invalid" };
  return { ok: true, e164: parsed.number, type: parsed.getType() };
}

/** Last four digits only — the most a staff list should show without opening a record. */
export function maskPhone(e164: string): string {
  return `•••• ${e164.slice(-4)}`;
}
