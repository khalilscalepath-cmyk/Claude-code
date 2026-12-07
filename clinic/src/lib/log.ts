/**
 * Structured logger that never writes patient data.
 *
 * Rule: log IDs and outcomes, not people. Values under sensitive keys are replaced,
 * and phone numbers / emails inside free text are masked as a second line of defence.
 */

const SENSITIVE_KEY =
  /^(phone|phonee164|mobile|to|toaddress|from|fromaddress|email|firstname|lastname|fullname|name|body|text|message|address|dob|birthdate|notes?|reason|token|password|secret|authorization|cookie|apikey)$/i;

const EMAIL = /[^\s@<>"']+@[^\s@<>"']+\.[a-z]{2,}/gi;
// Phone-like runs not glued to other word characters (keeps UUIDs and ISO dates intact).
const PHONE_LIKE = /(?<![\w-])\+?\d[\d\s().-]{6,}\d(?![\w-])/g;

export const REDACTED = "[redacted]";

export function redactText(text: string): string {
  return text
    .replace(EMAIL, "[email]")
    .replace(PHONE_LIKE, (match) => ((match.match(/\d/g)?.length ?? 0) >= 10 ? "[phone]" : match));
}

export function redact(value: unknown, depth = 0): unknown {
  if (depth > 6) return "[depth]";
  if (typeof value === "string") return redactText(value);
  if (value === null || typeof value !== "object") return value;
  if (value instanceof Date) return value.toISOString();
  if (value instanceof Error) {
    return { name: value.name, message: redactText(value.message) };
  }
  if (Array.isArray(value)) return value.map((v) => redact(v, depth + 1));
  const out: Record<string, unknown> = {};
  for (const [key, v] of Object.entries(value)) {
    out[key] = SENSITIVE_KEY.test(key) ? REDACTED : redact(v, depth + 1);
  }
  return out;
}

type Level = "info" | "warn" | "error";
type Fields = Record<string, unknown>;

function write(level: Level, event: string, fields: Fields = {}): void {
  const line = JSON.stringify({
    level,
    event,
    at: new Date().toISOString(),
    ...(redact(fields) as Fields),
  });
  if (level === "info") process.stdout.write(`${line}\n`);
  else if (level === "warn") console.warn(line);
  else console.error(line);
}

export const log = {
  info: (event: string, fields?: Fields) => write("info", event, fields),
  warn: (event: string, fields?: Fields) => write("warn", event, fields),
  error: (event: string, error: unknown, fields?: Fields) =>
    write("error", event, { ...fields, error }),
};
