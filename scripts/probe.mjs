#!/usr/bin/env node
/**
 * pnpm probe — research R14's checks of the platform in iblai.env, one line each, writing nothing
 * (contracts/platform-api.md, "probe"). No secret is printed. Exit 1 unless every probe passed.
 *
 * iblai.env (from /iblai-vibe-connect): DOMAIN, PLATFORM, TOKEN (a Platform API Token),
 * IBLAI_USERNAME. recruit's address, NEXT_PUBLIC_APP_URL, comes from the environment or iblai.env.
 */
import { randomUUID } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { parseEnv } from "node:util";

const FILE = fileURLToPath(new URL("../iblai.env", import.meta.url));
if (!existsSync(FILE)) {
  console.error(
    "✗ missing iblai.env: no probe ran. Create it with /iblai-vibe-connect (tasks T005).",
  );
  process.exit(1);
}
const file = parseEnv(readFileSync(FILE, "utf8"));
const env = {
  ...file,
  NEXT_PUBLIC_APP_URL: process.env.NEXT_PUBLIC_APP_URL || file.NEXT_PUBLIC_APP_URL,
};
// The example files' placeholders ("your-platform") count as missing.
const missing = (keys) => keys.filter((k) => !env[k] || env[k].startsWith("your-"));
const where = (k) =>
  k === "NEXT_PUBLIC_APP_URL" ? `${k} (export it, or add it to iblai.env)` : `${k} in iblai.env`;
const rowsOf = (body) => (Array.isArray(body) ? body : body?.results);

const dm = () => `https://api.${env.DOMAIN}/dm`;
const auth = () => ({ Authorization: `Api-Token ${env.TOKEN}` });
const origin = () => new URL(env.NEXT_PUBLIC_APP_URL).origin;

async function call(url, init = {}) {
  const res = await fetch(url, {
    redirect: "manual",
    signal: AbortSignal.timeout(15_000),
    ...init,
  });
  return { status: res.status, headers: res.headers, body: await res.json().catch(() => null) };
}

const refused = (r) =>
  new Error(`HTTP ${r.status}${typeof r.body?.detail === "string" ? `: ${r.body.detail}` : ""}`);

async function getOk(url) {
  const r = await call(url, { headers: auth() });
  if (r.status !== 200) throw refused(r);
  return r.body;
}

/** The browser's preflight from recruit's origin; a wildcard never allows Authorization. */
const preflight = (url, headers) => async () => {
  const r = await call(url(), {
    method: "OPTIONS",
    headers: {
      Origin: origin(),
      "Access-Control-Request-Method": "POST",
      "Access-Control-Request-Headers": headers.join(","),
    },
  });
  const allow = r.headers.get("access-control-allow-origin");
  if (allow !== "*" && allow !== origin())
    throw new Error(`HTTP ${r.status}, Access-Control-Allow-Origin ${allow ?? "absent"}`);
  const allowed = (r.headers.get("access-control-allow-headers") ?? "")
    .toLowerCase()
    .split(/\s*,\s*/);
  const lacking = headers.filter(
    (h) => !allowed.includes(h) && (h === "authorization" || !allowed.includes("*")),
  );
  if (lacking.length) throw new Error(`Access-Control-Allow-Headers lacks ${lacking.join(", ")}`);
  return `answers ${origin()} with Access-Control-Allow-Origin ${allow}`;
};

