#!/usr/bin/env node
/**
 * pnpm e2e:coverage — the journey registry check (specs/001-bootstrap-recruit/contracts/journey-registry.md),
 * ported from the rebuilt CRM's. Every specs/<feature>/spec.md gives checkpoints; feature 001's
 * gives the route inventory. Always, so `pnpm test` runs it while the app is built:
 *   1. every scenario of a spec cites a checkpoint id, and no id twice, in one spec or across two;
 *   2. every registered id is a checkpoint of a spec, registered once, under its own prefix;
 *   3. each heads exactly one test in its journey's file, never test.skip or test.only; every
 *      test's id and every journey file is registered; an id is "pending" exactly when its test
 *      is test.fixme; an id with a `proof` heads no test and is named in that file instead;
 *   4. each journey's routes are routes of the route inventory.
 * --complete (the release, T168) also holds:
 *   5. every checkpoint of each spec with one registered is registered (a spec with none is a
 *      feature not started: it is named, not failed), and every inventory route is in a journey;
 *   6. at least 6 checkpoints per 1,000 app lines (base's floor, rei 2026-10-28);
 *   7. the visited pages, their layouts and proxy.ts import 95 % of app lines or more.
 * --no-regress: fewer checkpoints than at the merge base with BASE_BRANCH fails.
 *
 * Exit codes: 0 all good · 1 gaps · 2 script error.
 */
