/**
 * Milestone 5 hardening: request checks, logs without personal details, the health check,
 * the live-clinic database gate, security headers and sign-in keys.
 */
import assert from "node:assert/strict";
import { dirname, resolve } from "node:path";
import { afterEach, describe, it, mock } from "node:test";
import { fileURLToPath } from "node:url";
import { findUnsafeLogs, scanProject } from "../scripts/check-logs.mjs";
import { GET as health } from "@/app/api/health/route";
import { POST as leadsRoute } from "@/app/api/leads/route";
import robots, { PRIVATE_PATHS } from "@/app/robots";
import sitemap from "@/app/sitemap";
import { createSession, KDF_ROUNDS, verifySession } from "@/lib/agency/auth";
import { crossSiteRefusal, isCrossSite, MAX_JSON_BYTES, readJsonBody } from "@/lib/api-guard";
import { liveDatabaseGate } from "@/lib/build-gate";
import { DatabaseTimeoutError, withQueryTimeout } from "@/lib/db/timeout";
import { errorCode, logFailure, scrub } from "@/lib/log";
import { contentSecurityPolicy, headerRoutes, securityHeaders } from "@/lib/security-headers";

delete process.env.DATABASE_URL;
const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");

const post = (body: BodyInit | null, headers: Record<string, string> = {}) =>
  new Request("https://clinic.test/api/leads", { method: "POST", headers, body, duplex: "half" } as RequestInit);

describe("request bodies", () => {
  it("takes JSON only", async () => {
    assert.deepEqual(await readJsonBody(post('{"a":1}', { "content-type": "application/json; charset=utf-8" })), { ok: true, body: { a: 1 } });
    assert.equal((await readJsonBody(post("a=1", { "content-type": "application/x-www-form-urlencoded" }))).ok, false);
    assert.equal((await readJsonBody(post('{"a":1}', { "content-type": "text/plain" }))).ok, false);
    const broken = await readJsonBody(post("{nope", { "content-type": "application/json" }), "Send the booking as JSON");
    assert.deepEqual(broken, { ok: false, status: 400, error: "Send the booking as JSON" });
  });

  it("refuses more than 16 KB, whether the size is declared or not", async () => {
    const big = JSON.stringify({ name: "x".repeat(MAX_JSON_BYTES) });
    const declared = await readJsonBody(post(big, { "content-type": "application/json", "content-length": String(big.length) }));
    assert.equal(declared.ok, false);
    if (!declared.ok) assert.equal(declared.status, 413);

    const stream = new ReadableStream<Uint8Array>({
      start(controller) {
        for (let i = 0; i < 20; i++) controller.enqueue(new TextEncoder().encode("x".repeat(1024)));
        controller.close();
      },
    });
    const chunked = await readJsonBody(post(stream as unknown as BodyInit, { "content-type": "application/json" }));
    assert.equal(chunked.ok, false);
    if (!chunked.ok) assert.equal(chunked.status, 413);
  });

  it("answers the booking route with 413 for an oversized body", async () => {
    const big = JSON.stringify({ name: "x".repeat(MAX_JSON_BYTES) });
    const response = await leadsRoute(post(big, { "content-type": "application/json", "content-length": String(big.length) }) as never);
    assert.equal(response.status, 413);
  });
});

describe("same-site check for browser writes", () => {
  const req = (method: string, headers: Record<string, string>) => new Request("https://clinic.test/api/desk/bookings/x", { method, headers });

  it("lets the clinic's own pages and servers through", () => {
    assert.equal(isCrossSite(req("POST", { "sec-fetch-site": "same-origin", origin: "https://clinic.test" })), false);
    assert.equal(isCrossSite(req("POST", { host: "clinic.test" })), false, "a server call with no browser headers");
    assert.equal(isCrossSite(req("POST", { origin: "https://clinic.test", "x-forwarded-host": "clinic.test" })), false);
  });

  it("refuses another site, a sandboxed frame and a mismatched origin", () => {
    assert.equal(isCrossSite(req("POST", { "sec-fetch-site": "cross-site" })), true);
    assert.equal(isCrossSite(req("POST", { "sec-fetch-site": "same-site" })), true);
    assert.equal(isCrossSite(req("POST", { origin: "null" })), true);
    assert.equal(isCrossSite(req("POST", { origin: "https://evil.example", host: "clinic.test" })), true);
  });

  it("only blocks writes, with a plain 403", async () => {
    assert.equal(crossSiteRefusal(req("GET", { "sec-fetch-site": "cross-site" })), null);
    const refused = crossSiteRefusal(req("POST", { "sec-fetch-site": "cross-site" }));
    assert.equal(refused?.status, 403);
    assert.deepEqual(await refused?.json(), { ok: false, error: "This has to be sent from the clinic's own page" });
  });
});

