/**
 * Ad measurement on landing pages (FR-121): the Google tag and Meta Pixel a platform set, the policy
 * hosts they need, the visitor's choice that gates them, and all they are told (first-recruit-reference.md,
 * Ad tags). Pure.
 */
import type { RecruitSettings } from "@/lib/recruit/org-settings";

export interface AdTags {
  googleTagId?: string;
  /** `AW-…/label`: the Ads conversion a sign-up reports, only with an `AW-` tag (brand-07). */
  sendTo?: string;
  metaPixelId?: string;
}

export const isGoogleTagId = (v: unknown): v is string =>
  typeof v === "string" && /^(G|AW|GT)-[A-Z0-9]{4,20}$/.test(v);
export const isAdsLabel = (v: unknown): v is string =>
  typeof v === "string" && /^[A-Za-z0-9_-]{4,40}$/.test(v);
export const isMetaPixelId = (v: unknown): v is string =>
  typeof v === "string" && /^\d{5,20}$/.test(v);

/** The tags a platform set that are safe to load; anything invalid is dropped. */
export function adTags(s: RecruitSettings): AdTags {
  const out: AdTags = {};
  if (isGoogleTagId(s.googleTagId)) {
    out.googleTagId = s.googleTagId;
    if (s.googleTagId.startsWith("AW-") && isAdsLabel(s.googleAdsLabel))
      out.sendTo = `${s.googleTagId}/${s.googleAdsLabel}`;
  }
  if (isMetaPixelId(s.metaPixelId)) out.metaPixelId = s.metaPixelId;
  return out;
}

/** The policy hosts the set tags need beyond the app's own. */
export function adTagHosts(t: AdTags): { connectSrc: string[]; frameSrc: string[] } {
  const connectSrc: string[] = [];
  const frameSrc: string[] = [];
  if (t.googleTagId) {
    // Google's list for a Google tag, a property linked to Ads included (tag-platform/security/guides/csp).
    connectSrc.push(
      "https://*.googletagmanager.com",
      "https://*.google-analytics.com",
      "https://*.google.com",
      "https://*.g.doubleclick.net",
      "https://pagead2.googlesyndication.com",
    );
    frameSrc.push("https://www.googletagmanager.com");
    if (t.googleTagId.startsWith("AW-")) {
      connectSrc.push("https://www.googleadservices.com", "https://ad.doubleclick.net");
      frameSrc.push("https://td.doubleclick.net");
    }
  }
  if (t.metaPixelId) connectSrc.push("https://www.facebook.com");
  return { connectSrc, frameSrc };
}

/** Where a visitor's Allow or No thanks is kept on the device, per platform (data-model.md, On the device). */
export const choiceKey = (platform: string) => `recruit:ad-tags:${platform}`;

/** The session keys a signed-in staff member's browser holds on this site (lib/iblai/auth-utils.ts). */
export const STAFF_KEYS = ["axd_token", "dm_token"];

/** What a page does with its tags: ask until the visitor chooses; never for staff, a decline or no tag (brand-09, pub-31). */
export function tagGate(tags: AdTags, staff: boolean, choice: string | null): "off" | "ask" | "on" {
  if (staff || choice === "decline" || !(tags.googleTagId || tags.metaPixelId)) return "off";
  return choice === "allow" ? "on" : "ask";
}

/** One call to a tag: `gtag(…)` or `fbq(…)`. */
export type TagCall = ["gtag" | "fbq", ...unknown[]];

/**
 * A page view (pub-29), after turning off what would read the form on its own: Google's user data
 * for ads, and the Pixel's automatic events.
 */
export function viewCalls(t: AdTags, now = new Date()): TagCall[] {
  const calls: TagCall[] = [];
  if (t.googleTagId)
    calls.push(
      ["gtag", "consent", "default", { ad_user_data: "denied" }],
      ["gtag", "js", now],
      ["gtag", "config", t.googleTagId],
    );
  if (t.metaPixelId)
    calls.push(
      ["fbq", "set", "autoConfig", false, t.metaPixelId],
      ["fbq", "init", t.metaPixelId],
      ["fbq", "track", "PageView"],
    );
  return calls;
}

/** A sign-up (pub-30): one lead when the platform filed it as new, and never a form answer. */
export function leadCalls(t: AdTags, created: boolean): TagCall[] {
  if (!created) return [];
  const calls: TagCall[] = [];
  if (t.googleTagId) calls.push(["gtag", "event", "generate_lead"]);
  if (t.sendTo) calls.push(["gtag", "event", "conversion", { send_to: t.sendTo }]);
  if (t.metaPixelId) calls.push(["fbq", "track", "Lead"]);
  return calls;
}

/** Which tags the footer names (pub-29). */
export const tagKinds = (t: AdTags) =>
  t.googleTagId && t.metaPixelId ? "both" : t.googleTagId ? "google" : "meta";
