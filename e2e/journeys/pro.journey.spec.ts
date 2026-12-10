/**
 * Journey 4 — Prospects (US3): the list, its search, filters and pager; New prospect; the record,
 * its fields edited in place, Do not contact and consent, invite, link, merge and delete; a
 * Viewer's and an Inviter's refusals; the phone. Records are seeded through the platform as the
 * admin, `E2E`-named and swept after the run; the CRM app's copies of found students this journey
 * makes (with no `app`) are removed after it too. The actor is a member holding CRM User, but for
 * what only an admin may do.
 */
import type { Locator, Page, Request } from "@playwright/test";
import { test, expect } from "../fixtures/test";
import { sessionOf } from "../fixtures/sign-in";
import { crmOf, sweep, type Crm } from "../fixtures/crm";
import { APP_HOST, home, landOnHome, stamp, visit, tabPanel } from "../fixtures/session";
import type { Person } from "../../lib/crm/types";

type Row = Record<string, unknown> & { id: string | number };

const main = (page: Page) => page.locator("#main-content");
const header = (page: Page) => main(page).locator("header");
const toast = (page: Page, text: string | RegExp) =>
  page.locator("[data-sonner-toast]").filter({ hasText: text });
const row = (page: Page, text: string) => main(page).getByRole("row").filter({ hasText: text });
/** A row of a record's fields, by its label. */
const field = (page: Page, label: string) =>
  main(page)
    .locator("dl > div")
    .filter({ has: page.locator("dt").getByText(label, { exact: true }) });
/** A text field's read-mode button: not its label's info tip, nor Save and Cancel while it saves. */
const value = (page: Page, label: string) =>
  field(page, label)
    .locator("dd")
    .getByRole("button")
    .and(page.locator("button:not([aria-label])"));
const searchBox = (page: Page) => main(page).getByRole("searchbox", { name: "Search prospects" });
const stageFilter = (page: Page) => main(page).getByRole("combobox", { name: "Stage" });
const originFilter = (page: Page) => main(page).getByRole("combobox", { name: "Origin" });
const counselorFilter = (page: Page) =>
  main(page).getByRole("button", { name: "Counselor", exact: true });
const tagFilter = (page: Page) => main(page).getByRole("button", { name: "Tag", exact: true });
const newDialog = (page: Page) => page.getByRole("dialog", { name: "New prospect" });
const moreActions = (page: Page) => header(page).getByRole("button", { name: "More actions" });
const invite = (page: Page) => header(page).getByRole("button", { name: /^Invite to platform/ });
const refused = "You don’t have permission to do that";
const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/** The prospect lists the page asks the platform for, as they leave the browser. */
function lists(page: Page) {
  const asked: URL[] = [];
  page.on("request", (r: Request) => {
    if (r.method() === "GET" && /\/api\/crm\/persons\/\?/.test(r.url()))
      asked.push(new URL(r.url()));
  });
  return asked;
}

async function pick(page: Page, combobox: Locator, option: string) {
  await combobox.click();
  await page.getByRole("option", { name: option, exact: true }).click();
}

async function openProspects(page: Page) {
  await visit(page, `${APP_HOST}${home(org)}/prospects`);
}

/** A prospect's record, once its name heads the page. */
async function openRecord(page: Page, id: string) {
  await page.goto(`${APP_HOST}${home(org)}/prospects/${id}`);
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible({ timeout: 60_000 });
}

/** Narrows Prospects to the records whose name holds `text`. */
async function find(page: Page, text: string) {
  await searchBox(page).fill(text);
  await expect(row(page, text).first()).toBeVisible({ timeout: 30_000 });
}

/** One of the record's More actions. */
async function act(page: Page, item: string) {
  await moreActions(page).click();
  await page.getByRole("menuitem", { name: item }).click();
}

/** The signed-in user's id, once the page is on recruit. */
const userIdOf = (page: Page) =>
  page.evaluate(() => Number(JSON.parse(localStorage.getItem("userData") ?? "{}").user_id));

/** The CRM app's own records (no `app`), reached with the page's session. */
async function crmAppOf(page: Page) {
  const asked = page.waitForRequest((r) => r.url().includes("/api/crm/"), { timeout: 60_000 });
  await page.goto(`${APP_HOST}${home(org)}/tags`);
  const base = `${(await asked).url().split("/api/crm/")[0]}/api/crm`;
  const token = await page.evaluate(() => localStorage.getItem("dm_token") ?? "");
  return async <T = Row>(method: string, path: string, data?: unknown): Promise<T> => {
    const response = await page.request.fetch(`${base}${path}`, {
      method,
      data,
      headers: { Authorization: `Token ${token}` },
    });
    if (response.status() === 404 && method === "DELETE") return undefined as T;
    if (!response.ok()) throw new Error(`${method} ${path} (CRM app) → HTTP ${response.status()}`);
    return (response.status() === 204 ? undefined : await response.json()) as T;
  };
}

/** A found student's synthetic `found`, on Instagram. */
const foundOn = (handle: string) => ({
  found: { platform: "instagram", handle, source: "E2E", basis: "E2E", at: "" },
});

/** A list page as the platform answers it: `count` in all, this page's `rows`. */
const pageOf = (rows: unknown[], count = rows.length, page = 1) => ({
  count,
  next_page: page * 50 < count ? page + 1 : null,
  previous_page: page > 1 ? page - 1 : null,
  results: rows,
});

const run = stamp();
const name = (what: string) => `E2E Pro ${what} ${run}`;

let crm: Crm;
let org: string;
const seeded = {} as {
  school: { id: string; name: string };
  tags: { id: number; name: string }[];
  /** Engaged, at the school, with three tags, graduating in 2027. */
  rich: Person;
  /** An untagged Inquiry with no email. */
  plain: Person;
  /** Found by an agent on a channel. */
  found: Person;
};

const seed = (body: Partial<Person> & { name: string }) =>
  crm.call<Person>("POST", "/persons/", body);

test.beforeEach(async ({ page }) => {
  org = await landOnHome(page);
  crm = await crmOf(page, org);
  if (seeded.rich) return;
  const school = await crm.school(name("School"));
  const tags = [];
  for (const t of ["Alpha", "Beta", "Gamma"]) tags.push(await crm.tag(name(`Tag ${t}`)));
  const rich = await seed({
    name: name("Rich"),
    primary_email: `e2e-pro-rich-${run}@example.com`,
    job_title: "E2E Nursing",
    organization: school.id,
    owner: crm.userId,
    lifecycle_stage: "qualified",
    unique_id: `E2E-SIS-${run}`,
    metadata: { graduation_year: "2027" },
  });
  for (const tag of tags) await crm.tagRecord("persons", rich.id, tag.id);
  Object.assign(seeded, {
    school: { id: school.id, name: school.name },
    tags: tags.map((t) => ({ id: t.id, name: t.name })),
    rich,
    plain: await seed({ name: name("Plain") }),
    found: await seed({ name: name("Found"), metadata: foundOn(`e2e_${run}`) }),
  });
});

test.afterAll(async ({ browser }) => {
  await sweep(browser);
  // The CRM app's copies, which recruit's sweep can't see.
  const context = await browser.newContext({ storageState: await sessionOf(browser, "admin") });
  try {
    const page = await context.newPage();
    org = await landOnHome(page);
    const crmApp = await crmAppOf(page);
    const { results } = await crmApp<{ results: Row[] }>(
      "GET",
      `/persons/?search=${encodeURIComponent("E2E Copy")}&page_size=100`,
    );
    for (const copy of results.filter((r) => String(r.name).startsWith("E2E Copy") && r.app === ""))
      await crmApp("DELETE", `/persons/${copy.id}/`);
  } finally {
    await context.close();
  }
});

