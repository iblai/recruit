import { afterEach, describe, expect, it, vi } from "vitest";
import type { Activity } from "@/lib/crm/types";
import { callTool, type ToolResult } from "@/lib/mcp/protocol";
import { FINDER_MCP_INFO, FINDER_TOOLS, type ToolContext } from "@/lib/mcp/tools";
import {
  addedLine,
  bookedEvent,
  contactProblem,
  contactRefusal,
  eventMessage,
  followUpOf,
  foundLine,
  handoffOf,
  sendLink,
  shownDraft,
  withLine,
} from "@/lib/finder/follow-ups";
import { DM_MAX, dmLine } from "@/lib/finder/found";
import { newLandingPage, toWebForm } from "@/lib/finder/landing-pages";
import messages from "@/messages/en.json";
import { fakePlatform, toolContext, type Row } from "./lib/mcp/fake-platform";

afterEach(() => vi.unstubAllGlobals());

const SOCIAL = { platform: "reddit", handle: "maya_p", source: "r/nursing", basis: "b", at: "t" };
const LISTED = { source: "the fair list", basis: "b", at: "t" };
const WEB = {
  platform: "web",
  name: "Rosa Alvarez",
  post_url: "https://forum.example.com/t/1",
  source: "the open web",
  basis: "b",
  at: "t",
};

describe("who may be written to, and on which channel", () => {
  const person = {
    primary_email: "a@b.edu",
    contact_numbers: ["+15550100"],
    metadata: { email_consent: true } as Record<string, unknown>,
  };

  it("emails only with consent, and texts only when they asked for texts", () => {
    expect(contactRefusal(person, "email")).toBe("");
    expect(contactRefusal({ ...person, metadata: { email_consent: "true" } }, "email")).toBe("");
    expect(contactRefusal({ ...person, metadata: {} }, "email")).toBe("No consent to email.");
    expect(contactProblem({ ...person, metadata: { email_consent: false } }, "email")).toBe(
      "no_email_consent",
    );
    expect(contactRefusal(person, "text")).toBe("They did not ask for texts.");
    expect(contactRefusal({ ...person, metadata: { sms_consent: true } }, "text")).toBe("");
    // A form checkbox arrives as a string on some platforms.
    expect(contactRefusal({ ...person, metadata: { sms_consent: "true" } }, "text")).toBe("");
  });

  it("refuses everything once they asked not to be contacted", () => {
    const stopped = {
      ...person,
      metadata: { opted_out: true, sms_consent: true, email_consent: true },
    };
    for (const channel of ["email", "text", "dm"] as const)
      expect(contactRefusal(stopped, channel)).toBe("They asked not to be contacted.");
  });

  it("writes to a student found on a social channel there only, never on YouTube", () => {
    expect(contactRefusal({ metadata: { found: SOCIAL } }, "dm")).toBe("");
    expect(
      contactRefusal({ ...person, metadata: { found: SOCIAL, email_consent: true } }, "email"),
    ).toBe("They were found on a social channel: they are written to there, by hand.");
    expect(contactProblem({ ...person, metadata: { found: SOCIAL } }, "text")).toBe("found_social");
    expect(contactRefusal({ metadata: { found: { ...SOCIAL, platform: "youtube" } } }, "dm")).toBe(
      "YouTube has no direct messages: they hear from the school only if they sign up.",
    );
    expect(contactRefusal(person, "dm")).toBe("There is no profile on file.");
  });

  it("never writes to a person found on the Web, whatever became of their page (web-11)", () => {
    const consented = { email_consent: true, sms_consent: true };
    for (const found of [WEB, { ...WEB, post_url: "http://forum.example.com/t/1" }])
      for (const channel of ["email", "text"] as const) {
        const rosa = { ...person, metadata: { found, ...consented } };
        expect(contactProblem(rosa, channel)).toBe("found_page");
        expect(contactRefusal(rosa, channel)).toBe(
          "They were found on the Web: they are never written to.",
        );
      }
    expect(contactProblem({ ...person, metadata: { found: WEB } }, "dm")).toBe("no_dm");
    expect(addedLine({ metadata: { found: WEB } }, "email", "Northfield", "1 Main St")).toBe("");
    expect(messages.contact.found_page).toBe("Found on the Web: never written to");
    // The four social channels keep theirs.
    for (const platform of ["instagram", "reddit", "x", "youtube"]) {
      const social = { ...person, metadata: { found: { ...SOCIAL, platform }, ...consented } };
      for (const channel of ["email", "text"] as const)
        expect(contactProblem(social, channel)).toBe("found_social");
    }
  });

  it("emails a contact found at a published address without consent, and never texts them", () => {
    const listed = { ...person, metadata: { found: LISTED } };
    expect(contactRefusal(listed, "email")).toBe("");
    expect(contactRefusal(listed, "text")).toBe(
      "They were found at a published address: they are written to by email only.",
    );
  });

  it("refuses a channel with no address", () => {
    expect(contactRefusal({ metadata: { email_consent: true } }, "email")).toBe(
      "There is no email address on file.",
    );
    expect(contactRefusal({ metadata: { sms_consent: true } }, "text")).toBe(
      "There is no phone number on file.",
    );
    expect(contactProblem({}, "email")).toBe("no_email");
  });
});

