/**
 * A landing page drafted from a brief (FR-114, page-61 to page-65, tst-01 to tst-03): Recruit, which
 * holds the school's sources, is asked for the page as JSON in one turn, and the answer is checked
 * before it becomes a draft. An answer that can't be read is an error, never a default page;
 * nothing here publishes.
 */
import { NotStarted, TurnLost, agentTurn, type TurnInput } from "@/lib/recruit/agent-turn";
import {
  COURSE_LIMITS,
  newLandingPage,
  slugify,
  validateLandingPage,
  type LandingPage,
  type Lesson,
} from "@/lib/recruit/landing-pages";
import messages from "@/messages/en.json";

const said = messages.draft;
const fill = (text: string, values: Record<string, string>) =>
  text.replace(/\{(\w+)\}/g, (_, key: string) => values[key] ?? "");

export const BRIEF_MAX = 2000;
export const PROGRAM_MAX = 120;

/** Why there is no draft, in words for "Recruit could not draft this page. <reason>" (page-64). */
export class Undrafted extends Error {}

/** What Recruit is asked; `purpose: draft` in the turn's metadata tells it to answer in JSON. */
export function draftPrompt(brief: string, today: string, timeZone: string): string {
  return `Draft a landing page for this brief from the admissions team:

"""
${brief}
"""

Today is ${today}. Times are in ${timeZone}.
Answer with one JSON object and nothing else:
{
  "title": "a short internal title",
  "headline": "the page's headline, under 80 characters",
  "subheadline": "one or two sentences",
  "highlights": ["up to four short facts"],
  "program": "the program it is for, or an empty string",
  "term": "the entry term, or an empty string",
  "cta_label": "the button text, under 30 characters",
  "event": null
}
For an event (an open house, a visit day), "event" is {"starts_at": "ISO 8601 with the offset", "ends_at": "the same, or null", "place": "where, or an empty string", "sign_up_by": "ISO 8601 with the offset, or null"}. A date with no year is the next such date.
Use only facts from the school's documents and the brief. Leave out what is in neither.`;
}

/** What Recruit is asked for a taster course: the program named in words, so its passages are found. */
export function coursePrompt(program: string, brief: string): string {
  const max = COURSE_LIMITS;
  return `Draft a short taster course about the program "${program}" at this school, for prospective students who are thinking of applying to ${program}.
${brief ? `\nWhat the admissions team wants emphasized:\n"""\n${brief}\n"""\n` : ""}
Write 3 to 5 lessons. Each lesson says one thing a prospective student would want to know about ${program} at this school (what you study, how the program is built, what the first year looks like, where it leads, how to apply), in plain words, from the school's documents only. Where the documents say too little for a lesson, write fewer lessons. State no cost, deadline or requirement that the documents do not state. Prospective students read this text: name no source or document in it, since a staff member checks every lesson against the documents before it is published.
Answer with one JSON object and nothing else:
{
  "title": "the course's name as a browser tab shows it, under 60 characters",
  "headline": "the page's headline, under 80 characters",
  "subheadline": "one or two sentences about what the reader will learn",
  "lessons": [
    {
      "title": "the lesson's title, under ${max.title} characters",
      "body": ["up to ${max.paragraphs} short paragraphs, each under ${max.paragraph} characters"],
      "question": "one question for the reader to think about, under ${max.question} characters, or an empty string"
    }
  ],
  "cta_label": "the text on the button of the form beside the lessons, which asks to hear more about the program; under 30 characters"
}`;
}

const text = (v: unknown, max: number) => (typeof v === "string" ? v.trim().slice(0, max) : "");
const instant = (v: unknown) => {
  const at = typeof v === "string" ? Date.parse(v) : Number.NaN;
  return Number.isNaN(at) ? undefined : new Date(at).toISOString();
};
const highlights = (v: unknown) =>
  Array.isArray(v)
    ? v
        .map((h) => text(h, 160))
        .filter(Boolean)
        .slice(0, 6)
    : [];

/** The JSON object in a reply, around any prose or code fence. */
function readObject(reply: string, shape: string): Record<string, unknown> {
  try {
    const v: unknown = JSON.parse(reply.slice(reply.indexOf("{"), reply.lastIndexOf("}") + 1));
    if (v && typeof v === "object" && !Array.isArray(v)) return v as Record<string, unknown>;
  } catch {
    // Not JSON: said below.
  }
  throw new Undrafted(shape);
}

/** A drafted page that could be published as it stands, else the first thing wrong with it. */
function checked(page: LandingPage): LandingPage {
  const problems = validateLandingPage(page, { publish: true });
  if (problems.length) throw new Undrafted(problems[0].message);
  return page;
}

