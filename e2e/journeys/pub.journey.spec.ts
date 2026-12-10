/**
 * Journey 8 — Public pages (US6): a published landing page as a signed-out visitor gets it from
 * recruit's server, its form posting to the platform from the browser, the states of a page that
 * is not there, its link preview, and the community platform's sample. Pages, funnels and the
 * prospects a submission files are seeded or read through the platform as the admin, `E2E`-named
 * and swept after the run; recruit's settings a test sets are put back. The browser's own answers
 * from the platform (a throttle, a failure, no connection) are stood in for at the network boundary.
 */
import type { Locator, Page } from "@playwright/test";
import { test, expect, allowConsole } from "../fixtures/test";
import { NO_TAGS, fakeTags, holdTags, leads, tagLine, told } from "../fixtures/ad-tags";
import { change } from "../fixtures/agents";
import { crmOf, sweep, type Crm } from "../fixtures/crm";
import { openShowing, pollShowing, untilShown } from "../fixtures/kept";
import { APP_HOST, APP_URL, MAIN, landOnHome, stamp } from "../fixtures/session";
import { STAFF_LOOKUPS, withoutChat } from "../fixtures/visitor";
import type {
  Activity,
  Deal,
  Paginated,
  Person,
  Pipeline,
  PipelineStage,
  WebForm,
  WebFormSubmission,
} from "../../lib/crm/types";
import { choiceKey } from "../../lib/recruit/ad-tags";
import { newLandingPage, toWebForm, type FormField } from "../../lib/recruit/landing-pages";

// The visitor holds no session.
test.use({ storageState: { cookies: [], origins: [] } });

const SUBMIT = /\/api\/crm\/orgs\/[^/]+\/web-forms\/[^/]+\/submissions\//;
const IMAGES = "https://images.e2e.test";
const SVG = '<svg xmlns="http://www.w3.org/2000/svg" width="8" height="8"/>';

const pub = (org: string, slug: string, query = "") =>
  `${APP_HOST}/p/${encodeURIComponent(org)}/${slug}${query}`;
const form = (page: Page) => page.getByRole("form");
const send = (page: Page, label = "Request information") =>
  form(page).getByRole("button", { name: label });

const run = stamp();
let serial = 0;
const name = (what: string) => `E2E Page ${what} ${run}-${++serial}`;

let crm: Crm;
let org: string;

test.beforeEach(async ({ page, pageAs }) => {
  const admin = await pageAs("admin");
  org = await landOnHome(admin);
  crm = await crmOf(admin, org);
  // Images a page names load from a stand-in host.
  await page.route(`${IMAGES}/**`, (route) =>
    route.fulfill({ contentType: "image/svg+xml", body: SVG }),
  );
});

test.afterAll(async ({ browser }) => {
  await sweep(browser);
});

/** Opens a public page and waits for its headline. */
async function open(page: Page, url: string) {
  await page.goto(url);
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible({ timeout: 60_000 });
}

/** A visitor's answers to the standard questions. */
async function answer(page: Page, who: { first?: string; last?: string; email?: string }) {
  if (who.first !== undefined) await form(page).getByLabel("First name").fill(who.first);
  if (who.last !== undefined) await form(page).getByLabel("Last name").fill(who.last);
  if (who.email !== undefined) await form(page).getByLabel("Email").fill(who.email);
}

const visitor = (what: string) => ({
  first: "E2E",
  last: `${what} ${run}-${++serial}`,
  // One word in the address: the platform refuses a space (pub-32's "Failing tag").
  email: `e2e.${what.toLowerCase().replace(/\W+/g, "-")}.${run}.${serial}@example.edu`,
});

const submissions = async (slug: string) =>
  (
    await crm.call<Paginated<WebFormSubmission>>(
      "GET",
      `/web-forms/${slug}/submissions/?page_size=20`,
    )
  ).results;