test.describe("Journey 4: Prospects — the list", () => {
  test("pro-01: Prospects shows the platform’s count, “The students and families you are recruiting, plus your contacts at partner schools”, and 50 a page", async ({
    pageAs,
  }) => {
    const member = await pageAs("member");
    const asked = lists(member);
    await openProspects(member);
    await expect(member.getByRole("heading", { level: 1, name: /^Prospects/ })).toContainText(/\d/);
    await expect(
      main(member).getByText(
        "The students and families you are recruiting, plus your contacts at partner schools",
      ),
    ).toBeVisible();
    expect(asked.length).toBeGreaterThan(0);
    expect(asked.every((u) => u.searchParams.get("page_size") === "50")).toBe(true);
    // Active prospects only: a merged one is reached by link alone.
    expect(asked.every((u) => u.searchParams.get("active") === "true")).toBe(true);
    expect(await main(member).getByRole("row").count()).toBeLessThanOrEqual(51);
  });

  test("pro-02: its columns are Name with avatar and email, Stage, School, Intended program, Grad year, Counselor, Tags (two, then “+N”) and Created", async ({
    page,
  }) => {
    await openProspects(page);
    await expect(main(page).getByRole("columnheader")).toHaveText([
      "Name",
      "Stage",
      "School",
      "Intended program",
      "Grad year",
      "Counselor",
      "Tags",
      "Created",
    ]);
    await find(page, seeded.rich.name);
    const rich = row(page, seeded.rich.name);
    await expect(rich).toContainText(`e2e-pro-rich-${run}@example.com`);
    await expect(rich).toContainText("Engaged");
    await expect(rich.getByRole("link", { name: seeded.school.name })).toBeVisible();
    await expect(rich).toContainText("E2E Nursing");
    await expect(rich).toContainText("2027");
    await expect(rich).toContainText("(me)");
    await expect(rich).toContainText(seeded.tags[0].name);
    await expect(rich).toContainText(seeded.tags[1].name);
    await expect(rich).not.toContainText(seeded.tags[2].name);
    await expect(rich).toContainText("+1");
  });

  test("pro-03: a click or Enter on a row opens the prospect; the school link opens the school", async ({
    pageAs,
  }) => {
    const member = await pageAs("member");
    await openProspects(member);
    await find(member, seeded.rich.name);
    const record = new RegExp(`/prospects/${seeded.rich.id}$`);
    await row(member, seeded.rich.name).getByText(seeded.rich.name, { exact: true }).click();
    await expect(member).toHaveURL(record, { timeout: 30_000 });
    await openProspects(member);
    await find(member, seeded.rich.name);
    await row(member, seeded.rich.name).focus();
    await member.keyboard.press("Enter");
    await expect(member).toHaveURL(record, { timeout: 30_000 });
    await openProspects(member);
    await find(member, seeded.rich.name);
    await row(member, seeded.rich.name).getByRole("link", { name: seeded.school.name }).click();
    await expect(member).toHaveURL(new RegExp(`/schools/${seeded.school.id}$`), {
      timeout: 30_000,
    });
  });

  test("pro-04: “Search by name, email, program…” asks the platform after a pause, from page 1, over name, email, program and external id", async ({
    pageAs,
  }) => {
    const member = await pageAs("member");
    const asked = lists(member);
    await openProspects(member);
    await expect(searchBox(member)).toHaveAttribute(
      "placeholder",
      "Search by name, email, program…",
    );
    asked.length = 0;
    // Typed faster than the pause: one request, for the whole text. The row is on page 1 already.
    const whole = member.waitForRequest(
      (r) =>
        /\/api\/crm\/persons\/\?/.test(r.url()) &&
        new URL(r.url()).searchParams.get("search") === seeded.rich.name,
    );
    await searchBox(member).pressSequentially(seeded.rich.name, { delay: 30 });
    await whole;
    await expect(row(member, seeded.rich.name)).toBeVisible({ timeout: 30_000 });
    const searched = asked.filter((u) => u.searchParams.has("search"));
    expect(searched.map((u) => u.searchParams.get("search"))).toEqual([seeded.rich.name]);
    expect(searched[0].searchParams.get("page")).toBe("1");
    // Its email, its program (with the run, which only the name holds) and its external id.
    for (const text of [`e2e-pro-rich-${run}`, `Nursing ${run}`, `E2E-SIS-${run}`]) {
      await searchBox(member).fill(text);
      await expect(row(member, seeded.rich.name)).toBeVisible({ timeout: 30_000 });
      await expect(main(member).getByRole("row")).toHaveCount(2);
    }
  });

  test("pro-05: Stage offers All stages, Inquiry, Engaged, Applicant, Enrolled and Withdrawn, with its tip, and the platform filters", async ({
    pageAs,
  }) => {
    const member = await pageAs("member");
    const asked = lists(member);
    await openProspects(member);
    await expect(stageFilter(member)).toHaveText("All stages");
    await stageFilter(member).click();
    await expect(member.getByRole("option")).toHaveText([
      "All stages",
      "Inquiry",
      "Engaged",
      "Applicant",
      "Enrolled",
      "Withdrawn",
    ]);
    await member.keyboard.press("Escape");
    await main(member).getByRole("button", { name: "About stages" }).hover();
    await expect(
      member.getByText("Inquiry → Engaged → Applicant → Enrolled · Withdrawn"),
    ).toBeVisible();
    await searchBox(member).fill(run);
    await pick(member, stageFilter(member), "Engaged");
    await expect(row(member, seeded.rich.name)).toBeVisible({ timeout: 30_000 });
    await expect(row(member, seeded.plain.name)).toHaveCount(0);
    expect(asked.at(-1)?.searchParams.get("lifecycle_stage")).toBe("qualified");
  });

  test("pro-06: Counselor offers “Any counselor”, “<me> (me)” and members searched on the platform, and the platform filters", async ({
    page,
    pageAs,
  }) => {
    const member = await pageAs("member");
    await landOnHome(member);
    const theirs = await seed({ name: name(`Theirs ${stamp()}`), owner: await userIdOf(member) });
    const asked = lists(page);
    await openProspects(page);
    await searchBox(page).fill(run);
    await expect(counselorFilter(page)).toHaveText("Any counselor");
    await counselorFilter(page).click();
    await expect(page.getByRole("option").nth(1)).toContainText("(me)");
    const members = page.waitForRequest((r) => /\/api\/crm\/members\/\?.*query=E2E/.test(r.url()));
    await page.getByPlaceholder("Search counselors…").fill("E2E Member");
    await members;
    // Several members on the platform share the name.
    await expect(
      page.getByRole("option", { name: "E2E Member", exact: true }).first(),
    ).toBeVisible();
    await page.getByPlaceholder("Search counselors…").fill("");
    await page.getByRole("option", { name: /\(me\)$/ }).click();
    await expect(counselorFilter(page)).toContainText("(me)");
    await expect(row(page, seeded.rich.name)).toBeVisible({ timeout: 30_000 });
    await expect(row(page, theirs.name)).toHaveCount(0);
    expect(asked.at(-1)?.searchParams.get("owner")).toBe(String(crm.userId));
  });

  test("pro-07: Tag (“All tags”) searches the platform’s tags, never a first page cut short, and the platform filters", async ({
    pageAs,
  }) => {
    const member = await pageAs("member");
    const asked = lists(member);
    await openProspects(member);
    await searchBox(member).fill(run);
    await expect(tagFilter(member)).toHaveText("All tags");
    await tagFilter(member).click();
    const searched = member.waitForRequest(
      (r) => /\/api\/crm\/tags\/\?/.test(r.url()) && r.url().includes("name=E2E"),
    );
    await member.getByPlaceholder("Search tags…").fill(seeded.tags[2].name);
    await searched;
    await member.getByRole("option", { name: seeded.tags[2].name }).click();
    await expect(tagFilter(member)).toHaveText(seeded.tags[2].name);
    await expect(row(member, seeded.rich.name)).toBeVisible({ timeout: 30_000 });
    await expect(row(member, seeded.plain.name)).toHaveCount(0);
    expect(asked.at(-1)?.searchParams.get("tags")).toBe(String(seeded.tags[2].id));
  });

  test("pro-08: Origin “Found by an agent” (by default “Any origin”) lists only prospects an agent found", async ({
    pageAs,
  }) => {
    const member = await pageAs("member");
    const asked = lists(member);
    await openProspects(member);
    await searchBox(member).fill(run);
    await expect(originFilter(member)).toHaveText("Any origin");
    await pick(member, originFilter(member), "Found by an agent");
    await expect(row(member, seeded.found.name)).toBeVisible({ timeout: 30_000 });
    await expect(row(member, seeded.rich.name)).toHaveCount(0);
    expect(asked.at(-1)?.searchParams.get("metadata__has_key")).toBe("found");
  });

  test("pro-09: Clear resets the search and every filter", async ({ page }) => {
    await openProspects(page);
    const title = page.getByRole("heading", { level: 1, name: /^Prospects/ });
    await expect(title).toContainText(/\d/);
    const everyone = await title.textContent();
    await searchBox(page).fill(run);
    await pick(page, stageFilter(page), "Engaged");
    await pick(page, originFilter(page), "Found by an agent");
    await counselorFilter(page).click();
    await page.getByRole("option", { name: /\(me\)$/ }).click();
    await tagFilter(page).click();
    await page.getByPlaceholder("Search tags…").fill(seeded.tags[0].name);
    await page.getByRole("option", { name: seeded.tags[0].name }).click();
    await main(page).getByRole("button", { name: "Clear", exact: true }).click();
    await expect(searchBox(page)).toHaveValue("");
    await expect(stageFilter(page)).toHaveText("All stages");
    await expect(originFilter(page)).toHaveText("Any origin");
    await expect(counselorFilter(page)).toHaveText("Any counselor");
    await expect(tagFilter(page)).toHaveText("All tags");
    await expect(main(page).getByRole("button", { name: "Clear", exact: true })).toHaveCount(0);
    // The platform's unfiltered count again.
    await expect(title).toHaveText(everyone ?? "", { timeout: 30_000 });
  });

  test("pro-10: when nothing matches, “No prospects match these filters” says what to try, with Clear filters", async ({
    pageAs,
  }) => {
    const member = await pageAs("member");
    await openProspects(member);
    await searchBox(member).fill(`${run} nothing matches this`);
    await expect(
      main(member).getByRole("heading", { name: "No prospects match these filters" }),
    ).toBeVisible({ timeout: 30_000 });
    await expect(
      main(member).getByText("Try a different search, stage, counselor or tag."),
    ).toBeVisible();
    await main(member).getByRole("button", { name: "Clear filters" }).click();
    await expect(searchBox(member)).toHaveValue("");
  });

  test("pro-11: with no prospects at all, “No prospects yet”, its description and “Add your first prospect” show", async ({
    pageAs,
  }) => {
    const member = await pageAs("member");
    await member.route(/\/api\/crm\/persons\/\?/, (route) => route.fulfill({ json: pageOf([]) }));
    await openProspects(member);
    await expect(main(member).getByRole("heading", { name: "No prospects yet" })).toBeVisible({
      timeout: 30_000,
    });
    await expect(
      main(member).getByText(/^Prospects are the students and families you are recruiting/),
    ).toBeVisible();
    await main(member).getByRole("button", { name: "Add your first prospect" }).click();
    await expect(newDialog(member)).toBeVisible();
    await member.unrouteAll({ behavior: "ignoreErrors" });
  });

  test("pro-12: while the list loads the SDK spinner shows alone; a refetch announces “Loading prospects”", async ({
    pageAs,
  }) => {
    const member = await pageAs("member");
    let hold = true;
    await member.route(/\/api\/crm\/persons\/\?/, async (route) => {
      if (hold) await new Promise((done) => setTimeout(done, 2_000));
      await route.continue();
    });
    await member.goto(`${APP_HOST}${home(org)}/prospects`);
    await expect(main(member).getByRole("status", { name: "Loading prospects" })).toBeVisible({
      timeout: 60_000,
    });
    await expect(main(member).getByRole("table")).toHaveCount(0);
    await expect(main(member).getByRole("table")).toBeVisible({ timeout: 30_000 });
    await searchBox(member).fill(run);
    await expect(
      main(member).getByRole("status").filter({ hasText: "Loading prospects" }),
    ).toBeAttached();
    hold = false;
    await expect(row(member, seeded.rich.name)).toBeVisible({ timeout: 30_000 });
    await member.unrouteAll({ behavior: "ignoreErrors" });
  });

  test("pro-13: the pager reads “1–50 of N prospects”, with Previous page, Next page and “Page n”", async ({
    pageAs,
  }) => {
    const member = await pageAs("member");
    const rows = (from: number) =>
      Array.from({ length: 50 }, (_, i) => ({
        id: `e2e-pager-${from + i}`,
        app: "recruit",
        name: `E2E Pager ${from + i}`,
        lifecycle_stage: "lead",
        tags: [],
        active: true,
        created_at: new Date().toISOString(),
      }));
    const asked = lists(member);
    await member.route(/\/api\/crm\/persons\/\?/, (route) => {
      const page = Number(new URL(route.request().url()).searchParams.get("page") ?? 1);
      return route.fulfill({ json: pageOf(rows((page - 1) * 50), 120, page) });
    });
    await openProspects(member);
    await expect(main(member).getByText("1–50 of 120 prospects")).toBeVisible({ timeout: 30_000 });
    await expect(main(member).getByText("Page 1 of 3")).toBeVisible();
    await expect(main(member).getByRole("button", { name: "Previous page" })).toBeDisabled();
    await main(member).getByRole("button", { name: "Next page" }).click();
    await expect(main(member).getByText("51–100 of 120 prospects")).toBeVisible();
    await expect(main(member).getByText("Page 2 of 3")).toBeVisible();
    expect(asked.at(-1)?.searchParams.get("page")).toBe("2");
    await member.unrouteAll({ behavior: "ignoreErrors" });
  });

  test.describe("a list that fails", () => {
    test.use({ allowedConsoleErrors: [/status of 500/] });

    test("pro-14: a list that fails shows the platform’s message and Try again, never “No prospects yet”", async ({
      pageAs,
    }) => {
      const member = await pageAs("member");
      await member.route(/\/api\/crm\/persons\/\?/, (route) =>
        route.fulfill({ status: 500, json: { detail: "E2E: prospects are down." } }),
      );
      await openProspects(member);
      await expect(main(member).getByText("E2E: prospects are down.")).toBeVisible({
        timeout: 30_000,
      });
      await expect(main(member).getByText("No prospects yet")).toHaveCount(0);
      await member.unrouteAll({ behavior: "ignoreErrors" });
      await main(member).getByRole("button", { name: "Try again" }).click();
      await expect(main(member).getByRole("table")).toBeVisible({ timeout: 30_000 });
    });
  });

  test("pro-15: prospects merged into another leave the list, the search and the pickers, and stay reachable by link as Inactive", async ({
    page,
  }) => {
    const kept = await seed({ name: name(`Kept ${stamp()}`) });
    const gone = await seed({ name: name(`Merged ${stamp()}`) });
    await crm.call("POST", "/persons/merge/", { primary_id: kept.id, duplicate_ids: [gone.id] });
    await openProspects(page);
    await searchBox(page).fill(gone.name);
    await expect(main(page).getByText("No prospects match these filters")).toBeVisible({
      timeout: 30_000,
    });
    await page.keyboard.press("ControlOrMeta+k");
    const palette = page.getByRole("dialog", { name: "Search" });
    await palette.getByPlaceholder("Search prospects, schools, applications…").fill(gone.name);
    await expect(palette.getByText("No results")).toBeVisible({ timeout: 20_000 });
    await expect(palette.getByRole("option", { name: new RegExp(esc(gone.name)) })).toHaveCount(0);
    await page.keyboard.press("Escape");
    // A picker: Merge duplicates on another prospect.
    await openRecord(page, kept.id);
    await act(page, "Merge duplicates");
    const merge = page.getByRole("dialog", { name: /^Merge duplicates into/ });
    await merge.getByRole("searchbox", { name: "Search prospects to merge" }).fill(gone.name);
    await expect(merge.getByText("No matching prospects.")).toBeVisible({ timeout: 20_000 });
    await page.keyboard.press("Escape");
    await openRecord(page, gone.id);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(gone.name);
    await expect(header(page).getByRole("button", { name: "Inactive" })).toBeVisible();
  });
});

