/**
 * The tool endpoints' platform client (research R5), the server's twin of `lib/crm/api.ts`: every
 * request forwards the key the platform presented as `Api-Token <key>`, so the DM authorizes each
 * one, and counts against the call's budget. Opening reads the platform's settings and confirms
 * recruit's scope with that key; nothing is kept once the request is answered.
 */
import { SCOPE_MISSING, isOwnRecords, withApp } from "@/lib/crm/app";
import type {
  LeadSource,
  Organization,
  OrganizationInput,
  Paginated,
  Person,
  Tag,
} from "@/lib/crm/types";
import config from "@/lib/iblai/config";
import { retryThrottled, throttleWaitMs } from "@/lib/iblai/throttle";
import { syncCrmCopy, type CrmCopy } from "@/lib/recruit/crm-app";
import { readRecruitSettings, type RecruitSettings } from "@/lib/recruit/org-settings";
import { pageBranding } from "@/lib/recruit/public-page";
import { settingsUrl, type PublicSettings } from "@/lib/security/policy";
import { budget, type Budget } from "./budget";

/** A refusal from the platform: its status (0 when it could not be reached) and its body. */
export class PlatformError extends Error {
  constructor(
    readonly status: number,
    readonly body: unknown,
  ) {
    super(`Platform request failed (${status})`);
  }
}

type Params = Record<string, string | number | boolean | null | undefined>;
type Host = "persons" | "organizations" | "deals";

export interface Crm {
  /** A read of recruit's records; a reply holding another app's is the scope message. */
  get<T>(path: string, params?: Params): Promise<T>;
  /** A list's pages in the platform's order, `maxPages` at most. */
  all<T>(path: string, params?: Params, maxPages?: number): Promise<T[]>;
  /** A write in recruit's scope. */
  send<T>(method: "POST" | "PATCH", path: string, body?: unknown): Promise<T>;
  /** The person the platform's form would reuse for this email: active or linked, the oldest. */
  personByEmail(email: string): Promise<Person | undefined>;
  /** The school with this name, ignoring case, made when there is none. */
  schoolNamed(name: string, extra?: OrganizationInput): Promise<Organization>;
  /** The tag with this name, ignoring case, made grey when there is none. */
  tagNamed(name: string): Promise<Tag>;
  /** Attaches a tag; one already there (409) is success. */
  tag(host: Host, id: string | number, tagId: number): Promise<void>;
  /** The source with this code, or undefined: the CRM User key cannot make one. */
  source(code: string): Promise<LeadSource | undefined>;
  /** Marks the CRM app's copy of a student found on a channel (`lib/recruit/crm-app.ts`). */
  copy(person: Person): Promise<CrmCopy>;
}

/** What every tool reads first: the platform, its records and recruit's settings. */
export interface Platform {
  org: string;
  crm: Crm;
  settings: RecruitSettings;
  /** The institution's name as its pages show it. */
  institution: string;
  now: () => Date;
}

/** The most `syncCrmCopy` asks: ten pages of its search, the tag read and made, the attach. */
const COPY_REQUESTS = 13;
/** A large page: the budget counts requests, not rows. */
const PAGE = 500;

type Call = <T>(url: string, method?: string, body?: unknown) => Promise<T>;

/** A request to the platform with the key, counted once; a throttled one is asked again, a refusal throws its status and body. */
function caller(key: string, spend: Budget): Call {
  return async <T>(url: string, method = "GET", body?: unknown): Promise<T> => {
    spend.spend();
    const send = async () => {
      const res = await fetch(url, {
        method,
        cache: "no-store",
        headers: {
          Authorization: `Api-Token ${key}`,
          Accept: "application/json",
          ...(body !== undefined && { "Content-Type": "application/json" }),
        },
        ...(body !== undefined && { body: JSON.stringify(body) }),
      });
      return { res, text: await res.text() };
    };
    let answer: Awaited<ReturnType<typeof send>>;
    try {
      answer = await retryThrottled(send, ({ res, text }) =>
        res.status === 429 ? throttleWaitMs(res.headers.get("Retry-After"), text) : undefined,
      );
    } catch {
      throw new PlatformError(0, "the platform could not be reached");
    }
    const { res, text } = answer;
    let data: unknown = null;
    try {
      data = text ? JSON.parse(text) : null;
    } catch {
      data = text;
    }
    if (!res.ok) throw new PlatformError(res.status, data ?? text);
    return data as T;
  };
}