test.describe("Journey 8: Public pages — the page", () => {
  test("pub-01: a published page shows, with no sign-in, the institution’s band, the headline and subheadline, the hero, paragraphs, highlights, program and term, and the form", async ({
    page,
  }) => {
    const it = await crm.page(name("Visit"), {
      headline: "See where you would learn",
      subheadline: "Tour the campus with us.",
      heroImageUrl: `${IMAGES}/hero.svg`,
      body: ["First paragraph."],
      highlights: ["Meet the faculty"],
      program: "B.S. Nursing",
      term: "Fall 2027",
    });
    await crm.settings({
      institutionName: `E2E Institution ${run}`,
      logoUrl: `${IMAGES}/logo.svg`,
    });
    try {
      const band = page.locator("header").first();
      await openShowing(page, pub(org, it.slug), () =>
        expect(band.getByText(`E2E Institution ${run}`)).toBeVisible({ timeout: 15_000 }),
      );
      await expect(band.getByText("Admissions", { exact: true })).toBeVisible();
      await expect(band.locator(`img[src="${IMAGES}/logo.svg"]`)).toBeVisible();
      await expect(
        page.getByRole("heading", { level: 1, name: "See where you would learn" }),
      ).toBeVisible();
      await expect(page.getByText("Tour the campus with us.")).toBeVisible();
      await expect(page.locator(`main img[src="${IMAGES}/hero.svg"]`)).toBeVisible();
      await expect(page.getByText("First paragraph.")).toBeVisible();
      await expect(
        page.getByRole("listitem").filter({ hasText: "Meet the faculty" }),
      ).toBeVisible();
      await expect(page.getByText("B.S. Nursing", { exact: true })).toBeVisible();
      // The term select offers the same words; the chip is the one span.
      await expect(page.locator("span").filter({ hasText: /^Fall 2027$/ })).toBeVisible();
      await expect(send(page)).toBeVisible();
    } finally {
      await crm.settings({ institutionName: null, logoUrl: null });
    }
  });

  test("pub-02: on a phone everything stacks with the form last; on a large screen the form sits on the right and stays in view", async ({
    page,
  }) => {
    const it = await crm.page(name("Layout"), { highlights: ["One", "Two"] });
    await page.setViewportSize({ width: 390, height: 844 });
    await open(page, pub(org, it.slug));
    const content = page.getByRole("listitem").filter({ hasText: "Two" });
    const box = async (l: Locator) => (await l.boundingBox())!;
    expect((await box(form(page))).y).toBeGreaterThan((await box(content)).y);
    await page.setViewportSize({ width: 1440, height: 900 });
    await expect
      .poll(async () => (await box(form(page))).x)
      .toBeGreaterThan((await box(page.getByRole("heading", { level: 1 }))).x + 300);
    expect(
      await form(page)
        .locator("..")
        .evaluate((el) => getComputedStyle(el).position),
    ).toBe("sticky");
  });

  test("pub-03: an unknown address, a draft or another app’s form reads “This page is not available”, hinting at nothing", async ({
    page,
  }) => {
    const notice = async (url: string) => {
      await open(page, url);
      await expect(
        page.getByRole("heading", { level: 1, name: "This page is not available" }),
      ).toBeVisible();
      await expect(
        page.getByText(
          "The link may be out of date or the page has not been published yet. Please contact the admissions office directly.",
        ),
      ).toBeVisible();
      await expect(page.getByRole("form")).toHaveCount(0);
    };
    await notice(pub(org, `e2e-no-such-page-${run}`));
    await notice(pub(`e2e-no-such-platform-${run}`, "anything"));
    const draft = await crm.page(name("Hidden"), { published: false });
    await notice(pub(org, draft.slug));
    // The CRM app's own page at an address recruit doesn't hold.
    const title = name("Other app");
    const other = await crm.call<WebForm>(
      "POST",
      "/web-forms/",
      toWebForm(
        newLandingPage({
          title,
          slug: `${draft.slug}-crm`,
          published: true,
          createApplication: false,
          sourceCode: "",
        }),
      ),
      null,
    );
    try {
      await notice(pub(org, other.slug));
    } finally {
      await crm.call("DELETE", `/web-forms/${other.slug}/`, undefined, null);
    }
  });

  test.fixme("pub-04: a platform that fails or throttles, with no answer kept from the last minute, reads “This page can’t load right now. Please try again in a few minutes.”, and no older copy is served", async () => {
    // The public read runs on recruit's server, where a journey can't make a healthy platform
    // fail; lib/recruit/public-page.ts's unit tests prove the state.
  });

  test("pub-05: each question shows its label, a red * when required, its help and placeholder; dropdowns start at the placeholder or “Choose…”; Paragraph, Checkbox, School and Program take the full width", async ({
    page,
  }) => {
    const fields: FormField[] = [
      { key: "first_name", label: "First name", type: "text", required: true, mapTo: "first_name" },
      { key: "email", label: "Email", type: "email", mapTo: "email", help: "We never share it." },
      { key: "year", label: "Year", type: "select", options: ["2027", "2028"] },
      {
        key: "term",
        label: "Term",
        type: "select",
        options: ["Fall"],
        placeholder: "Pick a term",
        mapTo: "term",
      },
      {
        key: "school",
        label: "School",
        type: "text",
        mapTo: "school",
        placeholder: "Lincoln High",
      },
      { key: "program", label: "Program", type: "text", mapTo: "program" },
      { key: "message", label: "Message", type: "textarea", mapTo: "message" },
      { key: "visit", label: "I would like a visit", type: "checkbox" },
    ];
    const it = await crm.page(name("Questions"), { fields });
    await page.setViewportSize({ width: 1440, height: 900 });
    await open(page, pub(org, it.slug));
    await expect(form(page).locator("label", { hasText: "First name" })).toContainText("*");
    await expect(form(page).locator("label", { hasText: /^Email$/ })).not.toContainText("*");
    await expect(form(page).getByText("We never share it.")).toBeVisible();
    await expect(form(page).getByLabel("School")).toHaveAttribute("placeholder", "Lincoln High");
    await expect(form(page).getByLabel("Year").locator("option").first()).toHaveText("Choose…");
    await expect(form(page).getByLabel("Term").locator("option").first()).toHaveText("Pick a term");
    const width = async (label: string) =>
      (await form(page).getByLabel(label).boundingBox())!.width;
    const half = await width("First name");
    for (const label of ["School", "Program", "Message"])
      expect(await width(label)).toBeGreaterThan(half * 1.8);
    const visit = (await form(page)
      .locator("label", { hasText: "I would like a visit" })
      .boundingBox())!;
    expect(visit.width).toBeGreaterThan(half * 1.8);
  });

  test("pub-06: on a phone, phone questions open the phone pad, numbers the decimal pad, and name, email, phone, city, state and country offer autofill", async ({
    page,
  }) => {
    const fields: FormField[] = [
      { key: "first_name", label: "First name", type: "text", mapTo: "first_name" },
      { key: "last_name", label: "Last name", type: "text", mapTo: "last_name" },
      { key: "email", label: "Email", type: "email", mapTo: "email" },
      { key: "phone", label: "Mobile phone", type: "tel", mapTo: "phone" },
      { key: "gpa", label: "GPA", type: "number" },
      { key: "city", label: "City", type: "text", mapTo: "city" },
      { key: "state", label: "State", type: "text", mapTo: "state" },
      { key: "country", label: "Country", type: "text", mapTo: "country" },
    ];
    const it = await crm.page(name("Phone"), { fields });
    await page.setViewportSize({ width: 390, height: 844 });
    await open(page, pub(org, it.slug));
    const field = (label: string) => form(page).getByLabel(label, { exact: true });
    await expect(field("Mobile phone")).toHaveAttribute("type", "tel");
    await expect(field("Mobile phone")).toHaveAttribute("inputmode", "tel");
    await expect(field("GPA")).toHaveAttribute("inputmode", "decimal");
    for (const [label, autofill] of [
      ["First name", "given-name"],
      ["Last name", "family-name"],
      ["Email", "email"],
      ["Mobile phone", "tel"],
      ["City", "address-level2"],
      ["State", "address-level1"],
      ["Country", "country-name"],
    ])
      await expect(field(label)).toHaveAttribute("autocomplete", autofill);
  });

  test("pub-18: under the button, the texts sentence shows only on a form that asks for a phone or SMS consent", async ({
    page,
  }) => {
    const privacy = "We use what you share only to contact you about admissions.";
    const texts = "Message and data rates may apply to texts; reply STOP to opt out.";
    const standard = await crm.page(name("Texts"));
    await open(page, pub(org, standard.slug));
    await expect(form(page).getByText(`${privacy} ${texts}`)).toBeVisible();
    const plain = await crm.page(name("No texts"), {
      fields: [
        { key: "first_name", label: "First name", type: "text", mapTo: "first_name" },
        { key: "email", label: "Email", type: "email", mapTo: "email" },
      ],
    });
    await open(page, pub(org, plain.slug));
    await expect(form(page).getByText(privacy, { exact: true })).toBeVisible();
    await expect(page.getByText(texts)).toHaveCount(0);
  });

  test("pub-19: the footer shows the institution’s name, the admissions email as a mail link, and “Powered by ibl.ai”", async ({
    page,
  }) => {
    const it = await crm.page(name("Footer"));
    await crm.settings({
      institutionName: `E2E Footer ${run}`,
      contactEmail: "admissions@e2e.example.edu",
    });
    try {
      const footer = page.locator("footer");
      await openShowing(page, pub(org, it.slug), () =>
        expect(footer).toContainText(`E2E Footer ${run}`, { timeout: 15_000 }),
      );
      await expect(
        footer.getByRole("link", { name: "admissions@e2e.example.edu" }),
      ).toHaveAttribute("href", "mailto:admissions@e2e.example.edu");
      await expect(footer).toContainText("Powered by ibl.ai");
      await expect(footer.getByRole("link", { name: "ibl.ai" })).toHaveAttribute(
        "href",
        "https://ibl.ai",
      );
    } finally {
      await crm.settings({ institutionName: null, contactEmail: null });
    }
  });

  test("pub-21: the band and buttons take the Branding accent, blue when unset or invalid, and the name and logo fall back to the platform’s", async ({
    page,
  }) => {
    const it = await crm.page(name("Brand"));
    const band = page.locator("header").first();
    const button = send(page);
    const own = (await crm.publicSettings()).platform_name?.trim();
    // Unset first: each step then differs from the one before it, so its own answer shows.
    try {
      await crm.settings({ accentColor: null });
      await openShowing(page, pub(org, it.slug), async () => {
        await expect(band).toContainText(own && !/^[0-9a-f]{20,}$/i.test(own) ? own : org, {
          timeout: 15_000,
        });
        await expect(button).toHaveCSS("background-color", "rgb(0, 88, 204)");
      });
      await crm.settings({ accentColor: "#7c3aed" });
      await openShowing(page, pub(org, it.slug), () =>
        expect(button).toHaveCSS("background-color", "rgb(124, 58, 237)", { timeout: 15_000 }),
      );
      await expect(band).toHaveCSS("background-image", /rgb\(124, 58, 237\)/);
      await crm.settings({ accentColor: "purple" });
      await openShowing(page, pub(org, it.slug), () =>
        expect(button).toHaveCSS("background-color", "rgb(0, 88, 204)", { timeout: 15_000 }),
      );
    } finally {
      await crm.settings({ accentColor: null });
    }
  });

  test("pub-22: a shared link’s preview card shows the headline, subheadline and hero, and the tab reads “<title> · <institution>”", async ({
    page,
  }) => {
    const it = await crm.page(name("Preview"), {
      headline: "Find your place here.",
      subheadline: "A counselor will be in touch.",
      heroImageUrl: `${IMAGES}/card.svg`,
    });
    await crm.settings({ institutionName: `E2E Card ${run}` });
    try {
      await openShowing(page, pub(org, it.slug), () =>
        expect(page).toHaveTitle(`${it.name} · E2E Card ${run}`, { timeout: 15_000 }),
      );
      const meta = (property: string) => page.locator(`meta[property="${property}"]`);
      await expect(meta("og:title")).toHaveAttribute("content", "Find your place here.");
      await expect(meta("og:description")).toHaveAttribute(
        "content",
        "A counselor will be in touch.",
      );
      await expect(meta("og:image")).toHaveAttribute("content", `${IMAGES}/card.svg`);
    } finally {
      await crm.settings({ institutionName: null });
    }
  });

  test("pub-23: an unavailable page’s tab reads “Page not available” and search engines are told not to index it", async ({
    page,
  }) => {
    await open(page, pub(org, `e2e-no-such-page-${run}`));
    await expect(page).toHaveTitle("Page not available");
    await expect(page.locator('meta[name="robots"]')).toHaveAttribute("content", /noindex/);
  });

  test.describe("events (US18)", () => {
    // The visitor's own zone, which an event never takes.
    test.use({ timezoneId: "America/Los_Angeles" });

    // Saturday, March 16, 2030, 10:00 in Tokyo.
    const event = { startsAt: "2030-03-16T01:00:00.000Z", timeZone: "Asia/Tokyo" };
    const closed = "Sign-ups for this event have closed.";

    test("pub-24: an event page shows its date and time in the event’s own time zone (“Saturday, March 16 · 10:00 AM – 1:00 PM”) with the place below", async ({
      page,
    }) => {
      const it = await crm.page(name("Event"), {
        event: { ...event, endsAt: "2030-03-16T04:00:00.000Z", place: "Simulation Lab" },
      });
      await open(page, pub(org, it.slug));
      const when = page.getByText("Saturday, March 16 · 10:00 AM – 1:00 PM", { exact: true });
      const place = page.getByText("Simulation Lab", { exact: true });
      await expect(when).toBeVisible();
      await expect(place).toBeVisible();
      expect((await place.boundingBox())!.y).toBeGreaterThan((await when.boundingBox())!.y);
      await expect(send(page)).toBeVisible();
    });

    test("pub-25: once sign-ups have closed — the deadline, or else the start, has passed — “Sign-ups for this event have closed.” replaces the form", async ({
      page,
    }) => {
      const yesterday = new Date(Date.now() - 86_400_000).toISOString();
      const deadline = await crm.page(name("Deadline"), {
        event: { ...event, signUpBy: yesterday },
      });
      const started = await crm.page(name("Started"), {
        event: { ...event, startsAt: yesterday },
      });
      for (const it of [deadline, started]) {
        await open(page, pub(org, it.slug));
        await expect(page.getByText(closed)).toBeVisible();
        await expect(form(page)).toHaveCount(0);
      }
      const still = await crm.page(name("Still open"), {
        event: { ...event, signUpBy: "2030-03-10T00:00:00.000Z" },
      });
      await open(page, pub(org, still.slug));
      await expect(send(page)).toBeVisible();
      await expect(page.getByText(closed)).toHaveCount(0);
    });

    test("pub-26: an end that is not after the start shows only the start", async ({ page }) => {
      const it = await crm.page(name("No end"), { event: { ...event, endsAt: event.startsAt } });
      await open(page, pub(org, it.slug));
      await expect(page.getByText("Saturday, March 16 · 10:00 AM", { exact: true })).toBeVisible();
    });
  });

  test.describe("the chat", () => {
    test("pub-27: once Recruit is set up a chat titled “Ask a question” sits under the copy, beside the form on a large screen, loading when it scrolls into view", async ({
      page,
    }) => {
      const it = await crm.page(name("Chat"));
      // The chat's own page comes with Recruit (US10), not this journey: a blank page stands in.
      await page.route(/\/chat\/[^/?]+\?page=/, (route) =>
        route.fulfill({
          contentType: "text/html",
          body: '<!doctype html><html lang="en"><title>Chat</title></html>',
        }),
      );
      // A Recruit already set up is put back after.
      const restore = await change(crm, { studentAgentId: `e2e-${run}` });
      try {
        await page.setViewportSize({ width: 1440, height: 900 });
        const chat = page.getByTitle("Ask a question");
        await openShowing(page, pub(org, it.slug), () =>
          expect(chat).toHaveAttribute(
            "src",
            `/chat/${encodeURIComponent(org)}?page=${it.slug}&frame=page`,
            { timeout: 15_000 },
          ),
        );
        await expect(chat).toHaveAttribute("loading", "lazy");
        const box = (await chat.boundingBox())!;
        const headline = (await page.getByRole("heading", { level: 1 }).boundingBox())!;
        expect(box.y).toBeGreaterThan(headline.y);
        expect((await form(page).boundingBox())!.x).toBeGreaterThan(box.x + box.width - 1);
      } finally {
        await restore();
      }
    });
  });

  test("pub-28: until Recruit is set up the page has no chat", async ({ page }) => {
    // A kept answer may still hold pub-27's stand-in Recruit, whose chat must not load.
    await withoutChat(page);
    const it = await crm.page(name("No chat"));
    // A Recruit already set up is taken away for the visit, then put back.
    const restore = await change(crm, { studentAgentId: null });
    try {
      await openShowing(page, pub(org, it.slug), async () => {
        await expect(page.getByRole("heading", { level: 1 })).toBeVisible({ timeout: 15_000 });
        await expect(page.getByTitle("Ask a question")).toHaveCount(0, { timeout: 5_000 });
        await expect(page.locator("iframe")).toHaveCount(0, { timeout: 5_000 });
      });
    } finally {
      await restore();
    }
  });

  test("pub-33: a school’s site showing the page with the embed snippet shows it inside", async ({
    page,
  }) => {
    const it = await crm.page(name("Embedded"), { headline: "Embedded here" });
    // The school's page is public and recruit's on localhost: Chrome lets only a secure page it
    // was allowed reach loopback.
    await page.context().grantPermissions(["local-network-access"]);
    const site = "https://school.e2e.test/";
    await page.route(site, (route) =>
      route.fulfill({
        contentType: "text/html",
        body: `<!doctype html><title>School</title><iframe src="${APP_URL}/p/${encodeURIComponent(org)}/${it.slug}" title="${it.name}" style="width:100%;min-height:900px;border:0" loading="lazy"></iframe>`,
      }),
    );
    await page.goto(site);
    await expect(
      page.frameLocator("iframe").getByRole("heading", { level: 1, name: "Embedded here" }),
    ).toBeVisible({ timeout: 60_000 });
  });

  test("pub-35: the community platform’s public addresses show the sample’s pages, whose forms send nothing and say so", async ({
    page,
  }) => {
    const sent: string[] = [];
    page.on("request", (r) => {
      if (SUBMIT.test(r.url())) sent.push(r.url());
    });
    await open(page, pub(MAIN, "request-information"));
    await expect(
      page.getByRole("heading", { level: 1, name: "Find your place here." }),
    ).toBeVisible();
    await expect(page.locator("header").first()).toContainText("Northfield University");
    await answer(page, visitor("Sample"));
    await send(page).click();
    await expect(form(page).getByRole("alert")).toHaveText(
      "This is a sample page, so nothing was sent.",
    );
    expect(sent).toEqual([]);
    await open(page, pub(MAIN, "open-house"));
    await expect(page.getByRole("heading", { name: "This page is not available" })).toBeVisible();
  });
});

