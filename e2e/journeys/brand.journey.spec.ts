/**
 * Journey 31 — Branding and ad tags (US21): Settings → Branding as an admin in Admin mode, and a
 * published page as a signed-out visitor deciding on the school's tags. Recruit's settings a test
 * changes are put back; pages and the prospects a sign-up files are `E2E`-named and swept. Google's
 * and Meta's scripts are held back at the network boundary: the journeys read what the page told
 * its tags, and nothing reaches Google or Meta.
 */
import type { Page } from "@playwright/test";
import { test, expect, allowConsole } from "../fixtures/test";
import { NO_TAGS, fakeTags, holdTags, leads, tagLine, told } from "../fixtures/ad-tags";
import { crmOf, sweep, type Crm } from "../fixtures/crm";
import { pollShowing } from "../fixtures/kept";
import { APP_HOST, home, landOnHome, stamp, visit } from "../fixtures/session";
import { STAFF_LOOKUPS, withoutChat } from "../fixtures/visitor";
import { choiceKey } from "../../lib/recruit/ad-tags";
import { readRecruitSettings } from "../../lib/recruit/org-settings";

const NO_BRANDING = { institutionName: null, logoUrl: null, accentColor: null, contactEmail: null };
const METADATA = /\/api\/core\/orgs\/[^/]+\/metadata\//;
const IMAGES = "https://images.e2e.test";
const SVG = '<svg xmlns="http://www.w3.org/2000/svg" width="8" height="8"/>';
const THANKS = "Thanks — we have your request";

const run = stamp();
let serial = 0;
const name = (what: string) => `E2E Brand ${what} ${run}-${++serial}`;
const visitor = (what: string) => ({
  first: "E2E",
  last: `${what} ${run}-${++serial}`,
  email: `e2e.brand.${what.toLowerCase()}.${run}.${serial}@example.edu`,
});

let crm: Crm;
let org: string;

const main = (page: Page) => page.locator("#main-content");
const toast = (page: Page, text: string) =>
  page.locator("[data-sonner-toast]").filter({ hasText: text });
const brandingTab = () => `${APP_HOST}${home(org)}/settings?tab=branding`;
const pub = (slug: string) => `${APP_HOST}/p/${encodeURIComponent(org)}/${slug}`;
const field = (page: Page, label: string) => main(page).getByLabel(label, { exact: true });
const ads = (page: Page) => main(page).getByRole("region", { name: "Ad measurement" });
const stored = async () => readRecruitSettings((await crm.publicSettings()).metadata);

/** Opens Settings › Branding and waits for its settings, which the platform may throttle. */
async function openBranding(page: Page) {
  await visit(page, brandingTab());
  await expect(main(page).getByRole("heading", { name: "Landing-page branding" })).toBeVisible({
    timeout: 60_000,
  });
}

/** The platform's own name as its pages show it: a generated one gives way to the key. */
async function platformName() {
  const own = (await crm.publicSettings()).platform_name?.trim();
  return own && !/^[0-9a-f]{20,}$/i.test(own) ? own : org;
}

/** Whether the page as the server now sends it carries `text`; no browser, so no tag loads. */
const serves = (page: Page, url: string, text: string) => async () =>
  (await (await page.request.get(url)).text()).includes(text);

/** Opens a public page and waits for its headline. */
async function open(page: Page, url: string) {
  await page.goto(url);
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible({ timeout: 60_000 });
}

/** Signs up on the open page and waits for the thank-you. */
async function signUp(page: Page, who: { first: string; last: string; email: string }) {
  const form = page.getByRole("form");
  await form.getByLabel("First name").fill(who.first);
  await form.getByLabel("Last name").fill(who.last);
  await form.getByLabel("Email").fill(who.email);
  await form.getByRole("button", { name: "Request information" }).click();
  await expect(page.getByText(THANKS)).toBeVisible({ timeout: 30_000 });
}

test.afterAll(async ({ browser }) => {
  await sweep(browser);
});