import { execFileSync } from "node:child_process";
import { existsSync, readdirSync, readFileSync, realpathSync, statSync } from "node:fs";
import { dirname, join, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";

export const MIN_REACH = 95;
export const MIN_PER_KLOC = 6;
const SPECS = "specs";
// Later features add checkpoints to feature 001's pages, not routes of their own.
const ROUTES_SPEC = "specs/001-bootstrap-recruit/spec.md";
const REGISTRY = "e2e/coverage.json";
const APP_DIRS = ["app", "components", "hooks", "lib", "providers", "store", "i18n"];
// Loaded on every request, so every visit reaches them.
const ALWAYS_ON = ["middleware.ts", "proxy.ts", "instrumentation.ts", "i18n/request.ts"];
// Rendered around a page by Next.
const WRAPPERS = ["layout.tsx", "template.tsx", "loading.tsx", "error.tsx", "not-found.tsx"];
const EXTS = [".ts", ".tsx", ".js", ".mjs", ".jsx"];
const ROUTE_FILES = /(^|\/)(page\.tsx|route\.ts|manifest\.ts|not-found\.tsx)$/;
const ID = /^[a-z0-9]+-\d{2}$/;
const SCENARIO = /^\d+\. \*\*(Given|When)\*\*/;
const TITLE = /\btest(?:\.(fixme|skip|only))?\(\s*["'`]([a-z0-9]+-\d{2}):/g;
const IMPORT =
  /(?:import|export)\s[^'"]*?from\s*['"]([^'"]+)['"]|import\s*\(\s*['"]([^'"]+)['"]\s*\)|^\s*import\s*['"]([^'"]+)['"]/gm;

const walk = (dir) =>
  existsSync(dir)
    ? readdirSync(dir, { withFileTypes: true }).flatMap((e) =>
        e.isDirectory() ? walk(join(dir, e.name)) : [join(dir, e.name)],
      )
    : [];
const lineCount = (file) => readFileSync(file, "utf8").split("\n").length;
const isSource = (f) => /\.tsx?$/.test(f) && !/\.d\.ts$|\.test\.|(^|\/)__tests__\//.test(f);

/** spec.md's checkpoint ids (each scenario's closing `_(…)_` tag) and its route inventory. */
export function readSpec(text) {
  const lines = text.split("\n");
  const ids = [];
  const untagged = [];
  lines.forEach((line, i) => {
    if (!SCENARIO.test(line)) return;
    const found = (line.match(/_\(([^)]*)\)_\s*$/)?.[1] ?? "")
      .split(/,\s*/)
      .filter((t) => ID.test(t));
    if (!found.length) untagged.push(i + 1);
    ids.push(...found);
  });
  const start = lines.indexOf("### Route inventory");
  const table = [];
  for (let i = start < 0 ? lines.length : start + 1; i < lines.length; i++) {
    if (lines[i].startsWith("|")) table.push(lines[i]);
    else if (table.length) break;
  }
  const routes = [];
  // slice(2) drops the header and its rule.
  for (const row of table.slice(2)) {
    const cell = row.split("|")[1].trim();
    const items = [...cell.matchAll(/`([^`]+)`/g)].map((m) => m[1]);
    let route = "";
    // `…/prospects/[id]` continues the route before it; an unquoted cell is a route as written.
    for (const item of items.length ? items : [cell]) {
      route = item.startsWith("…") ? route.replace(/\/[^/]+$/, "") + item.slice(1) : item;
      routes.push(route);
    }
  }
  return { ids, untagged, routes };
}

/** app/(app)/platform/[tenantKey]/notifications/[[...id]]/page.tsx → /platform/[tenantKey]/notifications[/id] */
export function routeOf(file) {
  const parts = file.split("/").slice(1);
  const name = parts.pop();
  if (name === "not-found.tsx") return "any unknown address";
  let route = "";
  for (const part of parts) {
    if (/^\(.*\)$/.test(part)) continue;
    const optional = part.match(/^\[\[\.\.\.(.+)\]\]$/);
    route += optional ? `[/${optional[1]}]` : `/${part}`;
  }
  if (name === "manifest.ts") route += "/manifest.webmanifest";
  return route || "/";
}

/** The app files a file imports: @/ and relative specifiers only; packages are not the app. */
function importsOf(root, file) {
  const out = [];
  for (const m of readFileSync(join(root, file), "utf8").matchAll(IMPORT)) {
    const spec = m[1] || m[2] || m[3];
    let p;
    if (spec.startsWith("@/")) p = join(root, spec.slice(2));
    else if (spec.startsWith(".")) p = resolve(dirname(join(root, file)), spec);
    else continue;
    for (const c of [p, ...EXTS.map((e) => p + e), ...EXTS.map((e) => join(p, "index" + e))]) {
      if (existsSync(c) && statSync(c).isFile()) {
        out.push(relative(root, c).split("\\").join("/"));
        break;
      }
    }
  }
  return out;
}

const checkpointCount = (registry) =>
  Object.values(registry.journeys ?? {}).reduce(
    (n, j) => n + Object.keys(j.checkpoints ?? {}).length,
    0,
  );

/** Every specs/<feature>/spec.md, in order, read as `readSpec` reads one. */
function readSpecs(root) {
  return readdirSync(join(root, SPECS), { withFileTypes: true })
    .filter((e) => e.isDirectory() && existsSync(join(root, SPECS, e.name, "spec.md")))
    .map((e) => `${SPECS}/${e.name}/spec.md`)
    .sort()
    .map((file) => ({ file, ...readSpec(readFileSync(join(root, file), "utf8")) }));
}

/** Checks 1–4, and 5–7 with `complete`, as data. */
export function check(root, { complete = false } = {}) {
  const at = (f) => join(root, f);
  const rel = (f) => relative(root, f).split("\\").join("/");
  const errors = [];
  const specs = readSpecs(root);
  // Nothing parsed would pass every check below: a changed format must fail, not pass.
  for (const s of specs)
    if (!s.ids.length && !s.untagged.length)
      throw new Error(`${s.file}: no scenarios found; has its format changed?`);
  const routeSpec = specs.find((s) => s.file === ROUTES_SPEC);
  if (!routeSpec?.ids.length || !routeSpec.routes.length)
    throw new Error(
      `${ROUTES_SPEC}: no checkpoint ids or no route inventory found; has its format changed?`,
    );
  const raw = readFileSync(at(REGISTRY), "utf8");
  const journeys = Object.entries(JSON.parse(raw).journeys ?? {});

  // 1. The specs' ids, each in one spec once.
  const specOf = new Map();
  for (const s of specs) {
    for (const line of s.untagged)
      errors.push(`${s.file}:${line}: the scenario cites no checkpoint id`);
    for (const id of new Set(s.ids)) {
      if (s.ids.indexOf(id) !== s.ids.lastIndexOf(id)) errors.push(`${s.file} cites ${id} twice`);
      if (specOf.has(id)) errors.push(`${id} is a checkpoint of ${specOf.get(id)} and ${s.file}`);
      else specOf.set(id, s.file);
    }
  }

  // 2. Registered ids. The raw text, since JSON.parse keeps one of two equal keys.
  const keys = [...raw.matchAll(/"([a-z0-9]+-\d{2})"\s*:/g)].map((m) => m[1]);
  for (const id of new Set(keys))
    if (keys.indexOf(id) !== keys.lastIndexOf(id)) errors.push(`${id} is registered twice`);
  const inventory = new Set(routeSpec.routes);
  const files = new Set();
  for (const [prefix, j] of journeys) {
    const checkpoints = j.checkpoints ?? {};
    for (const id of Object.keys(checkpoints)) {
      if (!specOf.has(id)) errors.push(`journey ${prefix}: ${id} is not a checkpoint of any spec`);
      if (!id.startsWith(`${prefix}-`)) errors.push(`journey ${prefix}: ${id} has another prefix`);
    }
    // 4. Routes.
    for (const route of j.routes ?? [])
      if (!inventory.has(route))
        errors.push(`journey ${prefix}: route ${route} is not in ${ROUTES_SPEC}'s route inventory`);

    // 3. Tests.
    files.add(j.file);
    if (!j.file || !existsSync(at(j.file))) {
      errors.push(`journey ${prefix}: its file ${j.file} does not exist`);
      continue;
    }
    const tests = [...readFileSync(at(j.file), "utf8").matchAll(TITLE)].map((m) => ({
      id: m[2],
      kind: m[1],
    }));
    for (const [id, c] of Object.entries(checkpoints)) {
      const heads = tests.filter((t) => t.id === id);
      const pending = c?.status === "pending";
      // A checkpoint only a shell test can prove: that file names the id, and no test heads it.
      if (c?.proof !== undefined) {
        const proof = typeof c.proof === "string" ? at(c.proof) : "";
        if (!existsSync(proof) || !statSync(proof).isFile())
          errors.push(`journey ${prefix}: the proof of ${id}, ${c.proof}, is not a file`);
        else if (!readFileSync(proof, "utf8").includes(id))
          errors.push(`${c.proof} never names ${id}, which it proves in ${REGISTRY}`);
        if (heads.length) errors.push(`${j.file}: ${id} has a proof and also heads a test`);
        if (pending) errors.push(`journey ${prefix}: ${id} has a proof and is "pending"`);
      } else if (heads.length !== 1)
        errors.push(`${j.file}: ${id} heads ${heads.length} tests, not one`);
      // A skipped or lone test would leave the run short of what the registry claims.
      else if (heads[0].kind === "skip" || heads[0].kind === "only")
        errors.push(`${j.file}: ${id} is test.${heads[0].kind}`);
      else if (heads[0].kind === "fixme" && !pending)
        errors.push(`${j.file}: ${id} is test.fixme but not "pending" in ${REGISTRY}`);
      else if (heads[0].kind !== "fixme" && pending)
        errors.push(`${j.file}: ${id} is "pending" in ${REGISTRY} but its test is not test.fixme`);
    }
    for (const id of new Set(tests.map((t) => t.id)))
      if (!(id in checkpoints)) errors.push(`${j.file}: test ${id} is not in ${REGISTRY}`);
  }
  for (const f of walk(at("e2e/journeys")).map(rel))
    if (f.endsWith(".spec.ts") && !files.has(f))
      errors.push(`${f} is not registered in ${REGISTRY}`);

  // 5. Everything registered, of each feature started.
  const listed = new Set(journeys.flatMap(([, j]) => j.routes ?? []));
  const registered = new Set(journeys.flatMap(([, j]) => Object.keys(j.checkpoints ?? {})));
  const perSpec = specs.map((s) => {
    const ids = [...new Set(s.ids)];
    return { file: s.file, ids, registered: ids.filter((id) => registered.has(id)).length };
  });
  if (complete) {
    for (const s of perSpec)
      if (s.registered)
        for (const id of s.ids)
          if (!registered.has(id)) errors.push(`${id} is not registered (${s.file})`);
    for (const route of inventory)
      if (!listed.has(route)) errors.push(`route ${route} is in no journey's routes`);
  }

  // 6–7. Density and reach, from the pages that serve the journeys' routes.
  const universe = [
    ...new Set([...APP_DIRS.flatMap((d) => walk(at(d)).map(rel)), ...ALWAYS_ON]),
  ].filter((f) => existsSync(at(f)) && isSource(f) && !f.startsWith("components/ui/"));
  const seeds = ALWAYS_ON.filter((f) => existsSync(at(f)));
  const pages = walk(at("app"))
    .map(rel)
    .filter((f) => isSource(f) && ROUTE_FILES.test(f) && listed.has(routeOf(f)));
  for (const page of pages) {
    seeds.push(page);
    const parts = page.split("/");
    for (let i = 1; i < parts.length; i++)
      for (const w of WRAPPERS) {
        const wrapper = [...parts.slice(0, i), w].join("/");
        if (existsSync(at(wrapper))) seeds.push(wrapper);
      }
  }
  const reached = new Set();
  const stack = [...seeds];
  while (stack.length) {
    const f = stack.pop();
    if (reached.has(f)) continue;
    reached.add(f);
    for (const i of importsOf(root, f)) if (!reached.has(i)) stack.push(i);
  }
  const lines = universe.reduce((n, f) => n + lineCount(at(f)), 0);
  const linesReached = universe
    .filter((f) => reached.has(f))
    .reduce((n, f) => n + lineCount(at(f)), 0);
  const perKloc = lines ? (1000 * registered.size) / lines : 0;
  const percent = lines ? (100 * linesReached) / lines : 100;
  if (complete && perKloc < MIN_PER_KLOC)
    errors.push(
      `${perKloc.toFixed(1)} checkpoints per 1,000 app lines (${registered.size} for ${lines}); the floor is ${MIN_PER_KLOC}`,
    );
  if (complete && percent < MIN_REACH)
    errors.push(
      `the visited pages reach ${percent.toFixed(1)} % of app lines; the floor is ${MIN_REACH} %`,
    );

  return {
    errors,
    journeys: journeys.length,
    checkpoints: registered.size,
    specCheckpoints: specOf.size,
    specs: perSpec.map(({ file, ids, registered: n }) => ({
      file,
      checkpoints: ids.length,
      registered: n,
    })),
    routes: [...inventory].filter((r) => listed.has(r)).length,
    specRoutes: inventory.size,
    perKloc,
    percent,
    unreached: universe.filter((f) => !reached.has(f)),
  };
}

