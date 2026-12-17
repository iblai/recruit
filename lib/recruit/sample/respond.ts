/**
 * The sample's answers to recruit's CRM reads (`lib/crm/api.ts` routes here on the community
 * platform): the request in, the response body out — or `NOT_FOUND` for an unknown record or
 * route, or `undefined` for anything that is not a read, which the seam turns into the upgrade
 * dialog. Filters, search, ordering and paging follow the platform's list parameters.
 */
import { CRM_APP } from "@/lib/crm/app";
import type { Deal, Paginated, PipelineStage, PublicWebForm } from "@/lib/crm/types";
import { DEMO_INSTITUTION } from "@/lib/recruit/demo-data";
import {
  buildSample,
  sampleForm,
  type Sample,
  type SampleVisitor,
} from "@/lib/recruit/sample/data";
import type { PublicSettings } from "@/lib/security/policy";

export const NOT_FOUND = Symbol("sample-not-found");

type Params = Record<string, unknown> | undefined;
type Row = Record<string, unknown>;

let cached: { key: string; sample: Sample } | null = null;

/** The day's sample for the visitor, built once per day. */
export function sampleOf(now: Date, visitor: SampleVisitor): Sample {
  const key = `${now.toISOString().slice(0, 10)}|${visitor.id}|${visitor.username}|${visitor.name ?? ""}`;
  if (cached?.key !== key) cached = { key, sample: buildSample(now, visitor) };
  return cached.sample;
}

const str = (v: unknown) => (v === undefined || v === null ? "" : String(v));
const has = (params: Params, name: string) => params?.[name] !== undefined && params[name] !== "";

function paginate<T>(rows: T[], params: Params): Paginated<T> {
  const size = Math.max(1, Number(params?.page_size) || 20);
  const page = Math.max(1, Number(params?.page) || 1);
  return {
    count: rows.length,
    next_page: page * size < rows.length ? page + 1 : null,
    previous_page: page > 1 ? page - 1 : null,
    results: rows.slice((page - 1) * size, page * size),
  };
}

function order<T>(rows: T[], ordering: unknown, fallback: string): T[] {
  const key = str(ordering) || fallback;
  const desc = key.startsWith("-");
  const field = desc ? key.slice(1) : key;
  return [...rows].sort((a, b) => {
    const cmp = str((a as Row)[field]).localeCompare(str((b as Row)[field]), "en", {
      numeric: true,
    });
    return desc ? -cmp : cmp;
  });
}

interface Spec {
  equal: string[];
  ranges: string[];
  search: (row: Row) => string;
  name?: boolean;
}

function filter(rows: Row[], params: Params, spec: Spec): Row[] {
  const terms = str(params?.search).toLowerCase().split(/\s+/).filter(Boolean);
  return rows.filter((row) => {
    for (const field of spec.equal) {
      if (has(params, field) && str(row[field]) !== str(params?.[field])) return false;
    }
    for (const field of spec.ranges) {
      const value = str(row[field]);
      const gte = str(params?.[`${field}__gte`]);
      const lte = str(params?.[`${field}__lte`]);
      if (gte && (!value || value.slice(0, gte.length) < gte)) return false;
      if (lte && (!value || value.slice(0, lte.length) > lte)) return false;
    }
    if (
      has(params, "metadata__has_key") &&
      !(str(params?.metadata__has_key) in ((row.metadata as Row | undefined) ?? {}))
    )
      return false;
    if (has(params, "tags")) {
      const wanted = str(params?.tags).split(",");
      const chips = (row.tags as { id: number; name: string }[] | undefined) ?? [];
      if (
        !wanted.every((w) =>
          chips.some((c) => str(c.id) === w || c.name.toLowerCase() === w.toLowerCase()),
        )
      )
        return false;
    }
    if (
      spec.name &&
      has(params, "name") &&
      !str(row.name).toLowerCase().includes(str(params?.name).toLowerCase())
    ) {
      return false;
    }
    if (
      has(params, "name__iexact") &&
      str(row.name).toLowerCase() !== str(params?.name__iexact).toLowerCase()
    )
      return false;
    const haystack = terms.length ? spec.search(row).toLowerCase() : "";
    return terms.every((t) => haystack.includes(t));
  });
}

