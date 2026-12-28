import fs from "node:fs";
import path from "node:path";
import { expect, type Page } from "@playwright/test";
import type { Activity, Paginated, Person } from "../../lib/crm/types";
import { TOOLS_POLICY } from "../../lib/finder/agent-setup";
import { readFinderSettings, type FinderSettings } from "../../lib/finder/org-settings";
import { pageBranding } from "../../lib/finder/public-page";
import type { PublicSettings } from "../../lib/security/policy";
import type { Crm } from "./crm";
import { APP_HOST, APP_URL, home, visit } from "./session";

/**
 * The agents' side of the journeys: the platform's routes beyond the CRM as the admin's session
 * reaches them, keys minted the way setup mints the tools' key, finder's tool endpoints called as
 * the platform calls them, and the drafts and handoffs Needs you lists. No token or key is printed.
 */

const enc = encodeURIComponent;
const rows = <T>(page: { results?: T[] } | T[] | null | undefined): T[] =>
  Array.isArray(page) ? page : (page?.results ?? []);

/** finder's settings on the platform, as the public side reads them. */
export async function settingsOf(crm: Crm): Promise<FinderSettings> {
  return readFinderSettings((await crm.publicSettings()).metadata);
}

/** The institution's name as finder's pages and lines show it. */
export async function institutionOf(crm: Crm, platform: string): Promise<string> {
  return pageBranding((await crm.publicSettings()) as PublicSettings, platform).name;
}

/** Writes `patch` into finder's settings; answers what puts those keys back as they were. */
export async function change(crm: Crm, patch: Record<string, unknown>) {
  const before = (await settingsOf(crm)) as Record<string, unknown>;
  await crm.settings(patch);
  return () =>
    crm.settings(Object.fromEntries(Object.keys(patch).map((k) => [k, before[k] ?? null])));
}

/** Settings where Approve and send gets past its first checks: a zone, a window open all day, a sending agent and its connector. */
export const SENDING = {
  timeZone: "UTC",
  sendWindow: { start: "00:00", end: "23:59" },
  outboxAgentId: "e2e-outbox-stand-in-0000",
  mailConnector: { id: 1, name: "E2E Mail" },
};

/** finder's settings read by the page: `edit` changes what the SDK's metadata read answers, and the platform keeps its own. */
export async function seeSettings(page: Page, edit: (finder: Record<string, unknown>) => void) {
  await page.route(/\/api\/core\/orgs\/[^/]+\/metadata\/(\?|$)/, async (route) => {
    if (route.request().method() !== "GET") return route.continue();
    const response = await route.fetch();
    const json = (await response.json()) as { metadata?: { apps?: { finder?: object } } };
    const apps = ((json.metadata ??= {}).apps ??= {});
    const finder = { ...apps.finder } as Record<string, unknown>;
    edit(finder);
    apps.finder = finder;
    await route.fulfill({ response, json });
  });
}

/** A platform with no Chief of Staff, as the page reads it. */
export const withoutChief = (page: Page) =>
  seeSettings(page, (finder) => {
    for (const key of ["agentId", "mcpServerId", "setupCompletedAt", "toolsAccess"])
      delete finder[key];
  });

