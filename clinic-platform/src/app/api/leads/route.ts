import { submitLead } from "@/lib/leads/submit";

/**
 * POST /api/leads — save a new booking request.
 * Body: JSON matching `leadInputSchema` (src/lib/leads/input.ts).
 * 201 → saved. 400 → fix the fields in `fieldErrors`. 500 → storage failed.
 */
export async function POST(request: Request) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return Response.json({ ok: false, error: "Send the booking as JSON." }, { status: 400 });
  }
  const result = await submitLead(body);
  return Response.json(result.body, { status: result.status });
}
