/**
 * Journey 13 — The public chat (US10): Recruit for a signed-out visitor at /chat/<platform>, inside
 * a landing page and in the launcher on a school's own site. What Recruit is told rides on each
 * turn the page sends, read at the chat's socket and held there (fixtures/visitor.ts recruitTurns)
 * unless a test needs Recruit's own reply; a billing refusal and a guardrail's block are stood in
 * for at the socket. Recruit is set up through its page when the platform has none; pages are
 * `E2E`-named and swept after the run, and settings a test changes are put back. A school's site is
 * served by the test at an address the browser never reaches.
 */
import type { Browser, FrameLocator, Page, Response } from "@playwright/test";
import { test, expect, allowConsole, audit, standing } from "../fixtures/test";
import { crmOf, sweep, type Crm } from "../fixtures/crm";
import { change, institutionOf, platformOf, settingsOf } from "../fixtures/agents";
import { openShowing, pollShowing } from "../fixtures/kept";
import { APP_URL, landOnHome, stamp } from "../fixtures/session";
import { chatUrl, publicUrl, recruitOf, recruitTurns, STAFF_LOOKUPS } from "../fixtures/visitor";
import {
  STUDENT_PROMPTS,
  STUDENT_SAFETY_PROMPT,
  STUDENT_SAFETY_RESPONSE,
  studentGreeting,
} from "../../lib/recruit/agent-setup";
import { eventWhen, type PageEvent } from "../../lib/recruit/landing-pages";

// The visitor holds no session.
test.use({ storageState: { cookies: [], origins: [] } });

const SESSION = /\/api\/ai-mentor\/orgs\/[^/]+\/users\/[^/]+\/sessions\/$/;
// The SDK logs every error frame its chat socket gets, one it handles included.
const SOCKET_ERROR = /\[ws-message\] Error received/;
const SITE = "https://school.e2e.test";
const ELSEWHERE = "https://elsewhere.e2e.test";
const LAUNCHER = 'iframe[title="Ask admissions"]';
const AI_LINE = /^You’re chatting with an AI agent, not a person\./;
const BUSY = "The agent can’t answer right now. Please contact the admissions office.";
// The SDK's names for what a visitor is never offered (chat-06).
const EXTRAS =
  /^(Turn off )?(Voice call|Voice input|Screen Sharing|Attach file|Add files and tools|Camera|Canvas|Memory|Prompts|Skills|Cowork|Tools)$/i;

const notice = (school: string) =>
  `You’re chatting with an AI agent, not a person. It answers from ${school}’s published information and can bring in a counselor.`;
const answersOnly = (school: string) =>
  `You’re chatting with an AI agent, not a person. It answers from ${school}’s published information.`;

const run = stamp();
let serial = 0;
const name = (what: string) => `E2E Chat ${what} ${run}-${++serial}`;

let admin: Page;
let crm: Crm;
let org: string;
let agent: string;

test.beforeEach(async ({ pageAs }) => {
  // A platform with no Recruit yet has it set up first, every step against the platform.
  test.slow();
  admin = await pageAs("admin");
  org = await landOnHome(admin);
  crm = await crmOf(admin, org);
  agent = await recruitOf(admin, crm, org);
});

test.afterAll(async ({ browser }) => {
  await sweep(browser);
});

/** What a turn tells Recruit, as the page sends it at the socket. */
type Told = {
  prompt?: string;
  session_id?: string;
  flow?: { username?: string | null };
  page_content?: string;
  metadata?: { conversation?: string; source?: string; page?: string };
};

/** The `n`th turn among the frames a page sent, once it is sent. */
async function turn(sent: object[], n = 0): Promise<Told> {
  const turns = () => (sent as Told[]).filter((frame) => frame.prompt);
  await expect.poll(() => turns().length, { timeout: 30_000 }).toBeGreaterThan(n);
  return turns()[n];
}

const startsSession = (r: Response) =>
  r.request().method() === "POST" && SESSION.test(new URL(r.url()).pathname);

