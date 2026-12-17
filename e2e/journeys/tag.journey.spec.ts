/**
 * Journey 30 — Tags (US20): the shared list, searched and paged by the platform; a tag's card,
 * its color and its delete; New tag; a Viewer refused; and the picker on a prospect's, a
 * school's and an application's record. Records are seeded through the platform as the admin,
 * `E2E`-named, and swept after the run.
 */
import type { Page } from "@playwright/test";
import { format } from "date-fns";
import { test, expect } from "../fixtures/test";
import { crmOf, sweep, type Crm } from "../fixtures/crm";
import { APP_HOST, home, landOnHome, stamp, visit } from "../fixtures/session";

// The palette a new tag's color cycles through (components/crm/tags/tag-color-picker.tsx).
const PALETTE = [
  "#0058cc",
  "#00b0ef",
  "#0891b2",
  "#059669",
  "#65a30d",
  "#f59e0b",
  "#ea580c",
  "#dc2626",
  "#db2777",
  "#7c3aed",
  "#4f46e5",
  "#64748b",
];

const main = (page: Page) => page.locator("#main-content");
const toast = (page: Page, text: string | RegExp) =>
  page.locator("[data-sonner-toast]").filter({ hasText: text });
const card = (page: Page, tag: string) =>
  main(page)
    .getByRole("listitem")
    .filter({ has: page.getByRole("button", { name: `Delete tag ${tag}`, exact: true }) });
const searchBox = (page: Page) => main(page).getByRole("searchbox", { name: "Search tags" });
const newTag = (page: Page) => page.getByRole("dialog", { name: "New tag" });
const swatch = (page: Page, color: string) =>
  newTag(page).getByRole("button", { name: `Use color ${color}`, exact: true });
const LIST = /\/api\/crm\/tags\/\?/;

async function openTags(page: Page, org: string) {
  await visit(page, `${APP_HOST}${home(org)}/tags`);
}

/** The count in Tags' header once the list has arrived, read past an open dialog. */
async function tagCount(page: Page) {
  const title = main(page).locator("h1");
  await expect(title).toContainText(/\d/, { timeout: 30_000 });
  return Number((await title.textContent())?.replace(/\D/g, ""));
}

/** Holds Tags' list reads until the returned call lets them through; writes pass. */
async function holdList(page: Page) {
  let release = () => {};
  const gate = new Promise<void>((done) => (release = done));
  await page.route(LIST, async (route) => {
    if (route.request().method() === "GET") await gate;
    await route.fallback();
  });
  return release;
}

/** A prospect's, school's or application's page, once its tags show. */
async function openRecord(page: Page, url: string) {
  await page.goto(url);
  await expect(main(page).getByRole("button", { name: "Add tag" })).toBeVisible({
    timeout: 60_000,
  });
}

/** Narrows Tags to one name, so its card is on the first page. */
async function find(page: Page, tag: string) {
  await searchBox(page).fill(tag);
  await expect(card(page, tag)).toBeVisible({ timeout: 30_000 });
}

const run = stamp();
const name = (what: string) => `E2E Tag ${what} ${run}`;

let crm: Crm;
let org: string;
const seeded = {} as {
  alpha: string;
  alphaId: number;
  prospect: string;
  school: string;
  application: number;
};

test.beforeEach(async ({ page }) => {
  org = await landOnHome(page);
  crm = await crmOf(page, org);
  if (seeded.alpha) return;
  const alpha = await crm.tag(name("Alpha"));
  const prospect = await crm.prospect(name("Prospect"));
  Object.assign(seeded, {
    alpha: alpha.name,
    alphaId: alpha.id,
    prospect: prospect.id,
    school: (await crm.school(name("School"))).id,
    application: (await crm.application(prospect.id, name("Application"))).id,
  });
});

test.afterAll(async ({ browser }) => {
  await sweep(browser);
});

