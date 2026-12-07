import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { Db, DbHandle } from "@/db/client";
import { outboundMessages } from "@/db/schema";
import { parseEnv } from "@/lib/env";
import { canSeeHealthDetail, checkHealth, configProblems } from "@/lib/health";
import { freshDb, makeClinic, makeContact } from "../support/db";

const NOW = new Date("2026-03-10T17:00:00Z");
const devEnv = parseEnv({});

let h: DbHandle;
beforeAll(async () => {
  h = await freshDb();
});
afterAll(async () => {
  await h.close();
});

async function insertMessage(
  status: "deferred" | "sending",
  at: { notBefore?: Date; updatedAt?: Date },
) {
  const clinicId = await makeClinic(h);
  const contactId = await makeContact(h, clinicId);
  await h.db.insert(outboundMessages).values({
    clinicId,
    contactId,
    channel: "sms",
    kind: "appointment_reminder",
    purpose: "service",
    toAddress: "+13125550142",
    body: "Reminder",
    status,
    ...at,
  });
}

describe("health", () => {
  it("is ok on an empty, reachable database", async () => {
    const report = await checkHealth(h.db, devEnv, NOW);
    expect(report.status).toBe("ok");
    expect(report.checks.database.ok).toBe(true);
    expect(report.checks.queue).toMatchObject({ ok: true, overdue: 0, stuckSending: 0 });
  });

  it("is degraded when held messages are overdue or a send is stuck", async () => {
    // Inside the 2-minute grace period: still fine.
    await insertMessage("deferred", { notBefore: new Date(NOW.getTime() - 60_000) });
    expect((await checkHealth(h.db, devEnv, NOW)).status).toBe("ok");

    await insertMessage("deferred", { notBefore: new Date(NOW.getTime() - 30 * 60_000) });
    await insertMessage("sending", { updatedAt: new Date(NOW.getTime() - 10 * 60_000) });
    const report = await checkHealth(h.db, devEnv, NOW);
    expect(report.status).toBe("degraded");
    expect(report.checks.queue).toMatchObject({
      ok: false,
      overdue: 1,
      oldestOverdueMinutes: 30,
      stuckSending: 1,
    });
  });

  it("is down — without leaking the error message — when the database fails", async () => {
    const broken = {
      execute: () => Promise.reject(new Error("password authentication failed for user x")),
    } as unknown as Db;
    const report = await checkHealth(broken, devEnv, NOW);
    expect(report.status).toBe("down");
    expect(JSON.stringify(report)).not.toContain("password");
  });

  it("lists incomplete production configuration by name only", () => {
    const problems = configProblems(
      parseEnv({
        NODE_ENV: "production",
        DATABASE_URL: "postgres://u:secret-value@db.example.com/app",
        SENDING_PAUSED: "true",
      }),
    );
    expect(problems).toEqual([
      "APP_URL points at localhost",
      "MESSAGING_PROVIDER is 'dev' (nothing is delivered)",
      "HEALTH_TOKEN is not set",
      "SENDING_PAUSED is on",
    ]);
    expect(problems.join(" ")).not.toContain("secret-value");
    expect(configProblems(devEnv)).toEqual([]);
  });

  it("shows detail only to internal environments or the right bearer token", () => {
    const prod = parseEnv({
      NODE_ENV: "production",
      DATABASE_URL: "postgres://localhost/app",
      HEALTH_TOKEN: "test-token-long-enough",
    });
    expect(canSeeHealthDetail(prod, null)).toBe(false);
    expect(canSeeHealthDetail(prod, "Bearer wrong")).toBe(false);
    expect(canSeeHealthDetail(prod, "Bearer test-token-long-enougX")).toBe(false);
    expect(canSeeHealthDetail(prod, "Bearer test-token-long-enough")).toBe(true);
    expect(canSeeHealthDetail({ ...prod, HEALTH_TOKEN: undefined }, "Bearer ")).toBe(false);
    expect(canSeeHealthDetail({ ...prod, ENABLE_INTERNAL_ROUTES: true }, null)).toBe(true);
    expect(canSeeHealthDetail(devEnv, null)).toBe(true);
  });
});
