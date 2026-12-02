#!/usr/bin/env node
/**
 * Design guard, built on the unslop skill (.claude/skills/unslop, by Damir Sokolovsky,
 * @heydamir, CC BY 4.0). It catches the signs unslop removed from this page so they
 * can't creep back in through later edits or a co-build swap:
 *
 *   - weights above 600 (unslop: 400 to 500, 600 for rare emphasis)
 *   - negative letter spacing on text under 40px
 *   - off-grid gaps and margins (6, 10, 14px) and 10/14px padding (4px grid)
 *   - hover zoom, transition-all, looping animations
 *   - colour gradients and radial washes
 *   - emoji in the interface
 *   - icons given classes but no size (they stretch to fill the card)
 *
 * To allow one line on purpose, add a `design-check: allow` comment on it.
 * Run: npm run check:design  (also runs automatically before every build)
 */
import { readdirSync, readFileSync, statSync } from "node:fs";
import { dirname, join, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const RULES = [
  { id: "weight", pattern: /\bfont-(?:bold|extrabold|black)\b/, why: "weight above 600; use font-medium (500) or font-semibold (600) for rare emphasis" },
  { id: "off-grid gap", pattern: /\b(?:gap|gap-x|gap-y|space-x|space-y|m|mx|my|mt|mb|ml|mr)-(?:1\.5|2\.5|3\.5)\b/, why: "6/10/14px gap or margin is off the 4px grid" },
  { id: "off-grid padding", pattern: /\b(?:p|px|py|pt|pb|pl|pr)-(?:2\.5|3\.5)\b/, why: "10/14px padding is off the 4px grid" },
  { id: "hover zoom", pattern: /\b(?:group-)?hover:scale-/, why: "hover zoom on cards; use a colour or border change" },
  { id: "transition-all", pattern: /\btransition-all\b/, why: "name the properties, like transition-colors" },
  { id: "looping motion", pattern: /\banimate-(?:pulse|ping|bounce)\b/, why: "looping motion on something that is not live" },
  { id: "gradient", pattern: /\bbg-(?:gradient|linear|radial|conic)-|radial-gradient\(|conic-gradient\(/, why: "colour gradient or radial wash; use a flat surface" },
  { id: "emoji", pattern: /(?![©®™])\p{Extended_Pictographic}/u, why: "emoji in the interface; use a line icon or nothing" },
];

// Negative tracking is fine only on large display text (40px and up).
const NEG_TRACKING = /\btracking-(?:tight|tighter|\[-[0-9.]+em\])/;
const LARGE_TEXT = /\btext-(?:5xl|6xl|7xl|8xl|9xl)\b|\btext-\[(?:[3-9]|2\.[5-9])[0-9.]*rem\]/;

/** Returns every design sign found in one file's source. */
export function findDesignSigns(source) {
  const hits = [];
  source.split("\n").forEach((line, index) => {
    if (/design-check:\s*allow/.test(line)) return;
    const code = line.replace(/\/\/.*$/, "").replace(/\/\*.*?\*\//g, "");
    for (const rule of RULES) {
      if (rule.pattern.test(code)) hits.push({ line: index + 1, rule: rule.id, why: rule.why, text: code.trim().slice(0, 90) });
    }
    // An icon given classes but no size stretches to fill its container.
    for (const [, name, classes] of code.matchAll(/<([A-Z]\w*Icon)\s+className="([^"]*)"/g)) {
      if (!/\bsize-/.test(classes)) {
        hits.push({ line: index + 1, rule: "icon size", why: `${name} has classes but no size-*, so it stretches to fill its container`, text: code.trim().slice(0, 90) });
      }
    }
    if (NEG_TRACKING.test(code) && !LARGE_TEXT.test(code)) {
      hits.push({ line: index + 1, rule: "tight tracking", why: "negative letter spacing below 40px", text: code.trim().slice(0, 90) });
    }
  });
  return hits;
}

function listFiles(dir) {
  const out = [];
  for (const name of readdirSync(dir)) {
    const full = join(dir, name);
    if (statSync(full).isDirectory()) out.push(...listFiles(full));
    else if (/\.(tsx|css)$/.test(name)) out.push(full);
  }
  return out;
}

export function scanDesign(root) {
  const results = [];
  for (const file of listFiles(join(root, "src"))) {
    const hits = findDesignSigns(readFileSync(file, "utf8"));
    if (hits.length) results.push({ file: relative(root, file), hits });
  }
  return results;
}

const isMain = process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
  const results = scanDesign(root);
  if (results.length) {
    console.error("Design guard failed (unslop rules):\n");
    for (const { file, hits } of results) for (const h of hits) console.error(`  ${file}:${h.line}  ${h.rule}: ${h.why}\n      ${h.text}`);
    console.error("\nFix them, or add a `design-check: allow` comment on a line that is deliberate.");
    process.exit(1);
  }
  console.log("Design guard passed: no unslop signs in the interface.");
}
