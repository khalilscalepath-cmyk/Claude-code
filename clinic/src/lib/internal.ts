import { notFound } from "next/navigation";
import { type Env, getEnv } from "./env";

/**
 * Internal pages (/kit, /dev/*) exist in development and on previews that opt in.
 * In production they are a plain 404 — not a login wall, not a hint that they exist.
 */
export function internalRoutesEnabled(env: Env = getEnv()): boolean {
  return env.NODE_ENV !== "production" || env.ENABLE_INTERNAL_ROUTES;
}

export function requireInternalRoutes(): void {
  if (!internalRoutesEnabled()) notFound();
}
