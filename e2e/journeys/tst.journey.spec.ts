/**
 * Journey 27 — Events and taster courses (US18): a course drafted by Recruit from a program (US10)
 * and its lessons in the editor, and the course as a signed-out visitor reads it on a large screen
 * and on a phone, with the form and Recruit beside it and the course remembered on a sign-up's
 * application. Events are in the page and pub journeys (page-33 to page-36, page-67, pub-24 to
 * pub-26). Pages, funnels and the prospects a sign-up files are seeded or read through the platform
 * as the admin, `E2E`-named and swept after the run; recruit's settings a test sets are put back.
 * Recruit's answer to a draft is stood in for at the socket; its answer to a visitor is its own.
 */
import type { Locator, Page } from "@playwright/test";
import { test, expect } from "../fixtures/test";
import { change } from "../fixtures/agents";
import { crmOf, sweep, type Crm } from "../fixtures/crm";
import { openShowing, pollShowing } from "../fixtures/kept";
import { APP_HOST, home, landOnHome, stamp, visit, tabPanel } from "../fixtures/session";
import { defaultFunnel, recruitOf, recruitTurns, withoutChat } from "../fixtures/visitor";
import type {
  Deal,
  Paginated,
  Person,
  Pipeline,
  PipelineStage,
  WebForm,
} from "../../lib/crm/types";
import {
  fromWebForm,
  slugify,
  type Lesson,
  type PageCourse,
} from "../../lib/recruit/landing-pages";

const run = stamp();
let serial = 0;
const name = (what: string) => `E2E Course ${what} ${run}-${++serial}`;

const lesson = (n: number): Lesson => ({ title: `Lesson about ${n}`, body: [`Paragraph ${n}.`] });
const lessons = (count: number): PageCourse => ({
  lessons: Array.from({ length: count }, (_, i) => lesson(i + 1)),
});

let crm: Crm;
let org: string;

test.afterAll(async ({ browser }) => {
  await sweep(browser);
});

