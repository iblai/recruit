/**
 * `/chat/<platform>` for this request (FR-131, FR-134, contracts/public-side.md): whether Recruit
 * answers there, under which brand, and what it is told about where the visitor is. Read from the
 * settings `proxy.ts` forwarded and, for `?page=`, the page's own public read; nothing else.
 */
import type { Metadata } from "next";
import { isSampleOrg } from "@/lib/iblai/house-journeys";
import { eventIsOpen, eventWhen, SLUG_RE } from "@/lib/recruit/landing-pages";
import { cleanOrigins, readRecruitSettings } from "@/lib/recruit/org-settings";
import { pageBranding, readPublicPage, type Branding } from "@/lib/recruit/public-page";
import type { PublicSettings } from "@/lib/security/policy";

export type PublicChat =
  | { state: "unavailable" }
  | { state: "failed" }
  | {
      state: "chat";
      agentId: string;
      branding: Branding;
      /** Its tools are connected: it can sign people up and bring in a counselor (chat-02). */
      tools: boolean;
      /** What Recruit is told about where the visitor is (chat-12 to chat-14). */
      pageContent: string;
      page?: string;
      websiteOrigins: string[];
    };

const str = (v: unknown) => (typeof v === "string" ? v.trim() : "");

/** The chat for `platform`, told about page `slug` (framed in it when `framed`). */
export async function readPublicChat(
  platform: string,
  settings: PublicSettings | null,
  slug: string,
  framed: boolean,
  now = new Date(),
): Promise<PublicChat> {
  // The community platform hosts no agent the public talks to.
  if (!platform || isSampleOrg(platform)) return { state: "unavailable" };
  if (settings === null) return { state: "failed" };
  const recruit = readRecruitSettings(settings.metadata);
  const agentId = str(recruit.studentAgentId);
  if (!agentId) return { state: "unavailable" };
  const branding = pageBranding(settings, platform);
  // The school's own address: the branding's fallback is the platform's support email.
  const email = str(recruit.contactEmail);
  let pageContent = `The visitor is on the website of ${branding.name}.${email ? ` The admissions office's email is ${email}.` : ""}`;
  let page: string | undefined;
  const read = SLUG_RE.test(slug) ? await readPublicPage(platform, slug, settings, now) : null;
  if (read?.state === "page") {
    const p = read.page;
    const event = p.event
      ? ` It is an event: ${eventWhen(p.event)}${p.event.place ? `, ${p.event.place}` : ""} (event "${p.slug}").`
      : "";
    // The lessons as the visitor reads them, so a question about one is answered from its text.
    const course = p.course
      ? ` The page is a short taster course. Its lessons:\n${p.course.lessons
          .map((l, i) => `${i + 1}. ${l.title}\n${l.body.join("\n")}`)
          .join("\n\n")}`
      : "";
    const where = !framed
      ? `They came from the page "${p.title}".`
      : !p.event || eventIsOpen(p.event, now)
        ? `They are on the page "${p.title}"; its sign-up form is on that page, beside this chat.`
        : `They are on the page "${p.title}"; sign-ups on it have closed.`;
    pageContent = `${pageContent} ${where}${event}${course}`;
    page = p.slug;
  }
  return {
    state: "chat",
    agentId,
    branding,
    tools: !!recruit.studentMcpServerId,
    pageContent,
    ...(page && { page }),
    websiteOrigins: cleanOrigins(recruit.websiteOrigins),
  };
}

/** The tab, and no index for any chat page (chat-17). */
export function chatMetadata(chat: PublicChat, title: string, unavailable: string): Metadata {
  return {
    title: { absolute: chat.state === "chat" ? `${title} · ${chat.branding.name}` : unavailable },
    robots: { index: false, follow: false },
  };
}
