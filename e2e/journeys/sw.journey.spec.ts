/**
 * Journey 39 — Switching platforms (spec 002, US4): Organizations opens the sign-in app's chooser
 * for everyone in an unlocked build; the hand-back opens the chosen platform, and every other tab
 * follows once the new session is stored, unless it holds work in progress. The sign-in app's
 * pages are stubbed; the second platform is the account's own under another name
 * (`mirrorPlatform`). sw-08, the shell's own window, is a step of the touch test
 * (`scripts/shell-test.sh`).
 */
import type { Page } from "@playwright/test";
import { allowConsole, expect, test } from "../fixtures/test";
import { crmOf, sweep } from "../fixtures/crm";
import {
  APP,
  APP_HOST,
  MAIN,
  STUB,
  appStorage,
  home,
  landOnHome,
  landing,
  mirrorPlatform,
  sessionPayload,
  signInApp,
  stamp,
  visit,
} from "../fixtures/session";
import { inShell } from "../fixtures/shell";
import { platformName } from "../../lib/iblai/platform-name";
import type { TenantEntry } from "../../lib/iblai/tenant";
import en from "../../messages/en.json";

/** The second platform's name (`mirrorPlatform`). */
const SECOND = "E2E Second";
const MOVED = en.switch.notice.replace("{platform}", SECOND);
const REFUSED = en.switch.staleWrite.replace("{platform}", SECOND);

const profileMenu = (page: Page) => page.getByRole("button", { name: /^More options/ });
const organizations = (page: Page) =>
  page.getByRole("menuitem", { name: "Organizations", exact: true });
const onPath = (path: string) => (url: URL) => url.origin === APP && url.pathname === path;
const pathOf = (page: Page) => new URL(page.url()).pathname;
/** The band of a tab left behind; found behind a dialog too, which hides it from roles. */
const notice = (page: Page) => page.locator("output").filter({ hasText: "in another tab." });
const toast = (page: Page, text: string) =>
  page.locator("[data-sonner-toast]").filter({ hasText: text });
const header = (page: Page) => page.locator("#main-content header");
const newProspect = (page: Page) => page.getByRole("dialog", { name: "New prospect" });
const branding = (own: string) => `${APP_HOST}${home(own)}/settings?tab=branding`;

/** The platform's name as the profile menu prints it. */
async function nameOf(page: Page, key: string) {
  const entry = await page.evaluate(
    (k) =>
      (JSON.parse(localStorage.getItem("tenants") ?? "[]") as TenantEntry[]).find(
        (t) => t.key === k,
      ) ?? null,
    key,
  );
  return platformName(key, entry);
}

/** The account's platform, a second of its own, and the sign-in's hand-back for the second. */
async function twoPlatforms(page: Page) {
  const own = await landOnHome(page);
  const other = `e2e-second-${stamp()}`;
  await mirrorPlatform(page, own, other);
  return { own, other, data: await sessionPayload(page, other) };
}

/** Organizations, from the profile menu: the chooser, in the tab it opens. */
async function openChooser(page: Page) {
  await profileMenu(page).click();
  const [chooser] = await Promise.all([
    page.context().waitForEvent("page", { timeout: 20_000 }),
    organizations(page).click(),
  ]);
  await chooser.waitForURL(signInApp("/me"), { waitUntil: "commit", timeout: 20_000 });
  return chooser;
}

type Reply = { status: number; json: unknown };

/**
 * Holds `page`'s writes to the path ending in `path` until `answer`: sent on as they were, or
 * answered with `reply`. `waiting` settles once one is held.
 */
async function holdWrite(page: Page, path: string) {
  let answer!: (reply?: Reply) => void;
  const answered = new Promise<Reply | undefined>((done) => (answer = done));
  let held!: () => void;
  const waiting = new Promise<void>((done) => (held = done));
  await page.route(
    (url) => url.pathname.endsWith(path),
    async (route) => {
      if (route.request().method() === "GET") return route.fallback();
      held();
      const reply = await answered;
      await (reply ? route.fulfill(reply) : route.continue());
    },
  );
  return { waiting, answer };
}

