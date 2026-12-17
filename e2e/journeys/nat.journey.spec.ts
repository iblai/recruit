/**
 * Journey 36 — Native apps (US26): what recruit does with the shell's answers at start, the shell
 * stood in for in the browser (`e2e/fixtures/shell.ts`): a build locked to one platform
 * (`IBL_TENANT`) and an iOS build without in-app purchase; and the service worker and the manifest.
 * The shells themselves are proven by their smoke and touch tests (`scripts/shell-test*`), which
 * name the checkpoints they prove; `e2e/coverage.json` points at them.
 */
import type { Locator, Page } from "@playwright/test";
import { test, expect, audit, allowConsole } from "../fixtures/test";
import { withoutChief } from "../fixtures/agents";
import {
  APP,
  APP_HOST,
  APP_URL,
  MAIN,
  STUB,
  home,
  landOnHome,
  sessionPayload,
  signInApp,
  stamp,
  visit,
} from "../fixtures/session";
import { inShell, openedOutside, shellOffline } from "../fixtures/shell";
import { platformName } from "../../lib/iblai/platform-name";
import type { TenantEntry } from "../../lib/iblai/tenant";
import en from "../../messages/en.json";

const RESTRICTED = "This action requires a subscription which happens outside the app";
const BILLING = /\/api\/billing\/account\/\?/;

const onApp = (path: string) => (url: URL) => url.origin === APP && url.pathname === path;
const main = (page: Page) => page.locator("#main-content");
const sidebar = (page: Page) => page.locator('[data-sidebar="sidebar"]').first();
const restriction = (page: Page) => page.getByRole("dialog", { name: RESTRICTED });
const upgrade = (page: Page) =>
  page.getByRole("dialog").filter({ has: page.getByRole("heading", { name: "Choose Your Plan" }) });
const notice = (page: Page) =>
  page.getByRole("status").filter({ hasText: "This is recruit’s sample" });
const card = (page: Page) => main(page).getByRole("region", { name: "Meet your Chief of Staff" });
const join = (page: Page) => page.getByRole("button", { name: /^Join / });
const createOwn = (page: Page) =>
  page.getByRole("button", { name: "Create Your Own Platform", exact: true });
const backHome = (page: Page) =>
  page.getByRole("link", { name: "Back to My Platform", exact: true });

/** What a page did with its service worker since it started (`window.__worker`). */
interface WorkerLog {
  /** The worker that served the page from its start; "" for none. */
  controller: string;
  /** What the page told its workers. */
  posted: { type?: string; data?: unknown }[];
  /** `document.readyState` when the page first registered a worker, and whether that is done. */
  registeredAt: string;
  registered: boolean;
  /** The update checks asked for. */
  updates: number;
}

/** Keeps a `WorkerLog` on every later load of `page`. */
const watchWorker = (page: Page) =>
  page.addInitScript(() => {
    if (!("serviceWorker" in navigator)) return;
    const log = {
      controller: navigator.serviceWorker.controller?.scriptURL ?? "",
      posted: [] as unknown[],
      registeredAt: "",
      registered: false,
      updates: 0,
    };
    const { register } = ServiceWorkerContainer.prototype;
    ServiceWorkerContainer.prototype.register = function (...args) {
      log.registeredAt ||= document.readyState;
      return register.apply(this, args).then((registration) => {
        log.registered = true;
        return registration;
      });
    };
    const { update } = ServiceWorkerRegistration.prototype;
    ServiceWorkerRegistration.prototype.update = function () {
      log.updates++;
      return update.call(this);
    };
    const { postMessage } = ServiceWorker.prototype;
    ServiceWorker.prototype.postMessage = function (message: unknown) {
      log.posted.push(message);
      postMessage.call(this, message);
    };
    Object.assign(window, { __worker: log });
  });

const workerLog = (page: Page) =>
  page.evaluate(() => (window as unknown as { __worker: WorkerLog }).__worker);

/**
 * On the community platform, Upgrade for free hands ibl.ai's free checkout to the shell, which
 * opens it outside the app; how (the system browser, or iOS's sign-in session) is the shell's.
 */
async function opensCheckoutOutside(p: Page) {
  await visit(p, `${APP_HOST}${home(MAIN)}`);
  await notice(p).getByRole("button", { name: "Create Your Platform", exact: true }).click();
  await upgrade(p).getByRole("button", { name: "Upgrade for free", exact: true }).click();
  await expect.poll(() => openedOutside(p)).toHaveLength(1);
  const checkout = new URL((await openedOutside(p))[0]);
  expect(checkout.pathname).toMatch(
    /\/api\/service\/stripe\/checkout\/redirect\/credits-free-plan\/$/,
  );
  const email = await p.evaluate(
    () =>
      (JSON.parse(localStorage.getItem("userData") ?? "{}") as { user_email?: string }).user_email,
  );
  expect(email).toBeTruthy();
  expect(checkout.searchParams.get("email")).toBe(email);
  const back = checkout.searchParams.get("redirect_url") ?? "";
  expect(checkout.searchParams.get("cancel_url")).toBe(back);
  expect(new URL(back).searchParams.get("redirect-to")).toBe(APP_URL);
  // The app stays where it was.
  expect(new URL(p.url()).pathname).toBe(home(MAIN));
}

