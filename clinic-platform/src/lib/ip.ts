import { createHash } from "node:crypto";

/** One-way, salted hash of an IP address, so limits work without storing the IP itself. */
export function hashIp(ip: string): string {
  return createHash("sha256")
    .update(`${process.env.IP_HASH_SALT ?? "clinic-growth"}:${ip}`)
    .digest("hex")
    .slice(0, 32);
}

/** The visitor's IP as Vercel passes it. */
export function requestIp(request: Request): string | null {
  return request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || request.headers.get("x-real-ip");
}
