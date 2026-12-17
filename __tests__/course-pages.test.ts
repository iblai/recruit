import { describe, expect, it } from "vitest";
import type { PublicWebForm, WebForm, WebFormInput } from "@/lib/crm/types";
import {
  COURSE_LIMITS,
  courseProblems,
  fromPublicWebForm,
  fromWebForm,
  newLandingPage,
  toWebForm,
  validateLandingPage,
  type PageCourse,
} from "@/lib/recruit/landing-pages";

const now = new Date("2026-12-02T20:00:00Z");
const course: PageCourse = {
  lessons: [
    {
      title: "What a nurse does in a day",
      body: ["A shift starts with a handover.", "Then rounds."],
      question: "Which part of the day would you look forward to?",
    },
    { title: "How the program is built", body: ["Two years of science, two of clinical work."] },
  ],
};
const saved = (input: WebFormInput) =>
  ({ id: 1, platform: 1, created_at: "", updated_at: "", ...input }) as WebForm;

describe("a taster course on a landing page (FR-111)", () => {
  const page = newLandingPage({ title: "A taste of Nursing", program: "Nursing", course }, now);

  it("is kept in the page's copy and read back, for staff and for visitors; its sign-ups remember it (tst-11)", () => {
    const form = toWebForm(page);
    expect(form.metadata?.course).toEqual(course);
    expect(form.routing?.deal_metadata).toEqual({
      program: "Nursing",
      course: "a-taste-of-nursing",
    });
    const back = fromWebForm(saved(form));
    expect(back.course).toEqual(course);
    expect(back.extra).toEqual({});
    expect(back.dealExtra).toEqual({});
    const served = { app: "recruit", ...form } as unknown as PublicWebForm;
    expect(fromPublicWebForm(served).course).toEqual(course);
  });

  it("goes with its last lesson (tst-05)", () => {
    const off = toWebForm({ ...fromWebForm(saved(toWebForm(page))), course: undefined });
    expect(off.metadata).not.toHaveProperty("course");
    expect(off.routing?.deal_metadata).toEqual({ program: "Nursing" });
  });

  it("is read with only what a lesson carries, untitled ones kept so they are named", () => {
    const read = (stored: unknown) =>
      fromPublicWebForm({
        ...(toWebForm(page) as unknown as PublicWebForm),
        metadata: { course: stored },
      }).course;
    expect(
      read({
        lessons: [
          null,
          "x",
          [],
          { title: " One ", body: ["a", 3, null], question: "  ", html: "<b>x</b>" },
          { body: ["no title"], question: " Why? " },
        ],
      }),
    ).toEqual({
      lessons: [
        { title: "One", body: ["a"] },
        { title: "", body: ["no title"], question: "Why?" },
      ],
    });
    for (const nothing of [{ lessons: [] }, { lessons: "x" }, "x", [], null])
      expect(read(nothing)).toBeUndefined();
  });
});

describe("a course's problems (tst-07)", () => {
  it("pass a short course, and hold publishing, not a draft's save", () => {
    expect(courseProblems(course)).toEqual([]);
    const one = newLandingPage({ title: "T", course: { lessons: [course.lessons[0]] } }, now);
    expect(validateLandingPage(one)).toEqual([]);
    expect(validateLandingPage(one, { publish: true })).toEqual([
      { field: "course", message: "A course has 2 to 6 lessons." },
    ]);
  });

  it("allow 2 to 6 lessons", () => {
    const lessons = (n: number) => ({
      lessons: Array.from({ length: n }, (_, i) => ({ title: `L${i}`, body: ["x"] })),
    });
    expect(COURSE_LIMITS.lessons).toEqual([2, 6]);
    expect(courseProblems(lessons(6))).toEqual([]);
    expect(courseProblems(lessons(7))).toEqual(["A course has 2 to 6 lessons."]);
  });

  it("name the lesson that is wrong", () => {
    expect(
      courseProblems({
        lessons: [
          { title: "", body: ["x"] },
          { title: " ", body: [" "] },
          { title: "Long", body: ["x".repeat(601)], question: "q".repeat(201) },
          { title: "Many", body: ["a", "b", "c", "d", "e"] },
          { title: "x".repeat(121), body: ["x".repeat(600)], question: "q".repeat(200) },
        ],
      }),
    ).toEqual([
      "Lesson 1 needs a title.",
      "Lesson 2 needs a title.",
      "“Lesson 2” needs some text.",
      "Keep each paragraph of “Long” under 600 characters.",
      "Keep the question of “Long” under 200 characters.",
      "Keep “Many” to 4 paragraphs.",
      `Keep the title of “${"x".repeat(121)}” under 120 characters.`,
    ]);
  });
});
