import { expect, test } from "@playwright/test";
import { watchConsole } from "../support/page";

test("kit renders every section without console errors", async ({ page }) => {
  const errors = watchConsole(page);
  await page.goto("/kit");
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  for (const id of ["colour", "type", "actions", "inputs", "times", "sheet", "patterns"]) {
    await expect(page.locator(`section#${id}`)).toBeAttached();
  }
  await expect(page).toHaveTitle(/.+/);
  expect(errors).toEqual([]);
});

test("contrast table shows every pairing passing", async ({ page }) => {
  await page.goto("/kit");
  const colour = page.locator("section#colour");
  await expect(colour).toContainText(/All \d+ contrast rules pass/);
  await expect(colour).not.toContainText("rules fail");
});

test("sheet opens, traps focus and closes with Escape", async ({ page }) => {
  await page.goto("/kit");
  await page.getByRole("button", { name: "Change appointment" }).click();
  const dialog = page.getByRole("dialog", { name: "Change your appointment" });
  await expect(dialog).toBeVisible();
  await page.keyboard.press("Tab");
  expect(await dialog.evaluate((d) => d.contains(document.activeElement))).toBe(true);
  await page.keyboard.press("Escape");
  await expect(dialog).toBeHidden();
});

test("choosing a day shows that day's times; a full day can't be chosen", async ({ page }) => {
  await page.goto("/kit");
  const times = page.locator("section#times");
  const days = times.getByRole("button");
  await expect(days.first()).toBeDisabled(); // first sample day is fully booked
  const second = days.nth(1);
  await expect(second).toHaveAttribute("aria-pressed", "true"); // earliest open day preselected
  await days.nth(2).click();
  await expect(days.nth(2)).toHaveAttribute("aria-pressed", "true");
  await times.getByRole("radio").first().check({ force: true });
  await expect(times.getByRole("radio").first()).toBeChecked();
});
