import fs from "node:fs";
import path from "node:path";
import {
  expect,
  type Browser,
  type BrowserContextOptions,
  type Locator,
  type Page,
} from "@playwright/test";
import { APP, APP_HOST } from "./session";

/**
 * The journeys' accounts, each signed in only when a test first needs it and kept in e2e/.auth/
 * for the runs after: the sign-in app's bot check counts every password sent to it.
 */

/** The accounts, by their prefix in e2e/.env.development. */
export const ACCOUNTS = {
  admin: "PLAYWRIGHT",
  viewer: "PLAYWRIGHT_VIEWER",
  member: "PLAYWRIGHT_MEMBER",
  manager: "PLAYWRIGHT_MANAGER",
  inviter: "PLAYWRIGHT_INVITER",
  community: "PLAYWRIGHT_COMMUNITY",
};
export type Account = keyof typeof ACCOUNTS;

const AUTH = path.resolve(__dirname, "../.auth");

/** Where an account's signed-in state is kept. */
export const stateOf = (account: Account) => path.join(AUTH, `${account}.json`);

/** A sign-in the sign-in app did not complete, noted so that no later test sends the password again. */
const refusalOf = (account: Account) => path.join(AUTH, `${account}.refused`);

/** `pnpm e2e:sign-in:by-hand`: the maintainer signs each account in, in a visible Chrome; nothing is sent for them. */
const BY_HAND = !!process.env.E2E_BY_HAND;

/** How long a sign-in by hand may take. */
const HAND_WAIT = 15 * 60_000;

/** How long a test may spend signing an account in, on top of its own time. */
export const SIGN_IN_TIME = (BY_HAND ? HAND_WAIT : 0) + 180_000;

/** How long a kept session must still last to be used as it is: a whole run. */
const A_RUN = 4 * 60 * 60_000;

// The sign-in page is found by its structure, not its copy: a password field, a button named like
// "password" that reveals it, an email field, a submit button. When the page changes, update these.
const PASSWORD_FIELD = 'input[type="password"]';
const PASSWORD_BUTTON = /password/i;
const EMAIL_FIELD = 'input[type="email"], input[name="email"], input[name="username"]';
const SUBMIT_BUTTON = /^(continue|sign in|log in)$/i;

type State = Exclude<BrowserContextOptions["storageState"], string | undefined>;

