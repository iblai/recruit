/**
 * Journey 16 — Outreach and sending (US12): who is due and why, drafts queued and refused through
 * the Chief of Staff's tool endpoint (called as the platform calls it, with a key minted as setup
 * mints one), and a person's review and send under Needs you. Sign-ups go through a page's public
 * form as a visitor's browser posts them; drafts, consent and Do not contact are seeded through the
 * platform. Approve and send's refusals before the sending agent's turn are proven with a stand-in
 * sending agent and connector in the settings; its sends, at an https address, go through the mail
 * stand-in, chosen as an admin chooses it. Records are `E2E`-named and swept after the run; what a
 * tool filed under another title is removed with its prospect.
 */
import type { Locator, Page } from "@playwright/test";
import { test, expect } from "../fixtures/test";
import { crmOf, sweep, type Crm } from "../fixtures/crm";
import {
  SENDING,
  change,
  chiefOf,
  clearRecords,
  draftOf,
  endpointOf,
  institutionOf,
  mailSent,
  platformOf,
  prospectOf,
  settingsOf,
  type Platform,
} from "../fixtures/agents";
import { APP, APP_HOST, APP_URL, home, landOnHome, stamp, visit } from "../fixtures/session";
import { formatNumber } from "../../lib/crm/format";
import type { Activity, Paginated, Person } from "../../lib/crm/types";
import { RECRUIT_TOOLS } from "../../lib/mcp/tools";
import { eventMessage, foundLine, sendLink, withLine } from "../../lib/recruit/follow-ups";
import { dmLine } from "../../lib/recruit/found";
import type { PageEvent } from "../../lib/recruit/landing-pages";
import { opensAt, sendCheck } from "../../lib/recruit/quiet-hours";

const DAY = 24 * 60 * 60 * 1000;
const HTTPS = APP_URL.startsWith("https://");
const SOURCE = "https://e2e.example.edu/counselors";
const NO_CONSENT = "This can’t be sent: No consent to email";
const OPTED_OUT = "This can’t be sent: Asked not to be contacted";
const BY_HAND =
  "Recruit sends nothing itself. Send it from your own mail or phone, then mark it sent.";

const main = (page: Page) => page.locator("#main-content");
const drafts = (page: Page) => main(page).getByRole("region", { name: /^Messages to send · / });
const item = (list: Locator, text: string) => list.getByRole("listitem").filter({ hasText: text });
const toast = (page: Page, text: string) =>
  page.locator("[data-sonner-toast]").filter({ hasText: text });
const button = (scope: Locator, name: string) => scope.getByRole("button", { name, exact: true });
const adminSwitch = (page: Page) => page.getByRole("switch", { name: "Admin mode" });
const needsUrl = (org: string) => `${APP_HOST}${home(org)}/needs-you`;

async function setAdminMode(page: Page, on: boolean) {
  await expect(adminSwitch(page)).toBeVisible({ timeout: 30_000 });
  if ((await adminSwitch(page).isChecked()) !== on) await adminSwitch(page).click();
  await expect(adminSwitch(page)).toHaveAttribute("aria-checked", String(on));
}

/** Opens a draft's review from Messages to send. */
async function review(page: Page, title: string) {
  await button(item(drafts(page), title), "Review").click();
  const dialog = page.getByRole("dialog");
  await expect(dialog).toBeVisible();
  return dialog;
}

async function close(page: Page) {
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog")).toHaveCount(0);
}

const run = stamp();
let serial = 0;
const name = (what: string) => `E2E Out ${what} ${run}-${++serial}`;
const mail = (what: string) =>
  `e2e.out.${what.replace(/[^a-z0-9]+/gi, "-")}.${run}-${++serial}@example.edu`;
const handle = (what: string) => `e2e_${what}_${run}`;
const KEY = `e2e-out-${run}`;
// A found contact's line ends with the school's postal address (FR-195); the platform holds none.
const POSTAL = `E2E Admissions, 1 Main Street, Springfield ${run}`;

let crm: Crm;
let org: string;
let platform: Platform;
let tools: ReturnType<typeof endpointOf>;
let key: string;

test.beforeEach(async ({ page }) => {
  test.slow();
  org = await landOnHome(page);
  crm = await crmOf(page, org);
  platform = await platformOf(page, org);
  tools = endpointOf(page, org);
  key = (await platform.mintKey(KEY)).key;
});

test.afterEach(async () => {
  await platform.dropKey(KEY);
});

test.afterAll(async ({ browser }) => {
  await sweep(browser);
});

type Due = {
  prospect_id: string;
  reason: string;
  kind: string;
  channel: string;
  event?: { slug: string; title: string };
  platform?: string;
  course?: { title: string; url: string };
};
type Listed = {
  due: Due[];
  not_contactable: Record<string, number>;
  left_over: number;
  drafts_left_today: number;
};

/** Who list_outreach_due says is due today. */
async function outreachDue() {
  const listed = await tools.call<Listed>(key, "list_outreach_due");
  expect(listed.isError, listed.text).toBe(false);
  return listed.data;
}

const queue = (person: Person, args: Record<string, unknown> = {}) =>
  tools.call(key, "queue_message", {
    prospect_id: person.id,
    channel: "email",
    kind: "reply",
    subject: name("Hello"),
    body: "E2E: one clear next step.",
    ...args,
  });

/** An event page of the run's own, starting `days` from now, that opens no application. */
async function eventPage(what: string, days: number) {
  const event: PageEvent = {
    startsAt: new Date(Date.now() + days * DAY).toISOString(),
    timeZone: "UTC",
    place: "E2E Hall",
  };
  return { ...(await crm.page(name(what), { createApplication: false, event })), event };
}

/** A sign-up through a page's public form, as a visitor's browser posts it: no credential. */
async function signUp(page: Page, slug: string, who: string) {
  const email = mail(who);
  const response = await page.request.post(
    `${platform.dm}/api/crm/orgs/${encodeURIComponent(org)}/web-forms/${slug}/submissions/?app=recruit`,
    {
      data: {
        answers: { first_name: "E2E", last_name: `Out ${who} ${run}`, email, email_consent: true },
        website: "",
        utm: {},
        page_url: `${APP_URL}/p/${encodeURIComponent(org)}/${slug}`,
      },
    },
  );
  expect(response.ok(), `sign-up on ${slug}: HTTP ${response.status()}`).toBe(true);
  const [person] = (
    await crm.call<Paginated<Person>>(
      "GET",
      `/persons/?primary_email=${encodeURIComponent(email)}&page_size=5`,
    )
  ).results;
  return person;
}

/** The agents' drafts in the last 24 hours, as the allowance counts them. */
async function agentsToday() {
  const t = Date.now();
  const day = (ms: number) => new Date(ms).toISOString().slice(0, 10);
  const { results } = await crm.call<Paginated<Activity>>(
    "GET",
    `/activities/?metadata__has_key=follow_up&start_date=${day(t - DAY)}&end_date=${day(t + DAY)}&ordering=-created_at&page_size=500`,
  );
  return results.filter(
    (a) =>
      String((a.metadata?.follow_up as { by?: unknown } | undefined)?.by ?? "").endsWith(" (AI)") &&
      t - Date.parse(a.created_at) < DAY,
  ).length;
}

const stopWriting = (person: Person) =>
  crm.call("PATCH", `/persons/${person.id}/metadata/`, { opted_out: true });