test.describe("Journey 4: Prospects — New prospect", () => {
  test("pro-16: New prospect opens from the button, a ?new=1 link or ⌘K, with focus on Name", async ({
    pageAs,
  }) => {
    const member = await pageAs("member");
    await openProspects(member);
    await main(member).getByRole("button", { name: "New prospect" }).first().click();
    await expect(newDialog(member).getByLabel("Name", { exact: true })).toBeFocused();
    await member.keyboard.press("Escape");
    await member.goto(`${APP_HOST}${home(org)}/prospects?new=1`);
    await expect(newDialog(member)).toBeVisible({ timeout: 60_000 });
    await expect(member).toHaveURL(/\/prospects$/);
    await member.keyboard.press("Escape");
    await member.keyboard.press("ControlOrMeta+k");
    await member
      .getByRole("dialog", { name: "Search" })
      .getByRole("option", { name: "New prospect" })
      .click();
    await expect(newDialog(member).getByLabel("Name", { exact: true })).toBeFocused({
      timeout: 30_000,
    });
  });

  test("pro-17: the dialog holds Name, Email, Phone, School (searched), Intended program, Graduation year, Entry term, Stage and Counselor", async ({
    pageAs,
  }) => {
    const member = await pageAs("member");
    await openProspects(member);
    await main(member).getByRole("button", { name: "New prospect" }).first().click();
    const dialog = newDialog(member);
    await expect(dialog.getByLabel("Name", { exact: true })).toHaveAttribute("required", "");
    for (const label of ["Email", "Phone", "Intended program"])
      await expect(dialog.getByLabel(label, { exact: true })).toHaveValue("");
    await expect(dialog.getByRole("combobox", { name: "Graduation year" })).toHaveText("Unknown");
    await expect(dialog.getByRole("combobox", { name: "Entry term" })).toHaveText("Undecided");
    await expect(dialog.getByRole("combobox", { name: "Stage" })).toHaveText("Inquiry");
    await expect(dialog.getByRole("button", { name: "Counselor", exact: true })).toContainText(
      "(me)",
    );
    const school = dialog.getByRole("button", { name: "School", exact: true });
    await expect(school).toHaveText("No school");
    const searched = member.waitForRequest(
      (r) => /\/api\/crm\/organizations\/\?/.test(r.url()) && r.url().includes("name=E2E"),
    );
    await school.click();
    await member.getByPlaceholder("Search schools…").fill(seeded.school.name);
    await searched;
    await member.getByRole("option", { name: seeded.school.name }).click();
    await expect(school).toHaveText(seeded.school.name);
  });

  test("pro-18: without a name Create prospect is disabled; while saving it shows the spinner", async ({
    pageAs,
  }) => {
    const member = await pageAs("member");
    await openProspects(member);
    await main(member).getByRole("button", { name: "New prospect" }).first().click();
    const create = newDialog(member).getByRole("button", { name: "Create prospect" });
    await expect(create).toBeDisabled();
    await newDialog(member).getByLabel("Name", { exact: true }).fill("   ");
    await expect(create).toBeDisabled();
    await newDialog(member)
      .getByLabel("Name", { exact: true })
      .fill(name(`Saving ${stamp()}`));
    await expect(create).toBeEnabled();
    let release = () => {};
    const held = new Promise<void>((done) => (release = done));
    await member.route(/\/api\/crm\/persons\/\?/, async (route) => {
      if (route.request().method() === "POST") await held;
      await route.continue();
    });
    await create.click();
    await expect(create).toBeDisabled();
    await expect(create.locator("svg")).toBeVisible();
    release();
    await expect(member).toHaveURL(/\/prospects\/[0-9a-f-]{36}$/, { timeout: 30_000 });
    await member.unrouteAll({ behavior: "ignoreErrors" });
  });

  test("pro-19: saving says “<name> added” and opens the new prospect", async ({ pageAs }) => {
    const member = await pageAs("member");
    const who = name(`Added ${stamp()}`);
    await openProspects(member);
    await main(member).getByRole("button", { name: "New prospect" }).first().click();
    await newDialog(member).getByLabel("Name", { exact: true }).fill(who);
    await newDialog(member).getByLabel("Email", { exact: true }).fill(`e2e-${run}@example.com`);
    await newDialog(member).getByRole("button", { name: "Create prospect" }).click();
    await expect(toast(member, `${who} added`)).toBeVisible({ timeout: 20_000 });
    await expect(member).toHaveURL(/\/prospects\/[0-9a-f-]{36}$/, { timeout: 30_000 });
    await expect(member.getByRole("heading", { level: 1, name: who })).toBeVisible();
  });

  test.describe("a create the platform refuses", () => {
    test.use({ allowedConsoleErrors: [/status of (400|403|500)/] });

    test("pro-20: a refusal shows the permission message for a 403, else the platform’s, else “Could not create this prospect”", async ({
      pageAs,
    }) => {
      const viewer = await pageAs("viewer");
      await openProspects(viewer);
      await main(viewer).getByRole("button", { name: "New prospect" }).first().click();
      await newDialog(viewer)
        .getByLabel("Name", { exact: true })
        .fill(name(`Refused ${stamp()}`));
      await newDialog(viewer).getByRole("button", { name: "Create prospect" }).click();
      await expect(toast(viewer, refused)).toBeVisible({ timeout: 20_000 });

      const member = await pageAs("member");
      await openProspects(member);
      for (const [answer, said] of [
        [
          { status: 400, json: { detail: "E2E: the platform refused this." } },
          "E2E: the platform refused this.",
        ],
        [{ status: 500, body: "<html>500</html>" }, "Could not create this prospect"],
      ] as const) {
        await member.route(/\/api\/crm\/persons\/\?/, (route) =>
          route.request().method() === "POST" ? route.fulfill(answer) : route.continue(),
        );
        await main(member).getByRole("button", { name: "New prospect" }).first().click();
        await newDialog(member)
          .getByLabel("Name", { exact: true })
          .fill(name(`Refused ${stamp()}`));
        await newDialog(member).getByRole("button", { name: "Create prospect" }).click();
        await expect(toast(member, said)).toBeVisible({ timeout: 20_000 });
        await expect(newDialog(member)).toBeVisible();
        await member.keyboard.press("Escape");
        await member.unrouteAll({ behavior: "ignoreErrors" });
      }
    });
  });
});