const list = (rows: Row[], params: Params, spec: Spec, fallback: string) =>
  paginate(order(filter(rows, params, spec), params?.ordering, fallback), params);

const SPECS = {
  // The platform searches a prospect's name, email, program and external id.
  persons: {
    equal: ["lifecycle_stage", "active", "owner", "organization"],
    ranges: ["created_at"],
    search: (r: Row) =>
      `${str(r.name)} ${str(r.primary_email)} ${str(r.job_title)} ${str(r.unique_id)}`,
  },
  // The platform searches a school by its name only.
  organizations: {
    equal: ["owner"],
    ranges: ["created_at"],
    search: (r: Row) => str(r.name),
    name: true,
  },
  // The platform searches an application's title and description.
  deals: {
    equal: ["status", "pipeline", "stage", "owner", "source", "person", "organization"],
    ranges: ["expected_close_date", "created_at"],
    search: (r: Row) => `${str(r.title)} ${str(r.description)}`,
  },
  activities: {
    equal: ["type", "is_done", "owner", "deal", "person", "organization"],
    ranges: ["schedule_from"],
    search: (r: Row) => `${str(r.title)} ${str(r.comment)} ${str(r.location)}`,
  },
  tags: { equal: [], ranges: ["created_at"], search: (r: Row) => str(r.name), name: true },
  pipelines: {
    equal: ["code", "is_default"],
    ranges: [],
    search: (r: Row) => `${str(r.name)} ${str(r.code)}`,
    name: true,
  },
  sources: { equal: ["code"], ranges: [], search: (r: Row) => `${str(r.name)} ${str(r.code)}` },
  // `/members/?query=` matches a username or a name.
  members: { equal: [], ranges: [], search: (r: Row) => `${str(r.username)} ${str(r.name)}` },
  // The platform searches a landing page's name and address.
  forms: { equal: [], ranges: ["created_at"], search: (r: Row) => `${str(r.name)} ${str(r.slug)}` },
} satisfies Record<string, Spec>;

const money = (n: number) => n.toFixed(2);
const valueOf = (d: Deal) => Number(d.lead_value ?? 0);

function stageTotals(stage: PipelineStage, deals: Deal[]) {
  const total = deals.reduce((n, d) => n + valueOf(d), 0);
  return {
    stage,
    count: deals.length,
    total_value: money(total),
    weighted_value: money((total * (stage.probability ?? 0)) / 100),
  };
}

