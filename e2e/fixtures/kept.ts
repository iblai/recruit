import { expect, test, type Page } from "@playwright/test";
import { KEPT_MS } from "../../lib/iblai/kept";

/**
 * The server keeps a platform's answers to public reads a minute (constitution 3.1.0): a change to
 * the settings or a page shows once the answer kept before it expires, so a step that looks for a
 * change, or for what an earlier test put back, retries until it shows, for at most this long.
 */
export const KEPT_WAIT = KEPT_MS + 30_000;

const INTERVALS = [1_000, 2_000, 5_000];

/** Grows the test's time by the wait once a second try shows it is waiting. */
function waiting() {
  let tries = 0;
  return () => {
    if (tries++ === 1) test.info().setTimeout(test.info().timeout + KEPT_WAIT);
  };
}

/** Runs `step` until it passes. */
export async function untilShown(step: () => Promise<unknown>) {
  const tried = waiting();
  await expect(async () => {
    tried();
    await step();
  }).toPass({ timeout: KEPT_WAIT, intervals: INTERVALS });
}

/** Opens `url` until `shows` passes. */
export const openShowing = (page: Page, url: string, shows: () => Promise<unknown>) =>
  untilShown(async () => {
    await page.goto(url);
    await shows();
  });

/** `expect.poll` over a public read, until it gives the change. */
export function pollShowing<T>(read: () => Promise<T>) {
  const tried = waiting();
  return expect.poll(
    () => {
      tried();
      return read();
    },
    { timeout: KEPT_WAIT, intervals: INTERVALS },
  );
}
