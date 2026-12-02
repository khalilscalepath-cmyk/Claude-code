import { runAfter } from "@/lib/defer";
import { submitLead } from "@/lib/leads/submit";

/**
 * POST /api/leads — save a new booking request and confirm it to the patient.
 * Body: JSON matching `leadInputSchema` (src/lib/leads/input.ts).
 * 201 → saved; `message` says whether the WhatsApp confirmation went out.
 * 400 → fix the fields in `fieldErrors`. 429 → too many from this device. 500 → storage failed.
 */
export async function POST(request: Request) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return Response.json({ ok: false, error: "Send the booking as JSON" }, { status: 400 });
  }
  const ip = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || request.headers.get("x-real-ip");
  const result = await submitLead(body, { ip, defer: runAfter });
  return Response.json(result.body, { status: result.status });
}
