import { test as setup } from "@playwright/test";
import { SENDING, settingsOf } from "./fixtures/agents";
import { crmOf } from "./fixtures/crm";
import { landOnHome } from "./fixtures/session";
import { sessionOf, SIGN_IN_TIME } from "./fixtures/sign-in";

/** Recruit settings holding only what the journeys' own fixtures write, which a test stopped mid-way leaves. */
const LEFT_BEHIND: Record<string, (value: unknown) => boolean> = {
  outboxAgentId: (v) => v === SENDING.outboxAgentId,
  mailConnector: (v) => {
    const c = v as { id?: unknown; name?: unknown } | undefined;
    return c?.id === SENDING.mailConnector.id && c?.name === SENDING.mailConnector.name;
  },
  sendWindow: (v) => {
    const w = v as { start?: unknown; end?: unknown } | undefined;
    return w?.start === SENDING.sendWindow.start && w?.end === SENDING.sendWindow.end;
  },
  websiteOrigins: (v) =>
    Array.isArray(v) &&
    v.length > 0 &&
    // The sites the chat journey and rec-32 save: reserved names no school has.
    v.every((origin) =>
      /^https:\/\/[\w.-]+\.(e2e\.test|e2e-school\.example)$/.test(String(origin)),
    ),
};

setup("unset what a stopped run left in recruit's settings", async ({ browser }) => {
  // The run's first need of the admin may sign them in.
  setup.setTimeout(SIGN_IN_TIME + 90_000);
  const context = await browser.newContext({ storageState: await sessionOf(browser, "admin") });
  try {
    const page = await context.newPage();
    const crm = await crmOf(page, await landOnHome(page));
    const settings = (await settingsOf(crm)) as Record<string, unknown>;
    const left = Object.keys(LEFT_BEHIND).filter((key) => LEFT_BEHIND[key](settings[key]));
    if (left.length) await crm.settings(Object.fromEntries(left.map((key) => [key, null])));
  } finally {
    await context.close();
  }
});