function query(params: Params = {}): string {
  const sp = new URLSearchParams();
  for (const [k, v] of Object.entries(params))
    if (v !== undefined && v !== null && v !== "") sp.set(k, String(v));
  const s = sp.toString();
  return s ? `?${s}` : "";
}

/** Recruit's records on the platform's CRM for one request: `key` is the agent's. */
export function crmClient(key: string, spend: Budget = budget()): Crm {
  const call = caller(key, spend);
  async function crm<T>(path: string, method = "GET", body?: unknown): Promise<T> {
    const data = await call<T>(`${config.dmUrl()}/api/crm${withApp(path)}`, method, body);
    if (!isOwnRecords(path, data)) throw new Error(SCOPE_MISSING);
    return data;
  }
  const client: Crm = {
    get: (path, params) => crm(`${path}${query(params)}`),
    async all<T>(path: string, params: Params = {}, maxPages = 4) {
      const out: T[] = [];
      for (let page = 1, i = 0; i < maxPages; i++) {
        const data = await client.get<Paginated<T>>(path, { page_size: PAGE, ...params, page });
        out.push(...data.results);
        if (!data.next_page) break;
        page = data.next_page;
      }
      return out;
    },
    send: (method, path, body) => crm(path, method, body),
    async personByEmail(email) {
      const { results } = await client.get<Paginated<Person>>("/persons/", {
        primary_email: email.trim(),
        ordering: "created_at",
        page_size: 10,
      });
      return results.find((p) => p.active || Boolean(p.platform_user));
    },
    async schoolNamed(name, extra = {}) {
      const clean = name.trim();
      const { results } = await client.get<Paginated<Organization>>("/organizations/", {
        name__iexact: clean,
        page_size: 5,
      });
      const hit = results.find((o) => o.name.trim().toLowerCase() === clean.toLowerCase());
      return hit ?? client.send<Organization>("POST", "/organizations/", { name: clean, ...extra });
    },
    async tagNamed(name) {
      const clean = name.trim();
      const { results } = await client.get<Paginated<Tag>>("/tags/", {
        name__iexact: clean,
        page_size: 5,
      });
      const hit = results.find((t) => t.name.toLowerCase() === clean.toLowerCase());
      return hit ?? client.send<Tag>("POST", "/tags/", { name: clean, color: "#6b7280" });
    },
    async tag(host, id, tagId) {
      try {
        await client.send("POST", `/${host}/${encodeURIComponent(String(id))}/tags/`, {
          tag_id: tagId,
        });
      } catch (e) {
        if (!(e instanceof PlatformError && e.status === 409)) throw e;
      }
    },
    async source(code) {
      const { results } = await client.get<Paginated<LeadSource>>("/lead-sources/", {
        code,
        page_size: 5,
      });
      return results.find((s) => s.code === code);
    },
    async copy(person) {
      // ponytail: charged at its most; counted request by request once crm-app.ts takes a fetch.
      spend.spend(COPY_REQUESTS);
      return syncCrmCopy(`Api-Token ${key}`, person);
    },
  };
  return client;
}

/**
 * Opens a request's tools: the platform's settings read with the key, and recruit's scope
 * confirmed by the overview's echo, the platform's own refusal (`app_scope_unavailable`) reading
 * the same. The overview's refusal of the key comes first.
 */
export async function openPlatform(org: string, key: string, spend = budget()): Promise<Platform> {
  const crm = crmClient(key, spend);
  const [read, scope] = await Promise.allSettled([
    caller(key, spend)<PublicSettings>(settingsUrl(org)),
    crm.get("/overview/"),
  ]);
  if (scope.status === "rejected") {
    const code = (scope.reason as { body?: { code?: unknown } } | null)?.body?.code;
    throw code === "app_scope_unavailable" ? new Error(SCOPE_MISSING) : scope.reason;
  }
  if (read.status === "rejected") throw read.reason;
  const settings = read.value;
  return {
    org,
    crm,
    settings: readRecruitSettings(settings?.metadata),
    institution: pageBranding(settings, org).name,
    now: () => new Date(),
  };
}
