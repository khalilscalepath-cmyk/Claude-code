import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { CONTRAST_RULES, contrastRatio, parseColorTokens } from "@/ui/contrast";
import { THEME_COLOR } from "@/ui/theme-color";

const tokens = parseColorTokens(
  readFileSync(path.join(process.cwd(), "src/ui/tokens.css"), "utf8"),
);

describe("design tokens", () => {
  it("parses the palette", () => {
    expect(Object.keys(tokens).length).toBeGreaterThanOrEqual(15);
  });

  it("keeps the browser theme colour equal to the canvas token", () => {
    expect(THEME_COLOR.toLowerCase()).toBe(tokens.canvas?.toLowerCase());
  });

  it("computes known ratios", () => {
    expect(contrastRatio("#000000", "#ffffff")).toBeCloseTo(21, 5);
  });

  it.each(CONTRAST_RULES)("$fg on $bg ≥ $min:1 ($use)", ({ fg, bg, min }) => {
    const a = tokens[fg];
    const b = tokens[bg];
    expect(a, `missing token ${fg}`).toBeDefined();
    expect(b, `missing token ${bg}`).toBeDefined();
    expect(contrastRatio(a as string, b as string)).toBeGreaterThanOrEqual(min);
  });
});
