import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { lookGuide, type FoundPlatform } from "@/lib/finder/found";
import {
  FIND_PREFIX,
  OUTREACH_PROMPT,
  SEARCH_PREFIX,
  channelsOf,
  dailyAt,
  everyPage,
  findingPrompt,
  findingTitle,
  rightAway,
  schoolTime,
  schoolWeekday,
  searchOf,
  searchesOn,
  validWho,
  weeklyAt,
  whoOf,
} from "@/lib/finder/schedule";

const NY = "America/New_York";
const crontab = (minute: string, hour: string, day_of_week = "*") => ({
  minute,
  hour,
  day_of_week,
  day_of_month: "*",
  month_of_year: "*",
});

describe("daily outreach's clock (sched-02, sched-03)", () => {
  it("runs at 8:00 in the school's zone, said in the platform's UTC, from the next time it comes round", () => {
    // 14:30 UTC on Wednesday is 9:30 in New York: 8:00 has passed, so Thursday.
    const later = dailyAt(8, NY, new Date("2027-03-10T14:30:00Z"));
    expect(later).toEqual({ crontab: crontab("0", "13"), start_time: "2027-03-11T13:00:00.000Z" });
    // 10:00 UTC is 5:00 in New York: today.
    expect(dailyAt(8, NY, new Date("2027-03-10T10:00:00Z")).start_time).toBe(
      "2027-03-10T13:00:00.000Z",
    );
  });

  it("keeps a half-hour zone's minutes", () => {
    expect(dailyAt(8, "Asia/Kolkata", new Date("2027-03-10T00:00:00Z")).crontab).toEqual(
      crontab("30", "2"),
    );
  });

  it("refuses to guess a zone", () => {
    expect(() => dailyAt(8, "")).toThrow(RangeError);
    expect(() => weeklyAt(7, 1, "Nowhere/Place")).toThrow(RangeError);
  });

  it("reads a task's time and weekday on the school's clock", () => {
    const now = new Date("2027-03-10T12:00:00Z");
    expect(schoolTime(crontab("0", "13"), NY, now)).toBe("8:00 AM");
    expect(schoolTime(undefined, NY)).toBe("");
    expect(schoolTime(crontab("0", "*"), NY)).toBe("");
    expect(schoolTime(crontab("", "13"), NY)).toBe("");
    expect(schoolTime(crontab("0", "13"), "")).toBe("");
    expect(schoolWeekday(crontab("0", "12", "1"), NY, now)).toBe("Monday");
    expect(schoolWeekday(crontab("0", "12"), NY, now)).toBe("");
    expect(schoolWeekday(crontab("0", "12", ""), NY, now)).toBe("");
  });
});

describe("saved searches' clock (sched-07)", () => {
  it("runs every Monday at 7:00 in the school's zone, from the next Monday", () => {
    // Wednesday 2027-03-10: the next Monday is the 15th, 7:00 EDT is 11:00 UTC.
    const weekly = weeklyAt(7, 1, NY, new Date("2027-03-10T12:00:00Z"));
    expect(weekly).toEqual({
      crontab: crontab("0", "11", "1"),
      start_time: "2027-03-15T11:00:00.000Z",
    });
    // On a Monday after 7:00, the Monday after.
    expect(weeklyAt(7, 1, NY, new Date("2027-03-15T12:00:00Z")).start_time).toBe(
      "2027-03-22T11:00:00.000Z",
    );
  });

  it("runs a one-off from this minute", () => {
    const now = new Date("2027-03-10T12:00:00Z");
    expect(rightAway(now)).toEqual({
      crontab: crontab("*", "*"),
      start_time: now.toISOString(),
    });
  });
});