test.describe("Journey 8: Public pages — language", () => {
  test.use({ locale: "es-ES" });

  test("pub-20: a browser set to Spanish, French or Chinese leaves the page in English", async ({
    page,
    browser,
  }) => {
    const it = await crm.page(name("English"));
    await open(page, pub(org, it.slug));
    await expect(page.locator("html")).toHaveAttribute("lang", "en");
    await expect(send(page)).toBeVisible();
    await expect(page.getByText("Admissions", { exact: true })).toBeVisible();
    for (const locale of ["fr-FR", "zh-CN"]) {
      const context = await browser.newContext({ locale });
      const other = await context.newPage();
      await other.goto(pub(org, it.slug));
      await expect(other.getByRole("button", { name: "Request information" })).toBeVisible({
        timeout: 60_000,
      });
      await context.close();
    }
  });
});

test.describe("Journey 8: Public pages — the form", () => {
  test.use({ allowedConsoleErrors: [SUBMIT] });

  test("pub-07: the button (the page’s label, or “Request information”) reads “Sending…” and stays disabled until the platform answers", async ({
    page,
  }) => {
    const it = await crm.page(name("Sending"), { ctaLabel: "Save my seat" });
    await open(page, pub(org, it.slug));
    let release = () => {};
    const gate = new Promise<void>((done) => (release = done));
    await page.route(SUBMIT, async (route) => {
      await gate;
      await route.continue();
    });
    await answer(page, visitor("Sending"));
    await send(page, "Save my seat").click();
    const sending = form(page).getByRole("button", { name: "Sending…" });
    await expect(sending).toBeDisabled();
    release();
    await expect(page.getByText("Thanks — we have your request")).toBeVisible({ timeout: 30_000 });
    const plain = await crm.page(name("Plain"), { ctaLabel: "" });
    await open(page, pub(org, plain.slug));
    await expect(send(page, "Request information")).toBeVisible();
  });

  test("pub-08: once the platform files the answers a thank-you replaces the form: the page’s title, else “Thanks”, and its message", async ({
    page,
  }) => {
    const it = await crm.page(name("Thanks"), {
      successTitle: "Your seat is saved",
      successMessage: "See you on the tour.",
    });
    await open(page, pub(org, it.slug));
    await answer(page, visitor("Thanks"));
    await send(page).click();
    await expect(page.getByRole("heading", { name: "Your seat is saved" })).toBeVisible({
      timeout: 30_000,
    });
    await expect(page.getByText("See you on the tour.")).toBeVisible();
    await expect(form(page)).toHaveCount(0);
    const bare = await crm.page(name("Bare"), { successTitle: "", successMessage: "" });
    await open(page, pub(org, bare.slug));
    await answer(page, visitor("Bare"));
    await send(page).click();
    await expect(page.getByRole("heading", { name: "Thanks", exact: true })).toBeVisible({
      timeout: 30_000,
    });
  });

  test("pub-09: a missing or invalid answer shows its message under its question and “Please fix the highlighted fields.” above the button; typing clears it", async ({
    page,
  }) => {
    const it = await crm.page(name("Invalid"));
    await open(page, pub(org, it.slug));
    await form(page).getByLabel("Email").fill("not an email");
    await send(page).click();
    await expect(form(page).getByRole("alert")).toHaveText("Please fix the highlighted fields.", {
      timeout: 30_000,
    });
    const first = form(page).getByLabel("First name");
    await expect(first).toHaveAttribute("aria-invalid", "true");
    await expect(form(page).locator("#lp-first_name-error")).toHaveText("This field is required.");
    await expect(form(page).locator("#lp-email-error")).toContainText("valid email");
    await first.fill("E2E");
    await expect(form(page).locator("#lp-first_name-error")).toHaveCount(0);
    await expect(form(page).locator("#lp-email-error")).toBeVisible();
  });

  test("pub-10: with neither a name nor an email it says “A name or an email address is required.”", async ({
    page,
  }) => {
    const it = await crm.page(name("Nameless"), {
      fields: [
        { key: "first_name", label: "First name", type: "text", mapTo: "first_name" },
        { key: "email", label: "Email", type: "email", mapTo: "email" },
        { key: "note", label: "Note", type: "text" },
      ],
    });
    await open(page, pub(org, it.slug));
    await form(page).getByLabel("Note").fill("Hello");
    await send(page).click();
    await expect(form(page).getByRole("alert")).toHaveText(
      "A name or an email address is required.",
      {
        timeout: 30_000,
      },
    );
  });

  test("pub-11: a page unpublished after it opened says “This page is no longer accepting requests.”", async ({
    page,
  }) => {
    const it = await crm.page(name("Closing"));
    await open(page, pub(org, it.slug));
    await crm.call("PATCH", `/web-forms/${it.slug}/`, { is_published: false });
    await answer(page, visitor("Closing"));
    await send(page).click();
    await expect(form(page).getByRole("alert")).toHaveText(
      "This page is no longer accepting requests.",
      {
        timeout: 30_000,
      },
    );
  });

  test("pub-12: over 20 submissions a minute from one network says “Too many requests from your network. Please try again in a minute.”", async ({
    page,
  }) => {
    const it = await crm.page(name("Throttled"));
    await open(page, pub(org, it.slug));
    await page.route(SUBMIT, (route) =>
      route.fulfill({ status: 429, json: { detail: "Request was throttled." } }),
    );
    await answer(page, visitor("Throttled"));
    await send(page).click();
    await expect(form(page).getByRole("alert")).toHaveText(
      "Too many requests from your network. Please try again in a minute.",
    );
  });

  test("pub-13: any other failure says “We could not send your request right now…”, and no connection “We could not reach the server…”", async ({
    page,
  }) => {
    const it = await crm.page(name("Failing"));
    await open(page, pub(org, it.slug));
    await page.route(SUBMIT, (route) =>
      route.fulfill({ status: 502, contentType: "text/html", body: "<html></html>" }),
    );
    await answer(page, visitor("Failing"));
    await send(page).click();
    await expect(form(page).getByRole("alert")).toHaveText(
      "We could not send your request right now. Please try again in a few minutes.",
    );
    await page.unroute(SUBMIT);
    await page.route(SUBMIT, (route) => route.abort());
    await send(page).click();
    await expect(form(page).getByRole("alert")).toHaveText(
      "We could not reach the server. Check your connection and try again.",
    );
  });

  test("pub-14: identical answers within ten minutes, a double click or a reload, show the thank-you and are filed once", async ({
    page,
  }) => {
    const it = await crm.page(name("Twice"));
    const who = visitor("Twice");
    for (let i = 0; i < 2; i++) {
      await open(page, pub(org, it.slug));
      await answer(page, who);
      await send(page).click();
      await expect(page.getByText("Thanks — we have your request")).toBeVisible({
        timeout: 30_000,
      });
    }
    expect(await submissions(it.slug)).toHaveLength(1);
  });

  test("pub-15: a bot filling the hidden Website field gets a normal thank-you, and nothing is stored", async ({
    page,
  }) => {
    const it = await crm.page(name("Honeypot"));
    await open(page, pub(org, it.slug));
    await answer(page, visitor("Bot"));
    await page.locator('input[name="website"]').fill("https://spam.example", { force: true });
    await send(page).click();
    await expect(page.getByText("Thanks — we have your request")).toBeVisible({ timeout: 30_000 });
    expect(await submissions(it.slug)).toHaveLength(0);
  });

  test("pub-16: the platform files a prospect with the page’s stage and counselor, an application “Name — Program · Term” in its funnel and stage, its tags on both and a note of every answer, with email consent; an existing email is reused, its empty details filled", async ({
    page,
  }) => {
    const code = `e2e-${run}-${++serial}`;
    const funnel = await crm.call<Pipeline>("POST", "/pipelines/", {
      name: `E2E Page Funnel ${code}`,
      code,
    });
    const stage = await crm.call<PipelineStage>("POST", `/pipelines/${funnel.id}/stages/`, {
      name: "E2E Inquiry",
      code: "e2e-inquiry",
      sort_order: 0,
    });
    const tag = `E2E Tag ${run}-${++serial}`;
    const it = await crm.page(name("Filed"), {
      createApplication: true,
      pipelineCode: funnel.code,
      stageCode: stage.code,
      tags: [tag],
      ownerId: crm.userId,
      lifecycleStage: "qualified",
      term: "Fall 2027",
    });
    const who = visitor("Filed");
    await open(page, pub(org, it.slug));
    await answer(page, who);
    await form(page).getByLabel("Program of interest").fill("B.S. Nursing");
    await send(page).click();
    await expect(page.getByText("Thanks — we have your request")).toBeVisible({ timeout: 30_000 });

    const found = async (email: string) =>
      (
        await crm.call<Paginated<Person>>(
          "GET",
          `/persons/?primary_email=${encodeURIComponent(email)}`,
        )
      ).results[0];
    const person = await found(who.email);
    expect(person).toMatchObject({
      name: `${who.first} ${who.last}`,
      lifecycle_stage: "qualified",
      owner: crm.userId,
      job_title: "B.S. Nursing",
    });
    expect(person.metadata).toMatchObject({ email_consent: true });
    expect(person.tags.map((t) => t.name)).toContain(tag);
    const [deal] = (await crm.call<Paginated<Deal>>("GET", `/deals/?person=${person.id}`)).results;
    expect(deal).toMatchObject({
      title: `${who.first} ${who.last} — B.S. Nursing · Fall 2027`,
      pipeline: funnel.id,
      stage: stage.id,
    });
    expect(deal.tags.map((t) => t.name)).toContain(tag);
    const notes = await crm.call<Paginated<Activity>>(
      "GET",
      `/activities/?person=${person.id}&type=note`,
    );
    expect(notes.results[0].comment).toContain(who.email);
    expect(notes.results[0].comment).toContain(`/p/${org}/${it.slug}`);

    // An email on file is that prospect, given only what they lack.
    const kept = await crm.call<Person>("POST", "/persons/", {
      name: `E2E Known ${run}-${++serial}`,
      primary_email: `e2e.known.${run}.${serial}@example.edu`,
    });
    await open(page, pub(org, it.slug));
    await answer(page, { first: "E2E", last: "Other name", email: kept.primary_email });
    await form(page).getByLabel("Program of interest").fill("B.A. History");
    await send(page).click();
    await expect(page.getByText("Thanks — we have your request")).toBeVisible({ timeout: 30_000 });
    expect(await found(kept.primary_email!)).toMatchObject({
      id: kept.id,
      name: kept.name,
      job_title: "B.A. History",
    });
  });

  test("pub-17: the address’s utm tags and ad click ids go with the submission, eight at most, click ids first", async ({
    page,
  }) => {
    const it = await crm.page(name("Tracked"));
    const tags = Array.from({ length: 8 }, (_, i) => `utm_e2e${i}=v${i}`).join("&");
    await open(page, pub(org, it.slug, `?${tags}&gclid=g-${run}&fbclid=f-${run}`));
    await answer(page, visitor("Tracked"));
    await send(page).click();
    await expect(page.getByText("Thanks — we have your request")).toBeVisible({ timeout: 30_000 });
    const [filed] = await submissions(it.slug);
    expect(Object.keys(filed.utm)).toHaveLength(8);
    expect(filed.utm).toMatchObject({
      utm_gclid: `g-${run}`,
      utm_fbclid: `f-${run}`,
      utm_e2e0: "v0",
    });
    expect(filed.page_url).toContain(`/p/${encodeURIComponent(org)}/${it.slug}`);
  });
});

