import assert from "node:assert/strict";
import { dirname, resolve } from "node:path";
import { describe, it } from "node:test";
import { fileURLToPath } from "node:url";
import { findBannedCopy, scanProject } from "../scripts/check-copy.mjs";

describe("copy guard", () => {
  it("flags technology buzzwords in strings and JSX text", () => {
    const source = `
      const a = "Our AI assistant replies fast";
      export const B = () => <p>Talk to our chatbot or open the dashboard</p>;
      const c = \`Fully automated \${x} agents\`;
    `;
    const words = findBannedCopy(source, "x.tsx").map((h) => h.word);
    for (const w of ["AI", "chatbot", "dashboard", "automation", "agent"]) assert.ok(words.includes(w), w);
  });

  it("ignores comments, imports, class names, identifiers and logs", () => {
    const source = `
      // This AI agent dashboard comment is fine
      import x from "ai-dashboard";
      const userAgent = maintain(raid);
      console.info("[lead] automated bot check");
      export const C = () => <p className="bot">Book a visit and we reply on WhatsApp in 5 minutes.</p>;
    `;
    assert.deepEqual(findBannedCopy(source, "y.tsx"), []);
  });

  it("allows an explicitly marked internal string", () => {
    const source = `const note = "Internal AI notes"; // copy-guard: allow`;
    assert.deepEqual(findBannedCopy(source, "z.ts"), []);
  });

  it("finds nothing in the current patient-facing pages and configs", () => {
    const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
    assert.deepEqual(scanProject(root), []);
  });
});