describe("what the runs are told", () => {
  it("drafts and never sends", () => {
    expect(OUTREACH_PROMPT).toMatch(/list_outreach_due/);
    expect(OUTREACH_PROMPT).toMatch(/You send nothing/);
  });

  const search = {
    who: "Adults in Ohio thinking of going back to school for nursing",
    channels: ["reddit", "instagram"] as FoundPlatform[],
    every: "week" as const,
  };

  it("takes who to look for as one line of 10 to 300 characters", () => {
    expect(whoOf("  Shop owners\n in  Austin \t asking about\r\nbookkeeping courses ")).toBe(
      "Shop owners in Austin asking about bookkeeping courses",
    );
    expect(validWho("a".repeat(10))).toBe(true);
    expect(validWho("a".repeat(300))).toBe(true);
    expect(validWho("a".repeat(9))).toBe(false);
    expect(validWho("a".repeat(301))).toBe(false);
    // Nine characters once its spaces are joined and trimmed.
    expect(validWho("  a  a  a  a  a  ")).toBe(false);
    expect(validWho("")).toBe(false);
  });

  it("titles the task with the sentence, cut to 160 characters when the two are longer", () => {
    expect(findingTitle(search)).toBe(`Find: ${search.who}`);
    const at = (n: number) => findingTitle({ ...search, who: "w".repeat(n) });
    expect(at(154)).toBe(`Find: ${"w".repeat(154)}`);
    expect(at(154)).toHaveLength(160);
    expect(at(155)).toBe(`Find: ${"w".repeat(153)}…`);
    expect(at(155)).toHaveLength(160);
    expect(at(300)).toBe(`Find: ${"w".repeat(153)}…`);
    expect(findingTitle({ ...search, who: "  Shop   owners\nin Austin  " })).toBe(
      "Find: Shop owners in Austin",
    );
  });

  it("opens the request with the whole sentence and hands it over as the criteria", () => {
    const prompt = findingPrompt({ ...search, where: "r/nursing" });
    expect(prompt.split("\n")[0]).toBe(`${SEARCH_PREFIX}${search.who}`);
    expect(prompt).toContain(`the criteria "${search.who}"`);
    expect(prompt).toMatch(/Channels: Reddit, Instagram\./);
    expect(prompt).toMatch(/Where to look: r\/nursing\./);
    expect(prompt).toContain("at most 50 results a call, public posts only");
    expect(prompt).toContain(lookGuide(["reddit", "instagram"]));
    expect(prompt).not.toContain("YouTube:");
    expect(prompt).not.toMatch(/Students interested|class of/);
    const long = findingPrompt({ ...search, who: "w".repeat(300) });
    expect(long.split("\n")[0]).toBe(`${SEARCH_PREFIX}${"w".repeat(300)}`);
    expect(findingPrompt({ ...search, channels: ["x"] })).toContain(
      "Where to look: public hashtags, communities, search terms and videos you choose to fit who the search describes.",
    );
    expect(findingPrompt({ ...search, where: "   " })).toMatch(/Where to look: public hashtags/);
  });

  it("tells a scheduled run to ask nothing and that only the shortlist call proposes anyone", () => {
    const prompt = findingPrompt(search);
    expect(prompt).toMatch(/ask nothing, and wait for no confirmation/);
    expect(prompt).toMatch(
      /Keep only people who say in their own words that they are who the search describes/,
    );
    expect(prompt).toMatch(
      /anyone who says or appears to be under 16, and anyone not writing about themselves/,
    );
    expect(prompt).toMatch(
      /Once every channel is read, if you kept anyone, call shortlist_found_students once with all of them/,
    );
    expect(prompt).toMatch(/a run that ends without it proposed nobody/);
    expect(prompt).toMatch(/why any channel gave none\.$/);
  });

  it("closes a search that ticks the Web with its own counts, and any other as before (spec 007)", () => {
    const contract = readFileSync(
      "specs/007-web-channel-apify-connectors/contracts/web-person.md",
      "utf8",
    );
    const step = contract.match(/^4\. Finish with one line: .*$/m)![0];
    expect(step).toMatch(
      /For the Web, say too how many pages gave no one, .* If the Web's search refuses, use no other search/,
    );
    const web = findingPrompt({ ...search, channels: ["reddit", "web"] });
    expect(web.split("\n").at(-1)).toBe(step);
    expect(web).toContain(lookGuide(["reddit", "web"]));
    expect(
      findingPrompt({ ...search, channels: ["web"] })
        .split("\n")
        .at(-1),
    ).toBe(step);
    // Without the Web, feature 006's request to the character.
    expect(findingPrompt(search)).toBe(`Saved search: ${search.who}
Run it now. No one answers during a scheduled run: ask nothing, and wait for no confirmation.
Channels: Reddit, Instagram. Where to look: public hashtags, communities, search terms and videos you choose to fit who the search describes.
1. On each channel, look with the connector's scrapers, at most 50 results a call, public posts only: Reddit: a named community's public listing; its scraper cannot search. Instagram: public hashtags and places.
2. Keep only people who say in their own words that they are who the search describes. Leave out anyone who says or appears to be under 16, and anyone not writing about themselves.
3. Once every channel is read, if you kept anyone, call shortlist_found_students once with all of them, at most 50 (the best matches), the criteria "${search.who}", and where you looked as the source. Only that call proposes them: a run that ends without it proposed nobody. If it refuses, stop and report why.
4. Finish with one line: how many you proposed on each channel in that call, and why any channel gave none.`);
  });

  it("reads a task back as a search made by this feature, one made before it, or neither", () => {
    const prompt = findingPrompt(search);
    expect(searchOf({ title: findingTitle(search), prompt, one_off: false })).toEqual({
      line: search.who,
      made: "now",
    });
    const long = { ...search, who: "w".repeat(300) };
    expect(searchOf({ title: findingTitle(long), prompt: findingPrompt(long) })?.line).toBe(
      "w".repeat(300),
    );
    expect(
      searchOf({
        title: `${FIND_PREFIX}Nursing · Queens · 2027`,
        prompt:
          'Run the saved search "Students interested in Nursing who live or study in Queens".',
      }),
    ).toEqual({ line: "Nursing · Queens · 2027", made: "before" });
    expect(searchOf({ title: "Daily outreach", prompt: OUTREACH_PROMPT })).toBeNull();
    // A Run now is a copy that runs once, never a search of its own.
    expect(searchOf({ title: `${findingTitle(search)} (now)`, prompt, one_off: true })).toBeNull();
    expect(searchOf({ title: `${FIND_PREFIX}Nursing · Queens (now)`, one_off: true })).toBeNull();
    expect(searchOf({ prompt: SEARCH_PREFIX })).toBeNull();
    expect(searchOf({})).toBeNull();
  });
});

