import { expect, type Page } from "@playwright/test";
import type { Paginated, Pipeline } from "../../lib/crm/types";
import { settingsOf } from "./agents";
import type { Crm } from "./crm";
import { APP_HOST, APP_URL, home } from "./session";

/**
 * Recruit's side of the journeys: the agent set up as an admin sets it up, its turns from a page
 * stood in for at the socket, and the addresses a signed-out visitor opens.
 */

/** Recruit's id: the one set up, else set up now on Recruit's page, as an admin does. */
export async function recruitOf(page: Page, crm: Crm, platform: string): Promise<string> {
  const saved = (await settingsOf(crm)).studentAgentId;
  if (saved) return saved;
  await page.goto(`${APP_HOST}${home(platform)}/recruit`);
  await page.getByRole("button", { name: "Set up Recruit", exact: true }).click();
  await expect(
    page.locator("[data-sonner-toast]").filter({ hasText: "Recruit is set up" }),
  ).toBeVisible({ timeout: 180_000 });
  const made = (await settingsOf(crm)).studentAgentId;
  if (!made) throw new Error("Setup saved no Recruit");
  return made;
}

/** The chat page at recruit's one address; `query` names a page, framed in it or not (`?page=<slug>&frame=page`). */
export const chatUrl = (platform: string, query = "") =>
  `${APP_URL}/chat/${encodeURIComponent(platform)}${query}`;

/**
 * SDK defect, allowed until its fix: in a browser signed in to recruit, the visitor chat asks for that staff
 * member's memory status and disclaimers with no token (401), as web-utils' `useMentorSettings` and
 * `useUserAgreement` read `useUsername()`, not `Chat`'s `username={null}`. Remove with the fix.
 */
export const STAFF_LOOKUPS = [
  /status of 401 .*\/ai-mentor\/orgs\/[^/]+\/users\/[^/]+\/(memsearch-status|disclaimers)\/$/,
  // The data layer's log of each, and RTK Query's of the error thrown: another 401 still fails on its address.
  /^\{"context":"iblFetchBaseQuery","url":"\/api\/ai-mentor\/orgs\/[^/]+\/users\/[^/]+\/(memsearch-status|disclaimers)\/"/,
  /^\{status: 401, data: Object\} /,
];

/** A public page at recruit's one address. */
export const publicUrl = (platform: string, slug: string) =>
  `${APP_URL}/p/${encodeURIComponent(platform)}/${slug}`;

/** A page's chat frame left empty, for a test not about the chat: no SDK and no anonymous calls. */
export async function withoutChat(page: Page) {
  const app = new URL(APP_URL).origin;
  await page.route(
    (url) => url.origin === app && url.pathname.startsWith("/chat/"),
    (route) =>
      route.fulfill({
        contentType: "text/html",
        body: '<!doctype html><html lang="en"><title>E2E chat</title></html>',
      }),
  );
}

/** A turn's answer at the agents' chat socket: its text, a refusal before it starts, or none at all. */
export type TurnAnswer = string | { error: string; status: number } | null;

/**
 * Recruit's turns from this page answered at the socket (lib/recruit/agent-turn.ts), the platform
 * never asked: each with `answer` as it stands when the page asks, which a test may change between
 * turns; `sent` holds the frames the page sent, their prompts among them.
 */
export async function recruitTurns(page: Page, answer: TurnAnswer) {
  const turns = {
    answer,
    sent: [] as { prompt?: string; metadata?: Record<string, unknown> }[],
  };
  await page.routeWebSocket(/\/ws\/langflow\//, (ws) => {
    ws.onMessage((message) => {
      const frame = JSON.parse(String(message)) as (typeof turns.sent)[number] & {
        session_id?: string;
      };
      turns.sent.push(frame);
      const { session_id } = frame;
      const reply = turns.answer;
      if (reply === null) return;
      if (typeof reply !== "string")
        return ws.send(
          JSON.stringify({ session_id, error: reply.error, status_code: reply.status }),
        );
      ws.send(JSON.stringify({ session_id, data: reply }));
      ws.send(JSON.stringify({ session_id, eos: true }));
    });
  });
  return turns;
}

/** The platform's default funnel, made for the run when the platform has none. */
export async function defaultFunnel(crm: Crm) {
  const { results } = await crm.call<Paginated<Pipeline>>("GET", "/pipelines/?is_default=true");
  if (results[0]) return results[0];
  const code = `e2e-default-${Date.now().toString(36)}`;
  const made = await crm.call<Pipeline>("POST", "/pipelines/", {
    name: `E2E Default Funnel ${code}`,
    code,
  });
  await crm.call("POST", `/pipelines/${made.id}/stages/`, {
    name: "E2E Inquiry",
    code: "e2e-0",
    sort_order: 0,
    probability: 10,
  });
  return crm.call<Pipeline>("PATCH", `/pipelines/${made.id}/`, { is_default: true });
}