test.describe("Journey 16: Outreach — who is due", () => {
  test("out-01: a daily run lists who is due, queues one short message each under Messages to send, and sends nothing", async ({
    page,
  }) => {
    const event = await eventPage("Daily", 10);
    const person = await signUp(page, event.slug, "daily");
    try {
      const due = (await outreachDue()).due.find((d) => d.prospect_id === person.id);
      expect(due).toBeDefined();
      const subject = name("You are signed up");
      const queued = await queue(person, {
        channel: due!.channel,
        kind: due!.kind,
        event: due!.event?.slug,
        subject,
        body: "E2E: see you there.",
      });
      expect(queued.isError, queued.text).toBe(false);
      // Drafted once: the next run passes them by.
      expect((await outreachDue()).due.map((d) => d.prospect_id)).not.toContain(person.id);
      await visit(page, needsUrl(org));
      await expect(item(drafts(page), subject)).toBeVisible({ timeout: 30_000 });
      expect(mailSent().filter((m) => m.to === person.primary_email)).toEqual([]);
    } finally {
      await clearRecords(crm, [person.id]);
    }
  });

  test("out-02: someone who signed up for an event still to come, through a page, is listed for a confirmation", async ({
    page,
  }) => {
    const event = await eventPage("Open day", 10);
    const person = await signUp(page, event.slug, "signed");
    try {
      expect((await outreachDue()).due.find((d) => d.prospect_id === person.id)).toMatchObject({
        reason: "confirmation",
        kind: "confirmation",
        channel: "email",
        event: { slug: event.slug, title: event.name },
      });
    } finally {
      await clearRecords(crm, [person.id]);
    }
  });

  test("out-03: within three days of an event whose confirmation was sent, a reminder is drafted", async ({
    page,
  }) => {
    const event = await eventPage("Soon", 2);
    const person = await signUp(page, event.slug, "soon");
    try {
      await draftOf(crm, person, {
        title: name("Confirmation"),
        kind: "confirmation",
        event: event.slug,
        done: true,
        sent: { at: new Date().toISOString(), by: "e2e" },
      });
      expect((await outreachDue()).due.find((d) => d.prospect_id === person.id)).toMatchObject({
        reason: "reminder",
        kind: "reminder",
        event: { slug: event.slug },
      });
    } finally {
      await clearRecords(crm, [person.id]);
    }
  });

  test.fixme("out-04: when a step of an open application's stage comes due, that step is drafted once", async () => {
    // A step comes due days after the application entered its stage, by the platform's own
    // "Stage changed" note or the application's creation, which a journey can't date back;
    // lib/recruit/outreach.ts's unit tests prove the cadence (FR-173).
  });

  test.fixme("out-05: a course step offers a published taster course in the prospect's program, not the one they came through, else it is skipped", async () => {
    // A cadence step (Inquiry, day 2): it comes due only days into the stage, which a journey can't
    // date back; lib/recruit/outreach.ts's unit tests prove the choice of course.
  });

  test.fixme("out-06: an event step offers the soonest published event still open for sign-up, for their program or for all, that they have not joined", async () => {
    // A cadence step (Inquiry day 9, Engaged day 3, Applied day 19): it comes due only days into
    // the stage, which a journey can't date back; lib/recruit/outreach.ts's unit tests prove it.
  });

  test.fixme("out-07: a step more than 30 days past due when outreach is first switched on is not drafted", async () => {
    // A step 30 days past due needs an application a month into its stage, which a journey can't
    // date back; lib/recruit/outreach.ts's unit tests prove the window.
  });

  test("out-08: no nudge is drafted for someone with an open handoff", async () => {
    // Enrolled and withdrawn prospects are passed over on cadence steps, which come due only days
    // into a stage (out-04); a handoff holds back any nudge, a first message included.
    const person = await prospectOf(crm, name("Handed"), {
      email: mail("handed"),
      found: { source: SOURCE },
    });
    try {
      expect((await outreachDue()).due.find((d) => d.prospect_id === person.id)).toMatchObject({
        reason: "introduction",
        channel: "email",
      });
      await crm.activity({
        title: name("Talk to"),
        person: person.id,
        metadata: { handoff: { reason: "E2E: wants a person." } },
      });
      expect((await outreachDue()).due.map((d) => d.prospect_id)).not.toContain(person.id);
    } finally {
      await clearRecords(crm, [person.id]);
    }
  });

  test("out-10: once the agents' drafts in 24 hours reach the daily allowance nothing more is queued and the agent is told to try tomorrow; a list reports the rest as left over", async ({
    page,
  }) => {
    const event = await eventPage("Allowance", 10);
    const first = await signUp(page, event.slug, "first");
    const second = await signUp(page, event.slug, "second");
    const used = await agentsToday();
    const restore = await change(crm, { dailyDrafts: used + 1 });
    try {
      const listed = await outreachDue();
      expect(listed.drafts_left_today).toBe(1);
      expect(listed.due).toHaveLength(1);
      expect(listed.left_over).toBeGreaterThanOrEqual(1);
      const confirm = (person: Person) =>
        queue(person, { kind: "confirmation", event: event.slug, subject: name("Confirmed") });
      expect((await confirm(first)).isError).toBe(false);
      expect((await confirm(second)).text).toBe(
        `Not queued. The agents wrote ${used + 1} drafts in the last 24 hours, the most allowed; try again tomorrow.`,
      );
      expect((await outreachDue()).drafts_left_today).toBe(0);
    } finally {
      await restore();
      await clearRecords(crm, [first.id, second.id]);
    }
  });

  test("out-11: people who may not be written to are left out of the list and counted", async ({
    page,
  }) => {
    const event = await eventPage("Counted", 10);
    const kept = await signUp(page, event.slug, "kept");
    const stopped = await signUp(page, event.slug, "stopped");
    try {
      const before = (await outreachDue()).not_contactable.confirmation ?? 0;
      await stopWriting(stopped);
      const after = await outreachDue();
      const ids = after.due.map((d) => d.prospect_id);
      expect(ids).toContain(kept.id);
      expect(ids).not.toContain(stopped.id);
      expect(after.not_contactable.confirmation ?? 0).toBe(before + 1);
    } finally {
      await clearRecords(crm, [kept.id, stopped.id]);
    }
  });

  test("out-12: a course link is recruit's own page, tagged with where the person was found and who it is for, offered only at an https address", async () => {
    const program = `E2E Nursing ${run}`;
    const course = await crm.page(name("Taster"), {
      program,
      course: {
        lessons: [1, 2].map((n) => ({ title: `Lesson ${n}`, body: [`Paragraph ${n}.`] })),
      },
    });
    const person = await prospectOf(crm, name("Course"), {
      program,
      found: {
        platform: "instagram",
        handle: handle("course"),
        source: "Instagram #nursing",
        said: "Nursing next fall!",
      },
    });
    try {
      const due = (await outreachDue()).due.find((d) => d.prospect_id === person.id);
      expect(due).toMatchObject({ reason: "introduction", channel: "dm", platform: "instagram" });
      if (!HTTPS) {
        expect(due!.course).toBeUndefined();
        return;
      }
      expect(due!.course?.title).toBe(course.name);
      const link = new URL(due!.course!.url);
      expect(`${link.origin}${link.pathname}`).toBe(
        `${APP_URL}/p/${encodeURIComponent(org)}/${course.slug}`,
      );
      expect(Object.fromEntries(link.searchParams)).toEqual({
        utm_source: "instagram",
        utm_medium: "dm",
        utm_content: person.id,
      });
    } finally {
      await clearRecords(crm, [person.id]);
    }
  });

  test("out-13: asked “Who should we write to today?”, the Chief of Staff follows the same steps", async ({
    page,
  }) => {
    const agent = await chiefOf(page, crm, org);
    expect(await platform.prompts(agent)).toContain("Who should we write to today?");
    // Its instructions name no tool: the one that decides who is due says so itself.
    expect(String((await platform.agent(agent)).system_prompt ?? "")).not.toContain(
      "list_outreach_due",
    );
    expect(RECRUIT_TOOLS.find((t) => t.name === "list_outreach_due")!.description).toMatch(
      /^Who is due a message today, on which channel and why/,
    );
    // The tool a member's question reaches answers with the key the agent holds.
    expect(Array.isArray((await outreachDue()).due)).toBe(true);
  });

  test("out-40: without consent to email a prospect is left out and counted, and review and send refuse with “No consent to email”; a page sign-up gave consent, and no agent sets it", async ({
    page,
  }) => {
    const event = await eventPage("Consent", 10);
    const person = await signUp(page, event.slug, "consent");
    const restore = await change(crm, SENDING);
    try {
      expect(
        (await crm.call<Person>("GET", `/persons/${person.id}/`)).metadata?.email_consent,
      ).toBe(true);
      const before = (await outreachDue()).not_contactable.confirmation ?? 0;
      // Staff record a No.
      await crm.call("PATCH", `/persons/${person.id}/metadata/`, { email_consent: false });
      const after = await outreachDue();
      expect(after.due.map((d) => d.prospect_id)).not.toContain(person.id);
      expect(after.not_contactable.confirmation ?? 0).toBe(before + 1);
      const agentSets = await tools.call(key, "update_prospect", {
        prospect_id: person.id,
        fields: { email_consent: true },
      });
      expect(agentSets.isError).toBe(true);
      expect((await queue(person)).text).toBe("Not queued. No consent to email.");
      const draft = await draftOf(crm, person, { title: name("No consent") });
      await visit(page, needsUrl(org));
      const dialog = await review(page, draft.title);
      await expect(dialog.getByText(NO_CONSENT, { exact: true })).toBeVisible();
      await expect(button(dialog, "Approve and send")).toBeDisabled();
      await expect(button(dialog, "Mark sent")).toBeDisabled();
    } finally {
      await restore();
      await clearRecords(crm, [person.id]);
    }
  });
});