/** A tab on a new prospect's record whose stage change is held on its way to the platform. */
async function savingIn(page: Page, own: string) {
  const crm = await crmOf(page, own);
  const person = await crm.prospect(`E2E Switch ${stamp()}`);
  const saving = await page.context().newPage();
  const record = `${home(own)}/prospects/${person.id}`;
  await visit(saving, `${APP_HOST}${record}`);
  const save = await holdWrite(saving, `/api/crm/persons/${person.id}/`);
  await header(saving).getByRole("combobox", { name: "Stage" }).click();
  await saving.getByRole("option", { name: "Engaged", exact: true }).click();
  await save.waiting;
  return { saving, record, answer: save.answer };
}

/** A tab with the New prospect dialog open on a typed name. */
async function addingIn(page: Page, own: string) {
  const adding = await page.context().newPage();
  await visit(adding, `${APP_HOST}${home(own)}/prospects?new=1`);
  const typed = `E2E Switch ${stamp()}`;
  await newProspect(adding).getByLabel("Name", { exact: true }).fill(typed);
  return { adding, typed };
}

/** A tab on Settings › Branding with the institution's name changed and not saved. */
async function editingIn(page: Page, own: string) {
  const editing = await page.context().newPage();
  await visit(editing, branding(own));
  await editing.getByLabel("Institution name").fill(`E2E Switch ${stamp()}`);
  return editing;
}

/** A tab on a new prospect's record with a note typed in its timeline and not added. */
async function notingIn(page: Page, own: string) {
  const person = await (await crmOf(page, own)).prospect(`E2E Switch ${stamp()}`);
  const noting = await page.context().newPage();
  await visit(noting, `${APP_HOST}${home(own)}/prospects/${person.id}`);
  await noting.getByRole("textbox", { name: "Activity title" }).fill(`E2E Switch ${stamp()}`);
  return noting;
}

/** A tab on Tags with New tag open on a typed name. */
async function taggingIn(page: Page, own: string) {
  const tagging = await page.context().newPage();
  await visit(tagging, `${APP_HOST}${home(own)}/tags`);
  await tagging.locator("#main-content").getByRole("button", { name: "New tag" }).first().click();
  await tagging
    .getByRole("dialog", { name: "New tag" })
    .getByLabel("Name", { exact: true })
    .fill(`E2E Switch ${stamp()}`);
  return tagging;
}

/** A tab on Tags with a tag's color open on a hex half typed. */
async function hexingIn(page: Page, own: string) {
  const tag = await (await crmOf(page, own)).tag(`E2E Switch ${stamp()}`);
  const hexing = await page.context().newPage();
  await visit(hexing, `${APP_HOST}${home(own)}/tags`);
  await hexing
    .locator("#main-content")
    .getByRole("searchbox", { name: "Search tags" })
    .fill(tag.name);
  await hexing
    .getByRole("button", { name: `Change the color of ${tag.name}`, exact: true })
    .click({ timeout: 30_000 });
  await hexing.getByLabel("Custom hex").fill("#12");
  return hexing;
}

/** A tab on Settings › Branding whose only edit is a space after the institution's name. */
async function spacingIn(page: Page, own: string) {
  const spacing = await page.context().newPage();
  await visit(spacing, branding(own));
  const field = spacing.getByLabel("Institution name");
  await field.fill(`${await field.inputValue()} `);
  return spacing;
}

test.afterAll(async ({ browser }) => {
  await sweep(browser);
});

