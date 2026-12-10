#!/usr/bin/env node
// pnpm e2e:accounts — the Playwright accounts on the throwaway platform iblai.env names (PLATFORM),
// made with its Platform API Token (TOKEN) once the platform confirms the token is its own: an
// admin and a member for each CRM role the platform has, at plus-addresses of E2E_INBOX when it names
// one, else at example.com. The community-only account only signing up can make: it is kept when
// saved, else the script says how. With E2E_STAND_INS_URL, it also registers the stand-ins as
// connectors. Saved in the gitignored e2e/.env.development, where a pair already saved is kept
// (delete it for a new account; with E2E_INBOX, one saved elsewhere is made anew there); no value is
// ever printed.
import { randomBytes } from "node:crypto";
import { chmodSync, existsSync, readFileSync, realpathSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import dotenv from "dotenv";

/** The admin, then a member per CRM role, each granted through a policy of its own. */
const ACCOUNTS = [
  {
    role: "admin",
    prefix: "e2e-adm",
    name: "E2E Admin",
    keys: ["PLAYWRIGHT_USERNAME", "PLAYWRIGHT_PASSWORD"],
  },
  {
    role: "CRM Viewer",
    prefix: "e2e-vwr",
    name: "E2E Viewer",
    keys: ["PLAYWRIGHT_VIEWER_USERNAME", "PLAYWRIGHT_VIEWER_PASSWORD"],
  },
  {
    role: "CRM User",
    prefix: "e2e-mem",
    name: "E2E Member",
    keys: ["PLAYWRIGHT_MEMBER_USERNAME", "PLAYWRIGHT_MEMBER_PASSWORD"],
  },
  {
    role: "CRM Manager",
    prefix: "e2e-mgr",
    name: "E2E Manager",
    keys: ["PLAYWRIGHT_MANAGER_USERNAME", "PLAYWRIGHT_MANAGER_PASSWORD"],
  },
  {
    role: "CRM Inviter",
    prefix: "e2e-inv",
    name: "E2E Inviter",
    keys: ["PLAYWRIGHT_INVITER_USERNAME", "PLAYWRIGHT_INVITER_PASSWORD"],
  },
];

function fail(message) {
  console.error(message);
  process.exit(1);
}

/** A fresh account at `addressOf` its name. Platform usernames are [\w.@+-], at most 30 characters. */
function newAccount(prefix, addressOf) {
  const username = `${prefix}-${randomBytes(4).toString("hex")}`;
  // base64url holds nothing dotenv reads specially; the suffix satisfies rules that want a digit, a capital and a symbol.
  return {
    username,
    email: addressOf(username),
    password: `${randomBytes(18).toString("base64url")}-Aa1`,
  };
}

/** Set KEY=value lines: replaced in place when present, appended otherwise. */
function mergeEnv(text, values) {
  for (const [key, value] of Object.entries(values)) {
    const line = `${key}=${value}`;
    const re = new RegExp(`^${key}=.*$`, "m");
    text = re.test(text)
      ? text.replace(re, () => line)
      : `${text}${text && !text.endsWith("\n") ? "\n" : ""}${line}\n`;
  }
  return text;
}

async function main() {
  const at = (name) => fileURLToPath(new URL(name, import.meta.url));
  const read = (file) => (existsSync(file) ? readFileSync(file, "utf8") : "");
  if (!existsSync(at("../iblai.env")))
    fail(
      "No iblai.env here: run /iblai-vibe-connect --origin http://localhost:3000 from an empty directory, pick the throwaway platform on the connect page (never main), and move its iblai.env here.",
    );
  const iblai = dotenv.parse(read(at("../iblai.env")));
  const org = iblai.PLATFORM || "";
  if (!org || org === "main" || org.startsWith("your-"))
    fail(
      "iblai.env names no throwaway platform: run /iblai-vibe-connect again and pick one, never main.",
    );
  if (!iblai.TOKEN || iblai.TOKEN.startsWith("your-"))
    fail(
      "iblai.env has no TOKEN: run /iblai-vibe-connect again for the platform's Platform API Token.",
    );
  const envFile = at(".env.development");
  let text = read(envFile);
  // An inbox the maintainer reads, for any code the sign-in app emails an account.
  const inbox = (dotenv.parse(text).E2E_INBOX || process.env.E2E_INBOX || "").trim().toLowerCase();
  if (inbox && (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(inbox) || inbox.endsWith("@example.com")))
    fail(
      "E2E_INBOX is not an inbox you read: name one (<you>@<your domain>) in e2e/.env.development, or remove it for example.com addresses.",
    );
  const [local, domain] = inbox.split("@");
  const addressOf = (username) =>
    inbox ? `${local}+${username}@${domain}` : `${username}@example.com`;
  const atInbox = (email) => {
    const [l, d] = String(email).toLowerCase().split("@");
    return !inbox || (d === domain && l.startsWith(`${local}+`));
  };
  let standIns = null;
  if (process.env.E2E_STAND_INS_URL) {
    standIns = URL.canParse(process.env.E2E_STAND_INS_URL)
      ? new URL(process.env.E2E_STAND_INS_URL)
      : null;
    if (standIns?.protocol !== "https:")
      fail(
        "E2E_STAND_INS_URL must be the public https address in front of pnpm e2e:stand-ins: the platform calls it.",
      );
  }
  const api = `https://api.${iblai.DOMAIN || "iblai.app"}/dm/api`;
  const headers = { Authorization: `Api-Token ${iblai.TOKEN}` };
  const call = async (method, path, body, type = "application/json") => {
    const res = await fetch(api + path, {
      method,
      headers: { ...headers, "Content-Type": type },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    });
    return { status: res.status, text: await res.text() };
  };
  const rows = (text) => {
    const json = JSON.parse(text);
    return Array.isArray(json) ? json : (json?.results ?? []);
  };
  const refused = (what, res) =>
    fail(`${what} failed: HTTP ${res.status} ${res.text.slice(0, 300)}`);

  // A Platform API Token acts in one platform; the platform answers 200 only for that one.
  const probe = await call("GET", `/core/platform/users/?platform_key=${org}&page_size=1`);
  if (probe.status !== 200)
    fail(
      `The token is not this platform's Platform API Token (HTTP ${probe.status}): run /iblai-vibe-connect again.`,
    );

  const createUser = async (account, name, role) => {
    const body = {
      schemas: ["urn:ietf:params:scim:schemas:core:2.0:User"],
      userName: account.username,
      name: { formatted: name },
      emails: [{ value: account.email, primary: true }],
      password: account.password,
      active: true,
    };
    for (let attempt = 1; ; attempt++) {
      const res = await call("POST", `/orgs/${org}/scim/v2/Users`, body, "application/scim+json");
      // 201: created. 200: the name already exists — ours only when it answers a retry.
      if (res.status === 201 || (res.status === 200 && attempt > 1)) return JSON.parse(res.text).id;
      if (res.status === 200)
        fail(`${role}: the generated name is taken; run again for a new one.`);
      // 500 right after a create: the account is still propagating; the retry finds it.
      if (res.status !== 500 || attempt === 4) refused(`${role}: creating the account`, res);
      await new Promise((resolve) => setTimeout(resolve, 5_000));
    }
  };

  // The seeded CRM roles are global; the seeded policies are internal and take no members.
  const roleId = async (role) => {
    const res = await call(
      "GET",
      `/core/rbac/roles/?platform_key=${org}&include_global_roles=true&name=${encodeURIComponent(role)}`,
    );
    if (res.status !== 200) refused(`${role}: reading the platform's roles`, res);
    return rows(res.text).find((r) => r.name === role)?.id;
  };
  const grant = async (role, id, userId) => {
    const name = `E2E ${role}`;
    const found = await call(
      "GET",
      `/core/rbac/policies/?platform_key=${org}&name=${encodeURIComponent(name)}`,
    );
    if (found.status !== 200) refused(`${role}: reading the platform's policies`, found);
    const policy = rows(found.text).find((p) => p.name === name);
    const res = policy
      ? await call("PATCH", `/core/rbac/policies/${policy.id}/`, {
          platform_key: org,
          users_to_add: [userId],
        })
      : await call("POST", "/core/rbac/policies/", {
          platform_key: org,
          name,
          role_id: id,
          resources: ["/"],
          users_to_add: [userId],
        });
    if (res.status >= 300) refused(`${role}: granting the role`, res);
  };

  for (const {
    role,
    prefix,
    name,
    keys: [userKey, passKey],
  } of ACCOUNTS) {
    const saved = dotenv.parse(text);
    if (saved[userKey] && saved[passKey] && atInbox(saved[userKey])) {
      console.log(`${role}: already set`);
      continue;
    }
    const isAdmin = role === "admin";
    const id = isAdmin ? null : await roleId(role);
    if (!isAdmin && !id) {
      console.log(`${role}: skipped, the platform has no such role`);
      continue;
    }
    const account = newAccount(prefix, addressOf);
    const userId = await createUser(account, name, role);
    const link = await call("POST", "/core/users/platforms/", {
      user_id: userId,
      platform_key: org,
      active: true,
      is_admin: isAdmin,
    });
    if (link.status >= 300) refused(`${role}: adding the account to the platform`, link);
    // Saved only once the member holds the role.
    if (!isAdmin) await grant(role, id, userId);
    text = mergeEnv(text, { [userKey]: account.email, [passKey]: account.password });
    writeFileSync(envFile, text);
    chmodSync(envFile, 0o600);
    console.log(`${role}: ${saved[userKey] ? "made anew at E2E_INBOX" : "created"}`);
  }

  const saved = dotenv.parse(text);
  console.log(
    saved.PLAYWRIGHT_COMMUNITY_USERNAME && saved.PLAYWRIGHT_COMMUNITY_PASSWORD
      ? "community: already set"
      : "community: not set. Only signing up makes an account that holds just the community platform: sign up once through recruit's sign-in with an address you can read (a plus-address of E2E_INBOX when set), then add PLAYWRIGHT_COMMUNITY_USERNAME (the email) and PLAYWRIGHT_COMMUNITY_PASSWORD to e2e/.env.development.",
  );

  if (!standIns) return;
  const root = standIns.href.replace(/\/+$/, "");
  // The admin's platform name is the address's last plus part.
  const admin = saved.PLAYWRIGHT_USERNAME.split("@")[0].split("+").pop();
  const servers = `/ai-mentor/orgs/${org}/users/${admin}/mcp-servers/`;
  for (const [name, url] of [
    // No `?tools=`: the stand-ins offer the seven by default, and their list alone passes the
    // platform's 200-character address.
    ["E2E Apify stand-in", `${root}/apify`],
    ["E2E Mail stand-in", `${root}/mail`],
  ]) {
    const listed = await call("GET", `${servers}?page_size=100&search=${encodeURIComponent(name)}`);
    if (listed.status !== 200) refused(`${name}: reading the platform's connectors`, listed);
    const known = rows(listed.text).find((server) => server.name === name);
    const res = known
      ? await call("PATCH", `${servers}${known.id}/`, { url })
      : await call("POST", servers, {
          name,
          url,
          transport: "streamable_http",
          auth_type: "none",
          auth_scope: "platform",
        });
    if (res.status >= 300) refused(`${name}: saving the connector`, res);
    // The platform lists its tools as a chat would reach them; never print the record, which can hold credentials.
    const verified = await call(
      "POST",
      `${servers}${known?.id ?? JSON.parse(res.text).id}/verify/`,
    );
    const { tools, tools_error } = verified.status === 200 ? JSON.parse(verified.text) : {};
    if (!tools?.length)
      fail(
        `${name}: the platform reaches no tools there (${tools_error ?? `HTTP ${verified.status}`}): is pnpm e2e:stand-ins running behind ${standIns.host}?`,
      );
    console.log(`${name}: registered, ${tools.length} tools`);
  }
}

if (process.argv[1] && realpathSync(process.argv[1]) === fileURLToPath(import.meta.url))
  await main().catch((error) =>
    fail(`${error.message}${error.cause ? ` (${error.cause.message ?? error.cause})` : ""}`),
  );