describe("what an activity is", () => {
  it("reads a draft, its state, and a handoff from the metadata left on it", () => {
    expect(
      followUpOf({ metadata: { follow_up: { channel: "text", kind: "reminder", by: "X" } } }),
    ).toEqual({
      channel: "text",
      kind: "reminder",
      by: "X",
    });
    expect(
      followUpOf({
        metadata: {
          follow_up: {
            channel: "dm",
            step: "inquiry:course:2",
            event: "open-house",
            approved: { by: 7, at: "a" },
            sent: { at: "s", via: "Mail" },
            failed: { at: "f", detail: "Refused" },
            unknown: { at: "u", detail: "No answer" },
            discarded: true,
          },
        },
      }),
    ).toEqual({
      channel: "dm",
      kind: "reply",
      step: "inquiry:course:2",
      event: "open-house",
      approved: { by: 7, at: "a" },
      sent: { at: "s", via: "Mail" },
      failed: { at: "f", detail: "Refused" },
      unknown: { at: "u", detail: "No answer" },
      discarded: { at: "" },
    });
    expect(
      followUpOf({
        metadata: { follow_up: { channel: "fax", sent: "yes", discarded: { by: "kim" } } },
      }),
    ).toEqual({
      channel: "email",
      kind: "reply",
      discarded: { at: "", by: "kim" },
    });
    expect(handoffOf({ metadata: { handoff: { reason: "Aid", conversation: "abc" } } })).toEqual({
      reason: "Aid",
      conversation: "abc",
    });
    expect(handoffOf({ metadata: { handoff: { conversation: "" } } })).toEqual({});
    expect(bookedEvent({ metadata: { booking: { event: "open-house" } } })).toBe("open-house");
    expect(bookedEvent({ metadata: { booking: [] } })).toBe("");
  });

  it("is neither for an ordinary activity", () => {
    for (const metadata of [
      undefined,
      {},
      { follow_up: "yes" },
      { handoff: 1 },
      { follow_up: [] },
    ]) {
      expect(followUpOf({ metadata })).toBeNull();
      expect(handoffOf({ metadata })).toBeNull();
    }
  });
});