test.describe("Journey 27: Events and taster courses — the editor", () => {
  const main = (page: Page) => page.locator("#main-content");
  const panel = (page: Page) => tabPanel(main(page));
  const preview = (page: Page) => main(page).getByRole("region", { name: "Live preview" });
  const problems = (page: Page) => main(page).getByRole("list", { name: "Problems" });
  const save = (page: Page) => main(page).getByRole("button", { name: "Save", exact: true });
  const toast = (page: Page, text: string) =>
    page.locator("[data-sonner-toast]").filter({ hasText: text });
  const title = (page: Page, n: number) => panel(page).getByLabel(`Lesson ${n} title`);
  const addLesson = (page: Page) =>
    panel(page).getByRole("button", { name: "Add lesson", exact: true });

  test.beforeEach(async ({ page }) => {
    org = await landOnHome(page);
    crm = await crmOf(page, org);
  });

  async function openEditor(page: Page, slug: string) {
    await page.goto(`${APP_HOST}${home(org)}/landing-pages/${slug}`);
    await expect(main(page).getByRole("tab", { name: "Content" })).toBeVisible({
      timeout: 60_000,
    });
  }

  const programField = (dialog: Locator) => dialog.getByLabel("Program", { exact: true });

  /** New landing page on “A taster course”, Recruit set up first where there is none. */
  async function courseDialog(page: Page) {
    await recruitOf(page, crm, org);
    await defaultFunnel(crm);
    await visit(page, `${APP_HOST}${home(org)}/landing-pages?new=1`);
    const dialog = page.getByRole("dialog", { name: "New landing page" });
    await dialog.getByRole("radio", { name: "A taster course" }).check();
    return dialog;
  }

  test("tst-01: with Recruit set up, “A taster course” labels the field Program, and its hint asks for the program until one is typed, then says Recruit writes a few short lessons for review", async ({
    page,
  }) => {
    test.slow();
    const dialog = await courseDialog(page);
    await expect(programField(dialog)).toBeVisible();
    await expect(dialog.getByLabel("Program (optional)")).toHaveCount(0);
    await expect(
      dialog.getByText(
        "Enter the program below, then draft the course. Recruit writes its lessons from your sources.",
        { exact: true },
      ),
    ).toBeVisible();
    await programField(dialog).fill("E2E Nursing");
    await expect(
      dialog.getByText(
        "Recruit writes a few short lessons about this program from your sources. You review them before anything is published.",
        { exact: true },
      ),
    ).toBeVisible();
  });

  test("tst-02: Draft the course, with a program of 120 characters at most and an emphasis, saves Recruit's 2 to 6 lessons, title, headline, subheadline and button (else “Ask about this program”) at <program>-taster-course and opens the editor", async ({
    page,
  }) => {
    test.slow();
    const program = `E2E Marine Biology ${run}`;
    const title = name("Taster");
    // Seven written: a course keeps six.
    const written: Lesson[] = Array.from({ length: 7 }, (_, i) => ({
      title: `What you study, part ${i + 1}`,
      body: [`E2E: the first paragraph of part ${i + 1}.`, `E2E: the second of part ${i + 1}.`],
      ...(i === 0 && { question: "Which shore would you study first?" }),
    }));
    const turns = await recruitTurns(
      page,
      JSON.stringify({
        title,
        headline: "Marine biology, up close",
        subheadline: "Short lessons on what you would study.",
        lessons: written,
      }),
    );
    const dialog = await courseDialog(page);
    await expect(programField(dialog)).toHaveAttribute("maxlength", "120");
    await programField(dialog).fill(program);
    await dialog
      .getByRole("textbox", { name: "From a brief" })
      .fill("E2E: the field station and the small classes.");
    await dialog.getByRole("button", { name: "Draft the course" }).click();
    await expect(
      toast(page, "Landing page created — it is a draft until you publish it"),
    ).toBeVisible({ timeout: 60_000 });
    const slug = slugify(`${program} taster course`);
    await page.waitForURL(`**${home(org)}/landing-pages/${slug}`);
    await expect(main(page).getByRole("tab", { name: "Content" })).toBeVisible({
      timeout: 60_000,
    });
    const drafted = fromWebForm(await crm.call<WebForm>("GET", `/web-forms/${slug}/`));
    expect(drafted).toMatchObject({
      title,
      headline: "Marine biology, up close",
      subheadline: "Short lessons on what you would study.",
      ctaLabel: "Ask about this program",
      program,
      published: false,
    });
    expect(drafted.course?.lessons).toEqual(written.slice(0, 6));
    // What Recruit was asked: a course about this program, with the emphasis, as a draft.
    expect(turns.sent).toHaveLength(1);
    expect(turns.sent[0].prompt).toContain(
      `Draft a short taster course about the program "${program}"`,
    );
    expect(turns.sent[0].prompt).toContain("E2E: the field station and the small classes.");
    expect(turns.sent[0].metadata).toEqual({ purpose: "draft" });
  });

  test("tst-03: an answer with fewer than two usable lessons reads “Recruit could not draft this page. Its answer had too few lessons: the documents may say too little about <program>.” and saves nothing", async ({
    page,
  }) => {
    test.slow();
    const program = `E2E Glassblowing ${run}`;
    await recruitTurns(
      page,
      JSON.stringify({
        title: name("Thin"),
        headline: "E2E: a thin course",
        lessons: [
          { title: "The one lesson", body: ["E2E: the documents say little."] },
          { title: "", body: ["E2E: a lesson with no title."] },
          { title: "E2E: a lesson with no text", body: [] },
        ],
      }),
    );
    const dialog = await courseDialog(page);
    await programField(dialog).fill(program);
    await dialog.getByRole("button", { name: "Draft the course" }).click();
    await expect(
      toast(
        page,
        `Recruit could not draft this page. Its answer had too few lessons: the documents may say too little about ${program}.`,
      ),
    ).toBeVisible({ timeout: 60_000 });
    await expect(dialog).toBeVisible();
    await expect(
      crm.call("GET", `/web-forms/${slugify(`${program} taster course`)}/`),
    ).rejects.toThrow(/HTTP 404/);
  });

  test("tst-04: Add lessons under Lessons (“A short taster course: 2 to 6 lessons, read without an account, above the chat.”) adds two empty lessons", async ({
    page,
  }) => {
    const it = await crm.page(name("Add"), { published: false });
    await openEditor(page, it.slug);
    await expect(
      panel(page).getByText(
        "A short taster course: 2 to 6 lessons, read without an account, above the chat.",
      ),
    ).toBeVisible();
    await expect(title(page, 1)).toHaveCount(0);
    await panel(page).getByRole("button", { name: "Add lessons" }).click();
    await expect(title(page, 1)).toHaveValue("");
    await expect(title(page, 2)).toHaveValue("");
    await expect(title(page, 3)).toHaveCount(0);
    await expect(panel(page).getByRole("button", { name: "Add lessons" })).toHaveCount(0);
  });

  test("tst-05: a lesson has a title (“Lesson n title”), text one paragraph a line, an optional question, Move up, Move down and Remove lesson; removing the last lesson removes the course", async ({
    page,
  }) => {
    const it = await crm.page(name("Lesson"), { course: lessons(2) });
    await openEditor(page, it.slug);
    await expect(title(page, 1)).toHaveAttribute("placeholder", "Lesson 1 title");
    await expect(title(page, 1)).toHaveValue("Lesson about 1");
    const text = panel(page).getByLabel("Lesson 1 text");
    await expect(text).toHaveAttribute("placeholder", "One paragraph per line");
    await text.fill("");
    await text.pressSequentially("First line.\nSecond line.");
    await expect(preview(page).getByText("Second line.")).toBeVisible();
    const question = panel(page).getByLabel("Lesson 1 question");
    await expect(question).toHaveAttribute("placeholder", "A question to think about (optional)");
    await question.fill("What would you ask a nurse?");
    await expect(preview(page).getByText("What would you ask a nurse?")).toBeVisible();

    await expect(panel(page).getByRole("button", { name: "Move up" }).first()).toBeDisabled();
    await panel(page).getByRole("button", { name: "Move down" }).first().click();
    await expect(title(page, 1)).toHaveValue("Lesson about 2");
    await expect(title(page, 2)).toHaveValue("Lesson about 1");
    await expect(panel(page).getByLabel("Lesson 2 text")).toHaveValue("First line.\nSecond line.");
    await expect(panel(page).getByRole("button", { name: "Move down" }).last()).toBeDisabled();
    await panel(page).getByRole("button", { name: "Move up" }).last().click();
    await expect(title(page, 1)).toHaveValue("Lesson about 1");

    for (let left = 2; left > 0; left--)
      await panel(page).getByRole("button", { name: "Remove lesson" }).first().click();
    await expect(panel(page).getByRole("button", { name: "Add lessons" })).toBeVisible();
    await save(page).click();
    await expect(toast(page, "Page saved")).toBeVisible({ timeout: 20_000 });
    const form = await crm.call<WebForm>("GET", `/web-forms/${it.slug}/`);
    expect(form.metadata).not.toHaveProperty("course");
    expect(form.routing.deal_metadata).not.toHaveProperty("course");
  });

  test("tst-06: with fewer than six lessons Add lesson shows", async ({ page }) => {
    const it = await crm.page(name("Six"), { course: lessons(5) });
    await openEditor(page, it.slug);
    await expect(addLesson(page)).toBeVisible();
    await addLesson(page).click();
    await expect(title(page, 6)).toHaveValue("");
    await expect(addLesson(page)).toHaveCount(0);
  });

  test("tst-07: course problems name the lesson: 2 to 6 lessons, a title, at most 120 characters, some text, four paragraphs of 600 at most, a question of 200", async ({
    page,
  }) => {
    const it = await crm.page(name("Problems"), {
      published: false,
      course: { lessons: [{ title: "", body: [] }] },
    });
    await openEditor(page, it.slug);
    await expect(problems(page).getByRole("listitem")).toHaveText([
      "A course has 2 to 6 lessons.",
      "Lesson 1 needs a title.",
      "“Lesson 1” needs some text.",
    ]);
    await addLesson(page).click();
    await title(page, 1).fill("Long");
    await panel(page)
      .getByLabel("Lesson 1 text")
      .fill(["a", "b", "c", "d", "x".repeat(601)].join("\n"));
    await panel(page).getByLabel("Lesson 1 question").fill("q".repeat(201));
    await title(page, 2).fill("t".repeat(121));
    await panel(page).getByLabel("Lesson 2 text").fill("Some text.");
    await expect(problems(page).getByRole("listitem")).toHaveText([
      "Keep “Long” to 4 paragraphs.",
      "Keep each paragraph of “Long” under 600 characters.",
      "Keep the question of “Long” under 200 characters.",
      `Keep the title of “${"t".repeat(121)}” under 120 characters.`,
    ]);
  });
});

