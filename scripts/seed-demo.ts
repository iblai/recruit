/**
 * Seed the demo recruitment workspace the community sample shows (`lib/recruit/demo-data.ts`)
 * into a platform: the admissions funnel, sources, tags, three schools, a dozen prospects with
 * their applications and activities, and the published "Request information" page. Each record is
 * looked up before it is made, so a second run adds nothing.
 *
 *   pnpm seed:demo --platform <key> [--term "Fall 2027"]
 *
 * It asks for the credential to act with (a platform admin's API key, or `Token <session token>`)
 * on hidden input, and keeps it nowhere.
 */
import { existsSync } from "node:fs";
import { SCOPE_MISSING, isOwnRecords, withApp } from "@/lib/crm/app";
import type {
  Deal,
  LeadSource,
  Organization,
  Paginated,
  Person,
  Pipeline,
  PipelineStage,
  Tag,
  WebForm,
} from "@/lib/crm/types";
import { ADMISSIONS_FUNNEL, ADMISSIONS_SOURCES, ADMISSIONS_STAGES } from "@/lib/recruit/admissions";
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

// Before the config is read: the deployment's public values, and the platform iblai.env names.
for (const file of [".env.local", "iblai.env"]) if (existsSync(file)) process.loadEnvFile(file);

const DAY = 86_400_000;
const log = (s: string) => console.log(`  • ${s}`);

function fail(message: string): never {
  console.error(`\n✗ ${message}\n`);
  process.exit(1);
}

function arg(flag: string): string | undefined {
  const i = process.argv.indexOf(flag);
  return i >= 0 ? process.argv[i + 1] : undefined;
}

/** `Token …` and `Api-Token …` pass through; a bare value is a platform API key. */
function toAuthorization(raw: string): string {
  const value = raw.trim();
  const scheme = /^(Api-Token|Token)\s+(\S+)$/.exec(value);
  if (scheme) return `${scheme[1]} ${scheme[2]}`;
  return /^\S+$/.test(value) ? `Api-Token ${value}` : "";
}

/** The first line piped in, or one typed at the terminal without echoing it. */
async function readCredential(): Promise<string> {
  const stdin = process.stdin;
  if (!stdin.isTTY) {
    let data = "";
    for await (const chunk of stdin) data += chunk;
    return data.split(/\r?\n/)[0] ?? "";
  }
  process.stdout.write("Platform API key, or `Token <session token>`: ");
  stdin.setRawMode(true);
  stdin.setEncoding("utf8");
  let value = "";
  for await (const chunk of stdin) {
    for (const ch of chunk as string) {
      if (ch === "\u0003") process.exit(130);
      if (ch === "\r" || ch === "\n" || ch === "\u0004") {
        stdin.setRawMode(false);
        process.stdout.write("\n");
        return value;
      }
      value = ch === "\u007f" || ch === "\b" ? value.slice(0, -1) : value + ch;
    }
  }
  return value;
}