test.describe("Journey 16: Outreach — what may be drafted", () => {
  test("out-09: a draft waiting, or a message sent in the last seven days, holds the next nudge back; a discarded draft does not count", async () => {
    const person = await prospectOf(crm, name("Waits"), { email: mail("waits"), consent: true });
    const other = await prospectOf(crm, name("Discarded"), {
      email: mail("discarded"),
      consent: true,
    });
    try {
      const waiting = await draftOf(crm, person, { title: name("Waiting draft") });
      const nudge = (who: Person) => queue(who, { kind: "nudge", subject: name("Nudge") });
      expect((await nudge(person)).text).toBe(
        "Not queued. They already have a message waiting under Needs you.",
      );
      await crm.call("PATCH", `/activities/${waiting.id}/`, {
        is_done: true,
        metadata: {
          follow_up: {
            channel: "email",
            kind: "reply",
            by: "E2E Staff",
            sent: { at: new Date().toISOString(), by: "e2e" },
          },
        },
      });
      expect((await nudge(person)).text).toBe(
        "Not queued. They were written to in the last 7 days.",
      );
      await draftOf(crm, other, {
        title: name("Discarded draft"),
        done: true,
        discarded: { at: new Date().toISOString(), by: "e2e" },
      });
      const fresh = await nudge(other);
      expect(fresh.isError, fresh.text).toBe(false);
    } finally {
      await clearRecords(crm, [person.id, other.id]);
    }
  });

  test("out-14: drafts are refused with why: opted out, no address, no consent for the channel, a draft waiting, written to this week, past the allowance, found on a social channel, the direct-message rule, or retired by a merge", async () => {
    const opted = await prospectOf(crm, name("Opted out"), {
      email: mail("optout"),
      consent: true,
      optedOut: true,
    });
    const noEmail = await prospectOf(crm, name("No email"), { consent: true });
    const noConsent = await prospectOf(crm, name("No consent"), { email: mail("noconsent") });
    const noTexts = await prospectOf(crm, name("No texts"), {
      phone: "+16175550100",
      texts: false,
    });
    const waiting = await prospectOf(crm, name("Waiting"), {
      email: mail("waiting"),
      consent: true,
    });
    const written = await prospectOf(crm, name("Written"), {
      email: mail("written"),
      consent: true,
    });
    const social = await prospectOf(crm, name("Social"), {
      email: mail("social"),
      found: { platform: "instagram", handle: handle("social"), source: "Instagram #nursing" },
    });
    const tube = await prospectOf(crm, name("YouTube"), {
      found: { platform: "youtube", handle: `e2etube${run}`, source: "YouTube" },
    });
    const merged = await prospectOf(crm, name("Merged"), { email: mail("merged"), consent: true });
    const into = await prospectOf(crm, name("Kept"), { email: mail("kept"), consent: true });
    const people = [
      opted,
      noEmail,
      noConsent,
      noTexts,
      waiting,
      written,
      social,
      tube,
      merged,
      into,
    ];
    const restore = await change(crm, { dailyDrafts: null });
    try {
      await draftOf(crm, waiting, { title: name("Waiting draft") });
      await draftOf(crm, written, {
        title: name("Sent draft"),
        done: true,
        sent: { at: new Date().toISOString(), by: "e2e" },
      });
      await crm.call("POST", "/persons/merge/", {
        primary_id: into.id,
        duplicate_ids: [merged.id],
      });
      const refusal = async (person: Person, args: Record<string, unknown> = {}) => {
        const answer = await queue(person, args);
        expect(answer.isError, `${person.name}: ${answer.text}`).toBe(true);
        return answer.text;
      };
      expect(await refusal(opted)).toBe("Not queued. They asked not to be contacted.");
      expect(await refusal(noEmail)).toBe("Not queued. There is no email address on file.");
      expect(await refusal(noConsent)).toBe("Not queued. No consent to email.");
      expect(await refusal(noTexts, { channel: "text" })).toBe(
        "Not queued. They did not ask for texts.",
      );
      expect(await refusal(waiting, { kind: "nudge" })).toBe(
        "Not queued. They already have a message waiting under Needs you.",
      );
      expect(await refusal(written, { kind: "nudge" })).toBe(
        "Not queued. They were written to in the last 7 days.",
      );
      expect(await refusal(social)).toBe(
        "Not queued. They were found on a social channel: they are written to there, by hand.",
      );
      expect(await refusal(noConsent, { channel: "dm" })).toBe(
        "Not queued. A dm is only for a student found on a social channel. Use email.",
      );
      expect(await refusal(tube, { channel: "dm" })).toBe(
        "Not queued. YouTube has no direct messages: they hear from the school only if they sign up.",
      );
      expect(await refusal(social, { channel: "dm", body: "E2E ".repeat(240) })).toMatch(
        /^Not queued\. With the line added at its foot it is \d+ characters over the 900 a first message may have\.$/,
      );
      const first = await queue(social, {
        channel: "dm",
        body: "E2E: saw your post about nursing.",
      });
      expect(first.isError, first.text).toBe(false);
      expect(await refusal(social, { channel: "dm" })).toBe(
        "Not queued. They already had their one message on Instagram.",
      );
      expect(await refusal(merged)).toBe(
        "Not queued. This record was retired by a merge: write to the one it was merged into.",
      );
      const used = await agentsToday();
      await crm.settings({ dailyDrafts: used });
      expect(await refusal(into)).toBe(
        `Not queued. The agents wrote ${used} drafts in the last 24 hours, the most allowed; try again tomorrow.`,
      );
    } finally {
      await restore();
      await clearRecords(
        crm,
        people.map((p) => p.id),
      );
      // A retired record leaves the lists the sweep reads.
      await crm.call("DELETE", `/persons/${merged.id}/`).catch(() => {});
    }
  });

  test("out-15: a draft linking anywhere but recruit's pages or the school's sites, bare domains included, is refused: “Leave it out: a person can add it when they review the draft.”", async () => {
    const person = await prospectOf(crm, name("Linked"), { email: mail("linked"), consent: true });
    try {
      for (const [body, host] of [
        ["E2E: apply at https://apply.e2e-elsewhere.example/now", "apply.e2e-elsewhere.example"],
        ["E2E: see e2e-elsewhere.example for more.", "e2e-elsewhere.example"],
      ]) {
        const refused = await queue(person, { body });
        expect(refused.text).toBe(
          `Not queued. The link to ${host} is not on recruit's pages or the school's own sites. Leave it out: a person can add it when they review the draft.`,
        );
      }
      const ours = await queue(person, {
        body: `E2E: sign up at ${APP_URL}/p/${encodeURIComponent(org)}/e2e-visit-day`,
      });
      expect(ours.isError, ours.text).toBe(false);
    } finally {
      await clearRecords(crm, [person.id]);
    }
  });

  test("out-16: for an event page, confirmations or reminders are drafted for everyone signed up in the standard words, the uncontactable skipped and counted, and those past the allowance left for another request", async ({
    page,
  }) => {
    const event = await eventPage("Fair", 10);
    const people = [
      await signUp(page, event.slug, "fair-a"),
      await signUp(page, event.slug, "fair-b"),
      await signUp(page, event.slug, "fair-c"),
    ];
    await stopWriting(people[2]);
    const restore = await change(crm, { dailyDrafts: null });
    try {
      type Queued = {
        queued: number;
        already_had_one: number;
        skipped: Record<string, number>;
        left_for_another_call: number;
        waits_for: string;
      };
      const confirm = await tools.call<Queued>(key, "queue_event_messages", {
        event: event.slug,
        kind: "confirmation",
      });
      expect(confirm.data).toEqual({
        queued: 2,
        already_had_one: 0,
        skipped: { "They asked not to be contacted.": 1 },
        left_for_another_call: 0,
        waits_for: "a person, under Needs you",
      });
      const [drafted] = (
        await crm.call<Paginated<Activity>>(
          "GET",
          `/activities/?person=${people[0].id}&metadata__has_key=follow_up&page_size=5`,
        )
      ).results;
      const standard = eventMessage("confirmation", people[0], {
        title: event.name,
        event: event.event,
      });
      expect(drafted).toMatchObject({ title: standard.subject, comment: standard.body });
      // The day's allowance spent, everyone waits for another request.
      await crm.settings({ dailyDrafts: await agentsToday() });
      const remind = await tools.call<Queued>(key, "queue_event_messages", {
        event: event.slug,
        kind: "reminder",
      });
      expect(remind.data).toMatchObject({ queued: 0, left_for_another_call: 3 });
    } finally {
      await restore();
      await clearRecords(
        crm,
        people.map((p) => p.id),
      );
    }
  });

  test("out-37: when a visitor tells Recruit not to contact them, email and texts stop at once", async ({
    page,
  }) => {
    const recruitKey = `e2e-out-recruit-${run}`;
    const { key: visitorKey } = await platform.mintKey(recruitKey, { ownerFallback: false });
    const recruit = endpointOf(page, org, "recruit");
    const email = mail("stop");
    const person = await prospectOf(crm, name("Stop"), {
      email,
      consent: true,
      phone: "+16175550101",
      texts: true,
    });
    try {
      const draft = await draftOf(crm, person, { title: name("Waiting") });
      const said = await recruit.call(visitorKey, "save_inquiry", {
        email,
        summary: "E2E: asked us not to write again.",
        email_ok: false,
      });
      expect(said.isError, said.text).toBe(false);
      const after = await crm.call<Person>("GET", `/persons/${person.id}/`);
      expect(after.metadata).toMatchObject({ opted_out: true, sms_consent: false });
      expect((await queue(person)).text).toBe("Not queued. They asked not to be contacted.");
      expect((await queue(person, { channel: "text" })).text).toBe(
        "Not queued. They asked not to be contacted.",
      );
      await visit(page, needsUrl(org));
      const dialog = await review(page, draft.title);
      await expect(dialog.getByText(OPTED_OUT, { exact: true })).toBeVisible();
      await expect(button(dialog, "Mark sent")).toBeDisabled();
    } finally {
      await platform.dropKey(recruitKey);
      await clearRecords(crm, [person.id]);
    }
  });
});