test.describe("Journey 4: Prospects — the record", () => {
  test("pro-21: the header shows the name in place, a stage select, “Linked to platform user #N” and “Inactive” with its meaning", async ({
    page,
  }) => {
    await openRecord(page, seeded.rich.id);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(seeded.rich.name);
    await expect(header(page).getByRole("combobox", { name: "Stage" })).toHaveText("Engaged");
    await expect(header(page).getByText(/^Linked to platform user/)).toHaveCount(0);
    await expect(header(page).getByRole("button", { name: "Inactive" })).toHaveCount(0);
    const linked = await seed({ name: name(`Linked ${stamp()}`) });
    await crm.call("POST", `/persons/${linked.id}/link-user/`, { user_id: crm.userId });
    await openRecord(page, linked.id);
    await expect(
      header(page).getByRole("button", { name: `Linked to platform user #${crm.userId}` }),
    ).toBeVisible();
    // The platform retires a prospect it links to a user.
    await header(page).getByRole("button", { name: "Inactive" }).hover();
    await expect(
      page.getByText("Archived — kept for history, no longer being recruited"),
    ).toBeVisible();
  });

  test("pro-22: a text field saves on Enter or on leaving it, Escape cancels, and an empty name is not saved", async ({
    pageAs,
  }) => {
    const member = await pageAs("member");
    const who = await seed({ name: name(`Inline ${stamp()}`) });
    await openRecord(member, who.id);
    const program = field(member, "Intended program");
    const box = program.getByRole("textbox", { name: "Intended program" });
    await value(member, "Intended program").click();
    await box.fill("E2E Biology");
    await box.press("Enter");
    await expect(value(member, "Intended program")).toHaveText("E2E Biology", { timeout: 20_000 });
    await value(member, "Intended program").click();
    await box.fill("E2E Chemistry");
    await member.keyboard.press("Tab");
    await expect(value(member, "Intended program")).toHaveText("E2E Chemistry", {
      timeout: 20_000,
    });
    await value(member, "Intended program").click();
    await box.fill("E2E Typed then dropped");
    await member.keyboard.press("Escape");
    await expect(value(member, "Intended program")).toHaveText("E2E Chemistry");
    await expect(value(member, "Intended program")).toBeFocused();
    // An emptied name sends nothing and keeps the name.
    let patches = 0;
    member.on("request", (r) => {
      if (r.method() === "PATCH" && r.url().includes(`/persons/${who.id}/`)) patches++;
    });
    const title = member.getByRole("heading", { level: 1 });
    await title.getByRole("button").click();
    await title.getByRole("textbox", { name: "Name" }).fill("");
    await title.getByRole("textbox", { name: "Name" }).press("Enter");
    await expect(title).toHaveText(who.name);
    expect(patches).toBe(0);
  });

  test("pro-23: Details holds Email as a mail link, Other emails, Phones, Intended program, School with Open, Counselor, Stage, External id, Do not contact, Tags, Created and Updated", async ({
    pageAs,
  }) => {
    const member = await pageAs("member");
    const email = `e2e-details-${run}@example.com`;
    const who = await seed({ name: name(`Details ${stamp()}`), primary_email: email });
    await openRecord(member, who.id);
    const details = main(member).getByRole("region", { name: "Details" });
    await expect(details.locator("dl").first().locator("dt")).toHaveText([
      "Email",
      "Other emails",
      "Phones",
      "Intended program",
      "School",
      "Counselor",
      "Stage",
      "External id",
      "Do not contact",
      "Tags",
      "Created",
      "Updated",
    ]);
    await expect(field(member, "Email").getByRole("link", { name: email })).toHaveAttribute(
      "href",
      `mailto:${email}`,
    );
    await expect(field(member, "Email").getByRole("button", { name: "Edit Email" })).toBeVisible();
    for (const [label, typed] of [
      ["Other emails", `e2e-a-${run}@example.com, e2e-b-${run}@example.com`],
      ["Phones", "+1 512 555 0101, +1 512 555 0102"],
    ]) {
      await value(member, label).click();
      await field(member, label).getByRole("textbox").fill(typed);
      await field(member, label).getByRole("textbox").press("Enter");
      await expect(value(member, label)).toHaveText(typed, { timeout: 20_000 });
    }
    const saved = await crm.call<Person>("GET", `/persons/${who.id}/`);
    expect(saved.emails).toEqual([`e2e-a-${run}@example.com`, `e2e-b-${run}@example.com`]);
    expect(saved.contact_numbers).toEqual(["+1 512 555 0101", "+1 512 555 0102"]);
    // The school is searched on the platform; then Open names it.
    const asked = member.waitForRequest((r) =>
      /\/api\/crm\/organizations\/\?.*name=E2E/.test(r.url()),
    );
    await field(member, "School").getByRole("button", { name: "No school" }).click();
    await member.getByPlaceholder("Search schools…").fill(seeded.school.name);
    await asked;
    await member.getByRole("option", { name: seeded.school.name }).click();
    await expect(
      field(member, "School").getByRole("link", { name: `Open ${seeded.school.name}` }),
    ).toHaveAttribute("href", `${home(org)}/schools/${seeded.school.id}`, { timeout: 20_000 });
    // The platform made the admin who seeded it its counselor; it names nobody on a row yet.
    await expect(field(member, "Counselor").locator("dd").getByRole("button")).toHaveText(
      `User #${crm.userId}`,
    );
    await expect(field(member, "Stage").getByRole("combobox", { name: "Stage" })).toHaveText(
      "Inquiry",
    );
    await field(member, "External id").getByRole("button", { name: "About External id" }).hover();
    await expect(member.getByText(/unique per platform\.$/)).toBeVisible();
    await expect(field(member, "Do not contact").getByRole("switch")).not.toBeChecked();
    await expect(field(member, "Tags").getByRole("button", { name: "Add tag" })).toBeVisible();
    await expect(field(member, "Updated").locator("dd")).toContainText(/ago|now/);
  });

  test.describe("an edit the platform refuses", () => {
    test.use({ allowedConsoleErrors: [/status of (400|403|500)/] });

    test("pro-24: a failed edit says “Could not save this change” or the permission message; a taken external id reads “Already in use on this platform” by the field", async ({
      pageAs,
    }) => {
      const member = await pageAs("member");
      const who = await seed({ name: name(`Refused edit ${stamp()}`) });
      const holder = await seed({
        name: name(`External id holder ${stamp()}`),
        unique_id: `E2E-TAKEN-${run}`,
      });
      await openRecord(member, who.id);
      const external = field(member, "External id");
      await value(member, "External id").click();
      await external.getByRole("textbox").fill(holder.unique_id ?? "");
      await external.getByRole("textbox").press("Enter");
      await expect(external.getByText("Already in use on this platform")).toBeVisible({
        timeout: 20_000,
      });
      // The editor stays open with what was typed.
      await expect(external.getByRole("textbox")).toHaveValue(holder.unique_id ?? "");
      await member.keyboard.press("Escape");
      for (const [answer, said] of [
        [{ status: 500, body: "<html>500</html>" }, "Could not save this change"],
        [{ status: 403, json: { detail: "Forbidden." } }, refused],
      ] as const) {
        await member.route(new RegExp(`/api/crm/persons/${who.id}/\\?`), (route) =>
          route.request().method() === "PATCH" ? route.fulfill(answer) : route.continue(),
        );
        await value(member, "Intended program").click();
        await field(member, "Intended program").getByRole("textbox").fill("E2E Refused");
        await field(member, "Intended program").getByRole("textbox").press("Enter");
        await expect(toast(member, said)).toBeVisible({ timeout: 20_000 });
        await member.keyboard.press("Escape");
        await member.unrouteAll({ behavior: "ignoreErrors" });
      }
    });
  });

  test("pro-25: Recruitment holds each field; a select reads “Not set”, a text field “e.g. …”, SMS and Email consent Yes, No or “Not recorded”, and clearing a field removes it", async ({
    pageAs,
  }) => {
    const member = await pageAs("member");
    const who = await seed({ name: name(`Recruitment ${stamp()}`) });
    await openRecord(member, who.id);
    const recruitment = main(member).getByRole("region", { name: "Details" }).locator("dl").nth(1);
    await expect(recruitment.locator("dt")).toHaveText([
      "Graduation year",
      "Entry term",
      "Entry type",
      "Residency",
      "GPA",
      "City",
      "State / region",
      "Country",
      "Parent / guardian",
      "Parent email",
      "SMS consent",
      "Email consent",
    ]);
    for (const label of ["Graduation year", "Entry term", "Entry type", "Residency"])
      await expect(field(member, label).getByRole("combobox", { name: label })).toHaveText(
        "Not set",
      );
    await expect(value(member, "GPA")).toHaveText("e.g. 3.7");
    await expect(value(member, "City")).toHaveText("e.g. Austin");
    for (const label of ["SMS consent", "Email consent"]) {
      const consent = field(member, label).getByRole("combobox", { name: label });
      await expect(consent).toHaveText("Not recorded");
      await consent.click();
      await expect(member.getByRole("option")).toHaveText(["Not recorded", "Yes", "No"]);
      await member.keyboard.press("Escape");
    }
    await field(member, "Entry type").getByRole("combobox").click();
    await expect(member.getByRole("option")).toHaveText([
      "Not set",
      "First-year",
      "Transfer",
      "Graduate",
      "International",
      "Continuing education",
    ]);
    await member.getByRole("option", { name: "Transfer" }).click();
    await value(member, "City").click();
    await field(member, "City").getByRole("textbox").fill("E2E Austin");
    await field(member, "City").getByRole("textbox").press("Enter");
    await expect(value(member, "City")).toHaveText("E2E Austin", { timeout: 20_000 });
    await pick(member, field(member, "Email consent").getByRole("combobox"), "Yes");
    await expect(field(member, "Email consent").getByRole("combobox")).toHaveText("Yes", {
      timeout: 20_000,
    });
    let metadata = (await crm.call<Person>("GET", `/persons/${who.id}/`)).metadata ?? {};
    expect(metadata).toMatchObject({
      entry_type: "transfer",
      city: "E2E Austin",
      email_consent: true,
      email_consent_by: await userIdOf(member),
    });
    expect(String(metadata.email_consent_at)).toMatch(/^\d{4}-\d\d-\d\dT/);
    // Cleared, a field leaves the record.
    await value(member, "City").click();
    await field(member, "City").getByRole("textbox").fill("");
    await field(member, "City").getByRole("textbox").press("Enter");
    await expect(value(member, "City")).toHaveText("e.g. Austin", { timeout: 20_000 });
    await pick(member, field(member, "Email consent").getByRole("combobox"), "Not recorded");
    await expect(field(member, "Email consent").getByRole("combobox")).toHaveText("Not recorded", {
      timeout: 20_000,
    });
    metadata = (await crm.call<Person>("GET", `/persons/${who.id}/`)).metadata ?? {};
    for (const key of ["city", "email_consent", "email_consent_at", "email_consent_by"])
      expect(Object.keys(metadata)).not.toContain(key);
  });

  test.describe("Do not contact and the CRM app’s copy", () => {
    test.use({ allowedConsoleErrors: [/status of 500/] });

    test("pro-26: Do not contact saves with its time; a found prospect’s copy in the CRM app is marked too, and a failure there says so", async ({
      pageAs,
    }) => {
      const member = await pageAs("member");
      const crmApp = await crmAppOf(member);
      const handle = `e2e_${run}_on`;
      const who = await seed({ name: name(`Stop ${stamp()}`), metadata: foundOn(handle) });
      const copy = await crmApp<Person>("POST", "/persons/", {
        name: `E2E Copy ${run} on`,
        unique_id: `instagram:${handle}`,
      });
      await openRecord(member, who.id);
      const stop = field(member, "Do not contact").getByRole("switch", { name: "Do not contact" });
      await stop.click();
      await expect(stop).toBeChecked({ timeout: 20_000 });
      await expect(field(member, "Do not contact").locator("dd")).toContainText(
        String(new Date().getFullYear()),
      );
      const metadata = (await crm.call<Person>("GET", `/persons/${who.id}/`)).metadata ?? {};
      expect(metadata.opted_out).toBe(true);
      expect(String(metadata.opted_out_at)).toMatch(/^\d{4}-\d\d-\d\dT/);
      await expect
        .poll(async () =>
          (await crmApp<Person>("GET", `/persons/${copy.id}/`)).tags.map((t) => t.name),
        )
        .toContain("Do not contact");

      // The CRM app down: saved here, and it says the copy wasn't.
      const other = `e2e_${run}_down`;
      const down = await seed({ name: name(`Stop down ${stamp()}`), metadata: foundOn(other) });
      await crmApp("POST", "/persons/", {
        name: `E2E Copy ${run} down`,
        unique_id: `instagram:${other}`,
      });
      await member.route(
        (url) => url.pathname.endsWith("/api/crm/persons/") && !url.searchParams.has("app"),
        (route) => route.fulfill({ status: 500, json: { detail: "E2E: the CRM app is down." } }),
      );
      await openRecord(member, down.id);
      await field(member, "Do not contact").getByRole("switch").click();
      await expect(
        toast(
          member,
          "Saved here, but the CRM app’s copy wasn’t updated: E2E: the CRM app is down.",
        ),
      ).toBeVisible({ timeout: 20_000 });
      await expect(field(member, "Do not contact").getByRole("switch")).toBeChecked();
      await member.unrouteAll({ behavior: "ignoreErrors" });
    });
  });

  test("pro-27: turning Do not contact off clears it here, and the CRM app’s copy keeps its mark", async ({
    pageAs,
  }) => {
    const member = await pageAs("member");
    const crmApp = await crmAppOf(member);
    const handle = `e2e_${run}_off`;
    const who = await seed({ name: name(`Resume ${stamp()}`), metadata: foundOn(handle) });
    const copy = await crmApp<Person>("POST", "/persons/", {
      name: `E2E Copy ${run} off`,
      unique_id: `instagram:${handle}`,
    });
    const marks = async () =>
      (await crmApp<Person>("GET", `/persons/${copy.id}/`)).tags.map((t) => t.name);
    await openRecord(member, who.id);
    const stop = field(member, "Do not contact").getByRole("switch", { name: "Do not contact" });
    await stop.click();
    await expect(stop).toBeChecked({ timeout: 20_000 });
    await expect.poll(marks).toContain("Do not contact");
    await stop.click();
    await expect(stop).not.toBeChecked({ timeout: 20_000 });
    const metadata = (await crm.call<Person>("GET", `/persons/${who.id}/`)).metadata ?? {};
    expect(Object.keys(metadata)).not.toContain("opted_out");
    expect(Object.keys(metadata)).not.toContain("opted_out_at");
    expect(await marks()).toContain("Do not contact");
  });

  test("pro-28: a found prospect shows the Found card and “Enrich from <channel>”, disabled while Do not contact is on", async ({
    page,
  }) => {
    await openRecord(page, seeded.found.id);
    const enrich = main(page).getByRole("button", { name: "Enrich from Instagram" });
    await expect(enrich).toBeEnabled();
    await field(page, "Do not contact").getByRole("switch").click();
    await expect(enrich).toBeDisabled({ timeout: 20_000 });
  });

  test("pro-29: the record’s tabs are Timeline, Applications, and Conversations when the prospect has chats", async ({
    pageAs,
  }) => {
    const member = await pageAs("member");
    await openRecord(member, seeded.plain.id);
    await expect(main(member).getByRole("tab")).toHaveText(["Timeline", "Applications"]);
    const chats = ["e2e-conversation-1", "e2e-conversation-2"];
    const chatty = await seed({
      name: name(`Chats ${stamp()}`),
      metadata: { conversations: chats },
    });
    await openRecord(member, chatty.id);
    await expect(main(member).getByRole("tab")).toHaveText([
      "Timeline",
      "Applications",
      "Conversations",
    ]);
    await main(member).getByRole("tab", { name: "Conversations" }).click();
    for (const [i, id] of chats.entries())
      await expect(
        tabPanel(member).getByRole("link", { name: `Conversation ${i + 1}` }),
      ).toHaveAttribute("href", `${home(org)}/conversations/${id}`);
  });

  test("pro-30: Applications pages the prospect’s applications with New application prefilled; with none it says so", async ({
    pageAs,
  }) => {
    const member = await pageAs("member");
    const who = await seed({ name: name(`Applicant ${stamp()}`) });
    await openRecord(member, who.id);
    await main(member).getByRole("tab", { name: "Applications" }).click();
    const panel = tabPanel(member);
    await expect(panel.getByRole("heading", { name: "No applications yet" })).toBeVisible({
      timeout: 30_000,
    });
    await expect(panel.getByText(`${who.name} has not started an application yet.`)).toBeVisible();
    const application = await crm.application(who.id, name(`Application ${stamp()}`));
    const asked: URL[] = [];
    member.on("request", (r) => {
      if (r.method() === "GET" && /\/api\/crm\/deals\/\?/.test(r.url()))
        asked.push(new URL(r.url()));
    });
    await openRecord(member, who.id);
    await main(member).getByRole("tab", { name: "Applications" }).click();
    await expect(panel.getByRole("columnheader")).toHaveText([
      "Application",
      "Status",
      "Est. net tuition",
      "Stage",
      "Decision deadline",
    ]);
    const line = panel.getByRole("row").filter({ hasText: application.title });
    await expect(line).toContainText("Open");
    await expect(line).toContainText("E2E Inquiry");
    await expect(panel.getByRole("link", { name: "New application" })).toHaveAttribute(
      "href",
      `${home(org)}/applications?new=1&person=${who.id}`,
    );
    expect(asked.at(-1)?.searchParams.get("person")).toBe(who.id);
    expect(asked.at(-1)?.searchParams.get("page_size")).toBe("50");
    // Past fifty, the platform's next page.
    await member.route(new RegExp(`/api/crm/deals/\\?.*person=${who.id}`), (route) => {
      const page = Number(new URL(route.request().url()).searchParams.get("page") ?? 1);
      return route.fulfill({ json: pageOf([application], 60, page) });
    });
    await openRecord(member, who.id);
    await main(member).getByRole("tab", { name: "Applications" }).click();
    await panel.getByRole("button", { name: "Next page" }).click();
    await expect(panel.getByText("51–60 of 60")).toBeVisible();
    expect(asked.at(-1)?.searchParams.get("page")).toBe("2");
    await member.unrouteAll({ behavior: "ignoreErrors" });
  });

  test.describe("a record that can’t be read", () => {
    test.use({ allowedConsoleErrors: [/status of (403|404|500)/] });

    test("pro-31: a prospect that no longer exists says so, with Back to Prospects", async ({
      pageAs,
    }) => {
      const member = await pageAs("member");
      const gone = await seed({ name: name(`Gone ${stamp()}`) });
      await crm.call("DELETE", `/persons/${gone.id}/`);
      await member.goto(`${APP_HOST}${home(org)}/prospects/${gone.id}`);
      await expect(
        member.getByRole("heading", { level: 1, name: "This prospect no longer exists" }),
      ).toBeVisible({ timeout: 60_000 });
      await expect(
        main(member).getByText("The record may have been deleted or merged into another prospect."),
      ).toBeVisible();
      await main(member).getByRole("link", { name: "Back to Prospects" }).click();
      await expect(member).toHaveURL(new RegExp(`${esc(home(org))}/prospects$`));
    });

    test("pro-32: a record that is refused or fails says so with the platform’s message and a way back, never an endless spinner", async ({
      pageAs,
    }) => {
      const member = await pageAs("member");
      for (const [answer, said] of [
        [
          { status: 500, json: { detail: "E2E: this record can’t be read." } },
          "E2E: this record can’t be read.",
        ],
        [{ status: 403, json: { detail: "Forbidden." } }, refused],
      ] as const) {
        await member.route(new RegExp(`/api/crm/persons/${seeded.plain.id}/\\?`), (route) =>
          route.fulfill(answer),
        );
        await member.goto(`${APP_HOST}${home(org)}/prospects/${seeded.plain.id}`);
        await expect(
          member.getByRole("heading", { level: 1, name: "Recruit couldn’t open this prospect" }),
        ).toBeVisible({ timeout: 60_000 });
        await expect(main(member).getByText(said)).toBeVisible();
        await expect(main(member).getByRole("link", { name: "Back to Prospects" })).toBeVisible();
        await member.unrouteAll({ behavior: "ignoreErrors" });
      }
      await main(member).getByRole("button", { name: "Try again" }).click();
      await expect(member.getByRole("heading", { level: 1 })).toHaveText(seeded.plain.name, {
        timeout: 30_000,
      });
    });
  });
});