/** The platform's routes beyond the CRM, as the admin's page reaches them (lib/iblai/platform.ts). */
export async function platformOf(page: Page, platform: string) {
  const asked = page.waitForRequest((r) => r.url().includes("/api/crm/"), { timeout: 60_000 });
  await page.goto(`${APP_HOST}${home(platform)}/tags`);
  const dm = (await asked).url().split("/api/crm/")[0];
  const { token, username } = await page.evaluate(() => ({
    token: localStorage.getItem("dm_token") ?? "",
    username: String(
      (JSON.parse(localStorage.getItem("userData") ?? "{}") as { user_nicename?: string })
        .user_nicename ?? "",
    ),
  }));
  const as = `/api/ai-mentor/orgs/${enc(platform)}/users/${enc(username)}`;
  const tokens = "/api/core/platform/api-tokens/";

  /** One call with the admin's session, or with `key` as `Api-Token`; a refusal names its status only. */
  async function call<T = Record<string, unknown>>(
    method: string,
    route: string,
    data?: unknown,
    key?: string,
  ): Promise<T> {
    const response = await page.request.fetch(`${dm}${route}`, {
      method,
      data,
      headers: { Authorization: key ? `Api-Token ${key}` : `Token ${token}` },
    });
    if (!response.ok())
      throw new Error(`${method} ${route.split("?")[0]} → HTTP ${response.status()}`);
    return (
      response.status() === 204 ? undefined : await response.json().catch(() => undefined)
    ) as T;
  }

  /** Revokes the key named `name`; none there is fine. */
  async function dropKey(name: string) {
    const response = await page.request.delete(
      `${dm}${tokens}${enc(name)}?platform_key=${enc(platform)}`,
      {
        headers: { Authorization: `Token ${token}` },
      },
    );
    if (!response.ok() && response.status() !== 404)
      throw new Error(`DELETE ${tokens}${name} → HTTP ${response.status()}`);
  }

  /**
   * A key named `name`, minted as lib/finder/agent-setup.ts#mintKey mints the tools' key: limited
   * to the CRM User policy where the platform limits keys by role, else the admin's own unless
   * `ownerFallback` is false.
   */
  async function mintKey(name: string, { ownerFallback = true } = {}) {
    await dropKey(name);
    type Policy = { id: number; name: string };
    const policies = await call<{ results?: Policy[] } | Policy[]>(
      "GET",
      `/api/core/rbac/policies/?name=${enc(TOOLS_POLICY)}&include_users=false&include_groups=false`,
    ).catch(() => []);
    // `?name=` matches substrings.
    const policy = rows(policies).find((p) => p.name === TOOLS_POLICY);
    if (policy) {
      const scoped = await call<{ key?: string }>("POST", tokens, {
        name,
        platform_key: platform,
        mode: "token_policies",
        policies_to_add: [policy.id],
      }).catch(() => null);
      if (scoped?.key) {
        const works = await page.request.get(`${dm}/api/crm/pipelines/?page_size=1&app=finder`, {
          headers: { Authorization: `Api-Token ${scoped.key}` },
        });
        if (works.ok()) return { key: scoped.key, access: "crm-user" as const };
        await dropKey(name);
      }
    }
    if (!ownerFallback)
      throw new Error(`The platform limits no key named ${name} to ${TOOLS_POLICY}`);
    const owner = await call<{ key?: string }>("POST", tokens, { name, platform_key: platform });
    if (!owner?.key) throw new Error(`The platform returned no key for ${name}`);
    return { key: owner.key, access: "owner" as const };
  }

  type Server = { id: number; name?: string; url?: string; platform_key?: string };
  type Task = { id: number; title?: string; task?: { crontab?: Record<string, string> } };

  return {
    dm,
    username,
    call,
    mintKey,
    dropKey,
    /** The api-tokens the platform holds, by name only. */
    keyNames: async () =>
      rows(
        await call<{ results?: { name: string }[] }>(
          "GET",
          `${tokens}?platform_key=${enc(platform)}`,
        ),
      ).map((t) => t.name),
    /** An agent's settings on the platform. */
    agent: (id: string) =>
      call<Record<string, unknown>>("GET", `${as}/mentors/${enc(id)}/settings/`),
    putAgent: (id: string, body: Record<string, unknown>) =>
      call("PUT", `${as}/mentors/${enc(id)}/settings/`, body),
    /** A new conversation with an agent, as a chat opens one. */
    session: async (agent: string) =>
      (await call<{ session_id: string }>("POST", `${as}/sessions/`, { mentor: agent })).session_id,
    /** The prompts the platform offers with an agent. */
    prompts: async (agent: string) =>
      rows(
        await call<{ results?: { prompt: string }[] }>(
          "GET",
          `/api/search/orgs/${enc(platform)}/users/${enc(username)}/prompts/?mentor=${enc(agent)}&limit=50`,
        ),
      ).map((p) => p.prompt),
    /** The platform's connectors. */
    servers: async () =>
      rows(
        await call<{ results?: Server[] }>(
          "GET",
          `${as}/mcp-servers/?registry=false&page_size=100`,
        ),
      ),
    /** An agent's scheduled tasks, by title. */
    tasks: async (agent: string, title?: string) =>
      rows(
        await call<{ results?: Task[] }>(
          "GET",
          `${as}/periodic-agents/?mentor_id=${enc(agent)}${title ? `&title=${enc(title)}` : ""}&page_size=50`,
        ),
      ).filter((t) => !title || t.title === title),
    addTask: (body: Record<string, unknown>) => call<Task>("POST", `${as}/periodic-agents/`, body),
    dropTask: (id: number) => call("DELETE", `${as}/periodic-agents/${id}/`),
  };
}