test.describe("Journey 36: the shell offline", () => {
  // The offline page and its requests answer 503; cut off, the app's own reads fail.
  test.use({ allowedConsoleErrors: allowConsole(/status of 503/, /ERR_INTERNET_DISCONNECTED/) });

  test("nat-16: a shell that goes offline gets “You’re offline” from recruit’s catalog with Try again for a page, and 503 for a request", async ({
    page,
    pageAs,
  }) => {
    const org = await landOnHome(page);
    const app = await pageAs("admin");
    await inShell(app);
    await watchWorker(app);
    await visit(app, `${APP_HOST}${home(org)}/tags`);
    // A first visit reloads once the worker takes over; then the app tells it about the shell, in
    // recruit's words.
    await app.waitForFunction(
      () => {
        const log = (window as unknown as { __worker?: WorkerLog }).__worker;
        return (
          !!log?.controller &&
          log.posted.some((m) => m?.type === "SET_TAURI" && m.data === true) &&
          log.posted.some((m) => m?.type === "SET_COPY")
        );
      },
      undefined,
      { timeout: 30_000 },
    );
    // The connection drops: the webview goes offline, and the shell's network check says so. The
    // worker needs no word from the app: a request the network can't answer is what counts.
    await app.context().setOffline(true);
    await shellOffline(app);

    const offline = await app.goto(`${APP_HOST}${home(org)}/prospects`);
    expect(offline?.status()).toBe(503);
    await expect(app.getByRole("heading", { name: en.offline.title })).toBeVisible();
    await expect(app.getByText(en.offline.body)).toBeVisible();
    expect(await app.evaluate(() => fetch(location.pathname).then((r) => r.status))).toBe(503);
    expect(await audit(app), "the offline page").toEqual([]);
    // Back online, Try again brings the app back.
    await app.context().setOffline(false);
    await app.getByRole("button", { name: en.offline.retry, exact: true }).click();
    await expect(main(app)).toBeVisible({ timeout: 60_000 });
  });
});

test.describe("Journey 36: the service worker and the manifest", () => {
  test("nat-18: in a browser the service worker registers after load and checks hourly, and an “App update available” toast offers Update, which takes the new version", async ({
    page,
  }) => {
    await page.clock.install();
    await watchWorker(page);
    await landOnHome(page);
    // A first visit reloads once the worker takes over.
    await page.waitForFunction(
      () => {
        const log = (window as unknown as { __worker?: WorkerLog }).__worker;
        return !!log?.controller && log.registered;
      },
      undefined,
      { timeout: 30_000 },
    );
    expect(
      await page.evaluate(async () => ({
        at: (window as unknown as { __worker: WorkerLog }).__worker.registeredAt,
        script: (await navigator.serviceWorker.getRegistration())?.active?.scriptURL,
      })),
    ).toEqual({ at: "complete", script: `${APP}/sw.js` });

    // A new version, stood in for by the same worker at another address.
    await page.evaluate(async () => {
      await navigator.serviceWorker.register("/sw.js?v=e2e");
    });
    await expect(async () => {
      const waiting = await page.evaluate(
        async () => !!(await navigator.serviceWorker.getRegistration())?.waiting,
      );
      expect(waiting, "the new version waits for Update").toBe(true);
    }).toPass({ timeout: 10_000 });
    const update = page
      .locator("[data-sonner-toast]")
      .filter({ hasText: "App update available" })
      .getByRole("button", { name: "Update", exact: true });
    await expect(update).toBeVisible();
    await update.click();
    await page.waitForFunction(
      () => {
        const log = (window as unknown as { __worker?: WorkerLog }).__worker;
        return !!log?.controller.endsWith("/sw.js?v=e2e") && log.registered;
      },
      undefined,
      { timeout: 30_000 },
    );

    // Hourly, on the page the new version serves.
    await page.clock.fastForward("59:00");
    expect((await workerLog(page)).updates).toBe(0);
    await page.clock.fastForward("01:00");
    await expect.poll(async () => (await workerLog(page)).updates).toBe(1);
  });

  test("nat-19: installed, “Recruit” opens standalone at / with icons of 192, 512 and 1024 pixels and one theme color", async ({
    page,
  }) => {
    await landOnHome(page);
    const href = await page.locator('link[rel="manifest"]').getAttribute("href");
    const at = new URL(href ?? "", page.url());
    const manifest = (await (await page.request.get(at.href)).json()) as {
      name: string;
      short_name: string;
      display: string;
      start_url: string;
      theme_color: string;
      icons: { src: string; sizes: string }[];
    };
    expect(manifest).toMatchObject({
      name: "Recruit",
      short_name: "Recruit",
      display: "standalone",
    });
    expect(new URL(manifest.start_url, at).href).toBe(`${APP}/`);
    const drawn: string[] = [];
    for (const icon of manifest.icons) {
      const png = await (await page.request.get(new URL(icon.src, at).href)).body();
      // A PNG's width and height are bytes 16 to 23 of its header.
      drawn.push(`${png.readUInt32BE(16)}x${png.readUInt32BE(20)}`);
      expect(icon.sizes, icon.src).toBe(drawn.at(-1));
    }
    expect(drawn).toEqual(["192x192", "512x512", "1024x1024"]);
    const metas = await page
      .locator('meta[name="theme-color"]')
      .evaluateAll((tags) => tags.map((tag) => tag.getAttribute("content")));
    expect(new Set([manifest.theme_color, ...metas]).size, "one theme color").toBe(1);
  });
});