test.describe("Journey 4: Prospects — invite, link, merge and delete", () => {
  test("pro-33: Invite to platform needs a primary email and no linked user, and says which is missing", async ({
    pageAs,
  }) => {
    const member = await pageAs("member");
    await openRecord(member, seeded.plain.id);
    await expect(invite(member)).toHaveAttribute(
      "aria-label",
      "Invite to platform — Add a primary email first",
    );
    await expect(invite(member)).toBeDisabled();
    const linked = await seed({
      name: name(`Linked invitee ${stamp()}`),
      primary_email: `e2e-linked-${run}@example.com`,
    });
    await crm.call("POST", `/persons/${linked.id}/link-user/`, { user_id: crm.userId });
    await openRecord(member, linked.id);
    await expect(invite(member)).toHaveAttribute(
      "aria-label",
      "Invite to platform — Already linked to a platform user",
    );
    await expect(invite(member)).toBeDisabled();
    await openRecord(member, seeded.rich.id);
    await expect(invite(member)).toBeEnabled();
  });

  test("pro-34: inviting asks “Invite <name> to the platform?” and confirms “Invitation sent to <email>”", async ({
    page,
  }) => {
    const email = `e2e-invite-${run}-${stamp()}@example.com`;
    const who = await seed({ name: name(`Invitee ${stamp()}`), primary_email: email });
    await openRecord(page, who.id);
    await invite(page).click();
    const ask = page.getByRole("alertdialog", { name: `Invite ${who.name} to the platform?` });
    await expect(ask).toContainText(`We’ll email an invitation to ${email}.`);
    await ask.getByRole("button", { name: "Send invitation" }).click();
    await expect(toast(page, `Invitation sent to ${email}`)).toBeVisible({ timeout: 20_000 });
  });

  test.describe("an invitation the platform refuses", () => {
    test.use({ allowedConsoleErrors: [/status of (403|409|422)/] });

    test("pro-35: a refused invitation says one already exists, the prospect is already linked, or the permission message", async ({
      page,
      pageAs,
    }) => {
      const who = await seed({
        name: name(`Invited twice ${stamp()}`),
        primary_email: `e2e-twice-${run}-${stamp()}@example.com`,
      });
      await crm.call("POST", `/persons/${who.id}/invite/`, {});
      await openRecord(page, who.id);
      await invite(page).click();
      const send = page.getByRole("alertdialog").getByRole("button", { name: "Send invitation" });
      await send.click();
      await expect(toast(page, "An invitation already exists for this prospect")).toBeVisible({
        timeout: 20_000,
      });
      await page.route(new RegExp(`/api/crm/persons/${who.id}/invite/`), (route) =>
        route.fulfill({
          status: 422,
          json: { detail: "Person already linked to a platform user." },
        }),
      );
      await send.click();
      await expect(toast(page, "This prospect is already linked to a platform user")).toBeVisible({
        timeout: 20_000,
      });
      await page.unrouteAll({ behavior: "ignoreErrors" });
      // CRM User holds no invitation right.
      const member = await pageAs("member");
      await openRecord(member, seeded.rich.id);
      await invite(member).click();
      await member
        .getByRole("alertdialog")
        .getByRole("button", { name: "Send invitation" })
        .click();
      await expect(toast(member, refused)).toBeVisible({ timeout: 20_000 });
    });
  });

  test("pro-36: only an admin in Admin mode is offered “Invite as admin”", async ({
    page,
    pageAs,
  }) => {
    await openRecord(page, seeded.rich.id);
    await invite(page).click();
    const ask = page.getByRole("alertdialog");
    await expect(ask.getByText("Invite as admin", { exact: true })).toBeVisible();
    await ask.getByRole("button", { name: "Cancel" }).click();
    const adminMode = page.getByRole("switch", { name: "Admin mode" });
    await adminMode.click();
    await expect(adminMode).not.toBeChecked();
    await invite(page).click();
    await expect(ask).toBeVisible();
    await expect(ask.getByText("Invite as admin")).toHaveCount(0);
    await ask.getByRole("button", { name: "Cancel" }).click();
    await adminMode.click();
    const member = await pageAs("member");
    await openRecord(member, seeded.rich.id);
    await invite(member).click();
    await expect(member.getByRole("alertdialog")).toBeVisible();
    await expect(member.getByRole("alertdialog").getByText("Invite as admin")).toHaveCount(0);
  });

  test.describe("a link the platform refuses", () => {
    test.use({ allowedConsoleErrors: [/status of 500/] });

    test("pro-37: Link to user offers members searched on the platform or a user id, and says what came of it", async ({
      pageAs,
    }) => {
      const member = await pageAs("member");
      const who = await seed({ name: name(`To link ${stamp()}`) });
      await openRecord(member, who.id);
      const memberId = await userIdOf(member);
      await act(member, "Link to user");
      const dialog = member.getByRole("dialog", { name: "Link to a platform user" });
      await expect(dialog).toContainText(
        `Connect ${who.name} to an account that already exists on this platform.`,
      );
      const typed = dialog.getByLabel("…or enter a user id");
      await typed.fill("12ab3");
      await expect(typed).toHaveValue("123");
      await typed.fill("");
      const asked = member.waitForRequest((r) =>
        /\/api\/crm\/members\/\?.*query=E2E/.test(r.url()),
      );
      await dialog.getByRole("button", { name: "Member", exact: true }).click();
      await member.getByPlaceholder("Search counselors…").fill("E2E Member");
      await asked;
      // The member links the prospect to their own account.
      await member.getByRole("option", { name: /\(me\)$/ }).click();
      await member.route(new RegExp(`/api/crm/persons/${who.id}/link-user/`), (route) =>
        route.fulfill({ status: 500, body: "<html>500</html>" }),
      );
      await dialog.getByRole("button", { name: "Link user" }).click();
      await expect(toast(member, "Could not link this prospect")).toBeVisible({ timeout: 20_000 });
      await member.unrouteAll({ behavior: "ignoreErrors" });
      await dialog.getByRole("button", { name: "Link user" }).click();
      await expect(toast(member, `${who.name} is now linked to user #${memberId}`)).toBeVisible({
        timeout: 20_000,
      });
      await expect(
        header(member).getByRole("button", { name: `Linked to platform user #${memberId}` }),
      ).toBeVisible({ timeout: 20_000 });
    });
  });

  test("pro-38: Merge duplicates searches active prospects on the platform; ticking some offers “Merge N records”", async ({
    pageAs,
  }) => {
    const member = await pageAs("member");
    const mark = stamp();
    const kept = await seed({ name: name(`Keeper ${mark}`) });
    const twins = [
      await seed({ name: name(`Twin A ${mark}`) }),
      await seed({ name: name(`Twin B ${mark}`) }),
    ];
    const asked = lists(member);
    await openRecord(member, kept.id);
    await act(member, "Merge duplicates");
    const dialog = member.getByRole("dialog", { name: `Merge duplicates into ${kept.name}` });
    await dialog.getByRole("searchbox", { name: "Search prospects to merge" }).fill(mark);
    for (const twin of twins)
      await expect(dialog.getByRole("checkbox", { name: `Merge ${twin.name}` })).toBeVisible({
        timeout: 20_000,
      });
    await expect(dialog.getByRole("checkbox", { name: `Merge ${kept.name}` })).toHaveCount(0);
    expect(asked.at(-1)?.searchParams.get("active")).toBe("true");
    expect(asked.at(-1)?.searchParams.get("search")).toBe(mark);
    await expect(dialog.getByRole("button", { name: "Merge records" })).toBeDisabled();
    await dialog.getByRole("checkbox", { name: `Merge ${twins[0].name}` }).check();
    await expect(dialog.getByRole("button", { name: "Merge 1 record" })).toBeEnabled();
    await dialog.getByRole("checkbox", { name: `Merge ${twins[1].name}` }).check();
    await expect(dialog.getByRole("button", { name: "Merge 2 records" })).toBeEnabled();
  });

  test("pro-39: with nobody to merge it says “There is no one else to merge yet.” or “No matching prospects.”", async ({
    pageAs,
  }) => {
    const member = await pageAs("member");
    const alone = await seed({ name: name(`Alone ${stamp()}`) });
    await openRecord(member, alone.id);
    // The platform has only this prospect.
    await member.route(/\/api\/crm\/persons\/\?/, (route) =>
      route.fulfill({ json: pageOf([alone]) }),
    );
    await act(member, "Merge duplicates");
    const dialog = member.getByRole("dialog", { name: `Merge duplicates into ${alone.name}` });
    await expect(dialog.getByText("There is no one else to merge yet.")).toBeVisible({
      timeout: 20_000,
    });
    await member.unrouteAll({ behavior: "ignoreErrors" });
    await dialog
      .getByRole("searchbox", { name: "Search prospects to merge" })
      .fill(`${run} nobody by this name`);
    await expect(dialog.getByText("No matching prospects.")).toBeVisible({ timeout: 20_000 });
  });

  test.describe("a merge the platform refuses", () => {
    test.use({ allowedConsoleErrors: [/status of 500/] });

    test("pro-40: “Merge these records?” says what moves and that the duplicates stay inactive; “Merged N records into <name>” confirms, a failure says so", async ({
      pageAs,
    }) => {
      const member = await pageAs("member");
      const mark = stamp();
      const kept = await seed({ name: name(`Survivor ${mark}`) });
      const twin = await seed({ name: name(`Copycat ${mark}`) });
      const moved = await crm.application(twin.id, name(`Moved application ${mark}`));
      await openRecord(member, kept.id);
      await act(member, "Merge duplicates");
      const dialog = member.getByRole("dialog", { name: /^Merge duplicates into/ });
      await expect(dialog).toContainText(
        `Their applications, activities and tags move to ${kept.name}, and the duplicates stay as inactive records.`,
      );
      await dialog.getByRole("searchbox", { name: "Search prospects to merge" }).fill(mark);
      await dialog.getByRole("checkbox", { name: `Merge ${twin.name}` }).check();
      await dialog.getByRole("button", { name: "Merge 1 record" }).click();
      const confirm = member.getByRole("alertdialog", { name: "Merge these records?" });
      await expect(confirm).toContainText(
        `The duplicate’s applications, activities and tags move to ${kept.name}, and the duplicate stays as an inactive record.`,
      );
      await member.route(/\/api\/crm\/persons\/merge\//, (route) =>
        route.fulfill({ status: 500, body: "<html>500</html>" }),
      );
      await confirm.getByRole("button", { name: "Merge records" }).click();
      await expect(toast(member, "Could not merge these prospects")).toBeVisible({
        timeout: 20_000,
      });
      await member.unrouteAll({ behavior: "ignoreErrors" });
      await dialog.getByRole("button", { name: "Merge 1 record" }).click();
      await confirm.getByRole("button", { name: "Merge records" }).click();
      await expect(toast(member, `Merged 1 record into ${kept.name}`)).toBeVisible({
        timeout: 20_000,
      });
      await main(member).getByRole("tab", { name: "Applications" }).click();
      await expect(tabPanel(member)).toContainText(moved.title, { timeout: 20_000 });
      await openRecord(member, twin.id);
      await expect(header(member).getByRole("button", { name: "Inactive" })).toBeVisible();
    });
  });

  test("pro-41: deleting a prospect with no applications asks “Delete <name>?”, says “<name> deleted” and opens Prospects", async ({
    pageAs,
  }) => {
    const member = await pageAs("member");
    const who = await seed({ name: name(`Delete me ${stamp()}`) });
    await openRecord(member, who.id);
    await act(member, "Delete prospect");
    const ask = member.getByRole("alertdialog", { name: `Delete ${who.name}?` });
    await expect(ask).toContainText(`${who.name} and their activities will be deleted.`);
    await ask.getByRole("button", { name: "Delete prospect" }).click();
    await expect(toast(member, `${who.name} deleted`)).toBeVisible({ timeout: 20_000 });
    await expect(member).toHaveURL(new RegExp(`${esc(home(org))}/prospects$`), {
      timeout: 30_000,
    });
  });

  test("pro-42: a prospect with applications can’t be deleted: the dialog says to delete or move them first, and nothing is deleted", async ({
    pageAs,
  }) => {
    const member = await pageAs("member");
    const who = await seed({ name: name(`Keep me ${stamp()}`) });
    await crm.application(who.id, name(`Holding application ${stamp()}`));
    await openRecord(member, who.id);
    await act(member, "Delete prospect");
    const ask = member.getByRole("alertdialog", { name: `Delete ${who.name}?` });
    await expect(ask).toContainText(
      `${who.name} has 1 application. Delete or move it first: a prospect with applications can’t be deleted.`,
    );
    await expect(ask.getByRole("button", { name: "Delete prospect" })).toBeDisabled();
    await ask.getByRole("button", { name: "Cancel" }).click();
    expect((await crm.call<Person>("GET", `/persons/${who.id}/`)).id).toBe(who.id);
  });

  test("pro-43: a counselor picker searches the platform’s members, always offers “<me> (me)” and “Unassigned”, and names others “User #N” until the platform does", async ({
    page,
    pageAs,
  }) => {
    const member = await pageAs("member");
    await landOnHome(member);
    const memberId = await userIdOf(member);
    const who = await seed({ name: name(`Counseled ${stamp()}`), owner: memberId });
    await openProspects(page);
    await find(page, who.name);
    await expect(row(page, who.name)).toContainText(`User #${memberId}`);
    await openRecord(page, who.id);
    const counselor = field(page, "Counselor").locator("dd").getByRole("button");
    await expect(counselor).toHaveText(`User #${memberId}`);
    await counselor.click();
    await expect(page.getByRole("option", { name: "Unassigned" })).toBeVisible();
    await expect(page.getByRole("option", { name: /\(me\)$/ })).toBeVisible();
    const asked = page.waitForRequest((r) => /\/api\/crm\/members\/\?.*query=E2E/.test(r.url()));
    await page.getByPlaceholder("Search counselors…").fill("E2E");
    await asked;
    await page.getByPlaceholder("Search counselors…").fill("");
    await page.getByRole("option", { name: /\(me\)$/ }).click();
    await expect(counselor).toContainText("(me)", { timeout: 20_000 });
    expect((await crm.call<Person>("GET", `/persons/${who.id}/`)).owner).toBe(crm.userId);
    await counselor.click();
    await page.getByRole("option", { name: "Unassigned" }).click();
    await expect(counselor).toHaveText("Unassigned", { timeout: 20_000 });
  });
});

