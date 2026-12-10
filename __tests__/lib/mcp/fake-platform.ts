/**
 * An in-memory platform behind a stubbed `fetch` for the tool endpoints' tests: recruit's CRM
 * records (`app=recruit`), the CRM app's own (no `app`), and the platform's settings, answered with
 * the DM's filters, search, order and paging for the parameters the tools send.
 */
import { vi } from "vitest";
import { openPlatform } from "@/lib/mcp/platform";
import { budget } from "@/lib/mcp/budget";
import type { ToolContext } from "@/lib/mcp/tools";

// oxlint-disable-next-line typescript/no-explicit-any
export type Row = Record<string, any>;
export type Sent = {
  method: string;
  path: string;
  query: Record<string, string>;
  body?: Row;
  auth: string | null;
};

const RESOURCES = [
  "persons",
  "organizations",
  "deals",
  "activities",
  "tags",
  "pipelines",
  "lead-sources",
  "web-forms",
  "members",
] as const;
type Resource = (typeof RESOURCES)[number];
const OWNED = new Set<string>(["persons", "organizations", "deals", "activities"]);

export interface Seed extends Partial<Record<Resource, Row[]>> {
  /** Submissions by page slug. */
  submissions?: Record<string, Row[]>;
  /** `apps.recruit` in the platform's metadata. */
  settings?: Row;
  platformName?: string;
  /** What the overview echoes: "recruit", or anything else for a platform that can't keep apps apart. */
  scope?: string;
  /** An answer to send instead of the platform's, for a request this picks. */
  fail?: (s: Sent) => Response | undefined;
  /** When rows made here are created. */
  now?: string;
  /** The key's owner: a record made with no owner gets it, as the DM's `perform_create` does. */
  keyOwner?: number;
}

const SEARCHED = [
  "name",
  "primary_email",
  "job_title",
  "unique_id",
  "title",
  "description",
  "comment",
  "location",
  "slug",
  "code",
];
const ICASE = new Set(["primary_email", "code"]);
const PAGING = new Set([
  "app",
  "page",
  "page_size",
  "ordering",
  "search",
  "start_date",
  "end_date",
]);

export const json = (data: unknown, status = 200) =>
  new Response(data === undefined ? "" : JSON.stringify(data), {
    status,
    headers: { "content-type": "application/json" },
  });

const uuid = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const lower = (v: unknown) => String(v ?? "").toLowerCase();
const stamp = (v: unknown) => (typeof v === "string" ? Date.parse(v) : Number(v));

function matches(row: Row, key: string, value: string): boolean {
  if (key === "metadata__has_key") return value in (row.metadata ?? {});
  if (key === "tags") return (row.tags ?? []).some((t: Row) => String(t.id) === value);
  const [field, op] = key.split("__");
  if (op === "gte") return row[field] != null && stamp(row[field]) >= stamp(value);
  if (op === "lte") return row[field] != null && stamp(row[field]) <= stamp(value);
  if (op === "iexact" || ICASE.has(key)) return lower(row[field]) === lower(value);
  if (key === "name") return lower(row.name).includes(lower(value));
  if (value === "true" || value === "false") return Boolean(row[key]) === (value === "true");
  return String(row[key]) === value;
}

function page(rows: Row[], q: Record<string, string>) {
  let out = rows.filter((r) =>
    Object.entries(q).every(([k, v]) => PAGING.has(k) || matches(r, k, v)),
  );
  if (q.search) {
    const words = lower(q.search)
      .split(/[\s,]+/)
      .filter(Boolean);
    out = out.filter((r) => words.every((w) => SEARCHED.some((f) => lower(r[f]).includes(w))));
  }
  if (q.start_date)
    out = out.filter((r) => {
      const day = String(r.created_at).slice(0, 10);
      return day >= q.start_date && day <= q.end_date;
    });
  if (q.ordering) {
    const desc = q.ordering.startsWith("-");
    const field = q.ordering.replace(/^-/, "");
    out = [...out].sort((a, b) => {
      const [x, y] = [a[field], b[field]];
      if (x == null || y == null) return x == null ? (y == null ? 0 : 1) : -1;
      const c = typeof x === "number" ? x - y : String(x).localeCompare(String(y));
      return desc ? -c : c;
    });
  }
  const size = Number(q.page_size ?? 50);
  const n = Number(q.page ?? 1);
  return {
    count: out.length,
    next_page: out.length > n * size ? n + 1 : null,
    previous_page: n > 1 ? n - 1 : null,
    results: out.slice((n - 1) * size, n * size),
  };
}

/** RFC 7386: objects merge key by key, `null` deletes. */
function mergePatch(target: Row, patch: Row): Row {
  const out = { ...target };
  for (const [k, v] of Object.entries(patch)) {
    if (v === null) delete out[k];
    else if (v && typeof v === "object" && !Array.isArray(v)) out[k] = mergePatch(out[k] ?? {}, v);
    else out[k] = v;
  }
  return out;
}

export interface Fake {
  rows: Record<Resource, Row[]>;
  submissions: Record<string, Row[]>;
  sent: Sent[];
  /** The writes sent, in order. */
  writes: () => Sent[];
  /** What was posted to a resource, in order. */
  posted: (resource: string) => Row[];
}

