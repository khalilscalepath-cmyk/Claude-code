/**
 * Phase 2 hooks stay switched off and out of sight, and Bookings by source counts correctly.
 */
import assert from "node:assert/strict";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { dirname, join, relative, resolve } from "node:path";
import { afterEach, beforeEach, describe, it } from "node:test";
import { fileURLToPath } from "node:url";
import { GET as sourcesRoute } from "@/app/api/agency/sources/route";
import { clientConfigSchema, getClient } from "@/config/client.config";
import { clientRegistry } from "@/config/clients";
import { createSession, SESSION_COOKIE } from "@/lib/agency/auth";
import { bookingsBySource, sourceOf } from "@/lib/agency/sources";
import { getStore } from "@/lib/leads/store";
import type { Lead, Store } from "@/lib/leads/types";
import { CALL_OUTCOMES, PHASE2, PHASE2_ENV } from "@/lib/phase2";
import { zonedTime } from "@/lib/zoned";

delete process.env.DATABASE_URL;
const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");

function files(dir: string, out: string[] = []): string[] {
  for (const name of readdirSync(dir)) {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) files(path, out);
    else if (/\.(ts|tsx|mjs|css)$/.test(name)) out.push(path);
  }
  return out;
}
const src = files(join(root, "src")).map((path) => ({ path: relative(root, path), text: readFileSync(path, "utf8") }));
/** What a patient can see: every page and component outside the agency hub, the front desk and the API. */
const patientFacing = src.filter(
  (f) => /^src\/(app|components)\//.test(f.path) && !/^src\/app\/(agency|desk|api)\//.test(f.path) && !f.path.startsWith("src/components/desk"),
);
const desk = src.filter((f) => f.path.startsWith("src/app/desk/"));

describe("Phase 2 switches", () => {
  it("are off for every clinic", () => {
    for (const id of Object.keys(clientRegistry)) {
      assert.deepEqual(getClient(id).phase2, { missedCalls: false, callNotes: false, adTracking: false }, id);
    }
  });

  it("can't be switched on before the part is built", () => {
    for (const feature of ["missedCalls", "callNotes", "adTracking"] as const) {
      const raw = { ...clientRegistry["demo-dental"], phase2: { [feature]: true } };
      const parsed = clientConfigSchema.safeParse(raw);
      assert.equal(parsed.success, false, feature);
      if (!parsed.success) assert.match(parsed.error.issues[0].message, /Phase 2 and not built yet/);
    }
  });

  it("each has a Coming soon entry with its SOP, and the call outcomes match SOP 9", () => {
    assert.deepEqual(PHASE2.map((p) => p.id).sort(), ["adTracking", "callNotes", "missedCalls"]);
    const sops = readFileSync(join(root, "docs", "SOPs.md"), "utf8");
    for (const item of PHASE2) assert.match(sops, new RegExp(`## ${item.sop}: `));
    assert.match(sops, new RegExp(CALL_OUTCOMES.join(" / ")));
  });
});

