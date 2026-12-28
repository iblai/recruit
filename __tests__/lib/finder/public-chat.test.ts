import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { chatMetadata, readPublicChat } from "@/lib/finder/public-chat";
import { sampleChat, sampleChats, SAMPLE_LATENCY_MS } from "@/lib/finder/sample/chats";

const fetchMock = vi.fn<typeof fetch>();
const now = new Date("2027-03-10T15:00:00Z");

beforeEach(() => vi.stubGlobal("fetch", fetchMock));
afterEach(() => {
  fetchMock.mockReset();
  vi.unstubAllGlobals();
});

const settings = (finder: Record<string, unknown>) => ({
  platform_key: "acme",
  platform_name: "Acme",
  metadata: { apps: { finder } },
});
const finder = {
  studentAgentId: "rec-1",
  studentMcpServerId: 9,
  institutionName: "Northfield",
  contactEmail: "admissions@northfield.edu",
  websiteOrigins: ["https://www.northfield.edu", "http://bad.example"],
};
const form = (metadata: Record<string, unknown>) => ({
  app: "finder",
  slug: "open-day",
  name: "Open day",
  metadata: { headline: "Open day", ...metadata },
  fields: [],
  success_title: "",
  success_message: "",
});
const answer = (body: unknown, status = 200) =>
  fetchMock.mockResolvedValueOnce(new Response(JSON.stringify(body), { status }));

describe("the public chat (FR-131)", () => {
  it("is not available on the community platform, without Finder, or for no platform (chat-03)", async () => {
    expect(await readPublicChat("main", settings(finder), "", false)).toEqual({
      state: "unavailable",
    });
    expect(await readPublicChat("acme", settings({}), "", false)).toEqual({ state: "unavailable" });
    expect(await readPublicChat("", settings(finder), "", false)).toEqual({
      state: "unavailable",
    });
    expect(await readPublicChat("acme", null, "", false)).toEqual({ state: "failed" });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("answers under the school's brand, told the school and its email, with its tools' state (chat-01, chat-02)", async () => {
    const chat = await readPublicChat("acme", settings(finder), "", false);
    expect(chat).toMatchObject({
      state: "chat",
      agentId: "rec-1",
      tools: true,
      pageContent:
        "The visitor is on the website of Northfield. The admissions office's email is admissions@northfield.edu.",
      websiteOrigins: ["https://www.northfield.edu"],
    });
    expect(chat).not.toHaveProperty("page");
    const bare = await readPublicChat("acme", settings({ studentAgentId: "rec-1" }), "x", false);
    expect(bare).toMatchObject({
      tools: false,
      pageContent: "The visitor is on the website of Acme.",
    });
  });

  it("tells Finder the page, its event and its lessons, and whether its form is open (chat-12, chat-13)", async () => {
    answer(
      form({
        event: {
          startsAt: "2027-03-20T15:00:00Z",
          timeZone: "America/New_York",
          place: "Main Hall",
        },
        course: { lessons: [{ title: "Clinicals", body: ["You train in hospitals."] }] },
      }),
    );
    const framed = await readPublicChat("acme", settings(finder), "open-day", true, now);
    expect(framed).toMatchObject({ page: "open-day" });
    const told = (framed as { pageContent: string }).pageContent;
    expect(told).toMatch(/They are on the page "Open day"; its sign-up form is on that page/);
    expect(told).toMatch(/It is an event: .*Main Hall \(event "open-day"\)/);
    expect(told).toMatch(/Its lessons:\n1\. Clinicals\nYou train in hospitals\./);

    answer(form({ event: { startsAt: "2027-03-01T15:00:00Z", timeZone: "America/New_York" } }));
    // Other pages: the platform's answer for a page is kept a minute.
    const closed = await readPublicChat("acme", settings(finder), "past-day", true, now);
    expect((closed as { pageContent: string }).pageContent).toMatch(/sign-ups on it have closed/);

    answer(form({}));
    const linked = await readPublicChat("acme", settings(finder), "tour-day", false, now);
    expect((linked as { pageContent: string }).pageContent).toMatch(
      /They came from the page "Open day"\./,
    );
  });

  it("knows only the school for a draft or a malformed page (chat-14)", async () => {
    answer({ detail: "Not found." }, 404);
    const draft = await readPublicChat("acme", settings(finder), "draft-page", true, now);
    expect(draft).not.toHaveProperty("page");
    expect(await readPublicChat("acme", settings(finder), "../etc", true, now)).not.toHaveProperty(
      "page",
    );
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("names the tab after the school and keeps every chat out of search engines (chat-17)", async () => {
    const chat = await readPublicChat("acme", settings(finder), "", false);
    expect(chatMetadata(chat, "Chat with admissions", "Not available")).toEqual({
      title: { absolute: "Chat with admissions · Northfield" },
      robots: { index: false, follow: false },
    });
    expect(chatMetadata({ state: "unavailable" }, "Chat", "Not available").title).toEqual({
      absolute: "Not available",
    });
  });
});

describe("the sample's conversations (conv-04, conv-09, score-09)", () => {
  it("are synthetic chats, newest first, and nothing else answers", () => {
    const chats = sampleChats(now);
    expect(chats).toHaveLength(6);
    expect(chats.map((c) => c.session_id)).toEqual(
      [1, 2, 3, 4, 5, 6].map((n) => `sample-chat-${n}`),
    );
    expect(Date.parse(chats[0].created_at)).toBeGreaterThan(Date.parse(chats[5].created_at));
    expect(sampleChat("sample-chat-2", now)?.messages[0].tool_calls).toEqual([
      { name: "list_events" },
      { name: "book_visit" },
    ]);
    expect(sampleChat("a-real-session", now)).toBeNull();
    expect(SAMPLE_LATENCY_MS).toBeGreaterThan(0);
  });
});
