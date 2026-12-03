import { runAfter } from "@/lib/defer";
import { requestIp } from "@/lib/ip";
import { submitLead } from "@/lib/leads/submit";
import { crossSiteRefusal, readJsonBody } from "@/lib/api-guard";

/**
 * POST /api/leads — save a new booking request and confirm it to the patient.
 * Body: JSON matching `leadInputSchema` (src/lib/leads/input.ts).
 * 201 → saved; `message` says whether the WhatsApp confirmation went out.
 * 400 → not JSON, or fix the fields in `fieldErrors`. 403 → sent from another site. 413 → over 16 KB.
 * 429 → too many from this device. 500 → storage failed (the error includes a code for the logs).
 */
export async function POST(request: Request) {
  const refused = crossSiteRefusal(request);
  if (refused) return refused;
  const read = await readJsonBody(request, "Send the booking as JSON");
  if (!read.ok) return Response.json({ ok: false, error: read.error }, { status: read.status });
  const result = await submitLead(read.body, { ip: requestIp(request), defer: runAfter });
  return Response.json(result.body, { status: result.status });
}