export type Platform = Awaited<ReturnType<typeof platformOf>>;

/** The Chief of Staff's id: the one set up, else set up now through Settings → Chief of Staff, as an admin does. */
export async function chiefOf(page: Page, crm: Crm, platform: string): Promise<string> {
  const saved = (await settingsOf(crm)).agentId;
  if (saved) return saved;
  await page.goto(`${APP_HOST}${home(platform)}/settings?tab=agent`);
  await page.getByRole("button", { name: "Set up the Chief of Staff", exact: true }).click();
  await expect(
    page.locator("[data-sonner-toast]").filter({ hasText: "Chief of Staff created" }),
  ).toBeVisible({ timeout: 180_000 });
  const made = (await settingsOf(crm)).agentId;
  if (!made) throw new Error("Setup saved no Chief of Staff");
  return made;
}

/** What a tool answered: its text, the object it carries, and whether it is a refusal. */
export interface Answer<T> {
  text: string;
  data: T;
  isError: boolean;
}

/** finder's tool endpoint as the platform calls it: JSON-RPC over POST, with the agent's key as the bearer. */
export function endpointOf(page: Page, platform: string, agent: "chief" | "finder" = "chief") {
  const url = `${APP_HOST}/api/mcp/${enc(platform)}${agent === "finder" ? "/finder" : ""}`;
  let id = 0;
  /** One request to the endpoint; `key` null sends no bearer. */
  const send = (key: string | null, body?: unknown, method = "POST") =>
    page.request.fetch(url, {
      method,
      headers: {
        "Content-Type": "application/json",
        ...(key ? { Authorization: `Bearer ${key}` } : {}),
      },
      ...(body === undefined ? {} : { data: body }),
    });
  const message = (method: string, params?: Record<string, unknown>) => ({
    jsonrpc: "2.0",
    id: ++id,
    method,
    ...(params && { params }),
  });

  return {
    url,
    send,
    message,
    /** One tool call; a JSON-RPC error throws, a tool's refusal answers `isError`. */
    async call<T = Record<string, unknown>>(
      key: string,
      name: string,
      args: Record<string, unknown> = {},
    ): Promise<Answer<T>> {
      const response = await send(key, message("tools/call", { name, arguments: args }));
      expect(response.status(), `tools/call ${name}`).toBe(200);
      const { result, error } = (await response.json()) as {
        result?: { content?: { text: string }[]; structuredContent?: T; isError?: boolean };
        error?: { message: string };
      };
      if (error || !result) throw new Error(`tools/call ${name}: ${error?.message}`);
      const text = result.content?.[0]?.text ?? "";
      let data = result.structuredContent;
      if (data === undefined)
        try {
          data = JSON.parse(text) as T;
        } catch {
          data = {} as T;
        }
      return { text, data, isError: !!result.isError };
    },
    /** The tools the endpoint lists for this key. */
    async list(key: string) {
      const response = await send(key, message("tools/list"));
      expect(response.status(), "tools/list").toBe(200);
      return (
        (await response.json()) as {
          result: { tools: { name: string; annotations?: { readOnlyHint?: boolean } }[] };
        }
      ).result.tools;
    },
  };
}