test.describe("Journey 31: Branding — Settings", () => {
  test.beforeEach(async ({ page }) => {
    org = await landOnHome(page);
    crm = await crmOf(page, org);
    await page.route(`${IMAGES}/**`, (route) =>
      route.fulfill({ contentType: "image/svg+xml", body: SVG }),
    );
  });

  test("brand-01: Branding offers “Landing-page branding”: Institution name (the platform’s name its placeholder), Logo URL (https), Accent color (a picker and a hex) and Admissions contact email, with a preview of the band and the button", async ({
    page,
  }) => {
    await crm.settings(NO_BRANDING);
    const own = await platformName();
    await openBranding(page);
    await expect(main(page).getByRole("tab", { name: "Branding", exact: true })).toHaveAttribute(
      "aria-selected",
      "true",
    );
    await expect(main(page).getByRole("heading", { name: "Landing-page branding" })).toBeVisible();
    await expect(field(page, "Institution name")).toHaveAttribute("placeholder", own);
    await expect(field(page, "Logo URL (https)")).toBeVisible();
    await expect(field(page, "Pick accent color")).toHaveAttribute("type", "color");
    await expect(field(page, "Accent color")).toBeVisible();
    await expect(field(page, "Admissions contact email")).toBeVisible();
    const preview = main(page).getByRole("region", { name: "Preview" });
    await expect(preview.getByText(own, { exact: true })).toBeVisible();
    await expect(preview.getByText("Admissions", { exact: true })).toBeVisible();
    const button = preview.getByText("Request information");
    await expect(button).toHaveCSS("background-color", "rgb(0, 88, 204)");
    // The preview follows what is typed, before anything is saved.
    await field(page, "Institution name").fill(`E2E Typed ${run}`);
    await field(page, "Accent color").fill("#7c3aed");
    await field(page, "Logo URL (https)").fill(`${IMAGES}/logo.svg`);
    await expect(preview.getByText(`E2E Typed ${run}`, { exact: true })).toBeVisible();
    await expect(button).toHaveCSS("background-color", "rgb(124, 58, 237)");
    await expect(preview.locator(`img[src="${IMAGES}/logo.svg"]`)).toBeVisible();
  });

  test("brand-02: Save branding refuses a non-hex accent, a logo not on https and an email that is not one, each under its field; otherwise “Branding saved”", async ({
    page,
  }) => {
    await crm.settings(NO_BRANDING);
    const save = main(page).getByRole("button", { name: "Save branding" });
    try {
      await openBranding(page);
      await field(page, "Accent color").fill("purple");
      await field(page, "Logo URL (https)").fill("http://images.e2e.test/logo.svg");
      await field(page, "Admissions contact email").fill("not an email");
      await save.click();
      for (const [label, says] of [
        ["Accent color", "Accent color must be a 6-digit hex value like #0058cc"],
        ["Logo URL (https)", "Logo must be an https URL"],
        ["Admissions contact email", "Admissions contact email must be an email address"],
      ]) {
        await expect(field(page, label)).toHaveAttribute("aria-invalid", "true");
        await expect(field(page, label)).toHaveAccessibleDescription(says);
      }
      expect(await stored()).not.toHaveProperty("accentColor");

      await field(page, "Institution name").fill(`E2E Brand ${run}`);
      await field(page, "Accent color").fill("#7c3aed");
      await field(page, "Logo URL (https)").fill(`${IMAGES}/logo.svg`);
      await field(page, "Admissions contact email").fill("admissions@e2e.example.edu");
      await save.click();
      await expect(toast(page, "Branding saved")).toBeVisible();
      await expect(main(page).getByText("Logo must be an https URL")).toHaveCount(0);
      expect(await stored()).toMatchObject({
        institutionName: `E2E Brand ${run}`,
        accentColor: "#7c3aed",
        logoUrl: `${IMAGES}/logo.svg`,
        contactEmail: "admissions@e2e.example.edu",
      });
    } finally {
      await crm.settings(NO_BRANDING);
    }
  });

  test.describe("a page in the admin's own browser", () => {
    // The SDK's staff lookups in the visitor chat, until its fix: see STAFF_LOOKUPS.
    test.use({ allowedConsoleErrors: allowConsole(...STAFF_LOOKUPS) });

    test("brand-03: with every field emptied, pages fall back to the platform’s name, logo and support email, and to blue", async ({
      page,
    }) => {
      await crm.settings({
        institutionName: `E2E Old ${run}`,
        accentColor: "#7c3aed",
        logoUrl: `${IMAGES}/old.svg`,
        contactEmail: "old@e2e.example.edu",
      });
      const it = await crm.page(name("Fallback"));
      try {
        await openBranding(page);
        for (const label of [
          "Institution name",
          "Logo URL (https)",
          "Accent color",
          "Admissions contact email",
        ])
          await field(page, label).fill("");
        await main(page).getByRole("button", { name: "Save branding" }).click();
        await expect(toast(page, "Branding saved")).toBeVisible();
        // An emptied field is unset on the platform, not saved empty.
        for (const key of ["institutionName", "logoUrl", "accentColor", "contactEmail"])
          expect(await stored()).not.toHaveProperty(key);

        const { metadata } = await crm.publicSettings();
        const text = (v: unknown) => (typeof v === "string" ? v.trim() : "");
        const logo = [metadata?.logo, metadata?.light_logo]
          .map(text)
          .find((v) => v.startsWith("https:"));
        const support = text(metadata?.support_email);
        await pollShowing(serves(page, pub(it.slug), `E2E Old ${run}`)).toBe(false);
        await open(page, pub(it.slug));
        const band = page.locator("header").first();
        await expect(band).toContainText(await platformName());
        if (logo) await expect(band.locator("img")).toHaveAttribute("src", logo);
        else await expect(band.locator("img")).toHaveCount(0);
        await expect(page.getByRole("button", { name: "Request information" })).toHaveCSS(
          "background-color",
          "rgb(0, 88, 204)",
        );
        const mail = page.locator("footer").getByRole("link", { name: /@/ });
        if (support) await expect(mail).toHaveAttribute("href", `mailto:${support}`);
        else await expect(mail).toHaveCount(0);
      } finally {
        await crm.settings(NO_BRANDING);
      }
    });
  });

  test("brand-04: Ad measurement offers Google tag ID, Google Ads conversion label and Meta Pixel ID with their hints, under what the tags do", async ({
    page,
  }) => {
    await openBranding(page);
    await expect(
      ads(page).getByText(
        "Landing pages can load these tags and report each sign-up as a conversion. Leave a field empty to load nothing.",
      ),
    ).toBeVisible();
    for (const [label, hint] of [
      ["Google tag ID", "Starts with G- or GT- (Analytics) or AW- (Ads)."],
      ["Google Ads conversion label", "Needs an AW- tag ID."],
      ["Meta Pixel ID", "Digits only."],
    ])
      await expect(ads(page).getByLabel(label, { exact: true })).toHaveAccessibleDescription(hint);
  });

  test("brand-05: a value that is not an id reads “That does not look like a valid ID.” under it, and Save tags is disabled", async ({
    page,
  }) => {
    await crm.settings(NO_TAGS);
    await openBranding(page);
    const save = ads(page).getByRole("button", { name: "Save tags" });
    await expect(save).toBeEnabled();
    for (const [label, bad] of [
      ["Google tag ID", "UA-1234567-1"],
      ["Google Ads conversion label", "a b"],
      ["Meta Pixel ID", "12ab"],
    ]) {
      const input = ads(page).getByLabel(label, { exact: true });
      await input.fill(bad);
      await expect(input).toHaveAccessibleDescription("That does not look like a valid ID.");
      await expect(input).toHaveAttribute("aria-invalid", "true");
      await expect(save).toBeDisabled();
      await input.fill("");
      await expect(save).toBeEnabled();
    }
  });

  test.describe("a refused write", () => {
    // The refusal is stood in for below; the platform's 403 and the SDK's log of it are expected.
    test.use({ allowedConsoleErrors: allowConsole(METADATA, /updateTenantMetadata/) });

    test("brand-06: Save tags confirms “Tags saved”, an emptied field stops that tag, and a failure reads “That didn’t save”", async ({
      page,
    }) => {
      const ids = fakeTags(run);
      const policy = async () => {
        const headers = (await page.request.get(pub(`e2e-policy-${run}`))).headers();
        return headers["content-security-policy"] ?? headers["content-security-policy-report-only"];
      };
      await crm.settings(NO_TAGS);
      try {
        await openBranding(page);
        const save = ads(page).getByRole("button", { name: "Save tags" });
        await ads(page).getByLabel("Google tag ID", { exact: true }).fill(ids.googleTagId);
        await ads(page).getByLabel("Meta Pixel ID", { exact: true }).fill(ids.metaPixelId);
        await save.click();
        await expect(toast(page, "Tags saved")).toBeVisible();
        expect(await stored()).toMatchObject({
          googleTagId: ids.googleTagId,
          metaPixelId: ids.metaPixelId,
        });
        await pollShowing(policy).toContain("https://www.facebook.com");

        // Emptied, the Pixel is unset, and pages no longer let it load.
        await ads(page).getByLabel("Meta Pixel ID", { exact: true }).fill("");
        await save.click();
        await expect.poll(async () => (await stored()).metaPixelId).toBeUndefined();
        expect((await stored()).googleTagId).toBe(ids.googleTagId);
        await pollShowing(policy).not.toContain("https://www.facebook.com");
        expect(await policy()).toContain("https://*.googletagmanager.com");

        await page.route(METADATA, (route) =>
          route.request().method() === "PUT"
            ? route.fulfill({ status: 403, json: { detail: "E2E refusal" } })
            : route.continue(),
        );
        await ads(page).getByLabel("Google tag ID", { exact: true }).fill("G-E2EREFUSED");
        await save.click();
        await expect(toast(page, "That didn’t save")).toBeVisible();
        // What the admin typed stays, and nothing changed on the platform.
        await expect(ads(page).getByLabel("Google tag ID", { exact: true })).toHaveValue(
          "G-E2EREFUSED",
        );
        expect((await stored()).googleTagId).toBe(ids.googleTagId);
      } finally {
        await crm.settings(NO_TAGS);
      }
    });
  });

  test("brand-08: Settings reads “The Chief of Staff, funnels, sources and branding of this platform”", async ({
    page,
  }) => {
    await openBranding(page);
    await expect(
      main(page).getByText("The Chief of Staff, funnels, sources and branding of this platform"),
    ).toBeVisible();
  });
});

