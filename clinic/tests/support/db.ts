import { type DbHandle, openDb } from "@/db/client";
import { clinics, contacts } from "@/db/schema";
import { asClinicId, type ClinicId } from "@/db/tenant";
import { recordConsent } from "@/modules/consent";
import type { ConsentPurpose } from "@/modules/messaging/kinds";

/** A brand-new in-memory Postgres (PGlite) with all migrations applied. */
export async function freshDb(): Promise<DbHandle> {
  const handle = openDb({ memory: true });
  await handle.migrate();
  return handle;
}

let n = 0;

export async function makeClinic(
  handle: DbHandle,
  overrides: Partial<typeof clinics.$inferInsert> = {},
): Promise<ClinicId> {
  n++;
  const [row] = await handle.db
    .insert(clinics)
    .values({
      slug: `test-clinic-${n}`,
      name: `Test Clinic ${n}`,
      timezone: "America/Chicago",
      ...overrides,
    })
    .returning({ id: clinics.id });
  if (!row) throw new Error("makeClinic failed");
  return asClinicId(row.id);
}

export async function makeContact(
  handle: DbHandle,
  clinicId: ClinicId,
  options: { phone?: string | null; timezone?: string; consent?: ConsentPurpose[] } = {},
): Promise<string> {
  n++;
  const [row] = await handle.db
    .insert(contacts)
    .values({
      clinicId,
      kind: "patient",
      firstName: `Person${n}`,
      phoneE164:
        options.phone === undefined ? `+1312555${String(1000 + n).slice(-4)}` : options.phone,
      timezone: options.timezone ?? null,
    })
    .returning({ id: contacts.id });
  if (!row) throw new Error("makeContact failed");
  for (const purpose of options.consent ?? ["service", "feedback", "marketing"]) {
    await recordConsent(handle.db, {
      clinicId,
      contactId: row.id,
      channel: "sms",
      purpose,
      status: "granted",
      method: "booking_form",
      evidence: "test",
      recordedBy: "test",
      capturedAt: new Date("2026-01-01T00:00:00Z"),
    });
  }
  return row.id;
}
