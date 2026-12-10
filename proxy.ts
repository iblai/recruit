import type { NextRequest } from "next/server";
import { applyCsp } from "@iblai/iblai-js/security/next";
import {
  encodeSettings,
  policyFor,
  publicRoute,
  SETTINGS_HEADER,
  settingsUrl,
  type PublicSettings,
} from "@/lib/security/policy";
import { keptRead } from "@/lib/iblai/kept";
import { retryThrottled, throttledWait } from "@/lib/iblai/throttle";

/** The platform's answer to a settings read: `{}` when it has none; a failure throws. */
async function settingsOf(platform: string): Promise<PublicSettings> {
  const res = await retryThrottled(
    () =>
      fetch(settingsUrl(platform), {
        headers: { Accept: "application/json" },
        cache: "no-store",
      }),
    throttledWait,
  );
  // An unknown or inactive platform.
  if (res.status === 404 || res.status === 403) return {};
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const body: unknown = await res.json();
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    throw new Error("the answer is not a JSON object");
  }
  return body;
}

/** A platform's public settings, read with no credential and kept a minute: null when the read failed. */
async function readPublicSettings(platform: string): Promise<PublicSettings | null> {
  if (!platform) return {};
  try {
    return await keptRead(`settings ${platform}`, () => settingsOf(platform));
  } catch (error) {
    console.error(`[proxy] The public settings of platform "${platform}" did not load: ${error}`);
    return null;
  }
}

/** Every page's nonce policy and frame rule (constitution II); a public page also gets its platform's settings. */
export async function proxy(request: NextRequest) {
  const route = publicRoute(request.nextUrl.pathname);
  const requestHeaders = new Headers(request.headers);
  const settings = route ? await readPublicSettings(route.platform) : null;
  if (route) requestHeaders.set(SETTINGS_HEADER, encodeSettings(settings));
  return applyCsp(request, {
    requestHeaders,
    // `next dev` only reports, so React Refresh and the error overlay run; a build enforces.
    mode: process.env.NODE_ENV === "development" ? "report-only" : undefined,
    ...policyFor(route, settings),
  });
}

export const config = {
  // Not static files, the image optimizer or the tool endpoints.
  matcher: [
    "/((?!_next/static|_next/image|api/mcp|.*\\.(?:png|jpg|jpeg|gif|svg|ico|webp|avif|woff2?|css|js|map)$).*)",
  ],
};
