/**
 * Landing pages (US6; reference: Landing pages, the public side and Recruit): each is the
 * platform's web form in recruit's scope — its copy in `metadata`, its questions in `fields`,
 * where a submission lands in `routing`; an event or a taster course in its copy (US18). Pure; the
 * words are the catalog's (`pages`, `events`, `lessons`).
 */
import { CRM_APP } from "@/lib/crm/app";
import type {
  LifecycleStage,
  PublicWebForm,
  WebForm,
  WebFormFieldType,
  WebFormInput,
} from "@/lib/crm/types";
import config from "@/lib/iblai/config";
import { entryTerms, graduationYears } from "@/lib/recruit/fields";
import { CONSENT_KEY, asksForTexts, isConsentField } from "@/lib/recruit/sign-up";
import messages from "@/messages/en.json";

const words = messages.pages;

/** Where each mapping writes an answer on the platform. */
const TARGETS = {
  name: ["person.name"],
  first_name: ["person.first_name"],
  last_name: ["person.last_name"],
  email: ["person.primary_email"],
  phone: ["person.phone"],
  school: ["organization.name"],
  program: ["person.job_title", "deal.metadata.program"],
  term: ["person.metadata.entry_term", "deal.metadata.term"],
  message: ["deal.description"],
  graduation_year: ["person.metadata.graduation_year"],
  entry_type: ["person.metadata.entry_type", "deal.metadata.entry_type"],
  residency: ["person.metadata.residency"],
  city: ["person.metadata.city"],
  state: ["person.metadata.state"],
  country: ["person.metadata.country"],
  parent_name: ["person.metadata.parent_name"],
  parent_email: ["person.metadata.parent_email"],
  sms_consent: ["person.metadata.sms_consent"],
  email_consent: ["person.metadata.email_consent"],
} as const;

/** Where an answer lands; `none` keeps it on the prospect under the question's own key. */
export type FieldMapping = keyof typeof TARGETS | "none";

/** The mappings an admin picks from, in the editor's order (page-38); the consent is the system's. */
export const MAPPINGS: readonly FieldMapping[] = [
  "none",
  "first_name",
  "last_name",
  "name",
  "email",
  "phone",
  "school",
  "program",
  "term",
  "graduation_year",
  "entry_type",
  "residency",
  "city",
  "state",
  "country",
  "parent_name",
  "parent_email",
  "sms_consent",
  "message",
];

export const FIELD_TYPES: readonly WebFormFieldType[] = [
  "text",
  "email",
  "tel",
  "number",
  "date",
  "select",
  "textarea",
  "checkbox",
];

export interface FormField {
  key: string;
  label: string;
  type: WebFormFieldType;
  required?: boolean;
  placeholder?: string;
  help?: string;
  /** A dropdown's choices. */
  options?: string[];
  /** Where the answer lands; the public read leaves it out. */
  mapTo?: FieldMapping;
}

/** The stages a page can give the prospects it makes (page-49). */
export const PROSPECT_STAGES: readonly LifecycleStage[] = ["lead", "qualified", "opportunity"];

/** An event a page signs people up for (FR-110): exact instants, shown in its own IANA zone. */
export interface PageEvent {
  startsAt: string;
  endsAt?: string;
  /** Sign-ups close here; without it, when the event starts. */
  signUpBy?: string;
  timeZone: string;
  place?: string;
}

/** One lesson of a taster course (FR-111). */
export interface Lesson {
  title: string;
  /** Paragraphs. */
  body: string[];
  /** A question to think about. */
  question?: string;
}

export interface PageCourse {
  lessons: Lesson[];
}