test.describe("Journey 36: a locked build, signed out", () => {
  test.use({ storageState: { cookies: [], origins: [] } });

  test("nat-21: a build locked to a platform sends a signed-out user to sign in to it, whatever the address names, with scheme=iblai-recruit, and the return lands on its home", async ({
    page,
    pageAs,
  }) => {
    const admin = await pageAs("admin");
    const org = await landOnHome(admin);
    const data = await sessionPayload(admin);
    await inShell(page, { locked: org });
    // Home with no Chief of Staff: the SDK chat asks the shell for events this stand-in doesn't answer.
    await withoutChief(page);
    await page.route(signInApp("/login"), (route) => route.fulfill(STUB));
    // Unlocked, the address's platform would be asked for (auth-01).
    for (const address of ["/", `${home(MAIN)}/prospects`]) {
      await page.goto(`${APP_HOST}${address}`);
      await page.waitForURL(signInApp("/login"), { timeout: 60_000 });
      const asked = new URL(page.url()).searchParams;
      expect(asked.get("tenant"), address).toBe(org);
      expect(asked.get("scheme"), address).toBe("iblai-recruit");
    }
    // The sign-in app hands the session back through the native return.
    await page.goto(`${APP_HOST}/mobile-sso-login?data=${encodeURIComponent(data)}`);
    await page.waitForURL(onApp(home(org)), { timeout: 90_000 });
    await expect(page.getByRole("heading", { level: 1 }).first()).toBeVisible({ timeout: 60_000 });
  });
});

test.describe("Journey 36: a locked build", () => {
  test("nat-22: a locked build's profile menu has no platform switcher and no Organizations", async ({
    page,
    pageAs,
  }) => {
    const org = await landOnHome(page);
    const entry = await page.evaluate(
      (key) =>
        (JSON.parse(localStorage.getItem("tenants") ?? "[]") as TenantEntry[]).find(
          (t) => t.key === key,
        ) ?? null,
      org,
    );
    const name = platformName(org, entry);
    const menuOf = async (p: Page) => {
      await visit(p, `${APP_HOST}${home(org)}/tags`);
      await p.getByRole("button", { name: "More options" }).click();
      return p.getByRole("menu");
    };
    // Unlocked, the same account's menu names its platform and offers Organizations (nav-15).
    const open = await menuOf(page);
    await expect(open.getByText(name, { exact: true })).toBeVisible();
    await expect(open.getByRole("menuitem", { name: "Organizations", exact: true })).toBeVisible();

    const locked = await pageAs("admin");
    await inShell(locked, { locked: org });
    const menu = await menuOf(locked);
    await expect(menu.getByRole("menuitem", { name: "Log Out", exact: true })).toBeVisible();
    await expect(menu.getByText(name, { exact: true })).toHaveCount(0);
    await expect(menu.getByRole("menuitem", { name: "Organizations", exact: true })).toHaveCount(0);
  });

  test("nat-23: in a locked build `/`, another platform's address and an unknown one open the locked platform's home, with no sign-in elsewhere", async ({
    page,
  }) => {
    const org = await landOnHome(page);
    await inShell(page, { locked: org });
    // Home with no Chief of Staff: the SDK chat asks the shell for events this stand-in doesn't answer.
    await withoutChief(page);
    const left: string[] = [];
    page.on("framenavigated", (frame) => {
      if (frame === page.mainFrame() && new URL(frame.url()).origin !== APP)
        left.push(frame.url().split("?")[0]);
    });
    // Unlocked, the community platform's address opens it, and an unknown one its preview.
    for (const address of ["/", `${home(MAIN)}/prospects`, home(`e2e-elsewhere-${stamp()}`)]) {
      await page.goto(`${APP_HOST}${address}`);
      await page.waitForURL(onApp(home(org)), { timeout: 60_000 });
    }
    expect(left, "no sign-in for another platform").toEqual([]);
  });

  test("nat-24: in a locked build a user who isn't a member of its platform sees its preview with Join only: no Create Your Own Platform, no Back", async ({
    page,
    pageAs,
  }) => {
    const org = await landOnHome(page);
    // Unlocked, the same preview offers all three (house-13 to house-15).
    const browsing = await pageAs("community");
    await browsing.goto(`${APP_HOST}${home(org)}`);
    await expect(join(browsing)).toBeVisible({ timeout: 60_000 });
    await expect(createOwn(browsing)).toBeVisible();
    await expect(backHome(browsing)).toBeVisible();

    const visitor = await pageAs("community");
    await inShell(visitor, { locked: org });
    await visitor.goto(APP_HOST);
    await visitor.waitForURL(onApp(home(org)), { timeout: 90_000 });
    await expect(join(visitor)).toBeVisible({ timeout: 60_000 });
    await expect(createOwn(visitor)).toHaveCount(0);
    await expect(backHome(visitor)).toHaveCount(0);
    await expect(sidebar(visitor)).toHaveCount(0);
  });
});

