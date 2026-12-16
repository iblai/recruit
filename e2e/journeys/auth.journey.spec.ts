/**
 * Journey 1, sign-in (US1): the sign-in app's round trips, the landing rule, switching platforms
 * across tabs, sign-out and expiry, and the native return. The sign-in app's pages are answered
 * by a stub where a test only checks where it was sent; a second platform of the account's own,
 * which the throwaway platform can't make, is the account's platform under another name
 * (`mirrorPlatform`).
 */
import type { Page } from "@playwright/test";
import { allowConsole, expect, test } from "../fixtures/test";
import {
  APP,
  APP_HOST,
  APP_URL,
  MAIN,
  MEMBERSHIPS,
  STUB,
  appStorage,
  home,
  landOnHome,
  landing,
  mirrorPlatform,
  sessionPayload,
  signInApp,
  stamp,
} from "../fixtures/session";

const shell = (page: Page) => page.getByRole("button", { name: "Toggle sidebar" });
const profileMenu = (page: Page) => page.getByRole("button", { name: /^More options/ });
const onPath = (path: string) => (url: URL) => url.origin === APP && url.pathname === path;
// The DM read that answers an ended session 401 where the CRM's views answer it 403.
const SESSION_CHECK = /\/api\/ai-mentor\/orgs\/[^/]+\/users\/[^/]+\/recently-accessed-mentors\//;

test.describe("Journey 1: sign-in, signed out", () => {
  test.use({ storageState: { cookies: [], origins: [] } });

  test("auth-01: a visitor goes straight to the sign-in app as mentor, for this site and the address's platform, and the page is remembered", async ({
    page,
    context,
  }) => {
    await page.route(signInApp("/login"), (route) => route.fulfill(STUB));
    const hops: string[] = [];
    page.on("request", (r) => {
      const url = new URL(r.url());
      if (url.origin === APP && url.pathname.startsWith("/api/")) hops.push(url.pathname);
    });
    const asked = "/platform/e2e-asked/prospects?stage=inquiry";
    await page.goto(`${APP_HOST}${asked}`);
    await page.waitForURL(signInApp("/login"), { timeout: 60_000 });
    const sent = new URL(page.url()).searchParams;
    expect(sent.get("app")).toBe("mentor");
    expect(sent.get("redirect-to")).toBe(APP);
    expect(sent.get("tenant")).toBe("e2e-asked");
    expect(hops, "no hop through recruit's server").toEqual([]);
    expect((await appStorage(context))["redirect-to"]).toBe(asked);
  });

  test("auth-20: a native return with no data or data that isn't valid shows the 400 notice and never spins", async ({
    page,
  }) => {
    const notValid = ["", "?data=", "?data=x", "?data=null", "?data=%5B%5D", "?data=%7B%7D"];
    for (const query of notValid) {
      await page.goto(`${APP_HOST}/mobile-sso-login${query}`);
      await page.waitForURL(onPath("/error/400"), { timeout: 30_000 });
      await expect(page.getByRole("heading", { level: 1, name: "Bad request" })).toBeVisible();
    }
    // The web return without its data too.
    await page.goto(`${APP_HOST}/sso-login-complete`);
    await page.waitForURL(onPath("/error/400"), { timeout: 30_000 });
  });
});

