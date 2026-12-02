import type { ResendEnv } from "./env";

/** Send a plain-text email through Resend. */
export async function sendEmail(
  env: ResendEnv,
  message: { to: string; subject: string; text: string },
  timeoutMs = 8000,
): Promise<{ id: string }> {
  const response = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { authorization: `Bearer ${env.key}`, "content-type": "application/json" },
    body: JSON.stringify({ from: env.from, to: [message.to], subject: message.subject, text: message.text }),
    signal: AbortSignal.timeout(timeoutMs),
  });
  const data = (await response.json().catch(() => null)) as { id?: string; message?: string } | null;
  if (!response.ok || !data?.id) throw new Error(data?.message ?? `Resend returned HTTP ${response.status}`);
  return { id: data.id };
}