test.describe("Journey 16: Outreach — review", () => {
  test("out-17: Review shows To, Subject and Message, and for someone found the line recruit adds", async ({
    page,
  }) => {
    const person = await prospectOf(crm, name("Reviewed"), {
      email: mail("reviewed"),
      consent: true,
    });
    const contact = await prospectOf(crm, name("Contact"), {
      email: mail("contact"),
      found: { source: SOURCE },
    });
    const restore = await change(crm, { mailingAddress: POSTAL });
    try {
      const draft = await draftOf(crm, person, { title: name("Visit"), body: "E2E: come visit." });
      const intro = await draftOf(crm, contact, {
        title: name("Intro"),
        body: "E2E: hello from admissions.",
      });
      const line = foundLine(
        await institutionOf(crm, org),
        SOURCE,
        (await settingsOf(crm)).mailingAddress,
      );
      await visit(page, needsUrl(org));
      const dialog = await review(page, draft.title);
      await expect(dialog.getByLabel("To", { exact: true })).toHaveValue(person.primary_email!);
      await expect(dialog.getByLabel("Subject", { exact: true })).toHaveValue(draft.title);
      await expect(dialog.getByLabel("Message", { exact: true })).toHaveValue("E2E: come visit.");
      await expect(dialog.getByText(/^Added at the foot: /)).toHaveCount(0);
      await close(page);
      const found = await review(page, intro.title);
      await expect(found.getByText(`Added at the foot: ${line}`, { exact: true })).toBeVisible();
    } finally {
      await restore();
      await clearRecords(crm, [person.id, contact.id]);
    }
  });

  test("out-18: the dialog's description says which applies: can't be sent and why, not known, sent from the school's own account, Approve and send through <connector>, or sent by hand", async ({
    page,
  }) => {
    const plain = await prospectOf(crm, name("Plain"), { email: mail("plain"), consent: true });
    const refused = await prospectOf(crm, name("Refused"), { email: mail("refused") });
    const social = await prospectOf(crm, name("Social"), {
      found: { platform: "instagram", handle: handle("described"), source: "Instagram #nursing" },
    });
    const people = [plain, refused, social];
    const restore = await change(crm, { mailConnector: SENDING.mailConnector });
    try {
      const why = await draftOf(crm, refused, { title: name("Why") });
      const unknown = await draftOf(crm, plain, {
        title: name("Unknown"),
        approved: { by: "e2e", at: new Date(Date.now() - 10 * 60_000).toISOString() },
        unknown: {
          at: new Date().toISOString(),
          detail: "The sending agent gave no clear answer.",
        },
      });
      const dm = await draftOf(crm, social, { title: name("DM"), channel: "dm" });
      const via = await draftOf(crm, plain, { title: name("Via") });
      await visit(page, needsUrl(org));
      for (const [draft, says] of [
        [why, NO_CONSENT],
        [
          unknown,
          "It is not known whether this message went out. Check the mailbox, then mark it sent or send it from your own mail.",
        ],
        [dm, "A staff member sends this from the school’s own account."],
        [via, "Approve and send goes out through E2E Mail. Nothing leaves until you press it."],
      ] as const) {
        const dialog = await review(page, draft.title);
        await expect(dialog.getByText(says, { exact: true })).toBeVisible();
        await close(page);
      }
      await setAdminMode(page, false);
      const byHand = await review(page, via.title);
      await expect(byHand.getByText(BY_HAND, { exact: true })).toBeVisible();
    } finally {
      await restore();
      await clearRecords(
        crm,
        people.map((p) => p.id),
      );
    }
  });

  test("out-19: Open in mail app and Open in messages open the person's own app with the message filled in", async ({
    page,
  }) => {
    const emailed = await prospectOf(crm, name("Mailed"), { email: mail("mailed"), consent: true });
    const texted = await prospectOf(crm, name("Texted"), { phone: "+16175550102", texts: true });
    try {
      const email = await draftOf(crm, emailed, { title: name("Mail"), body: "E2E: by mail." });
      const text = await draftOf(crm, texted, {
        title: name("Text"),
        body: "E2E: by text.",
        channel: "text",
      });
      await visit(page, needsUrl(org));
      const mailDialog = await review(page, email.title);
      await expect(
        mailDialog.getByRole("link", { name: "Open in mail app", exact: true }),
      ).toHaveAttribute(
        "href",
        sendLink("email", emailed.primary_email!, email.title, "E2E: by mail."),
      );
      await close(page);
      const textDialog = await review(page, text.title);
      await expect(
        textDialog.getByRole("link", { name: "Open in messages", exact: true }),
      ).toHaveAttribute(
        "href",
        sendLink("text", texted.contact_numbers![0], text.title, "E2E: by text."),
      );
    } finally {
      await clearRecords(crm, [emailed.id, texted.id]);
    }
  });

  test("out-20: Mark sent records it as sent by them and takes it off the list: “Marked sent”", async ({
    page,
  }) => {
    const person = await prospectOf(crm, name("Marked"), { email: mail("marked"), consent: true });
    try {
      const draft = await draftOf(crm, person, { title: name("Sent by hand") });
      await visit(page, needsUrl(org));
      const dialog = await review(page, draft.title);
      await button(dialog, "Mark sent").click();
      await expect(toast(page, "Marked sent")).toBeVisible();
      await expect(item(drafts(page), draft.title)).toHaveCount(0, { timeout: 30_000 });
      const after = await crm.call<Activity>("GET", `/activities/${draft.id}/`);
      expect(after.is_done).toBe(true);
      expect((after.metadata?.follow_up as { sent?: { by?: string } } | undefined)?.sent?.by).toBe(
        platform.username,
      );
    } finally {
      await clearRecords(crm, [person.id]);
    }
  });

  test("out-21: Discard keeps the draft as a done note “Not sent: …” that is never drafted again; for a found student it gives up the one message", async ({
    page,
  }) => {
    const person = await prospectOf(crm, name("Discard"), {
      email: mail("discard"),
      consent: true,
    });
    const social = await prospectOf(crm, name("Found"), {
      found: { platform: "instagram", handle: handle("discard"), source: "Instagram #nursing" },
    });
    try {
      const draft = await draftOf(crm, person, { title: name("Not this one") });
      const dm = await draftOf(crm, social, { title: name("First message"), channel: "dm" });
      await visit(page, needsUrl(org));
      for (const it of [draft, dm]) {
        const dialog = await review(page, it.title);
        await button(dialog, "Discard").click();
        await expect(toast(page, "Discarded").first()).toBeVisible();
        await expect(item(drafts(page), it.title)).toHaveCount(0, { timeout: 30_000 });
      }
      const kept = await crm.call<Activity>("GET", `/activities/${draft.id}/`);
      expect(kept).toMatchObject({
        type: "note",
        title: `Not sent: ${draft.title}`,
        is_done: true,
      });
      expect(
        (kept.metadata?.follow_up as { discarded?: { by?: string } } | undefined)?.discarded?.by,
      ).toBe(platform.username);
      expect((await queue(social, { channel: "dm" })).text).toBe(
        "Not queued. They already had their one message on Instagram.",
      );
      expect((await outreachDue()).due.map((d) => d.prospect_id)).not.toContain(social.id);
    } finally {
      await clearRecords(crm, [person.id, social.id]);
    }
  });

  test("out-22: Copy copies the whole text, the added line included: “Copied”", async ({
    page,
  }) => {
    await page.context().grantPermissions(["clipboard-read", "clipboard-write"], { origin: APP });
    const contact = await prospectOf(crm, name("Copied"), {
      email: mail("copied"),
      found: { source: SOURCE },
    });
    const restore = await change(crm, { mailingAddress: POSTAL });
    try {
      const draft = await draftOf(crm, contact, { title: name("Copy"), body: "E2E: copy me." });
      const line = foundLine(
        await institutionOf(crm, org),
        SOURCE,
        (await settingsOf(crm)).mailingAddress,
      );
      await visit(page, needsUrl(org));
      const dialog = await review(page, draft.title);
      await button(dialog, "Copy").click();
      await expect(toast(page, "Copied")).toBeVisible();
      expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(
        withLine("E2E: copy me.", line),
      );
    } finally {
      await restore();
      await clearRecords(crm, [contact.id]);
    }
  });

  test("out-23: when consent changed since the draft, Open, Mark sent and Approve and send are disabled with the reason", async ({
    page,
  }) => {
    const person = await prospectOf(crm, name("Changed"), {
      email: mail("changed"),
      consent: true,
    });
    const restore = await change(crm, SENDING);
    try {
      const draft = await draftOf(crm, person, { title: name("Before the change") });
      await crm.call("PATCH", `/persons/${person.id}/metadata/`, { email_consent: false });
      await visit(page, needsUrl(org));
      const dialog = await review(page, draft.title);
      await expect(dialog.getByText(NO_CONSENT, { exact: true })).toBeVisible();
      await expect(
        dialog.getByRole("link", { name: "Open in mail app", exact: true }),
      ).toBeDisabled();
      for (const control of ["Mark sent", "Approve and send"])
        await expect(button(dialog, control)).toBeDisabled();
    } finally {
      await restore();
      await clearRecords(crm, [person.id]);
    }
  });

  test("out-24: a direct message reads To “@handle on <channel>”, Open profile opens the profile, “N of 900 characters” counts it (red when over), and Mark sent is disabled while over", async ({
    page,
  }) => {
    const at = handle("dm");
    const social = await prospectOf(crm, name("DM"), {
      found: { platform: "instagram", handle: at, source: "Instagram #nursing" },
    });
    try {
      const body = "E2E: saw your post about nursing.";
      const draft = await draftOf(crm, social, { title: name("First"), channel: "dm", body });
      const text = withLine(body, dmLine(await institutionOf(crm, org), "instagram"));
      await visit(page, needsUrl(org));
      const dialog = await review(page, draft.title);
      await expect(dialog.getByLabel("To", { exact: true })).toHaveValue(`@${at} on Instagram`);
      await expect(dialog.getByRole("link", { name: "Open profile", exact: true })).toHaveAttribute(
        "href",
        `https://www.instagram.com/${at}/`,
      );
      const counter = dialog.getByText(/ of 900 characters$/);
      await expect(counter).toHaveText(`${formatNumber(text.length)} of 900 characters`);
      await expect(counter).not.toHaveClass(/text-destructive/);
      await expect(button(dialog, "Mark sent")).toBeEnabled();
      await dialog.getByLabel("Message", { exact: true }).fill("E2E ".repeat(240));
      await expect(counter).toHaveClass(/text-destructive/);
      await expect(button(dialog, "Mark sent")).toBeDisabled();
    } finally {
      await clearRecords(crm, [social.id]);
    }
  });

  test("out-36: Do not contact's hint reads “Set by a person only. Agents cannot change it.”", async ({
    page,
  }) => {
    const person = await crm.prospect(name("Hint"));
    await visit(page, `${APP_HOST}${home(org)}/prospects/${person.id}`);
    const row = main(page)
      .locator("dl > div")
      .filter({ has: page.locator("dt").getByText("Do not contact", { exact: true }) });
    await row.getByRole("button", { name: "About Do not contact" }).hover();
    await expect(page.getByText("Set by a person only. Agents cannot change it.")).toBeVisible();
  });

  test("out-35: with Do not contact on, agents don't draft, review refuses and sending refuses", async ({
    page,
  }) => {
    const person = await prospectOf(crm, name("Do not contact"), {
      email: mail("dnc"),
      consent: true,
    });
    const restore = await change(crm, SENDING);
    try {
      const draft = await draftOf(crm, person, { title: name("Before the stop") });
      await stopWriting(person);
      expect((await queue(person)).text).toBe("Not queued. They asked not to be contacted.");
      await visit(page, needsUrl(org));
      const dialog = await review(page, draft.title);
      await expect(dialog.getByText(OPTED_OUT, { exact: true })).toBeVisible();
      await expect(
        dialog.getByRole("link", { name: "Open in mail app", exact: true }),
      ).toBeDisabled();
      for (const control of ["Mark sent", "Approve and send"])
        await expect(button(dialog, control)).toBeDisabled();
      await close(page);
      await button(drafts(page), "Approve and send all").click();
      const batch = page.getByRole("dialog", { name: "Approve and send all" });
      await expect(
        batch
          .getByRole("region", { name: "Won’t be sent" })
          .getByRole("listitem")
          .filter({ hasText: person.name }),
      ).toHaveText(`${person.name}: Asked not to be contacted`, { timeout: 30_000 });
    } finally {
      await restore();
      await clearRecords(crm, [person.id]);
    }
  });
});

