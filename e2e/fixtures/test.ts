import AxeBuilder from "@axe-core/playwright";
import {
  test as base,
  expect,
  type BrowserContext,
  type BrowserContextOptions,
  type Page,
} from "@playwright/test";
import { asked, sessionOf, SIGN_IN_TIME, type Account } from "./sign-in";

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
  {
    rule: "color-contrast",
    html: 'data-testid="billing-auto-recharge-status"',
    row: "the SDK's auto-recharge chip",
  },
  {
    rule: "aria-allowed-attr",
    html: 'data-testid="alerts-template-card',
    row: "the SDK's notification template cards",
  },
  { rule: "aria-allowed-attr", html: 'aria-autocomplete="list"', row: "the SDK's agent picker" },
  {
    rule: "label-content-name-mismatch",
    html: 'aria-label="View profile for ',
    row: "the SDK's profile links in Users",
  },
  {
    rule: "aria-prohibited-attr",
    html: 'data-testid="notification-tabs"',
    row: "the SDK's notification tabs",
  },
  {
    rule: "label-content-name-mismatch",
    html: 'data-testid="notification-button-',
    row: "the SDK's notification list",
  },
  {
    rule: "label-content-name-mismatch",
    html: 'data-testid="mark-all-read-button"',
    row: "the SDK's notification list",
  },
  { rule: "color-contrast", html: "<span>Thought</span>", row: "the SDK's reasoning toggle" },
  // Radix's ids: recruit's own tabs (Base UI) never carry them.
  {
    rule: "aria-valid-attr-value",
    html: 'aria-controls="radix-',
    row: "the SDK's prompt gallery tabs",
  },
  { rule: "color-contrast", html: "text-[#898989]", row: "the SDK's task run greys" },
  {
    rule: "color-contrast",
    html: "mt-0.5 truncate text-sm leading-[22px] text-gray-500",
    row: "the SDK's task run greys",
  },
  {
    rule: "nested-interactive",
    html: "cursor-pointer items-start gap-3 border-b border-[#e5e5e5] p-4",
    row: "the SDK's activity rows",
  },
  // Radix's mark: recruit's own overlays (Base UI) mark the page `data-base-ui-inert`.
  {
    rule: "aria-hidden-focus",
    html: 'data-aria-hidden="true"',
    row: "the SDK's menus hiding the page",
  },
  // Radix's menu mark, its name cut to 20 characters by axe: recruit's own menus (Base UI) never carry it.
  {
    rule: "aria-required-children",
    html: "data-radix-menu-cont",
    row: "the SDK's bell and credit menus",
  },
  {
    rule: "color-contrast",
    html: "truncate text-[11px] font-normal text-gray-400",
    row: "the SDK's onboarding agent summary",
  },
];

const waiting = (rule: string, html: string) =>
  WAITING.find((w) => w.rule === rule && html.includes(w.html));

/** `run` in the page and in each of its frames; a frame that leaves or never loads answers nothing. */
const inFrames = <T>(page: Page, run: () => T | Promise<T>) =>
  Promise.all(
    page
      .frames()
      .map((f) =>
        f === page.mainFrame()
          ? f.evaluate(run)
          : Promise.race([
              f.evaluate(run),
              new Promise<undefined>((gone) => setTimeout(gone, 3_000)),
            ]).catch(() => undefined),
      ),
  );

/** WCAG 2.1 AA violations on the page as it stands, but for the SDK's listed waits. */
export async function audit(page: Page): Promise<string[]> {
  for (let attempt = 1, reads = 1; ;) {
    if (!onApp(page)) return [];
    try {
      // Entrances and transitions end first, in every frame axe reads, those that start meanwhile
      // too (a tooltip on returned focus): axe would read a half-faded element's contrast.
      await inFrames(page, async () => {
        const until = Date.now() + 2_000;
        const running = () =>
          document
            .getAnimations()
            .filter(
              (a) => a.playState === "running" && a.effect?.getTiming().iterations !== Infinity,
            );
        for (let now = running(); now.length && Date.now() < until; now = running())
          await Promise.race([
            Promise.all(now.map((a) => a.finished.catch(() => {}))),
            new Promise((done) => setTimeout(done, until - Date.now())),
          ]);
      });
      // What starts moving while axe reads is marked, and asked for after.
      await inFrames(page, () => {
        const seen = window as unknown as { auditMoved?: boolean };
        seen.auditMoved = false;
        const mark = () => {
          seen.auditMoved = true;
        };
        document.addEventListener("transitionrun", mark, { capture: true, once: true });
        document.addEventListener("animationstart", mark, { capture: true, once: true });
      });
      const { violations } = await new AxeBuilder({ page })
        .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"])
        .analyze();
      const found = violations.flatMap((v) =>
        v.nodes.flatMap((n) => {
          const known = waiting(v.id, n.html);
          if (!known)
            return [
              `axe ${v.id} on ${bare(page.url())} at ${n.target.join(" ")}: ${v.help} — ${n.html.slice(0, 200)}`,
            ];
          base.info().annotations.push({ type: "waiting", description: `${v.id}: ${known.row}` });
          return [];
        }),
      );
      const moved = await inFrames(
        page,
        () => (window as unknown as { auditMoved?: boolean }).auditMoved,
      );
      // A contrast read while something moved is read again once it is still: twice at most, and
      // the last read stands.
      if (
        moved.some(Boolean) &&
        reads < 3 &&
        found.some((f) => f.startsWith("axe color-contrast"))
      ) {
        reads++;
        continue;
      }
      return found;
    } catch (error) {
      // The app moved on while axe ran (a redirect, a reload): check where it landed, once.
      if (attempt > 1 || !String(error).includes("Execution context was destroyed")) throw error;
      attempt++;
      await page.waitForLoadState();
    }
  }
}

