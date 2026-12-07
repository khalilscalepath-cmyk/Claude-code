import { expect, test } from "@playwright/test";
import { HEALTH_TOKEN_FOR_TESTS } from "../support/constants";

test("health reports ok with full detail and is never cached", async ({ request }) => {
  const res = await request.get("/api/health", {
    headers: { authorization: `Bearer ${HEALTH_TOKEN_FOR_TESTS}` },
  });
  expect(res.status()).toBe(200);
  expect(res.headers()["cache-control"]).toBe("no-store");
  const body = await res.json();
  expect(body.status).toMatch(/^(ok|degraded)$/);
  expect(body.checks.database.ok).toBe(true);
  expect(body.checks.queue).toEqual(
    expect.objectContaining({ overdue: expect.any(Number), stuckSending: expect.any(Number) }),
  );
});

test("security headers are set on every response", async ({ request }) => {
  const res = await request.get("/api/health");
  const h = res.headers();
  expect(h["x-content-type-options"]).toBe("nosniff");
  expect(h["x-frame-options"]).toBe("DENY");
  expect(h["content-security-policy"]).toContain("frame-ancestors 'none'");
  expect(h["x-powered-by"]).toBeUndefined();
});