/** Stubs `fetch` with a platform holding `seed`; every row is recruit's unless it says its `app`. */
export function fakePlatform(seed: Seed = {}): Fake {
  const now = seed.now ?? "2027-03-10T12:00:00.000Z";
  const rows = Object.fromEntries(
    RESOURCES.map((r) => [
      r,
      (seed[r] ?? []).map((row) => (r === "members" ? row : { app: "recruit", tags: [], ...row })),
    ]),
  ) as Record<Resource, Row[]>;
  const submissions = seed.submissions ?? {};
  const sent: Sent[] = [];
  let made = 1000;
  // As the platform reads a deal: open and untouched for its funnel's stale days.
  const stale = (d: Row) => {
    const days = rows.pipelines.find((p) => p.id === d.pipeline)?.rotten_days;
    return (
      d.status === "open" &&
      !!days &&
      (Date.parse(now) - Date.parse(d.updated_at)) / 86_400_000 >= days
    );
  };
  for (const d of rows.deals)
    Object.defineProperty(d, "is_stale", { get: () => stale(d), enumerable: true });
  vi.stubGlobal("fetch", async (url: string, init: RequestInit = {}) => {
    const u = new URL(url);
    const method = init.method ?? "GET";
    const query = Object.fromEntries(u.searchParams);
    const body = typeof init.body === "string" ? (JSON.parse(init.body) as Row) : undefined;
    const auth = new Headers(init.headers).get("Authorization");
    const s: Sent = { method, path: u.pathname, query, ...(body && { body }), auth };
    sent.push(s);
    const failed = seed.fail?.(s);
    if (failed) return failed;
    if (u.pathname.startsWith("/dm/api/core/orgs/"))
      return json({
        platform_key: u.pathname.split("/")[5],
        platform_name: seed.platformName ?? "Northfield University",
        metadata: { apps: { recruit: seed.settings ?? {} } },
      });
    const path = u.pathname.replace(/^\/dm\/api\/crm/, "");
    if (path === "/overview/") return json({ app: seed.scope ?? query.app ?? "", persons: {} });
    const app = query.app ?? "";
    const [resource, id, action] = path.split("/").filter(Boolean) as [Resource, string?, string?];
    const mine = (rows[resource] ?? []).filter((r) => (r.app ?? "") === app);
    const find = (key = "id") => mine.find((r) => String(r[key]) === id);
    if (resource === "members" && method === "GET") {
      const { query: words = "", ...rest } = query;
      const hits = rows.members.filter((m) =>
        lower(`${m.username} ${m.name}`).includes(lower(words)),
      );
      return json(page(hits, rest));
    }
    if (resource === "web-forms" && id && method === "GET") {
      if (action === "submissions") return json(page(submissions[id] ?? [], query));
      const form = find("slug");
      return form ? json(form) : json({ detail: "Not found." }, 404);
    }
    if (resource === "deals" && id === "board") {
      const { limit = "100", ...filters } = query;
      const pipeline = rows.pipelines.find((p) => String(p.id) === query.pipeline);
      const deals = page(mine, { ...filters, page_size: "100000" }).results;
      return json({
        pipeline,
        limit: Number(limit),
        stages: [...(pipeline?.stages ?? [])]
          .sort((a, b) => a.sort_order - b.sort_order)
          .map((stage: Row) => {
            const here = deals.filter((d) => d.stage === stage.id);
            return {
              stage,
              count: here.length,
              has_more: here.length > Number(limit),
              deals: here.slice(0, Number(limit)),
            };
          }),
      });
    }
    if (method === "GET") {
      if (!id) return json(page(mine, query));
      const row = find();
      return row ? json(row) : json({ detail: "Not found." }, 404);
    }
    if (method === "POST" && !id) {
      const numeric = !["persons", "organizations"].includes(resource);
      const row: Row = {
        id: numeric ? ++made : uuid(++made),
        app,
        tags: [],
        metadata: {},
        created_at: now,
        updated_at: now,
        ...body,
      };
      if (resource === "activities" && row.is_done && !row.done_at) row.done_at = now;
      if (seed.keyOwner && OWNED.has(resource) && !row.owner) row.owner = seed.keyOwner;
      rows[resource].push(row);
      return json(row, 201);
    }
    const row = find();
    if (!row) return json({ detail: "Not found." }, 404);
    if (action === "tags") {
      const tag = rows.tags.find((t) => t.id === body?.tag_id);
      if (row.tags.some((t: Row) => t.id === body?.tag_id))
        return json({ detail: "Already tagged." }, 409);
      row.tags = [...row.tags, { id: tag?.id, name: tag?.name, color: tag?.color }];
      return json({ assignment_id: 1, tag }, 201);
    }
    if (action === "metadata") {
      row.metadata = mergePatch(row.metadata ?? {}, body ?? {});
      return json(row);
    }
    if (action === "done") Object.assign(row, { is_done: true, done_at: now });
    else if (action === "won") Object.assign(row, { status: "won" });
    else if (action === "lost")
      Object.assign(row, { status: "lost", lost_reason: body?.lost_reason });
    else if (action === "move-stage") Object.assign(row, { stage: body?.stage_id, status: "open" });
    else Object.assign(row, body, { updated_at: now });
    return json(row);
  });
  const writes = () => sent.filter((c) => c.method !== "GET");
  const posted = (resource: string) =>
    writes()
      .filter((c) => c.method === "POST" && c.path === `/dm/api/crm/${resource}/`)
      .map((c) => c.body ?? {});
  return { rows, submissions, sent, writes, posted };
}

/** The Chief of Staff's context over `fake`, opened as the endpoint opens it; its requests are then forgotten. */
export async function toolContext(
  fake: Fake,
  {
    now = new Date("2027-03-10T12:00:00Z"),
    appUrl = "https://recruit.example.edu",
    limit = 300,
  } = {},
): Promise<ToolContext> {
  const platform = await openPlatform("northfield", "k", budget(limit));
  fake.sent.length = 0;
  return { ...platform, now: () => now, appUrl };
}
