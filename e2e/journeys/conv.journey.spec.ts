/**
 * Journey 28 — Conversations (US19): Recruit's chats for an admin in Admin mode, one conversation
 * opened from a handoff, from a prospect's tab or by its address, and the community platform's
 * sample. A transcript's turns, which only a visitor's chat with the model makes, are stood in for
 * at the network boundary; handoffs and prospects are seeded through the platform, `E2E`-named and
 * swept after the run.
 */
import type { Page } from "@playwright/test";
import { test, expect, allowConsole } from "../fixtures/test";
import { crmOf, sweep, type Crm } from "../fixtures/crm";
import { seeSettings } from "../fixtures/agents";
import { APP_HOST, MAIN, home, landOnHome, stamp, visit, tabPanel } from "../fixtures/session";
import { recruitOf } from "../fixtures/visitor";
import { formatDateTime } from "../../lib/crm/format";
import type { Person } from "../../lib/crm/types";
import { sampleChats } from "../../lib/recruit/sample/chats";

// Matched against a request's address and a console error's bare source alike.
const DETAILS = /\/api\/analytics\/messages\/details\//;
// The platform's chats: the transcripts and the SDK's chat history.
const CHATS = /\/api\/analytics\/messages\/|\/chat-history\//;

const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const main = (page: Page) => page.locator("#main-content");
const region = (page: Page, name: string | RegExp) =>
  main(page).getByRole("region", { name, exact: typeof name === "string" });
const row = (page: Page, name: string) =>
  page
    .getByRole("navigation", { name: "Main navigation" })
    .getByRole("link", { name, exact: true });
const adminSwitch = (page: Page) => page.getByRole("switch", { name: "Admin mode" });
const notFound = (page: Page) =>
  main(page).getByRole("heading", { level: 2, name: "This conversation could not be loaded" });
const back = (page: Page) => main(page).getByRole("link", { name: "Back to conversations" });
const at = (org: string, path = "") => `${APP_HOST}${home(org)}${path}`;
const homeOf = (org: string) => new RegExp(`${esc(home(org))}/?(\\?|#|$)`);

async function setAdminMode(page: Page, on: boolean) {
  await expect(adminSwitch(page)).toBeVisible({ timeout: 30_000 });
  if ((await adminSwitch(page).isChecked()) !== on) await adminSwitch(page).click();
  await expect(adminSwitch(page)).toHaveAttribute("aria-checked", String(on));
}

const run = stamp();
let serial = 0;
const name = (what: string) => `E2E Conv ${what} ${run}-${++serial}`;
const MISSING = `e2e-missing-${run}`;

let crm: Crm;
let org: string;

test.beforeEach(async ({ page }) => {
  org = await landOnHome(page);
  crm = await crmOf(page, org);
});

test.afterAll(async ({ browser }) => {
  await sweep(browser);
});

