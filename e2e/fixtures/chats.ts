import { expect, type FrameLocator, type Page } from "@playwright/test";
import { APP_HOST, home, stamp, visit } from "./session";

/**
 * A live chat with one of recruit's agents, for the checkpoints that wait for the agent's own
 * reply (feature 006's `prm` and srch-09): the Chief of Staff on Home, and Recruit on its public
 * chat. Nothing here stands in for the model.
 */

/** The SDK's label on a reply's copy button, shown once the reply is whole. */
const REPLY_DONE = "Copy to Clipboard";

const composer = (page: Page) =>
  page.locator("#main-content").getByLabel("Ask anything", { exact: true });

/** The thread the chat holds with `agent`: the SDK's `session_id` map. */
const threadOf = (page: Page, platform: string, agent: string) =>
  page.evaluate(
    (key) =>
      (JSON.parse(localStorage.getItem("session_id") ?? "{}") as Record<string, string>)[key] ?? "",
    `${platform}:${agent}`,
  );

/** Home on a fresh thread with the Chief of Staff, its message box ready. */
export async function openChief(page: Page, platform: string, agent: string) {
  // A thread's history, when it lands, replaces whatever was sent before it: the SDK's getChats.
  const loaded = new Set<string>();
  const onHistory = (r: { url: () => string }) => {
    const { pathname, searchParams } = new URL(r.url());
    const id = /\/sessions\/([^/]+)\/$/.exec(pathname)?.[1];
    if (id && searchParams.has("page")) loaded.add(id);
  };
  page.on("response", onHistory);
  try {
    await visit(page, `${APP_HOST}${home(platform)}?new=${stamp()}`);
    // The address loses its marker once the thread is fresh.
    await page.waitForURL(
      (url) => url.pathname === home(platform) && !url.searchParams.has("new"),
      { timeout: 90_000 },
    );
    await expect
      .poll(async () => loaded.has(await threadOf(page, platform, agent)), { timeout: 60_000 })
      .toBe(true);
  } finally {
    page.off("response", onHistory);
  }
  await expect(composer(page)).toBeEnabled({ timeout: 90_000 });
}

/** Asks the Chief of Staff on Home; answers its whole reply. */
export async function askChief(page: Page, text: string) {
  const replies = page.getByTestId("ai-message-body");
  const before = await replies.count();
  await composer(page).fill(text);
  await composer(page).press("Enter");
  await expect(page.getByRole("button", { name: REPLY_DONE, exact: true }).nth(before)).toBeVisible(
    { timeout: 300_000 },
  );
  return (await replies.nth(before).innerText()).trim();
}

/** Asks Recruit in the chat in `scope`, a page or a page's frame; answers its whole reply. */
export async function askRecruit(scope: Page | FrameLocator, text: string) {
  const replies = scope.getByTestId("ai-message-body");
  const before = await replies.count();
  await scope.locator("#chat-input-textarea").fill(text);
  const send = scope.getByRole("button", { name: "Send message", exact: true });
  await expect(send).toBeEnabled({ timeout: 60_000 });
  await send.click();
  await expect.poll(() => replies.count(), { timeout: 120_000 }).toBeGreaterThan(before);
  await expect(scope.getByRole("button", { name: "Stop streaming", exact: true })).toHaveCount(0, {
    timeout: 120_000,
  });
  return (await replies.last().innerText()).trim();
}
