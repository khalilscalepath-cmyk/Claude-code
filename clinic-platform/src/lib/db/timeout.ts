/**
 * A slow or unreachable database must give a clear error within seconds, not a page that never
 * loads. postgres-js has a connect timeout but no per-query one, and poolers (Neon, Supabase)
 * refuse a statement_timeout sent at connect time, so every store call is raced against a timer.
 * The query itself may still finish in the background; the person gets an answer either way.
 */
export const QUERY_TIMEOUT_MS = 10_000;

export class DatabaseTimeoutError extends Error {
  constructor(what: string, ms: number) {
    super(`${what} took longer than ${ms / 1000} s`);
    this.name = "DatabaseTimeout";
  }
}

function race<T>(work: Promise<T>, what: string, ms: number): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new DatabaseTimeoutError(what, ms)), ms);
  });
  return Promise.race([work, timeout]).finally(() => clearTimeout(timer));
}

/** Wrap every method of a store (and of its groups, like store.leads) with the time limit. */
export function withQueryTimeout<T extends object>(store: T, ms = QUERY_TIMEOUT_MS): T {
  const wrapGroup = (group: object, path: string): object =>
    Object.fromEntries(
      Object.entries(group).map(([key, value]) => {
        if (typeof value === "function") {
          const fn = value as (...args: unknown[]) => unknown;
          return [
            key,
            (...args: unknown[]) => {
              const result = fn.apply(group, args);
              return result instanceof Promise ? race(result, `${path}.${key}`, ms) : result;
            },
          ];
        }
        if (value && typeof value === "object" && !Array.isArray(value) && !(value instanceof Date)) return [key, wrapGroup(value, `${path}.${key}`)];
        return [key, value];
      }),
    );
  return wrapGroup(store, "store") as T;
}