const MAIL_STAND_IN = "E2E Mail stand-in";
const connectorsUrl = (org: string) => `${APP_HOST}${home(org)}/settings?tab=connectors`;
/** An address whose mailbox the mail stand-in refuses (e2e/stand-ins/server.mjs). */
const refused = (what: string) => mail(what).replace(/@example\.edu$/, "@refused.example.edu");
const reread = (draft: Activity) => crm.call<Activity>("GET", `/activities/${draft.id}/`);
const followUpOf = (draft: Activity) =>
  draft.metadata?.follow_up as
    | { approved?: unknown; sent?: unknown; failed?: { detail?: string }; unknown?: unknown }
    | undefined;

/**
 * Sends for real: the mail stand-in chosen in Settings › Connectors as an admin chooses it, which
 * gives the sending agent that one tool, and a window open all day. Answers what puts them back.
 */
async function sendForReal(page: Page) {
  expect(
    HTTPS,
    "the platform reaches the mail stand-in over https: run against an https APP_HOST",
  ).toBe(true);
  await chiefOf(page, crm, org);
  if (!(await platform.servers()).some((s) => s.name === MAIL_STAND_IN))
    throw new Error(
      `No “${MAIL_STAND_IN}” connector: E2E_STAND_INS_URL=<its https address> pnpm e2e:accounts registers it`,
    );
  const { timeZone, sendWindow } = SENDING;
  const restore = await change(crm, { timeZone, sendWindow, mailConnector: null });
  await visit(page, connectorsUrl(org));
  const card = main(page).getByRole("region", { name: "Mail for approved messages", exact: true });
  const picker = card.getByRole("combobox", { name: "Mail connector" });
  await expect(picker).toBeEnabled({ timeout: 30_000 });
  await picker.click();
  await page.getByRole("option", { name: MAIL_STAND_IN, exact: true }).click();
  await button(card, "Save").click();
  await expect(toast(page, "Saved")).toBeVisible({ timeout: 60_000 });
  return restore;
}

