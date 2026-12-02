import { runAfter } from "@/lib/defer";
import { getStore } from "@/lib/leads/store";
import { verifySignature } from "@/lib/messaging/whatsapp";
import { handleWhatsAppWebhook } from "@/lib/messaging/webhook";

/**
 * WhatsApp Cloud API webhook. Set this URL and WHATSAPP_VERIFY_TOKEN in the Meta app
 * (WhatsApp → Configuration) and subscribe to the "messages" field.
 */

/** Meta checks the URL once with a GET before it sends anything. */
export function GET(request: Request) {
  const params = new URL(request.url).searchParams;
  const expected = process.env.WHATSAPP_VERIFY_TOKEN;
  if (expected && params.get("hub.mode") === "subscribe" && params.get("hub.verify_token") === expected) {
    return new Response(params.get("hub.challenge") ?? "", { status: 200, headers: { "content-type": "text/plain" } });
  }
  return new Response("Forbidden", { status: 403 });
}

export async function POST(request: Request) {
  const raw = await request.text();
  const secret = process.env.WHATSAPP_APP_SECRET;
  if (!secret && process.env.WHATSAPP_TOKEN) {
    // Live keys without the app secret would accept forged events. Refuse until it's set.
    console.error("[whatsapp] WHATSAPP_APP_SECRET is missing; webhook refused");
    return new Response("Webhook not configured", { status: 500 });
  }
  if (secret && !verifySignature(raw, request.headers.get("x-hub-signature-256"), secret)) {
    return new Response("Bad signature", { status: 401 });
  }
  let payload: unknown;
  try {
    payload = JSON.parse(raw);
  } catch {
    return new Response("Bad JSON", { status: 400 });
  }
  // Answer Meta at once (it retries slow webhooks); do the work afterwards.
  runAfter(async () => {
    try {
      const summary = await handleWhatsAppWebhook(payload as Parameters<typeof handleWhatsAppWebhook>[0], await getStore());
      console.info(`[whatsapp] webhook: ${JSON.stringify(summary)}`);
    } catch (error) {
      console.error("[whatsapp] webhook failed", error instanceof Error ? error.message : error);
    }
  });
  return new Response("OK", { status: 200 });
}
