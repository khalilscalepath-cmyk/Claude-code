import { z } from "zod";
import { getBookableClientIds, getClient } from "@/config/client.config";
import { fail, guarded, invalid, json, readJson } from "@/lib/agency/api";
import { runAfter } from "@/lib/defer";
import { submitLead } from "@/lib/leads/submit";
import { upcomingDays } from "@/lib/schedule";

const schema = z.object({
  clientId: z.string().min(1).max(64),
  name: z.string().trim().min(2, "Enter a name").max(80),
  phone: z.string().trim().min(7, "Enter your WhatsApp number").max(24),
});

/**
 * POST /api/agency/demo/book  { clientId, name, phone } → a test booking for the next open
 * slot, sent to your own number. With WhatsApp keys set this is a real message.
 */
export function POST(request: Request) {
  return guarded(request, async () => {
    const parsed = await readJson(request);
    if (!parsed.ok) return parsed.response;
    const input = schema.safeParse(parsed.body);
    if (!input.success) return invalid(input.error);
    if (!getBookableClientIds().includes(input.data.clientId)) return fail("That clinic doesn't take bookings here", 400);

    const client = getClient(input.data.clientId);
    const now = new Date();
    const day = upcomingDays(client.hours, client.timeZone, now, 1)[0];
    const service = client.services[0];
    if (!day || !service) return fail("This clinic has no open times in the next 4 weeks", 400);

    const result = await submitLead(
      {
        clientId: client.id,
        treatmentId: service.id,
        preferredDate: day.date,
        preferredWindow: day.windows[0].id,
        name: input.data.name,
        phone: input.data.phone,
        consent: true,
        source: "agency_test",
        startedAt: now.getTime() - 30_000,
      },
      { now, ip: null, defer: runAfter },
    );
    return json(result.body, result.status);
  });
}