describe("nothing from Phase 2 runs or shows", () => {
  it("adds no endpoint: the API routes are exactly the ones built", () => {
    const routes = src
      .filter((f) => f.path.startsWith("src/app/api/") && f.path.endsWith("/route.ts"))
      .map((f) => f.path.replace(/^src\/app\/api\//, "").replace(/\/route\.ts$/, ""))
      .sort();
    assert.deepEqual(routes, [
      "agency/activity",
      "agency/audits/[id]",
      "agency/demo/book",
      "agency/demo/reset",
      "agency/demo/run-daily",
      "agency/demo/simulate",
      "agency/prospects",
      "agency/prospects/[id]",
      "agency/prospects/export",
      "agency/session",
      "agency/settings",
      "agency/sources",
      "cron/reactivate",
      "desk/bookings",
      "desk/bookings/[id]",
      "desk/overview",
      "desk/session",
      "health",
      "leads",
      "webhooks/visit-completed",
      "webhooks/whatsapp",
    ]);
  });

  it("reads none of the Phase 2 keys", () => {
    for (const name of PHASE2_ENV) {
      const readers = src.filter((f) => f.text.includes(`process.env.${name}`) || f.text.includes(`env["${name}"]`));
      assert.deepEqual(readers.map((f) => f.path), [], name);
    }
    const example = readFileSync(join(root, ".env.example"), "utf8");
    for (const name of PHASE2_ENV) assert.match(example, new RegExp(`^${name}=$`, "m"));
  });

  it("puts no ad or tracking code anywhere", () => {
    const tracking = /fbq\(|gtag\(|connect\.facebook\.net|googletagmanager|google-analytics|doubleclick|_fbp|dataLayer\.push/;
    assert.deepEqual(src.filter((f) => tracking.test(f.text)).map((f) => f.path), []);
  });

  it("keeps Phase 2 off the patient pages and the front desk", () => {
    const words = /missed[- ]call|call notes?|coming soon|phase 2|pixel|conversion/i;
    const hits = [...patientFacing, ...desk].filter((f) => words.test(f.text.replace(/\/\*[\s\S]*?\*\/|\/\/.*$/gm, "")));
    assert.deepEqual(hits.map((f) => f.path), []);
    assert.ok(patientFacing.some((f) => f.path === "src/app/page.tsx"), "the scan covers the booking page");
  });
});

describe("Bookings by source", () => {
  const dental = getClient("demo-dental");
  const at = (date: string, hh: number, mm = 0) => zonedTime(date, hh * 60 + mm, "Africa/Lagos");
  const NOW = at("2026-12-20", 12);
  let store: Store;
  let seq = 0;

  beforeEach(async () => {
    delete (globalThis as { __sandbox?: unknown }).__sandbox;
    store = await getStore();
  });

  const lead = (over: Partial<Lead>) =>
    store.leads.create({
      reference: `BSD-S${String(seq++).padStart(4, "0")}`,
      clientId: dental.id,
      locationId: null,
      createdAt: at("2026-12-10", 9),
      source: "website",
      landingPath: "/",
      utm: null,
      treatmentId: "scale-polish",
      treatmentName: "Check-up, scale and polish",
      preferredDate: "2026-12-11",
      preferredWindow: "morning",
      voucherCode: null,
      name: "Test Patient",
      phone: `+2348037${String(100000 + seq)}`,
      channel: "whatsapp",
      consent: true,
      consentAt: at("2026-12-10", 9),
      ...over,
    });

  it("names each source the way SOP 10 tags it", () => {
    assert.deepEqual(sourceOf({ source: "website", utm: { source: "Instagram", medium: "paid", campaign: "june-checkup" } }), {
      source: "instagram (paid)",
      campaign: "june-checkup",
    });
    assert.deepEqual(sourceOf({ source: "website", utm: { source: "google" } }), { source: "google", campaign: null });
    assert.deepEqual(sourceOf({ source: "website", utm: null }), { source: "Booking page, no tag", campaign: null });
    assert.deepEqual(sourceOf({ source: "referral", utm: null }), { source: "Friend referral", campaign: null });
    assert.deepEqual(sourceOf({ source: "desk", utm: null }), { source: "Added at the desk", campaign: null });
    assert.deepEqual(sourceOf({ source: "demo_seed_instagram_ad", utm: null }), { source: "instagram ad", campaign: null });
  });

  it("counts requests, confirmed visits and visits that happened, this month and last", async () => {
    const ad = { source: "instagram", medium: "paid", campaign: "dec-whitening" };
    await lead({ utm: ad, status: "completed", confirmedAt: at("2026-12-10", 10), appointmentAt: at("2026-12-12", 10), completedAt: at("2026-12-12", 11) });
    await lead({ utm: ad, status: "booked", confirmedAt: at("2026-12-11", 10), appointmentAt: at("2026-12-22", 10) });
    await lead({ utm: ad, status: "lost" });
    await lead({ source: "referral", status: "no_show", confirmedAt: at("2026-12-11", 10) });
    await lead({});
    // Last month, and after "now": not in this month's numbers.
    await lead({ utm: ad, createdAt: at("2026-11-30", 23, 50) });

    const report = await bookingsBySource(store, dental.id, NOW, "this");
    assert.equal(report.month, "December");
    assert.equal(report.from, "2026-12-01");
    assert.equal(report.to, "2026-12-20");
    assert.deepEqual(report.rows[0], { source: "instagram (paid)", campaign: "dec-whitening", bookings: 3, confirmed: 2, visited: 1 });
    assert.deepEqual(
      report.rows.slice(1).map((r) => [r.source, r.bookings, r.confirmed]),
      [
        ["Friend referral", 1, 1],
        ["Booking page, no tag", 1, 0],
      ],
    );
    assert.deepEqual(report.total, { bookings: 5, confirmed: 3, visited: 1 });

    const last = await bookingsBySource(store, dental.id, NOW, "last");
    assert.equal(last.month, "November");
    assert.equal(last.to, "2026-11-30");
    assert.deepEqual(last.total, { bookings: 1, confirmed: 0, visited: 0 });
  });

  describe("on the agency hub", () => {
    beforeEach(() => {
      process.env.AGENCY_PIN = "fern-4821-lagoon";
    });
    afterEach(() => delete process.env.AGENCY_PIN);

    it("needs the agency sign-in, then lists every clinic on this site", async () => {
      const url = "https://clinic.test/api/agency/sources?month=last";
      assert.equal((await sourcesRoute(new Request(url))).status, 401);
      const cookie = `${SESSION_COOKIE}=${(await createSession("fern-4821-lagoon")).value}`;
      const response = await sourcesRoute(new Request(url, { headers: { cookie } }));
      assert.equal(response.status, 200);
      const body = await response.json();
      assert.equal(body.month, "last");
      assert.deepEqual(
        body.clinics.map((c: { clientId: string }) => c.clientId),
        ["demo-dental", "demo-medspa"],
      );
      assert.doesNotMatch(JSON.stringify(body), /\+234|Test Patient/, "counts only, no patient details");
    });
  });
});
