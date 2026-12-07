import { defineConfig } from "@playwright/test";
import { HEALTH_TOKEN_FOR_TESTS } from "./tests/support/constants";

const PORT = 3100;
const isCI = Boolean(process.env.CI);

export default defineConfig({
  timeout: 30_000,
  expect: { timeout: 5_000 },
  fullyParallel: true,
  forbidOnly: isCI,
  retries: isCI ? 1 : 0,
  reporter: isCI ? [["list"], ["html", { open: "never" }]] : "list",
  use: {
    baseURL: process.env.BASE_URL ?? `http://localhost:${PORT}`,
    trace: "off",
    deviceScaleFactor: 1,
  },
  projects: [
    {
      name: "e2e-mobile",
      testDir: "tests/e2e",
      use: { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true },
    },
    {
      name: "e2e-desktop",
      testDir: "tests/e2e",
      use: { viewport: { width: 1280, height: 800 } },
    },
    {
      // Screenshots + layout/a11y checks across viewports. Output: .verify/<route>/<viewport>.png
      name: "visual",
      testDir: "tests/visual",
    },
  ],
  webServer: process.env.BASE_URL
    ? undefined
    : {
        // Fresh synthetic database every run, then the app (prod build in CI, dev locally).
        command: `pnpm db:reset && pnpm ${isCI ? "start" : "dev"} --port ${PORT}`,
        url: `http://localhost:${PORT}/api/health`,
        reuseExistingServer: !isCI,
        timeout: 180_000,
        env: {
          PGLITE_DIR: ".data/e2e",
          ENABLE_INTERNAL_ROUTES: "true",
          HEALTH_TOKEN: HEALTH_TOKEN_FOR_TESTS,
          MESSAGING_PROVIDER: "dev",
        },
      },
});
