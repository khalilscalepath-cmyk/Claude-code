import { and, eq, type SQL } from "drizzle-orm";
import type { PgColumn } from "drizzle-orm/pg-core";
import {
  auditLog,
  consents,
  contacts,
  events,
  outboundMessages,
  staffMembers,
  suppressions,
} from "./schema";

/**
 * Clinic separation. A ClinicId only comes from `asClinicId`, which callers use after they
 * have resolved the clinic from a signed-in staff member or a public slug. Every query on a
 * tenant table goes through `inClinic(...)` so the clinic_id filter can't be forgotten.
 */
export type ClinicId = string & { readonly __brand: "ClinicId" };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function asClinicId(id: string): ClinicId {
  if (!UUID.test(id)) throw new Error("asClinicId: not a UUID");
  return id as ClinicId;
}

/** Every table that holds one clinic's data. The architecture test checks this list is complete. */
export const TENANT_TABLES = {
  staffMembers,
  contacts,
  consents,
  suppressions,
  outboundMessages,
  events,
  auditLog,
} as const;

export function inClinic(
  table: { clinicId: PgColumn },
  clinicId: ClinicId,
  ...conditions: (SQL | undefined)[]
): SQL {
  const scoped = and(eq(table.clinicId, clinicId), ...conditions);
  if (!scoped) throw new Error("inClinic: failed to build condition");
  return scoped;
}