test.describe("Journey 28: Conversations — the list", () => {
  test("conv-01: for an admin in Admin mode with Recruit set up, Conversations shows the platform’s list of Recruit’s chats", async ({
    page,
  }) => {
    // Setup runs every step against the platform when it has no Recruit yet.
    test.slow();
    const agent = await recruitOf(page, crm, org);
    const listed = page.waitForResponse(
      (r) => {
        const url = new URL(r.url());
        return url.pathname.endsWith("/chat-history/") && url.searchParams.get("mentor") === agent;
      },
      { timeout: 60_000 },
    );
    await visit(page, at(org, "/conversations"));
    const answer = await listed;
    expect(answer.ok(), "the platform's list of Recruit's chats").toBe(true);
    const { results = [] } = (await answer.json()) as { results?: unknown[] };
    // The SDK's history list, one row a chat the platform answered.
    if (results.length)
      await expect(
        main(page)
          .getByRole("region", { name: "Conversation list", exact: true })
          .locator(":scope > div"),
      ).toHaveCount(results.length);
    else
      await expect(main(page).getByText("No conversations found", { exact: true })).toBeVisible();
  });

  test("conv-02: with Recruit not set up, Conversations says “Recruit is not set up yet” / “An admin sets it up under Recruit.”", async ({
    page,
  }) => {
    await seeSettings(page, (recruit) => {
      for (const key of ["studentAgentId", "studentMcpServerId", "studentSetupCompletedAt"])
        delete recruit[key];
    });
    await visit(page, at(org, "/conversations"));
    await expect(
      main(page).getByRole("heading", { level: 2, name: "Recruit is not set up yet" }),
    ).toBeVisible();
    await expect(
      main(page).getByText("An admin sets it up under Recruit.", { exact: true }),
    ).toBeVisible();
  });

  test("conv-03: for a member, or with Admin mode off, the Conversations row is gone and its address opens Home", async ({
    page,
    pageAs,
  }) => {
    await setAdminMode(page, false);
    await expect(row(page, "Tags")).toBeVisible();
    await expect(row(page, "Conversations")).toHaveCount(0);
    await page.goto(at(org, "/conversations"));
    await expect(page).toHaveURL(homeOf(org), { timeout: 30_000 });

    const member = await pageAs("member");
    const own = await landOnHome(member);
    await expect(row(member, "Tags")).toBeVisible({ timeout: 60_000 });
    await expect(row(member, "Conversations")).toHaveCount(0);
    await member.goto(at(own, "/conversations"));
    await expect(member).toHaveURL(homeOf(own), { timeout: 30_000 });
  });

  test("conv-04: on the community platform Conversations opens over the sample’s chats", async ({
    pageAs,
  }) => {
    const visitor = await pageAs("community");
    const asked: string[] = [];
    visitor.on("request", (r) => {
      if (CHATS.test(r.url())) asked.push(r.url().split("?")[0]);
    });
    await visit(visitor, at(MAIN, "/conversations"));
    const chats = sampleChats(new Date());
    const links = main(visitor).getByRole("list").getByRole("link");
    await expect(links).toHaveText(chats.map((c) => c.title));
    for (const [i, chat] of chats.entries())
      await expect(links.nth(i)).toHaveAttribute(
        "href",
        `${home(MAIN)}/conversations/${chat.session_id}`,
      );
    expect(asked).toEqual([]);
  });
});

