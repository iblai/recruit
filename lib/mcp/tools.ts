/**
 * The Chief of Staff's 28 tools (FR-153; contracts/tool-endpoints.md): what the agent looks up and
 * changes in finder's records, with the key the platform presents, through the same CRM resources
 * the screens use. Lists ask the platform's filters, order and paging; none deletes, merges, sends
 * or publishes. Importable in the browser: Settings lists the tools from `FINDER_TOOLS`.
 */
import { SCHOOL_TYPES } from "@/components/crm/organizations/school-type";
import { isAutoStageNote } from "@/lib/crm/activities";
import { sortStages } from "@/lib/crm/format";
import {
  ACTIVITY_TYPES,
  LIFECYCLE_STAGES,
  type Activity,
  type ActivityType,
  type CrmMember,
  type Deal,
  type DealBoard,
  type LeadSource,
  type LifecycleStage,
  type Organization,
  type Paginated,
  type Person,
  type Pipeline,
  type Tag,
  type WebForm,
  type WebFormSubmission,
} from "@/lib/crm/types";
import { applicationFields, applicationTitle } from "@/lib/finder/admissions";
import {
  ENTRY_TYPES,
  RESIDENCIES,
  metaPatch,
  prospectFields,
  type Metadata,
} from "@/lib/finder/fields";
import {
  addedLine,
  bookedEvent,
  contactRefusal,
  eventMessage,
  followUpOf,
  handoffOf,
  withLine,
  type Channel,
} from "@/lib/finder/follow-ups";
import {
  CHANNELS,
  DM_MAX,
  FOUND_PER_DAY,
  OPEN_SHORTLISTS,
  PASSED_DAYS,
  PLATFORMS,
  PROFILE_KEYS,
  SHORTLIST_DAYS,
  SHORTLIST_HOLDER,
  SHORTLIST_MAX,
  cleanCandidate,
  cleanProfile,
  enrichRefusal,
  foldName,
  foundOf,
  foundOnWeb,
  hasBasis,
  idOf,
  lookGuide,
  namesHandle,
  noContacts,
  pageOf,
  shortlistOf,
  webIdOf,
  type FoundCandidate,
} from "@/lib/finder/found";
import {
  eventProblems,
  fromWebForm,
  isTimeZone,
  landingPageUrl,
  newLandingPage,
  toWebForm,
  validateLandingPage,
  wallTime,
  zonedInstant,
  type LandingPage,
} from "@/lib/finder/landing-pages";
import { channelOn, cleanOrigins } from "@/lib/finder/org-settings";
import {
  MAX_DUE,
  OVERDUE_DAYS,
  agentDrafts,
  allowance,
  driving,
  horizon,
  needs,
  nudgeRefusal,
  outreachDue,
  stepDue,
  type EventSignUps,
  type Need,
  type NeedsInput,
} from "@/lib/finder/outreach";
import { lifecycleLabel } from "@/lib/finder/vocabulary";
import messages from "@/messages/en.json";
import type { Crm, Platform } from "./platform";
import { describeError, errorResult, type ToolDefinition } from "./protocol";

export interface ToolContext extends Platform {
  /** Finder's address, for page links. */
  appUrl: string;
}

const DAY = 24 * 60 * 60 * 1000;
const EMAIL_PATTERN = "^[^\\s@]+@[^\\s@]+\\.[^\\s@]+$";
const SLUG_PATTERN = "^[a-z0-9]+(?:-[a-z0-9]+)*$";
/** The platform's note on a stage move: the stage clock. */
const STAGE_CHANGED = "Stage changed";
const AUTHOR = "Chief of Staff (AI)";
const NO_FUNNEL =
  "This platform has no funnel yet. An admin sets one up under Applications → Set up admissions.";

const enc = encodeURIComponent;
const str = (v: unknown) => (typeof v === "string" ? v.trim() : "");
const num = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? v : undefined);
/** Whether a text holds an email or a phone number. */
const hasContact = (v: unknown) => noContacts(str(v)) !== str(v);
const limitOf = (v: unknown, dflt = 25, max = 100) => Math.min(max, Math.max(1, num(v) ?? dflt));
const time = (s?: string | null) => (s ? new Date(s).getTime() : NaN);
const iso = (t: number) => new Date(t).toISOString();
const isoDay = (t: number) => iso(t).slice(0, 10);
/** Activities created from `from` on, by whole days: the platform answers 400 to one end alone. */
const createdSince = (from: number, now: number) => ({
  start_date: isoDay(from),
  end_date: isoDay(now + DAY),
});

const PROSPECT_KEYS = prospectFields().map((f) => f.key);
const APPLICATION_KEYS = applicationFields().map((f) => f.key);
/** What only a person sets on a prospect (FR-154). */
const PERSON_ONLY = new Set([
  "opted_out",
  "opted_out_at",
  "email_consent",
  "email_consent_at",
  "email_consent_by",
  "sms_consent",
  "found",
  "conversations",
]);

/** The school's day around `now`, in its zone (Settings → Schedule), else in UTC. */
function schoolDay(now: Date, zone: unknown) {
  const tz = isTimeZone(zone) ? (zone as string) : "UTC";
  const date = wallTime(now.toISOString(), tz).slice(0, 10);
  const next = isoDay(Date.parse(`${date}T00:00Z`) + DAY);
  const start = Date.parse(zonedInstant(`${date}T00:00`, tz));
  const end = Date.parse(zonedInstant(`${next}T00:00`, tz));
  return { tz, start: iso(start), last: iso(end - 1), before: iso(start - 1) };
}

function pickMeta(metadata: Metadata | undefined, keys: string[]) {
  const out: Record<string, unknown> = {};
  for (const k of keys) if (metadata?.[k] !== undefined) out[k] = metadata[k];
  return out;
}

function personView(p: Person, extra: Record<string, unknown> = {}) {
  const meta = p.metadata ?? {};
  return {
    id: p.id,
    name: p.name,
    email: p.primary_email || null,
    phones: p.contact_numbers ?? [],
    intended_program: p.job_title || null,
    stage: lifecycleLabel(p.lifecycle_stage),
    stage_code: p.lifecycle_stage ?? "lead",
    school_id: p.organization ?? null,
    counselor_id: p.owner ?? null,
    tags: (p.tags ?? []).map((t) => t.name),
    ...pickMeta(meta, PROSPECT_KEYS),
    ...(meta.opted_out === true && { do_not_contact: true }),
    ...(typeof meta.email_consent === "boolean" && { email_consent: meta.email_consent }),
    ...(p.active === false && { retired: true }),
    created_at: p.created_at,
    ...extra,
  };
}

function dealView(d: Deal, stageName?: string, pipelineName?: string) {
  return {
    id: d.id,
    title: d.title,
    status: messages.applications.statuses[d.status] ?? d.status,
    status_code: d.status,
    funnel: pipelineName ?? null,
    stage: stageName ?? null,
    stage_id: d.stage,
    prospect_id: d.person,
    school_id: d.organization ?? null,
    counselor_id: d.owner ?? null,
    decision_deadline: d.expected_close_date ?? null,
    est_net_tuition: d.lead_value ? Number(d.lead_value) : null,
    currency: d.currency ?? null,
    withdrawn_reason: d.lost_reason || null,
    ...(d.is_stale && { stale: true }),
    tags: (d.tags ?? []).map((t) => t.name),
    ...pickMeta(d.metadata, APPLICATION_KEYS),
    updated_at: d.updated_at,
  };
}

function activityView(a: Activity) {
  return {
    id: a.id,
    type: messages.activities.types[a.type] ?? a.type,
    type_code: a.type,
    title: a.title,
    notes: a.comment ?? null,
    scheduled_for: a.schedule_from ?? null,
    done: !!a.is_done,
    done_at: a.done_at,
    prospect_id: a.person ?? null,
    application_id: a.deal ?? null,
    counselor_id: a.owner ?? null,
  };
}

function funnelView(p: Pipeline) {
  return {
    id: p.id,
    code: p.code,
    name: p.name,
    is_default: !!p.is_default,
    stale_after_days: p.rotten_days ?? null,
    stages: sortStages(p.stages ?? []).map((s) => ({
      code: s.code,
      name: s.name,
      probability: s.probability ?? null,
      outcome: s.is_won ? "enrolled" : s.is_lost ? "withdrawn" : "open",
    })),
  };
}

/** The platform's funnels with their stages: a handful, in one request. */
const funnels = (crm: Crm) => crm.all<Pipeline>("/pipelines/", {}, 1);

async function stageIndex(crm: Crm) {
  const pipelines = await funnels(crm);
  const stageName = new Map(pipelines.flatMap((p) => (p.stages ?? []).map((s) => [s.id, s.name])));
  const pipelineName = new Map(pipelines.map((p) => [p.id, p.name]));
  return { pipelines, stageName, pipelineName };
}

/** The funnel with this code, else the default, else the first; undefined for an unknown code. */
async function resolvePipeline(crm: Crm, code: string): Promise<Pipeline | undefined> {
  const first = async (params: Record<string, string | boolean>) =>
    (await crm.get<Paginated<Pipeline>>("/pipelines/", { ...params, page_size: 1 })).results[0];
  if (code) return first({ code });
  return (await first({ is_default: true })) ?? (await first({}));
}

async function unknownSource(crm: Crm, code: string) {
  const all = await crm.all<LeadSource>("/lead-sources/", { ordering: "name" }, 1);
  return errorResult(
    `Source "${code}" doesn't exist. Sources: ${all.map((s) => s.code).join(", ") || "none"}.`,
  );
}

/** The page at this address, or undefined. */
async function pageAt(crm: Crm, slug: string): Promise<LandingPage | undefined> {
  try {
    return fromWebForm(await crm.get<WebForm>(`/web-forms/${enc(slug)}/`));
  } catch (e) {
    if ((e as { status?: unknown }).status === 404) return undefined;
    throw e;
  }
}

/** The platform's 200 newest pages: events and courses come from them (spec, Waiting). */
async function newestPages(crm: Crm): Promise<LandingPage[]> {
  const { results } = await crm.get<Paginated<WebForm>>("/web-forms/", {
    ordering: "-created_at",
    page_size: 200,
  });
  return results.map(fromWebForm);
}

// ponytail: a page's first 500 sign-ups; its next pages when an event draws more.
const signUpsOf = async (crm: Crm, slug: string) =>
  (
    await crm.get<Paginated<WebFormSubmission>>(`/web-forms/${enc(slug)}/submissions/`, {
      page_size: 500,
    })
  ).results;

/** People read ten at a time, in order; one the platform no longer has (404) is left out. */
async function readPeople(crm: Crm, ids: string[]): Promise<Person[]> {
  const out: Person[] = [];
  for (let i = 0; i < ids.length; i += 10)
    for (const r of await Promise.all(
      ids.slice(i, i + 10).map((id) =>
        crm.get<Person>(`/persons/${enc(id)}/`).catch((e: unknown) => {
          if ((e as { status?: unknown }).status !== 404) throw e;
          return undefined;
        }),
      ),
    ))
      if (r) out.push(r);
  return out;
}

/** The agents' drafts in the last 24 hours. */
async function draftsToday(crm: Crm, now: Date): Promise<number> {
  const t = now.getTime();
  const recent = await crm.all<Activity>(
    "/activities/",
    { metadata__has_key: "follow_up", ...createdSince(t - DAY, t), ordering: "-created_at" },
    2,
  );
  return agentDrafts(recent, now);
}

