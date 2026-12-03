import { createHmac, timingSafeEqual } from "node:crypto";
import type { WhatsAppEnv } from "./env";

/** A WhatsApp Cloud API error with Meta's error code, when there is one. */
export class WhatsAppError extends Error {
  constructor(
    message: string,
    readonly code?: number,
    /** The HTTP status WhatsApp answered with, when it answered at all. */
    readonly httpStatus?: number,
  ) {
    super(message);
    this.name = "WhatsAppError";
  }
}

async function postMessage(env: WhatsAppEnv, payload: object, timeoutMs: number): Promise<{ id: string }> {
  const response = await fetch(`https://graph.facebook.com/${env.version}/${env.phoneNumberId}/messages`, {
    method: "POST",
    headers: { authorization: `Bearer ${env.token}`, "content-type": "application/json" },
    body: JSON.stringify({ messaging_product: "whatsapp", recipient_type: "individual", ...payload }),
    signal: AbortSignal.timeout(timeoutMs),
  });
  const data = (await response.json().catch(() => null)) as {
    messages?: { id: string }[];
    error?: { message?: string; code?: number };
  } | null;
  if (!response.ok) throw new WhatsAppError(data?.error?.message ?? `WhatsApp returned HTTP ${response.status}`, data?.error?.code, response.status);
  const id = data?.messages?.[0]?.id;
  if (!id) throw new WhatsAppError("WhatsApp did not return a message id");
  return { id };
}

const digits = (e164: string) => e164.replace(/\D/g, "");

/** A template's buttons in the order Meta approved them: quick replies carry a payload, a URL button its link ending. */
export type TemplateButtonParam = { type: "quick_reply"; payload: string } | { type: "url"; suffix: string };

/** Send an approved template, e.g. the instant booking confirmation with quick-reply buttons. */
export function sendTemplate(
  env: WhatsAppEnv,
  message: {
    to: string;
    name: string;
    language: string;
    bodyParams: string[];
    quickReplyPayloads?: string[];
    buttons?: TemplateButtonParam[];
  },
  timeoutMs = 8000,
) {
  const buttons: TemplateButtonParam[] =
    message.buttons ?? (message.quickReplyPayloads ?? []).map((payload) => ({ type: "quick_reply", payload }));
  return postMessage(
    env,
    {
      to: digits(message.to),
      type: "template",
      template: {
        name: message.name,
        language: { code: message.language },
        components: [
          ...(message.bodyParams.length ? [{ type: "body", parameters: message.bodyParams.map((text) => ({ type: "text", text })) }] : []),
          ...buttons.map((b, index) =>
            b.type === "quick_reply"
              ? { type: "button", sub_type: "quick_reply", index, parameters: [{ type: "payload", payload: b.payload }] }
              : { type: "button", sub_type: "url", index, parameters: [{ type: "text", text: b.suffix }] },
          ),
        ],
      },
    },
    timeoutMs,
  );
}

/** Send a plain text reply. Only allowed within 24 hours of the patient's last message to us. */
export function sendText(env: WhatsAppEnv, message: { to: string; body: string }, timeoutMs = 8000) {
  return postMessage(env, { to: digits(message.to), type: "text", text: { body: message.body, preview_url: false } }, timeoutMs);
}

/** Meta signs every webhook with the app secret: header "X-Hub-Signature-256: sha256=<hex>". */
export function verifySignature(rawBody: string, header: string | null, appSecret: string): boolean {
  if (!header?.startsWith("sha256=")) return false;
  const expected = Buffer.from(createHmac("sha256", appSecret).update(rawBody, "utf8").digest("hex"), "utf8");
  const given = Buffer.from(header.slice("sha256=".length), "utf8");
  return expected.length === given.length && timingSafeEqual(expected, given);
}