const PROBES = [
  {
    name: "the CRM app scope",
    needs: ["DOMAIN", "TOKEN"],
    run: async () => {
      const body = await getOk(`${dm()}/api/crm/overview/?app=recruit`);
      if (body?.app !== "recruit")
        throw new Error(`/overview/ echoes app ${JSON.stringify(body?.app)}, not "recruit"`);
      return '/overview/ echoes app "recruit"';
    },
  },
  {
    name: "keys limited by role",
    needs: ["DOMAIN", "TOKEN"],
    run: async () => {
      const body = await getOk(`${dm()}/api/core/rbac/policies/?name=CRM%20User`);
      if (!(rowsOf(body) ?? []).some((p) => p.name === "CRM User"))
        throw new Error('no RBAC policy named "CRM User"');
      return 'the RBAC policy "CRM User" exists';
    },
  },
  {
    name: "the board",
    needs: ["DOMAIN", "TOKEN"],
    run: async () => {
      const r = await call(`${dm()}/api/crm/deals/board/?app=recruit&limit=1`, { headers: auth() });
      if (r.status === 404 && r.body?.detail?.startsWith("No default pipeline"))
        return "no funnel yet";
      if (r.status !== 200) throw refused(r);
      if (!Array.isArray(r.body?.stages)) throw new Error("the answer holds no stages");
      return `the default funnel's ${r.body.stages.length} stages`;
    },
  },
  {
    name: "member search",
    needs: ["DOMAIN", "TOKEN"],
    run: async () => {
      const body = await getOk(`${dm()}/api/crm/members/?query=a&app=recruit`);
      const rows = rowsOf(body);
      if (!Array.isArray(rows)) throw new Error("the answer holds no list");
      return `${body.count ?? rows.length} members match "a"`;
    },
  },
  {
    name: "the public form read",
    needs: ["DOMAIN", "PLATFORM"],
    run: async () => {
      const r = await call(
        `${dm()}/api/crm/orgs/${encodeURIComponent(env.PLATFORM)}/web-forms/probe-${randomUUID()}/?app=recruit`,
      );
      if (r.status !== 404 || r.body?.detail !== "Not found.")
        throw new Error(`an unknown slug answers ${refused(r).message}, not 404 "Not found."`);
      return 'an unknown slug answers 404 "Not found." with no credential';
    },
  },
  {
    name: "the public form submit",
    needs: ["DOMAIN", "PLATFORM", "NEXT_PUBLIC_APP_URL"],
    run: async () => {
      // An unknown page, so nothing is filed; the visitor's browser posts JSON from recruit's origin.
      const url = `${dm()}/api/crm/orgs/${encodeURIComponent(env.PLATFORM)}/web-forms/probe-${randomUUID()}/submissions/?app=recruit`;
      await preflight(() => url, ["content-type"])();
      const r = await call(url, {
        method: "POST",
        headers: { Origin: origin(), "Content-Type": "application/json" },
        body: JSON.stringify({ answers: {}, website: "" }),
      });
      if (r.status !== 404)
        throw new Error(`a submission to an unknown slug answers ${refused(r).message}, not 404`);
      const allow = r.headers.get("access-control-allow-origin");
      if (allow !== "*" && allow !== origin())
        throw new Error(`the answer carries Access-Control-Allow-Origin ${allow ?? "absent"}`);
      return `a submission from ${origin()} with no credential reaches the route: 404 for an unknown slug`;
    },
  },
  {
    name: "recruit's origin: opening an agent session",
    needs: ["DOMAIN", "PLATFORM", "IBLAI_USERNAME", "NEXT_PUBLIC_APP_URL"],
    run: preflight(
      () =>
        `${dm()}/api/ai-mentor/orgs/${encodeURIComponent(env.PLATFORM)}/users/${encodeURIComponent(env.IBLAI_USERNAME)}/sessions/`,
      ["authorization", "content-type"],
    ),
  },
  {
    name: "recruit's origin: the agent chat socket",
    needs: ["DOMAIN", "NEXT_PUBLIC_APP_URL"],
    run: () =>
      new Promise((resolve, reject) => {
        // An unknown session, so no agent runs; the platform reading the frame is the pass.
        const socket = new WebSocket(`wss://asgi.data.${env.DOMAIN}/ws/langflow/`, {
          headers: { Origin: origin() },
        });
        const timer = setTimeout(() => done(new Error("no answer in 15 s")), 15_000);
        const done = (result) => {
          clearTimeout(timer);
          socket.onmessage = socket.onerror = socket.onclose = null;
          socket.close();
          if (result instanceof Error) reject(result);
          else resolve(result);
        };
        socket.onopen = () =>
          socket.send(JSON.stringify({ session_id: randomUUID(), token: "", prompt: "probe" }));
        socket.onmessage = () =>
          done(`/ws/langflow/ answers a frame from ${origin()}; a whole turn is the journeys'`);
        socket.onerror = () => done(new Error("the socket refused the connection"));
        socket.onclose = (e) => done(new Error(`the socket closed (${e.code}) without an answer`));
      }),
  },
  {
    name: "recruit's origin: the agent chat over HTTP (the fallback)",
    needs: ["DOMAIN", "NEXT_PUBLIC_APP_URL"],
    optional: true,
    run: preflight(() => `https://asgi.data.${env.DOMAIN}/api/mentor/chat/`, ["content-type"]),
  },
  {
    name: "recruit's origin: the token routes",
    needs: ["DOMAIN", "NEXT_PUBLIC_APP_URL"],
    run: preflight(
      () => `${dm()}/api/core/platform/api-tokens/`,
      ["authorization", "content-type"],
    ),
  },
  {
    name: "recruit's tool endpoint over https",
    needs: ["PLATFORM", "NEXT_PUBLIC_APP_URL"],
    run: async () => {
      const url = new URL(`/api/mcp/${encodeURIComponent(env.PLATFORM)}`, env.NEXT_PUBLIC_APP_URL);
      if (url.protocol !== "https:") throw new Error(`${url.origin} is not https`);
      const r = await call(url);
      if (r.status !== 405) throw new Error(`GET answers HTTP ${r.status}, not 405`);
      return "GET /api/mcp/<platform> answers 405";
    },
  },
];

// A last guard at the output: the token never reaches the terminal.
const redact = (s) => (env.TOKEN ? String(s).split(env.TOKEN).join("****") : String(s));

const results = await Promise.all(
  PROBES.map(async ({ name, needs, run, optional }) => {
    const absent = missing(needs);
    if (absent.length)
      return { mark: "-", name, line: `skipped: needs ${absent.map(where).join(", ")}` };
    try {
      return { mark: "✓", name, line: await run() };
    } catch (e) {
      // An optional probe reports a route recruit doesn't rely on; it never fails the run.
      return { mark: optional ? "~" : "✗", name, line: e.cause?.message ?? e.message };
    }
  }),
);
for (const { mark, name, line } of results) console.log(redact(`${mark} ${name}: ${line}`));
const count = (mark) => results.filter((r) => r.mark === mark).length;
console.log(
  `\nprobe: ${count("✓")} passed, ${count("✗")} failed, ${count("-")} skipped, ${count("~")} optional unavailable`,
);
if (count("✓") + count("~") !== results.length) process.exit(1);