describe("logs without names or numbers", () => {
  it("scrubs numbers, emails, quoted values and database key details", () => {
    const text = scrub(`duplicate key value violates unique constraint: Key (phone)=(+2348031234567) already exists for "Amaka Obi" amaka@mail.com 0803 123 4567`);
    assert.doesNotMatch(text, /2348031234567|Amaka|amaka@|0803 123 4567/);
    assert.match(text, /\(…\)=\(…\)/);
    assert.match(scrub("(#131026) Message undeliverable"), /131026/, "short provider codes stay");
    assert.equal(scrub("x".repeat(500)).length, 201);
  });

  it("logs a failure with a short code and returns the same code", () => {
    const lines: string[] = [];
    mock.method(console, "error", (line: string) => lines.push(line));
    try {
      const code = logFailure("lead", "save booking", new Error('insert failed for "Amaka Obi" +2348031234567'));
      assert.match(code, /^[A-HJ-KMNP-Z2-9]{6}$/);
      assert.equal(lines.length, 1);
      assert.match(lines[0], new RegExp(`^\\[lead\\] save booking failed \\(${code}\\) Error: `));
      assert.doesNotMatch(lines[0], /Amaka|2348031234567/);
    } finally {
      mock.restoreAll();
    }
    assert.notEqual(errorCode(), errorCode());
  });

  it("the guard flags raw errors and personal fields, and allows scrubbed ones", () => {
    const source = `
      console.error(error.message);
      console.log(\`saved \${lead.phone}\`);
      console.info("[x]", err);
      console.warn(name);
      console.info(\`[lead] \${lead.reference} saved\`);
      console.error(\`failed: \${scrub(reason)}\`);
      logFailure("x", "y", error);
      console.log(message.kind);
      console.log(raw); // log-guard: allow
    `;
    const hits = findUnsafeLogs(source, "sample.ts");
    assert.deepEqual(
      hits.map((h: { line: number }) => h.line),
      [2, 3, 4, 5],
    );
  });

  it("passes on the whole project", () => {
    assert.deepEqual(scanProject(root), []);
  });
});

describe("health check", () => {
  it("says ok, the version and that no database is used, and nothing else", async () => {
    const response = await health();
    assert.equal(response.status, 200);
    assert.deepEqual(await response.json(), { ok: true, version: "local", database: "not used" });
    assert.match(response.headers.get("cache-control") ?? "", /no-store/);
  });
});

describe("live clinics need a database", () => {
  it("stops a production build of a live clinic without DATABASE_URL", () => {
    const result = liveDatabaseGate({ clientId: "bright-smile", mode: "live", databaseUrl: undefined, vercelEnv: "production" });
    assert.equal(result.ok, false);
    if (!result.ok) assert.match(result.message, /Vercel → Settings → Environment Variables/);
  });
  it("only warns on preview and local builds, and lets demos and set databases through", () => {
    const preview = liveDatabaseGate({ clientId: "bright-smile", mode: "live", databaseUrl: " ", vercelEnv: "preview" });
    assert.ok(preview.ok && preview.note.startsWith("Warning:"));
    assert.ok(liveDatabaseGate({ clientId: "demo-dental", mode: "demo", databaseUrl: undefined, vercelEnv: "production" }).ok);
    assert.ok(liveDatabaseGate({ clientId: "bright-smile", mode: "live", databaseUrl: "postgres://x", vercelEnv: "production" }).ok);
  });
  it("gives every database call 10 seconds at most", async () => {
    const slow = withQueryTimeout({ leads: { get: () => new Promise((done) => setTimeout(() => done("late"), 200)) } }, 20);
    await assert.rejects(slow.leads.get(), (error: unknown) => error instanceof DatabaseTimeoutError && error.name === "DatabaseTimeout");
    const fast = withQueryTimeout({ kind: "database", leads: { get: async () => "ok" } }, 20);
    assert.equal(await fast.leads.get(), "ok");
    assert.equal(fast.kind, "database");
  });
});

