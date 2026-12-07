import { expect, test } from "@playwright/test";
import { watchConsole } from "../support/page";

test("outbox shows the seeded day with plain-language reasons", async ({ page }) => {
  const errors = watchConsole(page);
  await page.goto("/dev/outbox");
  await expect(page.getByRole("heading", { level: 1, name: "Outbox" })).toBeVisible();
  // 12 sample sends, one refused as a duplicate before it was recorded.
  await expect(page.locator("main ol > li")).toHaveCount(11);
  const summary = page.getByRole("region", { name: "Summary" });
  await expect(summary).toContainText("Sent");
  await expect(page.locator("main")).toContainText("Opted out");
  // Patient phone numbers are masked on staff screens — in the HTML and the data sent
  // to the browser, not just in what is visible.
  const html = await page.content();
  expect(html).not.toMatch(/\+1312555\d{4}/);
  expect(html).not.toMatch(/555[-.\s]?01\d\d/);
  expect(errors).toEqual([]);
});