function overview(s: Sample, params: Params, now: Date) {
  const deals = has(params, "pipeline")
    ? s.applications.filter((d) => str(d.pipeline) === str(params?.pipeline))
    : s.applications;
  const open = deals.filter((d) => d.status === "open");
  const stageOf = (d: Deal) => s.pipeline.stages.find((st) => st.id === d.stage)!;
  const month = (iso: string) => iso.slice(0, 7);
  const closedIn = (status: Deal["status"], key: string) =>
    deals.filter((d) => d.status === status && d.closed_at && month(d.closed_at) === key);
  const sum = (ds: Deal[]) => money(ds.reduce((n, d) => n + valueOf(d), 0));
  const thisMonth = month(now.toISOString());
  const months = Array.from({ length: 6 }, (_, i) =>
    new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - (5 - i), 1))
      .toISOString()
      .slice(0, 7),
  );
  const today = now.toISOString().slice(0, 10);
  const pending = s.activities.filter((a) => !a.is_done);
  return {
    app: CRM_APP,
    persons: { count: s.prospects.length },
    organizations: { count: s.schools.length },
    deals: {
      pipeline: s.pipeline,
      currency: "USD",
      open_count: open.length,
      pipeline_value: sum(open),
      weighted_value: money(
        open.reduce((n, d) => n + (valueOf(d) * (stageOf(d).probability ?? 0)) / 100, 0),
      ),
      won_this_month_count: closedIn("won", thisMonth).length,
      won_this_month_value: sum(closedIn("won", thisMonth)),
      lost_this_month_count: closedIn("lost", thisMonth).length,
      lost_this_month_value: sum(closedIn("lost", thisMonth)),
      // Open applications only, as the platform counts them.
      by_stage: s.pipeline.stages.map((stage) =>
        stageTotals(
          stage,
          open.filter((d) => d.stage === stage.id),
        ),
      ),
      won_lost_by_month: months.map((key) => ({
        month: key,
        won_count: closedIn("won", key).length,
        won_value: sum(closedIn("won", key)),
        lost_count: closedIn("lost", key).length,
        lost_value: sum(closedIn("lost", key)),
      })),
    },
    activities: {
      open_count: pending.length,
      due_today: pending.filter((a) => str(a.schedule_from).slice(0, 10) === today).length,
      // Anything open that should have started by now, earlier today included.
      overdue: pending.filter((a) => a.schedule_from && a.schedule_from < now.toISOString()).length,
    },
  };
}

/** `/deals/board/`: the list filters, the default funnel unless named, `limit` cards a stage. */
function board(s: Sample, params: Params) {
  const { pipeline, limit: asked, stage: _stage, ordering: _ordering, ...filters } = params ?? {};
  if (has(params, "pipeline") && Number(pipeline) !== s.pipeline.id) return NOT_FOUND;
  const limit = Math.min(200, Math.max(1, Number(asked) || 100));
  const deals = filter(
    s.applications as unknown as Row[],
    filters,
    SPECS.deals,
  ) as unknown as Deal[];
  return {
    pipeline: s.pipeline,
    limit,
    stages: s.pipeline.stages.map((stage) => {
      const inStage = order(
        deals.filter((d) => d.stage === stage.id),
        "-created_at",
        "-created_at",
      );
      return {
        ...stageTotals(stage, inStage),
        has_more: inStage.length > limit,
        deals: inStage.slice(0, limit),
      };
    }),
  };
}

function search(s: Sample, params: Params) {
  const q = str(params?.q).trim().toLowerCase();
  const limit = Math.max(1, Number(params?.limit) || 5);
  const hit = (...fields: unknown[]) => fields.some((f) => str(f).toLowerCase().includes(q));
  return {
    q: str(params?.q),
    // Active prospects by name, email or program, as the platform orders them.
    persons: order(
      s.prospects.filter((p) => p.active && hit(p.name, p.primary_email, p.job_title)),
      "name",
      "name",
    )
      .slice(0, limit)
      .map(({ id, name, primary_email, job_title, organization, lifecycle_stage, app }) => ({
        id,
        name,
        primary_email,
        job_title,
        organization,
        lifecycle_stage,
        app,
      })),
    organizations: s.schools
      .filter((o) => hit(o.name))
      .slice(0, limit)
      .map(({ id, name, app }) => ({ id, name, app })),
    deals: s.applications
      .filter((d) => hit(d.title))
      .slice(0, limit)
      .map(
        ({
          id,
          title,
          status,
          lead_value,
          currency,
          person,
          organization,
          pipeline,
          stage,
          app,
        }) => ({
          id,
          title,
          status,
          lead_value,
          currency,
          person,
          organization,
          pipeline,
          stage,
          app,
        }),
      ),
  };
}

const found = <T>(row: T | undefined): T | typeof NOT_FOUND => row ?? NOT_FOUND;