/** Messages to send lists only `ours`, as they stand: a batch sends nothing else on the platform. */
async function onlyThese(page: Page, ours: Activity[]) {
  await page.route(/\/api\/crm\/activities\/\?/, async (route) => {
    const url = new URL(route.request().url());
    if (url.searchParams.get("metadata__has_key") !== "follow_up") return route.continue();
    const results = (await Promise.all(ours.map(reread))).filter((a) => !a.is_done);
    await route.fulfill({
      json: { count: results.length, next_page: null, previous_page: null, results },
    });
  });
}

test.describe("Journey 16: Outreach — Approve and send", () => {
  test("out-25: Approve and send, for an admin in Admin mode with a mail connector, sends the email unchanged through the school's mail, says “Sent through <connector>” and takes it off the list", async ({
    page,
  }) => {
    const restore = await sendForReal(page);
    const person = await prospectOf(crm, name("Sent"), { email: mail("sent"), consent: true });
    try {
      const body = `E2E: the open day is on Saturday at 10:00. Reply with any question. ${run}`;
      const draft = await draftOf(crm, person, { title: name("Open day"), body });
      await visit(page, needsUrl(org));
      await setAdminMode(page, true);
      const dialog = await review(page, draft.title);
      await expect(
        dialog.getByText(
          `Approve and send goes out through ${MAIL_STAND_IN}. Nothing leaves until you press it.`,
          { exact: true },
        ),
      ).toBeVisible();
      await button(dialog, "Approve and send").click();
      await expect(toast(page, `Sent through ${MAIL_STAND_IN}`)).toBeVisible({ timeout: 180_000 });
      await expect(item(drafts(page), draft.title)).toHaveCount(0);
      expect(mailSent().filter((m) => m.to === person.primary_email)).toEqual([
        expect.objectContaining({ to: person.primary_email, subject: draft.title, body }),
      ]);
      const after = await reread(draft);
      expect(after.is_done).toBe(true);
      expect(followUpOf(after)).toMatchObject({ sent: { via: MAIL_STAND_IN } });
    } finally {
      await restore();
      await clearRecords(crm, [person.id]);
    }
  });

  test("out-26: a last-moment problem (opted out, address changed, someone already sending, no longer waiting, too long, an empty subject) reads “It was not sent. <why>”", async ({
    page,
  }) => {
    const restore = await change(crm, SENDING);
    const people: Person[] = [];
    try {
      const cases: [string, (person: Person, draft: Activity) => Promise<unknown>, string][] = [
        ["opted out", (p) => stopWriting(p), "Asked not to be contacted"],
        [
          "moved",
          (p) => crm.call("PATCH", `/persons/${p.id}/`, { primary_email: mail("moved") }),
          "Their address changed since you opened this. Look at it again.",
        ],
        [
          "claimed",
          (_, d) =>
            crm.call("PATCH", `/activities/${d.id}/`, {
              metadata: {
                follow_up: {
                  channel: "email",
                  kind: "reply",
                  by: "E2E Staff",
                  approved: { by: "e2e-other", at: new Date().toISOString() },
                },
              },
            }),
          "Someone is already sending this.",
        ],
        [
          "closed",
          (_, d) => crm.call("POST", `/activities/${d.id}/done/`, {}),
          "This message is no longer waiting to be sent.",
        ],
      ];
      const seeded: [Person, Activity][] = [];
      for (const [what] of cases) {
        const person = await prospectOf(crm, name(what), { email: mail(what), consent: true });
        people.push(person);
        seeded.push([person, await draftOf(crm, person, { title: name(`Draft ${what}`) })]);
      }
      const typed = await prospectOf(crm, name("Typed"), { email: mail("typed"), consent: true });
      people.push(typed);
      const typedDraft = await draftOf(crm, typed, { title: name("Draft typed") });
      await visit(page, needsUrl(org));
      for (const [i, [, problem, why]] of cases.entries()) {
        const [person, draft] = seeded[i];
        const dialog = await review(page, draft.title);
        // The dialog has read the person before the problem lands: only the send's own check sees it.
        await expect(button(dialog, "Approve and send")).toBeEnabled();
        await problem(person, draft);
        await button(dialog, "Approve and send").click();
        await expect(dialog.getByRole("alert")).toHaveText(`It was not sent. ${why}`, {
          timeout: 30_000,
        });
        await close(page);
      }
      const dialog = await review(page, typedDraft.title);
      const subject = dialog.getByLabel("Subject", { exact: true });
      await subject.fill("E".repeat(201));
      await button(dialog, "Approve and send").click();
      await expect(dialog.getByRole("alert")).toHaveText(
        "It was not sent. The message is too long: 200 characters for the subject, 4,000 for the text.",
        { timeout: 30_000 },
      );
      await subject.fill("");
      await button(dialog, "Approve and send").click();
      await expect(dialog.getByRole("alert")).toHaveText(
        "It was not sent. The subject is empty: a subject and a message are both needed.",
        { timeout: 30_000 },
      );
      expect(mailSent().filter((m) => people.some((p) => p.primary_email === m.to))).toEqual([]);
    } finally {
      await restore();
      await clearRecords(
        crm,
        people.map((p) => p.id),
      );
    }
  });

  test("out-27: when the sending agent says no, “It was not sent. <its reason>” shows, and the person can retry or send it by hand", async ({
    page,
  }) => {
    const restore = await sendForReal(page);
    const person = await prospectOf(crm, name("Refused"), {
      email: refused("refused"),
      consent: true,
    });
    try {
      const draft = await draftOf(crm, person, { title: name("Refused") });
      await visit(page, needsUrl(org));
      const dialog = await review(page, draft.title);
      await button(dialog, "Approve and send").click();
      const said = dialog.getByRole("alert");
      await expect(said).toHaveText(/^It was not sent\. \S/, { timeout: 180_000 });
      // A clear no lets go of the claim: it can be pressed again, or sent by hand.
      const after = await reread(draft);
      expect(after.is_done).toBe(false);
      expect(followUpOf(after)?.approved).toBeUndefined();
      await expect(said).toHaveText(`It was not sent. ${followUpOf(after)?.failed?.detail}`);
      await expect(button(dialog, "Approve and send")).toBeEnabled();
      await expect(
        dialog.getByRole("link", { name: "Open in mail app", exact: true }),
      ).toBeEnabled();
      await expect(button(dialog, "Mark sent")).toBeEnabled();
      expect(mailSent().filter((m) => m.to === person.primary_email)).toEqual([]);
    } finally {
      await restore();
      await clearRecords(crm, [person.id]);
    }
  });

  test("out-28: with no clear answer the dialog says it is not known whether it went out; Approve and send is hidden and Discard disabled", async ({
    page,
  }) => {
    const person = await prospectOf(crm, name("Unclear"), {
      email: mail("unclear"),
      consent: true,
    });
    const restore = await change(crm, SENDING);
    try {
      const draft = await draftOf(crm, person, {
        title: name("Unclear"),
        approved: { by: "e2e", at: new Date(Date.now() - 10 * 60_000).toISOString() },
        unknown: {
          at: new Date().toISOString(),
          detail: "The sending agent gave no clear answer.",
        },
      });
      await visit(page, needsUrl(org));
      const dialog = await review(page, draft.title);
      await expect(
        dialog.getByText(
          "It is not known whether this message went out. Check the mailbox, then mark it sent or send it from your own mail.",
          { exact: true },
        ),
      ).toBeVisible();
      await expect(button(dialog, "Approve and send")).toHaveCount(0);
      await expect(button(dialog, "Discard")).toBeDisabled();
      await expect(button(dialog, "Mark sent")).toBeEnabled();
    } finally {
      await restore();
      await clearRecords(crm, [person.id]);
    }
  });

  test("out-29: a member who is not an admin in Admin mode is not offered Approve and send; they open it in their own mail", async ({
    pageAs,
  }) => {
    const member = await pageAs("member");
    await landOnHome(member);
    const counselor = await member.evaluate(() =>
      Number(JSON.parse(localStorage.getItem("userData") ?? "{}").user_id),
    );
    const person = await prospectOf(crm, name("Theirs"), { email: mail("theirs"), consent: true });
    const restore = await change(crm, SENDING);
    try {
      const draft = await draftOf(crm, person, { title: name("Their draft"), owner: counselor });
      await visit(member, needsUrl(org));
      await expect(button(drafts(member), "Approve and send all")).toHaveCount(0);
      const dialog = await review(member, draft.title);
      await expect(dialog.getByText(BY_HAND, { exact: true })).toBeVisible();
      await expect(button(dialog, "Approve and send")).toHaveCount(0);
      await expect(
        dialog.getByRole("link", { name: "Open in mail app", exact: true }),
      ).toBeEnabled();
    } finally {
      await restore();
      await clearRecords(crm, [person.id]);
    }
  });

  test("out-30: a second approval of one draft within three minutes reads “Someone is already sending this.”", async ({
    page,
  }) => {
    const person = await prospectOf(crm, name("Twice"), { email: mail("twice"), consent: true });
    const restore = await change(crm, SENDING);
    try {
      const draft = await draftOf(crm, person, { title: name("Approved twice") });
      await visit(page, needsUrl(org));
      const dialog = await review(page, draft.title);
      // Someone else pressed it a moment ago.
      await crm.call("PATCH", `/activities/${draft.id}/`, {
        metadata: {
          follow_up: {
            channel: "email",
            kind: "reply",
            by: "E2E Staff",
            approved: { by: "e2e-other", at: new Date().toISOString() },
          },
        },
      });
      await button(dialog, "Approve and send").click();
      await expect(dialog.getByRole("alert")).toHaveText(
        "It was not sent. Someone is already sending this.",
        { timeout: 30_000 },
      );
      expect(mailSent().filter((m) => m.to === person.primary_email)).toEqual([]);
    } finally {
      await restore();
      await clearRecords(crm, [person.id]);
    }
  });

  test("out-31: Approve and send all lists every email that would go (name, address, subject; expand for the whole text) and why each other one won't", async ({
    page,
  }) => {
    const restore = await change(crm, SENDING);
    const going = await prospectOf(crm, name("Going"), { email: mail("going"), consent: true });
    const noAddress = await prospectOf(crm, name("No address"), { consent: true });
    const stopped = await prospectOf(crm, name("Stopped"), {
      email: mail("stopped"),
      consent: true,
      optedOut: true,
    });
    const unconsented = await prospectOf(crm, name("Unconsented"), { email: mail("unconsented") });
    const approved = await prospectOf(crm, name("Approved"), {
      email: mail("approved"),
      consent: true,
    });
    const texted = await prospectOf(crm, name("Texted"), { phone: "+16175550103", texts: true });
    const people = [going, noAddress, stopped, unconsented, approved, texted];
    try {
      const body = "E2E: the whole text of the message.";
      const goes = await draftOf(crm, going, { title: name("Goes"), body });
      for (const person of [noAddress, stopped, unconsented])
        await draftOf(crm, person, { title: name("Stays") });
      await draftOf(crm, approved, {
        title: name("Claimed"),
        approved: { by: "e2e", at: new Date(Date.now() - 10 * 60_000).toISOString() },
      });
      await draftOf(crm, texted, { title: name("Text"), channel: "text" });
      await visit(page, needsUrl(org));
      await button(drafts(page), "Approve and send all").click();
      const batch = page.getByRole("dialog", { name: "Approve and send all" });
      const goingRow = batch.getByRole("listitem").filter({ hasText: going.primary_email! });
      await expect(goingRow).toContainText(going.name, { timeout: 30_000 });
      await expect(goingRow).toContainText(goes.title);
      await expect(goingRow.getByText(body)).toBeHidden();
      await goingRow.locator("summary").click();
      await expect(goingRow.getByText(body)).toBeVisible();
      await expect(button(batch, "Cancel")).toBeVisible();
      await expect(batch.getByRole("button", { name: /^Send \d+ messages?$/ })).toBeEnabled();
      const left = batch.getByRole("region", { name: "Won’t be sent" });
      for (const [person, why] of [
        [noAddress, "No email address on file"],
        [stopped, "Asked not to be contacted"],
        [unconsented, "No consent to email"],
        [approved, "Already approved; it may have gone out"],
        [texted, "Not an email"],
      ] as const)
        await expect(left.getByRole("listitem").filter({ hasText: person.name })).toHaveText(
          `${person.name}: ${why}`,
        );
    } finally {
      await restore();
      await clearRecords(
        crm,
        people.map((p) => p.id),
      );
    }
  });

  test("out-32: Send N messages sends them one at a time (“<done> of <total>”) and ends with “<sent> sent · <failed> not sent · <unknown> not known” and each failure's reason", async ({
    page,
  }) => {
    test.setTimeout(600_000);
    const restore = await sendForReal(page);
    const people: Person[] = [];
    try {
      for (const [what, email] of [
        ["First", mail("first")],
        ["Second", mail("second")],
        ["Bounced", refused("bounced")],
      ])
        people.push(await prospectOf(crm, name(what), { email, consent: true }));
      const ours: Activity[] = [];
      for (const person of people)
        ours.push(await draftOf(crm, person, { title: name(`Batch ${person.name}`) }));
      await onlyThese(page, ours);
      await visit(page, needsUrl(org));
      await button(drafts(page), "Approve and send all").click();
      const batch = page.getByRole("dialog", { name: "Approve and send all" });
      await batch.getByRole("button", { name: "Send 3 messages" }).click({ timeout: 30_000 });
      for (const done of [1, 2])
        await expect(batch.getByText(`${done} of 3`, { exact: true })).toBeVisible({
          timeout: 180_000,
        });
      await expect(
        batch.getByText("2 sent · 1 not sent · 0 not known", { exact: true }),
      ).toBeVisible({ timeout: 180_000 });
      const bounced = people[2];
      const { failed } = followUpOf(await reread(ours[2]))!;
      await expect(batch.getByRole("listitem")).toHaveText([`${bounced.name}: ${failed?.detail}`]);
      expect(failed?.detail).toBeTruthy();
      const sent = mailSent().filter((m) => people.some((p) => p.primary_email === m.to));
      expect(sent.map((m) => m.to).sort()).toEqual(
        [people[0].primary_email, people[1].primary_email].sort(),
      );
    } finally {
      await restore();
      await clearRecords(
        crm,
        people.map((p) => p.id),
      );
    }
  });

  test("out-33: once a batch is under way, closing the dialog sends nothing after the message in flight", async ({
    page,
  }) => {
    test.setTimeout(600_000);
    const restore = await sendForReal(page);
    const people: Person[] = [];
    try {
      for (const what of ["One", "Two", "Three"])
        people.push(
          await prospectOf(crm, name(what), { email: mail(what.toLowerCase()), consent: true }),
        );
      const ours: Activity[] = [];
      for (const person of people)
        ours.push(await draftOf(crm, person, { title: name(`Stopped ${person.name}`) }));
      await onlyThese(page, ours);
      await visit(page, needsUrl(org));
      await button(drafts(page), "Approve and send all").click();
      const batch = page.getByRole("dialog", { name: "Approve and send all" });
      await batch.getByRole("button", { name: "Send 3 messages" }).click({ timeout: 30_000 });
      // The first is claimed, so it is in flight; then the dialog closes.
      const touched = async () =>
        (await Promise.all(ours.map(reread))).filter((a) => {
          const f = followUpOf(a);
          return f?.approved || f?.sent || f?.failed || f?.unknown;
        });
      await expect.poll(async () => (await touched()).length, { timeout: 60_000 }).toBe(1);
      await button(batch, "Cancel").click();
      await expect(batch).toHaveCount(0);
      const [flight] = await touched();
      const over = (a: Activity) => {
        const f = followUpOf(a);
        return !!(f?.sent || f?.failed || f?.unknown);
      };
      await expect.poll(async () => over(await reread(flight)), { timeout: 180_000 }).toBe(true);
      // Once the message in flight is over, nothing else is claimed or sent.
      await page.waitForTimeout(15_000);
      expect((await touched()).map((a) => a.id)).toEqual([flight.id]);
      const sent = mailSent().filter((m) => people.some((p) => p.primary_email === m.to));
      expect(sent.length).toBeLessThanOrEqual(1);
      expect(sent.every((m) => m.subject === flight.title)).toBe(true);
    } finally {
      await restore();
      await clearRecords(
        crm,
        people.map((p) => p.id),
      );
    }
  });

  test.describe("a person that can't be read", () => {
    test.use({ allowedConsoleErrors: [/\/api\/crm\/persons\//] });

    test("out-34: when a person can't be read the batch says “Could not read the messages: …”; with nothing to send, Send is disabled", async ({
      page,
    }) => {
      const restore = await change(crm, SENDING);
      const unread = await prospectOf(crm, name("Unread"), {
        email: mail("unread"),
        consent: true,
      });
      const stopped = await prospectOf(crm, name("Nothing to send"), {
        email: mail("nothing"),
        consent: true,
        optedOut: true,
      });
      try {
        await draftOf(crm, unread, { title: name("Unreadable") });
        await page.route(new RegExp(`/api/crm/persons/${unread.id}/`), (route) =>
          route.fulfill({ status: 500, json: { detail: "E2E: this person can’t be read." } }),
        );
        await visit(page, needsUrl(org));
        await button(drafts(page), "Approve and send all").click();
        const batch = page.getByRole("dialog", { name: "Approve and send all" });
        await expect(batch.getByRole("alert")).toHaveText(
          "Could not read the messages: E2E: this person can’t be read.",
          { timeout: 30_000 },
        );
        await expect(batch.getByRole("button", { name: /^Send \d+ messages?$/ })).toBeDisabled();
        await close(page);

        // The only email waiting can't go.
        const only = await draftOf(crm, stopped, { title: name("Only one") });
        await page.unrouteAll({ behavior: "ignoreErrors" });
        await page.route(/\/api\/crm\/activities\/\?/, async (route) => {
          const url = new URL(route.request().url());
          if (url.searchParams.get("metadata__has_key") !== "follow_up") return route.continue();
          await route.fulfill({
            json: {
              count: 1,
              next_page: null,
              previous_page: null,
              results: [await crm.call<Activity>("GET", `/activities/${only.id}/`)],
            },
          });
        });
        await visit(page, needsUrl(org));
        await button(drafts(page), "Approve and send all").click();
        await expect(batch.getByRole("button", { name: "Send 0 messages" })).toBeDisabled({
          timeout: 30_000,
        });
      } finally {
        await restore();
        await clearRecords(crm, [unread.id, stopped.id]);
      }
    });
  });

  test("out-39: outside the school's quiet hours Approve and send, one or all, sends nothing and says when sending opens; Open in mail app and Mark sent show the same warning", async ({
    page,
  }) => {
    // A window that is closed now, in UTC.
    const hour = new Date().getUTCHours();
    const pad = (h: number) => `${String(h).padStart(2, "0")}:00`;
    const sendWindow =
      hour <= 21 ? { start: pad(hour + 1), end: pad(hour + 2) } : { start: "00:00", end: "01:00" };
    const check = sendCheck({ timeZone: "UTC", sendWindow });
    if (check.ok || check.reason !== "quiet") throw new Error("The window chosen is open now");
    // ICU's narrow spaces differ between Node and Chrome; the page's text is matched with plain ones.
    const quiet = `It’s quiet hours at the school: messages can go from ${opensAt(check)}.`.replace(
      /[\u00a0\u2009\u202f]/g,
      " ",
    );
    const person = await prospectOf(crm, name("Quiet"), { email: mail("quiet"), consent: true });
    const restore = await change(crm, { ...SENDING, sendWindow });
    try {
      const draft = await draftOf(crm, person, { title: name("At night") });
      await visit(page, needsUrl(org));
      const dialog = await review(page, draft.title);
      // The warning stands beside the hand send too.
      await expect(dialog.getByText(quiet, { exact: true })).toBeVisible();
      await expect(
        dialog.getByRole("link", { name: "Open in mail app", exact: true }),
      ).toBeVisible();
      await expect(button(dialog, "Mark sent")).toBeVisible();
      await button(dialog, "Approve and send").click();
      await expect(dialog.getByRole("alert")).toHaveText(`It was not sent. ${quiet}`, {
        timeout: 30_000,
      });
      await close(page);
      await button(drafts(page), "Approve and send all").click();
      const batch = page.getByRole("dialog", { name: "Approve and send all" });
      await batch.getByRole("button", { name: /^Send \d+ messages?$/ }).click({ timeout: 30_000 });
      await expect(batch.getByRole("alert")).toHaveText(quiet);
      expect(mailSent().filter((m) => m.to === person.primary_email)).toEqual([]);
    } finally {
      await restore();
      await clearRecords(crm, [person.id]);
    }
  });
});