/** Whether this person signed up for the event page `slug`: through its form, or in chat. */
async function signedUpFor(crm: Crm, person: string, slug: string): Promise<boolean> {
  const [deals, bookings] = await Promise.all([
    crm.all<Deal>("/deals/", { person, metadata__has_key: "event" }, 1),
    crm.all<Activity>("/activities/", { person, metadata__has_key: "booking" }, 1),
  ]);
  if (deals.some((d) => d.metadata?.event === slug)) return true;
  if (bookings.some((a) => bookedEvent(a) === slug)) return true;
  // A page that opens no application leaves only its submission.
  return (await signUpsOf(crm, slug)).some((s) => s.person === person);
}

/** Events still to come with who signed up, and published courses, from the pages. */
function offers(
  pages: LandingPage[],
  now: number,
  signUps: (p: LandingPage) => EventSignUps["signUps"],
) {
  return {
    events: pages
      .filter((p) => p.event && time(p.event.startsAt) > now)
      .map((p) => ({
        slug: p.slug,
        title: p.title,
        event: p.event!,
        published: p.published,
        program: p.program,
        signUps: signUps(p),
      })),
    courses: pages
      .filter((p) => p.published && p.course && p.program)
      .map((p) => ({ slug: p.slug, title: p.title, program: p.program })),
  };
}

/** The newest platform stage note of each application among `notes`. */
function stageClock(notes: Activity[]): Map<number, string> {
  const entered = new Map<number, string>();
  for (const n of notes)
    if (n.title === STAGE_CHANGED && n.deal && !(time(entered.get(n.deal)) >= time(n.created_at)))
      entered.set(n.deal, n.created_at);
  return entered;
}

/** The cadence step this person's email nudge answers now, read from their own records. */
async function stepFor(ctx: ToolContext, now: Date, person: Person, theirs: Activity[]) {
  const deals = await ctx.crm.all<Deal>("/deals/", { person: person.id, status: "open" }, 1);
  if (!deals.length) return null;
  const [pipelines, pages, bookings, eventDeals, ...notes] = await Promise.all([
    funnels(ctx.crm),
    newestPages(ctx.crm),
    ctx.crm.all<Activity>("/activities/", { person: person.id, metadata__has_key: "booking" }, 1),
    ctx.crm.all<Deal>("/deals/", { person: person.id, metadata__has_key: "event" }, 1),
    // A few, so a counselor's own note that says "Stage changed" does not hide the platform's.
    ...deals.map((d) =>
      ctx.crm.all<Activity>(
        "/activities/",
        { deal: d.id, type: "note", search: STAGE_CHANGED, ordering: "-created_at", page_size: 5 },
        1,
      ),
    ),
  ]);
  const t = now.getTime();
  const theirEvents = new Set([
    ...eventDeals.map((d) => String(d.metadata?.event ?? "")),
    ...bookings.map(bookedEvent),
  ]);
  // A sign-up through a page that opens no application leaves only its submission.
  const signed = new Set(theirEvents);
  for (const p of pages)
    if (p.event && time(p.event.startsAt) > t && !p.createApplication && !signed.has(p.slug))
      if ((await signUpsOf(ctx.crm, p.slug)).some((s) => s.person === person.id))
        signed.add(p.slug);
  const input: NeedsInput = {
    now,
    deals,
    pipelines,
    entered: stageClock(notes.flat()),
    programs: new Map([[person.id, person.job_title ?? ""]]),
    found: [],
    followUps: theirs,
    ...offers(pages, t, (p) => (signed.has(p.slug) ? [{ person: person.id, at: "" }] : [])),
  };
  const [driver] = driving(deals, input);
  return driver ? stepDue(driver, input) : null;
}

/** Open applications changed within `since`, newest first: only they can have a step due. */
// ponytail: 2,000 a run; a person's open application unchanged for longer is not read, so it never drives their cadence.
async function openDealsSince(crm: Crm, since: number): Promise<Deal[]> {
  const out: Deal[] = [];
  for (let page: number | null = 1, i = 0; page && i < 4; i++) {
    const data: Paginated<Deal> = await crm.get<Paginated<Deal>>("/deals/", {
      status: "open",
      ordering: "-updated_at",
      page_size: 500,
      page,
    });
    const recent = data.results.filter((d) => time(d.updated_at) >= since);
    out.push(...recent);
    page = recent.length < data.results.length ? null : data.next_page;
  }
  return out;
}

/**
 * Empties every shortlist nobody reviewed in time, open or closed by hand, and drops passed-over
 * handles after their 90 days (FR-191): nothing about the people outlives the wait.
 */
// ponytail: the newest 200 of each old enough; earlier runs took the ones before.
async function expireShortlists(ctx: ToolContext, now: Date): Promise<void> {
  const t = now.getTime();
  const older = (key: string, days: number) =>
    ctx.crm.get<Paginated<Activity>>("/activities/", {
      metadata__has_key: key,
      start_date: "2000-01-01",
      end_date: isoDay(t - days * DAY),
      ordering: "-created_at",
      page_size: 200,
    });
  const [lists, passed] = await Promise.all([
    older("shortlist", SHORTLIST_DAYS),
    older("passed", PASSED_DAYS),
  ]);
  const emptied = new Set<number>();
  for (const a of lists.results) {
    const list = a.metadata?.shortlist as { people?: unknown } | undefined;
    if (!Array.isArray(list?.people) || !list.people.length) continue;
    if (t - time(a.created_at) <= SHORTLIST_DAYS * DAY) continue;
    // An activity's PATCH replaces its metadata whole.
    await ctx.crm.send("PATCH", `/activities/${a.id}/`, {
      is_done: true,
      metadata: {
        ...a.metadata,
        shortlist: { ...list, proposed: shortlistOf(a)?.proposed ?? 0, people: [], expired: true },
      },
    });
    emptied.add(a.id);
  }
  // One just emptied keeps its handles until the next run, so this write doesn't put its people back.
  for (const a of passed.results) {
    if (t - time(a.created_at) <= PASSED_DAYS * DAY || emptied.has(a.id)) continue;
    const { passed: _gone, ...rest } = a.metadata ?? {};
    await ctx.crm.send("PATCH", `/activities/${a.id}/`, { metadata: rest });
  }
}

/** The shortlists waiting for a person. */
const openShortlists = (crm: Crm) =>
  crm.get<Paginated<Activity>>("/activities/", {
    metadata__has_key: "shortlist",
    is_done: false,
    page_size: 50,
  });

/** The ids of the people on `lists`. */
const listedIds = (lists: Activity[]) =>
  new Set(lists.flatMap((a) => shortlistOf(a)?.people.map(idOf) ?? []));

/** The ids of the people a person passed over lately: that alone was kept, for this. */
async function passedOverIds(crm: Crm, t: number): Promise<Set<string>> {
  const lists = await crm.all<Activity>(
    "/activities/",
    { metadata__has_key: "passed", ...createdSince(t - PASSED_DAYS * DAY, t) },
    2,
  );
  return new Set(
    lists.flatMap((a) =>
      Array.isArray(a.metadata?.passed)
        ? a.metadata.passed.filter((u): u is string => typeof u === "string")
        : [],
    ),
  );
}

/** The record under each of `ids`, asked ten at a time. */
async function onFileUnder(crm: Crm, ids: string[]): Promise<Map<string, Person>> {
  const out = new Map<string, Person>();
  for (let i = 0; i < ids.length; i += 10)
    await Promise.all(
      ids.slice(i, i + 10).map(async (uid) => {
        // `search` is a substring match ("instagram:jess" finds "instagram:jessica"): a page, then the exact one.
        const { results } = await crm.get<Paginated<Person>>("/persons/", {
          search: uid,
          page_size: 100,
        });
        const match = results.find((p) => p.unique_id === uid);
        if (match) out.set(uid, match);
      }),
    );
  return out;
}

/** Those of `names` known as found on the Web on this page: waiting, passed over lately, or kept (FR-W14). */
async function knownOnPage(crm: Crm, page: string, names: string[], t: number) {
  const [open, passedOver] = await Promise.all([openShortlists(crm), passedOverIds(crm, t)]);
  const known = new Set([...listedIds(open.results), ...passedOver]);
  const ids = [...new Set(names.map((name) => webIdOf(page, name)))];
  const kept = await onFileUnder(
    crm,
    ids.filter((id) => !known.has(id)),
  );
  return new Set([...known, ...kept.keys()]);
}

/** Whether someone of this name was found on the Web: waiting on a shortlist, or kept (FR-W16). */
// ponytail: not recognised: one passed over (an id alone, made with their page), or renamed by hand.
async function namedOnWeb(crm: Crm, name: string): Promise<boolean> {
  const same = (other = "") => foldName(other) === foldName(name);
  const [open, onFile] = await Promise.all([
    openShortlists(crm),
    crm.all<Person>("/persons/", { search: name, metadata__has_key: "found" }),
  ]);
  return (
    open.results.some((a) =>
      shortlistOf(a)?.people.some((p) => !CHANNELS[p.platform].handles && same(p.name)),
    ) || onFile.some((p) => foundOnWeb(p) && same(p.name))
  );
}