test.describe("Journey 27: Events and taster courses — the visitor", () => {
  // The visitor holds no session.
  test.use({ storageState: { cookies: [], origins: [] } });

  const pub = (slug: string) => `${APP_HOST}/p/${encodeURIComponent(org)}/${slug}`;
  const form = (page: Page) => page.getByRole("form");
  const course = (page: Page) => page.getByRole("list", { name: "Lessons" });

  test.beforeEach(async ({ pageAs }) => {
    const admin = await pageAs("admin");
    org = await landOnHome(admin);
    crm = await crmOf(admin, org);
  });

  /** Opens a public page and waits for its headline. */
  async function open(page: Page, url: string) {
    await page.goto(url);
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible({ timeout: 60_000 });
  }

  test("tst-08: a published course shows numbered lessons, the first open, each with its paragraphs and “Think about it:” question, and the form beside them", async ({
    page,
  }) => {
    const it = await crm.page(name("Read"), {
      course: {
        lessons: [
          {
            title: "What a nurse does in a day",
            body: ["A shift starts with a handover.", "Then rounds."],
            question: "Which part of the day would you look forward to?",
          },
          { title: "How the program is built", body: ["Two years of science, two of clinical."] },
        ],
      },
    });
    await page.setViewportSize({ width: 1440, height: 900 });
    await open(page, pub(it.slug));
    const items = course(page).getByRole("listitem");
    await expect(items).toHaveCount(2);
    await expect(items.nth(0).locator("summary")).toContainText("1.");
    await expect(items.nth(0).locator("summary")).toContainText("What a nurse does in a day");
    await expect(items.nth(1).locator("summary")).toContainText("2.");
    await expect(page.getByText("A shift starts with a handover.")).toBeVisible();
    await expect(page.getByText("Then rounds.")).toBeVisible();
    await expect(items.nth(0)).toContainText(
      "Think about it: Which part of the day would you look forward to?",
    );
    const second = page.getByText("Two years of science, two of clinical.");
    await expect(second).toBeHidden();
    await items.nth(1).locator("summary").click();
    await expect(second).toBeVisible();
    const box = async (l: Locator) => (await l.boundingBox())!;
    expect((await box(form(page))).x).toBeGreaterThan(
      (await box(course(page))).x + (await box(course(page))).width - 1,
    );
  });

  test("tst-09: on a phone 390 pixels wide the lessons, the chat and the form share one left and right edge, and nothing scrolls sideways", async ({
    page,
  }) => {
    const long = "Pneumonoultramicroscopicsilicovolcanoconiosis".repeat(2);
    const it = await crm.page(name("Phone"), {
      course: { lessons: [{ title: long, body: [long] }, lesson(2)] },
    });
    // Put back as it was: a Recruit set up by another journey stays the platform's.
    const restore = await change(crm, { studentAgentId: `e2e-${run}` });
    try {
      // Only the frame's box is this checkpoint's: the chat inside it is the chat journey's.
      await withoutChat(page);
      await page.setViewportSize({ width: 390, height: 844 });
      await openShowing(page, pub(it.slug), async () => {
        await expect(page.getByRole("heading", { level: 1 })).toBeVisible({ timeout: 15_000 });
        await expect(page.getByTitle("Ask a question")).toBeVisible({ timeout: 15_000 });
      });
      const edges = async (l: Locator) => {
        const b = (await l.boundingBox())!;
        return [Math.round(b.x), Math.round(b.x + b.width)];
      };
      const shared = await edges(course(page));
      expect(await edges(page.getByTitle("Ask a question"))).toEqual(shared);
      expect(await edges(form(page))).toEqual(shared);
      expect(
        await page.evaluate(
          () => document.documentElement.scrollWidth <= document.documentElement.clientWidth,
        ),
      ).toBe(true);
    } finally {
      await restore();
    }
  });

  test("tst-10: Recruit on the course answers a question about a lesson from that lesson's own text", async ({
    page,
    pageAs,
  }) => {
    // Recruit may be set up first, then answers in its own time.
    test.setTimeout(300_000);
    const agent = await recruitOf(await pageAs("admin"), crm, org);
    // tst-09 put Recruit back within the minute: its chat opens once the server serves it.
    await pollShowing(async () =>
      (
        await (await page.request.get(`${APP_HOST}/chat/${encodeURIComponent(org)}`)).text()
      ).includes(agent),
    ).toBe(true);
    // Facts no document holds: only the lesson's text can answer.
    const it = await crm.page(name("Asked"), {
      course: {
        lessons: [
          {
            title: "Your first week",
            body: [
              "In your first week you join a tide-pool survey at Pemberton Cove, led by Dr. Ilse Varga.",
            ],
            question: "What would you look for in a tide pool?",
          },
          lesson(2),
        ],
      },
    });
    await open(page, pub(it.slug));
    const frame = page.getByTitle("Ask a question");
    await frame.scrollIntoViewIfNeeded();
    const chat = frame.contentFrame();
    await expect(chat.getByText(/^Hi, I’m Recruit\b/)).toBeVisible({ timeout: 60_000 });
    const replies = chat.getByTestId("ai-message-body");
    const before = await replies.count();
    const input = chat.locator("#chat-input-textarea");
    await input.fill("In the lesson about the first week, where is the survey and who leads it?");
    // It sends once connected, and the reply is read once it has finished.
    const send = chat.getByRole("button", { name: "Send message", exact: true });
    await expect(send).toBeEnabled({ timeout: 60_000 });
    await send.click();
    await expect.poll(() => replies.count(), { timeout: 120_000 }).toBeGreaterThan(before);
    await expect(chat.getByRole("button", { name: "Stop streaming", exact: true })).toHaveCount(0, {
      timeout: 120_000,
    });
    expect(await replies.last().innerText()).toMatch(/Pemberton|Varga/);
  });

  test("tst-11: a sign-up through the course opens an application that remembers the course", async ({
    page,
  }) => {
    const code = `e2e-${run}-${++serial}`;
    const funnel = await crm.call<Pipeline>("POST", "/pipelines/", {
      name: `E2E Course Funnel ${code}`,
      code,
    });
    const stage = await crm.call<PipelineStage>("POST", `/pipelines/${funnel.id}/stages/`, {
      name: "E2E Inquiry",
      code: "e2e-inquiry",
      sort_order: 0,
    });
    const it = await crm.page(name("Signed up"), {
      course: lessons(2),
      createApplication: true,
      pipelineCode: funnel.code,
      stageCode: stage.code,
    });
    const email = `e2e.course.${run}.${++serial}@example.edu`;
    await open(page, pub(it.slug));
    await form(page).getByLabel("First name").fill("E2E");
    await form(page).getByLabel("Last name").fill(`Course ${run}-${serial}`);
    await form(page).getByLabel("Email").fill(email);
    await form(page).getByRole("button", { name: "Request information" }).click();
    await expect(page.getByText("Thanks — we have your request")).toBeVisible({ timeout: 30_000 });
    const [person] = (
      await crm.call<Paginated<Person>>(
        "GET",
        `/persons/?primary_email=${encodeURIComponent(email)}`,
      )
    ).results;
    const [deal] = (await crm.call<Paginated<Deal>>("GET", `/deals/?person=${person.id}`)).results;
    expect(deal.metadata).toMatchObject({ course: it.slug });
  });
});
