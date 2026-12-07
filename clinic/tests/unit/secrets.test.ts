import { describe, expect, it } from "vitest";
import { findSecrets, isForbiddenFile } from "../../scripts/secret-patterns.mjs";

// Fixtures are assembled at runtime so this file never contains a secret-shaped literal.
const j = (...parts: string[]) => parts.join("");

describe("secret scan", () => {
  it.each([
    ["AWS access key", j("AKIA", "Q3EGWZ7TQ2KXJ5NB")],
    ["GitHub token", j("ghp_", "a".repeat(18), "B".repeat(18))],
    ["Stripe live key", j("sk_", "live_", "4eC39HqLyjWDarjtT1zdp7dc")],
    ["Anthropic key", j("sk-", "ant-", "api03-", "k".repeat(30))],
    ["private key", j("-----BEGIN ", "RSA PRIVATE KEY-----")],
    ["database URL with password", j("postgres://app:", "Hu7s9xQ2", "@db.prod-host.io:5432/app")],
    ["hard-coded credential", j('API_TOKEN = "', "q8Fz1LmP0wRt7YvB3nKs", '"')],
  ])("finds a %s", (name, line) => {
    expect(findSecrets(`const ok = 1;\n${line}\n`)).toEqual([{ name, line: 2 }]);
  });

  it("lets placeholders and local URLs through", () => {
    const text = [
      "DATABASE_URL=postgres://postgres:postgres@localhost:5432/clinic",
      'url: "postgres://u:secret-value@db.example.com/app"',
      'HEALTH_TOKEN: "test-health-token-0001"',
      "HEALTH_TOKEN=",
      "phone: +13125550142",
    ].join("\n");
    expect(findSecrets(text)).toEqual([]);
  });

  it("refuses env and key files but not the example", () => {
    expect(isForbiddenFile(".env")).toBe(true);
    expect(isForbiddenFile("clinic/.env.local")).toBe(true);
    expect(isForbiddenFile("certs/server.pem")).toBe(true);
    expect(isForbiddenFile(".env.example")).toBe(false);
    expect(isForbiddenFile("src/lib/env.ts")).toBe(false);
  });
});