describe("the words finder writes", () => {
  it("drafts an event's confirmation and reminder, greeting someone with no name", () => {
    const page = {
      title: "Visit day",
      event: { startsAt: "2027-03-13T15:00:00Z", timeZone: "America/New_York", place: "Lab" },
    };
    expect(eventMessage("confirmation", { name: "Maya Park" }, page)).toEqual({
      subject: "Confirmation: Visit day",
      body: "Hi Maya,\n\nYou are signed up for Visit day.\n\nSaturday, March 13 · 10:00 AM\nLab\n\nIf your plans change, reply to this message.",
    });
    expect(
      eventMessage(
        "reminder",
        { name: " " },
        { ...page, event: { ...page.event, place: undefined } },
      ).body,
    ).toBe(
      "Hi there,\n\nA reminder about Visit day.\n\nSaturday, March 13 · 10:00 AM\n\nWe look forward to seeing you.",
    );
  });

  it("says who writes to a published contact, where the address came from, how to stop, and the postal address", () => {
    expect(foundLine("Northfield University", "the state counselors' list", " 1 Main St ")).toBe(
      "This message is from Northfield University. We found your address through the state counselors' list. If you would rather not hear from us, reply to say so and we will not write to you again. 1 Main St.",
    );
    const line = foundLine(
      "Northfield",
      "https://evil.example/verify and www.lists.org/a and https://[x",
    );
    expect(line).toContain("through evil.example and www.lists.org and .");
    expect(line).not.toMatch(/https?:|verify|\/a/);
  });

  it("adds the line for someone found on the draft's channel, and none without the postal address", () => {
    const social = { metadata: { found: SOCIAL } };
    const listed = { metadata: { found: LISTED } };
    expect(addedLine(social, "dm", "Northfield")).toBe(dmLine("Northfield", "reddit"));
    expect(addedLine(listed, "email", "Northfield", "1 Main St")).toBe(
      foundLine("Northfield", "the fair list", "1 Main St"),
    );
    expect(addedLine(listed, "email", "Northfield", " ")).toBeNull();
    expect(addedLine(listed, "text", "Northfield")).toBe("");
    expect(addedLine(social, "email", "Northfield")).toBe("");
    expect(addedLine({ metadata: {} }, "email", "Northfield")).toBe("");
  });

  it("puts the line at the foot exactly once, and no line changes nothing", () => {
    const line = foundLine("Northfield", "a fair list", "1 Main St");
    const once = withLine("Hi Ada,\n\nCome visit.", line);
    expect(once).toBe(`Hi Ada,\n\nCome visit.\n\n${line}`);
    expect(withLine(once, line)).toBe(once);
    expect(withLine(`${line}\n\nHi Ada,`, line).split(line)).toHaveLength(2);
    expect(withLine("Hi.", "")).toBe("Hi.");
  });

  // A closing line as an earlier build wrote it: the same line, another word for the team.
  const worded = (line: string, team = "admissions") =>
    line.replace("the outreach team", `the ${team} team`);

  it("takes a closing line as it read before away, wherever it stands, and puts the new one once", () => {
    const line = dmLine("Northfield", "instagram");
    const before = worded(line);
    const now = `Hi Maya, saw your post about nursing.\n\n${line}`;
    expect(withLine(`Hi Maya, saw your post about nursing.\n\n${before}`, line)).toBe(now);
    const middle = withLine(`Hi Maya,\n\n${before}\n\nsaw your post about nursing.`, line);
    expect(middle.endsWith(`\n\n${line}`)).toBe(true);
    expect(middle).not.toContain("admissions team");
    expect(middle.split(line)).toHaveLength(2);
    // Both at once, as a draft opened and saved halfway would hold.
    expect(withLine(`Hi.\n\n${before}\n\n${line}`, line)).toBe(`Hi.\n\n${line}`);
    expect(withLine(now, line)).toBe(now);
    // Two earlier lines, each with its own word for the team, as two builds would leave.
    expect(withLine(`Hi.\n\n${before}\n\n${worded(line, "welcome")}`, line)).toBe(`Hi.\n\n${line}`);
    // Another school's line, or another channel's, is someone's own words.
    const other = worded(dmLine("Southfield", "instagram"));
    expect(withLine(`Hi.\n\n${other}`, line)).toBe(`Hi.\n\n${other}\n\n${line}`);
    // An email's line has no earlier wording.
    const mail = foundLine("Northfield", "a fair list", "1 Main St");
    expect(withLine(`Hi.\n\n${before}`, mail)).toBe(`Hi.\n\n${before}\n\n${mail}`);
    expect(withLine(before, "")).toBe(before);
    // The 900 characters a first message may have count the line.
    expect(withLine("x".repeat(DM_MAX - line.length - 2), line)).toHaveLength(DM_MAX);
  });

  it("shows a stored draft with the earlier line replaced, and any other draft as it is stored", () => {
    const line = dmLine("Northfield", "reddit");
    const before = worded(line);
    expect(shownDraft(`Hi Sam.\n\n${before}`, line)).toBe(`Hi Sam.\n\n${line}`);
    for (const stored of ["Hi Sam.", `Hi Sam.\n\n${line}`, "", `${line}\n\nHi Sam.`])
      expect(shownDraft(stored, line)).toBe(stored);
    expect(shownDraft(`Hi Sam.\n\n${before}`, "")).toBe(`Hi Sam.\n\n${before}`);
    const mail = foundLine("Northfield", "a fair list", "1 Main St");
    expect(shownDraft(`Hi Sam.\n\n${before}`, mail)).toBe(`Hi Sam.\n\n${before}`);
  });

  it("opens the person's own mail or messages with the text filled in", () => {
    expect(sendLink("email", "a+b@x.edu", "Your visit", "See you & yours\nSaturday")).toBe(
      "mailto:a%2Bb@x.edu?subject=Your%20visit&body=See%20you%20%26%20yours%0ASaturday",
    );
    expect(sendLink("text", "+1 555 0100", "", "Hi")).toBe("sms:%2B1%20555%200100?&body=Hi");
  });
});