test.describe("Journey 39: Switching platforms — the chooser and the menu", () => {
  test("sw-01: in an unlocked build the profile menu offers Organizations, whatever number of platforms the user holds", async ({
    page,
    pageAs,
  }) => {
    // Their own platform and the community one …
    await landOnHome(page);
    await profileMenu(page).click();
    await expect(organizations(page)).toBeVisible();
    // … or the community platform alone.
    const visitor = await pageAs("community");
    expect(await landOnHome(visitor)).toBe(MAIN);
    await expect
      .poll(() =>
        visitor.evaluate(() => (JSON.parse(localStorage.getItem("tenants") ?? "[]") as []).length),
      )
      .toBe(1);
    await profileMenu(visitor).click();
    await expect(organizations(visitor)).toBeVisible();
  });

  test("sw-02: Organizations opens the sign-in app’s chooser in its own tab, asked to switch and to return to recruit, and the page stays as it was", async ({
    page,
    context,
  }) => {
    const own = await landOnHome(page);
    await context.route(signInApp("/me"), (route) => route.fulfill(STUB));
    const at = `${home(own)}/prospects`;
    await visit(page, `${APP_HOST}${at}`);
    const chooser = await openChooser(page);
    const asked = new URL(chooser.url()).searchParams;
    expect(asked.get("action")).toBe("switch-tenant");
    expect(asked.get("redirect-to")).toBe(APP);
    expect(asked.get("tenant")).toBe(own);
    expect(asked.get("popup")).toBe("1");
    expect(pathOf(page)).toBe(at);
    await expect(page.getByRole("heading", { level: 1, name: "Prospects" })).toBeVisible();
  });

  test("sw-03: closing the chooser without picking changes nothing: same platform, same session", async ({
    page,
    context,
  }) => {
    const own = await landOnHome(page);
    await context.route(signInApp("/me"), (route) => route.fulfill(STUB));
    const at = `${home(own)}/prospects`;
    await visit(page, `${APP_HOST}${at}`);
    const before = await appStorage(context);
    expect(!!before.dm_token, "a session to compare").toBe(true);
    const chooser = await openChooser(page);
    await chooser.close();
    // Past a poll of the follow.
    await page.waitForTimeout(2_500);
    expect(pathOf(page)).toBe(at);
    const after = await appStorage(context);
    expect(after.tenant).toBe(own);
    expect(after.dm_token === before.dm_token, "the same session").toBe(true);
    await expect(page.getByRole("heading", { level: 1, name: "Prospects" })).toBeVisible();
  });

  test("sw-04: picking a platform hands this tab the new session and opens that platform’s Home", async ({
    page,
    context,
  }) => {
    const { own, other, data } = await twoPlatforms(page);
    await context.route(signInApp("/me"), (route) => route.fulfill(STUB));
    await visit(page, `${APP_HOST}${home(own)}/prospects`);
    const chooser = await openChooser(page);
    // As the chooser does once they pick: the session to the tab that opened it, then it closes.
    const closed = chooser.waitForEvent("close");
    await chooser.evaluate((url) => {
      window.opener.location.href = url;
      setTimeout(() => window.close());
    }, landing(data));
    await closed;
    await page.waitForURL(onPath(home(other)), { timeout: 90_000 });
    await expect(page.getByRole("button", { name: "Toggle sidebar" })).toBeVisible({
      timeout: 60_000,
    });
    const stored = await appStorage(context);
    expect(JSON.parse(stored.current_tenant ?? "{}").key).toBe(other);
  });

  test("sw-06: the profile menu’s platform row opens platform settings only for those who may manage it and never on the community platform; for anyone else it is a label", async ({
    page,
    pageAs,
  }) => {
    // The platform's admin: the row opens its settings.
    const org = await landOnHome(page);
    const name = await nameOf(page, org);
    await profileMenu(page).click();
    await page.getByRole("menu").getByRole("menuitem").filter({ hasText: name }).click();
    const settings = page.getByRole("dialog", { name: "User Profile", exact: true });
    await expect(
      settings.getByRole("navigation", { name: "Organization settings", exact: true }),
    ).toBeVisible({ timeout: 30_000 });
    // The SDK's fields there carry unnamed edit buttons (002's Waiting table).
    await settings.getByRole("button", { name: "Close", exact: true }).click();
    await expect(settings).toBeHidden();

    // A member: the row names the platform and leads nowhere.
    const member = await pageAs("member");
    const theirs = await landOnHome(member);
    const label = await nameOf(member, theirs);
    await profileMenu(member).click();
    const menu = member.getByRole("menu");
    await expect(menu.getByText(label, { exact: true })).toBeVisible();
    await expect(menu.getByRole("menuitem").filter({ hasText: label })).toHaveCount(0);
    await member.keyboard.press("Escape");

    // The community platform: nothing in the menu opens its settings.
    const visitor = await pageAs("community");
    await landOnHome(visitor);
    const community = await nameOf(visitor, MAIN);
    await profileMenu(visitor).click();
    const theirMenu = visitor.getByRole("menu");
    await expect(theirMenu.getByRole("menuitem", { name: "Log Out", exact: true })).toBeVisible();
    await expect(theirMenu.getByRole("menuitem").filter({ hasText: community })).toHaveCount(0);
    await expect(theirMenu.getByRole("menuitem", { name: "Account", exact: true })).toHaveCount(0);
  });

  test("sw-07: a locked build offers no Organizations item and no platform row", async ({
    page,
    pageAs,
  }) => {
    const org = await landOnHome(page);
    const name = await nameOf(page, org);
    const locked = await pageAs("admin");
    await inShell(locked, { locked: org });
    await visit(locked, `${APP_HOST}${home(org)}/tags`);
    await profileMenu(locked).click();
    const menu = locked.getByRole("menu");
    await expect(menu.getByRole("menuitem", { name: "Log Out", exact: true })).toBeVisible();
    await expect(menu.getByText(name, { exact: true })).toHaveCount(0);
    await expect(organizations(locked)).toHaveCount(0);
  });
});