export interface LandingPage {
  /** The address under `/p/<platform>/`, fixed once made. */
  slug: string;
  /** The tab and the list; never the headline. */
  title: string;
  headline: string;
  subheadline: string;
  /** Paragraphs under the headline. */
  body: string[];
  highlights: string[];
  heroImageUrl: string;
  ctaLabel: string;
  successTitle: string;
  successMessage: string;
  fields: FormField[];
  createApplication: boolean;
  /** Codes, stable across renames; "" is the default funnel, and its first open stage. */
  pipelineCode: string;
  stageCode: string;
  sourceCode: string;
  /** Used when the form asks no program or term. */
  program: string;
  term: string;
  tags: string[];
  ownerId: number | null;
  lifecycleStage: LifecycleStage;
  published: boolean;
  /** Whether the form asks for a phone or SMS consent, as the public read carries it. */
  texts?: boolean;
  /** Set when the page is an event (US18). */
  event?: PageEvent;
  /** Set when the page is a taster course (US18). */
  course?: PageCourse;
  /** Copy the editor leaves alone, saved back as it came. */
  extra: Record<string, unknown>;
  /** Application defaults the editor leaves alone, saved back as they came. */
  dealExtra: Record<string, string>;
  createdAt: string;
  updatedAt: string;
}

export const SLUG_RE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

/** An address from text: accents dropped, lowercase, the rest "-", `max` long; `typing` keeps a trailing dash. */
export function slugify(value: string, { max = 60, typing = false } = {}): string {
  const slug = value
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+/, "")
    .slice(0, max);
  return typing ? slug : slug.replace(/-+$/, "");
}

/** A question's key from its label, in the shape the platform takes. */
export function fieldKey(label: string): string {
  return (
    slugify(label, { max: 64 })
      .replace(/-/g, "_")
      .replace(/^[^a-z]+/, "") || "question"
  );
}

/** The first of `<slug>-copy`, `-copy-2`, `-copy-3`… that `taken` lacks, 64 at most (page-14). */
export function copySlug(slug: string, taken: ReadonlySet<string>): string {
  for (let n = 1; ; n++) {
    const suffix = n === 1 ? "-copy" : `-copy-${n}`;
    const candidate = `${slug.slice(0, 64 - suffix.length).replace(/-+$/, "")}${suffix}`;
    if (!taken.has(candidate)) return candidate;
  }
}

/** A typed source code: lowercase, anything but letters, digits, - and _ made "-" (page-47). */
export const sourceCode = (typed: string) => typed.toLowerCase().replace(/[^a-z0-9_-]+/g, "-");

/** The items of a typed list, trimmed, empty ones dropped. */
export const splitList = (value: string, separator: string) =>
  value
    .split(separator)
    .map((s) => s.trim())
    .filter(Boolean);

export function isHttps(url: string): boolean {
  try {
    return new URL(url).protocol === "https:";
  } catch {
    return false;
  }
}

/** The questions with the system question last, in place of anything under its key. */
export const withConsent = (fields: FormField[]): FormField[] => [
  ...fields.filter((f) => !isConsentField(f)),
  {
    key: CONSENT_KEY,
    label: messages.fields.email_consent.label,
    type: "checkbox",
    mapTo: "email_consent",
  },
];

/** The ten questions a new page starts with (FR-103), and the system question. */
export function defaultFields(now = new Date()): FormField[] {
  const label = words.defaults.questions;
  return withConsent([
    {
      key: "first_name",
      label: label.first_name,
      type: "text",
      required: true,
      mapTo: "first_name",
    },
    { key: "last_name", label: label.last_name, type: "text", required: true, mapTo: "last_name" },
    { key: "email", label: label.email, type: "email", required: true, mapTo: "email" },
    { key: "phone", label: label.phone, type: "tel", mapTo: "phone" },
    { key: "school", label: label.school, type: "text", mapTo: "school" },
    {
      key: "graduation_year",
      label: label.graduation_year,
      type: "select",
      options: graduationYears(now),
      mapTo: "graduation_year",
    },
    { key: "program", label: label.program, type: "text", mapTo: "program" },
    { key: "term", label: label.term, type: "select", options: entryTerms(now), mapTo: "term" },
    { key: "message", label: label.message, type: "textarea", mapTo: "message" },
    { key: "sms_consent", label: label.sms_consent, type: "checkbox", mapTo: "sms_consent" },
  ]);
}

/** A new question after `fields`: "New question", keyed `question`, `question_2`… (page-41). */
export function newQuestion(fields: FormField[]): FormField {
  let key = "question";
  for (let n = 2; fields.some((f) => f.key === key); n++) key = `question_${n}`;
  return { key, label: words.defaults.newQuestion, type: "text", mapTo: "none" };
}