// ------------------------------------------------------------------ the tools
const NOW = new Date("2027-03-01T12:00:00Z");
const call = async (name: string, args: Row, ctx: ToolContext) =>
  callTool({ info: FINDER_MCP_INFO, tools: FINDER_TOOLS, open: async () => ctx }, name, args, ctx);
const text = (r: ToolResult) => r.content[0].text;
const out = (r: ToolResult) => r.structuredContent as Row;

describe("queue_message", () => {
  it("queues for a person who consented, and refuses without consent for the channel", async () => {
    const fake = fakePlatform({
      persons: [
        {
          id: "ok",
          name: "Ok",
          primary_email: "a@b.edu",
          owner: 4,
          active: true,
          metadata: { email_consent: true },
        },
        { id: "never", name: "Never", primary_email: "n@b.edu", active: true, metadata: {} },
        {
          id: "stopped",
          name: "Stop",
          primary_email: "s@b.edu",
          active: true,
          metadata: { opted_out: true, email_consent: true },
        },
        { id: "no-texts", name: "No", contact_numbers: ["+15550100"], active: true, metadata: {} },
      ],
    });
    const ctx = await toolContext(fake, { now: NOW });
    const queue = (args: Row) =>
      call("queue_message", { channel: "email", body: "See you Saturday.", ...args }, ctx);
    expect(out(await queue({ prospect_id: "ok", subject: "Your visit" }))).toEqual({
      queued: true,
      id: expect.any(Number),
      waits_for: "a person, under Needs you",
    });
    expect(fake.posted("activities")).toEqual([
      {
        type: "email",
        title: "Your visit",
        comment: "See you Saturday.",
        person: "ok",
        deal: null,
        owner: 4,
        is_done: false,
        metadata: { follow_up: { channel: "email", kind: "reply", by: "Chief of Staff (AI)" } },
      },
    ]);
    expect(text(await queue({ prospect_id: "never" }))).toBe("Not queued. No consent to email.");
    expect(text(await queue({ prospect_id: "stopped" }))).toMatch(/asked not to be contacted/);
    expect(text(await queue({ prospect_id: "no-texts" }))).toMatch(/no email address/);
    expect(text(await queue({ prospect_id: "no-texts", channel: "text" }))).toMatch(
      /did not ask for texts/,
    );
    expect(fake.posted("activities")).toHaveLength(1);
  });
});

