"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { LoadingScreen } from "@/components/loading-screen";
import { landingPath } from "@/lib/iblai/house-journeys";
import { shell } from "@/lib/iblai/native";
import { readStoredTenantKey, readTenants, tenantHref } from "@/lib/iblai/tenant";

/** `/` opens the user's platform (FR-012), or a locked build's own (nat-21); the providers above have read the memberships. */
export function TenantRedirect() {
  const router = useRouter();

  useEffect(() => {
    const { search, hash } = window.location;
    const { locked } = shell();
    router.replace(
      locked
        ? `${tenantHref(locked)}${search}${hash}`
        : landingPath(readStoredTenantKey(), readTenants(), search, hash),
    );
  }, [router]);

  return <LoadingScreen />;
}
