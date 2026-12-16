import path from "node:path";
import { defineConfig, devices } from "@playwright/test";
import dotenv from "dotenv";

dotenv.config({ path: path.resolve(__dirname, ".env.development"), quiet: true });

const APP_HOST = process.env.APP_HOST || "http://localhost:3000";
const app = new URL(APP_HOST);
const PHONE = "journeys/mob.journey.spec.ts";
// This machine's Chrome, not Playwright's Chromium: `pnpm exec playwright install chrome` where it is missing.
const chrome = { ...devices["Desktop Chrome"], channel: "chrome" };

/**
 * Nothing runs these journeys (constitution 4.0.0, VI): they are the written steps and
 * expectations of a Claude-driven Chrome pass, and `pnpm e2e:coverage` reads them as the registry.
 * The projects below record how they were run until 2026-12-16.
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
    // Only for pnpm e2e:sign-in.
    ...(process.env.E2E_SIGN_IN
      ? [
          {
            name: "sign-in",
            testMatch: /sign-in\.setup\.ts/,
            // By hand, a window the maintainer signs in with, which Chrome does not flag as automated.
            use: process.env.E2E_BY_HAND
              ? {
                  ...chrome,
                  headless: false,
                  launchOptions: { ignoreDefaultArgs: ["--enable-automation"] },
                }
              : chrome,
          },
        ]
      : []),
    // One retry: a sign-in lost to the network (ERR_NETWORK_CHANGED) would skip every journey.
    { name: "setup", testMatch: /settings\.setup\.ts/, use: chrome, retries: 1 },
    {
      name: "chrome",
      use: chrome,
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
      },
      dependencies: ["setup"],
      testMatch: PHONE,
    },
  ],
});
