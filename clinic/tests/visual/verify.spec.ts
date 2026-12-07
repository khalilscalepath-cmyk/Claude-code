import { mkdirSync, writeFileSync } from "node:fs";
import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";
import { watchConsole } from "../support/page";
import { MIN_TARGET, ROUTES, VIEWPORTS } from "./routes";

/**
 * For every route × viewport: a full-page screenshot to .verify/<route>/<viewport>.png
 * and four hard checks — no sideways scroll, tap targets ≥ 44px, no serious/critical
 * axe issues, no console errors. Screenshots are for a person (or Claude) to look at;
 * they are not pixel-diffed.
 */

type Finding = { route: string; viewport: string; check: string; detail: unknown };

for (const vp of VIEWPORTS) {
  test.describe(`${vp.name}px`, () => {
    test.use({
      viewport: { width: vp.width, height: vp.height },
      isMobile: vp.mobile,
      hasTouch: vp.mobile,
    });

    for (const route of ROUTES) {
      test(`${route.name}`, async ({ page }) => {
        const errors = watchConsole(page);
        const res = await page.goto(route.path, { waitUntil: "networkidle" });
        expect(res?.status()).toBe("status" in route ? route.status : 200);
        await page.evaluate(() => document.fonts.ready);

        const findings: Finding[] = [];
        const add = (check: string, detail: unknown) =>
          findings.push({ route: route.name, viewport: vp.name, check, detail });

        // 1. Nothing pushes the page sideways.
        const overflow = await page.evaluate(() => {
          const width = document.documentElement.clientWidth;
          const scrollWidth = document.documentElement.scrollWidth;
          if (scrollWidth <= width) return [];
          // Report elements that stick out of the page, not ones clipped by their own scroller.
          // An absolutely positioned box (e.g. sr-only text) is only clipped by a scroller
          // that is, or contains, its containing block — so follow containing blocks upward.
          const clipped = (el: HTMLElement) => {
            let position = getComputedStyle(el).position;
            for (let p = el.parentElement; p && p !== document.body; p = p.parentElement) {
              if (position === "fixed") return false;
              const cs = getComputedStyle(p);
              const contains =
                position !== "absolute" || cs.position !== "static" || cs.transform !== "none";
              if (!contains) continue;
              if (cs.overflowX !== "visible") return true;
              position = cs.position;
            }
            return false;
          };
          return [...document.querySelectorAll<HTMLElement>("body *")]
            .filter((el) => {
              const r = el.getBoundingClientRect();
              return r.width > 0 && r.right > width + 1 && !clipped(el);
            })
            .slice(0, 8)
            .map((el) => `${el.tagName.toLowerCase()}.${[...el.classList].slice(0, 3).join(".")}`)
            .concat(`page is ${scrollWidth}px wide in a ${width}px viewport`);
        });
        if (overflow.length) add("horizontal-overflow", overflow);

        // 2. Tap targets. Inline links inside running text are exempt (WCAG 2.5.8).
        const small = await page.evaluate((min) => {
          const targets = document.querySelectorAll<HTMLElement>(
            "button, a[href], select, summary, [role=button], label:has(input), input:not([type=hidden]):not(.sr-only), textarea",
          );
          return [...targets]
            .filter((el) => {
              if (el.matches("a") && el.closest("p, li > span, td")) return false;
              if (el.closest("dialog:not([open])")) return false;
              const r = el.getBoundingClientRect();
              if (r.width === 0 || r.height === 0) return false; // hidden or sr-only
              const style = getComputedStyle(el);
              if (style.visibility === "hidden") return false;
              return r.height < min - 0.5 || r.width < min - 0.5;
            })
            .slice(0, 10)
            .map((el) => {
              const r = el.getBoundingClientRect();
              const label = (el.getAttribute("aria-label") ?? el.textContent ?? "").trim();
              return `${el.tagName.toLowerCase()} "${label.slice(0, 30)}" ${Math.round(r.width)}×${Math.round(r.height)}`;
            });
        }, MIN_TARGET);
        if (small.length) add("tap-targets", small);

        // 3. Accessibility: no serious or critical axe violations.
        const axe = await new AxeBuilder({ page })
          .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"])
          .analyze();
        const serious = axe.violations
          .filter((v) => v.impact === "serious" || v.impact === "critical")
          .map((v) => ({ id: v.id, nodes: v.nodes.slice(0, 3).map((n) => n.target.join(" ")) }));
        if (serious.length) add("axe", serious);

        // 4. Console stays clean (a page that is meant to 404 logs its own 404; that's fine).
        const expected404 = "status" in route && route.status === 404;
        const realErrors = errors.filter((e) => !(expected404 && /status of 404/.test(e)));
        if (realErrors.length) add("console", realErrors.slice(0, 5));

        const dir = `.verify/${route.name}`;
        mkdirSync(dir, { recursive: true });
        await page.screenshot({ path: `${dir}/${vp.name}.png`, fullPage: true });
        writeFileSync(`${dir}/${vp.name}.json`, JSON.stringify(findings, null, 2));

        expect(findings, JSON.stringify(findings, null, 2)).toEqual([]);
      });
    }
  });
}
