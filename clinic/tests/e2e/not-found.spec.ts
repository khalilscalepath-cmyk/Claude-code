import { expect, test } from "@playwright/test";

test("unknown links get a calm, useful 404", async ({ page }) => {
  const res = await page.goto("/b/some-old-link");
  expect(res?.status()).toBe(404);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("This link isn’t working.");
  await expect(page.locator("main")).toContainText("call the clinic");
});