/** A new page as the New dialog makes it: a draft with the standard questions and copy (FR-103). */
export function newLandingPage(
  input: Partial<LandingPage> & { title: string },
  now = new Date(),
): LandingPage {
  const title = input.title.trim();
  const slug = input.slug?.trim() || slugify(title) || "request-information";
  const given: Partial<LandingPage> = Object.fromEntries(
    Object.entries(input).filter(([, v]) => v !== undefined),
  );
  const d = words.defaults;
  return {
    headline: title,
    subheadline: d.subheadline,
    body: [],
    highlights: Object.values(d.highlights),
    heroImageUrl: "",
    ctaLabel: d.cta,
    successTitle: d.successTitle,
    successMessage: d.successMessage,
    createApplication: true,
    pipelineCode: "",
    stageCode: "",
    sourceCode: `landing-${slug}`.slice(0, 64),
    program: "",
    term: "",
    tags: [d.tag],
    ownerId: null,
    lifecycleStage: "lead",
    published: false,
    extra: {},
    dealExtra: {},
    createdAt: now.toISOString(),
    updatedAt: now.toISOString(),
    ...given,
    slug,
    title,
    fields: withConsent(input.fields?.length ? input.fields : defaultFields(now)),
  };
}

/** Where a question's answer is written. */
export function fieldTargets(field: Pick<FormField, "key" | "mapTo">): string[] {
  const mapping = field.mapTo ?? "none";
  return mapping === "none" ? [`person.metadata.${field.key}`] : [...TARGETS[mapping]];
}

/** The mapping that writes exactly these targets; anything else reads as an extra field. */
function mappingFor(targets: readonly string[]): FieldMapping {
  const want = [...targets].sort().join(" ");
  const mappings = Object.keys(TARGETS) as (keyof typeof TARGETS)[];
  return mappings.find((m) => [...TARGETS[m]].sort().join(" ") === want) ?? "none";
}

export interface Problem {
  /** What it is about: a question's key, or a part of the page. */
  field: string;
  message: string;
}

/** The platform's rules for a question (`crm/serializers/web_forms.py`). */
const KEY_RE = /^[a-z][a-z0-9_]{0,63}$/;
const SOURCE_RE = /^[-a-zA-Z0-9_]{0,64}$/;
const STRING_TYPES = new Set<WebFormFieldType>(["text", "email", "tel", "select", "textarea"]);
const RECORD_COLUMNS = new Set([
  "person.name",
  "person.first_name",
  "person.last_name",
  "person.primary_email",
  "person.phone",
  "person.job_title",
  "organization.name",
  "deal.description",
]);
export const MAX_QUESTIONS = 50;

const fill = (template: string, values: Record<string, string>) =>
  template.replace(/\{(\w+)\}/g, (_, key: string) => values[key] ?? "");

/**
 * What the platform would refuse a save for (page-42, page-47, page-48), and with `publish` what a
 * published page needs too: a headline, a question, an Email and a Name or First name (FR-102),
 * and a sound event and course (page-35, tst-07).
 */
