/**
 * Recruit's sample on the community platform: the demo workspace (`lib/recruit/demo-data.ts`,
 * what `pnpm seed:demo` writes) as the platform returns it — ids, timestamps, names and
 * `app: "recruit"` on every record — with the visitor and three counselors as owners, and
 * enrolled students in each SIS status, which only the sample has. Deterministic; dates sit
 * relative to `now`.
 */
import { CRM_APP } from "@/lib/crm/app";
import type {
  Activity,
  ActivityType,
  CrmMember,
  Deal,
  LeadSource,
  Organization,
  Person,
  Pipeline,
  PipelineStage,
  Tag,
  TagChip,
  WebForm,
  WebFormSubmission,
} from "@/lib/crm/types";
import config from "@/lib/iblai/config";
import {
  ADMISSIONS_FUNNEL,
  ADMISSIONS_SOURCES,
  ADMISSIONS_STAGES,
  applicationTitle,
} from "@/lib/recruit/admissions";
import {
  DEMO_PROSPECTS,
  DEMO_SCHOOLS,
  DEMO_TAGS,
  DEMO_TERM,
  demoApplicationTitle,
  demoLandingPage,
  lifecycleFor,
} from "@/lib/recruit/demo-data";
import { newLandingPage, toWebForm } from "@/lib/recruit/landing-pages";

/** A record as the platform tags it with the app it belongs to. */
export type Scoped<T> = T & { app: string };

/** The visitor, who owns a quarter of the sample. */
export interface SampleVisitor {
  id: number;
  username: string;
  name?: string;
}

export interface Sample {
  members: CrmMember[];
  tags: Scoped<Tag>[];
  sources: Scoped<LeadSource>[];
  pipeline: Scoped<Pipeline>;
  schools: Scoped<Organization>[];
  prospects: Scoped<Person>[];
  applications: Scoped<Deal>[];
  activities: Scoped<Activity>[];
  forms: Scoped<WebForm>[];
  submissions: WebFormSubmission[];
}

const PLATFORM = 1;
const DAY = 86_400_000;
const app = CRM_APP;

const COUNSELORS: CrmMember[] = [
  {
    id: 9102,
    username: "rosa.delgado",
    name: "Rosa Delgado",
    email: "rosa.delgado@example.edu",
    is_admin: false,
  },
  {
    id: 9103,
    username: "ben.achebe",
    name: "Ben Achebe",
    email: "ben.achebe@example.edu",
    is_admin: false,
  },
  {
    id: 9104,
    username: "mira.kapoor",
    name: "Mira Kapoor",
    email: "mira.kapoor@example.edu",
    is_admin: false,
  },
];

/**
 * Enrolled students in each SIS status (spec 003, R15), after the seed's: a seed links no account
 * and sends no invitation, so only the sample has them. `owner` indexes the sample's owners, one
 * each among the active, so the visitor still owns a quarter of the active prospects.
 */
const SIS_STUDENTS: readonly {
  name: string;
  email: string;
  program: string;
  school: number;
  owner: number;
  /** Linked to an account: joining retires the prospect. */
  joined?: boolean;
  /** The invitation on the application: to `email` unless another is named; undated when it was waiting. */
  invited?: { email?: string; waiting?: boolean };
}[] = [
  {
    name: "Grace Mbeki",
    email: "grace.mbeki@example.edu",
    program: "B.S. Chemistry",
    school: 2,
    owner: 0,
  },
  {
    name: "Tomás Herrera",
    email: "tomas.herrera@example.edu",
    program: "B.A. History",
    school: 2,
    owner: 2,
    invited: {},
  },
  {
    name: "Leila Karimi",
    email: "leila.karimi@example.edu",
    program: "B.S. Mathematics",
    school: 1,
    owner: 3,
    invited: { waiting: true },
  },
  {
    name: "Owen Fitzgerald",
    email: "owen.fitzgerald@example.edu",
    program: "B.A. English",
    school: 1,
    owner: 1,
    invited: { email: "owen.fitz@example.com" },
  },
  {
    name: "Zara Ahmed",
    email: "zara.ahmed@example.edu",
    program: "B.S. Physics",
    school: 2,
    owner: 1,
    joined: true,
  },
];

