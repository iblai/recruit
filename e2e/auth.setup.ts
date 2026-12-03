import fs from "node:fs";
import { expect, test as setup, type Locator, type Page } from "@playwright/test";
import { ACCOUNTS, stateOf, type Account } from "./fixtures/test";

const APP_HOST = process.env.APP_HOST || "http://localhost:3000";

// The sign-in page is found by its structure, not its copy: a password field, a button named like
// "password" that reveals it, an email field, a submit button. When the page changes, update these.
const PASSWORD_FIELD = 'input[type="password"]';
const PASSWORD_BUTTON = /password/i;
const EMAIL_FIELD = 'input[type="email"], input[name="email"], input[name="username"]';
const SUBMIT_BUTTON = /^(continue|sign in|log in)$/i;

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

/** Through the real sign-in app and back to a platform page, the session stored. */
async function signIn(page: Page, email: string, password: string) {
  await page.goto(APP_HOST, { waitUntil: "domcontentloaded", timeout: 30_000 });
  // A signed-out visitor is sent to the sign-in app.
  await page.waitForURL((url) => !url.href.startsWith(APP_HOST), { timeout: 60_000 });

  const passwordBox = page.locator(PASSWORD_FIELD).first();
  if (!(await visible(passwordBox, 5_000))) {
    const reveal = page.getByRole("button", { name: PASSWORD_BUTTON }).first();
    if (await visible(reveal, 30_000)) await reveal.click();
  }
  if (!(await visible(passwordBox, 15_000)))
    throw new Error(
      `The sign-in page offers no password sign-in I recognise. Its controls:\n${await controls(page)}\n` +
        "— update the four rules at the top of e2e/auth.setup.ts, or ask your ibl.ai operator if " +
        "the page now needs a code or a CAPTCHA.",
    );
  await page
    .locator(EMAIL_FIELD)
    .or(page.getByRole("textbox", { name: /email|username/i }))
    .first()
    .fill(email);
  await passwordBox.fill(password);
  await passwordBox.press("Enter");
  // A form that ignores Enter still has a submit button.
  if (
    !(await passwordBox.waitFor({ state: "hidden", timeout: 3_000 }).then(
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
    if (
      (await passwordBox.isVisible().catch(() => false)) ||
      (await page
        .getByText(/invalid|incorrect|wrong|not match/i)
        .first()
        .isVisible()
        .catch(() => false))
    )
      throw new Error(
        `Sign-in refused for ${email}. If pnpm e2e:accounts just made this account, the platform did ` +
          "not store its password: ask your ibl.ai operator to let the user API set passwords.",
      );
    const { origin, pathname } = new URL(page.url());
    throw new Error(
      origin === new URL(APP_HOST).origin
        ? `Signed in, but recruit stopped at ${pathname} instead of a platform page.`
        : `Sign-in did not return to ${APP_HOST} (stopped at ${origin}${pathname}): the platform must ` +
            "allow it as a sign-in return (/iblai-vibe-connect --origin adds it).",
    );
  }
  await page.waitForFunction(signedIn, undefined, { timeout: 30_000 });
  // The SDK makes one sign-in round trip a few seconds after a session's first load; a state saved after it makes no other.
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
  const home = page.getByRole("heading", { name: "Chief of Staff" });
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

for (const [account, prefix] of Object.entries(ACCOUNTS) as [Account, string][]) {
  setup(`sign in the ${account}`, async ({ page }) => {
    setup.setTimeout(180_000);
    const email = process.env[`${prefix}_USERNAME`] || "";
    const password = process.env[`${prefix}_PASSWORD`] || "";
    if (account === "admin" && !(email && password))
      throw new Error(
        "PLAYWRIGHT_USERNAME and PLAYWRIGHT_PASSWORD must be set in e2e/.env.development: run pnpm e2e:accounts",
      );
    // No stale session stands in for an account that is gone.
    fs.rmSync(stateOf(account), { force: true });
    setup.skip(
      !email || !password,
      `no ${account} account in e2e/.env.development: pnpm e2e:accounts ${account === "community" ? "says how to make it" : "makes it"}`,
    );
    await signIn(page, email, password);
    if (account === "admin") await walkFirstRun(page);
    await page.context().storageState({ path: stateOf(account) });
  });
}
