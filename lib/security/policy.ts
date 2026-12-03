/**
 * The per-request content policy's pure half (contracts/public-side.md): which page an address
 * names, what `applyCsp` adds for it, and the platform's public settings `proxy.ts` forwards.
 */
import type { CspConfig } from "@iblai/iblai-js/security/next";
import config from "@/lib/iblai/config";
import { adTagHosts, adTags } from "@/lib/recruit/ad-tags";
import { cleanOrigins, readRecruitSettings } from "@/lib/recruit/org-settings";

/** The request header that hands a public page its platform's public settings. */
export const SETTINGS_HEADER = "x-platform-settings";

/** The platform's media bucket: the chat and Sources upload straight to it. */
const MEDIA_BUCKET = "https://iblai-app-dm-media.s3.amazonaws.com";

/** The platform's public read, made with no credential. */
export type PublicSettings = {
  platform_key?: string;
  platform_name?: string;
  metadata?: Record<string, unknown>;
};

export type PublicRoute = { kind: "chat" | "page"; platform: string };

/** `/chat/<platform>` or `/p/<platform>/<slug>`, else null; a key that doesn't decode is "". */
export function publicRoute(pathname: string): PublicRoute | null {
  const m = /^\/(?:chat\/([^/]+)|p\/([^/]+)\/[^/]+)$/.exec(pathname);
  if (!m) return null;
  return { kind: m[1] ? "chat" : "page", platform: decoded(m[1] ?? m[2]) };
}

function decoded(segment: string): string {
  try {
    return decodeURIComponent(segment);
  } catch {
    return "";
  }
}

/** Where a platform's public settings are read, as the first recruit read them. */
export const settingsUrl = (platform: string) =>
  `${config.dmUrl()}/api/core/orgs/${encodeURIComponent(platform)}/metadata/`;

/** What `applyCsp` adds for a page; `settings` is null when the read failed. */
export function policyFor(
  route: PublicRoute | null,
  settings: PublicSettings | null,
): Pick<CspConfig, "frameAncestors" | "connectSrc" | "frameSrc"> {
  if (!route) return { frameAncestors: "none", connectSrc: [MEDIA_BUCKET] };
  const recruit = readRecruitSettings(settings?.metadata);
  // The SDK adds 'self' to a list of frame ancestors.
  if (route.kind === "chat") {
    return { frameAncestors: cleanOrigins(recruit.websiteOrigins), connectSrc: [MEDIA_BUCKET] };
  }
  // A landing page stays open to framing for its embed snippet.
  const tags = adTagHosts(adTags(recruit));
  return {
    frameAncestors: false,
    connectSrc: [MEDIA_BUCKET, ...tags.connectSrc],
    frameSrc: tags.frameSrc,
  };
}

/** The header's value: base64 JSON, as a header carries no UTF-8; null for a failed read. */
export const encodeSettings = (settings: PublicSettings | null) =>
  Buffer.from(JSON.stringify(settings)).toString("base64");

/** What `proxy.ts` forwarded to a public page: `{}` when the platform has none, null when the read failed. */
export function forwardedSettings(headers: Pick<Headers, "get">): PublicSettings | null {
  const value = headers.get(SETTINGS_HEADER);
  if (value === null)
    throw new Error(`No ${SETTINGS_HEADER} header: proxy.ts did not run for this page`);
  return JSON.parse(Buffer.from(value, "base64").toString());
}
