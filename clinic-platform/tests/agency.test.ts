import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { afterEach, beforeEach, describe, it, mock } from "node:test";
import { GET as activityRoute } from "@/app/api/agency/activity/route";
import { PUT as saveAudit } from "@/app/api/agency/audits/[id]/route";
import { POST as bookRoute } from "@/app/api/agency/demo/book/route";
import { POST as resetRoute } from "@/app/api/agency/demo/reset/route";
import { POST as simulateRoute } from "@/app/api/agency/demo/simulate/route";
import { DELETE as deleteOne, GET as getOne, PATCH as patchOne } from "@/app/api/agency/prospects/[id]/route";
import { GET as exportCsv } from "@/app/api/agency/prospects/export/route";
import { GET as listRoute, POST as createRoute } from "@/app/api/agency/prospects/route";
import { GET as getSettings, PUT as putSettings } from "@/app/api/agency/settings/route";
import { maskPhone, median, setupStatus } from "@/lib/agency/activity";
import { createSession, SESSION_COOKIE } from "@/lib/agency/auth";
import { CHECKLISTS } from "@/lib/agency/checklists";
import { DEFAULT_ASSUMPTIONS, emptyAudit } from "@/lib/agency/defaults";
import { computeLeaks, durationLabel, lostShare, reportText, whenLabel } from "@/lib/agency/leaks";
import { resetAgencySandbox } from "@/lib/agency/memory-store";
import { cleanInstagram, parsePastedList, prospectsCsv } from "@/lib/agency/prospects";
import type { AuditData, Prospect } from "@/lib/agency/types";
import { submitLead } from "@/lib/leads/submit";
import { BANNED } from "../scripts/check-copy.mjs";

delete process.env.DATABASE_URL;
const PIN = "fern-4821-lagoon";
let cookie = "";

// Route handlers take (request) or (request, { params }); one loose signature covers both.
type Handler = (req: Request, ctx: { params: Promise<{ id: string }> }) => Promise<Response>;