test.describe("Journey 39: Switching platforms — the other tabs", () => {
  test("sw-05: a second tab with no work in progress moves to the new platform’s Home once the new session is stored, and never asks to sign in again for the old one", async ({
    page,
    context,
  }) => {
    test.slow();
    const { own, other, data } = await twoPlatforms(page);
    await context.route(signInApp("/login/complete"), (route) => route.fulfill(STUB));
    await context.route(signInApp("/login"), (route) => route.fulfill(STUB));
    const stale = `${home(own)}/prospects`;
    await visit(page, `${APP_HOST}${stale}`);
    const left: string[] = [];
    page.on("request", (r) => {
      const url = new URL(r.url());
      if (r.isNavigationRequest() && r.frame() === page.mainFrame() && url.origin !== APP)
        left.push(`${url.origin}${url.pathname}`);
    });
    // In a second tab they open the other platform: the switch starts there …
    const second = await context.newPage();
    await second.goto(`${APP_HOST}${home(other)}`);
    await second.waitForURL(signInApp("/login/complete"), { timeout: 60_000 });
    // … and its sign-in outlasts the switch's 8 s lock, and two of the follow's polls after it.
    await expect
      .poll(
        () =>
          page.evaluate(() => {
            const lock = JSON.parse(localStorage.getItem("ibl_tenant_switch_lock") ?? "null") as {
              ts?: number;
            } | null;
            return lock?.ts ? Date.now() - lock.ts : 0;
          }),
        { timeout: 30_000 },
      )
      .toBeGreaterThan(8_000);
    await page.waitForTimeout(4_500);
    expect(pathOf(page), "the first tab waits for the new session").toBe(stale);
    // The sign-in completes.
    await second.goto(landing(data));
    await second.waitForURL(onPath(home(other)), { timeout: 90_000 });
    await page.waitForURL(onPath(home(other)), { timeout: 30_000 });
    expect(left, "never sent to sign in").toEqual([]);
  });

  test("sw-09: a second tab holding unsaved changes or a running request stays after the switch and says “You switched to {platform} in another tab.” with Go, which opens the new platform’s Home", async ({
    page,
  }) => {
    test.slow();
    const { own, other, data } = await twoPlatforms(page);
    const { saving, record, answer } = await savingIn(page, own);
    const editing = await editingIn(page, own);
    // Drafts outside a form: a timeline's note, New tag's name and a half-typed hex.
    const noting = await notingIn(page, own);
    const tagging = await taggingIn(page, own);
    const hexing = await hexingIn(page, own);
    await page.goto(landing(data));
    await page.waitForURL(onPath(home(other)), { timeout: 90_000 });
    // Soft, so a run names every tab that followed.
    for (const [held, tab] of Object.entries({ editing, saving, noting, tagging, hexing }))
      await expect.soft(notice(tab), held).toContainText(MOVED, { timeout: 30_000 });
    expect(pathOf(editing)).toBe(`${home(own)}/settings`);
    expect(pathOf(saving)).toBe(record);
    await notice(editing).getByRole("button", { name: "Go", exact: true }).click();
    await editing.waitForURL(onPath(home(other)), { timeout: 60_000 });
    // The save goes through: that tab follows by itself (sw-10).
    answer();
    await saving.waitForURL(onPath(home(other)), { timeout: 30_000 });
  });

  test.describe("a save refused after the switch", () => {
    test.use({ allowedConsoleErrors: allowConsole(/status of 400/) });

    test("sw-10: once that tab’s changes are saved or discarded and its requests have ended, it follows to the new platform’s Home by itself", async ({
      page,
    }) => {
      test.slow();
      const { own, other, data } = await twoPlatforms(page);
      const { saving, record, answer } = await savingIn(page, own);
      const { adding, typed } = await addingIn(page, own);
      const spacing = await spacingIn(page, own);
      await page.goto(landing(data));
      await page.waitForURL(onPath(home(other)), { timeout: 90_000 });
      // Only a space typed, which a save trims away: nothing is held, so that tab follows.
      await spacing.waitForURL(onPath(home(other)), { timeout: 30_000 });
      for (const tab of [adding, saving])
        await expect(notice(tab)).toContainText(MOVED, { timeout: 30_000 });
      // A poll later, both still hold their work.
      await adding.waitForTimeout(2_500);
      await expect(newProspect(adding).getByLabel("Name", { exact: true })).toHaveValue(typed);
      expect(pathOf(saving)).toBe(record);
      // The name discarded: that tab follows.
      await adding.keyboard.press("Escape");
      await adding.waitForURL(onPath(home(other)), { timeout: 30_000 });
      // The save ends, refused: that tab follows too, by one navigation however slowly `/` answers.
      let left = 0;
      await saving.route(onPath("/"), async (route) => {
        if (!route.request().isNavigationRequest()) return route.fallback();
        left++;
        await new Promise((answered) => setTimeout(answered, 5_000));
        await route.continue().catch(() => {});
      });
      answer({ status: 400, json: { detail: "E2E refused" } });
      await saving.waitForURL(onPath(home(other)), { timeout: 30_000 });
      expect(left, "asked again, a navigation is cancelled and started over").toBe(1);
    });
  });

  test("sw-11: a save from that tab on the old platform fails where they acted with the switch message, and nothing is sent", async ({
    page,
  }) => {
    test.slow();
    const { own, other, data } = await twoPlatforms(page);
    const editing = await editingIn(page, own);
    const { adding, typed } = await addingIn(page, own);
    const sent: string[] = [];
    for (const tab of [editing, adding])
      tab.on("request", (r) => {
        const { pathname } = new URL(r.url());
        if (r.method() !== "GET" && /\/api\/(crm\/|core\/orgs\/)/.test(pathname))
          sent.push(`${r.method()} ${pathname}`);
      });
    await page.goto(landing(data));
    await page.waitForURL(onPath(home(other)), { timeout: 90_000 });
    for (const tab of [editing, adding])
      await expect(notice(tab)).toContainText(MOVED, { timeout: 30_000 });
    // The platform's settings (platformFetch) …
    await editing.getByRole("button", { name: "Save branding" }).click();
    await expect(toast(editing, REFUSED)).toBeVisible({ timeout: 20_000 });
    // … and the CRM.
    await newProspect(adding).getByRole("button", { name: "Create prospect" }).click();
    await expect(toast(adding, REFUSED)).toBeVisible({ timeout: 20_000 });
    await expect(newProspect(adding).getByLabel("Name", { exact: true })).toHaveValue(typed);
    expect(sent, "nothing sent").toEqual([]);
  });
});
