import type { APIResponse, Browser, Page } from "@playwright/test";
import type { Activity, Deal, Organization, Person, Tag, WebForm } from "../../lib/crm/types";
import {
  newLandingPage,
  slugify,
  toWebForm,
  type LandingPage,
} from "../../lib/recruit/landing-pages";
import { APP_HOST, home, landOnHome, stamp } from "./session";
import { sessionOf } from "./sign-in";

type Row = Record<string, unknown> & { id: string | number };

/** A 429 is the platform's throttle under one fast user: the harness waits what it names, up to a minute, four times. */
async function patient(send: () => Promise<APIResponse>, again = false): Promise<APIResponse> {
  for (let attempt = 1; ; attempt++) {
    const response = await send().catch((error: Error) => {
      // A dropped connection is asked again only by a write that lands the same twice (`again`).
      if (again && attempt <= 2 && /ECONNRESET|ETIMEDOUT|socket hang up/.test(error.message))
        return null;
      throw error;
    });
    if (!response) {
      await new Promise((resolve) => setTimeout(resolve, 2000));
      continue;
    }
    if (response.status() !== 429 || attempt > 4) return response;
    const detail = await response.text().catch(() => "");
    const named =
      Number(response.headers()["retry-after"]) ||
      Number(detail.match(/available in (\d+) second/)?.[1]) ||
      2;
    await new Promise((resolve) => setTimeout(resolve, Math.min(named, 60) * 1000));
  }
}

/**
 * The platform's CRM as a signed-in page's session reaches it, in recruit's scope: a journey seeds
 * the `E2E` records it needs through it (no token is printed), and `sweep` removes them after the
 * run. The page opens Tags first, to learn the platform's address from its list read, sent once
 * the scope check has answered: no overview of this page is left for a journey to count.
 */
