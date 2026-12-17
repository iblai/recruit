import { describe, expect, it, vi } from "vitest";
import { NotStarted, TurnLost, type TurnInput } from "@/lib/recruit/agent-turn";
import {
  Undrafted,
  coursePrompt,
  draftPage,
  draftPrompt,
  freeSlug,
  parseCourse,
  parseDraft,
} from "@/lib/recruit/draft-page";

const draft = {
  title: "Nursing open house",
  headline: "See where you will learn to be a nurse.",
  subheadline: "Tour the simulation lab and meet faculty.",
  highlights: ["Tour the simulation lab", "Meet nursing faculty and students", 7, ""],
  program: "Nursing",
  term: "Fall 2027",
  cta_label: "Save my seat",
  event: {
    starts_at: "2027-03-13T10:00:00-05:00",
    ends_at: "2027-03-13T13:00:00-05:00",
    place: "Simulation lab",
    sign_up_by: "2027-03-09T23:59:00-05:00",
  },
};

describe("a drafted page (page-61, page-62)", () => {
  it("is an unpublished event page from the answer, around any prose", () => {
    const page = parseDraft(
      `Here it is:\n\`\`\`json\n${JSON.stringify(draft)}\n\`\`\``,
      "America/New_York",
    );
    expect(page).toMatchObject({
      slug: "nursing-open-house",
      headline: "See where you will learn to be a nurse.",
      highlights: ["Tour the simulation lab", "Meet nursing faculty and students"],
      program: "Nursing",
      term: "Fall 2027",
      ctaLabel: "Save my seat",
      published: false,
      event: {
        startsAt: "2027-03-13T15:00:00.000Z",
        endsAt: "2027-03-13T18:00:00.000Z",
        timeZone: "America/New_York",
        place: "Simulation lab",
        signUpBy: "2027-03-10T04:59:00.000Z",
      },
    });
  });

  it("is a plain page when there is no event, or none it can date", () => {
    expect(parseDraft(JSON.stringify({ ...draft, event: null }), "UTC").event).toBeUndefined();
    const undated = {
      ...draft,
      event: { starts_at: "next Saturday" },
      highlights: "no",
      cta_label: 5,
    };
    const page = parseDraft(JSON.stringify(undated), "UTC");
    expect(page.event).toBeUndefined();
    expect(page.ctaLabel).toBe(parseDraft(JSON.stringify({ title: "x" }), "UTC").ctaLabel);
  });

  it("says what is wrong rather than saving a default page (page-64)", () => {
    expect(() => parseDraft("I could not find that in the catalog.", "UTC")).toThrow(
      new Undrafted("Its answer was not a page."),
    );
    expect(() => parseDraft("[1, 2]", "UTC")).toThrow("Its answer was not a page.");
    expect(() => parseDraft("{}", "UTC")).toThrow("Its answer had no title.");
    const backwards = { ...draft, event: { ...draft.event, ends_at: "2027-03-13T09:00:00-05:00" } };
    expect(() => parseDraft(JSON.stringify(backwards), "UTC")).toThrow(
      "The event ends after it starts.",
    );
  });
});

const lesson = (n: number, extra = {}) => ({
  title: `Lesson ${n}`,
  body: [`What lesson ${n} says.`],
  question: `What about ${n}?`,
  ...extra,
});

describe("a drafted taster course (tst-02, tst-03)", () => {
  it("keeps the usable lessons, cut to the limits, at the program's address", () => {
    const page = parseCourse(
      JSON.stringify({
        title: "Nursing taster",
        headline: "Is nursing for you?",
        lessons: [
          lesson(1),
          lesson(2, { body: "One paragraph", question: "" }),
          { title: "" },
          null,
          lesson(3),
        ],
      }),
      "Nursing",
    );
    expect(page.slug).toBe("nursing-taster-course");
    expect(page.ctaLabel).toBe("Ask about this program");
    expect(page.course?.lessons).toEqual([
      { title: "Lesson 1", body: ["What lesson 1 says."], question: "What about 1?" },
      { title: "Lesson 2", body: ["One paragraph"] },
      { title: "Lesson 3", body: ["What lesson 3 says."], question: "What about 3?" },
    ]);
    expect(page.published).toBe(false);
  });

  it("names the program when there are too few lessons", () => {
    expect(() => parseCourse(JSON.stringify({ lessons: [lesson(1)] }), "Nursing")).toThrow(
      "Its answer had too few lessons: the documents may say too little about Nursing.",
    );
    expect(() => parseCourse("nothing", "Nursing")).toThrow("Its answer was not a course.");
    expect(parseCourse(JSON.stringify({ lessons: [lesson(1), lesson(2)] }), "Nursing").title).toBe(
      "Nursing",
    );
  });
});

describe("a free address (page-63)", () => {
  it("adds -2, -3… until the platform reports it free", async () => {
    const taken = vi.fn<(text: string) => Promise<Set<string>>>(
      async () => new Set(["open-day", "open-day-2"]),
    );
    expect(await freeSlug("open-day", taken)).toBe("open-day-3");
    expect(taken).toHaveBeenCalledWith("open-day");
    expect(await freeSlug("fresh", async () => new Set())).toBe("fresh");
  });
});

describe("asking Recruit (FR-114)", () => {
  const base = {
    platform: "acme",
    username: "ada",
    agentId: "rec-1",
    timeZone: "America/New_York",
    now: new Date("2027-02-01T12:00:00Z"),
  };

  it("asks for a page in the school's day and zone, as a draft request", async () => {
    let asked: TurnInput | undefined;
    const page = await draftPage({
      ...base,
      kind: "page",
      brief: "Open house for admitted nursing students.",
      turn: async (input) => {
        asked = input;
        return JSON.stringify(draft);
      },
    });
    expect(page.title).toBe("Nursing open house");
    expect(asked).toMatchObject({
      platform: "acme",
      username: "ada",
      agentId: "rec-1",
      metadata: { purpose: "draft" },
    });
    expect(asked?.prompt).toBe(
      draftPrompt("Open house for admitted nursing students.", "2027-02-01", "America/New_York"),
    );
  });

  it("asks for a course about the program, with what to stress", async () => {
    let asked: TurnInput | undefined;
    await draftPage({
      ...base,
      kind: "course",
      brief: " the clinicals ",
      program: " Nursing ",
      turn: async (input) => {
        asked = input;
        return JSON.stringify({ lessons: [lesson(1), lesson(2)] });
      },
    });
    expect(asked?.prompt).toBe(coursePrompt("Nursing", "the clinicals"));
    expect(coursePrompt("Nursing", "")).not.toMatch(/emphasized/);
  });

  it("says why when the turn fails", async () => {
    const failing = (e: unknown) =>
      draftPage({ ...base, kind: "page", brief: "x", turn: async () => Promise.reject(e) });
    await expect(failing(new NotStarted(403, ""))).rejects.toThrow(
      "The platform refused the request.",
    );
    await expect(failing(new TurnLost("timeout"))).rejects.toThrow("It took over a minute.");
    await expect(failing(new TurnLost("closed"))).rejects.toThrow(
      "The connection broke before it answered.",
    );
  });
});