const pad = (n: number, width: number) => String(n).padStart(width, "0");
/** A stable UUID: `kind` 1 prospects, 2 schools, 3 submissions. */
const uuid = (kind: number, n: number) => `7ec0${pad(kind, 4)}-0000-4000-8000-${pad(n, 12)}`;

/** The sample's one landing page, published "Request information", as the seed makes it. */
export function sampleForm(now: Date): Scoped<WebForm> {
  const page = toWebForm(newLandingPage(demoLandingPage(DEMO_TERM), now));
  const made = new Date(now);
  made.setUTCHours(9, 0, 0, 0);
  made.setUTCDate(made.getUTCDate() - 30);
  return {
    id: 1,
    platform: PLATFORM,
    slug: page.slug!,
    name: page.name!,
    is_published: !!page.is_published,
    fields: page.fields!,
    routing: page.routing!,
    metadata: page.metadata!,
    success_title: page.success_title!,
    success_message: page.success_message!,
    app,
    created_at: made.toISOString(),
    updated_at: made.toISOString(),
  };
}

/** The sample's owners: the visitor first, then three counselors. */
export function sampleMembers(visitor: SampleVisitor): CrmMember[] {
  return [
    {
      id: visitor.id,
      username: visitor.username,
      name: visitor.name || visitor.username,
      email: null,
      is_admin: false,
    },
    ...COUNSELORS,
  ];
}