/** The sample's answer to a slice request (see the module comment). */
export function sampleResponse(
  method: string,
  url: string,
  params: Params,
  { now, visitor }: { now: Date; visitor: SampleVisitor },
): unknown {
  if (method.toUpperCase() !== "GET") return undefined;
  const s = sampleOf(now, visitor);
  const path = url.split("?")[0];
  const rows = <T>(r: T[]) => r as unknown as Row[];
  let m: RegExpMatchArray | null;

  if (path === "/persons/") return list(rows(s.prospects), params, SPECS.persons, "-created_at");
  if ((m = path.match(/^\/persons\/([^/]+)\/$/)))
    return found(s.prospects.find((p) => p.id === m![1]));
  if (path === "/organizations/") return list(rows(s.schools), params, SPECS.organizations, "name");
  if ((m = path.match(/^\/organizations\/([^/]+)\/$/)))
    return found(s.schools.find((o) => o.id === m![1]));
  if (path === "/pipelines/") return list(rows([s.pipeline]), params, SPECS.pipelines, "name");
  if ((m = path.match(/^\/pipelines\/(\d+)\/stages\/$/))) {
    return Number(m[1]) === s.pipeline.id ? paginate(s.pipeline.stages, params) : NOT_FOUND;
  }
  if ((m = path.match(/^\/pipelines\/(\d+)\/$/)))
    return Number(m[1]) === s.pipeline.id ? s.pipeline : NOT_FOUND;
  if (path === "/lead-sources/") return list(rows(s.sources), params, SPECS.sources, "name");
  if ((m = path.match(/^\/lead-sources\/(\d+)\/$/)))
    return found(s.sources.find((src) => src.id === Number(m![1])));
  if (path === "/deals/") return list(rows(s.applications), params, SPECS.deals, "-created_at");
  if (path === "/deals/board/") return board(s, params);
  if ((m = path.match(/^\/deals\/(\d+)\/$/)))
    return found(s.applications.find((d) => d.id === Number(m![1])));
  if (path === "/activities/")
    return list(rows(s.activities), params, SPECS.activities, "-created_at");
  if ((m = path.match(/^\/activities\/(\d+)\/$/)))
    return found(s.activities.find((a) => a.id === Number(m![1])));
  if (path === "/tags/") return list(rows(s.tags), params, SPECS.tags, "name");
  if (path === "/search/") return search(s, params);
  if (path === "/overview/") return overview(s, params, now);
  if (path === "/members/")
    return paginate(filter(rows(s.members), { search: params?.query }, SPECS.members), params);
  if (path === "/web-forms/") return list(rows(s.forms), params, SPECS.forms, "name");
  if ((m = path.match(/^\/web-forms\/([^/]+)\/submissions\/$/)))
    return s.forms.some((f) => f.slug === decodeURIComponent(m![1]))
      ? paginate(s.submissions, params)
      : NOT_FOUND;
  if ((m = path.match(/^\/web-forms\/([^/]+)\/$/)))
    return found(s.forms.find((f) => f.slug === decodeURIComponent(m![1])));
  return NOT_FOUND;
}

/** The community platform's public read of a page: a published one only, as the platform serves it. */
export function samplePublicForm(slug: string, now: Date): PublicWebForm | typeof NOT_FOUND {
  const form = sampleForm(now);
  if (form.slug !== slug || !form.is_published) return NOT_FOUND;
  return {
    app: form.app,
    slug: form.slug,
    name: form.name,
    metadata: form.metadata,
    fields: form.fields.map(({ key, label, type, required, placeholder, help, options }) => ({
      key,
      label,
      type,
      required,
      placeholder,
      help,
      options,
    })),
    success_title: form.success_title,
    success_message: form.success_message,
  };
}

/** The community platform's public settings: the sample's, never its real ones (smp-15). */
export const samplePublicSettings = (platform: string): PublicSettings => ({
  platform_key: platform,
  platform_name: DEMO_INSTITUTION,
  metadata: { apps: { recruit: { institutionName: DEMO_INSTITUTION } } },
});
