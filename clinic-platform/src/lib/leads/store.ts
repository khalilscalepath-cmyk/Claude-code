import { createMemoryStore } from "./memory-store";
import type { Store } from "./types";

/** Postgres when DATABASE_URL is set, otherwise the in-memory sandbox. */
export async function getStore(): Promise<Store> {
  if (process.env.DATABASE_URL) {
    const { createPostgresStore } = await import("./postgres-store");
    return createPostgresStore();
  }
  return createMemoryStore();
}