describe("the channels a saved search looks on (spec 007, chan-08)", () => {
  const now = findingPrompt({
    who: "Shop owners asking about bookkeeping courses",
    channels: ["reddit", "web"],
    every: "week",
  });
  // The request as it was written before feature 006.
  const before = [
    'Run the saved search "Students interested in Nursing who live or study in Ohio". No one answers during a scheduled run: ask nothing, and wait for no confirmation.',
    "Channels: Instagram, YouTube. Where to look: public hashtags, subreddits, search terms and videos you choose to fit the program and the area.",
    "1. On each channel, look the way your instructions say, with the Apify connector's scrapers: at most 50 results a call, public posts only.",
  ].join("\n");
  const old = { title: `${FIND_PREFIX}Nursing in Ohio`, prompt: before };

  it("reads them back from the request, for a search made by feature 006 and one made before it", () => {
    expect(channelsOf({ prompt: now })).toEqual(["reddit", "web"]);
    expect(channelsOf(old)).toEqual(["instagram", "youtube"]);
  });

  it("reads none for a Run now, a task that isn't a search, or a request with no such line", () => {
    expect(channelsOf({ prompt: now, one_off: true })).toEqual([]);
    expect(channelsOf({ title: "Daily outreach", prompt: OUTREACH_PROMPT })).toEqual([]);
    expect(channelsOf({ prompt: `${SEARCH_PREFIX}Shop owners\nNothing about where.` })).toEqual([]);
    expect(channelsOf({ prompt: before })).toEqual([]);
    // A name that is no channel's is left out.
    expect(
      channelsOf({
        prompt: `${SEARCH_PREFIX}Shop owners\nChannels: Instagram, TikTok. Where to look: anywhere.`,
      }),
    ).toEqual(["instagram"]);
  });

  it("counts the searches that look on a channel", () => {
    const tasks = [
      { prompt: now },
      old,
      { prompt: now, one_off: true },
      { title: "Daily outreach" },
    ];
    expect(searchesOn(tasks, "reddit")).toBe(1);
    expect(searchesOn(tasks, "web")).toBe(1);
    expect(searchesOn(tasks, "youtube")).toBe(1);
    expect(searchesOn(tasks, "x")).toBe(0);
    expect(searchesOn([], "reddit")).toBe(0);
  });
});

describe("a list the platform pages", () => {
  it("is read page after page until the platform names no next one", async () => {
    const pages = [
      { results: [1, 2], next_page: 2 },
      { results: [3], next: "https://platform.example/?page=3" },
      { results: [4], next: null, next_page: null },
    ];
    const asked: number[] = [];
    expect(
      await everyPage(async (page) => {
        asked.push(page);
        return pages[page - 1];
      }),
    ).toEqual([1, 2, 3, 4]);
    expect(asked).toEqual([1, 2, 3]);
  });

  it("stops at an empty page, and at an answer with no rows at all", async () => {
    expect(await everyPage(async () => ({ results: [], next_page: 2 }))).toEqual([]);
    expect(await everyPage<number>(async () => ({}))).toEqual([]);
  });

  it("fails as a whole when a page fails", async () => {
    await expect(
      everyPage(async (page) => {
        if (page === 2) throw new Error("no");
        return { results: [1], next_page: 2 };
      }),
    ).rejects.toThrow("no");
  });
});