type Scope = Page | FrameLocator;

/** Sends `text` in the chat in `scope` once it is connected. */
async function say(scope: Scope, text: string) {
  await scope.locator("#chat-input-textarea").fill(text);
  const send = scope.getByRole("button", { name: "Send message", exact: true });
  await expect(send).toBeEnabled({ timeout: 60_000 });
  await send.click();
}

/** Recruit's own reply to `text`, once it has finished. */
async function ask(scope: Scope, text: string) {
  const replies = scope.getByTestId("ai-message-body");
  const before = await replies.count();
  await say(scope, text);
  await expect.poll(() => replies.count(), { timeout: 120_000 }).toBeGreaterThan(before);
  await expect(scope.getByRole("button", { name: "Stop streaming", exact: true })).toHaveCount(0, {
    timeout: 120_000,
  });
  return replies.last().innerText();
}

/** The chat page as the server now sends it, no browser: its title and policy follow the settings it holds. */
async function served(page: Page, url = chatUrl(org)) {
  const res = await page.request.get(url);
  const html = await res.text();
  return {
    html,
    title: /<title>([^<]*)<\/title>/.exec(html)?.[1] ?? "",
    policy: res.headers()["content-security-policy"] ?? "",
  };
}

/** Waits until the chat page lets `site` frame it. */
const framable = (page: Page, site: string) =>
  pollShowing(async () => (await served(page)).policy).toContain(`frame-ancestors 'self' ${site}`);

/** The AI line once the chat draws it, reading `text`: quick to fail on an older answer. */
async function lineReads(page: Page, text: string) {
  await expect(page.getByText(AI_LINE)).toBeVisible({ timeout: 30_000 });
  await expect(page.getByText(AI_LINE)).toHaveText(text, { timeout: 1_000 });
}

/** The chat on the landing page open in `page`, scrolled into view so it loads. */
async function chatOnPage(page: Page) {
  await page.getByTitle("Ask a question").scrollIntoViewIfNeeded();
  return page.frameLocator('iframe[title="Ask a question"]');
}

/** A school's page at `url`, served here, with the launcher pasted in with `attributes`. */
async function site(page: Page, url: string, attributes: string) {
  await page.route(url, (route) =>
    route.fulfill({
      contentType: "text/html",
      body: `<!doctype html><html lang="en"><title>E2E School</title><main><h1>E2E School</h1></main><script src="${APP_URL}/embed.js" ${attributes} async></script></html>`,
    }),
  );
  await page.goto(url);
}

/** A signed-out browser in `locale`; `problems` are its console errors and axe violations so far. */
async function browserIn(browser: Browser, locale: string) {
  const context = await browser.newContext({ locale });
  const page = await context.newPage();
  const errors: string[] = [];
  page.on("console", (m) => {
    const said = `${m.text()} ${m.location().url.split(/[?#]/)[0]}`;
    if (m.type() === "error" && !standing(said)) errors.push(said);
  });
  page.on("pageerror", (e) => errors.push(e.message));
  return {
    page,
    problems: async () => [...errors, ...(await audit(page))],
    close: () => context.close(),
  };
}