export function validateLandingPage(
  page: LandingPage,
  { publish = false }: { publish?: boolean } = {},
): Problem[] {
  const say = words.problems;
  const problems: Problem[] = [];
  const add = (field: string, message: string) => problems.push({ field, message });
  if (!page.title.trim()) add("title", say.title);
  if (page.fields.length > MAX_QUESTIONS) add("fields", say.tooMany);
  const keys = new Set<string>();
  const claimed = new Map<string, string>();
  for (const f of page.fields) {
    const name = f.label.trim() || f.key || say.aQuestion;
    if (!f.label.trim()) add(f.key || "fields", say.label);
    if (!KEY_RE.test(f.key)) add(f.key || "fields", fill(say.key, { name }));
    else if (keys.has(f.key)) add(f.key, fill(say.keyTwice, { key: f.key }));
    keys.add(f.key);
    if (f.type === "select") {
      const options = f.options ?? [];
      if (!options.length || options.length > 100) add(f.key, fill(say.options, { name }));
      else if (new Set(options).size !== options.length)
        add(f.key, fill(say.optionTwice, { name }));
    }
    for (const target of fieldTargets(f)) {
      if (target === "person.primary_email" && f.type !== "email")
        add(f.key, fill(say.emailType, { name }));
      else if (RECORD_COLUMNS.has(target) && !STRING_TYPES.has(f.type))
        add(f.key, fill(say.stringType, { name }));
      const other = claimed.get(target);
      if (other !== undefined) add(f.key, fill(say.samePlace, { a: other, b: name }));
      claimed.set(target, name);
    }
  }
  const tags = page.tags.map((t) => t.trim());
  if (tags.length > 20) add("tags", say.tags);
  if (tags.some((t) => !t || t.length > 64)) add("tags", say.tagLength);
  if (new Set(tags.map((t) => t.toLowerCase())).size !== tags.length) add("tags", say.tagTwice);
  if (!SOURCE_RE.test(page.sourceCode)) add("sourceCode", say.source);
  if (page.heroImageUrl.trim() && !isHttps(page.heroImageUrl.trim())) add("heroImageUrl", say.hero);
  if (!publish) return problems;

  if (!page.headline.trim()) add("headline", say.headline);
  const asked = page.fields.filter((f) => !isConsentField(f));
  if (!asked.length) add("fields", say.noQuestion);
  if (!asked.some((f) => f.mapTo === "email")) add("fields", say.needsEmail);
  if (!asked.some((f) => f.mapTo === "name" || f.mapTo === "first_name"))
    add("fields", say.needsName);
  if (page.event) for (const message of eventProblems(page.event)) add("event", message);
  if (page.course) for (const message of courseProblems(page.course)) add("course", message);
  return problems;
}

/** Whether `zone` is an IANA time zone this runtime knows. */
export function isTimeZone(zone: unknown): boolean {
  if (typeof zone !== "string" || !zone) return false;
  try {
    new Intl.DateTimeFormat("en", { timeZone: zone });
    return true;
  } catch {
    return false;
  }
}

/** The wall clock in `timeZone` at instant `ms`, as the instant that reads the same in UTC. */
function wallClock(ms: number, timeZone: string): number {
  const part: Record<string, number> = {};
  const clock = new Intl.DateTimeFormat("en-US", {
    timeZone,
    hourCycle: "h23",
    year: "numeric",
    month: "numeric",
    day: "numeric",
    hour: "numeric",
    minute: "numeric",
    second: "numeric",
  });
  for (const p of clock.formatToParts(ms)) part[p.type] = Number(p.value);
  const d = new Date(0);
  // Not Date.UTC, which reads the years 0 to 99 as 1900 to 1999.
  d.setUTCFullYear(part.year, part.month - 1, part.day);
  d.setUTCHours(part.hour, part.minute, part.second);
  return d.getTime();
}

/** An instant as a `datetime-local` value in `timeZone`; empty when either can't be read. */
export function wallTime(iso: string | undefined, timeZone: string): string {
  const ms = Date.parse(iso ?? "");
  if (Number.isNaN(ms) || !isTimeZone(timeZone)) return "";
  // Four-digit years, so a year typed digit by digit ("0002") stays a value the field takes.
  return new Date(wallClock(ms, timeZone)).toISOString().slice(0, 16);
}

/** A `datetime-local` value read in `timeZone`, as an instant; empty when either can't be read. */
export function zonedInstant(wall: string, timeZone: string): string {
  const target = Date.parse(`${wall}Z`);
  if (!wall || Number.isNaN(target) || !isTimeZone(timeZone)) return "";
  // The zone's offset at a guess, then at the answer, so a change of clocks between them counts.
  let ms = target - (wallClock(target, timeZone) - target);
  ms = target - (wallClock(ms, timeZone) - ms);
  return new Date(ms).toISOString();
}

/** The school's zone from Recruit's settings, else this browser's. */
export const defaultZone = (school: unknown): string =>
  typeof school === "string" && isTimeZone(school)
    ? school
    : Intl.DateTimeFormat().resolvedOptions().timeZone;