test.describe("Journey 28: Conversations — a transcript", () => {
  test.describe("from a handoff", () => {
    // A browser in French: the start time stays in English.
    test.use({ locale: "fr-FR" });

    test("conv-05: Open conversation on a handoff shows the whole conversation — the visitor’s and Recruit’s turns, “From: <sources>”, “Did: <actions>”, the start time in English — and hides the context Recruit was given", async ({
      page,
    }) => {
      const session = `e2e-conv-${run}-${++serial}`;
      const started = "2026-11-30T14:05:00.000Z";
      const context = `<CONTEXT METADATA>\nconversation: ${session}\nsurface: chat page\n</END CONTEXT METADATA>`;
      const turns = [
        {
          human: `What do I need to apply to the nursing program?\n${context}`,
          ai: "I’m Recruit, an AI agent. The nursing program asks for biology and chemistry.",
          documents: [
            { title: "E2E Undergraduate catalog" },
            { title: "E2E Admissions deadlines" },
          ],
        },
        {
          human: `Can I talk to someone about aid?\n${context}`,
          ai: "I’ve asked a counselor to get in touch.",
          tool_calls: [{ name: "request_counselor" }],
        },
      ];
      // The platform's record of a visitor's chat, which only the model's turns would write.
      await page.route(DETAILS, (route) =>
        new URL(route.request().url()).searchParams.get("session_id") === session
          ? route.fulfill({ json: { summary: { created_at: started }, messages: turns } })
          : route.continue(),
      );
      const person = await crm.prospect(name("Handed"));
      const handoff = await crm.activity({
        title: name("Talk to"),
        comment: "E2E: wants to talk about aid.",
        person: person.id,
        metadata: { handoff: { reason: "E2E: wants to talk about aid.", conversation: session } },
      });
      await visit(page, at(org, "/needs-you"));
      await region(page, /^Handed to a person · /)
        .getByRole("listitem")
        .filter({ hasText: handoff.title })
        .getByRole("link", { name: "Open conversation" })
        .click();
      await expect(page).toHaveURL(new RegExp(`${esc(home(org))}/conversations/${session}$`), {
        timeout: 30_000,
      });
      await expect(main(page).getByText(`Started ${formatDateTime(started)}`)).toBeVisible({
        timeout: 30_000,
      });
      await expect(main(page).getByText("Visitor", { exact: true })).toHaveCount(2);
      await expect(main(page).getByText("Recruit", { exact: true })).toHaveCount(2);
      for (const said of [
        "What do I need to apply to the nursing program?",
        "Can I talk to someone about aid?",
        turns[0].ai,
        turns[1].ai,
        "From: E2E Undergraduate catalog · E2E Admissions deadlines",
        "Did: request_counselor",
      ])
        await expect(main(page).getByText(said, { exact: true })).toBeVisible();
      await expect(main(page)).not.toContainText("CONTEXT METADATA");
      await expect(main(page)).not.toContainText("surface: chat page");
    });
  });

  test("conv-06: a prospect who chatted has a Conversations tab listing “Conversation 1…” links", async ({
    page,
  }) => {
    const chats = [`e2e-chat-${run}-a`, `e2e-chat-${run}-b`];
    // As Recruit's tools link a visitor's chats to their record.
    const person = await crm.call<Person>("POST", "/persons/", {
      name: name("Chatted"),
      metadata: { conversations: chats },
    });
    await visit(page, at(org, `/prospects/${person.id}`));
    await main(page).getByRole("tab", { name: "Conversations", exact: true }).click();
    const links = tabPanel(main(page)).getByRole("link");
    await expect(links).toHaveText(["Conversation 1", "Conversation 2"]);
    for (const [i, chat] of chats.entries())
      await expect(links.nth(i)).toHaveAttribute("href", `${home(org)}/conversations/${chat}`);
  });

  test.describe("unreadable", () => {
    // An address the platform keeps no conversation for: its read fails or comes back empty, and the SDK logs the failure.
    test.use({
      allowedConsoleErrors: allowConsole(DETAILS, /^\{status: (\d+|PARSING_ERROR), data: /),
    });

    test("conv-07: a transcript that cannot be read says “This conversation could not be loaded” / “It may be older than the platform keeps, or your role may not read conversations.” with Back to conversations", async ({
      page,
    }) => {
      await page.goto(at(org, `/conversations/${MISSING}`));
      await expect(notFound(page)).toBeVisible({ timeout: 60_000 });
      await expect(
        main(page).getByText(
          "It may be older than the platform keeps, or your role may not read conversations.",
          { exact: true },
        ),
      ).toBeVisible();
      await expect(back(page)).toHaveAttribute("href", `${home(org)}/conversations`);
      await back(page).click();
      await expect(page).toHaveURL(new RegExp(`${esc(home(org))}/conversations/?$`), {
        timeout: 30_000,
      });
      await expect(
        page.getByRole("heading", { level: 1, name: "Conversations", exact: true }),
      ).toBeVisible({ timeout: 60_000 });
    });

    test("conv-08: for a member, Back to conversations opens Home", async ({ pageAs }) => {
      const member = await pageAs("member");
      const own = await landOnHome(member);
      await member.goto(at(own, `/conversations/${MISSING}`));
      await expect(notFound(member)).toBeVisible({ timeout: 60_000 });
      await expect(back(member)).toHaveAttribute("href", home(own));
      await back(member).click();
      await expect(member).toHaveURL(homeOf(own), { timeout: 30_000 });
    });
  });

  test("conv-09: on the community platform a transcript link opens the sample’s conversation, never the platform’s real chats", async ({
    pageAs,
  }) => {
    const visitor = await pageAs("community");
    const asked: string[] = [];
    visitor.on("request", (r) => {
      if (CHATS.test(r.url())) asked.push(r.url().split("?")[0]);
    });
    await visit(visitor, at(MAIN, "/conversations"));
    const [first] = sampleChats(new Date());
    const [turn] = first.messages;
    await main(visitor).getByRole("link", { name: first.title, exact: true }).click();
    await expect(visitor).toHaveURL(
      new RegExp(`${esc(home(MAIN))}/conversations/${first.session_id}$`),
      { timeout: 30_000 },
    );
    await expect(main(visitor).getByText(turn.human, { exact: true })).toBeVisible({
      timeout: 30_000,
    });
    await expect(main(visitor).getByText(turn.ai, { exact: true })).toBeVisible();
    await expect(
      main(visitor).getByText(`From: ${turn.documents!.map((d) => d.title).join(" · ")}`, {
        exact: true,
      }),
    ).toBeVisible();
    // Any other address is not the sample's: not found, and the platform is never asked.
    await visitor.goto(at(MAIN, `/conversations/${MISSING}`));
    await expect(notFound(visitor)).toBeVisible({ timeout: 60_000 });
    expect(asked).toEqual([]);
  });
});
