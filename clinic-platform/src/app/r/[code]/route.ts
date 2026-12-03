import { getClient } from "@/config/client.config";
import { perRequest } from "@/lib/http";
import { getStore } from "@/lib/leads/store";

/**
 * The "Leave a Google review" button: /r/<private code> notes that the patient opened the
 * link (so the day-3 reminder isn't sent), then opens the clinic's Google review page.
 * Demo clinics open a short demo page instead of a real business's review form.
 */
const PREVIEW_BOTS = /whatsapp|facebookexternalhit|facebot|bot|crawler|spider|preview/i;

export async function GET(request: Request, { params }: { params: Promise<{ code: string }> }) {
  await perRequest();
  const { code } = await params;
  const home = new URL("/", request.url);
  if (!/^[a-z0-9]{6,20}$/.test(code)) return Response.redirect(home, 302);

  const store = await getStore();
  const lead = await store.leads.byReviewCode(code);
  if (!lead) return Response.redirect(home, 302);

  let target: string;
  try {
    const client = getClient(lead.clientId);
    const demo = client.mode === "demo" || client.clinic.googleReviewUrl.includes("DEMO_DATA");
    target = demo ? new URL("/r/demo", request.url).toString() : client.clinic.googleReviewUrl;
  } catch {
    return Response.redirect(home, 302);
  }
  // Link previews and scanners aren't the patient opening it.
  const agent = request.headers.get("user-agent") ?? ""; // copy-guard: allow (HTTP header name)
  if (!lead.reviewOpenedAt && !PREVIEW_BOTS.test(agent)) {
    await store.leads.update(lead.id, { reviewOpenedAt: new Date() });
  }
  return new Response(null, { status: 302, headers: { Location: target, "Cache-Control": "no-store", "X-Robots-Tag": "noindex" } });
}