/** A new event: 10:00 a week from today in `timeZone` (page-33). */
export function newEvent(timeZone: string, now = new Date()): PageEvent {
  if (!isTimeZone(timeZone)) return { startsAt: "", timeZone };
  const today = new Date(wallClock(now.getTime(), timeZone)).toISOString().slice(0, 10);
  const day = new Date(Date.parse(`${today}T10:00Z`) + 7 * 86_400_000);
  return { startsAt: zonedInstant(day.toISOString().slice(0, 16), timeZone), timeZone };
}

/** The event in another zone, its dates keeping their wall-clock times (page-67). */
export function withZone(event: PageEvent, timeZone: string): PageEvent {
  const next = { ...event, timeZone };
  for (const key of ["startsAt", "endsAt", "signUpBy"] as const) {
    const wall = wallTime(event[key], event.timeZone);
    if (wall) next[key] = zonedInstant(wall, timeZone);
  }
  return next;
}

/** The zones a picker offers for `query`, case, spaces and _ aside; `current` too when unlisted. */
export function zoneOptions(query: string, current = ""): string[] {
  const all = Intl.supportedValuesOf("timeZone");
  const zones = current && !all.includes(current) ? [current, ...all] : all;
  const typed = query
    .trim()
    .toLowerCase()
    .replace(/[\s_]+/g, "_");
  return zones.filter((zone) => zone.toLowerCase().includes(typed));
}

/** What is wrong with an event (page-35). */
export function eventProblems(event: PageEvent): string[] {
  const say = messages.events.problems;
  const problems: string[] = [];
  const start = Date.parse(event.startsAt);
  if (Number.isNaN(start)) problems.push(say.start);
  if (!isTimeZone(event.timeZone)) problems.push(say.zone);
  if (!Number.isNaN(start) && event.endsAt && !(Date.parse(event.endsAt) > start))
    problems.push(say.end);
  if (!Number.isNaN(start) && event.signUpBy && !(Date.parse(event.signUpBy) <= start))
    problems.push(say.signUpBy);
  if ((event.place ?? "").length > 200) problems.push(say.place);
  return problems;
}

/** Whether sign-ups are open: until the deadline, else the start (FR-110). */
export const eventIsOpen = (event: PageEvent, now = new Date()) =>
  now.getTime() < Date.parse(event.signUpBy || event.startsAt);

/**
 * "Saturday, March 13 · 10:00 AM – 1:00 PM" in the event's own zone (pub-24); only the start when
 * the end is not after it (pub-26), both days when it ends on another; empty while unreadable.
 */
export function eventWhen(event: PageEvent): string {
  const start = Date.parse(event.startsAt);
  if (Number.isNaN(start) || !isTimeZone(event.timeZone)) return "";
  const { timeZone } = event;
  const day = new Intl.DateTimeFormat("en", {
    timeZone,
    weekday: "long",
    month: "long",
    day: "numeric",
  });
  const time = new Intl.DateTimeFormat("en", { timeZone, hour: "numeric", minute: "2-digit" });
  const end = Date.parse(event.endsAt ?? "");
  const when = !(end > start)
    ? `${day.format(start)} · ${time.format(start)}`
    : day.format(start) === day.format(end)
      ? `${day.format(start)} · ${time.formatRange(start, end)}`
      : `${day.format(start)} · ${time.format(start)} – ${day.format(end)} · ${time.format(end)}`;
  // ICU's narrow and thin spaces vary by version; plain ones read the same everywhere.
  return when.replace(/[\u00a0\u2009\u202f]/g, " ");
}

/** A course's limits (FR-111): its lessons, and each lesson's title, paragraphs and question. */
export const COURSE_LIMITS = {
  lessons: [2, 6],
  title: 120,
  paragraphs: 4,
  paragraph: 600,
  question: 200,
} as const;

/** What is wrong with a course, naming each lesson (tst-07). */
export function courseProblems(course: PageCourse): string[] {
  const say = messages.lessons.problems;
  const max = COURSE_LIMITS;
  const problems: string[] = [];
  const count = course.lessons.length;
  if (count < max.lessons[0] || count > max.lessons[1]) problems.push(say.count);
  course.lessons.forEach((lesson, i) => {
    const n = String(i + 1);
    const name = lesson.title.trim() || fill(say.lesson, { n });
    if (!lesson.title.trim()) problems.push(fill(say.title, { n }));
    if (lesson.title.length > max.title) problems.push(fill(say.titleLength, { name }));
    const body = lesson.body.filter((p) => p.trim());
    if (!body.length) problems.push(fill(say.text, { name }));
    if (body.length > max.paragraphs) problems.push(fill(say.paragraphs, { name }));
    if (body.some((p) => p.length > max.paragraph))
      problems.push(fill(say.paragraphLength, { name }));
    if ((lesson.question ?? "").length > max.question)
      problems.push(fill(say.questionLength, { name }));
  });
  return problems;
}

