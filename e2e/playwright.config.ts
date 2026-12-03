import path from "node:path";
import { defineConfig, devices } from "@playwright/test";
import dotenv from "dotenv";

dotenv.config({ path: path.resolve(__dirname, ".env.development"), quiet: true });

const APP_HOST = process.env.APP_HOST || "http://localhost:3000";
const app = new URL(APP_HOST);
const PHONE = "journeys/mob.journey.spec.ts";
const admin = path.resolve(__dirname, ".auth/admin.json");
// This machine's Chrome, not Playwright's Chromium: `pnpm exec playwright install chrome` where it is missing.
const chrome = { ...devices["Desktop Chrome"], channel: "chrome" };

/**
 * The journeys, on Chrome against the build that would ship, never in CI:
 *
 *   pnpm e2e:accounts   # once: the test accounts on the throwaway platform
 *   pnpm test:e2e       # each account signed in once (e2e/.auth/), then every journey: desktop, and mob at 390 × 844
 */
export default defineConfig({
  testDir: ".",
  // A fresh platform's reads take tens of seconds.
  timeout: 90_000,
  expect: { timeout: 10_000 },
  // The journeys share one platform.
  workers: 1,
  reporter: [["list"], ["html", { open: "never", outputFolder: "../playwright-report" }]],
  use: { baseURL: APP_HOST, trace: "retain-on-failure", screenshot: "only-on-failure" },
  // Built and started here when nothing answers locally; a server already answering is used as it is.
  webServer: ["localhost", "127.0.0.1"].includes(app.hostname)
    ? {
        command: `pnpm build && pnpm start --port ${app.port || 80}`,
        cwd: path.resolve(__dirname, ".."),
        url: APP_HOST,
        // The build's one address is the one the journeys open (FR-017).
        env: { NEXT_PUBLIC_APP_URL: APP_HOST },
        reuseExistingServer: true,
        timeout: 600_000,
      }
    : undefined,
  projects: [
    { name: "setup", testMatch: /auth\.setup\.ts/, use: chrome },
    {
      name: "chrome",
      use: { ...chrome, storageState: admin },
      dependencies: ["setup"],
      testMatch: "journeys/**/*.spec.ts",
      testIgnore: PHONE,
    },
    {
      name: "phone",
      use: {
        ...devices["Pixel 7"],
        channel: "chrome",
        viewport: { width: 390, height: 844 },
        storageState: admin,
      },
      dependencies: ["setup"],
      testMatch: PHONE,
    },
  ],
});
