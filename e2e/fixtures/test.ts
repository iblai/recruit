import fs from "node:fs";
import path from "node:path";
import AxeBuilder from "@axe-core/playwright";
import {
  test as base,
  expect,
  type BrowserContext,
  type BrowserContextOptions,
  type Page,
} from "@playwright/test";

/** The accounts auth.setup.ts signs in, by their prefix in e2e/.env.development. */
export const ACCOUNTS = {
  admin: "PLAYWRIGHT",
  viewer: "PLAYWRIGHT_VIEWER",
  member: "PLAYWRIGHT_MEMBER",
  manager: "PLAYWRIGHT_MANAGER",
  inviter: "PLAYWRIGHT_INVITER",
  community: "PLAYWRIGHT_COMMUNITY",
};
export type Account = keyof typeof ACCOUNTS;

/** Where an account's signed-in state is saved. */
export const stateOf = (account: Account) => path.resolve(__dirname, "../.auth", `${account}.json`);

const APP = new URL(process.env.APP_HOST || "http://localhost:3000").origin;
const onApp = (page: Page) => !page.isClosed() && new URL(page.url()).origin === APP;
// Never a query in a failure: the sign-in return carries the session in it.
const bare = (url: string) => url.split(/[?#]/)[0];

// SDK defects that spec.md's Waiting table lists: skipped on those nodes only, and noted on the test.
const WAITING = [
  {
    rule: "label-content-name-mismatch",
    html: 'aria-label="More options"',
    row: "the SDK's profile button",
  },
  { rule: "color-contrast", html: "text-[#717985]", row: "the SDK's secondary grey" },
];

const waiting = (rule: string, html: string) =>
  WAITING.find((w) => w.rule === rule && html.includes(w.html));

/** WCAG 2.1 AA violations on the page as it stands, but for the SDK's listed waits. */
export async function audit(page: Page): Promise<string[]> {
  for (let attempt = 1; ; attempt++) {
    if (!onApp(page)) return [];
    try {
      // Entrances and transitions end first: axe would read a half-faded element's contrast.
      await page.evaluate(() =>
        Promise.race([
          Promise.all(
            document
              .getAnimations()
              .filter((a) => a.effect?.getTiming().iterations !== Infinity)
              .map((a) => a.finished.catch(() => {})),
          ),
          new Promise((done) => setTimeout(done, 2_000)),
        ]),
      );
      const { violations } = await new AxeBuilder({ page })
        .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"])
        .analyze();
      return violations.flatMap((v) =>
        v.nodes.flatMap((n) => {
          const known = waiting(v.id, n.html);
          if (!known)
            return [`axe ${v.id} on ${bare(page.url())} at ${n.target.join(" ")}: ${v.help}`];
          base.info().annotations.push({ type: "waiting", description: `${v.id}: ${known.row}` });
          return [];
        }),
      );
    } catch (error) {
      // The app moved on while axe ran (a redirect, a reload): check where it landed, once.
      if (attempt > 1 || !String(error).includes("Execution context was destroyed")) throw error;
      await page.waitForLoadState();
    }
  }
}

/**
 * A context's pages on recruit's origin: console and page errors as they come, axe wherever the
 * test leaves a page (goto, reload) and, through the returned check, where it ends.
 */
function watch(context: BrowserContext, allowed: RegExp[]) {
  const found: string[] = [];
  const attach = (page: Page) => {
    const report = (kind: string, said: string) => {
      if (onApp(page) && !allowed.some((re) => re.test(said)))
        found.push(`${kind} on ${bare(page.url())}: ${said}`);
    };
    page.on("console", (message) => {
      // A failed request names its address in the location, not the text.
      if (message.type() === "error")
        report("console error", `${message.text()} ${bare(message.location().url)}`);
    });
    page.on("pageerror", (error) => report("page error", error.message));
    const { goto, reload } = page;
    page.goto = async (...args) => {
      found.push(...(await audit(page)));
      return goto.apply(page, args);
    };
    page.reload = async (...args) => {
      found.push(...(await audit(page)));
      return reload.apply(page, args);
    };
  };
  context.pages().forEach(attach);
  context.on("page", attach);
  return async () => {
    for (const page of context.pages()) found.push(...(await audit(page)));
    return found;
  };
}

const CLEAN = "WCAG 2.1 AA violations, console errors and page errors";

/** Every journey's `test`: each page it visits passes axe and logs no error, or it fails. */
export const test = base.extend<{
  /** Console or page errors a test provokes on purpose, matched against the message and its source. */
  allowedConsoleErrors: RegExp[];
  /** A page signed in as another account, in a context of its own, checked like `page`. */
  pageAs: (account: Account, options?: BrowserContextOptions) => Promise<Page>;
}>({
  allowedConsoleErrors: [[], { option: true }],
  context: async ({ context, allowedConsoleErrors }, use, testInfo) => {
    const finish = watch(context, allowedConsoleErrors);
    await use(context);
    if (testInfo.status === "passed") expect(await finish(), CLEAN).toEqual([]);
  },
  pageAs: async ({ browser, allowedConsoleErrors }, use, testInfo) => {
    const opened: [BrowserContext, () => Promise<string[]>][] = [];
    await use(async (account, options) => {
      if (!fs.existsSync(stateOf(account)))
        throw new Error(
          `e2e/.auth/${account}.json is missing: pnpm e2e:accounts makes the account, then the setup project signs it in.`,
        );
      const context = await browser.newContext({ ...options, storageState: stateOf(account) });
      opened.push([context, watch(context, allowedConsoleErrors)]);
      return context.newPage();
    });
    const found: string[] = [];
    for (const [context, finish] of opened) {
      if (testInfo.status === "passed") found.push(...(await finish()));
      await context.close();
    }
    expect(found, CLEAN).toEqual([]);
  },
});

export { expect };