test.describe("Journey 1: sign-in, admin", () => {
  test("auth-02: back from the sign-in app the session is stored and the remembered page opens, the spinner alone meanwhile", async ({
    page,
    context,
  }) => {
    const own = await landOnHome(page);
    const data = await sessionPayload(page);
    const remembered = `${home(own)}/prospects`;
    await page.evaluate((path) => {
      localStorage.clear();
      localStorage.setItem("redirect-to", path);
    }, remembered);
    // The remembered page is held a moment, so the landing can be looked at.
    let open!: () => void;
    const opened = new Promise<void>((resolve) => (open = resolve));
    await page.route(onPath(remembered), async (route) => {
      await opened;
      await route.continue();
    });
    // The sign-in app's password return names `/`; the remembered page still wins.
    await page.goto(landing(data, "redirect-path=%2F"));
    await expect(page.getByRole("status", { name: "Completing sign-in…" })).toBeVisible();
    await expect(page.getByText("Completing sign-in…")).toHaveCount(0);
    open();
    await page.waitForURL(onPath(remembered), { timeout: 60_000 });
    const stored = await appStorage(context);
    expect(Boolean(stored.axd_token && stored.dm_token), "both tokens stored").toBe(true);
    expect(stored["redirect-to"]).toBeUndefined();
  });

  test("auth-03: a page the return names opens when it is a plain path on this site; another host is ignored", async ({
    page,
  }) => {
    const own = await landOnHome(page);
    const data = await sessionPayload(page);
    await page.evaluate(() => localStorage.removeItem("redirect-to"));
    const tags = `${home(own)}/tags`;
    await page.goto(landing(data, `redirect-path=${encodeURIComponent(tags)}`));
    await page.waitForURL(onPath(tags), { timeout: 60_000 });
    for (const elsewhere of ["//evil.example/x", "https://evil.example/x", "@evil.example/x"]) {
      await page.goto(landing(data, `redirect-path=${encodeURIComponent(elsewhere)}`));
      await page.waitForURL(onPath(home(own)), { timeout: 60_000 });
    }
  });

  test("auth-04: a remembered page of another platform than the one signed in to opens `/`", async ({
    page,
  }) => {
    const own = await landOnHome(page);
    const data = await sessionPayload(page);
    await page.evaluate(() => localStorage.setItem("redirect-to", "/platform/e2e-other/prospects"));
    await page.goto(landing(data));
    await page.waitForURL(onPath(home(own)), { timeout: 60_000 });
  });

  test("auth-05: `/` opens the remembered platform while they still belong to it, else their own, else the community one, keeping the query and hash", async ({
    page,
    pageAs,
  }) => {
    const own = await landOnHome(page);
    await page.goto(`${APP_HOST}/?tab=brief#today`);
    await page.waitForURL(
      (url) => url.pathname === home(own) && url.search === "?tab=brief" && url.hash === "#today",
      { timeout: 60_000 },
    );
    // Remembered, but left since; and the community platform: their own instead.
    for (const remembered of [`e2e-left-${stamp()}`, MAIN]) {
      await page.evaluate((key) => {
        localStorage.setItem("tenant", key);
        localStorage.setItem("current_tenant", JSON.stringify({ key }));
      }, remembered);
      await page.goto(APP_HOST);
      await page.waitForURL(onPath(home(own)), { timeout: 90_000 });
    }
    // Holding the community platform alone: there.
    const community = await pageAs("community");
    await community.goto(APP_HOST);
    await community.waitForURL(onPath(home(MAIN)), { timeout: 90_000 });
  });

  test("auth-06: a page of another platform they belong to is signed into through the sign-in app, with none of this platform's credentials sent, and opens on the way back", async ({
    page,
    context,
  }) => {
    const own = await landOnHome(page);
    const other = `e2e-second-${stamp()}`;
    await mirrorPlatform(page, own, other);
    const data = await sessionPayload(page, other);
    await context.route(signInApp("/login/complete"), (route) => route.fulfill(STUB));
    // Left first: this platform's Home may still be reading its brief.
    await page.goto("about:blank");
    const crm: string[] = [];
    page.on("request", (r) => {
      if (r.url().includes("/api/crm/")) crm.push(new URL(r.url()).pathname);
    });
    const asked = `${home(other)}/prospects`;
    await page.goto(`${APP_HOST}${asked}`);
    await page.waitForURL(signInApp("/login/complete"), { timeout: 60_000 });
    expect(new URL(page.url()).searchParams.get("tenant")).toBe(other);
    expect(crm, "no CRM request before the switch").toEqual([]);
    expect((await appStorage(context))["redirect-to"]).toBe(asked);
    // The sign-in app signs them into it and hands back.
    await page.goto(landing(data));
    await page.waitForURL(onPath(asked), { timeout: 90_000 });
  });

  test.describe("a failed memberships read", () => {
    test.use({ allowedConsoleErrors: [/status of 500/] });

    test("auth-07: with no stored platform list the memberships are read before anything renders, the spinner meanwhile; a failed read says so with Try again", async ({
      page,
    }) => {
      const own = await landOnHome(page);
      await page.evaluate(() => localStorage.removeItem("tenants"));
      await page.route(MEMBERSHIPS, (route) =>
        route.fulfill({ status: 500, json: { detail: "E2E outage" } }),
      );
      await page.goto(`${APP_HOST}${home(own)}`);
      await expect(
        page.getByRole("heading", { level: 1, name: "Recruit couldn’t load your platforms" }),
      ).toBeVisible({ timeout: 30_000 });
      await expect(shell(page)).toHaveCount(0);
      // Asked again, the read is held a moment: the spinner alone and nothing of the app.
      await page.unroute(MEMBERSHIPS);
      let answer!: () => void;
      const answered = new Promise<void>((resolve) => (answer = resolve));
      await page.route(MEMBERSHIPS, async (route) => {
        await answered;
        await route.continue();
      });
      const crm: string[] = [];
      page.on("request", (r) => {
        if (r.url().includes("/api/crm/")) crm.push(new URL(r.url()).pathname);
      });
      await page.getByRole("button", { name: "Try again" }).click();
      await expect(page.getByRole("status", { name: "Loading…" })).toBeVisible();
      await expect(shell(page)).toHaveCount(0);
      expect(crm).toEqual([]);
      answer();
      await expect(shell(page)).toBeVisible({ timeout: 60_000 });
    });
  });

  test("auth-08: picking another platform in the profile menu's switcher opens the sign-in app's chooser, and its hand-back replaces the session and opens that platform's home", async ({
    page,
    context,
  }) => {
    const own = await landOnHome(page);
    const other = `e2e-second-${stamp()}`;
    await mirrorPlatform(page, own, other);
    const data = await sessionPayload(page, other);
    await context.route(signInApp("/me"), (route) => route.fulfill(STUB));
    await page.reload();
    await expect(shell(page)).toBeVisible({ timeout: 60_000 });
    await profileMenu(page).click();
    const [chooser] = await Promise.all([
      context.waitForEvent("page", { timeout: 20_000 }),
      page.getByRole("menuitem", { name: "Organizations" }).click(),
    ]);
    await chooser.waitForURL(signInApp("/me"), { waitUntil: "commit", timeout: 20_000 });
    const asked = new URL(chooser.url()).searchParams;
    expect(asked.get("action")).toBe("switch-tenant");
    expect(asked.get("redirect-to")).toBe(APP);
    await chooser.close();
    // The chooser signs them into the one they pick and hands this tab back.
    await page.evaluate(() => localStorage.setItem("visiting_tenant", '{"key":"e2e-stale"}'));
    await page.goto(landing(data));
    await page.waitForURL(onPath(home(other)), { timeout: 90_000 });
    await expect(shell(page)).toBeVisible({ timeout: 60_000 });
    const stored = await appStorage(context);
    expect(JSON.parse(stored.current_tenant ?? "{}").key).toBe(other);
    expect(stored.visiting_tenant).toBeUndefined();
  });

  test("auth-09: with two tabs, a switch in one is followed by the other, which never switches back while it is under way", async ({
    page,
    context,
  }) => {
    const own = await landOnHome(page);
    const other = `e2e-second-${stamp()}`;
    await mirrorPlatform(page, own, other);
    const data = await sessionPayload(page, other);
    await context.route(signInApp("/login/complete"), (route) => route.fulfill(STUB));
    const back: string[] = [];
    page.on("request", (r) => {
      const url = new URL(r.url());
      if (url.pathname === "/login/complete" && url.searchParams.get("tenant") === own)
        back.push(url.pathname);
    });
    const stale = `${home(own)}/prospects`;
    await page.goto(`${APP_HOST}${stale}`);
    await expect(shell(page)).toBeVisible({ timeout: 60_000 });
    // In a second tab they open the other platform: the switch starts there …
    const second = await context.newPage();
    await second.goto(`${APP_HOST}${home(other)}`);
    await second.waitForURL(signInApp("/login/complete"), { timeout: 60_000 });
    // … and lands.
    await second.goto(landing(data));
    await second.waitForURL(onPath(home(other)), { timeout: 90_000 });
    expect(new URL(page.url()).pathname, "the first tab waits out the switch").toBe(stale);
    await page.waitForURL(onPath(home(other)), { timeout: 60_000 });
    expect(back, "never switched back").toEqual([]);
  });

  test("auth-10: Log out clears storage but the platform key and goes through the sign-in app's logout", async ({
    page,
    context,
  }) => {
    const own = await landOnHome(page);
    await page.route(signInApp("/logout"), (route) => route.fulfill(STUB));
    await profileMenu(page).click();
    await page.getByRole("menuitem", { name: "Log Out" }).click();
    await page.waitForURL(signInApp("/logout"), { timeout: 30_000 });
    const asked = new URL(page.url()).searchParams;
    expect(asked.get("redirect-to")).toBe(APP_URL);
    expect(asked.get("tenant")).toBe(own);
    const stored = await appStorage(context);
    expect(stored.tenant).toBe(own);
    for (const key of ["axd_token", "dm_token", "userData", "tenants", "current_tenant"])
      expect(key in stored, `${key} cleared`).toBe(false);
  });

  test.describe("an expired session", () => {
    test.use({ allowedConsoleErrors: [/status of 401/] });

    test("auth-11: a request answering 401 clears the session and asks them to sign in again", async ({
      page,
      context,
    }) => {
      const own = await landOnHome(page);
      // Left first: a 401 to Home's own reads would end the session before the page asked.
      await page.goto("about:blank");
      await page.route(/\/api\/crm\//, (route) =>
        route.fulfill({ status: 401, json: { detail: "Invalid token." } }),
      );
      await page.route(signInApp("/login"), (route) => route.fulfill(STUB));
      const prospects = `${home(own)}/prospects`;
      await page.goto(`${APP_HOST}${prospects}`);
      // page.url() polled: each refused read navigates to sign-in, and waitForURL (behind
      // toHaveURL's predicate) fails at once when the next navigation aborts the first.
      await expect
        .poll(() => signInApp("/login")(new URL(page.url())), { timeout: 60_000 })
        .toBe(true);
      expect(new URL(page.url()).searchParams.get("logout")).toBe("1");
      const stored = await appStorage(context);
      for (const key of ["axd_token", "dm_token", "userData"])
        expect(key in stored, `${key} cleared`).toBe(false);
      expect(stored["redirect-to"]).toBe(prospects);
    });
  });

  test.describe("a session the platform ended", () => {
    // The platform's refusals of the ended session, and the check's answer.
    test.use({ allowedConsoleErrors: allowConsole(/status of 403/, /status of 401/) });

    test("auth-21: a session the platform ends mid-use answers 403, which asks whether it ended, signs in again once and comes back to the same page", async ({
      page,
      context,
    }) => {
      const own = await landOnHome(page);
      await expect(shell(page)).toBeVisible({ timeout: 60_000 });
      // As the platform answers an ended session: its CRM views 403 "Invalid token.", the check 401.
      await page.route(/\/api\/crm\//, (route) =>
        route.fulfill({ status: 403, json: { detail: "Invalid token." } }),
      );
      await page.route(SESSION_CHECK, (route) =>
        route.fulfill({
          status: 401,
          headers: { "WWW-Authenticate": "Token" },
          json: { detail: "Invalid Token" },
        }),
      );
      await page.route(signInApp("/login"), (route) => route.fulfill(STUB));
      const trips: string[] = [];
      const asked: string[] = [];
      page.on("request", (r) => {
        if (SESSION_CHECK.test(r.url())) asked.push(r.url());
        if (r.isNavigationRequest() && signInApp("/login")(new URL(r.url()))) trips.push(r.url());
      });
      await page
        .getByRole("navigation", { name: "Main navigation" })
        .getByRole("link", { name: "Prospects", exact: true })
        .click();
      await expect
        .poll(() => signInApp("/login")(new URL(page.url())), { timeout: 60_000 })
        .toBe(true);
      expect(asked, "asked once whether the session ended").toHaveLength(1);
      expect(trips, "one trip to sign-in").toHaveLength(1);
      expect(new URL(page.url()).searchParams.get("logout")).toBe("1");
      const stored = await appStorage(context);
      for (const key of ["axd_token", "dm_token", "userData"])
        expect(key in stored, `${key} cleared`).toBe(false);
      expect(stored["redirect-to"]).toBe(`${home(own)}/prospects`);
    });
  });

  test.describe("a platform that can't be reached as the page loads", () => {
    // The outage's answers, and the SDK's words for its reads and its join.
    test.use({
      allowedConsoleErrors: allowConsole(
        /status of 500/,
        /\[data-layer\] API error/,
        /iblFetchBaseQuery/,
        /\{status: 500/,
        /\[joinAndActivateTenant\] error/,
      ),
    });

    test("auth-22: when the SDK can't read their memberships nobody is signed out: the page says so with Try again, which opens it once the platform answers", async ({
      page,
      context,
    }) => {
      // The data layer asks five more times, doubling from a second, before each read gives up.
      test.setTimeout(300_000);
      const own = await landOnHome(page);
      await expect(shell(page)).toBeVisible({ timeout: 60_000 });
      const down = { status: 500, json: { detail: "E2E outage" } };
      const JOIN = /\/api\/core\/users\/platforms\/self-link\//;
      await page.route(MEMBERSHIPS, (route) => route.fulfill(down));
      await page.route(JOIN, (route) => route.fulfill(down));
      await page.route(signInApp("/login"), (route) => route.fulfill(STUB));
      const trips: string[] = [];
      page.on("request", (r) => {
        if (r.isNavigationRequest() && signInApp("/login")(new URL(r.url()))) trips.push(r.url());
      });
      const prospects = `${home(own)}/prospects`;
      await page.goto(`${APP_HOST}${prospects}`);
      const failed = page.getByRole("heading", {
        level: 1,
        name: "Recruit couldn’t load your platforms",
      });
      await expect
        .poll(async () => trips.length > 0 || (await failed.isVisible()), { timeout: 240_000 })
        .toBe(true);
      expect(trips, "never sent to sign in").toEqual([]);
      const stored = await appStorage(context);
      for (const key of ["axd_token", "dm_token", "userData"])
        expect(key in stored, `${key} kept`).toBe(true);
      // The platform answers again.
      await page.unroute(MEMBERSHIPS);
      await page.unroute(JOIN);
      await page.getByRole("button", { name: "Try again" }).click();
      await expect(shell(page)).toBeVisible({ timeout: 60_000 });
      expect(new URL(page.url()).pathname).toBe(prospects);
    });
  });

  test("auth-12: a sign-out in a sibling ibl.ai app is followed on other hosts, not on localhost or *.iblai.me", async ({
    page,
    context,
  }) => {
    const own = await landOnHome(page);
    const follows = !/^(localhost|127\.0\.0\.1|\[::1\])$|\.iblai\.me$/.test(
      new URL(APP_HOST).hostname,
    );
    await page.route(signInApp("/login"), (route) => route.fulfill(STUB));
    const signedOut = (at: number) => ({
      name: "ibl_logout_timestamp",
      value: String(at),
      url: APP,
    });
    await context.addCookies([signedOut(Date.now() - 60_000)]);
    await page.goto(`${APP_HOST}${home(own)}`);
    await expect(shell(page)).toBeVisible({ timeout: 60_000 });
    // A sibling app on the same parent domain signs out.
    await context.addCookies([signedOut(Date.now())]);
    if (follows) {
      await page.waitForURL(signInApp("/login"), { timeout: 30_000 });
      expect(new URL(page.url()).searchParams.get("logout")).toBe("1");
    } else {
      // The app checks every two seconds: a few rounds, and it stays.
      await page.waitForTimeout(8_000);
      expect(new URL(page.url()).pathname).toBe(home(own));
    }
  });

  test("auth-13: deleting their account from the profile logs them out", async ({ page }) => {
    const own = await landOnHome(page);
    // Never deleted for real: the platform's answer is stood in for.
    await page.route(/\/api\/core\/users\/delete\//, (route) => route.fulfill({ json: {} }));
    await page.route(signInApp("/logout"), (route) => route.fulfill(STUB));
    await profileMenu(page).click();
    await page.getByRole("menuitem", { name: "Profile" }).click();
    const profile = page.getByRole("dialog");
    await profile.getByRole("tab", { name: "Security" }).click();
    await profile.getByRole("button", { name: "Delete account" }).click();
    await page
      .getByRole("dialog", { name: "Are you sure?" })
      .getByRole("button", { name: "Yes, Delete My Account" })
      .click();
    await page.waitForURL(signInApp("/logout"), { timeout: 30_000 });
    expect(new URL(page.url()).searchParams.get("tenant")).toBe(own);
  });

  test("auth-14: back from the free checkout on a session still on the community platform, holding it and the new one, they are moved to the new one", async ({
    page,
  }) => {
    const own = await landOnHome(page);
    await page.route(signInApp("/login/complete"), (route) => route.fulfill(STUB));
    await page.evaluate((main) => {
      const entry = { key: main, org: main, platform_name: "ibl.ai", is_admin: false };
      localStorage.setItem("tenant", main);
      localStorage.setItem("current_tenant", JSON.stringify(entry));
      localStorage.setItem("tenants", JSON.stringify([entry]));
    }, MAIN);
    await page.goto(APP_HOST);
    await page.waitForURL(signInApp("/login/complete"), { timeout: 60_000 });
    expect(new URL(page.url()).searchParams.get("tenant")).toBe(own);
  });

  test("auth-16: on a page of the session's platform, the session's platform, the platform list with admin flag and paywall, and the platform permissions are stored", async ({
    page,
    context,
  }) => {
    const own = await landOnHome(page);
    const listed = page.waitForResponse((r) => MEMBERSHIPS.test(r.url()) && r.ok());
    const permissions = page.waitForRequest(
      (r) => r.url().includes("/api/core/rbac/permissions/check/") && r.method() === "POST",
    );
    await page.goto(`${APP_HOST}${home(own)}`);
    const answered = (await (await listed).json()) as Record<string, unknown>[];
    const asked = await permissions;
    expect((asked.postDataJSON() as { platform_key?: string }).platform_key).toBe(own);
    expect((await asked.response())?.ok()).toBe(true);
    await expect(shell(page)).toBeVisible({ timeout: 60_000 });
    const stored = await appStorage(context);
    expect(JSON.parse(stored.current_tenant).key).toBe(own);
    const kept = (JSON.parse(stored.tenants) as Record<string, unknown>[]).find(
      (t) => t.key === own,
    );
    const given = answered.find((t) => t.key === own);
    expect(kept?.is_admin).toBe(given?.is_admin);
    expect(kept?.show_paywall).toBe(given?.show_paywall);
  });

  test("auth-17: a platform's own domain is never asked for: the address and the session name the platform", async ({
    page,
    context,
  }) => {
    const own = await landOnHome(page);
    const asked: string[] = [];
    page.on("request", (r) => {
      if (r.url().includes("/api/custom-domains")) asked.push(r.url());
    });
    // Were it asked, this host would be another platform's own domain.
    await context.route(/\/api\/custom-domains\b/, (route) =>
      route.fulfill({
        json: {
          custom_domains: [
            {
              name: new URL(APP_HOST).hostname,
              platform_key: `e2e-second-${stamp()}`,
              platform_metadata: {},
            },
          ],
        },
      }),
    );
    await page.goto(APP_HOST);
    await page.waitForURL(onPath(home(own)), { timeout: 60_000 });
    await expect(shell(page)).toBeVisible({ timeout: 60_000 });
    expect(asked).toEqual([]);
  });

  test("auth-18: no session token appears in the console", async ({ page }) => {
    const said: string[] = [];
    page.on("console", (message) => said.push(message.text()));
    const own = await landOnHome(page);
    const data = await sessionPayload(page);
    await page.goto(landing(data));
    await page.waitForURL(onPath(home(own)), { timeout: 60_000 });
    await expect(shell(page)).toBeVisible({ timeout: 60_000 });
    const tokens = await page.evaluate(() =>
      ["axd_token", "dm_token"].map((key) => localStorage.getItem(key) ?? "").filter(Boolean),
    );
    expect(tokens.length).toBe(2);
    const leaks = said.filter((text) => tokens.some((token) => text.includes(token))).length;
    expect(leaks, "console messages holding a token").toBe(0);
  });

  test("auth-19: the native return's data goes to the SDK's landing with the session's keys only, and the remembered page opens", async ({
    page,
  }) => {
    const own = await landOnHome(page);
    const session = await sessionPayload(page);
    const remembered = `${home(own)}/prospects`;
    await page.evaluate((path) => {
      localStorage.clear();
      localStorage.setItem("redirect-to", path);
    }, remembered);
    // A crafted return also carries a platform list and a page to open.
    const crafted = JSON.stringify({
      ...JSON.parse(session),
      tenants: JSON.stringify([{ key: "e2e-planted" }]),
      "redirect-to": "/platform/e2e-planted",
    });
    const handedOn = page.waitForRequest(
      (r) => new URL(r.url()).pathname === "/sso-login-complete",
    );
    await page.goto(`${APP_HOST}/mobile-sso-login?data=${encodeURIComponent(crafted)}`);
    const keys = Object.keys(
      JSON.parse(new URL((await handedOn).url()).searchParams.get("data") ?? "{}"),
    );
    expect(keys.sort()).toEqual(Object.keys(JSON.parse(session)).sort());
    await page.waitForURL(onPath(remembered), { timeout: 60_000 });
  });
});
