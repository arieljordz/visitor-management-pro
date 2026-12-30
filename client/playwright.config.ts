import { defineConfig, devices } from "@playwright/test";
import data from "./e2e/test-data.json" with { type: "json" };

const baseURL = `http://localhost:${data.port}`;

// Kept light on purpose: one browser, one test at a time, and one server process that serves
// the built app on an in-memory database (see server/tests/helpers/e2e-server.ts).
export default defineConfig({
  testDir: "./e2e",
  workers: 1,
  fullyParallel: false,
  retries: 0, // tests change data, so a retry would not start from the same state
  forbidOnly: !!process.env.CI,
  timeout: 60_000,
  expect: { timeout: 10_000 },
  reporter: "list",
  use: {
    baseURL,
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
    serviceWorkers: "block",
  },
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"], viewport: { width: 1440, height: 900 } } }],
  webServer: {
    command: "node -r ts-node/register/transpile-only tests/helpers/e2e-server.ts",
    cwd: "../server",
    url: `${baseURL}/api/health`,
    reuseExistingServer: false, // never test against some other server on this port
    timeout: 120_000,
  },
});