test.describe("Journey 4: Prospects — roles and the phone", () => {
  test.describe("a Viewer and an Inviter", () => {
    test.use({ allowedConsoleErrors: [/status of 403/] });

    test("pro-44: a CRM Viewer sees every write control, and each write is refused with the permission message", async ({
      pageAs,
    }) => {
      const viewer = await pageAs("viewer");
      await openRecord(viewer, seeded.plain.id);
      await expect(moreActions(viewer)).toBeVisible();
      await expect(invite(viewer)).toBeVisible();
      await expect(field(viewer, "Tags").getByRole("button", { name: "Add tag" })).toBeVisible();
      const writes = [
        async () => {
          await value(viewer, "Intended program").click();
          await field(viewer, "Intended program").getByRole("textbox").fill("E2E Viewer edit");
          await field(viewer, "Intended program").getByRole("textbox").press("Enter");
        },
        () => pick(viewer, header(viewer).getByRole("combobox", { name: "Stage" }), "Engaged"),
        () => field(viewer, "Do not contact").getByRole("switch").click(),
        async () => {
          await act(viewer, "Delete prospect");
          await viewer
            .getByRole("alertdialog")
            .getByRole("button", { name: "Delete prospect" })
            .click();
        },
      ];
      for (const write of writes) {
        const answer = viewer.waitForResponse(
          (r) => r.request().method() !== "GET" && r.url().includes("/api/crm/"),
        );
        await write();
        expect((await answer).status()).toBe(403);
        await expect(toast(viewer, refused)).toBeVisible({ timeout: 20_000 });
        await viewer.keyboard.press("Escape");
        // Gone before the next write, so each refusal shows its own.
        await expect(toast(viewer, refused)).toHaveCount(0, { timeout: 20_000 });
      }
      expect((await crm.call<Person>("GET", `/persons/${seeded.plain.id}/`)).job_title).toBe("");
    });

    test("pro-45: a CRM Inviter sees the permission message where the platform refuses a list, never an empty one", async ({
      pageAs,
    }) => {
      const inviter = await pageAs("inviter");
      await openRecord(inviter, seeded.rich.id);
      // Its timeline and its applications are lists an Inviter may not read.
      await expect(main(inviter).getByText(refused).first()).toBeVisible({ timeout: 30_000 });
      await expect(
        main(inviter).getByText(
          "No activity yet. Log a call, schedule a visit, or leave a note above.",
        ),
      ).toHaveCount(0);
      await main(inviter).getByRole("tab", { name: "Applications" }).click();
      await expect(tabPanel(inviter).getByText(refused)).toBeVisible({
        timeout: 30_000,
      });
      await expect(tabPanel(inviter).getByText("No applications yet")).toHaveCount(0);
    });
  });

  test("pro-46: on a phone the table scrolls sideways, the toolbar wraps, and the record stacks into one column", async ({
    pageAs,
  }) => {
    const member = await pageAs("member", { viewport: { width: 390, height: 844 } });
    const overflow = () =>
      member.evaluate(
        () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
      );
    await openProspects(member);
    expect(await overflow()).toBeLessThanOrEqual(0);
    for (const control of [
      searchBox(member),
      stageFilter(member),
      counselorFilter(member),
      tagFilter(member),
      originFilter(member),
    ]) {
      await control.scrollIntoViewIfNeeded();
      await expect(control).toBeInViewport();
    }
    const scroller = main(member).getByRole("table").locator("xpath=..");
    expect(await scroller.evaluate((el) => el.scrollWidth > el.clientWidth)).toBe(true);
    await openRecord(member, seeded.rich.id);
    expect(await overflow()).toBeLessThanOrEqual(0);
    const details = await main(member).getByRole("region", { name: "Details" }).boundingBox();
    const tabs = await main(member).getByRole("tablist").boundingBox();
    expect(details && tabs && tabs.y >= details.y + details.height - 1).toBe(true);
  });
});
