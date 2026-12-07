import { and, eq } from "drizzle-orm";
import type { Db } from "@/db/client";
import { consents, contacts, suppressions } from "@/db/schema";
import { type ClinicId, inClinic } from "@/db/tenant";
import type { Channel, ConsentPurpose } from "@/modules/messaging/kinds";

type ConsentMethod = (typeof consents.$inferInsert)["method"];

/** Append to the consent ledger. Never update or delete rows: history is the evidence. */
export async function recordConsent(
  db: Db,
  input: {
    clinicId: ClinicId;
    contactId: string;
    channel: Channel;
    purpose: ConsentPurpose;
    status: "granted" | "revoked";
    method: ConsentMethod;
    evidence: string;
    recordedBy: string;
    capturedAt?: Date;
  },
): Promise<void> {
  const [contact] = await db
    .select({ id: contacts.id })
    .from(contacts)
    .where(inClinic(contacts, input.clinicId, eq(contacts.id, input.contactId)))
    .limit(1);
  if (!contact) throw new Error("recordConsent: contact does not belong to this clinic");
  await db.insert(consents).values({ ...input, capturedAt: input.capturedAt ?? new Date() });
}

/**
 * STOP (or equivalent): suppress the address for the channel and revoke every purpose for
 * any contact with that address. Idempotent.
 */
export async function optOut(
  db: Db,
  input: {
    clinicId: ClinicId;
    channel: Channel;
    address: string;
    reason: "stop_keyword" | "staff" | "bounce" | "complaint";
    at?: Date;
  },
): Promise<void> {
  const at = input.at ?? new Date();
  await db.transaction(async (tx) => {
    await tx
      .insert(suppressions)
      .values({
        clinicId: input.clinicId,
        channel: input.channel,
        address: input.address,
        reason: input.reason,
        createdAt: at,
      })
      .onConflictDoNothing();
    const matching = await tx
      .select({ id: contacts.id })
      .from(contacts)
      .where(
        inClinic(
          contacts,
          input.clinicId,
          input.channel === "sms"
            ? eq(contacts.phoneE164, input.address)
            : and(eq(contacts.email, input.address)),
        ),
      );
    for (const c of matching) {
      for (const purpose of ["service", "feedback", "marketing"] as const) {
        await tx.insert(consents).values({
          clinicId: input.clinicId,
          contactId: c.id,
          channel: input.channel,
          purpose,
          status: "revoked",
          method: "inbound_message",
          evidence: `Opt-out (${input.reason})`,
          recordedBy: "system",
          capturedAt: at,
        });
      }
    }
  });
}
