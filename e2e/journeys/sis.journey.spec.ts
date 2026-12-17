/**
 * Journey 37 — Admit students into the SIS (spec 003): the invitation from an application and from
 * the enroll confirmation, a class at once, and each student's status. The actor is the CRM
 * Manager, but where a checkpoint names another. Records are `E2E`-named and swept before and after
 * the run; the invitations and the accounts sis-06 and sis-07 make stay on the throwaway platform
 * (plan, Complexity Tracking).
 */
import type { Locator, Page, Request } from "@playwright/test";
import { test, expect, allowConsole } from "../fixtures/test";
import { crmOf, sweep, type Crm } from "../fixtures/crm";
import { endpointOf, platformOf } from "../fixtures/agents";
import { APP_HOST, MAIN, home, landOnHome, stamp } from "../fixtures/session";
import {
  applicationOf,
  inviteFirst,
  linked,
  sisAddress,
  sisClass,
  sisFunnel,
  sisPlatform,
  student,
} from "../fixtures/sis";
import { formatDate } from "../../lib/crm/format";
import type { Deal, Person } from "../../lib/crm/types";
import { platformName } from "../../lib/iblai/platform-name";
import type { TenantEntry } from "../../lib/iblai/tenant";
import { buildSample } from "../../lib/recruit/sample/data";
import type { SisRecord } from "../../lib/recruit/sis";

/** The SIS the build under test names (sis-06, sis-13). */
const SIS = process.env.NEXT_PUBLIC_SIS_URL?.replace(/\/+$/, "");
const REFUSED = "E2E: the platform refused this.";
const HINT = "Invites them as a student; once they sign up with their email, the SIS lists them";

const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const main = (page: Page) => page.locator("#main-content");
const header = (page: Page) => main(page).locator("header").first();
const toast = (page: Page, text: string | RegExp) =>
  page.locator("[data-sonner-toast]").filter({ hasText: text });
const inviteButton = (page: Page) => main(page).getByRole("button", { name: "Invite to the SIS" });
const asked = (page: Page, person: Person) =>
  page.getByRole("alertdialog", { name: `Invite ${person.name} to the SIS?` });
const send = (page: Page, person: Person) =>
  asked(page, person).getByRole("button", { name: "Invite", exact: true }).click();
const enrollAsked = (page: Page) =>
  page.getByRole("alertdialog", { name: "Mark this application enrolled?" });
const box = (dialog: Locator, person: Person) =>
  dialog.getByRole("checkbox", { name: `Also invite ${person.name} to the SIS` });
const spinner = (scope: Locator) => scope.getByRole("status", { name: "Loading…" });
const step = (page: Page, stage: string) =>
  main(page)
    .getByRole("navigation", { name: "Funnel stage" })
    .getByRole("button", { name: new RegExp(esc(stage)) });

/** A request inviting a prospect, as the page sends one. */
const INVITE = (r: Request) =>
  r.method() === "POST" && /\/api\/crm\/persons\/[^/]+\/invite\/$/.test(new URL(r.url()).pathname);
const INVITE_URL = /\/api\/crm\/persons\/[^/]+\/invite\//;
const RECORDS_URL = /\/api\/crm\/deals\/\?.*metadata__has_key=sis_invitation/;

/** The invitations a page sends from now on. */
function invitations(page: Page): Request[] {
  const sent: Request[] = [];
  page.on("request", (r) => {
    if (INVITE(r)) sent.push(r);
  });
  return sent;
}

/** Who the page's user is, as recruit names them (hooks/use-session.ts). */
const whoAmI = (page: Page) =>
  page.evaluate(() => {
    const user = JSON.parse(localStorage.getItem("userData") ?? "{}") as Record<string, unknown>;
    return {
      id: Number(user.user_id),
      name: String(user.user_fullname || user.user_display_name || user.user_nicename || ""),
    };
  });

let crm: Crm;
let org: string;

test.beforeAll(async ({ browser }) => {
  await sweep(browser);
});

test.afterAll(async ({ browser }) => {
  await sweep(browser);
});

test.beforeEach(async ({ page }) => {
  org = await landOnHome(page);
  crm = await crmOf(page, org);
});

const dealOf = (id: number) => crm.call<Deal>("GET", `/deals/${id}/`);
const recordOf = async (id: number) =>
  (await dealOf(id)).metadata?.sis_invitation as SisRecord | undefined;
const linkToAdmin = (person: Person) =>
  crm.call("POST", `/persons/${person.id}/link-user/`, { user_id: crm.userId });

/** The record recruit leaves on an application: dated by the run's admin, or undated as a 409 leaves it. */
const recordOn = (deal: Deal, email: string, at: string | null = new Date().toISOString()) =>
  crm.call("PATCH", `/deals/${deal.id}/metadata/`, {
    sis_invitation: at
      ? { email, sent_at: at, sent_by: crm.userId, sent_by_name: "E2E Sender" }
      : { email, sent_at: null, sent_by: null, sent_by_name: null },
  });

/** A prospect's page, once its name shows. */
async function openProspect(page: Page, person: Person) {
  await page.goto(`${APP_HOST}${home(org)}/prospects/${person.id}`);
  await expect(page.getByRole("heading", { level: 1 })).toContainText(person.name, {
    timeout: 60_000,
  });
}

/** The application's page, once its title shows. */
async function openApplication(page: Page, deal: Deal) {
  await page.goto(`${APP_HOST}${home(org)}/applications/${deal.id}`);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(deal.title, {
    timeout: 60_000,
  });
}

const classRows = (page: Page, group: string) =>
  main(page).getByRole("row").filter({ hasText: group });
const selectPage = (page: Page) =>
  main(page).getByRole("checkbox", { name: "Select this page’s applications" });