/** The host of the first link in `text` not on finder's pages or the school's sites; "" when none (FR-178). */
// ponytail: any word.word ending in 2 to 24 letters reads as a site, so "brochure.pdf" is refused too.
function foreignLink(text: string, ctx: ToolContext): string {
  const allowed = new Set(
    [ctx.appUrl, ...cleanOrigins(ctx.settings.websiteOrigins)].flatMap((o) => {
      try {
        return [new URL(o).origin];
      } catch {
        return [];
      }
    }),
  );
  const link =
    /(?:https?:\/\/|www\.)[^\s<>"')\]]+|(?<![@\w.-])(?:[a-z0-9](?:[a-z0-9-]*[a-z0-9])?\.)+[a-z]{2,24}\b(?:\/[^\s<>"')\]]*)?/gi;
  for (const [found] of text.matchAll(link)) {
    let url: URL;
    try {
      url = new URL(/^https?:\/\//i.test(found) ? found : `https://${found}`);
    } catch {
      return found;
    }
    if (!allowed.has(url.origin)) return url.host;
  }
  return "";
}

const NO_ADDRESS =
  "An email to a contact found at a published address ends with the school's postal address, and none is set: an admin adds it in Settings → Connectors.";

const T = <A extends ToolDefinition<ToolContext>>(t: A) => t;

export const FINDER_TOOLS: ToolDefinition<ToolContext>[] = [
  // ------------------------------------------------------------ the brief
  T({
    name: "daily_brief",
    description:
      "The morning brief for the outreach team: open applications by funnel stage, work due today and overdue, inquiries in the last 7 days, applications stale past their funnel's threshold, and decision deadlines in the next 14 days. Call this first when asked how things are going, what needs attention, or for a summary. Today is the school's day in its time zone, else UTC.",
    inputSchema: { type: "object", properties: {}, additionalProperties: false },
    annotations: { title: "Daily brief", readOnlyHint: true },
    handler: async (_args, ctx) => {
      const now = ctx.now();
      const day = schoolDay(now, ctx.settings.timeZone);
      const open = { is_done: false, ordering: "schedule_from", page_size: 20 };
      const [index, dueToday, overdue, prospects, inquiries, deadlines] = await Promise.all([
        stageIndex(ctx.crm),
        ctx.crm.get<Paginated<Activity>>("/activities/", {
          ...open,
          schedule_from__gte: day.start,
          schedule_from__lte: day.last,
        }),
        ctx.crm.get<Paginated<Activity>>("/activities/", {
          ...open,
          schedule_from__lte: day.before,
        }),
        ctx.crm.get<Paginated<Person>>("/persons/", { active: true, page_size: 1 }),
        ctx.crm.get<Paginated<Person>>("/persons/", {
          active: true,
          created_at__gte: iso(now.getTime() - 7 * DAY),
          page_size: 1,
        }),
        ctx.crm.get<Paginated<Deal>>("/deals/", {
          status: "open",
          expected_close_date__gte: day.start,
          expected_close_date__lte: iso(now.getTime() + 14 * DAY),
          ordering: "expected_close_date",
          page_size: 20,
        }),
      ]);
      const { pipelines, stageName, pipelineName } = index;
      // Each funnel's open applications by stage from its board, and the platform's stale ones, least recently changed first.
      const perFunnel = await Promise.all(
        pipelines.map(async (p) => {
          const [board, oldest] = await Promise.all([
            ctx.crm.get<DealBoard>("/deals/board/", { pipeline: p.id, status: "open", limit: 1 }),
            p.rotten_days
              ? ctx.crm.get<Paginated<Deal>>("/deals/", {
                  status: "open",
                  pipeline: p.id,
                  ordering: "updated_at",
                  page_size: 20,
                })
              : undefined,
          ]);
          const stages = board.stages.filter((s) => !s.stage.is_won && !s.stage.is_lost);
          return {
            view: {
              funnel: p.name,
              stale_after_days: p.rotten_days || null,
              total_open: stages.reduce((n, s) => n + s.count, 0),
              stages: stages.map((s) => ({ stage: s.stage.name, count: s.count })),
            },
            stale: oldest?.results.filter((d) => d.is_stale) ?? [],
          };
        }),
      );
      const view = (d: Deal) => dealView(d, stageName.get(d.stage), pipelineName.get(d.pipeline));
      return {
        as_of: now.toISOString(),
        time_zone: day.tz,
        prospects_total: prospects.count,
        new_inquiries_7d: inquiries.count,
        open_applications: perFunnel.reduce((n, f) => n + f.view.total_open, 0),
        funnels: perFunnel.map((f) => f.view),
        due_today: { count: dueToday.count, first: dueToday.results.map(activityView) },
        overdue: { count: overdue.count, first: overdue.results.map(activityView) },
        stale_applications: perFunnel
          .flatMap((f) => f.stale)
          .sort((a, b) => time(a.updated_at) - time(b.updated_at))
          .slice(0, 20)
          .map(view),
        deadlines_next_14_days: { count: deadlines.count, first: deadlines.results.map(view) },
      };
    },
  }),

  // ------------------------------------------------------------- prospects
  T({
    name: "search_prospects",
    description:
      "Find prospects (students, applicants, contacts) by name, email, intended program or external id, optionally narrowed by lifecycle stage, counselor or tag. Returns up to `limit` matches, newest first, with their ids and how many match in all: use the id with get_prospect, create_application or log_activity. Records a merge retired are left out.",
    inputSchema: {
      type: "object",
      properties: {
        query: { type: "string", description: "Part of a name, email or program." },
        stage: {
          type: "string",
          enum: LIFECYCLE_STAGES,
          description:
            "lead=Inquiry, qualified=Engaged, opportunity=Applicant, customer=Enrolled, churned=Withdrawn",
        },
        counselor_id: { type: "integer", description: "Platform user id of the counselor." },
        tag_id: { type: "integer" },
        limit: { type: "integer", description: "Default 25, at most 100." },
      },
      additionalProperties: false,
    },
    annotations: { title: "Search prospects", readOnlyHint: true },
    handler: async (args, ctx) => {
      const data = await ctx.crm.get<Paginated<Person>>("/persons/", {
        search: str(args.query),
        lifecycle_stage: str(args.stage),
        owner: num(args.counselor_id),
        tags: num(args.tag_id),
        active: true,
        ordering: "-created_at",
        page_size: limitOf(args.limit),
      });
      return { count: data.count, prospects: data.results.map((p) => personView(p)) };
    },
  }),
  T({
    name: "get_prospect",
    description:
      "Everything about one prospect: profile and admissions fields, Do not contact and email consent, their applications with stage, and their 30 latest activities (calls, visits, notes, tasks).",
    inputSchema: {
      type: "object",
      properties: { prospect_id: { type: "string", description: "Id from search_prospects." } },
      required: ["prospect_id"],
      additionalProperties: false,
    },
    annotations: { title: "Get prospect", readOnlyHint: true },
    handler: async (args, ctx) => {
      const id = str(args.prospect_id);
      const [person, deals, activities, { stageName, pipelineName }] = await Promise.all([
        ctx.crm.get<Person>(`/persons/${enc(id)}/`),
        ctx.crm.get<Paginated<Deal>>("/deals/", {
          person: id,
          ordering: "-created_at",
          page_size: 50,
        }),
        ctx.crm.get<Paginated<Activity>>("/activities/", {
          person: id,
          ordering: "-created_at",
          page_size: 30,
        }),
        stageIndex(ctx.crm),
      ]);
      return {
        prospect: personView(person, { school: person.organization_name ?? null }),
        applications: deals.results.map((d) =>
          dealView(d, stageName.get(d.stage), pipelineName.get(d.pipeline)),
        ),
        activity_count: activities.count,
        activities: activities.results.map(activityView),
      };
    },
  }),
  T({
    name: "create_prospect",
    description:
      "Add a new prospect with a name and an email or a phone, and optionally the school they attend (found or created by name), intended program, graduation year, entry term and their counselor. Refused for an email already on file, naming who has it, and for someone whose only contact is a social handle: such a person comes in only through shortlist_found_students. Refused too with an email or a phone for someone of a name found on the Web: nothing read on their page is kept. Check search_prospects first.",
    inputSchema: {
      type: "object",
      properties: {
        name: { type: "string", maxLength: 255 },
        email: { type: "string", maxLength: 254, pattern: EMAIL_PATTERN },
        phone: { type: "string", maxLength: 32 },
        school: { type: "string", description: "The high school or college; found or created." },
        intended_program: { type: "string" },
        graduation_year: { type: "string", pattern: "^(19|20)\\d\\d$" },
        entry_term: { type: "string", description: 'e.g. "Fall 2027"' },
        entry_type: { type: "string", enum: ENTRY_TYPES },
        residency: { type: "string", enum: RESIDENCIES },
        stage: { type: "string", enum: LIFECYCLE_STAGES },
        counselor_id: { type: "integer" },
        tags: {
          type: "array",
          items: { type: "string" },
          description: "Tag names; made when missing.",
        },
        notes: { type: "string", description: "Logged as a note on the new prospect." },
      },
      required: ["name"],
      additionalProperties: false,
    },
    annotations: { title: "Create prospect" },
    handler: async (args, ctx) => {
      const email = str(args.email).toLowerCase();
      const phone = str(args.phone);
      const named = [args.name, args.notes, args.school, args.intended_program].map(str);
      if (!email && !phone && named.some(namesHandle))
        return errorResult(
          "Not created. Someone whose only contact is a social handle comes in only through shortlist_found_students, for a person to pick.",
        );
      if (email) {
        const dupe = await ctx.crm.personByEmail(email);
        if (dupe)
          return errorResult(
            `Not created. ${email} is already on file: ${dupe.name} (id ${dupe.id}). Use update_prospect or log_activity instead.`,
          );
      }
      if ((email || phone || hasContact(args.notes)) && (await namedOnWeb(ctx.crm, str(args.name))))
        return errorResult(
          "Not created. Someone of this name was found on the Web, and no email or phone read on their page is kept. If they gave it themselves, or this is someone else, a person adds them by hand in Prospects.",
        );
      const organization = str(args.school)
        ? (await ctx.crm.schoolNamed(str(args.school))).id
        : null;
      const metadata: Metadata = {};
      for (const key of ["graduation_year", "entry_term", "entry_type", "residency"])
        if (str(args[key])) metadata[key] = str(args[key]);
      const person = await ctx.crm.send<Person>("POST", "/persons/", {
        name: str(args.name),
        ...(email && { primary_email: email }),
        ...(phone && { contact_numbers: [phone] }),
        ...(str(args.intended_program) && { job_title: str(args.intended_program) }),
        organization,
        lifecycle_stage: (str(args.stage) || "lead") as LifecycleStage,
        owner: num(args.counselor_id) ?? null,
        metadata,
      });
      for (const name of (Array.isArray(args.tags) ? args.tags : []).map(String))
        await ctx.crm.tag("persons", person.id, (await ctx.crm.tagNamed(name)).id);
      if (str(args.notes))
        await ctx.crm.send("POST", "/activities/", {
          type: "note",
          title: "Note",
          comment: str(args.notes),
          person: person.id,
          is_done: true,
          owner: num(args.counselor_id) ?? null,
        });
      return { created: true, prospect: personView(person) };
    },
  }),
  T({
    name: "update_prospect",
    description:
      "Change a prospect's details: contact info, lifecycle stage, counselor, intended program, school, or an admissions field (graduation_year, entry_term, entry_type, residency, gpa, city, state, country, parent_name, parent_email). Only the fields you pass change. Do not contact, email and SMS consent, where someone was found and their conversations are set by a person only, and refused; so is an email or a phone for someone found on the Web.",
    inputSchema: {
      type: "object",
      properties: {
        prospect_id: { type: "string" },
        name: { type: "string", maxLength: 255 },
        email: { type: "string", maxLength: 254 },
        phone: { type: "string", maxLength: 32 },
        school: { type: "string", description: "Name; found or created. Empty clears." },
        intended_program: { type: "string" },
        stage: { type: "string", enum: LIFECYCLE_STAGES },
        counselor_id: { type: ["integer", "null"] },
        fields: {
          type: "object",
          description: 'Admissions fields to set; null or "" clears one.',
          additionalProperties: true,
        },
      },
      required: ["prospect_id"],
      additionalProperties: false,
    },
    annotations: { title: "Update prospect", idempotentHint: true },
    handler: async (args, ctx) => {
      const id = str(args.prospect_id);
      const fields = (args.fields ?? {}) as Record<string, unknown>;
      const kept = Object.keys(fields).find((k) => PERSON_ONLY.has(k));
      if (kept)
        return errorResult(
          `Not changed. "${kept}" is set by a person only: Do not contact, consent, where someone was found and their conversations are never an agent's to change.`,
        );
      if (
        (str(args.email) || str(args.phone) || Object.values(fields).some(hasContact)) &&
        foundOnWeb(await ctx.crm.get<Person>(`/persons/${enc(id)}/`))
      )
        return errorResult(
          "Not changed. They were found on the Web, and no email or phone read on their page is kept. If they gave it themselves, a person adds it on their record.",
        );
      const body: Record<string, unknown> = {};
      if (str(args.name)) body.name = str(args.name);
      if (args.email !== undefined) body.primary_email = str(args.email).toLowerCase();
      if (args.phone !== undefined) body.contact_numbers = str(args.phone) ? [str(args.phone)] : [];
      if (args.intended_program !== undefined) body.job_title = str(args.intended_program);
      if (str(args.stage)) body.lifecycle_stage = str(args.stage);
      if (args.counselor_id !== undefined) body.owner = num(args.counselor_id) ?? null;
      if (args.school !== undefined)
        body.organization = str(args.school)
          ? (await ctx.crm.schoolNamed(str(args.school))).id
          : null;
      let patch: Metadata = {};
      for (const [k, v] of Object.entries(fields)) {
        const field = prospectFields(ctx.now()).find((f) => f.key === k) ?? {
          key: k,
          type: "text" as const,
        };
        patch = { ...patch, ...metaPatch(field, v as string | boolean | number | null) };
      }
      // A merge into the record's metadata, so a teammate's edit to other fields survives.
      let person = Object.keys(body).length
        ? await ctx.crm.send<Person>("PATCH", `/persons/${enc(id)}/`, body)
        : undefined;
      if (Object.keys(patch).length)
        person = await ctx.crm.send<Person>("PATCH", `/persons/${enc(id)}/metadata/`, patch);
      return {
        updated: true,
        prospect: personView(person ?? (await ctx.crm.get<Person>(`/persons/${enc(id)}/`))),
      };
    },
  }),

  // --------------------------------------------------------------- schools
  T({
    name: "list_schools",
    description:
      "High schools, colleges, community organizations and other partners on record, by name, with ids for linking prospects and how many match in all.",
    inputSchema: {
      type: "object",
      properties: {
        query: { type: "string", description: "Part of the name." },
        limit: { type: "integer", description: "Default 50, at most 100." },
      },
      additionalProperties: false,
    },
    annotations: { title: "List schools", readOnlyHint: true },
    handler: async (args, ctx) => {
      const data = await ctx.crm.get<Paginated<Organization>>("/organizations/", {
        name: str(args.query),
        ordering: "name",
        page_size: limitOf(args.limit, 50),
      });
      return {
        count: data.count,
        schools: data.results.map((o) => ({
          id: o.id,
          name: o.name,
          type: o.metadata?.school_type ?? null,
          city: o.address?.city ?? null,
          state: o.address?.state ?? null,
          counselor_id: o.owner ?? null,
          tags: (o.tags ?? []).map((t) => t.name),
        })),
      };
    },
  }),
  T({
    name: "create_school",
    description:
      "Add a school or partner (high school, community college, university, community organization, agency, employer). Refused for a name already on file, naming it.",
    inputSchema: {
      type: "object",
      properties: {
        name: { type: "string", maxLength: 255 },
        type: { type: "string", enum: SCHOOL_TYPES },
        city: { type: "string" },
        state: { type: "string" },
        country: { type: "string" },
        counselor_id: { type: "integer" },
      },
      required: ["name"],
      additionalProperties: false,
    },
    annotations: { title: "Create school" },
    handler: async (args, ctx) => {
      const name = str(args.name);
      const { results } = await ctx.crm.get<Paginated<Organization>>("/organizations/", {
        name__iexact: name,
        page_size: 5,
      });
      const taken = results.find((o) => o.name.trim().toLowerCase() === name.toLowerCase());
      if (taken)
        return errorResult(
          `Not created. "${taken.name}" is already on file, id ${taken.id}: use that one.`,
        );
      const address = Object.fromEntries(
        ["city", "state", "country"].filter((k) => str(args[k])).map((k) => [k, str(args[k])]),
      );
      const school = await ctx.crm.send<Organization>("POST", "/organizations/", {
        name,
        address,
        owner: num(args.counselor_id) ?? null,
        metadata: str(args.type) ? { school_type: str(args.type) } : {},
      });
      return { created: true, school: { id: school.id, name: school.name } };
    },
  }),

  // ---------------------------------------------------------- applications
  T({
    name: "list_funnels",
    description:
      "The admissions funnels and their stages with stable codes. Call it before creating or moving an application, so you use the right funnel and stage code.",
    inputSchema: { type: "object", properties: {}, additionalProperties: false },
    annotations: { title: "List funnels", readOnlyHint: true },
    handler: async (_args, ctx) => ({ funnels: (await funnels(ctx.crm)).map(funnelView) }),
  }),
  T({
    name: "list_applications",
    description:
      "Applications narrowed by funnel and stage code, status (open, won=enrolled, lost=withdrawn), counselor, prospect, school or words in the title (which names the program and term), most recently changed first, with how many match in all.",
    inputSchema: {
      type: "object",
      properties: {
        query: { type: "string", description: 'Words in the title or notes, e.g. "Fall 2027".' },
        funnel_code: { type: "string" },
        stage_code: { type: "string" },
        status: { type: "string", enum: ["open", "won", "lost"] },
        counselor_id: { type: "integer" },
        prospect_id: { type: "string" },
        school_id: { type: "string" },
        limit: { type: "integer", description: "Default 50, at most 100." },
      },
      additionalProperties: false,
    },
    annotations: { title: "List applications", readOnlyHint: true },
    handler: async (args, ctx) => {
      const { pipelines, stageName, pipelineName } = await stageIndex(ctx.crm);
      const code = str(args.funnel_code);
      const pipeline = code ? pipelines.find((p) => p.code === code) : undefined;
      if (code && !pipeline)
        return errorResult(`No funnel with code "${code}". Call list_funnels.`);
      const stageCode = str(args.stage_code);
      const stage = stageCode
        ? (pipeline ? [pipeline] : pipelines)
            .flatMap((p) => p.stages ?? [])
            .find((s) => s.code === stageCode)
        : undefined;
      if (stageCode && !stage)
        return errorResult(`No stage with code "${stageCode}". Call list_funnels.`);
      const data = await ctx.crm.get<Paginated<Deal>>("/deals/", {
        search: str(args.query),
        pipeline: pipeline?.id,
        stage: stage?.id,
        status: str(args.status),
        owner: num(args.counselor_id),
        person: str(args.prospect_id),
        organization: str(args.school_id),
        ordering: "-updated_at",
        page_size: limitOf(args.limit, 50),
      });
      return {
        count: data.count,
        applications: data.results.map((d) =>
          dealView(d, stageName.get(d.stage), pipelineName.get(d.pipeline)),
        ),
      };
    },
  }),
  T({
    name: "create_application",
    description:
      "Open an application for a prospect in a funnel, with its program, entry term and entry type; it starts in the given stage, else the funnel's first open one. Its title is 'Name — Program · Term' unless you give one. Refused on a platform with no funnel, and for a source that doesn't exist.",
    inputSchema: {
      type: "object",
      properties: {
        prospect_id: { type: "string" },
        funnel_code: { type: "string", description: "Default: the default funnel." },
        stage_code: { type: "string" },
        program: { type: "string" },
        term: { type: "string" },
        entry_type: { type: "string", enum: ENTRY_TYPES },
        title: { type: "string", maxLength: 255 },
        decision_deadline: { type: "string", description: "YYYY-MM-DD" },
        est_net_tuition: { type: "number" },
        source_code: {
          type: "string",
          description: "An existing source's code, e.g. college_fair.",
        },
        counselor_id: { type: "integer" },
        notes: { type: "string" },
      },
      required: ["prospect_id"],
      additionalProperties: false,
    },
    annotations: { title: "Create application" },
    handler: async (args, ctx) => {
      const person = await ctx.crm.get<Person>(`/persons/${enc(str(args.prospect_id))}/`);
      const code = str(args.funnel_code);
      const pipeline = await resolvePipeline(ctx.crm, code);
      if (!pipeline)
        return errorResult(code ? `No funnel with code "${code}". Call list_funnels.` : NO_FUNNEL);
      const stages = sortStages(pipeline.stages ?? []);
      const stage = str(args.stage_code)
        ? stages.find((s) => s.code === str(args.stage_code))
        : stages.find((s) => !s.is_won && !s.is_lost);
      if (!stage)
        return errorResult(`Stage "${str(args.stage_code)}" is not in funnel "${pipeline.name}".`);
      const sourceCode = str(args.source_code);
      const source = sourceCode ? await ctx.crm.source(sourceCode) : undefined;
      if (sourceCode && !source) return unknownSource(ctx.crm, sourceCode);
      const metadata: Metadata = {};
      for (const key of ["program", "term", "entry_type"])
        if (str(args[key])) metadata[key] = str(args[key]);
      const tuition = num(args.est_net_tuition);
      const deal = await ctx.crm.send<Deal>("POST", "/deals/", {
        title: str(args.title) || applicationTitle(person.name, str(args.program), str(args.term)),
        person: person.id,
        organization: person.organization ?? null,
        pipeline: pipeline.id,
        stage: stage.id,
        source: source?.id ?? null,
        owner: num(args.counselor_id) ?? person.owner ?? null,
        expected_close_date: str(args.decision_deadline) || null,
        ...(tuition !== undefined && { lead_value: String(tuition) }),
        ...(str(args.notes) && { description: str(args.notes) }),
        metadata,
      });
      return { created: true, application: dealView(deal, stage.name, pipeline.name) };
    },
  }),
  T({
    name: "move_application",
    description:
      "Move an application to another stage of its funnel by stage code, as from applied to admitted; a closed one moved to an open stage reopens. To close one as enrolled or withdrawn use mark_enrolled or mark_withdrawn.",
    inputSchema: {
      type: "object",
      properties: { application_id: { type: "integer" }, stage_code: { type: "string" } },
      required: ["application_id", "stage_code"],
      additionalProperties: false,
    },
    annotations: { title: "Move application" },
    handler: async (args, ctx) => {
      const id = num(args.application_id)!;
      const [deal, pipelines] = await Promise.all([
        ctx.crm.get<Deal>(`/deals/${id}/`),
        funnels(ctx.crm),
      ]);
      const pipeline = pipelines.find((p) => p.id === deal.pipeline);
      const target = (pipeline?.stages ?? []).find((s) => s.code === str(args.stage_code));
      if (!pipeline || !target)
        return errorResult(
          `No stage "${str(args.stage_code)}" in this application's funnel. Call list_funnels.`,
        );
      if (target.is_won)
        return errorResult(
          "Not moved. Use mark_enrolled to close it as enrolled: that also sets the prospect Enrolled.",
        );
      if (target.is_lost)
        return errorResult(
          "Not moved. Use mark_withdrawn, with the reason, to close it as withdrawn.",
        );
      const moved = await ctx.crm.send<Deal>("POST", `/deals/${id}/move-stage/`, {
        stage_id: target.id,
      });
      return { moved: true, application: dealView(moved, target.name, pipeline.name) };
    },
  }),
  T({
    name: "mark_enrolled",
    description:
      "Close an application as enrolled (its funnel's won stage) and set the prospect's lifecycle stage to Enrolled. It sends no invitation into the SIS: a person invites the student from the application.",
    inputSchema: {
      type: "object",
      properties: { application_id: { type: "integer" } },
      required: ["application_id"],
      additionalProperties: false,
    },
    annotations: { title: "Mark enrolled" },
    handler: async (args, ctx) => {
      const deal = await ctx.crm.send<Deal>("POST", `/deals/${num(args.application_id)}/won/`, {});
      try {
        await ctx.crm.send("PATCH", `/persons/${enc(deal.person)}/`, {
          lifecycle_stage: "customer",
        });
      } catch (e) {
        return errorResult(
          `The application was marked enrolled, but the prospect's stage was not set to Enrolled. ${describeError(e)}`,
        );
      }
      return {
        enrolled: true,
        application: dealView(deal),
        // Whatever the student's status: only a person's press invites (FR-A15).
        sis: "No invitation sent: a person invites the student into the SIS from the application in finder.",
      };
    },
  }),
  T({
    name: "mark_withdrawn",
    description:
      "Close an application as withdrawn or denied, with the reason. The prospect's lifecycle stage changes only when `withdraw_prospect` is true.",
    inputSchema: {
      type: "object",
      properties: {
        application_id: { type: "integer" },
        reason: { type: "string", maxLength: 255 },
        withdraw_prospect: { type: "boolean", description: "Also mark the prospect Withdrawn." },
      },
      required: ["application_id", "reason"],
      additionalProperties: false,
    },
    annotations: { title: "Mark withdrawn" },
    handler: async (args, ctx) => {
      const deal = await ctx.crm.send<Deal>("POST", `/deals/${num(args.application_id)}/lost/`, {
        lost_reason: str(args.reason),
      });
      if (args.withdraw_prospect === true)
        try {
          await ctx.crm.send("PATCH", `/persons/${enc(deal.person)}/`, {
            lifecycle_stage: "churned",
          });
        } catch (e) {
          return errorResult(
            `The application was marked withdrawn, but the prospect's stage was not set to Withdrawn. ${describeError(e)}`,
          );
        }
      return { withdrawn: true, application: dealView(deal) };
    },
  }),
  T({
    name: "update_application",
    description:
      "Edit an application's title, program, term, entry type, financial aid, scholarship, decision deadline, estimated net tuition, counselor or notes. Only the fields you pass change.",
    inputSchema: {
      type: "object",
      properties: {
        application_id: { type: "integer" },
        title: { type: "string", maxLength: 255 },
        program: { type: "string" },
        term: { type: "string" },
        entry_type: { type: "string", enum: ENTRY_TYPES },
        financial_aid: { type: "boolean" },
        scholarship: { type: "string" },
        decision_deadline: {
          type: ["string", "null"],
          description: "YYYY-MM-DD, or null to clear.",
        },
        est_net_tuition: {
          type: ["number", "null"],
          description: "null saves 0, the platform's none.",
        },
        counselor_id: { type: ["integer", "null"] },
        notes: { type: "string" },
      },
      required: ["application_id"],
      additionalProperties: false,
    },
    annotations: { title: "Update application", idempotentHint: true },
    handler: async (args, ctx) => {
      const id = num(args.application_id)!;
      const body: Record<string, unknown> = {};
      if (str(args.title)) body.title = str(args.title);
      if (args.notes !== undefined) body.description = str(args.notes);
      if (args.decision_deadline !== undefined)
        body.expected_close_date = str(args.decision_deadline) || null;
      if (args.est_net_tuition !== undefined)
        body.lead_value = String(num(args.est_net_tuition) ?? 0);
      if (args.counselor_id !== undefined) body.owner = num(args.counselor_id) ?? null;
      let patch: Metadata = {};
      for (const field of applicationFields(ctx.now()))
        if (args[field.key] !== undefined)
          patch = { ...patch, ...metaPatch(field, args[field.key] as string | boolean | null) };
      let deal = Object.keys(body).length
        ? await ctx.crm.send<Deal>("PATCH", `/deals/${id}/`, body)
        : undefined;
      if (Object.keys(patch).length)
        deal = await ctx.crm.send<Deal>("PATCH", `/deals/${id}/metadata/`, patch);
      deal ??= await ctx.crm.get<Deal>(`/deals/${id}/`);
      const { stageName, pipelineName } = await stageIndex(ctx.crm);
      return {
        updated: true,
        application: dealView(deal, stageName.get(deal.stage), pipelineName.get(deal.pipeline)),
      };
    },
  }),

  // -------------------------------------------------------------- activity
  T({
    name: "log_activity",
    description:
      "Record work on a prospect or an application: a call, meeting, email, note, task, visit (a campus tour or school visit) or deadline. Give `scheduled_for` (an ISO datetime) to schedule future work, which stays open until completed; leave it out and set `done` true to log something that already happened. An application's activity also lands on its prospect.",
    inputSchema: {
      type: "object",
      properties: {
        type: { type: "string", enum: ACTIVITY_TYPES, description: "lunch = Visit" },
        title: { type: "string", maxLength: 255 },
        notes: { type: "string" },
        prospect_id: { type: "string" },
        application_id: { type: "integer" },
        scheduled_for: { type: "string", description: "ISO 8601 datetime." },
        remind_at: { type: "string", description: "ISO 8601 datetime for the reminder." },
        location: { type: "string" },
        counselor_id: { type: "integer" },
        done: { type: "boolean" },
      },
      required: ["type", "title"],
      additionalProperties: false,
    },
    annotations: { title: "Log activity" },
    handler: async (args, ctx) => {
      const deal = num(args.application_id);
      let person = str(args.prospect_id);
      if (!person && deal === undefined)
        return errorResult(
          "Not logged. Give a prospect_id or an application_id so it lands on a record.",
        );
      if (!person) person = (await ctx.crm.get<Deal>(`/deals/${deal}/`)).person;
      const scheduled = str(args.scheduled_for);
      const activity = await ctx.crm.send<Activity>("POST", "/activities/", {
        type: str(args.type) as ActivityType,
        title: str(args.title),
        ...(str(args.notes) && { comment: str(args.notes) }),
        person,
        deal: deal ?? null,
        schedule_from: scheduled || null,
        reminder_at: str(args.remind_at) || null,
        ...(str(args.location) && { location: str(args.location) }),
        owner: num(args.counselor_id) ?? null,
        is_done: args.done === true || (!scheduled && str(args.type) === "note"),
      });
      return { logged: true, activity: activityView(activity) };
    },
  }),
  T({
    name: "list_tasks",
    description:
      "Open activities, soonest first: overdue, due today, in the next 7 days, or all, optionally for one counselor, with how many there are. Use it for what's on someone's plate and to plan follow-ups. Today is the school's day in its time zone, else UTC.",
    inputSchema: {
      type: "object",
      properties: {
        range: { type: "string", enum: ["overdue", "today", "week", "all"] },
        counselor_id: { type: "integer" },
        limit: { type: "integer", description: "Default 50, at most 100." },
      },
      additionalProperties: false,
    },
    annotations: { title: "List tasks", readOnlyHint: true },
    handler: async (args, ctx) => {
      const day = schoolDay(ctx.now(), ctx.settings.timeZone);
      const range = str(args.range) || "all";
      const windows = {
        overdue: { schedule_from__lte: day.before },
        today: { schedule_from__gte: day.start, schedule_from__lte: day.last },
        week: {
          schedule_from__gte: day.start,
          schedule_from__lte: iso(Date.parse(day.start) + 7 * DAY - 1),
        },
        all: {},
      };
      const window = windows[range as keyof typeof windows];
      const data = await ctx.crm.get<Paginated<Activity>>("/activities/", {
        is_done: false,
        owner: num(args.counselor_id),
        ...window,
        ordering: "schedule_from",
        page_size: limitOf(args.limit, 50),
      });
      return {
        range,
        time_zone: day.tz,
        count: data.count,
        tasks: data.results.map(activityView),
      };
    },
  }),
  T({
    name: "complete_task",
    description:
      "Mark an activity done. A message waiting to be sent, a shortlist and a handoff are a person's to close, and refused.",
    inputSchema: {
      type: "object",
      properties: { activity_id: { type: "integer" } },
      required: ["activity_id"],
      additionalProperties: false,
    },
    annotations: { title: "Complete task", idempotentHint: true },
    handler: async (args, ctx) => {
      const id = num(args.activity_id)!;
      const activity = await ctx.crm.get<Activity>(`/activities/${id}/`);
      // Done would read as sent, reviewed or answered.
      if (followUpOf(activity))
        return errorResult(
          "Not done. This message waits under Needs you: a person sends it, marks it sent or discards it.",
        );
      if (shortlistOf(activity))
        return errorResult(
          "Not done. This shortlist waits under Needs you for a person to review.",
        );
      if (handoffOf(activity))
        return errorResult(
          "Not done. This handoff is the counselor's to close once they have talked.",
        );
      if (isAutoStageNote(activity))
        return errorResult(
          "Not done. The platform's stage note dates the stage and is never changed.",
        );
      const done = await ctx.crm.send<Activity>("POST", `/activities/${id}/done/`, {});
      return { done: true, activity: activityView(done) };
    },
  }),

  // ------------------------------------------------------------------ tags
  T({
    name: "list_tags",
    description:
      "The tags on record, such as 'Honors', 'First-gen' or 'Web inquiry', by name, with ids and how many match in all.",
    inputSchema: {
      type: "object",
      properties: { query: { type: "string", description: "Part of the name." } },
      additionalProperties: false,
    },
    annotations: { title: "List tags", readOnlyHint: true },
    handler: async (args, ctx) => {
      const data = await ctx.crm.get<Paginated<Tag>>("/tags/", {
        name: str(args.query),
        page_size: 100,
      });
      return {
        count: data.count,
        tags: data.results.map((t) => ({ id: t.id, name: t.name, color: t.color ?? null })),
      };
    },
  }),
  T({
    name: "tag_record",
    description:
      "Attach a tag, by name and made when missing, to a prospect, school or application.",
    inputSchema: {
      type: "object",
      properties: {
        record_type: { type: "string", enum: ["prospect", "school", "application"] },
        record_id: { type: ["string", "integer"] },
        tag: { type: "string", maxLength: 64 },
      },
      required: ["record_type", "record_id", "tag"],
      additionalProperties: false,
    },
    annotations: { title: "Tag record", idempotentHint: true },
    handler: async (args, ctx) => {
      const tag = await ctx.crm.tagNamed(str(args.tag));
      const hosts = { prospect: "persons", school: "organizations", application: "deals" } as const;
      const host = hosts[str(args.record_type) as keyof typeof hosts];
      await ctx.crm.tag(host, args.record_id as string | number, tag.id);
      return { tagged: true, tag: { id: tag.id, name: tag.name } };
    },
  }),

  // ------------------------------------------------------------------ team
  T({
    name: "list_team",
    description:
      "The platform's members matching a name, with the user ids other tools take as counselor_id, and how many match in all.",
    inputSchema: {
      type: "object",
      properties: { query: { type: "string", description: "Part of a username or name." } },
      additionalProperties: false,
    },
    annotations: { title: "List team", readOnlyHint: true },
    handler: async (args, ctx) => {
      const data = await ctx.crm.get<Paginated<CrmMember>>("/members/", {
        query: str(args.query),
        page_size: 50,
      });
      return { count: data.count, team: data.results };
    },
  }),

  // --------------------------------------------------------- landing pages
  T({
    name: "list_landing_pages",
    description:
      "Finder's landing pages (inquiry, event and taster-course pages), most recently changed first, with their addresses, whether they are published, an event's start and how many sign-ups each has. Every sign-up becomes a prospect, with an application when the page opens one.",
    inputSchema: {
      type: "object",
      properties: {
        query: { type: "string", description: "Part of the title or address." },
        limit: { type: "integer", description: "Default 20, at most 50." },
      },
      additionalProperties: false,
    },
    annotations: { title: "List landing pages", readOnlyHint: true },
    handler: async (args, ctx) => {
      const data = await ctx.crm.get<Paginated<WebForm>>("/web-forms/", {
        search: str(args.query),
        ordering: "-updated_at",
        page_size: limitOf(args.limit, 20, 50),
      });
      const pages = data.results.map(fromWebForm);
      // One count a page: the platform's list carries none (spec, Waiting).
      const counts = await Promise.all(
        pages.map(
          async (p) =>
            (
              await ctx.crm.get<Paginated<WebFormSubmission>>(
                `/web-forms/${enc(p.slug)}/submissions/`,
                { page_size: 1 },
              )
            ).count,
        ),
      );
      return {
        count: data.count,
        landing_pages: pages.map((p, i) => ({
          slug: p.slug,
          title: p.title,
          published: p.published,
          url: landingPageUrl(ctx.org, p.slug, ctx.appUrl),
          program: p.program || null,
          term: p.term || null,
          ...(p.event && { event_starts_at: p.event.startsAt, time_zone: p.event.timeZone }),
          ...(p.course && { taster_course: true }),
          sign_ups: counts[i],
        })),
      };
    },
  }),
  T({
    name: "create_landing_page",
    description:
      "Draft a public landing page with an inquiry form (name, email, phone, school, graduation year, program, term and message by default). It stays unpublished until a person reviews it and switches Publish on: you cannot publish it. It routes sign-ups to an existing source only, 'web' when there is one and you name none. Returns its address and the link to its editor, for that person. For an open house or a visit day, also give the event's start, place, sign-up deadline and time zone.",
    inputSchema: {
      type: "object",
      properties: {
        title: {
          type: "string",
          maxLength: 255,
          description: 'e.g. "Fall 2027 Nursing Open House"',
        },
        slug: { type: "string", maxLength: 64, pattern: SLUG_PATTERN },
        headline: { type: "string" },
        subheadline: { type: "string" },
        highlights: { type: "array", items: { type: "string" } },
        program: { type: "string" },
        term: { type: "string" },
        tags: { type: "array", items: { type: "string" } },
        counselor_id: { type: "integer" },
        funnel_code: { type: "string" },
        stage_code: { type: "string" },
        source_code: { type: "string", description: "An existing source's code." },
        cta_label: { type: "string" },
        event_starts_at: {
          type: "string",
          description: "ISO 8601 with its offset, e.g. 2027-03-13T10:00:00-05:00.",
        },
        event_ends_at: { type: "string" },
        event_place: { type: "string", maxLength: 200 },
        sign_up_by: { type: "string", description: "ISO 8601; sign-ups close here." },
        time_zone: {
          type: "string",
          description: "IANA zone, e.g. America/New_York; the school's when left out.",
        },
      },
      required: ["title"],
      additionalProperties: false,
    },
    annotations: { title: "Create landing page" },
    handler: async (args, ctx) => {
      // The CRM User key cannot make a source: a page routes to an existing one or none.
      const requested = str(args.source_code);
      if (requested && !(await ctx.crm.source(requested))) return unknownSource(ctx.crm, requested);
      const sourceCode = requested || ((await ctx.crm.source("web")) ? "web" : "");
      const list = (v: unknown) => (Array.isArray(v) ? v.map(String) : undefined);
      const startsAt = str(args.event_starts_at);
      const page = newLandingPage(
        {
          title: str(args.title),
          slug: str(args.slug) || undefined,
          headline: str(args.headline) || undefined,
          subheadline: str(args.subheadline) || undefined,
          highlights: list(args.highlights),
          program: str(args.program),
          term: str(args.term),
          tags: list(args.tags),
          ownerId: num(args.counselor_id) ?? null,
          pipelineCode: str(args.funnel_code),
          stageCode: str(args.stage_code),
          sourceCode,
          ctaLabel: str(args.cta_label) || undefined,
          // A person publishes: the agent also reads strangers' posts, in a run nobody watches.
          published: false,
          ...(startsAt && {
            event: {
              startsAt,
              timeZone: str(args.time_zone) || str(ctx.settings.timeZone),
              ...(str(args.event_ends_at) && { endsAt: str(args.event_ends_at) }),
              ...(str(args.event_place) && { place: str(args.event_place) }),
              ...(str(args.sign_up_by) && { signUpBy: str(args.sign_up_by) }),
            },
          }),
        },
        ctx.now(),
      );
      // A free address, asked of the platform's search: it has no exact-slug lookup.
      const { results } = await ctx.crm.get<Paginated<WebForm>>("/web-forms/", {
        search: page.slug,
        page_size: 100,
      });
      if (results.some((f) => f.slug === page.slug))
        return errorResult(`A landing page at "${page.slug}" already exists. Pick another slug.`);
      const problems = [
        ...validateLandingPage(page).map((p) => p.message),
        ...(page.event ? eventProblems(page.event) : []),
      ];
      if (problems.length) return errorResult(`The page can't be saved: ${problems[0]}`);
      await ctx.crm.send("POST", "/web-forms/", toWebForm(page));
      return {
        created: true,
        slug: page.slug,
        published: false,
        source: sourceCode || null,
        url: landingPageUrl(ctx.org, page.slug, ctx.appUrl),
        edit_in_app: `${ctx.appUrl}/platform/${enc(ctx.org)}/landing-pages/${enc(page.slug)}`,
      };
    },
  }),

  // ------------------------------------------------------------ outreach
  T({
    name: "list_outreach_due",
    description:
      "Who is due a message today, on which channel and why: a confirmation or reminder for an event they signed up for, the next step of their application stage's cadence (a taster course, an event, a check-in or a welcome), or the one first message to someone found in the last 30 days. Who, when, how often and where are decided here, not by you: write one message for each person listed and queue it with queue_message, using the channel, kind and event given. Use a course or event link only when one is given, exactly as given. People who may not be written to (no consent, no address, Do not contact, a counselor's handoff) are left out and counted. It lists no more than the day's allowance of drafts has room for; when people are left over, call it again once these are queued. It also empties shortlists nobody reviewed in time.",
    inputSchema: { type: "object", properties: {}, additionalProperties: false },
    annotations: { title: "List outreach due" },
    handler: async (_args, ctx) => {
      const now = ctx.now();
      const t = now.getTime();
      // The daily run calls this: a shortlist expires even when nobody finds students again.
      await expireShortlists(ctx, now);
      // ponytail: a booking made before its event's time changed keeps the old time and is not read.
      const [pipelines, pages, bookings, openDrafts, handoffs] = await Promise.all([
        funnels(ctx.crm),
        newestPages(ctx.crm),
        ctx.crm.all<Activity>(
          "/activities/",
          { metadata__has_key: "booking", schedule_from__gte: iso(t) },
          2,
        ),
        ctx.crm.all<Activity>(
          "/activities/",
          { metadata__has_key: "follow_up", is_done: false },
          2,
        ),
        ctx.crm.all<Activity>("/activities/", { metadata__has_key: "handoff", is_done: false }, 2),
      ]);
      const upcoming = pages.filter((p) => p.event && time(p.event.startsAt) > t);
      const submitted = new Map(
        await Promise.all(
          upcoming.map(async (p) => [p.slug, await signUpsOf(ctx.crm, p.slug)] as const),
        ),
      );
      const { events, courses } = offers(pages, t, (p) => [
        ...(submitted.get(p.slug) ?? [])
          .filter((s) => s.person)
          .map((s) => ({ person: s.person!, at: s.created_at })),
        ...bookings
          .filter((a) => a.person && bookedEvent(a) === p.slug)
          .map((a) => ({ person: a.person!, at: a.created_at })),
      ]);
      const reach = horizon(pipelines) * DAY;
      // Back far enough for every follow-up that matters: a step's lies within the horizon, a confirmation after its sign-up.
      const from = events
        .flatMap((e) => e.signUps)
        .reduce((m, s) => Math.min(m, time(s.at) || m), t - reach);
      const [written, notes, deals, found] = await Promise.all([
        ctx.crm.all<Activity>(
          "/activities/",
          { metadata__has_key: "follow_up", ...createdSince(from, t), ordering: "-created_at" },
          10,
        ),
        ctx.crm.all<Activity>(
          "/activities/",
          {
            type: "note",
            search: STAGE_CHANGED,
            ...createdSince(t - reach, t),
            ordering: "-created_at",
          },
          4,
        ),
        openDealsSince(ctx.crm, t - reach),
        ctx.crm.all<Person>(
          "/persons/",
          {
            metadata__has_key: "found",
            active: true,
            created_at__gte: iso(t - OVERDUE_DAYS * DAY),
          },
          2,
        ),
      ]);
      const followUps = [...new Map([...written, ...openDrafts].map((a) => [a.id, a])).values()];
      const input: NeedsInput = {
        now,
        deals,
        pipelines,
        events,
        courses,
        entered: stageClock(notes),
        found,
        followUps,
      };
      const people = new Map(found.map((p) => [p.id, p]));
      const held = new Set(handoffs.filter(handoffOf).map((a) => a.person ?? ""));
      const room = Math.max(0, allowance(ctx.settings) - agentDrafts(followUps, now));
      const tried = new Set<string>();
      const programs = () => new Map([...people.values()].map((p) => [p.id, p.job_title ?? ""]));
      // Whom to read: someone whose program is not known yet might be due a course or an event.
      const due = () => needs({ ...input, programs: programs(), unknownFits: true });
      let all = due();
      let listed = outreachDue(all, people, followUps, now, held, room);
      const unread = () =>
        [...new Set(all.map((n) => n.person))].filter((id) => !people.has(id) && !tried.has(id));
      // People are read in the order they are due, ten at a time, until the list is full: who is left over is not read.
      while (listed.due.length < Math.min(room, MAX_DUE) && unread().length) {
        const batch = unread().slice(0, 10);
        for (const id of batch) tried.add(id);
        for (const p of await readPeople(ctx.crm, batch)) people.set(p.id, p);
        // A program read from their record decides the course or event their step offers.
        all = due();
        listed = outreachDue(all, people, followUps, now, held, room);
      }
      const publicUrl = ctx.appUrl.startsWith("https://");
      // The platform keeps a sign-up's `utm_*` keys: where the link was sent, and to whom.
      const link = (slug: string, d: Need) => {
        const url = new URL(landingPageUrl(ctx.org, slug, ctx.appUrl));
        url.search = new URLSearchParams({
          utm_source: foundOf(people.get(d.person) ?? {})?.platform ?? "finder",
          utm_medium: d.channel,
          utm_content: d.person,
        }).toString();
        return url.toString();
      };
      return {
        as_of: now.toISOString(),
        drafts_left_today: room,
        due: listed.due.map((d) => {
          const found = foundOf(people.get(d.person) ?? {});
          return {
            prospect_id: d.person,
            first_name: d.first_name,
            intended_program: d.intended_program,
            reason: d.reason,
            kind: d.reason === "confirmation" || d.reason === "reminder" ? d.reason : "nudge",
            channel: d.channel,
            ...(d.event && { event: d.event }),
            ...(d.application && { application: d.application }),
            ...(d.found_source && { found_source: d.found_source }),
            ...(found?.platform && { platform: found.platform }),
            ...(found?.said && { said: found.said }),
            ...(publicUrl &&
              d.course && { course: { title: d.course.title, url: link(d.course.slug, d) } }),
            ...(publicUrl &&
              d.reason === "event" &&
              d.event && { event_url: link(d.event.slug, d) }),
          };
        }),
        not_contactable: listed.refused,
        // Over the room, or not read: someone read and gone (a deleted sign-up) is nobody to write to.
        left_over:
          listed.left_over +
          all.filter((n) => !people.has(n.person) && !tried.has(n.person)).length,
      };
    },
  }),
  T({
    name: "queue_message",
    description:
      "Put an email, a text or a message on a social channel (dm) for a prospect in the queue under Needs you, where a person reviews and sends it. You send nothing yourself. Refused when the prospect asked not to be contacted, has no address for the channel, gave no consent to email or did not ask for texts; when they already have a message waiting (except a confirmation or reminder for an event they signed up for and have none of); within 7 days of the last message to them; once the agents reached the platform's daily allowance of drafts; for an email or a text to a student found on a social channel, and a text to anyone found; for a dm to anyone not found on a social channel or found where there are no direct messages (YouTube), to anyone who already had one, or longer than 900 characters with the line added at its foot; for a record a merge retired; and when a link in the subject or the message, bare domains included, is not on finder's pages or the school's own sites. Never work around a refusal.",
    inputSchema: {
      type: "object",
      properties: {
        prospect_id: { type: "string" },
        channel: { type: "string", enum: ["email", "text", "dm"] },
        kind: { type: "string", enum: ["confirmation", "reminder", "nudge", "reply"] },
        subject: { type: "string", maxLength: 200, description: "For an email." },
        body: { type: "string", maxLength: 4000 },
        application_id: { type: "integer", description: "One of this prospect's applications." },
        event: {
          type: "string",
          maxLength: 64,
          pattern: SLUG_PATTERN,
          description: "The event page's slug, for a confirmation or a reminder.",
        },
      },
      required: ["prospect_id", "channel", "body"],
      additionalProperties: false,
    },
    annotations: { title: "Queue a message" },
    handler: async (args, ctx) => {
      const now = ctx.now();
      const person = await ctx.crm.get<Person>(`/persons/${enc(str(args.prospect_id))}/`);
      const channel = str(args.channel) as Channel;
      const kind = str(args.kind) || "reply";
      const event = str(args.event);
      const found = foundOf(person);
      if (person.active === false)
        return errorResult(
          "Not queued. This record was retired by a merge: write to the one it was merged into.",
        );
      // Drafts are approved in batches and the agent holds none of the school's documents: any other link is invented.
      const foreign = foreignLink(`${str(args.subject)}\n${str(args.body)}`, ctx);
      if (foreign)
        return errorResult(
          `Not queued. The link to ${foreign} is not on finder's pages or the school's own sites. Leave it out: a person can add it when they review the draft.`,
        );
      if (channel === "dm" && !found?.platform)
        return errorResult(
          "Not queued. A dm is only for a student found on a social channel. Use email.",
        );
      const refusal = contactRefusal(person, channel);
      if (refusal) return errorResult(`Not queued. ${refusal}`);
      const line = addedLine(person, channel, ctx.institution, ctx.settings.mailingAddress);
      if (line === null) return errorResult(`Not queued. ${NO_ADDRESS}`);
      const theirs = await ctx.crm.all<Activity>(
        "/activities/",
        { person: person.id, metadata__has_key: "follow_up" },
        2,
      );
      if (channel === "dm" && theirs.some((a) => followUpOf(a)?.channel === "dm"))
        return errorResult(
          `Not queued. They already had their one message on ${CHANNELS[found!.platform!].label}.`,
        );
      let step: Need | null = null;
      if (event && (kind === "confirmation" || kind === "reminder")) {
        // Only for an event they signed up for: the kind alone would let any message skip the wait below.
        if (!(await pageAt(ctx.crm, event))?.event)
          return errorResult(`Not queued. "${event}" is not an event page.`);
        if (!(await signedUpFor(ctx.crm, person.id, event)))
          return errorResult("Not queued. They are not signed up for that event.");
        if (theirs.some((a) => followUpOf(a)?.kind === kind && followUpOf(a)?.event === event))
          return errorResult(`Not queued. They already have a ${kind} for ${event}.`);
      } else {
        // Everything else waits: one open draft, and a week since they were last written to.
        const wait = nudgeRefusal(person.id, theirs, now);
        if (wait) return errorResult(`Not queued. ${wait}`);
        // The cadence step is the code's to stamp, never the agent's to claim, and only on the nudge the list asked for.
        const over = person.lifecycle_stage === "customer" || person.lifecycle_stage === "churned";
        if (channel === "email" && kind === "nudge" && !over)
          step = await stepFor(ctx, now, person, theirs);
      }
      const allowed = allowance(ctx.settings);
      if ((await draftsToday(ctx.crm, now)) >= allowed)
        return errorResult(
          `Not queued. The agents wrote ${allowed} drafts in the last 24 hours, the most allowed; try again tomorrow.`,
        );
      const body = withLine(str(args.body), line);
      if (channel === "dm" && body.length > DM_MAX)
        return errorResult(
          `Not queued. With the line added at its foot it is ${body.length - DM_MAX} characters over the ${DM_MAX} a first message may have.`,
        );
      const activity = await ctx.crm.send<Activity>("POST", "/activities/", {
        type: channel === "email" ? "email" : "task",
        title:
          channel === "dm"
            ? `Message on ${CHANNELS[found!.platform!].label}`
            : str(args.subject) || (channel === "email" ? "Email" : "Text"),
        comment: body,
        person: person.id,
        deal: step?.application?.id ?? num(args.application_id) ?? null,
        owner: person.owner ?? null,
        is_done: false,
        metadata: {
          follow_up: {
            channel,
            kind,
            by: AUTHOR,
            ...(event && { event }),
            ...(step?.step && { step: step.step }),
          },
        },
      });
      return { queued: true, id: activity.id, waits_for: "a person, under Needs you" };
    },
  }),
  T({
    name: "queue_event_messages",
    description:
      "Queue a confirmation or a reminder for everyone signed up for an event page, through its form or in chat, who has none of that kind yet. Each is a draft under Needs you for a person to review and send; you send nothing. People who may not be emailed (Do not contact, no address, no consent) are skipped and counted, and those past the day's allowance wait for another call.",
    inputSchema: {
      type: "object",
      properties: {
        event: {
          type: "string",
          maxLength: 64,
          pattern: SLUG_PATTERN,
          description: "The event page's slug, from list_landing_pages.",
        },
        kind: { type: "string", enum: ["confirmation", "reminder"] },
      },
      required: ["event", "kind"],
      additionalProperties: false,
    },
    annotations: { title: "Queue event messages" },
    handler: async (args, ctx) => {
      const now = ctx.now();
      const t = now.getTime();
      const slug = str(args.event);
      const kind = str(args.kind) as "confirmation" | "reminder";
      const page = await pageAt(ctx.crm, slug);
      if (!page?.event)
        return errorResult(
          `"${slug}" is not an event page. Call list_landing_pages for the slugs.`,
        );
      const event = page.event;
      // Chat sign-ups are made while the page takes them: since it was made.
      const made = time(page.createdAt);
      const [submissions, bookings] = await Promise.all([
        signUpsOf(ctx.crm, slug),
        ctx.crm.all<Activity>(
          "/activities/",
          { metadata__has_key: "booking", ...createdSince(Number.isFinite(made) ? made : t, t) },
          2,
        ),
      ]);
      const since = new Map<string, number>();
      const add = (person: string | null | undefined, at: string) => {
        if (person) since.set(person, Math.min(since.get(person) ?? Infinity, time(at) || t));
      };
      for (const s of submissions) add(s.person, s.created_at);
      for (const a of bookings) if (bookedEvent(a) === slug) add(a.person, a.created_at);
      // A confirmation comes after its sign-up; the window also holds the day's drafts.
      const from = [...since.values()].reduce((m, at) => Math.min(m, at), t - DAY);
      const written = await ctx.crm.all<Activity>(
        "/activities/",
        { metadata__has_key: "follow_up", ...createdSince(from, t), ordering: "-created_at" },
        10,
      );
      const has = new Set(
        written
          .filter((a) => followUpOf(a)?.kind === kind && followUpOf(a)?.event === slug)
          .map((a) => a.person),
      );
      const waiting = [...since.keys()].filter((id) => !has.has(id));
      // The day's allowance is shared with queue_message; the rest wait for another day.
      const batch = waiting.slice(
        0,
        Math.max(0, allowance(ctx.settings) - agentDrafts(written, now)),
      );
      const skipped: Record<string, number> = {};
      let queued = 0;
      for (const person of await readPeople(ctx.crm, batch)) {
        const line = addedLine(person, "email", ctx.institution, ctx.settings.mailingAddress);
        const refusal =
          (person.active === false && "This record was retired by a merge.") ||
          contactRefusal(person, "email") ||
          (line === null ? NO_ADDRESS : "");
        if (refusal) {
          skipped[refusal] = (skipped[refusal] ?? 0) + 1;
          continue;
        }
        const { subject, body } = eventMessage(kind, person, { title: page.title, event });
        await ctx.crm.send("POST", "/activities/", {
          type: "email",
          title: subject,
          comment: withLine(body, line ?? ""),
          person: person.id,
          owner: person.owner ?? page.ownerId ?? null,
          is_done: false,
          metadata: { follow_up: { channel: "email", kind, by: AUTHOR, event: slug } },
        });
        queued += 1;
      }
      return {
        queued,
        already_had_one: since.size - waiting.length,
        skipped,
        left_for_another_call: waiting.length - batch.length,
        waits_for: "a person, under Needs you",
      };
    },
  }),

  // --------------------------------------------------------------- finding
  T({
    name: "shortlist_found_students",
    description: `Propose people found on a channel as a shortlist under Needs you, where a person picks who is kept. Nothing about anyone is stored as a prospect and no one is contacted: give each person's name, handle (on the Web, the page instead), what they said in public about themselves and what they want, in their own words, and why they match. How to look, 50 results at most a call, public posts only. ${lookGuide(PLATFORMS)} Anyone a person passed over in the last ${PASSED_DAYS} days is left out. Refused until an admin has written in Settings why the school may contact people it finds; at most ${SHORTLIST_MAX} people a call, ${OPEN_SHORTLISTS} shortlists waiting and ${FOUND_PER_DAY} people a day. Returns counts only.`,
    inputSchema: {
      type: "object",
      properties: {
        criteria: {
          type: "string",
          maxLength: 300,
          description: "What the person asked for, 10 to 300 characters.",
        },
        source: {
          type: "string",
          maxLength: 200,
          description:
            'Where you looked, e.g. "r/ApplyingToCollege" or "#futurenurse on Instagram".',
        },
        people: {
          type: "array",
          maxItems: SHORTLIST_MAX,
          description: `1 to ${SHORTLIST_MAX} people.`,
          items: {
            type: "object",
            properties: {
              name: { type: "string", maxLength: 80 },
              platform: { type: "string", enum: PLATFORMS },
              handle: { type: "string", maxLength: 40 },
              said: { type: "string", maxLength: 500, description: "Their own words." },
              why: { type: "string", maxLength: 300 },
              post_url: { type: "string", maxLength: 300 },
              bio: { type: "string", maxLength: 300 },
              program: { type: "string", maxLength: 120 },
              city: { type: "string", maxLength: 80 },
              state: { type: "string", maxLength: 80 },
              graduation_year: { type: "string", pattern: "^(19|20)\\d\\d$" },
            },
            required: ["name", "platform", "said", "why"],
            additionalProperties: false,
          },
        },
      },
      required: ["criteria", "source", "people"],
      additionalProperties: false,
    },
    annotations: { title: "Shortlist found students" },
    handler: async (args, ctx) => {
      const now = ctx.now();
      const t = now.getTime();
      // Before anything can refuse: switching finding off must not keep anyone's details.
      await expireShortlists(ctx, now);
      const basis = str(ctx.settings.foundBasis);
      if (!hasBasis(basis))
        return errorResult(
          "Nothing saved. An admin must first write, in Settings → Connectors, why the school may contact people it finds, in 10 to 300 characters.",
        );
      const criteria = str(args.criteria);
      const source = str(args.source);
      const raw = Array.isArray(args.people) ? args.people : [];
      if (criteria.length < 10 || criteria.length > 300)
        return errorResult("Nothing saved. Say what was asked for in 10 to 300 characters.");
      if (source.length < 3 || source.length > 200)
        return errorResult("Nothing saved. Say where you looked in 3 to 200 characters.");
      if (!raw.length || raw.length > SHORTLIST_MAX)
        return errorResult(`Nothing saved. Send 1 to ${SHORTLIST_MAX} people at a time.`);
      const [open, recent, passedOver] = await Promise.all([
        openShortlists(ctx.crm),
        ctx.crm.all<Activity>(
          "/activities/",
          { metadata__has_key: "shortlist", ...createdSince(t - DAY, t) },
          1,
        ),
        passedOverIds(ctx.crm, t),
      ]);
      if (open.count >= OPEN_SHORTLISTS)
        return errorResult(
          `Nothing saved. ${OPEN_SHORTLISTS} shortlists are waiting for a person under Needs you; they are reviewed first.`,
        );
      const today = recent
        .filter((a) => t - time(a.created_at) < DAY)
        .reduce((n, a) => n + (shortlistOf(a)?.proposed ?? 0), 0);
      const room = Math.max(0, FOUND_PER_DAY - today);
      const waiting = listedIds(open.results);
      const refused: Record<string, number> = {};
      const refuse = (why: string) => (refused[why] = (refused[why] ?? 0) + 1);
      const kept: FoundCandidate[] = [];
      const seen = new Set<string>();
      let twice = 0;
      let alreadyWaiting = 0;
      let passedRecently = 0;
      for (const r of raw) {
        // The switch is read first: a channel an admin turned off proposes nobody (FR-C15).
        const asked = (r as { platform?: unknown } | null)?.platform;
        const off = PLATFORMS.find((p) => p === asked && !channelOn(ctx.settings, p));
        if (off) {
          refuse(`${CHANNELS[off].label} is switched off in Settings → Connectors.`);
          continue;
        }
        const c = cleanCandidate(r);
        if (typeof c === "string") {
          refuse(c);
          continue;
        }
        delete c.on_file; // set below from the record, never from what the agent sent
        const uid = idOf(c);
        if (seen.has(uid)) twice += 1;
        else if (waiting.has(uid)) alreadyWaiting += 1;
        else if (passedOver.has(uid)) passedRecently += 1;
        else if (kept.length >= room)
          refuse(`The platform's limit of ${FOUND_PER_DAY} students found a day is reached.`);
        else kept.push(c);
        seen.add(uid);
      }
      const onFile = await onFileUnder(ctx.crm, kept.map(idOf));
      for (const c of kept) {
        const match = onFile.get(idOf(c));
        if (match) c.on_file = match.id;
      }
      const counts = {
        shortlisted: kept.length,
        already_on_file: onFile.size,
        listed_twice: twice,
        already_waiting: alreadyWaiting,
        passed_over_recently: passedRecently,
        refused,
      };
      if (!kept.length)
        return errorResult(`Nothing saved: nobody could be kept. ${JSON.stringify(counts)}`);
      const holder = await ctx.crm.schoolNamed(SHORTLIST_HOLDER);
      await ctx.crm.send("POST", "/activities/", {
        type: "task",
        title: `People found: ${criteria}`.slice(0, 255),
        comment: `${kept.length} found on ${source}, for a person to pick who is kept.`,
        organization: holder.id,
        is_done: false,
        metadata: {
          shortlist: {
            criteria,
            source,
            basis,
            at: now.toISOString(),
            proposed: kept.length,
            people: kept,
          },
        },
      });
      return { ...counts, waits_for: "a person, under Needs you" };
    },
  }),
  T({
    name: "enrich_found_prospect",
    description:
      "Save what a kept student's public profile shows, read with the connector's scraper on the channel they were found on and nowhere else: bio, website, city, state, school, program, class year, up to 5 interests and up to 3 of their own recent posts about their studies, each with its link. It replaces what an earlier read saved, fills the record's program, city, state and class year only where they are empty, and notes the read on their timeline. Refused for anyone not found on a social channel, anyone who asked not to be contacted, a record a merge retired, and until an admin has written in Settings why the school may contact people it finds.",
    inputSchema: {
      type: "object",
      properties: {
        prospect_id: { type: "string" },
        bio: { type: "string", maxLength: 300 },
        website: {
          type: "string",
          maxLength: 200,
          description: "An https link from their profile.",
        },
        city: { type: "string", maxLength: 80 },
        state: { type: "string", maxLength: 80 },
        school: { type: "string", maxLength: 120 },
        program: { type: "string", maxLength: 120 },
        graduation_year: { type: "string", pattern: "^(19|20)\\d\\d$" },
        interests: { type: "array", maxItems: 5, items: { type: "string", maxLength: 40 } },
        posts: {
          type: "array",
          maxItems: 3,
          items: {
            type: "object",
            properties: {
              said: { type: "string", maxLength: 500, description: "Their own words." },
              post_url: { type: "string", maxLength: 300 },
            },
            required: ["said"],
            additionalProperties: false,
          },
        },
      },
      required: ["prospect_id"],
      additionalProperties: false,
    },
    annotations: { title: "Enrich a found student" },
    handler: async (args, ctx) => {
      const now = ctx.now();
      const id = str(args.prospect_id);
      const person = await ctx.crm.get<Person>(`/persons/${enc(id)}/`);
      const refusal = enrichRefusal(person, ctx.settings.foundBasis);
      if (refusal) return errorResult(`Nothing saved. ${refusal}`);
      const platform = foundOf(person)!.platform!;
      const profile = cleanProfile(platform, args);
      if (typeof profile === "string") return errorResult(`Nothing saved. ${profile}`);
      // A merge patch: `null` drops what an earlier read saved and this one did not find.
      const read = Object.fromEntries(PROFILE_KEYS.map((k) => [k, profile[k] ?? null]));
      const meta = person.metadata ?? {};
      const fill = Object.fromEntries(
        (["city", "state", "graduation_year"] as const)
          .filter((k) => profile[k] && !str(meta[k]))
          .map((k) => [k, profile[k]]),
      );
      await ctx.crm.send("PATCH", `/persons/${enc(person.id)}/metadata/`, {
        found: { profile: { ...read, at: now.toISOString() } },
        ...fill,
      });
      const program = profile.program && !person.job_title?.trim() ? profile.program : "";
      if (program)
        await ctx.crm.send("PATCH", `/persons/${enc(person.id)}/`, { job_title: program });
      const added = Object.keys(profile);
      await ctx.crm.send("POST", "/activities/", {
        type: "note",
        title: `Read their public ${CHANNELS[platform].label} profile`,
        comment: `Saved from their profile: ${added.join(", ")}.`,
        person: person.id,
        owner: person.owner ?? null,
        is_done: true,
      });
      return {
        enriched: true,
        added,
        filled_where_empty: [...Object.keys(fill), ...(program ? ["program"] : [])],
      };
    },
  }),
  T({
    name: "add_found_prospects",
    description:
      "Add contacts with a published work address that a connector (such as a web scraper) found: school counselors, advisers, a published list. Never people found on a channel, the Web included, and never an address read on a page a person wrote about themselves: they go to shortlist_found_students, for a person to pick, with no address. Give where they were found. Refused until an admin has written, in Settings → Connectors, why the school may contact people it finds; that is kept with each person. An email already on file is skipped and that person is left unchanged; anyone known as found on the Web from the page given as the source is refused; everyone else becomes an Inquiry marked as found, with no phone number. At most 50 a call and 200 a day. Contacts no one and drafts nothing; returns counts only.",
    inputSchema: {
      type: "object",
      properties: {
        source: {
          type: "string",
          maxLength: 200,
          description: "Where they were found: a name, or an https URL.",
        },
        people: {
          type: "array",
          description: "1 to 50 people.",
          items: {
            type: "object",
            properties: {
              name: { type: "string", maxLength: 80 },
              email: { type: "string", maxLength: 254, pattern: EMAIL_PATTERN },
              program: { type: "string", maxLength: 120 },
              school: { type: "string", maxLength: 120 },
              note: { type: "string", maxLength: 500 },
            },
            required: ["name", "email"],
            additionalProperties: false,
          },
        },
      },
      required: ["source", "people"],
      additionalProperties: false,
    },
    annotations: { title: "Add found prospects" },
    handler: async (args, ctx) => {
      const now = ctx.now();
      const source = str(args.source);
      // The admin's, from Settings: an agent reading a scraped page does not decide who may be written to.
      const basis = str(ctx.settings.foundBasis);
      const people = Array.isArray(args.people) ? (args.people as Record<string, unknown>[]) : [];
      if (
        source.length < 3 ||
        source.length > 200 ||
        (/^\w+:/.test(source) && !/^https:\/\/\S+$/.test(source))
      )
        return errorResult(
          "Nothing added. The source is a name or an https URL, 3 to 200 characters.",
        );
      if (!hasBasis(basis))
        return errorResult(
          "Nothing added. An admin must first write, in Settings → Connectors, why the school may contact people it finds, in 10 to 300 characters.",
        );
      if (!people.length || people.length > 50)
        return errorResult("Nothing added. Send 1 to 50 people at a time.");
      // Read before anyone is added: a call may stop at its request limit, never with this unasked.
      const page = pageOf(source);
      const names = people.map((p) => str(p?.name)).filter((n) => n && n.length <= 80);
      const known = page
        ? await knownOnPage(ctx.crm, page, names, now.getTime())
        : new Set<string>();
      const { count } = await ctx.crm.get<Paginated<Person>>("/persons/", {
        metadata__has_key: "found",
        created_at__gte: iso(now.getTime() - DAY),
        page_size: 1,
      });
      let room = Math.max(0, FOUND_PER_DAY - count);
      let added = 0;
      let onFile = 0;
      const refused: Record<string, number> = {};
      const refuse = (why: string) => (refused[why] = (refused[why] ?? 0) + 1);
      const seen = new Set<string>();
      // One school read a call, however many of its people come in.
      const schools = new Map<string, Promise<Organization>>();
      for (const p of people) {
        const name = str(p?.name);
        const email = str(p?.email).toLowerCase();
        const [program, school, note] = [str(p?.program), str(p?.school), str(p?.note)];
        if (!name || name.length > 80) refuse("A name is missing or longer than 80 characters.");
        else if (email.length > 254 || !new RegExp(EMAIL_PATTERN).test(email))
          refuse("The email address is not valid.");
        else if (program.length > 120 || school.length > 120 || note.length > 500)
          refuse("A program, school or note is too long.");
        else if (known.has(webIdOf(page, name)))
          refuse("Found on the Web: they are never written to.");
        else if (seen.has(email) || (await ctx.crm.personByEmail(email))) onFile += 1;
        else if (room <= 0)
          refuse(`The platform's limit of ${FOUND_PER_DAY} found people a day is reached.`);
        else {
          const key = school.toLowerCase();
          if (school && !schools.has(key)) schools.set(key, ctx.crm.schoolNamed(school));
          const person = await ctx.crm.send<Person>("POST", "/persons/", {
            name,
            primary_email: email,
            ...(program && { job_title: program }),
            organization: school ? (await schools.get(key)!).id : null,
            lifecycle_stage: "lead",
            metadata: { found: { source, basis, at: now.toISOString() } },
          });
          if (note)
            await ctx.crm.send("POST", "/activities/", {
              type: "note",
              title: "Note",
              comment: note,
              person: person.id,
              is_done: true,
            });
          room -= 1;
          added += 1;
        }
        seen.add(email);
      }
      return { added, already_on_file: onFile, refused };
    },
  }),
];

export const FINDER_MCP_INFO = {
  name: "iblai-finder",
  title: "ibl.ai/finder",
  version: "0.1.0",
  instructions:
    "Tools over a school's admissions records on the ibl.ai platform: prospects, schools, applications in admissions funnels, activities, tags, landing pages, outreach drafts and students found. Stage and funnel arguments are stable codes from list_funnels. Nothing here deletes, merges, sends or publishes.",
};