/** The application's title: the program and the term when the page knows them. */
function dealTitle(page: LandingPage): string {
  const known = (mapping: FieldMapping, fallback: string) =>
    !!fallback.trim() || page.fields.some((f) => f.mapTo === mapping);
  const tokens = [
    known("program", page.program) ? "{program}" : "",
    known("term", page.term) ? "{term}" : "",
  ].filter(Boolean);
  return `{name} — ${tokens.join(" · ") || messages.applications.dialog.titleFallback}`;
}

/** The web form a page is saved as; a save replaces fields, routing and copy whole. */
export function toWebForm(page: LandingPage): WebFormInput {
  const fields = withConsent(page.fields);
  const program = page.program.trim();
  const term = page.term.trim();
  return {
    slug: page.slug,
    name: page.title.trim(),
    is_published: page.published,
    fields: fields.map((f) => ({
      key: f.key,
      label: f.label.trim(),
      type: f.type,
      required: !!f.required,
      placeholder: f.placeholder ?? "",
      help: f.help ?? "",
      // The platform refuses options on anything but a dropdown.
      options: f.type === "select" ? (f.options ?? []) : [],
      maps_to: fieldTargets(f),
    })),
    routing: {
      create_deal: page.createApplication,
      pipeline_code: page.pipelineCode,
      stage_code: page.stageCode,
      lead_source_code: page.sourceCode,
      tags: page.tags.map((t) => t.trim()),
      owner: page.ownerId,
      lifecycle_stage: page.lifecycleStage,
      deal_title: dealTitle(page),
      deal_metadata: {
        ...page.dealExtra,
        ...(program ? { program } : {}),
        ...(term ? { term } : {}),
        // Its sign-ups remember the event and the course (Application.event, Application.course).
        ...(page.event ? { event: page.slug } : {}),
        ...(page.course ? { course: page.slug } : {}),
      },
    },
    metadata: {
      ...page.extra,
      headline: page.headline,
      subheadline: page.subheadline,
      body: page.body,
      highlights: page.highlights,
      heroImageUrl: page.heroImageUrl.trim(),
      ctaLabel: page.ctaLabel,
      program: page.program,
      term: page.term,
      texts: asksForTexts({ fields }),
      ...(page.event ? { event: page.event } : {}),
      ...(page.course ? { course: page.course } : {}),
    },
    success_title: page.successTitle,
    success_message: page.successMessage,
  };
}

const COPY_KEYS = new Set([
  "headline",
  "subheadline",
  "body",
  "highlights",
  "heroImageUrl",
  "ctaLabel",
  "program",
  "term",
  "texts",
  "event",
  "course",
]);
const text = (v: unknown) => (typeof v === "string" ? v : "");
const lines = (v: unknown) =>
  Array.isArray(v) ? v.filter((x): x is string => typeof x === "string") : [];
const isRecord = (v: unknown): v is Record<string, unknown> =>
  !!v && typeof v === "object" && !Array.isArray(v);

/** A stored event as it is, so the problems name what's wrong with it; nothing when not one. */
function readEvent(v: unknown): PageEvent | undefined {
  if (!isRecord(v)) return undefined;
  const place = text(v.place).trim();
  return {
    startsAt: text(v.startsAt),
    timeZone: text(v.timeZone),
    ...(text(v.endsAt) && { endsAt: text(v.endsAt) }),
    ...(text(v.signUpBy) && { signUpBy: text(v.signUpBy) }),
    ...(place && { place }),
  };
}