// Never a query in a failure: the sign-in return carries the session in it.
const bare = (url: string) => url.split(/[?#]/)[0];

const visible = (locator: Locator, timeout: number) =>
  locator.waitFor({ state: "visible", timeout }).then(
    () => true,
    () => false,
  );

/** The page's controls, for the error that says the sign-in page changed. */
async function controls(page: Page) {
  const tree = await page
    .locator("body")
    .ariaSnapshot()
    .catch(() => "");
  return tree.split("\n").slice(0, 60).join("\n");
}

const signedIn = () => !!(localStorage.getItem("axd_token") || localStorage.getItem("dm_token"));
const onPlatform = (url: URL) =>
  url.href.startsWith(APP_HOST) && url.pathname.startsWith("/platform/");

/** Recruit's own local storage in a kept state. */
function appItems(state: State): Record<string, string> {
  const entries = state.origins.find((o) => o.origin === APP)?.localStorage ?? [];
  return Object.fromEntries(entries.map((e) => [e.name, e.value]));
}

/** The accounts a kept state's storage names, at any of recruit's addresses. */
function usersOf(state: State): string[] {
  return state.origins.flatMap(({ localStorage }) => {
    const data = localStorage.find((e) => e.name === "userData")?.value;
    try {
      const email = (JSON.parse(data ?? "") as { user_email?: unknown }).user_email;
      return typeof email === "string" ? [email.toLowerCase()] : [];
    } catch {
      return [];
    }
  });
}

/** The account's kept state when it is still this account's, at whichever address; any other is dropped. */
function keptState(account: Account, email: string): State | null {
  const file = stateOf(account);
  if (!fs.existsSync(file)) return null;
  const state = JSON.parse(fs.readFileSync(file, "utf8")) as State;
  const users = usersOf(state);
  if (users.length && users.every((user) => user === email.toLowerCase())) return state;
  // No stale session stands in for an account that is gone or remade.
  fs.rmSync(file, { force: true });
  return null;
}

/** Both of recruit's tokens in `state` outlast `until`. */
function lasting(state: State, until: number) {
  const items = appItems(state);
  const outlasts = (expires: string | undefined) => Date.parse(expires ?? "") > until;
  return (
    !!items.axd_token &&
    !!items.dm_token &&
    outlasts(items.axd_token_expires) &&
    outlasts(items.dm_token_expires)
  );
}

/** Opens recruit: signed in when the sign-in app's own session hands it new tokens, else its form. */
async function opened(page: Page): Promise<"signed in" | "form"> {
  await page.goto(APP_HOST, { waitUntil: "domcontentloaded", timeout: 30_000 });
  const form = page
    .locator(PASSWORD_FIELD)
    .or(page.locator(EMAIL_FIELD))
    .or(page.getByRole("button", { name: PASSWORD_BUTTON }))
    .first();
  const until = Date.now() + 90_000;
  let asking = 0;
  while (Date.now() < until) {
    const url = new URL(page.url());
    if (onPlatform(url) && (await page.evaluate(signedIn).catch(() => false))) return "signed in";
    // The sign-in app may draw its form for a moment before it hands back a session it holds.
    const shown = url.origin !== APP && (await form.isVisible().catch(() => false));
    asking = shown ? asking || Date.now() : 0;
    if (asking && Date.now() - asking >= 5_000) return "form";
    await page.waitForTimeout(500);
  }
  throw new Error(
    `Opening ${APP_HOST} led to neither a platform page nor the sign-in form (at ${bare(page.url())}).`,
  );
}

/** The sign-in form's password field, revealed if need be; nothing is sent yet. */
async function passwordField(page: Page): Promise<Locator> {
  const box = page.locator(PASSWORD_FIELD).first();
  if (!(await visible(box, 5_000))) {
    const reveal = page.getByRole("button", { name: PASSWORD_BUTTON }).first();
    if (await visible(reveal, 30_000)) await reveal.click();
  }
  if (!(await visible(box, 15_000)))
    throw new Error(
      `The sign-in page offers no password sign-in I recognise. Its controls:\n${await controls(page)}\n` +
        "— update the four rules at the top of e2e/fixtures/sign-in.ts, or ask your ibl.ai operator " +
        "if the page now needs a code or a CAPTCHA.",
    );
  return box;
}

/** What stopped a sign-in after its password was sent. */
async function refusal(page: Page, box: Locator, email: string): Promise<string> {
  const { origin, pathname } = new URL(page.url());
  if (pathname.startsWith("/login/verify"))
    return `The sign-in app's bot check asked ${email} for a code sent by email.`;
  // Shown under the password field, so asked before the field is.
  const human = page.getByText(/could not verify that you are human/i).first();
  if (await human.isVisible().catch(() => false))
    return `The sign-in app's bot check refused ${email}: "We could not verify that you are human."`;
  if (
    (await box.isVisible().catch(() => false)) ||
    (await page
      .getByText(/invalid|incorrect|wrong|not match/i)
      .first()
      .isVisible()
      .catch(() => false))
  )
    return (
      `Sign-in refused for ${email}. If pnpm e2e:accounts just made this account, the platform did ` +
      "not store its password: ask your ibl.ai operator to let the user API set passwords."
    );
  return origin === APP
    ? `Signed in, but recruit stopped at ${pathname} instead of a platform page.`
    : `Sign-in did not return to ${APP_HOST} (stopped at ${origin}${pathname}): the platform must ` +
        "allow it as a sign-in return (/iblai-vibe-connect --origin adds it).";
}

/** Sends the password once and waits for recruit's platform page. */
async function sendPassword(page: Page, box: Locator, email: string, password: string) {
  await page
    .locator(EMAIL_FIELD)
    .or(page.getByRole("textbox", { name: /email|username/i }))
    .first()
    .fill(email);
  await box.fill(password);
  await box.press("Enter");
  // A form that ignores Enter still has a submit button.
  if (
    !(await box.waitFor({ state: "hidden", timeout: 3_000 }).then(
      () => true,
      () => false,
    ))
  )
    await page
      .getByRole("button", { name: SUBMIT_BUTTON })
      .first()
      .click({ timeout: 5_000 })
      .catch(() => {});
  try {
    await page.waitForURL(onPlatform, { timeout: 60_000 });
  } catch {
    throw new Error(await refusal(page, box, email));
  }
}

/** The password, sent once: never again after the sign-in app stopped it. */
async function sendOnce(page: Page, account: Account, email: string, password: string) {
  const refused = refusalOf(account);
  if (fs.existsSync(refused))
    throw new Error(
      `${fs.readFileSync(refused, "utf8").trim()}\nNot sent again until e2e/.auth/${account}.refused is deleted; pnpm e2e:sign-in:by-hand signs it in meanwhile.`,
    );
  const box = await passwordField(page);
  try {
    await sendPassword(page, box, email, password);
  } catch (error) {
    fs.mkdirSync(AUTH, { recursive: true });
    fs.writeFileSync(refused, `${new Date().toISOString()} ${(error as Error).message}\n`);
    throw error;
  }
}

/** Waits while the maintainer submits the account's address and password, filled in in the visible window. */
async function signInByHand(page: Page, account: Account, email: string, password: string) {
  const box = await passwordField(page);
  await page
    .locator(EMAIL_FIELD)
    .or(page.getByRole("textbox", { name: /email|username/i }))
    .first()
    .fill(email);
  await box.fill(password);
  console.log(`[sign-in] Sign ${account} in: its address and password are filled in, submit them.`);
  try {
    await page.waitForURL(onPlatform, { timeout: HAND_WAIT });
  } catch {
    throw new Error(`${account} was not signed in by hand within ${HAND_WAIT / 60_000} minutes.`);
  }
}

/** Waits out the SDK's one sign-in round trip after a session's first load; a state kept after it makes no other. */
async function settle(page: Page) {
  await page.waitForFunction(signedIn, undefined, { timeout: 30_000 });
  const left = await page
    .waitForURL((url) => !url.href.startsWith(APP_HOST), { timeout: 20_000 })
    .then(
      () => true,
      () => false,
    );
  if (left) {
    await page.waitForURL(onPlatform, { timeout: 60_000 });
    await page.waitForFunction(signedIn, undefined, { timeout: 30_000 });
  }
}

/** The admin's first run is the SDK's setup flow: walked once, asking only what the platform lacks, so every journey lands Home. */
async function walkFirstRun(page: Page) {
  const name = page.getByLabel("Organization name");
  const sector = page.getByRole("radio", { name: "Higher Education" });
  const invite = page.getByRole("heading", { name: "Invite your team" });
  // The top bar and the chat's welcome both name the agent.
  const home = page.getByRole("heading", { name: "Chief of Staff" }).first();
  await expect(name.or(sector).or(invite).or(home).first()).toBeVisible({ timeout: 90_000 });
  if (await home.isVisible()) return;
  if (await name.isVisible()) {
    await name.fill("E2E Recruit");
    await page.getByRole("button", { name: "Continue" }).click();
  }
  await expect(sector.or(invite).first()).toBeVisible({ timeout: 30_000 });
  if (await sector.isVisible()) {
    await sector.click();
    await page.getByRole("button", { name: "Continue" }).click();
  }
  await expect(invite).toBeVisible({ timeout: 30_000 });
  await page.getByRole("button", { name: /^(Continue|Skip for now)$/ }).click();
  await page.getByRole("button", { name: "Complete" }).click();
  await page.waitForURL((url) => !url.pathname.includes("/onboarding"), { timeout: 60_000 });
}

/** The kept state while it lasts a run; else new tokens from the sign-in app's session; else one password, or the maintainer's hand. */
async function establish(browser: Browser, account: Account): Promise<string> {
  const prefix = ACCOUNTS[account];
  const email = process.env[`${prefix}_USERNAME`] || "";
  const password = process.env[`${prefix}_PASSWORD`] || "";
  if (!email || !password) {
    fs.rmSync(stateOf(account), { force: true });
    throw new Error(
      account === "admin"
        ? "PLAYWRIGHT_USERNAME and PLAYWRIGHT_PASSWORD must be set in e2e/.env.development: run pnpm e2e:accounts"
        : `No ${account} account in e2e/.env.development: pnpm e2e:accounts ${account === "community" ? "says how to make it" : "makes it"}.`,
    );
  }
  const kept = keptState(account, email);
  if (kept && lasting(kept, Date.now() + A_RUN)) return stateOf(account);
  // Without recruit's own storage, the SDK asks the sign-in app, whose session the state keeps.
  const storageState = kept && {
    ...kept,
    origins: kept.origins.filter((o) => o.origin !== APP),
  };
  const context = await browser.newContext({ storageState: storageState || undefined });
  try {
    const page = await context.newPage();
    if ((await opened(page)) === "form") {
      if (BY_HAND) await signInByHand(page, account, email, password);
      else await sendOnce(page, account, email, password);
    }
    await settle(page);
    if (account === "admin") await walkFirstRun(page);
    await context.storageState({ path: stateOf(account) });
    return stateOf(account);
  } finally {
    await context.close();
  }
}

const ready = new Map<Account, Promise<string>>();

/** The account's state file, made at most once per process: one account at a time, when first needed. */
export function sessionOf(browser: Browser, account: Account): Promise<string> {
  let session = ready.get(account);
  if (!session) ready.set(account, (session = establish(browser, account)));
  return session;
}

/** Whether this process has already asked for the account's session. */
export const asked = (account: Account) => ready.has(account);
