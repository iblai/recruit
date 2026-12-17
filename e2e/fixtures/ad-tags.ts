import type { Page } from "@playwright/test";

/** Google's and Meta's tag scripts, and every host their tags report to (lib/recruit/ad-tags.ts). */
const SCRIPTS = /^https:\/\/(www\.googletagmanager\.com\/gtag\/js|connect\.facebook\.net\/)/;
const VENDORS =
  /^https:\/\/([a-z0-9-]+\.)*(googletagmanager|google-analytics|googleadservices|googlesyndication|doubleclick|google|facebook)\.(com|net)\//;

/** Made-up ids in the platform's formats, with an Ads label; they never leave the machine. */
export const fakeTags = (run: string) => ({
  googleTagId: `AW-E2E${run.toUpperCase()}`,
  googleAdsLabel: "E2E_lead",
  metaPixelId: `9${Date.now()}`,
});

/** Unsets every ad-tag setting. */
export const NO_TAGS = { googleTagId: null, googleAdsLabel: null, metaPixelId: null };

/**
 * Holds Google's and Meta's tags back in this page's context: their scripts are answered with
 * nothing, so no tag runs and nothing reaches Google or Meta, and every request for them is kept.
 * `failing` makes Google's script throw and Meta's fail to load instead (pub-32).
 */
export async function holdTags(page: Page, { failing = false } = {}) {
  const asked: string[] = [];
  await page.context().route(VENDORS, (route) => {
    const url = route.request().url();
    asked.push(url);
    if (!SCRIPTS.test(url)) return route.fulfill({ status: 204 });
    if (failing && url.includes("facebook")) return route.abort();
    return route.fulfill({
      contentType: "text/javascript",
      body: failing ? 'throw new Error("E2E tag failure");' : "",
    });
  });
  return {
    /** Every request for Google's or Meta's hosts so far. */
    asked,
    /** The tag scripts asked for so far. */
    scripts: () => asked.filter((url) => SCRIPTS.test(url)),
  };
}

/** What the page told its tags: the Google tag's dataLayer and the Meta Pixel's queue. */
export function told(page: Page) {
  return page.evaluate(() => {
    const w = window as unknown as {
      dataLayer?: ArrayLike<unknown>[];
      fbq?: { queue?: unknown[][] };
    };
    return {
      google: (w.dataLayer ?? []).map((call) => Array.from(call)),
      meta: w.fbq?.queue ?? [],
    };
  });
}

/** The leads the page reported: Google's generate_lead and conversions, and Meta's Lead. */
export async function leads(page: Page) {
  const { google, meta } = await told(page);
  return {
    google: google.filter(([kind, name]) => kind === "event" && name === "generate_lead").length,
    conversions: google
      .filter(([kind, name]) => kind === "event" && name === "conversion")
      .map(([, , params]) => params),
    meta: meta.filter(([kind, name]) => kind === "track" && name === "Lead").length,
  };
}

/** The quiet line at a page's foot. */
export const tagLine = (page: Page) => page.locator("footer");
