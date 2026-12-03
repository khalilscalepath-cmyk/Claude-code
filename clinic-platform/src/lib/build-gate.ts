/**
 * A live clinic must never run on the in-memory sandbox: bookings would sit in one server's
 * memory and vanish when Vercel starts a fresh one. So a production deploy of a live clinic
 * without DATABASE_URL stops the build with a clear message. Demo clinics, preview deploys and
 * local builds are not blocked (local builds only get a warning).
 */
export interface GateInput {
  clientId: string;
  mode: "demo" | "live";
  databaseUrl: string | undefined;
  /** VERCEL_ENV: "production", "preview" or "development"; unset off Vercel. */
  vercelEnv: string | undefined;
}

export type GateResult = { ok: true; note: string } | { ok: false; message: string };

export function liveDatabaseGate({ clientId, mode, databaseUrl, vercelEnv }: GateInput): GateResult {
  if (mode === "demo") return { ok: true, note: `Database check: ${clientId} is a demo clinic; the sandbox is fine.` };
  if (databaseUrl?.trim()) return { ok: true, note: `Database check: ${clientId} is live and DATABASE_URL is set.` };
  const message =
    `${clientId} is a live clinic but DATABASE_URL is not set. Bookings would be kept in server memory and lost. ` +
    "Add DATABASE_URL in Vercel → Settings → Environment Variables (Neon or Supabase free tier), then redeploy.";
  if (vercelEnv === "production") return { ok: false, message };
  return { ok: true, note: `Warning: ${message}` };
}