test.describe("Journey 31: Branding — a visitor and the tags", () => {
  // The visitor holds no session.
  test.use({ storageState: { cookies: [], origins: [] } });

  test.beforeEach(async ({ page, pageAs }) => {
    // The tags are this journey's; the chat in the page's frame is the chat journey's.
    await withoutChat(page);
    const admin = await pageAs("admin");
    org = await landOnHome(admin);
    crm = await crmOf(admin, org);
  });

  test("brand-07: a conversion label without an AW- tag reports no conversion", async ({
    page,
  }) => {
    const held = await holdTags(page);
    const it = await crm.page(name("Label"));
    const googleTagId = `G-E2E${run.toUpperCase()}`;
    await crm.settings({ ...NO_TAGS, googleTagId, googleAdsLabel: "E2E_lead" });
    try {
      await pollShowing(serves(page, pub(it.slug), googleTagId)).toBe(true);
      await open(page, pub(it.slug));
      await tagLine(page).getByRole("button", { name: "Allow", exact: true }).click();
      await signUp(page, visitor("Label"));
      expect(await leads(page)).toEqual({ google: 1, conversions: [], meta: 0 });
      expect(held.scripts()).toEqual([
        `https://www.googletagmanager.com/gtag/js?id=${encodeURIComponent(googleTagId)}`,
      ]);
    } finally {
      await crm.settings(NO_TAGS);
    }
  });

  test("brand-09: with a Google tag or a Meta Pixel set, no tag loads until the visitor chooses Allow in the quiet line at the foot; the choice is kept on the device, and No thanks loads nothing", async ({
    page,
  }) => {
    const held = await holdTags(page);
    const it = await crm.page(name("Consent"));
    const ids = fakeTags(run);
    await crm.settings({
      ...NO_TAGS,
      googleTagId: ids.googleTagId,
      metaPixelId: ids.metaPixelId,
      institutionName: `E2E Consent ${run}`,
    });
    const line = tagLine(page);
    const allow = line.getByRole("button", { name: "Allow", exact: true });
    try {
      await pollShowing(serves(page, pub(it.slug), `E2E Consent ${run}`)).toBe(true);
      await open(page, pub(it.slug));
      await expect(line).toContainText(
        `This page can measure sign-ups for E2E Consent ${run}’s ads. Allow · No thanks`,
      );
      expect(held.asked).toEqual([]);
      expect(await told(page)).toEqual({ google: [], meta: [] });

      // No thanks loads nothing, then or on the next visit.
      await line.getByRole("button", { name: "No thanks", exact: true }).click();
      await expect(allow).toHaveCount(0);
      await expect(line).not.toContainText("measure sign-ups");
      await open(page, pub(it.slug));
      await page.waitForLoadState("networkidle");
      await expect(line).not.toContainText("measure sign-ups");
      expect(held.asked).toEqual([]);
      expect(await told(page)).toEqual({ google: [], meta: [] });

      // Allow loads both, and is kept too.
      await page.evaluate((key) => localStorage.removeItem(key), choiceKey(org));
      await open(page, pub(it.slug));
      await allow.click();
      await expect.poll(() => held.scripts().length).toBe(2);
      await open(page, pub(it.slug));
      await expect(line).toContainText("This page uses Google and Meta tags to measure sign-ups.");
      await expect(line.getByRole("button")).toHaveCount(0);
      await expect.poll(() => held.scripts().length).toBe(4);
    } finally {
      await crm.settings({ ...NO_TAGS, institutionName: null });
    }
  });
});
