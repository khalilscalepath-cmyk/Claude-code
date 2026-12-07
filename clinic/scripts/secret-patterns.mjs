/**
 * One list of secret shapes, used by the secret scan (pre-commit + CI) and the
 * Claude Code edit guard. Findings are reported by name and location only —
 * never echo the matched value.
 */
export const SECRET_PATTERNS = [
  { name: "private key", re: /-----BEGIN [A-Z ]*PRIVATE KEY-----/ },
  { name: "AWS access key", re: /\b(?:AKIA|ASIA)[0-9A-Z]{16}\b/ },
  { name: "GitHub token", re: /\b(?:gh[pousr]_[A-Za-z0-9]{36,}|github_pat_[A-Za-z0-9_]{40,})\b/ },
  { name: "Slack token", re: /\bxox[abprs]-[A-Za-z0-9-]{10,}\b/ },
  { name: "Stripe live key", re: /\b(?:sk|rk)_live_[A-Za-z0-9]{16,}\b/ },
  { name: "Anthropic key", re: /\bsk-ant-[A-Za-z0-9_-]{20,}\b/ },
  { name: "OpenAI key", re: /\bsk-(?:proj-)?[A-Za-z0-9_-]{32,}\b/ },
  { name: "Google API key", re: /\bAIza[0-9A-Za-z_-]{35}\b/ },
  { name: "Twilio API key", re: /\bSK[0-9a-f]{32}\b/ },
  { name: "SendGrid key", re: /\bSG\.[A-Za-z0-9_-]{22}\.[A-Za-z0-9_-]{43}\b/ },
  {
    name: "database URL with password",
    re: /\bpostgres(?:ql)?:\/\/[^\s:/@'"`]+:[^\s@'"`]+@[^\s/'"`]+/,
  },
  {
    name: "hard-coded credential",
    re: /[\w-]*(?:api[_-]?key|secret|token|password|passwd)["']?\s*[:=]\s*["'`][^"'`\s]{16,}["'`]/i,
  },
];

/** Obvious placeholders and local-only values are fine to commit. */
const ALLOWED =
  /example\.(?:com|org|net)|\.test\b|\.invalid\b|localhost|127\.0\.0\.1|@postgres[:/]|\b(?:test|dummy|fake|placeholder|sample|changeme|redacted)\b|x{6,}/i;

/** @returns {{ name: string, line: number }[]} */
export function findSecrets(text) {
  const findings = [];
  const lines = text.split("\n");
  lines.forEach((line, i) => {
    // First (most specific) match per line is enough to point a person at it.
    for (const { name, re } of SECRET_PATTERNS) {
      const m = line.match(re);
      if (m && !ALLOWED.test(m[0])) {
        findings.push({ name, line: i + 1 });
        break;
      }
    }
  });
  return findings;
}

/** Files that must never be committed, whatever they contain. */
export function isForbiddenFile(path) {
  const base = path.split("/").pop() ?? path;
  if (base === ".env.example") return false;
  return base === ".env" || base.startsWith(".env.") || /\.(pem|p12|pfx|key)$/i.test(base);
}