test.describe("Journey 30: Tags — the list and a tag", () => {
  test("tag-01: Tags shows its count, “One shared vocabulary for prospects, schools and applications”, New tag and “Search tags…”, 100 a page with a pager", async ({
    page,
  }) => {
    const asked: URL[] = [];
    page.on("request", (r) => {
      if (/\/api\/crm\/tags\/\?/.test(r.url())) asked.push(new URL(r.url()));
    });
    await openTags(page, org);
    await expect(page.getByRole("heading", { level: 1, name: /^Tags/ })).toContainText(/\d/);
    await expect(
      main(page).getByText("One shared vocabulary for prospects, schools and applications"),
    ).toBeVisible();
    await expect(main(page).getByRole("button", { name: "New tag" }).first()).toBeVisible();
    await expect(searchBox(page)).toHaveAttribute("placeholder", "Search tags…");
    expect(asked.at(-1)?.searchParams.get("page_size")).toBe("100");
    await expect(main(page).getByText(/^Page 1 of \d+$/)).toBeVisible();
    await expect(main(page).getByRole("button", { name: "Previous page" })).toBeDisabled();
    await expect(main(page).getByRole("button", { name: "Next page" })).toBeVisible();
    // The search is the platform's: the card may already be on the first page, so wait for the ask.
    const searched = page.waitForRequest(
      (r) =>
        /\/api\/crm\/tags\/\?/.test(r.url()) &&
        new URL(r.url()).searchParams.get("name") === seeded.alpha,
      { timeout: 30_000 },
    );
    await find(page, seeded.alpha);
    await searched;
  });

  test("tag-02: a tag’s card shows its color, its name edited in place but never emptied, when it was made, Delete, its chip and its hex", async ({
    page,
  }) => {
    const tag = await crm.tag(name(`Card ${stamp()}`), "#7c3aed");
    await openTags(page, org);
    await find(page, tag.name);
    const it = card(page, tag.name);
    await expect(
      it.getByRole("button", { name: `Change the color of ${tag.name}`, exact: true }),
    ).toBeVisible();
    await expect(it).toContainText(`Created ${format(new Date(), "MMM d, yyyy")}`);
    await expect(it.getByText("#7c3aed", { exact: true })).toBeVisible();
    await expect(it.getByText(tag.name, { exact: true })).toHaveCount(2);
    // An empty name is not saved.
    await it.getByRole("button", { name: tag.name, exact: true }).click();
    await it.getByRole("textbox", { name: "Tag name" }).fill("");
    await it.getByRole("textbox", { name: "Tag name" }).press("Enter");
    await expect(it.getByRole("button", { name: tag.name, exact: true })).toBeVisible();
    const renamed = `${tag.name} renamed`;
    await it.getByRole("button", { name: tag.name, exact: true }).click();
    const saved = page.waitForResponse(
      (r) => r.request().method() === "PATCH" && r.url().includes(`/api/crm/tags/${tag.id}/`),
    );
    await it.getByRole("textbox", { name: "Tag name" }).fill(renamed);
    await it.getByRole("textbox", { name: "Tag name" }).press("Enter");
    expect((await saved).ok()).toBe(true);
    await find(page, renamed);
  });

  test("tag-03: a color is picked from twelve swatches or a custom hex, which must be six digits", async ({
    page,
  }) => {
    const tag = await crm.tag(name(`Color ${stamp()}`), "#0058cc");
    await openTags(page, org);
    await find(page, tag.name);
    const swatch = card(page, tag.name).getByRole("button", {
      name: `Change the color of ${tag.name}`,
    });
    await swatch.click();
    await expect(page.getByRole("button", { name: /^Use color #[0-9a-f]{6}$/ })).toHaveCount(12);
    await page.getByLabel("Custom hex").fill("#12");
    await expect(page.getByText("Use a 6-digit hex like #0058cc.")).toBeVisible();
    // The swatch of the color it has puts that hex back in the field.
    await page.getByRole("button", { name: "Use color #0058cc" }).click();
    await expect(page.getByLabel("Custom hex")).toHaveValue("#0058cc");
    await expect(page.getByText("Use a 6-digit hex like #0058cc.")).toHaveCount(0);
    await page.getByRole("button", { name: "Use color #db2777" }).click();
    await expect(swatch).toHaveCSS("background-color", "rgb(219, 39, 119)", { timeout: 20_000 });
  });

  test("tag-04: deleting a tag asks “Delete “<name>”?”, keeps the records, and “Tag deleted” confirms", async ({
    page,
  }) => {
    const tag = await crm.tag(name(`Delete ${stamp()}`));
    await openTags(page, org);
    await find(page, tag.name);
    await card(page, tag.name)
      .getByRole("button", { name: `Delete tag ${tag.name}`, exact: true })
      .click();
    const confirm = page.getByRole("alertdialog", { name: `Delete “${tag.name}”?` });
    await expect(confirm).toContainText("The records themselves are kept.");
    await confirm.getByRole("button", { name: "Delete tag", exact: true }).click();
    await expect(toast(page, "Tag deleted")).toBeVisible({ timeout: 20_000 });
    await expect(card(page, tag.name)).toHaveCount(0);
  });

  test("tag-05: New tag takes a name, where Enter submits, the palette’s next color and shows a preview; without a name it says “A name is required.”", async ({
    page,
  }) => {
    await openTags(page, org);
    const count = Number(
      (await page.getByRole("heading", { level: 1, name: /^Tags/ }).textContent())?.replace(
        /\D/g,
        "",
      ),
    );
    await main(page).getByRole("button", { name: "New tag" }).first().click();
    const dialog = newTag(page);
    await expect(
      dialog.getByRole("button", { name: `Use color ${PALETTE[count % PALETTE.length]}` }),
    ).toHaveAttribute("aria-pressed", "true");
    await dialog.getByRole("button", { name: "Create tag" }).click();
    await expect(dialog.getByText("A name is required.")).toBeVisible();
    const tag = name(`New ${stamp()}`);
    await dialog.getByLabel("Name", { exact: true }).fill(tag);
    await expect(dialog.getByText("Preview").locator("..")).toContainText(tag);
    await dialog.getByLabel("Name", { exact: true }).press("Enter");
    await expect(toast(page, `Tag “${tag}” created`)).toBeVisible({ timeout: 20_000 });
    await expect(dialog).toBeHidden();
  });

  test("tag-06: with no tags, or none matching, “No tags yet” or “No tags match that search” shows with New tag", async ({
    page,
  }) => {
    await openTags(page, org);
    await searchBox(page).fill("zzqx-no-such-tag");
    await expect(
      main(page).getByRole("heading", { name: "No tags match that search" }),
    ).toBeVisible({
      timeout: 30_000,
    });
    await expect(main(page).getByRole("button", { name: "New tag" })).toHaveCount(2);
    const empty = { count: 0, next_page: null, previous_page: null, results: [] };
    await page.route(/\/api\/crm\/tags\/\?/, (route) => route.fulfill({ json: empty }));
    await page.reload();
    await expect(main(page).getByRole("heading", { name: "No tags yet" })).toBeVisible({
      timeout: 30_000,
    });
    await expect(main(page).getByRole("button", { name: "New tag" })).toHaveCount(2);
    await page.unrouteAll({ behavior: "ignoreErrors" });
  });

  test("tag-11: New tag keeps a typed name and a picked color when the list arrives after it opened; until a color is picked, it is the palette’s next", async ({
    page,
  }) => {
    await openTags(page, org);
    // The palette's next color moves when the list arrives only if the count isn't a multiple of twelve.
    if ((await tagCount(page)) % PALETTE.length === 0) await crm.tag(name(`Pad ${stamp()}`));
    const field = newTag(page).getByLabel("Name", { exact: true });
    /** Tags with its list held, New tag open and `typed` in its name; returns the call that lets the list arrive. */
    const openHeld = async (typed: string) => {
      const release = await holdList(page);
      await page.goto(`${APP_HOST}${home(org)}/tags`);
      await main(page).getByRole("button", { name: "New tag" }).first().click();
      await field.fill(typed);
      return async () => {
        release();
        return tagCount(page);
      };
    };

    // Nothing picked: the name stays and the color moves to the palette's next.
    const kept = name(`Held ${stamp()}`);
    const count = await (await openHeld(kept))();
    await expect(field).toHaveValue(kept);
    await expect(swatch(page, PALETTE[count % PALETTE.length])).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    await newTag(page).getByRole("button", { name: "Cancel" }).click();

    // A color picked: it stays, and Create sends the name and that color.
    const color = PALETTE.find((_, i) => i !== 0 && i !== count % PALETTE.length)!;
    const tag = name(`Picked ${stamp()}`);
    const arrive = await openHeld(tag);
    await swatch(page, color).click();
    await arrive();
    await expect(field).toHaveValue(tag);
    await expect(swatch(page, color)).toHaveAttribute("aria-pressed", "true");
    const sent = page.waitForRequest(
      (r) => r.method() === "POST" && /\/api\/crm\/tags\/(\?|$)/.test(r.url()),
    );
    await newTag(page).getByRole("button", { name: "Create tag" }).click();
    expect((await sent).postDataJSON()).toMatchObject({ name: tag, color });
    await expect(toast(page, `Tag “${tag}” created`)).toBeVisible({ timeout: 20_000 });
  });
});

test.describe("Journey 30: Tags — refusals", () => {
  test.use({ allowedConsoleErrors: [/\/api\/crm\/tags\//] });

  test("tag-07: a name another tag holds, 64 characters at most, says “Already in use on this platform” beside the field", async ({
    page,
  }) => {
    await openTags(page, org);
    await main(page).getByRole("button", { name: "New tag" }).first().click();
    const field = newTag(page).getByLabel("Name", { exact: true });
    await expect(field).toHaveAttribute("maxlength", "64");
    await field.fill(seeded.alpha);
    await newTag(page).getByRole("button", { name: "Create tag" }).click();
    await expect(newTag(page).getByText("Already in use on this platform")).toBeVisible({
      timeout: 20_000,
    });
    await page.keyboard.press("Escape");
    // Renamed in place to a name another tag holds.
    const tag = await crm.tag(name(`Clash ${stamp()}`));
    await page.reload();
    await find(page, tag.name);
    const it = card(page, tag.name);
    await it.getByRole("button", { name: tag.name, exact: true }).click();
    await it.getByRole("textbox", { name: "Tag name" }).fill(seeded.alpha);
    await it.getByRole("textbox", { name: "Tag name" }).press("Enter");
    await expect(it.getByText("Already in use on this platform")).toBeVisible({ timeout: 20_000 });
  });

  test("tag-08: a CRM Viewer who renames, recolors, deletes or creates a tag is told “You don’t have permission to do that”", async ({
    pageAs,
  }) => {
    const viewer = await pageAs("viewer");
    /** The platform refuses the write `act` sends, and the Viewer is told so where they acted. */
    const refused = async (method: string, act: () => Promise<void>) => {
      const answered = viewer.waitForResponse(
        (r) => r.request().method() === method && r.url().includes("/api/crm/tags/"),
      );
      await act();
      expect((await answered).status()).toBe(403);
      const said = toast(viewer, "You don’t have permission to do that");
      await expect(said).toBeVisible({ timeout: 20_000 });
      // Gone before the next write, so each refusal is seen saying it.
      await expect(said).toHaveCount(0, { timeout: 20_000 });
    };
    await openTags(viewer, await landOnHome(viewer));
    await find(viewer, seeded.alpha);
    const it = card(viewer, seeded.alpha);

    await refused("PATCH", async () => {
      await it.getByRole("button", { name: seeded.alpha, exact: true }).click();
      await it.getByRole("textbox", { name: "Tag name" }).fill(`${seeded.alpha} by a viewer`);
      await it.getByRole("textbox", { name: "Tag name" }).press("Enter");
    });
    await it.getByRole("button", { name: "Cancel" }).click();

    await refused("PATCH", async () => {
      await it.getByRole("button", { name: `Change the color of ${seeded.alpha}` }).click();
      await viewer.getByRole("button", { name: "Use color #dc2626" }).click();
    });
    await viewer.keyboard.press("Escape");

    await refused("DELETE", async () => {
      await it.getByRole("button", { name: `Delete tag ${seeded.alpha}`, exact: true }).click();
      await viewer.getByRole("alertdialog").getByRole("button", { name: "Delete tag" }).click();
    });
    await viewer.keyboard.press("Escape");

    await refused("POST", async () => {
      await main(viewer).getByRole("button", { name: "New tag" }).first().click();
      await newTag(viewer)
        .getByLabel("Name", { exact: true })
        .fill(name(`Viewer ${stamp()}`));
      await newTag(viewer).getByRole("button", { name: "Create tag" }).click();
    });
    await viewer.keyboard.press("Escape");
    await expect(card(viewer, seeded.alpha)).toBeVisible();
  });
});

test.describe("Journey 30: Tags — on a record", () => {
  test.use({ allowedConsoleErrors: [/\/api\/crm\/(persons|tags)\//] });

  test("tag-09: Add tag on a prospect, school or application searches the platform’s tags, attaches or detaches one, or creates one", async ({
    page,
  }) => {
    const prospect = `${APP_HOST}${home(org)}/prospects/${seeded.prospect}`;
    await openRecord(page, prospect);
    const asked = page.waitForRequest(
      (r) => /\/api\/crm\/tags\/\?/.test(r.url()) && r.url().includes("name=E2E"),
    );
    await main(page).getByRole("button", { name: "Add tag" }).click();
    const box = page.getByPlaceholder("Find or create a tag…");
    await box.fill(seeded.alpha);
    await asked;
    await page.getByRole("option", { name: seeded.alpha }).click();
    const chip = main(page).getByRole("button", { name: `Remove tag ${seeded.alpha}` });
    await expect(chip).toBeVisible({ timeout: 20_000 });
    await page.getByRole("option", { name: seeded.alpha }).click();
    await expect(chip).toHaveCount(0, { timeout: 20_000 });
    // No tag holds the text: it says so, and offers to create it.
    const fresh = name(`Inline ${stamp()}`);
    await box.fill(fresh);
    await expect(page.getByText("No matching tag.")).toBeVisible({ timeout: 20_000 });
    await page.getByRole("option", { name: `Create “${fresh}”` }).click();
    await expect(toast(page, `Tag “${fresh}” created`)).toBeVisible({ timeout: 20_000 });
    await expect(main(page).getByRole("button", { name: `Remove tag ${fresh}` })).toBeVisible();
    // An exact name is picked, never created again.
    await box.fill(fresh);
    await expect(page.getByRole("option", { name: fresh, exact: true })).toBeVisible();
    await expect(page.getByRole("option", { name: `Create “${fresh}”` })).toHaveCount(0);
    await page.keyboard.press("Escape");

    for (const record of [`/schools/${seeded.school}`, `/applications/${seeded.application}`]) {
      await openRecord(page, `${APP_HOST}${home(org)}${record}`);
      await main(page).getByRole("button", { name: "Add tag" }).click();
      await page.getByPlaceholder("Find or create a tag…").fill(seeded.alpha);
      await page.getByRole("option", { name: seeded.alpha }).click();
      await expect(
        main(page).getByRole("button", { name: `Remove tag ${seeded.alpha}` }),
      ).toBeVisible({ timeout: 20_000 });
      await page.keyboard.press("Escape");
    }

    // A platform with no tags at all.
    const empty = { count: 0, next_page: null, previous_page: null, results: [] };
    await page.route(/\/api\/crm\/tags\/\?/, (route) => route.fulfill({ json: empty }));
    await openRecord(page, prospect);
    await main(page).getByRole("button", { name: "Add tag" }).click();
    await expect(page.getByText("No tags yet.")).toBeVisible({ timeout: 20_000 });
    await page.unrouteAll({ behavior: "ignoreErrors" });
  });

  test("tag-10: × on a chip detaches the tag; a refusal shows the platform’s message", async ({
    page,
  }) => {
    const prospect = await crm.prospect(name(`Chips ${stamp()}`));
    const kept = await crm.tag(name(`Kept ${stamp()}`));
    await crm.tagRecord("persons", prospect.id, seeded.alphaId);
    await crm.tagRecord("persons", prospect.id, kept.id);
    await openRecord(page, `${APP_HOST}${home(org)}/prospects/${prospect.id}`);
    const chip = main(page).getByRole("button", { name: `Remove tag ${seeded.alpha}` });
    await chip.click();
    await expect(chip).toHaveCount(0, { timeout: 20_000 });

    await page.route(new RegExp(`/api/crm/persons/${prospect.id}/tags/${kept.id}/`), (route) =>
      route.fulfill({ status: 400, json: { detail: "E2E: this tag stays." } }),
    );
    await main(page)
      .getByRole("button", { name: `Remove tag ${kept.name}` })
      .click();
    await expect(toast(page, "E2E: this tag stays.")).toBeVisible({ timeout: 20_000 });
    await expect(main(page).getByRole("button", { name: `Remove tag ${kept.name}` })).toBeVisible();
    await page.unrouteAll({ behavior: "ignoreErrors" });
  });
});