/** A stored course's lessons, with only what a lesson carries; nothing without a lesson. */
function readCourse(v: unknown): PageCourse | undefined {
  const raw = isRecord(v) && Array.isArray(v.lessons) ? v.lessons : [];
  const lessons = raw.filter(isRecord).map((l) => {
    const question = text(l.question).trim();
    return { title: text(l.title).trim(), body: lines(l.body), ...(question && { question }) };
  });
  return lessons.length ? { lessons } : undefined;
}

/** The page copy kept in a web form's `metadata`, and what else it holds. */
function pageCopy(name: string, copy: Record<string, unknown> = {}) {
  const event = readEvent(copy.event);
  const course = readCourse(copy.course);
  return {
    title: name,
    headline: text(copy.headline) || name,
    subheadline: text(copy.subheadline),
    body: lines(copy.body),
    highlights: lines(copy.highlights),
    heroImageUrl: text(copy.heroImageUrl),
    ctaLabel: text(copy.ctaLabel),
    program: text(copy.program),
    term: text(copy.term),
    ...(event && { event }),
    ...(course && { course }),
    extra: Object.fromEntries(Object.entries(copy).filter(([key]) => !COPY_KEYS.has(key))),
  };
}

/** A saved web form as the editor shows it; every page gains the system question. */
export function fromWebForm(form: WebForm): LandingPage {
  const { routing } = form;
  const copy = pageCopy(form.name, form.metadata);
  // The page's own event and course are written back from `event` and `course`.
  const {
    program,
    term,
    event: _event,
    course: _course,
    ...dealExtra
  } = routing.deal_metadata ?? {};
  return {
    ...copy,
    slug: form.slug,
    successTitle: form.success_title,
    successMessage: form.success_message,
    fields: withConsent(
      form.fields.map((f) => ({
        key: f.key,
        label: f.label,
        type: f.type,
        required: f.required,
        placeholder: f.placeholder,
        help: f.help,
        ...(f.type === "select" && { options: f.options }),
        mapTo: mappingFor(f.maps_to),
      })),
    ),
    createApplication: routing.create_deal,
    pipelineCode: routing.pipeline_code,
    stageCode: routing.stage_code,
    sourceCode: routing.lead_source_code,
    program: program ?? copy.program,
    term: term ?? copy.term,
    tags: routing.tags,
    ownerId: routing.owner,
    lifecycleStage: routing.lifecycle_stage,
    published: form.is_published,
    dealExtra,
    createdAt: form.created_at,
    updatedAt: form.updated_at,
  };
}

/** A published page as a visitor gets it: no routing, no mappings. */
export function fromPublicWebForm(form: PublicWebForm): LandingPage {
  const texts = form.metadata?.texts;
  return {
    ...pageCopy(form.name, form.metadata),
    slug: form.slug,
    successTitle: form.success_title,
    successMessage: form.success_message,
    fields: form.fields.map((f) => ({
      key: f.key,
      label: f.label,
      type: f.type,
      required: f.required,
      placeholder: f.placeholder,
      help: f.help,
      ...(f.type === "select" && { options: f.options }),
    })),
    createApplication: false,
    pipelineCode: "",
    stageCode: "",
    sourceCode: "",
    tags: [],
    ownerId: null,
    lifecycleStage: "lead",
    published: true,
    // A page saved before the flag keeps the line it always showed.
    texts: typeof texts === "boolean" ? texts : true,
    dealExtra: {},
    createdAt: "",
    updatedAt: "",
  };
}

/** A page's public address, from recruit's one configured address (FR-017). */
export const landingPageUrl = (platform: string, slug: string, base = config.appUrl()) =>
  `${base}/p/${encodeURIComponent(platform)}/${encodeURIComponent(slug)}`;

/** Where the visitor's browser posts a submission, with no credential (FR-105). */
export const submissionUrl = (platform: string, slug: string) =>
  `${config.dmUrl()}/api/crm/orgs/${encodeURIComponent(platform)}/web-forms/${encodeURIComponent(slug)}/submissions/?app=${CRM_APP}`;

/** The snippet that shows a page inside a school's site (page-52). */
export const embedSnippet = (url: string, title: string) =>
  `<iframe src="${url}" title="${title.replace(/&/g, "&amp;").replace(/"/g, "&quot;")}" style="width:100%;min-height:900px;border:0" loading="lazy"></iframe>`;
