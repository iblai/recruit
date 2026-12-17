import { randomBytes } from "node:crypto";
import type { Page } from "@playwright/test";
import type { Deal, Person, Pipeline } from "../../lib/crm/types";
import { platformOf } from "./agents";
import type { Crm } from "./crm";
import { stamp } from "./session";

/**
 * The `sis` journey's records (spec 003, research R17): `E2E` students at example.com addresses of
 * the run's own, an invitation the platform sends before recruit does, and a student's account made
 * by SCIM under a key the admin mints and revokes, so no test waits on an inbox. The invitations and
 * the accounts stay on the throwaway platform (plan, Complexity Tracking). No key or password is
 * printed.
 */

const enc = encodeURIComponent;
const run = stamp();
let made = 0;

/** An address of this run's own: `e2e-sis-<run>-<n>@example.com`. */
export const sisAddress = () => `e2e-sis-${run}-${++made}@example.com`;

let funnel: Promise<Pipeline> | undefined;
/** The run's own funnel: an open stage, then Enrolled and Withdrawn, as the stepper and the board show them. */
export function sisFunnel(crm: Crm): Promise<Pipeline> {
  return (funnel ??= (async () => {
    const code = `e2e-sis-${run}`;
    const made = await crm.call<Pipeline>("POST", "/pipelines/", {
      name: `E2E SIS Funnel ${run}`,
      code,
    });
    const stages = [
      { name: "E2E Applied", code: "applied", probability: 45 },
      { name: "E2E Enrolled", code: "enrolled", probability: 100, is_won: true },
      { name: "E2E Withdrawn", code: "withdrawn", probability: 0, is_lost: true },
    ];
    for (const [i, stage] of stages.entries())
      await crm.call("POST", `/pipelines/${made.id}/stages/`, { ...stage, sort_order: i });
    return crm.call<Pipeline>("GET", `/pipelines/${made.id}/`);
  })());
}

type Closing = "enrolled" | "open" | "withdrawn";

/** A word of a class's own, in each of its applications' titles, so a search finds the class alone. */
export const sisClass = () => `class${stamp()}`;

/**
 * An application of `person` in the run's funnel, enrolled unless asked otherwise; `group` puts a
 * class's word in its title.
 */
export async function applicationOf(
  crm: Crm,
  person: Pick<Person, "id">,
  application: Closing = "enrolled",
  group?: string,
): Promise<Deal> {
  const { id: pipeline, stages } = await sisFunnel(crm);
  const opened = await crm.call<Deal>("POST", "/deals/", {
    title: `E2E SIS Application ${run}-${++made}${group ? ` ${group}` : ""}`,
    person: person.id,
    pipeline,
    stage: stages.find((s) => s.code === "applied")!.id,
  });
  if (application === "enrolled") return crm.call<Deal>("POST", `/deals/${opened.id}/won/`, {});
  if (application === "withdrawn")
    return crm.call<Deal>("POST", `/deals/${opened.id}/lost/`, { lost_reason: "E2E withdrawn" });
  return opened;
}

/**
 * An `E2E` prospect with one application in the run's funnel, enrolled unless asked otherwise.
 * `email: null` makes one without a primary email; `doNotContact` marks it Do not contact.
 */
export async function student(
  crm: Crm,
  {
    email = sisAddress(),
    doNotContact = false,
    application = "enrolled",
    group,
  }: { email?: string | null; doNotContact?: boolean; application?: Closing; group?: string } = {},
): Promise<{ person: Person; deal: Deal }> {
  const person = await crm.call<Person>("POST", "/persons/", {
    name: `E2E SIS Student ${run}-${++made}`,
    ...(email ? { primary_email: email } : {}),
    ...(doNotContact ? { metadata: { opted_out: true } } : {}),
  });
  return { person, deal: await applicationOf(crm, person, application, group) };
}

/** An invitation the platform sends before recruit's, so recruit meets its 409 (sis-05). */
export const inviteFirst = (crm: Crm, person: string) =>
  crm.call("POST", `/persons/${person}/invite/`, {});

/** The prospect once the platform links it to an account: 90 s at most (SC-005). */
export async function linked(crm: Crm, person: string, within = 90_000): Promise<Person> {
  const until = Date.now() + within;
  for (;;) {
    const found = await crm.call<Person>("GET", `/persons/${person}/`);
    if (found.platform_user != null) return found;
    if (Date.now() > until)
      throw new Error(`prospect ${person} is not linked to an account after ${within / 1000} s`);
    await new Promise((resolve) => setTimeout(resolve, 3_000));
  }
}

/** The platform's users side of the journey, as the admin's page reaches it. */
export async function sisPlatform(admin: Page, platform: string) {
  const dm = await platformOf(admin, platform);

  /**
   * A student's account at `email`, made by SCIM as `pnpm e2e:accounts` makes one. The key is the
   * admin's own, minted for the call and revoked after: one limited to the CRM User policy can't
   * make users. Never `platform_orgs`.
   */
  async function account(email: string): Promise<{ username: string }> {
    const keyName = `e2e-sis-scim-${stamp()}`;
    const minted = await dm.call<{ key?: string }>("POST", "/api/core/platform/api-tokens/", {
      name: keyName,
      platform_key: platform,
    });
    if (!minted?.key) throw new Error(`the platform returned no key for ${keyName}`);
    // Platform usernames are [\w.@+-], at most 30 characters.
    const username = `e2e-sis-${randomBytes(4).toString("hex")}`;
    try {
      for (let attempt = 1; ; attempt++) {
        const response = await admin.request.post(
          `${dm.dm}/api/orgs/${enc(platform)}/scim/v2/Users`,
          {
            headers: {
              Authorization: `Api-Token ${minted.key}`,
              "Content-Type": "application/scim+json",
            },
            data: JSON.stringify({
              schemas: ["urn:ietf:params:scim:schemas:core:2.0:User"],
              userName: username,
              name: { formatted: `E2E SIS ${username}` },
              emails: [{ value: email, primary: true }],
              password: `${randomBytes(18).toString("base64url")}-Aa1`,
              active: true,
            }),
          },
        );
        // 201: made. 200: the name exists, which is ours only when it answers a retry.
        if (response.status() === 201 || (response.status() === 200 && attempt > 1))
          return { username };
        // 500 right after a create: the account is still settling; the retry finds it.
        if (response.status() !== 500 || attempt === 4)
          throw new Error(`SCIM: making ${username} → HTTP ${response.status()}`);
        await new Promise((resolve) => setTimeout(resolve, 5_000));
      }
    } finally {
      await dm.dropKey(keyName);
    }
  }

  /** The platform's user at `email`, as the admin lists the platform's users. */
  async function user(email: string): Promise<Record<string, unknown> | undefined> {
    const page = await dm.call<{ results?: Record<string, unknown>[] }>(
      "GET",
      `/api/core/platform/users/?platform_key=${enc(platform)}&query=${enc(email)}&page_size=20`,
    );
    return (page?.results ?? []).find(
      (u) => String(u.email ?? "").toLowerCase() === email.toLowerCase(),
    );
  }

  return { account, user };
}
