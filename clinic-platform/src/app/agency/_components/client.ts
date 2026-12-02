/** Fetch helper for the hub's client screens. A lapsed session goes back to the PIN screen. */
import type { AuditData, Prospect } from "@/lib/agency/types";

export type ProspectDTO = Omit<Prospect, "createdAt" | "updatedAt"> & { createdAt: string; updatedAt: string };
export type FieldErrors = Partial<Record<string, string[]>>;

export class ApiError extends Error {
  constructor(message: string, readonly status: number, readonly fieldErrors?: FieldErrors) {
    super(message);
  }
}

export async function api<T>(url: string, init: { method?: string; body?: unknown } = {}): Promise<T> {
  let res: Response;
  try {
    res = await fetch(url, {
      method: init.method ?? "GET",
      headers: init.body === undefined ? undefined : { "Content-Type": "application/json" },
      body: init.body === undefined ? undefined : JSON.stringify(init.body),
      cache: "no-store",
    });
  } catch {
    throw new ApiError("No connection. Check your internet and try again.", 0);
  }
  if (res.status === 401) {
    const next = encodeURIComponent(location.pathname + location.search);
    location.assign(new URL(`/agency/login?next=${next}`, location.origin).href);
    throw new ApiError("Sign in again", 401);
  }
  const body = (await res.json().catch(() => null)) as ({ ok?: boolean; error?: string; fieldErrors?: FieldErrors } & T) | null;
  if (!res.ok || !body?.ok) {
    throw new ApiError(body?.error ?? "Something went wrong. Try again.", res.status, body?.fieldErrors);
  }
  return body;
}

export interface ProspectsResponse {
  storage: "database" | "sandbox";
  prospects: ProspectDTO[];
  leakTotals: Record<string, number>;
}

export interface ProspectDetailResponse {
  prospect: ProspectDTO;
  audit: { data: AuditData; updatedAt: string } | null;
  blankAudit: AuditData;
}

export const errorText = (error: unknown) => (error instanceof Error ? error.message : "Something went wrong. Try again.");
