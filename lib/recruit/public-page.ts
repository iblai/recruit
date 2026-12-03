/**
 * The public side (R6; contracts/public-side.md): `/p/<platform>/<slug>` read per request from the
 * platform's public form read, with no credential and no cache, and branded from the settings
 * `proxy.ts` forwarded. The community platform answers from the sample; its form sends nothing.
 */
import type { Metadata } from "next";
import { CRM_APP } from "@/lib/crm/app";
import type { PublicWebForm } from "@/lib/crm/types";
import config from "@/lib/iblai/config";
import { isSampleOrg } from "@/lib/iblai/house-journeys";
import { isHashLike } from "@/lib/iblai/tenant";
import { adTags, type AdTags } from "@/lib/recruit/ad-tags";
import { fromPublicWebForm, isHttps, type LandingPage } from "@/lib/recruit/landing-pages";
import {
  DEFAULT_ACCENT,
  isHexColor,
  readRecruitSettings,
  readableAccent,
} from "@/lib/recruit/org-settings";
import { NOT_FOUND, samplePublicForm, samplePublicSettings } from "@/lib/recruit/sample/respond";
import type { PublicSettings } from "@/lib/security/policy";

/** The institution as its pages show it (pub-21). */
export interface Branding {
  name: string;
  logoUrl: string;
  accentColor: string;
  contactEmail: string;
}

export type PublicPage =
  | {
      state: "page";
      page: LandingPage;
      branding: Branding;
      chatSrc?: string;
      /** The platform's ad tags, loaded only once the visitor allows them (FR-121). */
      tags?: AdTags;
      sample: boolean;
    }
  | { state: "unavailable" }
  | { state: "failed" };

const str = (v: unknown) => (typeof v === "string" ? v.trim() : "");
const https = (url: string) => (isHttps(url) ? url : "");

/**
 * Recruit's Branding, else the platform's own name and logo, the blue accent and its support email;
 * the accent darkened where white text would not read on it.
 */
export function pageBranding(settings: PublicSettings | null, platform: string): Branding {
  const recruit = readRecruitSettings(settings?.metadata);
  const root = settings?.metadata ?? {};
  const own = str(settings?.platform_name);
  const accent = str(recruit.accentColor);
  return {
    name: str(recruit.institutionName) || (isHashLike(own) ? "" : own) || platform,
    logoUrl: https(str(recruit.logoUrl)) || https(str(root.logo)) || https(str(root.light_logo)),
    accentColor: readableAccent(isHexColor(accent) ? accent : DEFAULT_ACCENT),
    contactEmail: str(recruit.contactEmail) || str(root.support_email),
  };
}

/** The platform's public read of a page; it serves only published forms of the app asked for. */
export const publicFormUrl = (platform: string, slug: string) =>
  `${config.dmUrl()}/api/crm/orgs/${encodeURIComponent(platform)}/web-forms/${encodeURIComponent(slug)}/?app=${CRM_APP}`;

/**
 * A page's state for this request (contracts/public-side.md): an unknown address, a draft,
 * another app's form or an inactive platform are all "unavailable"; a platform that fails or
 * throttles, here or in the proxy's read of its settings (`null`), is "failed".
 */
export async function readPublicPage(
  platform: string,
  slug: string,
  settings: PublicSettings | null,
  now = new Date(),
): Promise<PublicPage> {
  if (!platform || !slug) return { state: "unavailable" };
  if (isSampleOrg(platform)) {
    const form = samplePublicForm(slug, now);
    if (form === NOT_FOUND) return { state: "unavailable" };
    const branding = pageBranding(samplePublicSettings(platform), platform);
    return { state: "page", page: fromPublicWebForm(form), branding, sample: true };
  }
  if (settings === null) return { state: "failed" };
  let form: PublicWebForm;
  try {
    const res = await fetch(publicFormUrl(platform, slug), {
      headers: { Accept: "application/json" },
      cache: "no-store",
    });
    if (res.status === 404 || res.status === 403) return { state: "unavailable" };
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    form = await res.json();
    if (!Array.isArray(form?.fields)) throw new Error("the answer is not a form");
  } catch (error) {
    console.error(`[public page] "${slug}" of platform "${platform}" did not load: ${error}`);
    return { state: "failed" };
  }
  if (form.app !== CRM_APP) return { state: "unavailable" };
  const recruit = readRecruitSettings(settings.metadata);
  const agent = recruit.studentAgentId;
  return {
    state: "page",
    page: fromPublicWebForm(form),
    branding: pageBranding(settings, platform),
    // Recruit set up: its chat sits on the page (pub-27).
    ...(typeof agent === "string" && agent
      ? {
          chatSrc: `/chat/${encodeURIComponent(platform)}?page=${encodeURIComponent(slug)}&frame=page`,
        }
      : {}),
    tags: adTags(recruit),
    sample: false,
  };
}

/** A page's link preview and search-engine rule (pub-22, pub-23); `unavailable` is any other's tab. */
export function pageMetadata(result: PublicPage, unavailable: string): Metadata {
  if (result.state !== "page")
    return { title: { absolute: unavailable }, robots: { index: false, follow: false } };
  const { page, branding, sample } = result;
  const hero = https(page.heroImageUrl.trim());
  return {
    title: { absolute: `${page.title} · ${branding.name}` },
    description: page.subheadline || page.headline,
    openGraph: {
      type: "website",
      title: page.headline,
      ...(page.subheadline ? { description: page.subheadline } : {}),
      ...(hero ? { images: [hero] } : {}),
    },
    // The community platform's sample is no school's page.
    ...(sample ? { robots: { index: false, follow: false } } : {}),
  };
}