/** The course in Recruit's reply, cut to the limits; refused when there is too little to save (tst-03). */
export function parseCourse(reply: string, program: string): LandingPage {
  const draft = readObject(reply, said.notCourse);
  const max = COURSE_LIMITS;
  const lessons: Lesson[] = (Array.isArray(draft.lessons) ? draft.lessons : [])
    .filter((l): l is Record<string, unknown> => !!l && typeof l === "object")
    .map((l) => ({
      title: text(l.title, max.title),
      body: (Array.isArray(l.body) ? l.body : [l.body])
        .map((p) => text(p, max.paragraph))
        .filter(Boolean)
        .slice(0, max.paragraphs),
      ...(text(l.question, max.question) && { question: text(l.question, max.question) }),
    }))
    .filter((l) => l.title && l.body.length)
    .slice(0, max.lessons[1]);
  if (lessons.length < max.lessons[0]) throw new Undrafted(fill(said.fewLessons, { program }));
  const title = text(draft.title, 120) || text(draft.headline, 120) || program;
  return checked(
    newLandingPage({
      title,
      // The address names the program, whatever the model called the page (tst-02).
      slug: slugify(`${program} taster course`),
      headline: text(draft.headline, 120) || title,
      subheadline: text(draft.subheadline, 400),
      highlights: highlights(draft.highlights),
      program,
      ctaLabel: text(draft.cta_label, 40) || said.askAboutProgram,
      published: false,
      course: { lessons },
    }),
  );
}

/** The page in Recruit's reply, its event in the school's zone (page-62); refused when there is none. */
export function parseDraft(reply: string, timeZone: string): LandingPage {
  const draft = readObject(reply, said.notPage);
  const title = text(draft.title, 120) || text(draft.headline, 120);
  if (!title) throw new Undrafted(said.noTitle);
  const event =
    draft.event && typeof draft.event === "object"
      ? (draft.event as Record<string, unknown>)
      : null;
  const startsAt = instant(event?.starts_at);
  const endsAt = instant(event?.ends_at);
  const signUpBy = instant(event?.sign_up_by);
  const place = text(event?.place, 200);
  return checked(
    newLandingPage({
      title,
      headline: text(draft.headline, 120) || title,
      subheadline: text(draft.subheadline, 400),
      ...(Array.isArray(draft.highlights) && { highlights: highlights(draft.highlights) }),
      program: text(draft.program, 120),
      term: text(draft.term, 60),
      ...(text(draft.cta_label, 40) && { ctaLabel: text(draft.cta_label, 40) }),
      published: false,
      ...(startsAt && {
        event: {
          startsAt,
          timeZone,
          ...(endsAt && { endsAt }),
          ...(place && { place }),
          ...(signUpBy && { signUpBy }),
        },
      }),
    }),
  );
}

/** The first of `slug`, `slug-2`, `slug-3`… the platform reports free (page-63). */
export async function freeSlug(slug: string, taken: (text: string) => Promise<Set<string>>) {
  const held = await taken(slug);
  for (let n = 1; ; n++) {
    const suffix = n === 1 ? "" : `-${n}`;
    const candidate = `${slug.slice(0, 64 - suffix.length).replace(/-+$/, "")}${suffix}`;
    if (!held.has(candidate)) return candidate;
  }
}

/** Recruit's draft of a page or a taster course, asked as the signed-in admin (FR-114). */
export async function draftPage(input: {
  platform: string;
  username: string;
  agentId: string;
  kind: "page" | "course";
  brief: string;
  program?: string;
  timeZone: string;
  now?: Date;
  turn?: (input: TurnInput) => Promise<string>;
}): Promise<LandingPage> {
  const course = input.kind === "course";
  const program = input.program?.trim() ?? "";
  // The brief's own day: en-CA writes a date as YYYY-MM-DD.
  const today = new Intl.DateTimeFormat("en-CA", {
    timeZone: input.timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(input.now ?? new Date());
  let reply: string;
  try {
    reply = await (input.turn ?? agentTurn)({
      platform: input.platform,
      username: input.username,
      agentId: input.agentId,
      prompt: course
        ? coursePrompt(program, input.brief.trim())
        : draftPrompt(input.brief, today, input.timeZone),
      metadata: { purpose: "draft" },
      timeoutMs: 60_000,
    });
  } catch (e) {
    if (e instanceof NotStarted) throw new Undrafted(said.refused);
    if (e instanceof TurnLost && e.message === "timeout") throw new Undrafted(said.tooSlow);
    throw new Undrafted(said.broke);
  }
  return course ? parseCourse(reply, program) : parseDraft(reply, input.timeZone);
}