const git = (root, args) =>
  execFileSync("git", args, { cwd: root, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] });

/** --no-regress: the checkpoint count at the merge base with `base`, never fewer now. */
export function regressions(root, base) {
  if (!base) return ["BASE_BRANCH is unset: run with BASE_BRANCH=<remote>/revamp"];
  let mergeBase;
  try {
    mergeBase = git(root, ["merge-base", base, "HEAD"]).trim();
  } catch {
    return [`BASE_BRANCH '${base}' does not resolve, or shares no history with HEAD`];
  }
  let before = 0;
  try {
    git(root, ["cat-file", "-e", `${mergeBase}:${REGISTRY}`]);
    before = checkpointCount(JSON.parse(git(root, ["show", `${mergeBase}:${REGISTRY}`])));
  } catch {
    // No registry at the merge base: nothing was registered there to drop.
  }
  const now = checkpointCount(JSON.parse(readFileSync(join(root, REGISTRY), "utf8")));
  return now < before ? [`checkpoints dropped ${before} → ${now} against ${base}`] : [];
}

function main() {
  // A mistyped flag would skip its check without a word.
  const flags = ["--complete", "--no-regress"];
  const unknown = process.argv.slice(2).filter((a) => !flags.includes(a));
  if (unknown.length) {
    console.error(`Unknown argument ${unknown.join(" ")}: the flags are ${flags.join(" and ")}`);
    process.exit(2);
  }
  const complete = process.argv.includes("--complete");
  const root = join(fileURLToPath(import.meta.url), "..", "..", "..");
  let r;
  try {
    r = check(root, { complete });
  } catch (e) {
    console.error(`✗ ${e.message}`);
    process.exit(2);
  }
  const errors = [
    ...r.errors,
    ...(process.argv.includes("--no-regress") ? regressions(root, process.env.BASE_BRANCH) : []),
  ];
  console.log(
    `journey registry · ${r.journeys} journeys · ${r.checkpoints} of ${r.specCheckpoints} checkpoints registered · ${r.routes} of ${r.specRoutes} routes in a journey · ${r.perKloc.toFixed(1)} per 1,000 app lines (floor ${MIN_PER_KLOC}) · ${r.percent.toFixed(1)} % of app lines reached (floor ${MIN_REACH} %)`,
  );
  for (const s of r.specs) {
    const note = s.registered
      ? ""
      : complete
        ? " · not started, so not required"
        : " · not started";
    console.log(`  ${s.file}: ${s.registered} of ${s.checkpoints} registered${note}`);
  }
  if (complete) for (const f of r.unreached) console.log(`  unreached: ${f}`);
  for (const e of errors) console.error(`✗ ${e}`);
  if (errors.length) {
    console.error(`\njourney registry check FAILED: ${errors.length} problem(s)`);
    process.exit(1);
  }
  console.log(
    complete
      ? "journey registry check passed, complete"
      : "journey registry check passed (--complete adds the full count, the routes and the floors)",
  );
}

if (process.argv[1] && realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) main();