// Google's and Meta's scripts are held back (e2e/fixtures/ad-tags.ts): nothing reaches Google or Meta.
test.describe("Journey 8: Public pages — ad tags", () => {
  const allowButton = (page: Page) =>
    tagLine(page).getByRole("button", { name: "Allow", exact: true });
  const allow = (page: Page) => allowButton(page).click();

  test("pub-29: once allowed, the tags report the page view, and the footer says “This page uses a Google tag / a Meta Pixel / Google and Meta tags to measure sign-ups.”", async ({
    page,
  }) => {
    await holdTags(page);
    const it = await crm.page(name("Measured"));
    const { googleTagId, metaPixelId } = fakeTags(run);
    try {
      await crm.settings({ ...NO_TAGS, googleTagId });
      await openShowing(page, pub(org, it.slug), () =>
        expect(allowButton(page)).toBeVisible({ timeout: 15_000 }),
      );
      await allow(page);
      await expect(tagLine(page)).toContainText("This page uses a Google tag to measure sign-ups.");
      await expect
        .poll(async () => (await told(page)).google)
        .toContainEqual(["config", googleTagId]);
      expect((await told(page)).meta).toEqual([]);

      // The choice is kept: the next visits load at once.
      await crm.settings({ ...NO_TAGS, metaPixelId });
      await openShowing(page, pub(org, it.slug), () =>
        expect(tagLine(page)).toContainText("This page uses a Meta Pixel to measure sign-ups.", {
          timeout: 15_000,
        }),
      );
      await expect
        .poll(async () => (await told(page)).meta)
        .toEqual(
          expect.arrayContaining([
            ["init", metaPixelId],
            ["track", "PageView"],
          ]),
        );
      expect((await told(page)).google).toEqual([]);

      await crm.settings({ ...NO_TAGS, googleTagId, metaPixelId });
      await openShowing(page, pub(org, it.slug), () =>
        expect(tagLine(page)).toContainText(
          "This page uses Google and Meta tags to measure sign-ups.",
          { timeout: 15_000 },
        ),
      );
      await expect
        .poll(async () => (await told(page)).google)
        .toContainEqual(["config", googleTagId]);
      expect((await told(page)).meta).toContainEqual(["track", "PageView"]);
    } finally {
      await crm.settings(NO_TAGS);
    }
  });

  test("pub-30: a sign-up the platform filed as new reports one lead, Google’s generate_lead with a conversion to the Ads label and Meta’s Lead; identical answers filed once report once, and no answer reaches a tag", async ({
    page,
  }) => {
    const held = await holdTags(page);
    const it = await crm.page(name("Lead"));
    const ids = fakeTags(run);
    await crm.settings({ ...NO_TAGS, ...ids });
    const who = visitor("Lead");
    // The visitor's own words never show in what the page tells the tags or asks of their hosts.
    const leaked = async () => {
      const sent = JSON.stringify({ told: await told(page), asked: held.asked });
      return [who.email, who.last].filter((answer) => sent.includes(answer));
    };
    try {
      // Until the page loads this test's Pixel, asking anew each try: a kept answer may hold another.
      await untilShown(async () => {
        if (page.url().startsWith(APP_HOST))
          await page.evaluate((key) => localStorage.removeItem(key), choiceKey(org));
        await page.goto(pub(org, it.slug));
        await allowButton(page).click({ timeout: 15_000 });
        await expect
          .poll(async () => (await told(page)).meta, { timeout: 10_000 })
          .toContainEqual(["init", ids.metaPixelId]);
      });
      await answer(page, who);
      await send(page).click();
      await expect(page.getByText("Thanks — we have your request")).toBeVisible({
        timeout: 30_000,
      });
      expect(await leads(page)).toEqual({
        google: 1,
        conversions: [{ send_to: `${ids.googleTagId}/${ids.googleAdsLabel}` }],
        meta: 1,
      });
      expect(await leaked()).toEqual([]);

      // The same answers again: the platform files nothing new, so nothing is reported.
      await open(page, pub(org, it.slug));
      await answer(page, who);
      await send(page).click();
      await expect(page.getByText("Thanks — we have your request")).toBeVisible({
        timeout: 30_000,
      });
      expect(await leads(page)).toEqual({ google: 0, conversions: [], meta: 0 });
      expect(await submissions(it.slug)).toHaveLength(1);
      expect(await leaked()).toEqual([]);
    } finally {
      await crm.settings(NO_TAGS);
    }
  });

  test.describe("a staff member signed in", () => {
    // The SDK's staff lookups in the visitor chat, until its fix: see STAFF_LOOKUPS.
    test.use({ allowedConsoleErrors: allowConsole(...STAFF_LOOKUPS) });

    test("pub-31: with a staff member signed in on the same site in that browser, no tag loads", async ({
      pageAs,
    }) => {
      const staff = await pageAs("admin");
      const held = await holdTags(staff);
      const it = await crm.page(name("Staff"));
      await crm.settings({ ...NO_TAGS, ...fakeTags(run) });
      try {
        // The page holds both tags, which the staff member's visit must not load.
        const hosts = ["https://*.googletagmanager.com", "https://www.facebook.com"];
        await pollShowing(async () => {
          const headers = (await staff.request.get(pub(org, it.slug))).headers();
          const policy =
            headers["content-security-policy"] ??
            headers["content-security-policy-report-only"] ??
            "";
          return hosts.filter((host) => !policy.includes(host));
        }).toEqual([]);
        await open(staff, pub(org, it.slug));
        // Not even an Allow kept on this device loads them while the session is here.
        await staff.evaluate((key) => localStorage.setItem(key, "allow"), choiceKey(org));
        await open(staff, pub(org, it.slug));
        await staff.waitForLoadState("networkidle");
        await expect(tagLine(staff)).not.toContainText("measure sign-ups");
        await expect(tagLine(staff).getByRole("button")).toHaveCount(0);
        expect(held.asked).toEqual([]);
        expect(await told(staff)).toEqual({ google: [], meta: [] });
      } finally {
        await crm.settings(NO_TAGS);
      }
    });
  });

  test.describe("a tag that fails", () => {
    // The held scripts fail on purpose: Google's throws, Meta's never loads.
    test.use({ allowedConsoleErrors: allowConsole(/E2E tag failure/, /connect\.facebook\.net/) });

    test("pub-32: when a tag fails, the page and the form still work", async ({ page }) => {
      await holdTags(page, { failing: true });
      const it = await crm.page(name("Failing tag"));
      await crm.settings({ ...NO_TAGS, ...fakeTags(run) });
      try {
        await openShowing(page, pub(org, it.slug), () =>
          expect(allowButton(page)).toBeVisible({ timeout: 15_000 }),
        );
        await allow(page);
        await expect(tagLine(page)).toContainText(
          "This page uses Google and Meta tags to measure sign-ups.",
        );
        await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
        await answer(page, visitor("Failing tag"));
        await send(page).click();
        await expect(page.getByText("Thanks — we have your request")).toBeVisible({
          timeout: 30_000,
        });
      } finally {
        await crm.settings(NO_TAGS);
      }
    });
  });
});