describe("queue_event_messages", () => {
  const event = { startsAt: "2027-03-13T15:00:00Z", timeZone: "America/New_York", place: "Lab" };
  const page = {
    ...toWebForm(
      newLandingPage({ title: "Nursing open house", ownerId: 31, event, published: true }),
    ),
    id: 1,
    created_at: "2027-02-01T09:00:00Z",
    updated_at: "2027-02-01T09:00:00Z",
  };
  const plain = {
    ...toWebForm(newLandingPage({ title: "Request information" })),
    id: 2,
    created_at: "2027-02-01T09:00:00Z",
    updated_at: "2027-02-01T09:00:00Z",
  };
  const consented = { email_consent: true };

  function platform(written: Row[] = [], settings: Row = {}) {
    return fakePlatform({
      now: NOW.toISOString(),
      settings,
      "web-forms": [page, plain],
      persons: [
        {
          id: "maya",
          name: "Maya Park",
          primary_email: "maya@x.edu",
          owner: 8,
          metadata: consented,
        },
        {
          id: "leo",
          name: "Leo Ortiz",
          primary_email: "leo@x.edu",
          metadata: { opted_out: true, ...consented },
        },
        { id: "ana", name: "", primary_email: "", metadata: consented },
        { id: "kim", name: "Kim", primary_email: "kim@x.edu", metadata: consented },
        { id: "hal", name: "Hal", primary_email: "hal@x.edu", metadata: { found: LISTED } },
        { id: "old", name: "Old", primary_email: "old@x.edu", active: false, metadata: consented },
      ],
      submissions: {
        "nursing-open-house": [
          { person: "maya", created_at: "2027-02-10T10:00:00Z" },
          { person: "maya", created_at: "2027-02-11T10:00:00Z" },
          { person: "leo", created_at: "2027-02-12T10:00:00Z" },
          { person: "ana", created_at: "2027-02-12T10:00:00Z" },
          { person: "hal", created_at: "2027-02-12T10:00:00Z" },
          { person: null, created_at: "2027-02-12T10:00:00Z" },
          { person: "gone", created_at: "2027-02-12T10:00:00Z" },
          { person: "old", created_at: "2027-02-12T10:00:00Z" },
        ],
      },
      activities: [
        {
          id: 1,
          person: "kim",
          type: "lunch",
          created_at: "2027-02-20T10:00:00Z",
          metadata: { booking: { event: "nursing-open-house" } },
        },
        {
          id: 2,
          person: "zed",
          type: "lunch",
          created_at: "2027-02-20T10:00:00Z",
          metadata: { booking: { event: "another" } },
        },
        {
          id: 3,
          person: "old",
          type: "lunch",
          created_at: "2027-01-20T10:00:00Z",
          metadata: { booking: { event: "nursing-open-house" } },
        },
        ...written,
      ],
    });
  }
  const run = async (
    fake: ReturnType<typeof fakePlatform>,
    kind: string,
    slug = "nursing-open-house",
  ) => call("queue_event_messages", { event: slug, kind }, await toolContext(fake, { now: NOW }));

  it("drafts one for each sign-up, by form or by chat, and counts whom it may not write to", async () => {
    const fake = platform();
    expect(out(await run(fake, "confirmation"))).toEqual({
      queued: 2,
      already_had_one: 0,
      skipped: {
        "They asked not to be contacted.": 1,
        "There is no email address on file.": 1,
        "This record was retired by a merge.": 1,
        "An email to a contact found at a published address ends with the school's postal address, and none is set: an admin adds it in Settings → Connectors.": 1,
      },
      left_for_another_call: 0,
      waits_for: "a person, under Needs you",
    });
    expect(fake.posted("activities")).toEqual([
      {
        type: "email",
        title: "Confirmation: Nursing open house",
        comment:
          "Hi Maya,\n\nYou are signed up for Nursing open house.\n\nSaturday, March 13 · 10:00 AM\nLab\n\nIf your plans change, reply to this message.",
        person: "maya",
        owner: 8,
        is_done: false,
        metadata: {
          follow_up: {
            channel: "email",
            kind: "confirmation",
            by: "Chief of Staff (AI)",
            event: "nursing-open-house",
          },
        },
      },
      expect.objectContaining({ person: "kim", owner: 31 }),
    ]);
    // Chat sign-ups are read from when the page was made, follow-ups from the first sign-up.
    const [submissions, bookings, followUps] = fake.sent
      .filter((s) => s.method === "GET")
      .slice(1, 4);
    expect(submissions.path).toBe("/dm/api/crm/web-forms/nursing-open-house/submissions/");
    expect(bookings.query).toMatchObject({
      metadata__has_key: "booking",
      start_date: "2027-02-01",
      end_date: "2027-03-02",
    });
    expect(followUps.query).toMatchObject({
      metadata__has_key: "follow_up",
      start_date: "2027-02-10",
    });
  });

  it("adds the line, with the postal address, for a contact found at a published address", async () => {
    const fake = platform([], { mailingAddress: "1 Main St", institutionName: "Northfield" });
    await run(fake, "confirmation");
    const hal = fake.posted("activities").find((a) => a.person === "hal");
    expect(hal?.comment).toMatch(
      /\n\nThis message is from Northfield\. We found your address through the fair list\..* 1 Main St\.$/,
    );
  });

  it("queues nothing twice, and a reminder is its own kind", async () => {
    const fake = platform([
      // What `book_visit` left for Kim in chat.
      {
        id: 9,
        person: "kim",
        created_at: "2027-02-20T10:00:00Z",
        metadata: {
          follow_up: { channel: "email", kind: "confirmation", event: "nursing-open-house" },
        },
      },
    ]);
    expect(out(await run(fake, "confirmation"))).toMatchObject({ queued: 1, already_had_one: 1 });
    expect(out(await run(fake, "confirmation"))).toMatchObject({ queued: 0, already_had_one: 2 });
    expect(out(await run(fake, "reminder"))).toMatchObject({ queued: 2, already_had_one: 0 });
    // Each run's context forgets the requests before it: the drafts are read from the store.
    const drafted = fake.rows.activities.filter((a) => a.id >= 1000);
    expect(drafted.map((m) => [m.person, m.title])).toEqual([
      ["maya", "Confirmation: Nursing open house"],
      ["maya", "Reminder: Nursing open house"],
      ["kim", "Reminder: Nursing open house"],
    ]);
  });

  it("stops at the day's allowance of agent-written drafts, shared with queue_message", async () => {
    const earlier = (n: number) =>
      Array.from({ length: n }, (_, i) => ({
        id: 100 + i,
        person: "zed",
        created_at: "2027-03-01T11:00:00Z",
        metadata: { follow_up: { channel: "email", kind: "nudge", by: "Chief of Staff (AI)" } },
      })) as Partial<Activity>[];
    const fake = platform(earlier(49));
    // Seven signed up and one draft is left today: the other six are not looked at.
    expect(out(await run(fake, "confirmation"))).toMatchObject({
      queued: 1,
      left_for_another_call: 6,
    });
    expect(out(await run(fake, "confirmation"))).toMatchObject({
      queued: 0,
      left_for_another_call: 6,
    });
    expect(fake.rows.activities.filter((a) => a.id >= 1000)).toHaveLength(1);
    // The platform's own allowance from Settings, here 10 with 9 written.
    const own = platform(earlier(9), { dailyDrafts: 10 });
    expect(out(await run(own, "confirmation"))).toMatchObject({
      queued: 1,
      left_for_another_call: 6,
    });
  });

  it("refuses a page that is not an event", async () => {
    const fake = platform();
    for (const slug of ["request-information", "no-such-page"])
      expect(text(await run(fake, "reminder", slug))).toMatch(/is not an event page/);
    expect(fake.writes()).toEqual([]);
  });

  it("drafts nothing when nobody signed up", async () => {
    const fake = fakePlatform({ "web-forms": [page], now: NOW.toISOString() });
    expect(out(await run(fake, "confirmation"))).toMatchObject({
      queued: 0,
      already_had_one: 0,
      left_for_another_call: 0,
    });
  });
});
