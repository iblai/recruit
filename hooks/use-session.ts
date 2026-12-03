"use client";

import { useMemo } from "react";
import { useParams } from "next/navigation";
import {
  findTenant,
  isTenantAdmin,
  readTenants,
  readUserData,
  tenantHref,
  type TenantEntry,
  type UserData,
} from "@/lib/iblai/tenant";

export interface Session {
  /** The platform in the address (`/platform/[tenantKey]`). */
  tenantKey: string;
  username: string;
  email: string;
  userId: number | null;
  displayName: string;
  user: UserData | null;
  /** Admin of the platform in the address. */
  isAdmin: boolean;
  tenants: TenantEntry[];
  currentTenant?: TenantEntry;
  /** A path inside the current platform. */
  href: (path?: string) => string;
}

/**
 * The signed-in user and the platform in the address, read from the session the sign-in stored.
 * Everything under `/platform/[tenantKey]` renders after the providers checked the session, so the
 * values hold for the life of the page.
 */
export function useSession(): Session {
  const params = useParams<{ tenantKey?: string }>();
  const tenantKey = params?.tenantKey ? decodeURIComponent(params.tenantKey) : "";

  return useMemo(() => {
    const user = readUserData();
    return {
      tenantKey,
      username: user?.user_nicename ?? "",
      email: user?.user_email ?? "",
      userId: typeof user?.user_id === "number" ? user.user_id : null,
      displayName: user?.user_fullname || user?.user_display_name || user?.user_nicename || "",
      user,
      isAdmin: isTenantAdmin(tenantKey),
      tenants: readTenants(),
      currentTenant: findTenant(tenantKey),
      href: (path = "") => tenantHref(tenantKey, path),
    };
  }, [tenantKey]);
}