test.describe("Journey 36: an iOS build without in-app purchase", () => {
  test("nat-25: an iOS build without in-app purchase shows the SDK's restriction notice for the sample's, the setup card's and the footer's upgrades, the credit badge's Upgrade and Create Your Own Platform, and opens no checkout", async ({
    page,
    pageAs,
  }) => {
    test.slow();
    const org = await landOnHome(page);
    /** Presses `trigger`: the notice, never the upgrade dialog, and OK closes it. */
    const refused = async (p: Page, trigger: Locator, what: string) => {
      await trigger.click();
      await expect(restriction(p), what).toBeVisible();
      await expect(upgrade(p), what).toHaveCount(0);
      await restriction(p).getByRole("button", { name: "OK", exact: true }).click();
      await expect(restriction(p), what).toHaveCount(0);
    };

    const ios = await pageAs("community");
    await inShell(ios, { os: "ios" });
    // The credit badge offers Upgrade only on a trial plan, as the platform's billing says (house-22).
    await ios.route(BILLING, async (route) => {
      const response = await route.fetch();
      const own = response.ok() ? ((await response.json()) as Record<string, unknown>) : {};
      await route.fulfill({
        response,
        status: 200,
        json: { available_credits: "50", ...own, free_trial: true, platform_key: MAIN },
      });
    });
    await visit(ios, `${APP_HOST}${home(MAIN)}`);
    const create = { name: "Create Your Platform", exact: true };
    await refused(ios, notice(ios).getByRole("button", create), "the sample notice");
    await refused(ios, card(ios).getByRole("button", create), "the setup card");
    await refused(
      ios,
      sidebar(ios).getByRole("button", { name: "Management", exact: true }),
      "a trial-gated footer row",
    );
    await ios.getByTestId("credit-balance-trigger").click();
    await refused(
      ios,
      ios.getByTestId("credit-balance-panel").getByRole("button", { name: "Upgrade", exact: true }),
      "the credit badge's Upgrade",
    );
    expect(await openedOutside(ios)).toEqual([]);
    // A platform they don't belong to: its preview.
    await ios.goto(`${APP_HOST}${home(org)}`);
    await expect(createOwn(ios)).toBeVisible({ timeout: 60_000 });
    await refused(ios, createOwn(ios), "the preview");
    expect(await openedOutside(ios)).toEqual([]);
    expect(new URL(ios.url()).pathname).toBe(home(org));
  });
});

test.describe("Journey 36: the checkout outside the app", () => {
  test("nat-15: an iOS build with in-app purchase opens the upgrade dialog's free checkout outside the app", async ({
    pageAs,
  }) => {
    const ios = await pageAs("community");
    await inShell(ios, { os: "ios", purchase: true });
    await opensCheckoutOutside(ios);
  });

  test("nat-26: any other build opens the upgrade dialog's free checkout outside the app, on desktop and Android", async ({
    pageAs,
  }) => {
    test.slow();
    // Recruit restricts iOS only (FR-262): macOS without in-app purchase opens it too.
    for (const os of ["windows", "macos", "android"] as const) {
      const p = await pageAs("community");
      await inShell(p, { os });
      await opensCheckoutOutside(p);
    }
  });
});