async function call(handler: Handler, method: string, path: string, body?: unknown, id = "") {
  const req = new Request(`https://hub.test${path}`, {
    method,
    headers: { cookie, ...(body === undefined ? {} : { "content-type": "application/json" }) },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const res = await handler(req, { params: Promise.resolve({ id }) });
  const text = await res.text();
  // eslint-disable-next-line @typescript-eslint/no-explicit-any -- test assertions read deep JSON
  let json: Record<string, any> = {};
  try {
    json = JSON.parse(text);
  } catch {
    json = { text };
  }
  return { status: res.status, json, headers: res.headers, text };
}
const get = (h: Handler | ((req: Request) => Promise<Response>), path: string, id?: string) => call(h as Handler, "GET", path, undefined, id);

const dental = () => structuredClone(DEFAULT_ASSUMPTIONS.dental);
function audit(fn: (a: AuditData) => void = () => {}): AuditData {
  const a = emptyAudit(dental());
  fn(a);
  return a;
}

beforeEach(async () => {
  process.env.AGENCY_PIN = PIN;
  resetAgencySandbox();
  delete (globalThis as { __sandbox?: unknown }).__sandbox;
  cookie = `${SESSION_COOKIE}=${(await createSession(PIN)).value}`;
});
afterEach(() => {
  delete process.env.AGENCY_PIN;
  mock.restoreAll();
});

describe("leak estimate (₦ a month)", () => {
  it("no WhatsApp reply: enquiries × no-reply loss × booking rate × first visit", () => {
    const { leaks, total } = computeLeaks(audit((a) => (a.whatsapp = { sentAt: "2026-12-01T13:14:00Z", repliedAt: null, noReply: true })));
    assert.equal(leaks[0].id, "whatsapp");
    assert.equal(leaks[0].monthly, 360_000); // 60 × 60% × 40% × ₦25,000
    assert.equal(total, 360_000);
    assert.match(leaks[0].working!, /60 enquiries × 60% lost × 40% who book × ₦25,000/);
    assert.match(leaks[0].evidence.join(" "), /Tue 1 Dec at 2:14pm/);
  });

  it("slow replies lose less the sooner they come; under 5 minutes is no leak", () => {
    const at = (minutes: number) =>
      computeLeaks(audit((a) => (a.whatsapp = { sentAt: "2026-12-01T09:00:00Z", repliedAt: new Date(Date.parse("2026-12-01T09:00:00Z") + minutes * 60_000).toISOString(), noReply: false })));
    assert.equal(at(192).total, 180_000); // over an hour: 30%
    assert.match(at(192).leaks[0].evidence[1], /3 h 12 min later/);
    assert.equal(at(30).total, 90_000); // 5 to 60 minutes: half of that
    assert.equal(at(3).leaks.length, 0);
  });

  it("missed calls, late call-backs and after-hours calls", () => {
    assert.equal(computeLeaks(audit((a) => (a.callInHours = { result: "missed", callbackMinutes: null }))).total, 60_000);
    assert.equal(computeLeaks(audit((a) => (a.callInHours = { result: "called_back", callbackMinutes: 30 }))).total, 15_000);
    assert.equal(computeLeaks(audit((a) => (a.callInHours = { result: "called_back", callbackMinutes: 3 }))).total, 0);
    assert.equal(computeLeaks(audit((a) => (a.callInHours = { result: "answered", callbackMinutes: null }))).leaks.length, 0);
    assert.equal(computeLeaks(audit((a) => (a.callAfterHours = "missed"))).total, 48_000); // 40 × 20% × 60% × 40% × ₦25,000
  });

  it("no recall: a twelfth of the year's patients × return share × visit value, to the nearest ₦1,000", () => {
    assert.equal(computeLeaks(audit((a) => (a.checks.recall = "no"))).total, 83_000); // 500/12 × 10% × ₦20,000 = 83,333
    assert.equal(computeLeaks(audit((a) => (a.checks.recall = "unknown"))).total, 0);
  });

  it("booking and reviews are shown but not counted in ₦", () => {
    const { leaks, total } = computeLeaks(
      audit((a) => {
        a.checks.onlineBooking = "no";
        a.checks.reviewRequests = "no";
        a.google = { rating: 4.1, reviews: 23, competitors: [{ name: "A", rating: 4.8, reviews: 140 }, { name: "B", rating: 4.6, reviews: 90 }] };
      }),
    );
    assert.equal(total, 0);
    assert.deepEqual(leaks.map((l) => [l.id, l.monthly]), [["booking", null], ["reviews", null]]);
    assert.match(leaks[1].evidence[0], /23 Google reviews \(4\.1 stars\)\. The 2 nearest clinics average 115 reviews \(4\.7 stars\)/);
  });

  it("uses the audit's own numbers and sorts the biggest leak first", () => {
    const { leaks, total } = computeLeaks(
      audit((a) => {
        a.assumptions.firstVisitValue = 50_000;
        a.callAfterHours = "missed";
        a.checks.recall = "no";
        a.whatsapp = { sentAt: "2026-12-01T09:00:00Z", repliedAt: null, noReply: true };
      }),
    );
    assert.deepEqual(leaks.map((l) => l.id), ["whatsapp", "after_hours", "recall"]);
    assert.equal(total, 720_000 + 96_000 + 83_000);
  });

  it("reads times in Abuja and gives short durations", () => {
    assert.equal(whenLabel("2026-12-01T13:14:00Z"), "Tue 1 Dec at 2:14pm");
    assert.equal(durationLabel(45), "45 min");
    assert.equal(durationLabel(120), "2 h");
    assert.equal(durationLabel(3 * 24 * 60), "3 days");
    assert.equal(lostShare(null, dental()), 0.6);
  });

  it("the report text and every finding pass the copy guard", () => {
    const a = audit((x) => {
      x.whatsapp = { sentAt: "2026-12-01T09:00:00Z", repliedAt: null, noReply: true };
      x.callInHours = { result: "missed", callbackMinutes: null };
      x.callAfterHours = "missed";
      x.checks = { onlineBooking: "no", instantConfirmation: "no", mobileSite: "no", reviewRequests: "no", reviewsAnswered: "no", recall: "no" };
      x.google = { rating: 3.9, reviews: 10, competitors: [{ name: "Near", rating: 4.7, reviews: 200 }] };
    });
    const text = reportText("Kestrel Dental Studio", a);
    assert.equal(computeLeaks(a).leaks.length, 6);
    assert.match(text, /^\*What we found at Kestrel Dental Studio\*/);
    assert.match(text, /Estimated total: about ₦551,000 a month/);
    for (const { word, pattern } of BANNED) assert.doesNotMatch(text, pattern, word);
    assert.equal(reportText("X", audit()), "X: we didn't find any gaps in how new patients are answered. Well done.");
  });
});

describe("checklists match docs/SOPs.md", () => {
  const sops = readFileSync(join(process.cwd(), "docs", "SOPs.md"), "utf8");
  const section = (heading: string) => sops.split(/^## /m).find((s) => s.startsWith(heading)) ?? "";
  const part = (text: string, label: string) => text.split(/^\*\*/m).find((s) => s.startsWith(label)) ?? "";
  const count = (text: string, marker: RegExp) => text.split("\n").filter((l) => marker.test(l)).length;

  it("every item's SOP line still exists", () => {
    for (const list of CHECKLISTS) {
      for (const item of list.groups.flatMap((g) => g.items)) {
        if (item.sopText) assert.ok(sops.includes(item.sopText), `${item.id}: "${item.sopText}" is no longer in SOPs.md`);
      }
    }
  });

  it("has one item per SOP step", () => {
    const sop5 = section("SOP 5");
    const sop7 = section("SOP 7");
    const items = (id: string, group: number) => CHECKLISTS.find((c) => c.id === id)!.groups[group].items.length;
    assert.equal(items("discovery", 0), count(part(sop7, "During the call"), /^\d+\.\s/));
    assert.equal(items("cobuild", 0), count(part(sop5, "Before the call"), /^- /));
    assert.equal(items("cobuild", 1), count(part(sop5, "During the call"), /^\d+\.\s/));
    // The last after-call step is "work through the Go-live checklist" itself.
    assert.equal(items("golive", 0), count(part(sop5, "After the call"), /^\d+\.\s/) - 1);
  });

  it("item ids are unique", () => {
    const ids = CHECKLISTS.flatMap((c) => c.groups.flatMap((g) => g.items.map((i) => i.id)));
    assert.equal(new Set(ids).size, ids.length);
  });
});

describe("pasted lists", () => {
  it("picks out names, numbers, handles, websites, areas and type", () => {
    const rows = parsePastedList(
      [
        "Kestrel Dental, Wuse II, 0803 123 4567, @kestreldental",
        "Orchid Skin Lounge\tMaitama\t0812 555 0101\t0803 000 1111\torchidskin.ng",
        "Glow Aesthetics | Jabi | https://instagram.com/glow.abuja/",
        "",
        "x",
        "Bright Smile Clinic",
      ].join("\n"),
      { type: "dental", area: "Garki" },
    );
    assert.equal(rows.length, 4);
    assert.deepEqual(rows[0], { name: "Kestrel Dental", type: "dental", area: "Wuse II", whatsapp: "0803 123 4567", instagram: "@kestreldental" });
    assert.equal(rows[1].type, "medspa");
    assert.equal(rows[1].area, "Maitama");
    assert.equal(rows[1].whatsapp, "0812 555 0101");
    assert.equal(rows[1].phone, "0803 000 1111");
    assert.equal(rows[1].website, "orchidskin.ng");
    assert.equal(rows[2].type, "medspa");
    assert.equal(rows[2].instagram, "https://instagram.com/glow.abuja/");
    assert.deepEqual(rows[3], { name: "Bright Smile Clinic", type: "dental", area: "Garki" });
  });

  it("cleans Instagram handles", () => {
    assert.equal(cleanInstagram("https://www.instagram.com/glow.abuja/"), "@glow.abuja");
    assert.equal(cleanInstagram("kestreldental"), "@kestreldental");
    assert.equal(cleanInstagram("@x"), "@x");
  });
});

describe("CSV export", () => {
  const base = (over: Partial<Prospect>): Prospect => ({
    id: "p1", createdAt: new Date("2026-12-01T10:00:00Z"), updatedAt: new Date("2026-12-02T10:00:00Z"), name: "Clinic", type: "dental",
    area: "Wuse II", contactName: null, contactRole: null, whatsapp: "+2348031234567", phone: null, instagram: "@clinic", website: null,
    googleRating: 4.5, googleReviews: 80, source: null, stage: "new", stageHistory: [], lostReason: null, nextAction: null,
    nextActionDate: null, notes: null, setupFee: null, monthlyFee: null, checklist: {}, demo: false, ...over,
  });

  it("neutralises cells a spreadsheet would run as formulas, and quotes commas and quotes", () => {
    const csv = prospectsCsv([base({ name: '=HYPERLINK("http://x")', notes: 'Said "call me", Tuesday', contactName: "@boss", source: "-cmd" })], { p1: 360_000 });
    const [header, row] = csv.trim().split("\r\n");
    assert.match(header, /^name,type,area,stage,/);
    assert.ok(row.startsWith(`"'=HYPERLINK(""http://x"")"`));
    assert.match(row, /"Said ""call me"", Tuesday"/);
    assert.match(row, /,'@boss,/);
    assert.match(row, /,'-cmd,/);
    assert.match(row, /,\+2348031234567,/); // phone numbers stay as they are
    assert.match(row, /,clinic,/); // Instagram without the @
    assert.match(row, /,360000,/);
  });
});

describe("prospects API", () => {
  it("lists the [DEMO DATA] clinics with their audit totals in the sandbox", async () => {
    const { status, json } = await get(listRoute, "/api/agency/prospects");
    assert.equal(status, 200);
    assert.equal(json.storage, "sandbox");
    assert.equal(json.prospects.length, 8);
    assert.ok(json.prospects.every((p: Prospect) => p.demo));
    assert.equal(Object.keys(json.leakTotals).length, 2);
  });

  it("adds a clinic with cleaned numbers, then edits, ticks, moves stage and removes it", async () => {
    const created = await call(createRoute, "POST", "/api/agency/prospects", {
      name: "Bright Smile Clinic", type: "dental", area: "Garki", whatsapp: "0803 123 4567", instagram: "brightsmile", website: "",
    });
    assert.equal(created.status, 201);
    const p = created.json.prospect;
    assert.equal(p.whatsapp, "+2348031234567");
    assert.equal(p.instagram, "@brightsmile");
    assert.equal(p.website, null);
    assert.equal(p.stage, "new");
    assert.equal(p.demo, false);

    const ticked = await call(patchOne, "PATCH", `/api/agency/prospects/${p.id}`, { tick: { id: "discovery.needs", done: true } }, p.id);
    assert.ok(ticked.json.prospect.checklist["discovery.needs"]);
    const unticked = await call(patchOne, "PATCH", `/api/agency/prospects/${p.id}`, { tick: { id: "discovery.needs", done: false } }, p.id);
    assert.deepEqual(unticked.json.prospect.checklist, {});
    const bad = await call(patchOne, "PATCH", `/api/agency/prospects/${p.id}`, { tick: { id: "nope", done: true } }, p.id);
    assert.equal(bad.status, 400);

    const lost = await call(patchOne, "PATCH", `/api/agency/prospects/${p.id}`, { stage: "lost", lostReason: "Price" }, p.id);
    assert.deepEqual(lost.json.prospect.stageHistory.map((h: { stage: string }) => h.stage), ["new", "lost"]);
    assert.equal(lost.json.prospect.lostReason, "Price");
    const back = await call(patchOne, "PATCH", `/api/agency/prospects/${p.id}`, { stage: "call_booked", setupFee: 250000 }, p.id);
    assert.equal(back.json.prospect.lostReason, null);
    assert.equal(back.json.prospect.setupFee, 250000);

    const detail = await get(getOne, `/api/agency/prospects/${p.id}`, p.id);
    assert.equal(detail.json.audit, null);
    assert.equal(detail.json.blankAudit.assumptions.firstVisitValue, 25_000);

    assert.equal((await call(deleteOne, "DELETE", `/api/agency/prospects/${p.id}`, undefined, p.id)).status, 200);
    assert.equal((await get(getOne, `/api/agency/prospects/${p.id}`, p.id)).status, 404);
  });

  it("adds a pasted list in one go and refuses bad rows", async () => {
    const rows = parsePastedList("Alpha Dental, Jabi\nBeta Skin Studio, Utako", { type: "dental", area: "Garki" });
    const res = await call(createRoute, "POST", "/api/agency/prospects", { prospects: rows });
    assert.equal(res.status, 201);
    assert.equal(res.json.prospects.length, 2);
    const invalid = await call(createRoute, "POST", "/api/agency/prospects", { name: "", type: "vet", area: "" });
    assert.equal(invalid.status, 400);
    assert.ok(invalid.json.fieldErrors.name && invalid.json.fieldErrors.type && invalid.json.fieldErrors.area);
  });

  it("saving an audit moves a New clinic to Audited and returns the findings", async () => {
    const { json } = await call(createRoute, "POST", "/api/agency/prospects", { name: "Gamma Dental", type: "dental", area: "Apo" });
    const id = json.prospect.id;
    const res = await call(saveAudit, "PUT", `/api/agency/audits/${id}`, audit((a) => (a.callAfterHours = "missed")), id);
    assert.equal(res.status, 200);
    assert.equal(res.json.prospect.stage, "audited");
    assert.equal(res.json.total, 48_000);
    const again = await call(saveAudit, "PUT", `/api/agency/audits/${id}`, { whatsapp: {} }, id);
    assert.equal(again.status, 400);
    const list = await get(listRoute, "/api/agency/prospects");
    assert.equal(list.json.leakTotals[id], 48_000);
  });

  it("exports CSV with today's date in the file name", async () => {
    const res = await get(exportCsv, "/api/agency/prospects/export");
    assert.equal(res.status, 200);
    assert.match(res.headers.get("content-type") ?? "", /text\/csv/);
    assert.match(res.headers.get("content-disposition") ?? "", /clinics-\d{4}-\d{2}-\d{2}\.csv/);
    assert.equal(res.text.trim().split("\r\n").length, 9);
  });

  it("settings start as placeholders and can be replaced", async () => {
    const first = await get(getSettings, "/api/agency/settings");
    assert.equal(first.json.placeholders, true);
    const next = structuredClone(first.json.settings);
    next.assumptions.dental.firstVisitValue = 30_000;
    assert.equal((await call(putSettings, "PUT", "/api/agency/settings", next)).status, 200);
    const after = await get(getSettings, "/api/agency/settings");
    assert.equal(after.json.placeholders, false);
    assert.equal(after.json.settings.assumptions.dental.firstVisitValue, 30_000);
    const bad = await call(putSettings, "PUT", "/api/agency/settings", { assumptions: { dental: { bookingRate: 4 } } });
    assert.equal(bad.status, 400);
  });
});

describe("demo controls", () => {
  async function demoLead(phone = "08031234567") {
    const res = await submitLead(
      { clientId: "demo-dental", treatmentId: "scale-polish", preferredDate: "2026-12-03", preferredWindow: "morning", name: "Amaka Obi", phone, consent: true, startedAt: Date.parse("2026-12-02T08:59:00Z") },
      { now: new Date("2026-12-02T09:00:00Z") },
    );
    assert.equal(res.status, 201);
    return (res.body as { lead: { id: string } }).lead.id;
  }

  it("a simulated tap is answered and recorded, never sent, even with WhatsApp keys set", async () => {
    const leadId = await demoLead();
    process.env.WHATSAPP_TOKEN = "test-token";
    process.env.WHATSAPP_PHONE_NUMBER_ID = "123";
    const fetchMock = mock.method(globalThis, "fetch", async () => new Response("{}"));
    try {
      const res = await call(simulateRoute, "POST", "/api/agency/demo/simulate", { leadId, action: "FAQ_PRICES" });
      assert.equal(res.status, 200);
      assert.equal(fetchMock.mock.callCount(), 0);
      assert.equal(res.json.summary.replies, 1);
      const reply = res.json.messages.find((m: { kind: string }) => m.kind === "faq");
      assert.equal(reply.provider, "sandbox");
      assert.match(reply.body, /₦/);
      assert.equal(reply.to, "+234 803 ••• 4567");
    } finally {
      delete process.env.WHATSAPP_TOKEN;
      delete process.env.WHATSAPP_PHONE_NUMBER_ID;
    }
  });

  it("STOP is simulated only in the sandbox", async () => {
    const leadId = await demoLead();
    const res = await call(simulateRoute, "POST", "/api/agency/demo/simulate", { leadId, action: "STOP" });
    assert.equal(res.json.summary.optOuts, 1);
    const unknown = await call(simulateRoute, "POST", "/api/agency/demo/simulate", { leadId: "nope", action: "FAQ_PRICES" });
    assert.equal(unknown.status, 404);
  });

  it("activity shows masked numbers, first names, reply times and which keys are set", async () => {
    await demoLead();
    process.env.RESEND_API_KEY = "re_secret_value";
    try {
      const res = await get(activityRoute, "/api/agency/activity");
      assert.equal(res.status, 200);
      assert.equal(res.json.leads.length, 1);
      assert.equal(res.json.leads[0].firstName, "Amaka");
      assert.equal(res.json.leads[0].phone, "+234 803 ••• 4567");
      assert.equal(res.json.setup.email, true);
      assert.ok(!res.text.includes("re_secret_value"));
      assert.ok(!res.text.includes("8031234567"));
      assert.deepEqual(res.json.demos.map((d: { path: string }) => d.path), ["/demo/dental", "/demo/medspa"]);
    } finally {
      delete process.env.RESEND_API_KEY;
    }
  });

  it("a test booking goes to the next open slot", async () => {
    const res = await call(bookRoute, "POST", "/api/agency/demo/book", { clientId: "demo-medspa", name: "Tunde", phone: "08031112222" });
    assert.equal(res.status, 201);
    assert.equal(res.json.message.status, "sandbox");
    const bad = await call(bookRoute, "POST", "/api/agency/demo/book", { clientId: "someone-else", name: "Tunde", phone: "08031112222" });
    assert.equal(bad.status, 400);
  });

  it("reset clears the sandbox and restores the demo clinics, and refuses when a database is connected", async () => {
    await call(createRoute, "POST", "/api/agency/prospects", { name: "Delta Dental", type: "dental", area: "Apo" });
    await demoLead();
    assert.equal((await call(resetRoute, "POST", "/api/agency/demo/reset")).status, 200);
    assert.equal((await get(listRoute, "/api/agency/prospects")).json.prospects.length, 8);
    assert.equal((await get(activityRoute, "/api/agency/activity")).json.leads.length, 0);
    process.env.DATABASE_URL = "postgres://example/db";
    try {
      assert.equal((await call(resetRoute, "POST", "/api/agency/demo/reset")).status, 409);
    } finally {
      delete process.env.DATABASE_URL;
    }
  });

  it("helpers", () => {
    assert.equal(maskPhone("+12025550123"), "+1 202 ••• 0123");
    assert.equal(median([3, 1, 2]), 2);
    assert.equal(median([1, 2, 3, 4]), 2.5);
    assert.equal(median([]), null);
    assert.ok(Object.values(setupStatus()).every((v) => typeof v === "boolean"));
  });
});
