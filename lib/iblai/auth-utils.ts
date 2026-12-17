/**
 * Sign-in, sign-out and platform switches, through the SDK's helpers and the same hosted
 * round trip the OS uses (`login.<domain>/login?app=…&redirect-to=…&tenant=…`). The browser
 * goes to the sign-in app directly: recruit's server holds no sign-in hop (constitution II).
 */
import {
  redirectToAuthSpa as sdkRedirectToAuthSpa,
  handleLogout as sdkHandleLogout,
  handleTenantSwitch as sdkHandleTenantSwitch,
  clearCurrentTenantCookie,
} from "@iblai/iblai-js/web-utils";
import config from "@/lib/iblai/config";
import { isTauri, readShell } from "@/lib/iblai/native";

export const LOCAL_STORAGE_KEYS = {
  CURRENT_TENANT: "current_tenant",
  USER_DATA: "userData",
  TENANTS: "tenants",
  TENANT: "tenant",
  AXD_TOKEN: "axd_token",
  AXD_TOKEN_EXPIRES: "axd_token_expires",
  DM_TOKEN: "dm_token",
  DM_TOKEN_EXPIRES: "dm_token_expires",
  REDIRECT_TO: "redirect-to",
  VISITING_TENANT: "visiting_tenant",
} as const;

const QUERY_PARAMS = { app: "app", redirectTo: "redirect-to", tenant: "tenant" } as const;

/** A session token that has not expired. */
export function hasNonExpiredAuthToken(): boolean {
  if (typeof window === "undefined") return false;
  if (!localStorage.getItem(LOCAL_STORAGE_KEYS.AXD_TOKEN)) return false;
  const expiry = localStorage.getItem(LOCAL_STORAGE_KEYS.AXD_TOKEN_EXPIRES);
  return !expiry || new Date(expiry) > new Date();
}

/** To the sign-in app (or out, then in again); the signature the SDK's providers expect. */
export async function redirectToAuthSpa(
  redirectTo?: string,
  platformKey?: string,
  logout = false,
  saveRedirect = true,
  explicitUserAction = false,
) {
  // A locked build signs in to its own platform only (nat-21).
  const { locked } = await readShell();
  return sdkRedirectToAuthSpa({
    redirectTo,
    platformKey: locked || platformKey,
    logout,
    saveRedirect,
    forceRedirect: explicitUserAction,
    authUrl: config.authUrl(),
    appName: config.iblPlatform(),
    queryParams: QUERY_PARAMS,
    redirectPathStorageKey: LOCAL_STORAGE_KEYS.REDIRECT_TO,
    hasNonExpiredAuthToken,
    isNativeApp: isTauri,
    scheme: config.tauriCustomScheme(),
  });
}

/** Sign out through the sign-in app, back to recruit's address. */
export function handleLogout() {
  sdkHandleLogout({
    authUrl: config.authUrl(),
    redirectUrl: config.appUrl(),
    tenantStorageKey: LOCAL_STORAGE_KEYS.TENANT,
  });
}

/** Sign in again for `tenantKey`, telling the other tabs; recruit's root then opens it. */
export function handleTenantSwitch(tenantKey: string, saveRedirect = false) {
  return sdkHandleTenantSwitch(tenantKey, {
    authUrl: config.authUrl(),
    redirectUrl: config.appUrl(),
    redirectPathStorageKey: LOCAL_STORAGE_KEYS.REDIRECT_TO,
    tenantStorageKey: LOCAL_STORAGE_KEYS.TENANT,
    queryParams: { tenant: QUERY_PARAMS.tenant, redirectTo: QUERY_PARAMS.redirectTo },
    saveRedirect,
    clearCurrentTenantCookie,
  });
}
