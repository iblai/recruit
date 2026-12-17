import type { Page } from "@playwright/test";

/**
 * The Tauri shell, stood in for in the browser: the commands recruit and the SDK ask it, answered
 * as a build would answer them, and any other refused. Installed before the page's scripts run, so
 * `lib/iblai/native.ts` reads it at start as it reads the shell.
 */
export interface Build {
  /** `get_locked_tenant`, the build's `IBL_TENANT`; "" for none. */
  locked?: string;
  /** `allow_in_app_purchase`, the build's `IBL_ALLOW_IN_APP_PURCHASE`. */
  purchase?: boolean;
  /** What `@tauri-apps/plugin-os` reports. */
  os?: "ios" | "android" | "windows" | "macos";
}

/** Makes every later load of `page` a page inside the shell of `build`. */
export async function inShell(
  page: Page,
  { locked = "", purchase = false, os = "windows" }: Build = {},
) {
  await page.addInitScript(
    (build) => {
      const opened: string[] = [];
      Object.assign(window, {
        __shellOpened: opened,
        __TAURI_OS_PLUGIN_INTERNALS__: { platform: build.os },
        __TAURI_INTERNALS__: {
          transformCallback: () => 0,
          invoke: async (cmd: string, args?: { url?: string }) => {
            if (cmd === "get_locked_tenant") return build.locked;
            if (cmd === "allow_in_app_purchase") return build.purchase;
            // The SDK's network check: online until `shellOffline`.
            if (cmd === "check_network_status")
              return !(window as unknown as { __shellOffline?: boolean }).__shellOffline;
            // Tauri's own event plugin, which every build answers.
            if (cmd === "plugin:event|listen") return 0;
            if (cmd === "plugin:event|unlisten") return null;
            if (cmd === "open_external_url") {
              opened.push(String(args?.url));
              return null;
            }
            throw new Error(`The stubbed shell has no command ${cmd}`);
          },
        },
      });
    },
    { locked, purchase, os },
  );
}

/** What this page load asked the shell to open outside the app (`open_external_url`). */
export const openedOutside = (page: Page) =>
  page.evaluate(() => (window as unknown as { __shellOpened: string[] }).__shellOpened);

/** From now on, until the next load, the shell answers the SDK's network check: offline. */
export const shellOffline = (page: Page) =>
  page.evaluate(() => {
    Object.assign(window, { __shellOffline: true });
  });