// The platform's per-user throttle under one fast user, not the app's error: the app asks again after
// the named wait, and a call still refused fails the test's own assertions (as in the CRM's suite).
const THROTTLED = /Failed to load resource: the server responded with a status of 429\b/;
// The host's network interfaces changing under Chrome (containers starting): never recruit's or the platform's.
const HOST_NETWORK = /Failed to load resource: net::ERR_NETWORK_CHANGED\b/;

// SDK requests that spec.md's Waiting table lists: the SDK's alerts list user groups a member may not read.
const WAITING_CONSOLE = [
  /status of 403 .*\/api\/core\/user-groups\//,
  /\[data-layer\] API error: service=DM, fn=coreUserGroupsList\b/,
  // In a shell, the SDK asks for the OS's local-model and computer-use commands, which recruit's lacks.
  /\[ModelDownload\] Failed to (check Model Manager status|read system memory)\b/,
  /\[useCuaDriver\] Failed to check status\b/,
];
const STANDING = [THROTTLED, HOST_NETWORK, ...WAITING_CONSOLE];

/** A console error any page may log, for a test that gathers a browser's errors itself. */
export const standing = (said: string) => STANDING.some((re) => re.test(said));

/**
 * A context's pages on recruit's origin: console and page errors as they come, axe wherever the
 * test leaves a page (goto, reload) and, through the returned check, where it ends.
 */
function watch(context: BrowserContext, contextAllowed: RegExp[]) {
  if (!Array.isArray(contextAllowed))
    throw new Error("allowedConsoleErrors arrived as one RegExp: pass several with allowConsole()");
  const allowed = [...STANDING, ...contextAllowed];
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

/**
 * For `test.use({ allowedConsoleErrors: allowConsole(a, b) })`: Playwright reads `[a, b]` as a
 * fixture's `[value, options]` (a RegExp is an object), keeping only `a`.
 */
export const allowConsole = (...patterns: RegExp[]): [RegExp[], { scope: "test" }] => [
  patterns,
  { scope: "test" },
];

const CLEAN = "WCAG 2.1 AA violations, console errors and page errors";

/** Drops the test's routes once it is over: a read still in a handler when the context closes would fail it. */
async function quiet(context: BrowserContext) {
  await context.unrouteAll({ behavior: "ignoreErrors" });
  for (const page of context.pages()) await page.unrouteAll({ behavior: "ignoreErrors" });
}

/** Every journey's `test`: each page it visits passes axe and logs no error, or it fails. */
export const test = base.extend<
  {
    /** Console or page errors a test provokes on purpose, matched against the message and its source. */
    allowedConsoleErrors: RegExp[];
    /** A page signed in as another account, in a context of its own, checked like `page`. */
    pageAs: (account: Account, options?: BrowserContextOptions) => Promise<Page>;
  },
  {
    /** The admin's state file, signed in only when a test of this worker first opens a page as them. */
    adminSession: string;
  }
>({
  adminSession: [
    async ({ browser }, use) => use(await sessionOf(browser, "admin")),
    { scope: "worker", timeout: SIGN_IN_TIME },
  ],
  // The admin's, unless a test opens its pages signed out.
  storageState: ({ adminSession }, use) => use(adminSession),
  allowedConsoleErrors: [[], { option: true }],
  context: async ({ context, allowedConsoleErrors }, use, testInfo) => {
    const finish = watch(context, allowedConsoleErrors);
    await use(context);
    const found = testInfo.status === "passed" ? await finish() : [];
    await quiet(context);
    expect(found, CLEAN).toEqual([]);
  },
  pageAs: async ({ browser, allowedConsoleErrors }, use, testInfo) => {
    const opened: [BrowserContext, () => Promise<string[]>][] = [];
    await use(async (account, options) => {
      if (!asked(account)) testInfo.setTimeout(testInfo.timeout + SIGN_IN_TIME);
      const storageState = await sessionOf(browser, account);
      const context = await browser.newContext({ ...options, storageState });
      opened.push([context, watch(context, allowedConsoleErrors)]);
      return context.newPage();
    });
    const found: string[] = [];
    for (const [context, finish] of opened) {
      if (testInfo.status === "passed") found.push(...(await finish()));
      await quiet(context);
      await context.close();
    }
    expect(found, CLEAN).toEqual([]);
  },
});

export { expect };
