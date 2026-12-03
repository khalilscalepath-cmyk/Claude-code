/**
 * Logging that never carries patient details. Vercel keeps logs, so a phone number or name
 * that slips into one is a privacy leak (NDPA 2023). Every failure is logged through
 * `logFailure`, which strips anything that looks like a number, email or quoted value from the
 * error text and returns a short code. The same code goes back to the person in the error
 * message, so a failure they report can be found in the logs without anyone sharing details.
 *
 * `scripts/check-logs.mjs` fails the build if a log line passes a raw error message or
 * anything named like personal data.
 */

const SCRUB: [RegExp, string][] = [
  // Postgres: Key (phone)=(+2348031234567) already exists.
  [/\((?:[^()]|\([^()]*\))*\)=\((?:[^()]|\([^()]*\))*\)/g, "(…)=(…)"],
  [/[\w.+-]+@[\w-]+\.[\w.-]+/g, "[email]"],
  // Phone numbers and other long digit runs (7+ characters). Short codes like 131026 stay.
  [/\+?\d[\d\s().-]{5,}\d/g, "[number]"],
  [/'[^'\n]{2,}'/g, "'…'"],
  [/"[^"\n]{2,}"/g, '"…"'],
];

/** Remove anything that could identify a person from text that is about to be logged. */
export function scrub(text: unknown, max = 200): string {
  let out = typeof text === "string" ? text : text instanceof Error ? text.message : String(text);
  for (const [pattern, replacement] of SCRUB) out = out.replace(pattern, replacement);
  out = out.replace(/\s+/g, " ").trim();
  return out.length > max ? `${out.slice(0, max)}…` : out;
}

// No 0/O or 1/I/L, so a code read out over the phone isn't misheard.
const ALPHABET = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";

/** A short code like "K7Q2MX" that ties an error message to its log line. */
export function errorCode(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(6));
  return Array.from(bytes, (b) => ALPHABET[b % ALPHABET.length]).join("");
}

/**
 * Log a failure without personal details and return its code.
 * `what` names the step ("save booking", "confirmation for BSD-7K2QM"); never put names or numbers in it.
 */
export function logFailure(scope: string, what: string, error: unknown): string {
  const code = errorCode();
  const kind = error instanceof Error ? error.name : typeof error;
  console.error(`[${scope}] ${what} failed (${code}) ${kind}: ${scrub(error)}`);
  return code;
}