/** The sample for `now`'s day, owned in part by `visitor`. */
export function buildSample(now: Date, visitor: SampleVisitor): Sample {
  const today = new Date(now);
  today.setUTCHours(0, 0, 0, 0);
  const at = (days: number, hour = 9) =>
    new Date(today.getTime() + days * DAY + hour * 3_600_000).toISOString();
  const day = (days: number) => at(days, 0).slice(0, 10);
  const members = sampleMembers(visitor);
  const owner = (i: number) => members[i % members.length].id;
  const stamp = { created_at: at(-120), updated_at: at(-120) };

  const tags: Scoped<Tag>[] = DEMO_TAGS.map(([name, color], i) => ({
    id: i + 1,
    platform: PLATFORM,
    name,
    color,
    app,
    ...stamp,
  }));
  const chips = (names: readonly string[]): TagChip[] =>
    names
      .map((n) => tags.find((t) => t.name === n)!)
      .map((t) => ({ id: t.id, name: t.name, color: t.color ?? "" }));

  const sources: Scoped<LeadSource>[] = ADMISSIONS_SOURCES.map((s, i) => ({
    id: i + 1,
    platform: PLATFORM,
    name: s.name,
    code: s.code,
    app,
    ...stamp,
  }));

  const stages: PipelineStage[] = ADMISSIONS_STAGES.map((s, i) => ({
    id: 21 + i,
    pipeline: 2,
    code: s.code,
    name: s.name,
    probability: s.probability,
    sort_order: i,
    is_won: !!s.is_won,
    is_lost: !!s.is_lost,
    ...stamp,
  }));
  const stageOf = (code: string) => stages.find((s) => s.code === code)!;
  const pipeline: Scoped<Pipeline> = {
    id: 2,
    platform: PLATFORM,
    name: `${ADMISSIONS_FUNNEL.name} ${DEMO_TERM}`,
    code: ADMISSIONS_FUNNEL.code,
    is_default: true,
    rotten_days: ADMISSIONS_FUNNEL.rotten_days,
    stages,
    app,
    ...stamp,
  };

  const schools: Scoped<Organization>[] = DEMO_SCHOOLS.map((s, i) => ({
    id: uuid(2, i + 1),
    platform: PLATFORM,
    name: s.name,
    address: { city: s.city, state: s.state, country: "United States" },
    owner: owner(i),
    tags: [],
    metadata: { school_type: s.type },
    app,
    created_at: at(-110 + i, 10),
    updated_at: at(-60 + i, 10),
  }));

  const prospects: Scoped<Person>[] = DEMO_PROSPECTS.map((p, i) => ({
    id: uuid(1, i + 1),
    platform: PLATFORM,
    name: p.name,
    primary_email: p.email,
    emails: [p.email],
    contact_numbers: [`+1 512 555 01${pad(i, 2)}`],
    job_title: p.program,
    organization: schools[p.school].id,
    organization_name: schools[p.school].name,
    owner: owner(i),
    platform_user: null,
    lifecycle_stage: lifecycleFor(p.stage),
    active: true,
    tags: chips(p.tags),
    metadata: {
      graduation_year: p.grad,
      entry_term: DEMO_TERM,
      entry_type: p.entry ?? "first_year",
      residency: p.residency,
      gpa: Number((3.2 + (i % 8) / 10).toFixed(1)),
    },
    app,
    created_at: at(-40 + 3 * i, 11),
    updated_at: at(-20 + i, 15),
  }));

  const applications: Scoped<Deal>[] = DEMO_PROSPECTS.map((p, i) => {
    const won = p.stage === "enrolled";
    const lost = p.stage === "withdrawn";
    const person = prospects[i];
    const updated = at(-2 - (i % 6), 13);
    // As the platform counts it: open and unchanged for the funnel's whole stale days.
    const idle = Math.floor((now.getTime() - Date.parse(updated)) / DAY);
    const rotten = pipeline.rotten_days ?? 0;
    return {
      id: 301 + i,
      platform: PLATFORM,
      title: demoApplicationTitle(p, DEMO_TERM),
      lead_value: (18000 + (i % 5) * 2500).toFixed(2),
      currency: "USD",
      status: won ? "won" : lost ? "lost" : "open",
      is_stale: !won && !lost && rotten > 0 && idle >= rotten,
      ...(lost ? { lost_reason: "Chose another institution" } : {}),
      expected_close_date: day(20 + i * 5),
      closed_at: won || lost ? at(-3 - i, 16) : null,
      person: person.id,
      person_name: person.name,
      organization: person.organization ?? null,
      organization_name: person.organization_name ?? null,
      pipeline: pipeline.id,
      stage: stageOf(won ? "enrolled" : lost ? "withdrawn" : p.stage).id,
      source: sources[i % sources.length].id,
      owner: person.owner ?? null,
      tags: [],
      metadata: {
        program: p.program,
        term: DEMO_TERM,
        entry_type: p.entry ?? "first_year",
        financial_aid: i % 2 === 0,
      },
      app,
      created_at: person.created_at,
      updated_at: updated,
    };
  });

  // `SIS_KEY` (lib/recruit/sis.ts), spelled out: that file imports the CRM api, which imports this.
  const sisRecord = (email: string, sent?: { at: string; by: CrmMember }) => ({
    sis_invitation: {
      email,
      sent_at: sent?.at ?? null,
      sent_by: sent?.by.id ?? null,
      sent_by_name: sent?.by.name ?? null,
    },
  });
  for (const [k, st] of SIS_STUDENTS.entries()) {
    const i = DEMO_PROSPECTS.length + k;
    const school = schools[st.school];
    const owned = members[st.owner];
    const invited =
      st.invited &&
      sisRecord(
        st.invited.email ?? st.email,
        st.invited.waiting ? undefined : { at: at(-30 + k, 14), by: owned },
      );
    const person: Scoped<Person> = {
      id: uuid(1, i + 1),
      platform: PLATFORM,
      name: st.name,
      primary_email: st.email,
      emails: [st.email],
      contact_numbers: [`+1 512 555 01${pad(i, 2)}`],
      job_title: st.program,
      organization: school.id,
      organization_name: school.name,
      owner: owned.id,
      // Joining links the account and retires the prospect.
      platform_user: st.joined ? 9201 : null,
      lifecycle_stage: lifecycleFor("enrolled"),
      active: !st.joined,
      tags: [],
      metadata: {
        graduation_year: "2027",
        entry_term: DEMO_TERM,
        entry_type: "first_year",
        residency: "in_state",
        gpa: Number((3.2 + (i % 8) / 10).toFixed(1)),
      },
      app,
      created_at: at(-100 + 7 * k, 11),
      updated_at: at(-25 + k, 15),
    };
    prospects.push(person);
    applications.push({
      id: 301 + i,
      platform: PLATFORM,
      title: applicationTitle(st.name, st.program, DEMO_TERM),
      lead_value: (18000 + (i % 5) * 2500).toFixed(2),
      currency: "USD",
      status: "won",
      is_stale: false,
      expected_close_date: day(-40 + k),
      // Over a month back, so this month’s figures stay the seed’s.
      closed_at: at(-40 + k, 16),
      person: person.id,
      person_name: person.name,
      organization: school.id,
      organization_name: school.name,
      pipeline: pipeline.id,
      stage: stageOf("enrolled").id,
      source: sources[(i + 1) % sources.length].id,
      owner: owned.id,
      tags: [],
      metadata: {
        program: st.program,
        term: DEMO_TERM,
        entry_type: "first_year",
        financial_aid: i % 2 === 0,
        ...invited,
      },
      app,
      created_at: person.created_at,
      updated_at: at(-24 + k, 13),
    });
  }

  const activity = (
    id: number,
    i: number,
    type: ActivityType,
    title: string,
    offset: number,
    done: boolean,
  ): Scoped<Activity> => ({
    id,
    platform: PLATFORM,
    title,
    type,
    ...(type === "lunch" ? { location: "Campus café" } : {}),
    comment: "",
    schedule_from: at(offset, 10 + (i % 6)),
    schedule_to: at(offset, 11 + (i % 6)),
    is_done: done,
    done_at: done ? at(offset, 11 + (i % 6)) : null,
    deal: applications[i].id,
    person: prospects[i].id,
    owner: prospects[i].owner ?? null,
    reminder_at: null,
    reminder_sent: false,
    app,
    created_at: at(Math.min(offset, 0) - 1),
    updated_at: at(done ? offset : Math.min(offset, 0) - 1),
  });
  const activities: Scoped<Activity>[] = [
    ...DEMO_PROSPECTS.map((_, i) =>
      activity(
        401 + i,
        i,
        i % 3 === 0 ? "call" : i % 3 === 1 ? "email" : "lunch",
        i % 3 === 2 ? "Campus tour" : "Intro conversation",
        -14 + i,
        true,
      ),
    ),
    ...DEMO_PROSPECTS.flatMap((p, i) =>
      i % 2 === 0
        ? [
            activity(
              431 + i,
              i,
              "task",
              `Follow up with ${p.name.split(" ")[0]} about ${p.program.replace(/^B\.[A-Z.]+\s/, "")}`,
              i - 4,
              false,
            ),
          ]
        : [],
    ),
  ];

  // The page's sign-ups: the prospects who came in through it, newest first.
  const form = sampleForm(now);
  const submissions: WebFormSubmission[] = DEMO_PROSPECTS.flatMap((p, i) =>
    p.tags.includes("Web inquiry")
      ? [
          {
            id: uuid(3, i + 1),
            person: prospects[i].id,
            deal: applications[i].id,
            answers: { first_name: p.name.split(" ")[0], email: p.email, program: p.program },
            utm: { utm_source: "search", utm_campaign: "fall-open-house" },
            page_url: `/p/${config.mainTenantKey()}/${form.slug}`,
            created_at: prospects[i].created_at,
          },
        ]
      : [],
  ).reverse();

  return {
    members,
    tags,
    sources,
    pipeline,
    schools,
    prospects,
    applications,
    activities,
    forms: [form],
    submissions,
  };
}