async function main() {
  const { default: config } = await import("@/lib/iblai/config");
  const platform = arg("--platform") ?? process.env.PLATFORM ?? "";
  if (!platform || platform === config.mainTenantKey())
    fail("Which platform? Pass --platform <key>; the community platform runs on the sample.");
  const term = arg("--term") ?? DEMO_TERM;
  const authorization = toAuthorization(await readCredential());
  if (!authorization) fail("No credential given.");
  const base = `${config.dmUrl()}/api/crm`;

  /** One CRM call with `app=recruit`; a read holding another app's records stops the seed. */
  async function crm<T>(path: string, method = "GET", body?: unknown): Promise<T> {
    const res = await fetch(`${base}${withApp(path)}`, {
      method,
      headers: { Authorization: authorization, "Content-Type": "application/json" },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    const text = await res.text();
    if (!res.ok) fail(`${method} ${path}: ${res.status} ${text.slice(0, 500)}`);
    const data = text ? JSON.parse(text) : null;
    if (method === "GET" && !isOwnRecords(path, data)) fail(SCOPE_MISSING);
    return data as T;
  }
  /** The row `query` finds where `ok`, else the one `body` makes. */
  async function findOrMake<T>(path: string, query: string, ok: (row: T) => boolean, body: object) {
    const hit = (await crm<Paginated<T>>(`${path}?${query}`)).results.find(ok);
    return hit ?? crm<T>(path, "POST", body);
  }

  // Nothing is listed or written until the platform echoes recruit's scope.
  await crm("/overview/");
  console.log(`\nSeeding the demo workspace into "${platform}" (${term})\n`);

  const hasDefault = (await crm<Paginated<Pipeline>>("/pipelines/?is_default=true")).results.some(
    (p) => p.is_default,
  );
  const funnel = await findOrMake<Pipeline>(
    "/pipelines/",
    `code=${ADMISSIONS_FUNNEL.code}`,
    (p) => p.code === ADMISSIONS_FUNNEL.code,
    { ...ADMISSIONS_FUNNEL, name: `${ADMISSIONS_FUNNEL.name} ${term}`, is_default: !hasDefault },
  );
  const stages = new Map((funnel.stages ?? []).map((s) => [s.code, s.id]));
  for (const [i, s] of ADMISSIONS_STAGES.entries()) {
    if (stages.has(s.code)) continue;
    const made = await crm<PipelineStage>(`/pipelines/${funnel.id}/stages/`, "POST", {
      ...s,
      sort_order: i,
    });
    stages.set(s.code, made.id);
  }
  log(`Funnel "${funnel.name}" with ${ADMISSIONS_STAGES.length} stages`);

  const sources: number[] = [];
  for (const { code, name } of ADMISSIONS_SOURCES) {
    const source = await findOrMake<LeadSource>(
      "/lead-sources/",
      `code=${code}`,
      (s) => s.code === code,
      { code, name },
    );
    sources.push(source.id);
  }
  const tags = new Map<string, number>();
  for (const [name, color] of DEMO_TAGS) {
    const tag = await findOrMake<Tag>(
      "/tags/",
      `name__iexact=${encodeURIComponent(name)}`,
      (t) => t.name.toLowerCase() === name.toLowerCase(),
      { name, color },
    );
    tags.set(name, tag.id);
  }
  const schools: string[] = [];
  for (const s of DEMO_SCHOOLS) {
    const school = await findOrMake<Organization>(
      "/organizations/",
      `name__iexact=${encodeURIComponent(s.name)}`,
      (o) => o.name.toLowerCase() === s.name.toLowerCase(),
      {
        name: s.name,
        address: { city: s.city, state: s.state, country: "United States" },
        metadata: { school_type: s.type },
      },
    );
    schools.push(school.id);
  }
  log(`${sources.length} sources, ${tags.size} tags, ${schools.length} schools`);

  const now = Date.now();
  for (const [i, p] of DEMO_PROSPECTS.entries()) {
    const on = await crm<Paginated<Person>>(
      `/persons/?primary_email=${encodeURIComponent(p.email)}&page_size=5`,
    );
    if (on.results.some((x) => x.primary_email?.toLowerCase() === p.email)) {
      log(`${p.name} is on file`);
      continue;
    }
    const person = await crm<Person>("/persons/", "POST", {
      name: p.name,
      primary_email: p.email,
      contact_numbers: [`+1 512 555 01${String(i).padStart(2, "0")}`],
      job_title: p.program,
      organization: schools[p.school],
      lifecycle_stage: lifecycleFor(p.stage),
      metadata: {
        graduation_year: p.grad,
        entry_term: term,
        entry_type: p.entry ?? "first_year",
        residency: p.residency,
        gpa: Number((3.2 + (i % 8) / 10).toFixed(1)),
      },
    });
    for (const t of p.tags)
      await crm(`/persons/${person.id}/tags/`, "POST", { tag_id: tags.get(t) });
    const closed = p.stage === "enrolled" || p.stage === "withdrawn";
    const deal = await crm<Deal>("/deals/", "POST", {
      title: demoApplicationTitle(p, term),
      person: person.id,
      organization: schools[p.school],
      pipeline: funnel.id,
      stage: stages.get(closed ? "applied" : p.stage),
      source: sources[i % sources.length],
      expected_close_date: new Date(now + (20 + i * 5) * DAY).toISOString().slice(0, 10),
      lead_value: String(18000 + (i % 5) * 2500),
      currency: "USD",
      metadata: {
        program: p.program,
        term,
        entry_type: p.entry ?? "first_year",
        financial_aid: i % 2 === 0,
      },
    });
    if (p.stage === "enrolled") await crm(`/deals/${deal.id}/won/`, "POST", {});
    if (p.stage === "withdrawn")
      await crm(`/deals/${deal.id}/lost/`, "POST", { lost_reason: "Chose another institution" });
    await crm("/activities/", "POST", {
      type: i % 3 === 0 ? "call" : i % 3 === 1 ? "email" : "lunch",
      title: i % 3 === 2 ? "Campus tour" : "Intro conversation",
      comment: "Seeded by scripts/seed-demo.ts",
      person: person.id,
      deal: deal.id,
      is_done: true,
    });
    if (i % 2 === 0)
      await crm("/activities/", "POST", {
        type: "task",
        title: `Follow up with ${p.name.split(" ")[0]} about ${p.program.replace(/^B\.[A-Z.]+\s/, "")}`,
        person: person.id,
        deal: deal.id,
        schedule_from: new Date(now + (i - 4) * DAY).toISOString(),
        is_done: false,
      });
    log(`${p.name} → ${p.stage}`);
  }
  const page = newLandingPage(demoLandingPage(term));
  await findOrMake<WebForm>(
    "/web-forms/",
    `search=${page.slug}`,
    (f) => f.slug === page.slug,
    toWebForm(page),
  );
  log(`The page /p/${platform}/${page.slug}, published`);
  console.log("\n✓ Done.\n");
}

main().catch((e) => fail(e instanceof Error ? e.message : String(e)));