/** A prospect as staff record one: `consent` is email consent, `found` where the school found them. */
export async function prospectOf(
  crm: Crm,
  name: string,
  {
    email,
    consent,
    phone,
    texts,
    optedOut,
    found,
    owner,
    program,
  }: {
    email?: string;
    consent?: boolean;
    phone?: string;
    texts?: boolean;
    optedOut?: boolean;
    found?: Record<string, unknown>;
    owner?: number | null;
    program?: string;
  } = {},
) {
  const metadata: Record<string, unknown> = {
    ...(consent !== undefined && { email_consent: consent, email_consent_by: String(crm.userId) }),
    ...(texts !== undefined && { sms_consent: texts }),
    ...(optedOut && { opted_out: true, opted_out_at: new Date().toISOString() }),
    ...(found && { found: { at: new Date().toISOString(), ...found } }),
  };
  return crm.call<Person>("POST", "/persons/", {
    name,
    ...(email && { primary_email: email }),
    ...(phone && { contact_numbers: [phone] }),
    ...(program && { job_title: program }),
    ...(owner !== undefined && { owner }),
    metadata,
  });
}

/** A draft waiting under Needs you, filed as queue_message files one, by staff unless `by` says otherwise. */
export function draftOf(
  crm: Crm,
  person: Person,
  {
    title,
    body = "E2E: a short message with one next step.",
    channel = "email",
    owner = crm.userId,
    done = false,
    ...followUp
  }: {
    title: string;
    body?: string;
    channel?: "email" | "text" | "dm";
    owner?: number | null;
    done?: boolean;
  } & Record<string, unknown>,
) {
  return crm.call<Activity>("POST", "/activities/", {
    type: channel === "email" ? "email" : "task",
    title,
    comment: body,
    person: person.id,
    owner,
    is_done: done,
    metadata: { follow_up: { channel, kind: "reply", by: "E2E Staff", ...followUp } },
  });
}

/** Removes every activity and application on these prospects, whatever their titles, so the sweep can remove the prospects. */
export async function clearRecords(crm: Crm, people: (string | undefined | null)[]) {
  for (const person of people) {
    if (!person) continue;
    for (const kind of ["activities", "deals"] as const)
      for (let round = 0; round < 10; round++) {
        const { results } = await crm.call<Paginated<{ id: number }>>(
          "GET",
          `/${kind}/?person=${enc(person)}&page_size=100`,
        );
        if (!results.length) break;
        for (const row of results) await crm.call("DELETE", `/${kind}/${row.id}/`);
      }
  }
}

/** What a stand-in was asked in this run, as it recorded it (e2e/stand-ins/server.mjs). */
export function recorded<T>(standIn: "apify" | "firecrawl" | "mail"): T[] {
  const log = path.resolve(__dirname, `../../test-results/stand-ins/${standIn}.jsonl`);
  if (!fs.existsSync(log)) return [];
  return fs
    .readFileSync(log, "utf8")
    .split("\n")
    .filter(Boolean)
    .map((line) => JSON.parse(line) as T);
}

/** What the mail stand-in was asked to send in this run. */
export const mailSent = () => recorded<{ to: string; subject: string; body: string }>("mail");

/**
 * Sets Finder up while its tool endpoint can't be reached, as at an address the platform can't
 * call (rec-16, rec-23, prm-06); answers the agent, the school's name and what puts the settings back.
 */
export async function toolless(page: Page, crm: Crm, platform: string, institution: string) {
  const restore = await change(crm, {
    studentAgentId: null,
    studentMcpServerId: null,
    studentSetupCompletedAt: null,
    studentVoice: null,
    institutionName: null,
  });
  try {
    const endpoint = `${APP_URL}/api/mcp/`.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    await page.route(new RegExp(`^${endpoint}`), (route) => route.abort());
    await visit(page, `${APP_HOST}${home(platform)}/finder`);
    const card = page.locator("#main-content").getByRole("region", { name: "Set up Finder" });
    await card.getByLabel("Name of the school").fill(institution);
    await card.getByRole("button", { name: "Set up Finder", exact: true }).click();
    await expect(
      page.locator("[data-sonner-toast]").filter({ hasText: "Finder is set up" }),
    ).toBeVisible({ timeout: 180_000 });
    const agentId = (await settingsOf(crm)).studentAgentId;
    if (!agentId) throw new Error("Setup saved no Finder");
    return { agentId, institution, restore };
  } catch (e) {
    await restore();
    throw e;
  }
}