const bulkButton = (page: Page) =>
  main(page).getByRole("button", { name: /^Invite to the SIS \(/ });
const statusSelect = (page: Page) => main(page).getByRole("combobox", { name: "Status" });
const tableView = (page: Page) =>
  main(page)
    .getByRole("group", { name: "Applications view" })
    .getByRole("button", { name: "Table" });
const upgrade = (page: Page) =>
  page
    .getByRole("dialog")
    .filter({ has: page.getByRole("heading", { name: /^(Choose|Change) Your Plan$/ }) });

async function showStatus(page: Page, status: string) {
  await statusSelect(page).click();
  await page.getByRole("option", { name: status, exact: true }).click();
  await expect(statusSelect(page)).toHaveText(status);
}

/** Applications as the table of the run's funnel at `status`, narrowed to a class's `rows`. */
async function openClass(page: Page, group: string, rows: number, status = "Enrolled") {
  await page.goto(`${APP_HOST}${home(org)}/applications`);
  await expect(tableView(page)).toBeVisible({ timeout: 60_000 });
  await tableView(page).click();
  const funnel = await sisFunnel(crm);
  await main(page).getByRole("button", { name: "Funnel", exact: true }).click();
  await page.getByPlaceholder("Search funnels…").fill(funnel.name);
  await page.getByRole("option", { name: funnel.name }).click();
  await showStatus(page, status);
  await main(page).getByRole("searchbox", { name: "Search applications" }).fill(group);
  await expect(classRows(page, group)).toHaveCount(rows, { timeout: 30_000 });
}

/** A class's students in the table's order: the selection takes them so, and the run sends them so. */
async function inRowOrder<T extends { person: Person }>(page: Page, group: string, students: T[]) {
  const names = await classRows(page, group).locator("td:nth-child(3)").allInnerTexts();
  return [...new Set(names.map((n) => n.trim()))].map((n) =>
    students.find((s) => s.person.name === n)!,
  );
}

/** Presses Invite to the SIS for what is selected, once the confirmation reads `title`. */
async function confirmClass(page: Page, title: string) {
  await bulkButton(page).click();
  const dialog = page.getByRole("dialog");
  await expect(dialog).toHaveAccessibleName(title, { timeout: 30_000 });
  return dialog;
}

/** A request the page sends, held until `release()`. */
async function hold(page: Page, url: RegExp) {
  let release = () => {};
  const held = new Promise<void>((resolve) => (release = resolve));
  await page.route(url, async (route) => {
    await held;
    await route.fallback();
  });
  return release;
}

/**
 * The table's own query at `size` a page, so a class of a few spans pages: the platform still pages
 * it, and "Select all" still reads every page (R10).
 */
async function pageAt(page: Page, size: number) {
  const { id } = await sisFunnel(crm);
  await page.route(
    (url) =>
      url.pathname.endsWith("/api/crm/deals/") &&
      url.searchParams.get("pipeline") === String(id) &&
      !url.searchParams.has("person"),
    (route) => {
      const url = new URL(route.request().url());
      url.searchParams.set("page_size", String(size));
      return route.continue({ url: url.toString() });
    },
  );
}

/** A mouse drag from a card to a column, in the steps dnd-kit needs to see it move. */
async function drag(page: Page, from: Locator, to: Locator) {
  await to.scrollIntoViewIfNeeded();
  const a = (await from.boundingBox())!;
  const b = (await to.boundingBox())!;
  await page.mouse.move(a.x + a.width / 2, a.y + 12);
  await page.mouse.down();
  await page.mouse.move(a.x + a.width / 2 + 12, a.y + 24, { steps: 4 });
  await page.mouse.move(b.x + b.width / 2, b.y + 80, { steps: 12 });
  await page.mouse.up();
}

test.describe("Journey 37: Admit students into the SIS — one student", () => {
  test("sis-01: an enrolled application whose student is Not invited offers Invite to the SIS, with its hint", async ({
    pageAs,
  }) => {
    const { deal } = await student(crm);
    const manager = await pageAs("manager");
    await openApplication(manager, deal);
    await expect(header(manager)).toContainText("Not invited");
    await expect(inviteButton(manager)).toBeEnabled();
    await inviteButton(manager).hover();
    await expect(manager.getByText(HINT, { exact: true })).toBeVisible();
  });

  test("sis-02: pressing it asks “Invite <name> to the SIS?”, naming the email and the platform, and sends nothing until confirmed", async ({
    pageAs,
  }) => {
    const { person, deal } = await student(crm);
    const manager = await pageAs("manager");
    const sent = invitations(manager);
    await openApplication(manager, deal);
    const entry = await manager.evaluate(
      (key) =>
        (JSON.parse(localStorage.getItem("tenants") ?? "[]") as TenantEntry[]).find(
          (t) => t.key === key,
        ) ?? null,
      org,
    );
    await inviteButton(manager).click();
    const ask = asked(manager, person);
    await expect(ask).toContainText(
      `We’ll invite ${person.primary_email} to ${platformName(org, entry)} as a student; once they sign up with that email, the SIS lists them. The platform emails them only if its notification settings send invitations.`,
    );
    await expect(ask.getByRole("button", { name: "Invite", exact: true })).toBeEnabled();
    await ask.getByRole("button", { name: "Cancel" }).click();
    await expect(ask).toBeHidden();
    expect(sent).toEqual([]);
  });

  test("sis-03: confirming says “Invited <email> to the SIS” under 30 s from the first press, and the application reads Invited with when and by whom", async ({
    pageAs,
  }) => {
    const { person, deal } = await student(crm);
    const manager = await pageAs("manager");
    await openApplication(manager, deal);
    const me = await whoAmI(manager);
    const started = Date.now();
    await inviteButton(manager).click();
    await send(manager, person);
    await expect(toast(manager, `Invited ${person.primary_email} to the SIS`)).toBeVisible({
      timeout: 30_000,
    });
    // SC-001: two presses, under 30 s.
    expect(Date.now() - started).toBeLessThan(30_000);
    const record = await recordOf(deal.id);
    expect(record).toMatchObject({
      email: person.primary_email,
      sent_by: me.id,
      sent_by_name: me.name,
    });
    await expect(header(manager)).toContainText(
      `Invited to the SIS · ${formatDate(record!.sent_at)} by ${me.name}`,
      { timeout: 20_000 },
    );
    await expect(inviteButton(manager)).toHaveCount(0);
  });

  test.describe("an invitation the platform refuses", () => {
    test.use({ allowedConsoleErrors: [/status of 400/] });

    test("sis-04: a refusal says the platform’s message, else “Could not send the invitation”, where they acted, and nothing reads Invited", async ({
      pageAs,
    }) => {
      const { person, deal } = await student(crm);
      const manager = await pageAs("manager");
      await openApplication(manager, deal);
      for (const [answer, said] of [
        [{ detail: REFUSED }, REFUSED],
        [{}, "Could not send the invitation"],
      ] as const) {
        await manager.route(INVITE_URL, (route) => route.fulfill({ status: 400, json: answer }));
        await inviteButton(manager).click();
        await send(manager, person);
        await expect(toast(manager, said)).toBeVisible({ timeout: 20_000 });
        await expect(asked(manager, person)).toBeHidden();
        await expect(header(manager)).toContainText("Not invited");
        await manager.unrouteAll({ behavior: "ignoreErrors" });
      }
      await expect(inviteButton(manager)).toBeEnabled();
      expect(await recordOf(deal.id)).toBeUndefined();
    });
  });

  test.describe("an invitation already waiting", () => {
    test.use({ allowedConsoleErrors: [/status of 409/] });

    test("sis-05: an invitation the platform already holds reads “An invitation is already waiting for <email>”, and the application reads Invited with no date", async ({
      pageAs,
    }) => {
      const { person, deal } = await student(crm);
      await inviteFirst(crm, person.id);
      const manager = await pageAs("manager");
      await openApplication(manager, deal);
      await inviteButton(manager).click();
      await send(manager, person);
      await expect(
        toast(manager, `An invitation is already waiting for ${person.primary_email}`),
      ).toBeVisible({ timeout: 20_000 });
      await expect(header(manager).getByText("Invited to the SIS", { exact: true })).toBeVisible({
        timeout: 20_000,
      });
      await expect(header(manager)).not.toContainText("Invited to the SIS ·");
      // The merge patch deletes the nulls: a 409's record holds the email alone.
      expect(await recordOf(deal.id)).toEqual({ email: person.primary_email });
    });
  });

  test("sis-06: once the invited student signs up, the prospect is linked within 90 s and the application reads In the SIS; only an admin is offered Open in the SIS, and the platform lists the student as neither admin nor staff", async ({
    page,
    pageAs,
  }) => {
    test.slow();
    if (!SIS) throw new Error("sis-06 needs NEXT_PUBLIC_SIS_URL, as the build under test has it");
    const { person, deal } = await student(crm);
    const manager = await pageAs("manager");
    await openApplication(manager, deal);
    await inviteButton(manager).click();
    await send(manager, person);
    await expect(toast(manager, `Invited ${person.primary_email} to the SIS`)).toBeVisible({
      timeout: 30_000,
    });
    const platform = await sisPlatform(page, org);
    await platform.account(person.primary_email!);
    // SC-005: linked within 90 s.
    await linked(crm, person.id);
    await openApplication(manager, deal);
    await expect(header(manager)).toContainText("In the SIS");
    await expect(main(manager).getByRole("button", { name: "Reopen" })).toBeVisible();
    await expect(inviteButton(manager)).toHaveCount(0);
    await expect(main(manager).getByRole("link", { name: "Open in the SIS" })).toHaveCount(0);
    await openApplication(page, deal);
    const open = main(page).getByRole("link", { name: "Open in the SIS" });
    await expect(open).toHaveAttribute("href", `${SIS}/platform/${org}/students`);
    await expect(open).toHaveAttribute("target", "_blank");
    // Present and false: a missing field would read as false too.
    expect(await platform.user(person.primary_email!)).toMatchObject({
      is_admin: false,
      is_staff: false,
    });
  });

  test("sis-07: a student whose email already has an account joins at once when invited, and the application reads In the SIS once linked", async ({
    page,
    pageAs,
  }) => {
    test.slow();
    const email = sisAddress();
    await (await sisPlatform(page, org)).account(email);
    const { person, deal } = await student(crm, { email });
    const manager = await pageAs("manager");
    await openApplication(manager, deal);
    await inviteButton(manager).click();
    await send(manager, person);
    await expect(toast(manager, `Invited ${email} to the SIS`)).toBeVisible({ timeout: 30_000 });
    await linked(crm, person.id);
    await openApplication(manager, deal);
    await expect(header(manager)).toContainText("In the SIS");
    await expect(inviteButton(manager)).toHaveCount(0);
  });

  test("sis-08: a prospect already linked to an account reads In the SIS on each enrolled application, and no invitation is offered", async ({
    pageAs,
  }) => {
    const { person, deal } = await student(crm);
    const second = await applicationOf(crm, person);
    await linkToAdmin(person);
    const manager = await pageAs("manager");
    for (const each of [second, deal]) {
      await openApplication(manager, each);
      await expect(header(manager)).toContainText("In the SIS");
      await expect(main(manager).getByRole("button", { name: "Reopen" })).toBeVisible();
      await expect(inviteButton(manager)).toHaveCount(0);
    }
  });

  test("sis-09: a prospect without a primary email disables Invite to the SIS with “Add a primary email first”", async ({
    pageAs,
  }) => {
    const { deal } = await student(crm, { email: null });
    const manager = await pageAs("manager");
    await openApplication(manager, deal);
    await expect(inviteButton(manager)).toBeDisabled();
    await inviteButton(manager).hover();
    await expect(manager.getByText("Add a primary email first", { exact: true })).toBeVisible();
  });

  test("sis-10: a prospect marked Do not contact disables Invite to the SIS with “<name> is marked Do not contact”", async ({
    pageAs,
  }) => {
    const { person, deal } = await student(crm, { doNotContact: true });
    const manager = await pageAs("manager");
    await openApplication(manager, deal);
    await expect(inviteButton(manager)).toBeDisabled();
    await inviteButton(manager).hover();
    await expect(
      manager.getByText(`${person.name} is marked Do not contact`, { exact: true }),
    ).toBeVisible();
  });

  test("sis-11: an open or a withdrawn application offers no Invite to the SIS", async ({
    pageAs,
  }) => {
    const manager = await pageAs("manager");
    for (const [application, action] of [
      ["open", "Mark enrolled"],
      ["withdrawn", "Reopen"],
    ] as const) {
      const { deal } = await student(crm, { application });
      await openApplication(manager, deal);
      await expect(main(manager).getByRole("button", { name: action })).toBeVisible();
      await expect(inviteButton(manager)).toHaveCount(0);
      await expect(header(manager)).not.toContainText("Not invited");
    }
  });

  test.describe("a right the platform refuses", () => {
    test.use({ allowedConsoleErrors: [/status of 403/] });

    test("sis-12: a CRM User’s invitation is refused with the permission message", async ({
      pageAs,
    }) => {
      const { person, deal } = await student(crm);
      const member = await pageAs("member");
      await openApplication(member, deal);
      await inviteButton(member).click();
      await send(member, person);
      await expect(toast(member, "You don’t have permission to do that")).toBeVisible({
        timeout: 20_000,
      });
      await expect(header(member)).toContainText("Not invited");
      expect(await recordOf(deal.id)).toBeUndefined();
    });
  });

  test("sis-13: an admin in Admin mode is offered no admin or staff choice, and the invitation asks for neither", async ({
    page,
  }) => {
    const { person, deal } = await student(crm);
    await openApplication(page, deal);
    await expect(page.getByRole("switch", { name: "Admin mode" })).toBeChecked();
    await inviteButton(page).click();
    const ask = asked(page, person);
    await expect(ask).toContainText(person.primary_email!);
    await expect(ask.getByRole("checkbox")).toHaveCount(0);
    await expect(ask.getByRole("switch")).toHaveCount(0);
    await expect(ask).not.toContainText(/\b(admin|staff)\b/i);
    const sent = page.waitForRequest(INVITE);
    await ask.getByRole("button", { name: "Invite", exact: true }).click();
    expect((await sent).postDataJSON()).toEqual(
      SIS ? { redirect_to: `${SIS}/platform/${org}` } : {},
    );
    await expect(toast(page, `Invited ${person.primary_email} to the SIS`)).toBeVisible({
      timeout: 30_000,
    });
  });
});

test.describe("Journey 37: Admit students into the SIS — the enroll, withdraw and reopen confirmations", () => {
  test.describe("an invitation refused after the move", () => {
    test.use({ allowedConsoleErrors: [/status of 400/] });

    test("sis-15: the enroll confirmation, from a card dropped on Enrolled, the stepper or Mark enrolled, holds “Also invite <name> to the SIS”, checked, once its reads are in; confirming enrolls, then invites, and a refused invitation says the move went through without it", async ({
      pageAs,
    }) => {
      test.slow();
      const manager = await pageAs("manager");
      const funnel = await sisFunnel(crm);
      const enrolled = funnel.stages.find((s) => s.is_won)!.name;
      const move = manager.getByRole("alertdialog", { name: `Move to ${enrolled}?` });

      // A card dropped on Enrolled: the Spinner until the student's reads are in, Confirm alone disabled.
      const dropped = await student(crm, { application: "open" });
      let release!: () => void;
      const held = new Promise<void>((resolve) => (release = resolve));
      await manager.route(RECORDS_URL, async (route) => {
        await held;
        await route.fallback();
      });
      await manager.goto(`${APP_HOST}${home(org)}/applications`);
      // No count in the heading to wait for: the platform may have no default funnel.
      const board = main(manager)
        .getByRole("group", { name: "Applications view" })
        .getByRole("button", { name: "Board" });
      await expect(board).toBeVisible({ timeout: 60_000 });
      await board.click();
      const picker = main(manager).getByRole("button", { name: "Funnel", exact: true });
      await picker.click();
      await manager.getByPlaceholder("Search funnels…").fill(funnel.name);
      await manager.getByRole("option", { name: funnel.name }).click();
      await expect(picker).toHaveText(funnel.name);
      await main(manager)
        .getByRole("searchbox", { name: "Search applications" })
        .fill(dropped.deal.title);
      const card = main(manager).getByRole("button", {
        name: new RegExp(`^${esc(dropped.deal.title)}`),
      });
      await expect(card).toBeVisible({ timeout: 30_000 });
      await drag(manager, card, main(manager).getByRole("region", { name: `${enrolled} stage` }));
      await expect(spinner(move)).toBeVisible();
      await expect(move.getByRole("button", { name: "Move", exact: true })).toBeDisabled();
      await expect(move.getByRole("button", { name: "Cancel" })).toBeEnabled();
      release();
      await expect(box(move, dropped.person)).toBeChecked({ timeout: 20_000 });
      await expect(spinner(move)).toHaveCount(0);
      await move.getByRole("button", { name: "Cancel" }).click();
      await manager.unrouteAll({ behavior: "ignoreErrors" });
      expect((await dealOf(dropped.deal.id)).status).toBe("open");

      // The stepper's Enrolled stage: the record has read the status already, so the box is there at once.
      const stepped = await student(crm, { application: "open" });
      await openApplication(manager, stepped.deal);
      await step(manager, enrolled).click();
      await expect(box(move, stepped.person)).toBeChecked();
      await move.getByRole("button", { name: "Cancel" }).click();
      expect((await dealOf(stepped.deal.id)).status).toBe("open");

      // Mark enrolled, confirmed: the move, then the invitation.
      const marked = await student(crm, { application: "open" });
      const order: string[] = [];
      manager.on("request", (r) => {
        if (r.method() === "POST" && r.url().includes(`/deals/${marked.deal.id}/won/`))
          order.push("enrolled");
        if (INVITE(r)) order.push("invited");
      });
      await openApplication(manager, marked.deal);
      await main(manager).getByRole("button", { name: "Mark enrolled" }).click();
      await expect(box(enrollAsked(manager), marked.person)).toBeChecked();
      await enrollAsked(manager).getByRole("button", { name: "Mark enrolled" }).click();
      await expect(toast(manager, "Application marked enrolled")).toBeVisible({ timeout: 20_000 });
      await expect(toast(manager, `Invited ${marked.person.primary_email} to the SIS`)).toBeVisible(
        { timeout: 30_000 },
      );
      expect(order).toEqual(["enrolled", "invited"]);
      await expect(header(manager)).toContainText("Invited to the SIS ·", { timeout: 20_000 });

      // A refused invitation: enrolled all the same, and Invite to the SIS stays.
      const refused = await student(crm, { application: "open" });
      await manager.route(INVITE_URL, (route) =>
        route.fulfill({ status: 400, json: { detail: REFUSED } }),
      );
      await openApplication(manager, refused.deal);
      await main(manager).getByRole("button", { name: "Mark enrolled" }).click();
      await expect(box(enrollAsked(manager), refused.person)).toBeChecked();
      await enrollAsked(manager).getByRole("button", { name: "Mark enrolled" }).click();
      await expect(
        toast(manager, `Marked enrolled, but the invitation wasn’t sent: ${REFUSED}`),
      ).toBeVisible({ timeout: 20_000 });
      expect((await dealOf(refused.deal.id)).status).toBe("won");
      await expect(header(manager)).toContainText("Not invited", { timeout: 20_000 });
      await expect(inviteButton(manager)).toBeEnabled();
      await manager.unrouteAll({ behavior: "ignoreErrors" });
    });
  });

  test("sis-33: where no invitation goes, the enroll confirmation holds no box and says why: who invites, for a CRM User; the block, for a student without an email or marked Do not contact", async ({
    pageAs,
  }) => {
    const member = await pageAs("member");
    const manager = await pageAs("manager");
    const cases: [Page, { person: Person; deal: Deal }, (p: Person) => string][] = [
      [
        member,
        await student(crm, { application: "open" }),
        (p) => `A CRM Manager or an admin invites ${p.name} into the SIS`,
      ],
      [
        manager,
        await student(crm, { application: "open", email: null }),
        () => "Add a primary email first",
      ],
      [
        manager,
        await student(crm, { application: "open", doNotContact: true }),
        (p) => `${p.name} is marked Do not contact`,
      ],
    ];
    for (const [page, { person, deal }, why] of cases) {
      await openApplication(page, deal);
      await main(page).getByRole("button", { name: "Mark enrolled" }).click();
      const sure = enrollAsked(page);
      await expect(sure.getByText(why(person), { exact: true })).toBeVisible({ timeout: 20_000 });
      await expect(sure.getByRole("checkbox")).toHaveCount(0);
      await sure.getByRole("button", { name: "Cancel" }).click();
    }
  });

  test("sis-16: withdrawing or reopening the application of a student Invited or In the SIS says that the invitation, or the place, stays", async ({
    pageAs,
  }) => {
    const invited = await student(crm);
    await crm.call("PATCH", `/deals/${invited.deal.id}/metadata/`, {
      sis_invitation: {
        email: invited.person.primary_email,
        sent_at: new Date().toISOString(),
        sent_by: crm.userId,
        sent_by_name: "E2E Sender",
      },
    });
    const joined = await student(crm);
    await linkToAdmin(joined.person);
    const withdrawn = (await sisFunnel(crm)).stages.find((s) => s.is_lost)!.name;
    const manager = await pageAs("manager");
    for (const [{ deal }, note] of [
      [
        invited,
        `${invited.person.name}’s invitation to the SIS stays: the platform can’t withdraw it.`,
      ],
      [joined, `${joined.person.name} stays in the SIS; the SIS’s staff end a membership there.`],
    ] as const) {
      await openApplication(manager, deal);
      await main(manager).getByRole("button", { name: "Reopen" }).click();
      const reopen = manager.getByRole("alertdialog", { name: "Reopen this application?" });
      await expect(reopen).toContainText(note, { timeout: 20_000 });
      await reopen.getByRole("button", { name: "Cancel" }).click();
      await step(manager, withdrawn).click();
      const why = manager.getByRole("dialog", { name: "Mark this application withdrawn?" });
      await expect(why).toContainText(note, { timeout: 20_000 });
      await why.getByRole("button", { name: "Cancel" }).click();
      expect((await dealOf(deal.id)).status).toBe("won");
    }
  });

  test.describe("an invitation the application doesn’t record", () => {
    test.use({ allowedConsoleErrors: allowConsole(/status of 400/, /status of 409/) });

    test("sis-34: an invitation sent but not recorded says so where they acted, from the button and from the enroll confirmation; the application reads Not invited, and inviting again records it as waiting", async ({
      pageAs,
    }) => {
      const manager = await pageAs("manager");
      const unrecorded = (person: Person) =>
        `Invited ${person.primary_email} to the SIS, but it wasn’t recorded on the application: ${REFUSED}`;
      const failWrites = (deal: Deal) =>
        manager.route(new RegExp(`/api/crm/deals/${deal.id}/metadata/`), (route) =>
          route.request().method() === "PATCH"
            ? route.fulfill({ status: 400, json: { detail: REFUSED } })
            : route.fallback(),
        );

      // From the button; pressed again, the platform's invitation is found waiting and recorded.
      const pressed = await student(crm);
      await failWrites(pressed.deal);
      await openApplication(manager, pressed.deal);
      await inviteButton(manager).click();
      await send(manager, pressed.person);
      await expect(toast(manager, unrecorded(pressed.person))).toBeVisible({ timeout: 30_000 });
      await expect(header(manager)).toContainText("Not invited");
      await manager.unrouteAll({ behavior: "ignoreErrors" });
      await inviteButton(manager).click();
      await send(manager, pressed.person);
      await expect(
        toast(manager, `An invitation is already waiting for ${pressed.person.primary_email}`),
      ).toBeVisible({ timeout: 20_000 });
      await expect(header(manager).getByText("Invited to the SIS", { exact: true })).toBeVisible({
        timeout: 20_000,
      });
      expect(await recordOf(pressed.deal.id)).toEqual({ email: pressed.person.primary_email });

      // From the enroll confirmation.
      const enrolling = await student(crm, { application: "open" });
      await failWrites(enrolling.deal);
      await openApplication(manager, enrolling.deal);
      await main(manager).getByRole("button", { name: "Mark enrolled" }).click();
      await expect(box(enrollAsked(manager), enrolling.person)).toBeChecked();
      await enrollAsked(manager).getByRole("button", { name: "Mark enrolled" }).click();
      await expect(toast(manager, unrecorded(enrolling.person))).toBeVisible({ timeout: 30_000 });
      await expect(header(manager)).toContainText("Not invited", { timeout: 20_000 });
      await expect(inviteButton(manager)).toBeEnabled();
      await manager.unrouteAll({ behavior: "ignoreErrors" });
      expect(await recordOf(enrolling.deal.id)).toBeUndefined();
    });
  });

  test.describe("a status that can’t be read", () => {
    test.use({ allowedConsoleErrors: [/status of 500/] });

    test("sis-35: when the student’s records can’t be read, the application says so with no Invite to the SIS, and the enroll confirmation says so in the box’s place and still enrolls, inviting no one", async ({
      pageAs,
    }) => {
      const manager = await pageAs("manager");
      const failed = "Couldn’t read the SIS status: E2E: the platform failed.";
      await manager.route(RECORDS_URL, (route) =>
        route.fulfill({ status: 500, json: { detail: "E2E: the platform failed." } }),
      );

      const { deal } = await student(crm);
      await openApplication(manager, deal);
      await expect(header(manager)).toContainText(failed);
      await expect(main(manager).getByRole("button", { name: "Reopen" })).toBeVisible();
      await expect(inviteButton(manager)).toHaveCount(0);

      const enrolling = await student(crm, { application: "open" });
      const sent = invitations(manager);
      await openApplication(manager, enrolling.deal);
      await main(manager).getByRole("button", { name: "Mark enrolled" }).click();
      const sure = enrollAsked(manager);
      await expect(sure.getByText(failed, { exact: true })).toBeVisible({ timeout: 20_000 });
      await expect(sure.getByRole("checkbox")).toHaveCount(0);
      const prospectWritten = manager.waitForResponse(
        (r) =>
          r.request().method() === "PATCH" && r.url().includes(`/persons/${enrolling.person.id}/`),
      );
      await sure.getByRole("button", { name: "Mark enrolled" }).click();
      await expect(toast(manager, "Application marked enrolled")).toBeVisible({ timeout: 20_000 });
      await prospectWritten;
      // An invitation would leave right after the prospect's write.
      await expect(manager.waitForRequest(INVITE, { timeout: 3_000 })).rejects.toThrow();
      expect(sent).toEqual([]);
      expect((await dealOf(enrolling.deal.id)).status).toBe("won");
      // The closing audit would land on the toast's own exit, ~4 s on, and read it mid-fade.
      await expect(toast(manager, "Application marked enrolled")).toHaveCount(0, {
        timeout: 15_000,
      });
      await manager.unrouteAll({ behavior: "ignoreErrors" });
    });
  });
});

test.describe("Journey 37: Admit students into the SIS — a class at once", () => {
  test("sis-17: on Enrolled a row, the page or every application that matches is selected, and Invite to the SIS counts the students; turning the page keeps the selection and a new query clears it", async ({
    pageAs,
  }) => {
    test.slow();
    const group = sisClass();
    // Seven applications of six students, one with two; three a page, so three pages.
    const made = [];
    for (let i = 0; i < 6; i++) made.push(await student(crm, { group }));
    await applicationOf(crm, made[0].person, "enrolled", group);
    const manager = await pageAs("manager");
    const sent = invitations(manager);
    await pageAt(manager, 3);
    await openClass(manager, group, 3);
    const rows = classRows(manager, group);
    const selectAll = main(manager).getByRole("button", { name: "Select all 7 that match" });
    await expect(bulkButton(manager)).toHaveCount(0);

    await rows.first().getByRole("checkbox").check();
    await expect(bulkButton(manager)).toHaveText("Invite to the SIS (1 student)");
    await expect(selectAll).toHaveCount(0);

    await selectPage(manager).check();
    const onPage = new Set(await rows.locator("td:nth-child(3)").allInnerTexts()).size;
    await expect(bulkButton(manager)).toHaveText(
      `Invite to the SIS (${onPage} ${onPage === 1 ? "student" : "students"})`,
    );
    await selectAll.click();
    await expect(bulkButton(manager)).toHaveText("Invite to the SIS (6 students)");
    await expect(selectAll).toHaveCount(0);

    const first = await rows.first().locator("td:nth-child(2)").innerText();
    await main(manager).getByRole("button", { name: "Next page" }).click();
    await expect(rows.first().locator("td:nth-child(2)")).not.toHaveText(first);
    await expect(rows.getByRole("checkbox", { checked: true })).toHaveCount(3);
    await expect(selectPage(manager)).toBeChecked();

    await showStatus(manager, "All statuses");
    await expect(bulkButton(manager)).toHaveCount(0);
    await showStatus(manager, "Enrolled");
    await expect(rows).toHaveCount(3, { timeout: 30_000 });
    await expect(bulkButton(manager)).toHaveCount(0);
    await expect(selectPage(manager)).not.toBeChecked();
    expect(sent).toEqual([]);
    await manager.unrouteAll({ behavior: "ignoreErrors" });
  });

  test("sis-18: the confirmation counts the students to invite and those skipped, by reason, after the Spinner, and sends nothing yet", async ({
    pageAs,
  }) => {
    test.slow();
    const group = sisClass();
    // US2's twelve: seven students, one with two applications, and one each without an email,
    // Do not contact and already invited.
    for (let i = 0; i < 7; i++) await student(crm, { group });
    const twice = await student(crm, { group });
    await applicationOf(crm, twice.person, "enrolled", group);
    await student(crm, { group, email: null });
    await student(crm, { group, doNotContact: true });
    const invited = await student(crm, { group });
    await recordOn(invited.deal, invited.person.primary_email!);
    const manager = await pageAs("manager");
    const sent = invitations(manager);
    await openClass(manager, group, 12);
    await selectPage(manager).check();
    await expect(bulkButton(manager)).toHaveText("Invite to the SIS (11 students)");

    const release = await hold(manager, RECORDS_URL);
    await bulkButton(manager).click();
    const dialog = manager.getByRole("dialog");
    await expect(spinner(dialog)).toBeVisible();
    release();
    await expect(dialog).toHaveAccessibleName("Invite 8 students to the SIS?", { timeout: 30_000 });
    await expect(dialog.getByText("3 students skipped:")).toBeVisible();
    await expect(dialog.getByRole("listitem")).toHaveText([
      "1 already invited",
      "1 no primary email",
      "1 Do not contact",
    ]);
    await dialog.getByRole("button", { name: "Cancel" }).click();
    await expect(dialog).toBeHidden();
    expect(sent).toEqual([]);
    await manager.unrouteAll({ behavior: "ignoreErrors" });
  });

  test("sis-19: confirming shows “Inviting N of M…” with Stop, then “Invited N students to the SIS” and every student not invited, with the reason", async ({
    pageAs,
  }) => {
    test.slow();
    const group = sisClass();
    const invitees = [];
    for (let i = 0; i < 3; i++) invitees.push(await student(crm, { group }));
    const skipped = await student(crm, { group, email: null });
    const manager = await pageAs("manager");
    await openClass(manager, group, 4);
    await selectPage(manager).check();
    // The first invitation waits until the progress is seen.
    const release = await hold(manager, INVITE_URL);
    const pressed = Date.now();
    const dialog = await confirmClass(manager, "Invite 3 students to the SIS?");
    const reading = Date.now() - pressed;
    await dialog.getByRole("button", { name: "Invite", exact: true }).click();
    await expect(dialog.getByText("Inviting 1 of 3…")).toBeVisible();
    await expect(dialog.getByRole("button", { name: "Stop" })).toBeEnabled();
    await expect(dialog.getByRole("button", { name: "Close" })).toHaveCount(0);
    await manager.keyboard.press("Escape");
    await expect(dialog).toBeVisible();
    const started = Date.now();
    release();
    await expect(dialog).toHaveAccessibleName("Invited 3 students to the SIS", {
      timeout: 60_000,
    });
    // SC-002, estimated for a class of 100: 25 rounds of reads, then 100 students sent.
    const perStudent = (Date.now() - started) / 3;
    const estimate = 25 * reading + 100 * perStudent;
    test.info().annotations.push({
      type: "SC-002",
      description: `${Math.round(perStudent)} ms a student, ${reading} ms a round of reads: 100 students in about ${Math.round(estimate / 1000)} s`,
    });
    expect(estimate).toBeLessThan(5 * 60_000);
    await expect(dialog.getByRole("heading", { name: "Not invited" })).toBeVisible();
    await expect(dialog.getByRole("listitem")).toHaveText([
      `${skipped.person.name}: no primary email`,
    ]);
    for (const { person, deal } of invitees)
      expect(await recordOf(deal.id)).toMatchObject({
        email: person.primary_email,
        sent_at: expect.any(String),
      });
    await manager.unrouteAll({ behavior: "ignoreErrors" });
  });

  test.describe("a student the platform refuses", () => {
    test.use({ allowedConsoleErrors: [/status of 400/] });

    test("sis-20: a student the platform refuses is listed with its reason and the rest are sent; nothing refused reads as invited", async ({
      pageAs,
    }) => {
      const group = sisClass();
      const made = [];
      for (let i = 0; i < 3; i++) made.push(await student(crm, { group }));
      const refused = made[1];
      const manager = await pageAs("manager");
      await manager.route(new RegExp(`/api/crm/persons/${refused.person.id}/invite/`), (route) =>
        route.fulfill({ status: 400, json: { detail: REFUSED } }),
      );
      await openClass(manager, group, 3);
      await selectPage(manager).check();
      const dialog = await confirmClass(manager, "Invite 3 students to the SIS?");
      await dialog.getByRole("button", { name: "Invite", exact: true }).click();
      await expect(dialog).toHaveAccessibleName("Invited 2 students to the SIS", {
        timeout: 60_000,
      });
      await expect(dialog.getByRole("listitem")).toHaveText([`${refused.person.name}: ${REFUSED}`]);
      expect(await recordOf(refused.deal.id)).toBeUndefined();
      for (const { person, deal } of made.filter((m) => m !== refused))
        expect(await recordOf(deal.id)).toMatchObject({
          email: person.primary_email,
          sent_at: expect.any(String),
        });
      await manager.unrouteAll({ behavior: "ignoreErrors" });
    });
  });

  test("sis-21: a student selected twice gets one invitation, recorded on both applications", async ({
    pageAs,
  }) => {
    const group = sisClass();
    const { person, deal } = await student(crm, { group });
    const second = await applicationOf(crm, person, "enrolled", group);
    const manager = await pageAs("manager");
    const sent = invitations(manager);
    await openClass(manager, group, 2);
    await selectPage(manager).check();
    await expect(bulkButton(manager)).toHaveText("Invite to the SIS (1 student)");
    const dialog = await confirmClass(manager, "Invite 1 student to the SIS?");
    await dialog.getByRole("button", { name: "Invite", exact: true }).click();
    await expect(dialog).toHaveAccessibleName("Invited 1 student to the SIS", { timeout: 60_000 });
    expect(sent.map((r) => new URL(r.url()).pathname)).toEqual([
      expect.stringMatching(new RegExp(`/persons/${person.id}/invite/$`)),
    ]);
    for (const id of [deal.id, second.id])
      expect(await recordOf(id)).toMatchObject({ email: person.primary_email });
  });

  test.describe("a run cut short", () => {
    test.use({ allowedConsoleErrors: allowConsole(/status of 400/, /status of 409/) });

    test("sis-22: after Stop, a second run invites only the students not invited and records the unrecorded one as waiting, and a third invites nobody", async ({
      pageAs,
    }) => {
      test.slow();
      const group = sisClass();
      const made = [];
      for (let i = 0; i < 3; i++) made.push(await student(crm, { group }));
      const manager = await pageAs("manager");
      await openClass(manager, group, 3);
      const [first, second, third] = await inRowOrder(manager, group, made);
      // The first's record fails to be written; the second's invitation waits for Stop.
      await manager.route(new RegExp(`/api/crm/deals/${first.deal.id}/metadata/`), (route) =>
        route.request().method() === "PATCH"
          ? route.fulfill({ status: 400, json: { detail: REFUSED } })
          : route.fallback(),
      );
      const release = await hold(
        manager,
        new RegExp(`/api/crm/persons/${second.person.id}/invite/`),
      );
      await selectPage(manager).check();
      let dialog = await confirmClass(manager, "Invite 3 students to the SIS?");
      const secondAsked = manager.waitForRequest(
        (r) => INVITE(r) && r.url().includes(second.person.id),
      );
      await dialog.getByRole("button", { name: "Invite", exact: true }).click();
      await secondAsked;
      await expect(dialog.getByText("Inviting 2 of 3…")).toBeVisible();
      await dialog.getByRole("button", { name: "Stop" }).click();
      await expect(dialog.getByRole("button", { name: "Stop" })).toBeDisabled();
      release();
      await expect(dialog).toHaveAccessibleName("Invited 2 students to the SIS", {
        timeout: 60_000,
      });
      await expect(dialog.getByText("Stopped: 1 student not sent")).toBeVisible();
      await expect(dialog.getByRole("listitem")).toHaveText([
        `${first.person.name}: Invited, but not recorded: ${REFUSED}`,
        `${third.person.name}: not sent`,
      ]);
      expect(await recordOf(first.deal.id)).toBeUndefined();
      expect(await recordOf(second.deal.id)).toMatchObject({ email: second.person.primary_email });
      expect(await recordOf(third.deal.id)).toBeUndefined();
      await dialog.getByRole("button", { name: "Close" }).first().click();
      await manager.unrouteAll({ behavior: "ignoreErrors" });

      // The selection stays for a second run: the platform's own 409 records the first.
      dialog = await confirmClass(manager, "Invite 2 students to the SIS?");
      await expect(dialog.getByText("1 student skipped:")).toBeVisible();
      await expect(dialog.getByRole("listitem")).toHaveText(["1 already invited"]);
      await dialog.getByRole("button", { name: "Invite", exact: true }).click();
      await expect(dialog).toHaveAccessibleName("Invited 1 student to the SIS", {
        timeout: 60_000,
      });
      await expect(dialog.getByRole("listitem")).toHaveText([
        `${second.person.name}: already invited`,
        `${first.person.name}: already waiting`,
      ]);
      expect(await recordOf(first.deal.id)).toEqual({ email: first.person.primary_email });
      expect(await recordOf(third.deal.id)).toMatchObject({
        email: third.person.primary_email,
        sent_at: expect.any(String),
      });
      await dialog.getByRole("button", { name: "Close" }).first().click();

      const sent = invitations(manager);
      dialog = await confirmClass(manager, "Invite 0 students to the SIS?");
      await expect(dialog.getByRole("listitem")).toHaveText(["3 already invited"]);
      await expect(dialog.getByRole("button", { name: "Invite", exact: true })).toBeDisabled();
      await dialog.getByRole("button", { name: "Cancel" }).click();
      expect(sent).toEqual([]);
    });
  });

  test.describe("a right the platform refuses", () => {
    test.use({ allowedConsoleErrors: [/status of 403/] });

    test("sis-23: a CRM User’s run stops at the first refusal with the permission message and reports nothing as sent", async ({
      pageAs,
    }) => {
      const group = sisClass();
      const made = [await student(crm, { group }), await student(crm, { group })];
      const member = await pageAs("member");
      const sent = invitations(member);
      await openClass(member, group, 2);
      const [first, second] = await inRowOrder(member, group, made);
      await selectPage(member).check();
      const dialog = await confirmClass(member, "Invite 2 students to the SIS?");
      await dialog.getByRole("button", { name: "Invite", exact: true }).click();
      await expect(dialog).toHaveAccessibleName("Invited 0 students to the SIS", {
        timeout: 30_000,
      });
      await expect(
        dialog.getByText("Stopped: You don’t have permission to do that", { exact: true }),
      ).toBeVisible();
      await expect(dialog.getByRole("listitem")).toHaveText([
        `${first.person.name}: You don’t have permission to do that`,
        `${second.person.name}: not sent`,
      ]);
      expect(sent).toHaveLength(1);
      for (const { deal } of made) expect(await recordOf(deal.id)).toBeUndefined();
    });
  });

  test("sis-24: on the community platform a press of Invite to the SIS opens the upgrade and sends nothing", async ({
    pageAs,
  }) => {
    const visitor = await pageAs("community");
    const reached: string[] = [];
    // SC-006: nothing reaches main's records; a CRM call is kept and stopped.
    await visitor.context().route(
      (address) => address.pathname.includes("/api/crm/"),
      (route) => {
        reached.push(`${route.request().method()} ${route.request().url().split("?")[0]}`);
        return route.abort();
      },
    );
    await visitor.goto(`${APP_HOST}${home(MAIN)}/applications`);
    await expect(tableView(visitor)).toBeVisible({ timeout: 60_000 });
    await tableView(visitor).click();
    await showStatus(visitor, "Enrolled");
    await main(visitor).locator("tbody").getByRole("checkbox").first().check({ timeout: 30_000 });
    await expect(bulkButton(visitor)).toHaveText("Invite to the SIS (1 student)");
    await bulkButton(visitor).click();
    await expect(upgrade(visitor)).toBeVisible({ timeout: 30_000 });
    await expect(visitor.getByRole("dialog", { name: /SIS/ })).toHaveCount(0);
    expect(reached).toEqual([]);
  });

  test.describe("students that can’t be read", () => {
    test.use({ allowedConsoleErrors: [/status of 500/] });

    test("sis-36: when the selected students can’t be read, the dialog says so and nothing is sent", async ({
      pageAs,
    }) => {
      const group = sisClass();
      await student(crm, { group });
      await student(crm, { group });
      const manager = await pageAs("manager");
      const sent = invitations(manager);
      await openClass(manager, group, 2);
      await manager.route(RECORDS_URL, (route) =>
        route.fulfill({ status: 500, json: { detail: "E2E: the platform failed." } }),
      );
      await selectPage(manager).check();
      await bulkButton(manager).click();
      const dialog = manager.getByRole("dialog");
      await expect(dialog.getByRole("alert")).toHaveText(
        "Couldn’t read the selected students: E2E: the platform failed.",
        { timeout: 30_000 },
      );
      await expect(dialog.getByRole("button", { name: "Invite", exact: true })).toHaveCount(0);
      await dialog.getByRole("button", { name: "Close" }).first().click();
      await expect(dialog).toBeHidden();
      expect(sent).toEqual([]);
      await manager.unrouteAll({ behavior: "ignoreErrors" });
    });
  });
});

test.describe("Journey 37: Admit students into the SIS — who has joined", () => {
  test("sis-25: the SIS column shows “Invited · <date>” on a dated record, “Invited” on an undated one and nothing on the others, in the table’s muted text, under Enrolled and All statuses alone", async ({
    pageAs,
  }) => {
    const group = sisClass();
    const dated = await student(crm, { group });
    const at = new Date().toISOString();
    await recordOn(dated.deal, dated.person.primary_email!, at);
    const undated = await student(crm, { group });
    await recordOn(undated.deal, undated.person.primary_email!, null);
    const none = await student(crm, { group });
    const open = await student(crm, { group, application: "open" });
    const manager = await pageAs("manager");
    await openClass(manager, group, 3);
    // Selection, Application, Prospect, School, Program, Term, Stage, Status, then SIS.
    const sisCell = ({ deal }: { deal: Deal }) =>
      classRows(manager, group).filter({ hasText: deal.title }).locator("td").nth(8);
    await expect(main(manager).getByRole("columnheader").nth(8)).toHaveText("SIS");
    await expect(sisCell(dated)).toHaveText(`Invited · ${formatDate(at)}`);
    await expect(sisCell(dated)).toHaveClass(/text-muted-foreground/);
    await expect(sisCell(undated)).toHaveText("Invited");
    await expect(sisCell(none)).toHaveText("");

    await showStatus(manager, "All statuses");
    await expect(classRows(manager, group)).toHaveCount(4, { timeout: 30_000 });
    await expect(sisCell(open)).toHaveText("");
    await expect(sisCell(dated)).toHaveText(`Invited · ${formatDate(at)}`);
    for (const status of ["Open", "Withdrawn"]) {
      await showStatus(manager, status);
      await expect(main(manager).getByRole("columnheader", { name: "SIS" })).toHaveCount(0);
    }
  });

  test("sis-27: a prospect’s page shows the SIS status where Inactive sits: Not invited linking the enrolled application, Invited with its date, In the SIS with Open in the SIS for an admin alone, and nothing with neither", async ({
    page,
    pageAs,
  }) => {
    if (!SIS) throw new Error("NEXT_PUBLIC_SIS_URL names no SIS for the build under test");
    const notInvited = await student(crm);
    const invited = await student(crm);
    const at = new Date().toISOString();
    await recordOn(invited.deal, invited.person.primary_email!, at);
    const joined = await student(crm);
    await linkToAdmin(joined.person);
    const neither = await student(crm, { application: "open" });
    const manager = await pageAs("manager");

    await openProspect(manager, notInvited.person);
    await expect(header(manager)).toContainText(
      `Not invited · Invite from ${notInvited.deal.title}`,
    );
    await header(manager).getByRole("link", { name: notInvited.deal.title }).click();
    await expect(manager).toHaveURL(new RegExp(`/applications/${notInvited.deal.id}$`), {
      timeout: 30_000,
    });

    await openProspect(manager, invited.person);
    await expect(header(manager)).toContainText(
      `Invited to the SIS · ${formatDate(at)} by E2E Sender`,
    );

    await openProspect(manager, joined.person);
    await expect(header(manager).getByText("In the SIS", { exact: true })).toBeVisible();
    await expect(header(manager).getByRole("button", { name: "Inactive" })).toHaveCount(0);
    await expect(header(manager).getByRole("link", { name: "Open in the SIS" })).toHaveCount(0);
    await openProspect(page, joined.person);
    await expect(header(page).getByRole("link", { name: "Open in the SIS" })).toHaveAttribute(
      "href",
      `${SIS}/platform/${org}/students`,
    );

    await openProspect(manager, neither.person);
    await expect(header(manager)).not.toContainText(/Not invited|Invited to the SIS|In the SIS/);
  });

  test("sis-28: an Invited student who signed up with another email reads In the SIS once a counselor links the prospect to that account", async ({
    pageAs,
  }) => {
    const { person, deal } = await student(crm);
    await recordOn(deal, person.primary_email!);
    const manager = await pageAs("manager");
    await openProspect(manager, person);
    await expect(header(manager)).toContainText("Invited to the SIS ·");
    // The manager's own account stands for the student's: its email differs from the invited one.
    await header(manager).getByRole("button", { name: "More actions" }).click();
    await manager.getByRole("menuitem", { name: "Link to user" }).click();
    const dialog = manager.getByRole("dialog", { name: "Link to a platform user" });
    const asked = manager.waitForRequest((r) => /\/api\/crm\/members\/\?.*query=E2E/.test(r.url()));
    await dialog.getByRole("button", { name: "Member", exact: true }).click();
    await manager.getByPlaceholder("Search counselors…").fill("E2E Manager");
    await asked;
    await manager.getByRole("option", { name: /\(me\)$/ }).click();
    await dialog.getByRole("button", { name: "Link user" }).click();
    await expect(header(manager).getByText("In the SIS", { exact: true })).toBeVisible({
      timeout: 20_000,
    });
    await openApplication(manager, deal);
    await expect(header(manager).getByText("In the SIS", { exact: true })).toBeVisible();
    await expect(inviteButton(manager)).toHaveCount(0);
  });

  test("sis-29: a prospect whose primary email changed after the invitation reads “Invited to the SIS as <old email>”, with Invite to the SIS back", async ({
    pageAs,
  }) => {
    const { person, deal } = await student(crm);
    const old = person.primary_email!;
    await recordOn(deal, old);
    await crm.call("PATCH", `/persons/${person.id}/`, { primary_email: sisAddress() });
    const manager = await pageAs("manager");
    await openApplication(manager, deal);
    await expect(
      header(manager).getByText(`Invited to the SIS as ${old}`, { exact: true }),
    ).toBeVisible();
    await expect(inviteButton(manager)).toBeEnabled();
  });

  test("sis-30: on the community platform the sample’s enrolled applications show a student in each status, answered in the browser", async ({
    pageAs,
  }) => {
    const visitor = await pageAs("community");
    const reached: string[] = [];
    await visitor.context().route(
      (address) => address.pathname.includes("/api/crm/"),
      (route) => {
        reached.push(`${route.request().method()} ${route.request().url().split("?")[0]}`);
        return route.abort();
      },
    );
    const sample = buildSample(new Date(), { id: 0, username: "e2e" });
    const enrolledOf = (name: string) => {
      const person = sample.prospects.find((p) => p.name === name)!;
      return sample.applications.find((d) => d.person === person.id && d.status === "won")!;
    };
    const sent = enrolledOf("Tomás Herrera").metadata?.sis_invitation as SisRecord;
    for (const [name, words] of [
      ["Grace Mbeki", "Not invited"],
      [
        "Tomás Herrera",
        `Invited to the SIS · ${formatDate(sent.sent_at!)} by ${sent.sent_by_name}`,
      ],
      ["Leila Karimi", "Invited to the SIS"],
      ["Owen Fitzgerald", "Invited to the SIS as owen.fitz@example.com"],
      ["Zara Ahmed", "In the SIS"],
    ] as const) {
      const deal = enrolledOf(name);
      await visitor.goto(`${APP_HOST}${home(MAIN)}/applications/${deal.id}`);
      await expect(visitor.getByRole("heading", { level: 1 })).toHaveText(deal.title, {
        timeout: 60_000,
      });
      await expect(header(visitor).getByText(words, { exact: true }), name).toBeVisible();
    }
    expect(reached).toEqual([]);
  });

  test.describe("a CRM Inviter", () => {
    test.use({ allowedConsoleErrors: [/status of 403/] });

    test("sis-37: a CRM Inviter’s prospect page shows In the SIS for a linked prospect and no SIS status otherwise, reading no records", async ({
      pageAs,
    }) => {
      const joined = await student(crm);
      await linkToAdmin(joined.person);
      const invited = await student(crm);
      await recordOn(invited.deal, invited.person.primary_email!);
      const inviter = await pageAs("inviter");
      const read: string[] = [];
      inviter.on("request", (r) => {
        if (RECORDS_URL.test(r.url())) read.push(r.url());
      });
      await openProspect(inviter, joined.person);
      await expect(header(inviter).getByText("In the SIS", { exact: true })).toBeVisible();
      await openProspect(inviter, invited.person);
      await expect(header(inviter)).not.toContainText(
        /Not invited|Invited to the SIS|In the SIS|permission|Couldn’t read the SIS status/,
      );
      expect(read).toEqual([]);
    });
  });
});

test.describe("Journey 37: Admit students into the SIS — the sample, the agents and the prospect page", () => {
  test("sis-14: on the community platform a press of Invite to the SIS opens the upgrade and reaches nothing", async ({
    pageAs,
  }) => {
    const visitor = await pageAs("community");
    const reached: string[] = [];
    // SC-006: nothing reaches main's records; a CRM call is kept and stopped.
    await visitor.context().route(
      (address) => address.pathname.includes("/api/crm/"),
      (route) => {
        reached.push(`${route.request().method()} ${route.request().url().split("?")[0]}`);
        return route.abort();
      },
    );
    const sample = buildSample(new Date(), { id: 0, username: "e2e" });
    const grace = sample.prospects.find((p) => p.name === "Grace Mbeki")!;
    const deal = sample.applications.find((d) => d.person === grace.id && d.status === "won")!;
    await visitor.goto(`${APP_HOST}${home(MAIN)}/applications/${deal.id}`);
    await expect(visitor.getByRole("heading", { level: 1 })).toHaveText(deal.title, {
      timeout: 60_000,
    });
    await expect(header(visitor)).toContainText("Not invited");
    await inviteButton(visitor).click();
    await expect(
      visitor
        .getByRole("dialog")
        .filter({ has: visitor.getByRole("heading", { name: /^(Choose|Change) Your Plan$/ }) }),
    ).toBeVisible({ timeout: 30_000 });
    await expect(visitor.getByRole("alertdialog")).toHaveCount(0);
    await expect(visitor.locator("[data-sonner-toast]")).toHaveCount(0);
    expect(reached).toEqual([]);
  });

  test("sis-31: mark_enrolled answers that it sent no invitation, and no tool offers one", async ({
    page,
  }) => {
    const platform = await platformOf(page, org);
    const tools = endpointOf(page, org);
    const keyName = `e2e-sis-tools-${stamp()}`;
    const { key } = await platform.mintKey(keyName);
    try {
      const { deal } = await student(crm, { application: "open" });
      const answer = await tools.call<{ enrolled?: boolean; sis?: string }>(key, "mark_enrolled", {
        application_id: deal.id,
      });
      expect(answer.isError).toBe(false);
      expect(answer.data).toMatchObject({
        enrolled: true,
        sis: "No invitation sent: a person invites the student into the SIS from the application in recruit.",
      });
      const after = await dealOf(deal.id);
      expect(after.status).toBe("won");
      expect(after.metadata?.sis_invitation).toBeUndefined();
      const listed = (await tools.list(key)) as { name: string; description?: string }[];
      expect(listed.find((t) => t.name === "mark_enrolled")?.description).toMatch(
        /It sends no invitation into the SIS: a person invites the student from the application\.$/,
      );
      expect(listed.filter((t) => /invit/i.test(t.name))).toEqual([]);
    } finally {
      await platform.dropKey(keyName);
    }
  });

  test("sis-32: a prospect’s page offers no Invite to platform and no Invite as admin, in Admin and in User mode", async ({
    page,
  }) => {
    const { person } = await student(crm);
    await page.goto(`${APP_HOST}${home(org)}/prospects/${person.id}`);
    await expect(page.getByRole("heading", { level: 1 })).toContainText(person.name, {
      timeout: 60_000,
    });
    const adminMode = page.getByRole("switch", { name: "Admin mode" });
    await expect(adminMode).toBeChecked();
    for (const mode of ["Admin", "User"]) {
      await expect(main(page).getByRole("button", { name: /invit/i }), mode).toHaveCount(0);
      await main(page).locator("header").getByRole("button", { name: "More actions" }).click();
      await expect(page.getByRole("menuitem", { name: "Link to user" })).toBeVisible();
      await expect(page.getByRole("menuitem", { name: /invit/i }), mode).toHaveCount(0);
      await page.keyboard.press("Escape");
      await expect(page.getByText("Invite as admin"), mode).toHaveCount(0);
      if (mode === "Admin") {
        await adminMode.click();
        await expect(adminMode).not.toBeChecked();
      }
    }
    await adminMode.click();
    await expect(adminMode).toBeChecked();
  });
});