export async function crmOf(page: Page, platform: string) {
  const asked = page.waitForRequest((r) => r.url().includes("/api/crm/tags/?"), {
    timeout: 60_000,
  });
  await page.goto(`${APP_HOST}${home(platform)}/tags`);
  const base = `${(await asked).url().split("/api/crm/")[0]}/api/crm`;
  const { token, userId } = await page.evaluate(() => ({
    token: localStorage.getItem("dm_token") ?? "",
    userId: Number(JSON.parse(localStorage.getItem("userData") ?? "{}").user_id),
  }));

  /** One CRM call in recruit's scope; `app` null is the CRM app's own records. */
  async function call<T = Row>(
    method: string,
    path: string,
    data?: unknown,
    app: string | null = "recruit",
  ): Promise<T> {
    const url = new URL(`${base}${path}`);
    if (app) url.searchParams.set("app", app);
    const response = await patient(() =>
      page.request.fetch(url.toString(), {
        method,
        data,
        headers: { Authorization: `Token ${token}` },
      }),
    );
    if (response.status() === 404 && method === "DELETE") return undefined as T;
    if (!response.ok())
      throw new Error(
        `${method} ${path} → HTTP ${response.status()}: ${(await response.text()).slice(0, 300)}`,
      );
    return (response.status() === 204 ? undefined : await response.json()) as T;
  }

  const settingsAt = () =>
    `${base.replace(/\/crm$/, "/core")}/orgs/${encodeURIComponent(platform)}/metadata/`;

  let funnel: Promise<{ id: number; stages: { id: number; name: string }[] }> | undefined;
  /** The run's own two-stage funnel, made once for this page. */
  const ownFunnel = () =>
    (funnel ??= (async () => {
      const code = `e2e-${stamp()}`;
      const pipeline = await call("POST", "/pipelines/", { name: `E2E Funnel ${code}`, code });
      const stages: { id: number; name: string }[] = [];
      for (const [i, name] of ["E2E Inquiry", "E2E Applied"].entries()) {
        const stage = await call("POST", `/pipelines/${pipeline.id}/stages/`, {
          name,
          code: `e2e-${i}`,
          sort_order: i,
          probability: 10 * (i + 1),
        });
        stages.push({ id: Number(stage.id), name });
      }
      return { id: Number(pipeline.id), stages };
    })());

  return {
    call,
    userId,
    prospect: (name: string) => call<Person>("POST", "/persons/", { name }),
    school: (name: string) => call<Organization>("POST", "/organizations/", { name }),
    application: async (person: string, title: string) => {
      const { id, stages } = await ownFunnel();
      return call<Deal>("POST", "/deals/", { title, person, pipeline: id, stage: stages[0].id });
    },
    /** Moves an application to its funnel's second stage: the platform notes the move. */
    moveOn: async (deal: number) => {
      const { stages } = await ownFunnel();
      await call("POST", `/deals/${deal}/move-stage/`, { stage_id: stages[1].id });
      return stages.map((s) => s.name);
    },
    activity: async (body: Partial<Activity>) => {
      const made = await call<Activity>("POST", "/activities/", {
        type: "task",
        owner: userId,
        ...body,
      });
      // The platform makes the caller the owner of an activity created with none; only an edit clears it.
      if (body.owner !== null) return made;
      return call<Activity>("PATCH", `/activities/${made.id}/`, { owner: null });
    },
    done: (id: number) => call<Activity>("POST", `/activities/${id}/done/`, {}),
    tag: (name: string, color = "#64748b") => call<Tag>("POST", "/tags/", { name, color }),
    tagRecord: (kind: "persons" | "organizations" | "deals", id: string | number, tag: number) =>
      call("POST", `/${kind}/${id}/tags/`, { tag_id: tag }),
    /** A landing page as the editor saves one: published, and making no application unless told. */
    page: (title: string, change: Partial<LandingPage> = {}) =>
      call<WebForm>(
        "POST",
        "/web-forms/",
        toWebForm(
          newLandingPage({
            title,
            slug: slugify(title, { max: 64 }),
            published: true,
            createApplication: false,
            ...change,
          }),
        ),
      ),
    /** The platform's public settings, as the public side reads them. */
    publicSettings: async () => {
      const response = await patient(() => page.request.get(settingsAt()));
      // A refused read is not settings that are unset.
      if (!response.ok()) throw new Error(`GET recruit's settings → HTTP ${response.status()}`);
      return (await response.json()) as {
        platform_name?: string;
        metadata?: Record<string, unknown>;
      };
    },
    /** Merges `patch` into recruit's settings on the platform, as an admin; `null` unsets a key. */
    settings: async (patch: Record<string, unknown>) => {
      const url = settingsAt();
      const response = await patient(
        () =>
          page.request.put(url, {
            data: { metadata: { apps: { recruit: patch } } },
            headers: { Authorization: `Token ${token}` },
          }),
        true,
      );
      if (!response.ok()) throw new Error(`PUT recruit's settings → HTTP ${response.status()}`);
    },
  };
}

export type Crm = Awaited<ReturnType<typeof crmOf>>;

// What holds others goes first: activities before applications, applications before prospects.
const SWEPT = [
  ["web-forms", "name"],
  ["activities", "title"],
  ["deals", "title"],
  ["persons", "name"],
  ["organizations", "name"],
  ["tags", "name"],
  ["pipelines", "name"],
  ["lead-sources", "name"],
] as const;

/** Deletes every `E2E` record on the platform, as the admin; a failed delete stops it loudly. */
export async function sweep(browser: Browser) {
  const context = await browser.newContext({ storageState: await sessionOf(browser, "admin") });
  try {
    const page = await context.newPage();
    const crm = await crmOf(page, await landOnHome(page));
    for (const [kind, name] of SWEPT) {
      for (;;) {
        const { results } = await crm.call<{ results: Row[] }>(
          "GET",
          `/${kind}/?search=E2E&page_size=100`,
        );
        const ours = results.filter((row) => String(row[name]).startsWith("E2E "));
        if (!ours.length) break;
        // A landing page is known by its address.
        for (const row of ours) await crm.call("DELETE", `/${kind}/${row.slug ?? row.id}/`);
      }
    }
  } finally {
    await context.close();
  }
}

/** A local time `days` from today, as the platform stores it. */
export function localAt(days: number, hours: number, minutes = 0): string {
  const d = new Date();
  d.setDate(d.getDate() + days);
  d.setHours(hours, minutes, 0, 0);
  return d.toISOString();
}
