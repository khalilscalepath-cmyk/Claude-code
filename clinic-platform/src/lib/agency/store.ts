import { withQueryTimeout } from "@/lib/db/timeout";
import { createAgencyMemoryStore } from "./memory-store";
import type { AgencyStore } from "./types";

/** Postgres when DATABASE_URL is set, otherwise the in-memory sandbox (with [DEMO DATA] clinics). */
export async function getAgencyStore(): Promise<AgencyStore> {
  if (process.env.DATABASE_URL) {
    const { createAgencyPostgresStore } = await import("./postgres-store");
    return withQueryTimeout(createAgencyPostgresStore());
  }
  return createAgencyMemoryStore();
}