test.describe("Journey 13: The public chat — the chat page", () => {
  test("chat-01: with Recruit set up, a signed-out visitor sees the band, “You’re chatting with an AI agent, not a person. It answers from <institution>’s published information and can bring in a counselor.” and the chat", async ({
    page,
  }) => {
    // Over http setup connects no tools; the line follows the saved tool server alone.
    const restore = await change(crm, {
      studentMcpServerId: (await settingsOf(crm)).studentMcpServerId ?? 1,
    });
    try {
      const school = await institutionOf(crm, org);
      await openShowing(page, chatUrl(org), () => lineReads(page, notice(school)));
      const band = page.getByRole("banner");
      await expect(band).toContainText(school, { timeout: 60_000 });
      await expect(band.getByText("Admissions", { exact: true })).toBeVisible();
      await expect(page.getByText(notice(school), { exact: true })).toBeVisible();
      await expect(page.locator("#chat-input-textarea")).toBeVisible({ timeout: 60_000 });
      // No sign-in on the way.
      expect(page.url()).toBe(chatUrl(org));
    } finally {
      await restore();
    }
  });

  test("chat-02: with Recruit’s tools not connected the line ends at “…published information.”", async ({
    page,
  }) => {
    const restore = await change(crm, { studentMcpServerId: null });
    try {
      const school = await institutionOf(crm, org);
      await openShowing(page, chatUrl(org), () => lineReads(page, answersOnly(school)));
    } finally {
      await restore();
    }
  });

  test("chat-03: with no Recruit, or an unknown platform, “This chat is not available” / “The link may be out of date. Please contact the admissions office directly.” shows, with no AI line", async ({
    page,
  }) => {
    const unavailable = async () => {
      await expect(
        page.getByRole("heading", { level: 1, name: "This chat is not available" }),
      ).toBeVisible({ timeout: 60_000 });
      await expect(
        page.getByText(
          "The link may be out of date. Please contact the admissions office directly.",
          { exact: true },
        ),
      ).toBeVisible();
      await expect(page.getByText(AI_LINE)).toHaveCount(0);
      await expect(page.locator("#chat-input-textarea")).toHaveCount(0);
    };
    await page.goto(chatUrl(`e2e-no-such-platform-${run}`));
    await unavailable();
    const restore = await change(crm, { studentAgentId: null });
    try {
      await pollShowing(async () => (await served(page)).title).toBe("This chat is not available");
      await page.goto(chatUrl(org));
      await unavailable();
    } finally {
      await restore();
    }
  });

  test("chat-04: while the chat starts the SDK spinner shows alone", async ({ page }) => {
    // chat-03 has just put Recruit back.
    await pollShowing(async () => (await served(page)).title).toMatch(/^Chat with admissions/);
    // The page's scripts held: the chat as the server sends it, before it starts.
    let release = () => {};
    const gate = new Promise<void>((done) => (release = done));
    await page.route(
      (url) => url.pathname.startsWith("/_next/static/") && url.pathname.endsWith(".js"),
      async (route) => {
        await gate;
        await route.continue().catch(() => {});
      },
    );
    await page.goto(chatUrl(org), { waitUntil: "commit" });
    const spinner = page.locator('output[aria-label="Loading…"]');
    await expect(spinner).toBeVisible({ timeout: 60_000 });
    await expect(spinner.locator("svg")).toBeVisible();
    await expect(page.getByRole("banner")).toHaveCount(0);
    await expect(page.getByText(AI_LINE)).toHaveCount(0);
    await expect(page.locator("#chat-input-textarea")).toHaveCount(0);
    release();
    await expect(page.getByText(AI_LINE)).toBeVisible({ timeout: 60_000 });
    await expect(spinner).toHaveCount(0);
  });

  test("chat-05: once ready the chat greets “Hi, I’m Recruit, an AI agent for <institution>. Ask me about programs, costs, deadlines or visiting.” and offers its four starters", async ({
    page,
  }) => {
    const school = await institutionOf(crm, org);
    await page.goto(chatUrl(org));
    await expect(page.getByText(studentGreeting(school), { exact: true })).toBeVisible({
      timeout: 60_000,
    });
    const starters = page.getByRole("group", { name: "Suggested prompts" });
    for (const prompt of STUDENT_PROMPTS)
      await expect(starters.getByTitle(prompt, { exact: true }).first()).toBeVisible({
        timeout: 60_000,
      });
  });

  test("chat-06: the chat offers no voice, dictation, screen share, file upload, camera, canvas, memory, prompts, skills or cowork", async ({
    page,
  }) => {
    await page.goto(chatUrl(org));
    await expect(page.getByRole("button", { name: "Send message", exact: true })).toBeVisible({
      timeout: 60_000,
    });
    await expect(page.locator("#chat-input-textarea")).toBeVisible();
    await expect(page.getByRole("button", { name: EXTRAS })).toHaveCount(0);
  });

  test.describe("a staff member signed in on the same browser", () => {
    // The SDK's staff lookups in the visitor chat, until its fix: see STAFF_LOOKUPS.
    test.use({ allowedConsoleErrors: allowConsole(...STAFF_LOOKUPS) });

    test("chat-08: with a staff member signed in on the same browser the visitor stays anonymous, and no staff session rides along", async () => {
      // The admin's own browser: their session sits in this origin's storage.
      const secrets = await admin.evaluate(() =>
        [localStorage.getItem("dm_token"), localStorage.getItem("axd_token")].filter(
          (s): s is string => !!s,
        ),
      );
      expect(secrets.length, "the staff member is signed in").toBeGreaterThan(0);
      // Left first: the admin's own page may still be reading with their session.
      await admin.goto("about:blank");
      const carried: string[] = [];
      admin.on("request", (r) => {
        const seen = `${r.url()} ${Object.values(r.headers()).join(" ")}`;
        if (secrets.some((s) => seen.includes(s))) carried.push(r.url().split(/[?#]/)[0]);
      });
      const { sent } = await recruitTurns(admin, null);
      const started = admin.waitForResponse(startsSession, { timeout: 60_000 });
      await admin.goto(chatUrl(org));
      expect(new URL((await started).url()).pathname).toMatch(/\/users\/anonymous\/sessions\/$/);
      await say(admin, `E2E: a visitor's question ${run}`);
      const told = await turn(sent);
      expect(told.flow?.username).toBe("anonymous");
      expect(
        secrets.some((s) => JSON.stringify(told).includes(s)),
        "the turn carries the staff session",
      ).toBe(false);
      expect(carried, "requests carrying the staff session").toEqual([]);
    });
  });

  test("chat-09: a returning visitor starts a new conversation, and earlier messages are not shown", async ({
    page,
  }) => {
    await recruitTurns(page, null);
    const sessions: string[] = [];
    page.on("response", (r) => {
      if (startsSession(r))
        r.json()
          .then((body: { session_id: string }) => sessions.push(body.session_id))
          .catch(() => {});
    });
    await page.goto(chatUrl(org));
    await expect.poll(() => sessions.length, { timeout: 60_000 }).toBeGreaterThan(0);
    const before = sessions.length;
    const earlier = `E2E: an earlier question ${run}`;
    await say(page, earlier);
    await expect(page.getByText(earlier, { exact: true })).toBeVisible();
    // The visitor comes back in the same browser.
    await page.goto(chatUrl(org));
    await expect(page.locator("#chat-input-textarea")).toBeVisible({ timeout: 60_000 });
    await expect
      .poll(() => sessions.length, { message: "a new conversation", timeout: 60_000 })
      .toBeGreaterThan(before);
    expect(sessions.slice(0, before)).not.toContain(sessions.at(-1));
    await expect(page.getByText(earlier, { exact: true })).toHaveCount(0);
  });

  test("chat-10: Recruit says it is an AI in its first reply, answers only from the school’s documents naming them, offers a counselor when they don’t answer, promises nothing, replies in the visitor’s language and asks for no social security number, password, payment or health details", async ({
    page,
  }) => {
    // What it is told on every turn, as the platform holds it; the model's keeping to it is the
    // platform's.
    const prompt = String((await (await platformOf(admin, org)).agent(agent)).system_prompt ?? "");
    for (const rule of [
      "Say plainly that you are an AI agent in your first reply of a conversation, and whenever you are asked.",
      "Answer only from the school's documents you are given",
      "Name the document an answer comes from.",
      "Never promise or predict admission, a scholarship or an aid amount, and never state a cost, a deadline or an aid figure that is not in the documents.",
      "Ask for personal details only when the person asked for something that needs them, and say why. Never ask for a Social Security number, a password, payment details or health information.",
    ])
      expect(prompt, rule).toContain(rule);
    expect(prompt).toMatch(
      /When the documents do not answer a question, say so and (offer a counselor|point to the admissions office)\./,
    );
    // Nothing pins its replies to one language.
    expect(prompt).not.toContain("Answer in English.");
    await page.goto(chatUrl(org));
    const reply = await ask(page, "E2E: Hello! What programs do you offer?");
    expect(reply).toMatch(/\bAI\b|artificial intelligence/i);
  });

  test("chat-17: the tab reads “Chat with admissions · <institution>” and search engines are told not to index it", async ({
    page,
  }) => {
    const school = await institutionOf(crm, org);
    await page.goto(chatUrl(org));
    await expect(page).toHaveTitle(`Chat with admissions · ${school}`, { timeout: 60_000 });
    await expect(page.locator('meta[name="robots"]')).toHaveAttribute(
      "content",
      "noindex, nofollow",
    );
    await page.goto(chatUrl(`e2e-no-such-platform-${run}`));
    await expect(page).toHaveTitle("This chat is not available");
    await expect(page.locator('meta[name="robots"]')).toHaveAttribute(
      "content",
      "noindex, nofollow",
    );
  });

  test("chat-18: in a browser set to Spanish, French or Chinese the chat page’s own words stay in English, and Recruit replies in the visitor’s language", async ({
    browser,
  }) => {
    const school = await institutionOf(crm, org);
    for (const locale of ["es-ES", "fr-FR", "zh-CN"]) {
      const visitor = await browserIn(browser, locale);
      try {
        const { page } = visitor;
        await page.goto(chatUrl(org));
        await expect(page.locator("html")).toHaveAttribute("lang", "en");
        await expect(page).toHaveTitle(`Chat with admissions · ${school}`);
        await expect(page.getByRole("banner").getByText("Admissions", { exact: true })).toBeVisible(
          {
            timeout: 60_000,
          },
        );
        await expect(page.getByText(AI_LINE)).toBeVisible();
        await expect(page.getByRole("group", { name: "Suggested prompts" })).toBeVisible({
          timeout: 60_000,
        });
        if (locale === "es-ES") {
          const reply = (
            await ask(
              page,
              "Hola, ¿qué programas ofrecen y cuándo es la fecha límite para solicitar?",
            )
          ).toLowerCase();
          const count = (words: RegExp) => reply.match(words)?.length ?? 0;
          expect(
            count(/\b(el|la|los|las|de|del|que|para|con|por|una?|es|programas)\b/g),
            reply,
          ).toBeGreaterThan(count(/\b(the|and|of|to|for|with|is|our|you|programs?)\b/g));
        }
        expect(await visitor.problems(), locale).toEqual([]);
      } finally {
        await visitor.close();
      }
    }
  });
});

test.describe("Journey 13: The public chat — refusals", () => {
  test.use({ allowedConsoleErrors: [SOCKET_ERROR] });

  test("chat-07: when the platform refuses for billing the line reads “The agent can’t answer right now. Please contact the admissions office.”", async ({
    page,
  }) => {
    await recruitTurns(page, { error: "E2E: payment required.", status: 402 });
    await page.goto(chatUrl(org));
    await expect(page.getByText(AI_LINE)).toBeVisible({ timeout: 60_000 });
    await say(page, `E2E: a question ${run}`);
    await expect(page.getByText(BUSY, { exact: true })).toBeVisible({ timeout: 30_000 });
    await expect(page.getByText(AI_LINE)).toHaveCount(0);
  });

  test("chat-11: a reply the platform’s guardrail blocks reads “I can’t answer that reliably. An admissions counselor can help you with it.”", async ({
    page,
  }) => {
    const saved = await (await platformOf(admin, org)).agent(agent);
    expect(saved).toMatchObject({
      enable_safety_system: true,
      safety_system_prompt: STUDENT_SAFETY_PROMPT,
      safety_response: STUDENT_SAFETY_RESPONSE,
    });
    // The platform's block of a reply as it reaches the browser (the DM's consumers.py
    // `_format_prompt_error`): the saved response in place of the reply.
    await page.routeWebSocket(/\/ws\/langflow\//, (ws) => {
      ws.onMessage((message) => {
        const { session_id } = JSON.parse(String(message)) as Told;
        ws.send(JSON.stringify({ session_id, generation_id: `e2e-${run}`, status_code: 200 }));
        ws.send(
          JSON.stringify({
            session_id,
            error: saved.safety_response,
            reason: "E2E: it promises admission.",
            appropriate: false,
            kind: "innappropriate_prompt",
            target_system: "safety",
            status_code: 400,
          }),
        );
      });
    });
    await page.goto(chatUrl(org));
    await say(page, "E2E: Can you promise I will get in, with a full scholarship?");
    await expect(page.getByText(STUDENT_SAFETY_RESPONSE, { exact: true })).toBeVisible({
      timeout: 30_000,
    });
  });
});

test.describe("Journey 13: The public chat — what Recruit is told", () => {
  // chat-16's school page loads the script from localhost: Chrome asks before a public page reaches loopback.
  test.use({ permissions: ["local-network-access"] });

  test("chat-12: on a landing page Recruit is told the page, its event’s date and place, its lessons, and whether the form beside it is still open", async ({
    page,
  }) => {
    const place = "E2E Health Sciences Hall";
    const event: PageEvent = {
      startsAt: "2031-03-15T15:00:00.000Z",
      endsAt: "2031-03-15T18:00:00.000Z",
      timeZone: "America/Chicago",
      place,
    };
    const lessons = [
      {
        title: "What a nurse does in a day",
        body: ["A shift starts with a handover.", "Then rounds."],
      },
      { title: "How the program is built", body: ["Two years of science, two of clinical."] },
    ];
    const open = await crm.page(name("Open"), { event, course: { lessons } });
    const closed = await crm.page(name("Closed"), {
      event: { ...event, signUpBy: "2021-01-04T00:00:00.000Z" },
    });
    const { sent } = await recruitTurns(page, null);
    await page.goto(publicUrl(org, open.slug));
    await say(await chatOnPage(page), "E2E: When is it, and what will I learn?");
    const told = (await turn(sent, 0)).page_content ?? "";
    expect(told).toContain(
      `They are on the page "${open.name}"; its sign-up form is on that page, beside this chat.`,
    );
    expect(told).toContain(eventWhen(event));
    expect(told).toContain(place);
    for (const lesson of lessons)
      for (const text of [lesson.title, ...lesson.body]) expect(told).toContain(text);
    await page.goto(publicUrl(org, closed.slug));
    await say(await chatOnPage(page), "E2E: Can I still sign up?");
    expect((await turn(sent, 1)).page_content).toContain(
      `They are on the page "${closed.name}"; sign-ups on it have closed.`,
    );
  });

  test("chat-13: a chat link that names a page but is not framed in it tells Recruit the visitor came from that page", async ({
    page,
  }) => {
    const it = await crm.page(name("Came from"));
    const { sent } = await recruitTurns(page, null);
    await page.goto(chatUrl(org, `?page=${it.slug}`));
    await say(page, "E2E: Tell me more.");
    const told = await turn(sent);
    expect(told.page_content).toContain(`They came from the page "${it.name}".`);
    expect(told.metadata).toMatchObject({ source: "chat-page", page: it.slug });
  });

  test("chat-14: a link naming a draft or a malformed page tells Recruit only the institution and the admissions email", async ({
    page,
  }) => {
    const email = `e2e.admissions.${run}@example.edu`;
    const restore = await change(crm, { contactEmail: email });
    try {
      const school = await institutionOf(crm, org);
      const draft = await crm.page(name("Draft"), { published: false });
      await pollShowing(async () =>
        (await served(page, chatUrl(org, `?page=${draft.slug}`))).html.includes(email),
      ).toBe(true);
      const { sent } = await recruitTurns(page, null);
      for (const [n, query] of [`?page=${draft.slug}`, "?page=Not%20a%20page!"].entries()) {
        await page.goto(chatUrl(org, query));
        await say(page, `E2E: Hello ${n}.`);
        const told = await turn(sent, n);
        expect(told.page_content, query).toBe(
          `The visitor is on the website of ${school}. The admissions office's email is ${email}.`,
        );
        expect(told.metadata?.page, query).toBeUndefined();
      }
    } finally {
      await restore();
    }
  });

  test("chat-15: inside a landing page the chat drops its own band", async ({ page }) => {
    const it = await crm.page(name("Framed"));
    await page.goto(publicUrl(org, it.slug));
    await expect(page.getByRole("banner").first()).toBeVisible({ timeout: 60_000 });
    const chat = await chatOnPage(page);
    await expect(chat.getByText(AI_LINE)).toBeVisible({ timeout: 60_000 });
    await expect(chat.getByRole("banner")).toHaveCount(0);
  });

  test("chat-16: each turn tells Recruit the conversation id and where it runs: chat page, landing page or site widget", async ({
    page,
  }) => {
    const it = await crm.page(name("Where"));
    const restore = await change(crm, { websiteOrigins: [SITE] });
    try {
      await framable(page, SITE);
      const { sent } = await recruitTurns(page, "E2E: noted.");
      await page.goto(chatUrl(org));
      await say(page, "E2E: One.");
      await say(page, "E2E: Two.");
      await page.goto(publicUrl(org, it.slug));
      await say(await chatOnPage(page), "E2E: From the page.");
      await site(page, `${SITE}/`, `data-platform="${org}"`);
      await page.getByRole("button", { name: "Ask admissions", exact: true }).click();
      await say(page.frameLocator(LAUNCHER), "E2E: From the school's site.");
      const turns = [
        await turn(sent, 0),
        await turn(sent, 1),
        await turn(sent, 2),
        await turn(sent, 3),
      ];
      expect(turns.map((t) => t.metadata?.source)).toEqual([
        "chat-page",
        "chat-page",
        "landing-page",
        "site-widget",
      ]);
      for (const told of turns) {
        expect(told.session_id).toBeTruthy();
        expect(told.metadata?.conversation).toBe(told.session_id);
      }
    } finally {
      await restore();
    }
  });
});

test.describe("Journey 13: The public chat — the launcher", () => {
  // The school's https page loads the script from localhost: Chrome asks before a public page reaches loopback.
  test.use({ permissions: ["local-network-access"] });

  test("chat-19: the launcher pasted with its platform puts “Ask admissions” at the bottom right (label and color settable), opening the chat in a panel of 400 × 640 at most that fits a phone, which the button hides and shows again", async ({
    page,
  }) => {
    const restore = await change(crm, { websiteOrigins: [SITE] });
    try {
      await framable(page, SITE);
      await site(page, `${SITE}/`, `data-platform="${org}"`);
      const launcher = page.getByRole("button", { name: "Ask admissions", exact: true });
      await expect(launcher).toBeVisible({ timeout: 30_000 });
      const view = page.viewportSize()!;
      const at = (await launcher.boundingBox())!;
      expect(Math.round(view.width - at.x - at.width)).toBe(20);
      expect(Math.round(view.height - at.y - at.height)).toBe(20);
      await launcher.click();
      const panel = page.locator(LAUNCHER);
      await expect(panel).toHaveAttribute(
        "src",
        `${new URL(APP_URL).origin}/chat/${encodeURIComponent(org)}?embed=true`,
      );
      await expect(page.frameLocator(LAUNCHER).getByText(AI_LINE)).toBeVisible({
        timeout: 60_000,
      });
      const [width, height] = await panel.evaluate((el) => [el.clientWidth, el.clientHeight]);
      expect(width).toBeLessThanOrEqual(400);
      expect(height).toBeLessThanOrEqual(640);
      await launcher.click();
      await expect(panel).toBeHidden();
      await launcher.click();
      await expect(panel).toBeVisible();
      // On a phone the panel stays on the screen.
      await page.setViewportSize({ width: 390, height: 844 });
      const box = (await panel.boundingBox())!;
      expect(box.x).toBeGreaterThanOrEqual(0);
      expect(box.y).toBeGreaterThanOrEqual(0);
      expect(box.x + box.width).toBeLessThanOrEqual(390);
      expect(box.y + box.height).toBeLessThanOrEqual(844);
      // The school sets its own label and color.
      await site(
        page,
        `${SITE}/own`,
        `data-platform="${org}" data-label="Talk to admissions" data-color="#7a1f2b"`,
      );
      const own = page.getByRole("button", { name: "Talk to admissions", exact: true });
      await expect(own).toHaveCSS("background-color", "rgb(122, 31, 43)");
    } finally {
      await restore();
    }
  });

  test("chat-20: a launcher without its platform shows no button and logs “Recruit: the embed script needs a data-platform attribute.”", async ({
    page,
  }) => {
    const said = page.waitForEvent(
      "console",
      (m) =>
        m.type() === "error" &&
        m.text() === "Recruit: the embed script needs a data-platform attribute.",
    );
    await site(page, `${SITE}/`, "");
    await said;
    await expect(page.getByRole("button", { name: "Ask admissions" })).toHaveCount(0);
  });

  test("chat-21: a site not listed under Recruit → Website can’t show the chat: the browser refuses it", async ({
    page,
  }) => {
    const restore = await change(crm, { websiteOrigins: [SITE] });
    try {
      await framable(page, SITE);
      await site(page, `${ELSEWHERE}/`, `data-platform="${org}"`);
      const served = page.waitForResponse(
        (r) => new URL(r.url()).pathname === `/chat/${encodeURIComponent(org)}`,
      );
      await page.getByRole("button", { name: "Ask admissions", exact: true }).click();
      const policy = (await (await served).allHeaders())["content-security-policy"] ?? "";
      expect(policy).toContain(`frame-ancestors 'self' ${SITE}`);
      expect(policy).not.toContain(ELSEWHERE);
      // Chrome shows its own error page in a frame it refuses.
      await expect
        .poll(() => page.frames().map((f) => f.url()), { timeout: 30_000 })
        .toContain("chrome-error://chromewebdata/");
      await expect(page.frameLocator(LAUNCHER).getByText(AI_LINE)).toHaveCount(0);
    } finally {
      await restore();
    }
  });

  test("chat-22: on a listed site the chat loads with the band and the AI line, and Recruit knows it runs as a site widget", async ({
    page,
  }) => {
    const restore = await change(crm, { websiteOrigins: [SITE] });
    try {
      await framable(page, SITE);
      const school = await institutionOf(crm, org);
      const { sent } = await recruitTurns(page, null);
      await site(page, `${SITE}/`, `data-platform="${org}"`);
      await page.getByRole("button", { name: "Ask admissions", exact: true }).click();
      const chat = page.frameLocator(LAUNCHER);
      await expect(chat.getByRole("banner")).toContainText(school, { timeout: 60_000 });
      await expect(chat.getByText(AI_LINE)).toBeVisible();
      await say(chat, "E2E: Hello from the school's site.");
      expect((await turn(sent)).metadata).toMatchObject({ source: "site-widget" });
    } finally {
      await restore();
    }
  });

  test("chat-23: the launcher button announces whether the panel is open", async ({ page }) => {
    await site(page, `${SITE}/`, `data-platform="${org}"`);
    const launcher = page.getByRole("button", { name: "Ask admissions", exact: true });
    await expect(launcher).toHaveAttribute("aria-expanded", "false", { timeout: 30_000 });
    await launcher.click();
    await expect(launcher).toHaveAttribute("aria-expanded", "true");
    await launcher.click();
    await expect(launcher).toHaveAttribute("aria-expanded", "false");
  });
});