describe("security headers", () => {
  const map = (headers: { key: string; value: string }[]) => Object.fromEntries(headers.map((h) => [h.key, h.value]));

  it("locks the pages down in production", () => {
    const h = map(securityHeaders({ dev: false, upgradeInsecure: true }));
    assert.equal(h["X-Frame-Options"], "DENY");
    assert.equal(h["X-Content-Type-Options"], "nosniff");
    assert.equal(h["Referrer-Policy"], "strict-origin-when-cross-origin");
    assert.match(h["Permissions-Policy"], /camera=\(\).*microphone=\(\).*geolocation=\(\)/);
    const csp = h["Content-Security-Policy"];
    for (const rule of ["default-src 'self'", "frame-ancestors 'none'", "object-src 'none'", "base-uri 'self'", "form-action 'self'", "upgrade-insecure-requests"]) {
      assert.ok(csp.includes(rule), rule);
    }
    assert.doesNotMatch(csp, /unsafe-eval/);
  });

  it("loads scripts from this site only: no ad or tracking scripts", () => {
    const csp = contentSecurityPolicy({ dev: false, upgradeInsecure: false });
    const scripts = csp.split(";").find((d) => d.trim().startsWith("script-src"))!;
    assert.equal(scripts.trim(), "script-src 'self' 'unsafe-inline'");
    assert.doesNotMatch(csp, /facebook|google|doubleclick|https?:/);
  });

  it("sends the full set on pages and only nosniff on built scripts and styles", () => {
    const routes = headerRoutes({ dev: false, upgradeInsecure: true });
    assert.deepEqual(routes[0], { source: "/_next/static/:path*", headers: [{ key: "X-Content-Type-Options", value: "nosniff" }] });
    const pages = new RegExp(`^${routes[1].source.replace("/:path", "/")}$`);
    for (const path of ["/", "/desk", "/api/leads", "/icon.svg", "/_next/image"]) assert.match(path, pages, path);
    assert.doesNotMatch("/_next/static/chunks/a.js", pages);
    assert.equal(routes[1].headers.length, securityHeaders({ dev: false, upgradeInsecure: true }).length);
  });

  it("keeps private paths out of search engines", () => {
    assert.deepEqual(PRIVATE_PATHS, ["/agency", "/desk", "/api", "/r/"]);
    const rules = robots().rules;
    // The demo site is not indexed at all.
    assert.deepEqual(Array.isArray(rules) ? rules[0].disallow : rules.disallow, "/");
    assert.deepEqual(sitemap(), []);
  });
});

describe("sign-in keys", () => {
  afterEach(() => delete process.env.AGENCY_SESSION_SECRET);

  it("are stretched, so a copied cookie is slow to test PIN guesses against", () => {
    assert.ok(KDF_ROUNDS >= 600_000);
  });

  it("refuse cookies signed the old way: everyone signs in again once", async () => {
    const pin = "test-pin-7531";
    const expires = Date.now() + 3_600_000;
    const enc = new TextEncoder();
    const material = await crypto.subtle.digest("SHA-256", enc.encode(`agency-session|${pin}|`));
    const key = await crypto.subtle.importKey("raw", material, { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
    const sig = Buffer.from(await crypto.subtle.sign("HMAC", key, enc.encode(`v1.${expires}`))).toString("base64url");
    assert.equal(await verifySession(`${expires}.${sig}`, pin), false);

    const fresh = await createSession(pin);
    assert.equal(await verifySession(fresh.value, pin), true);
    assert.equal(await verifySession(fresh.value, "other-pin-7531"), false);
  });

  it("change when the session secret changes", async () => {
    const pin = "test-pin-7531";
    process.env.AGENCY_SESSION_SECRET = "a".repeat(32);
    const session = await createSession(pin);
    assert.equal(await verifySession(session.value, pin), true);
    process.env.AGENCY_SESSION_SECRET = "b".repeat(32);
    assert.equal(await verifySession(session.value, pin), false);
  });
});
