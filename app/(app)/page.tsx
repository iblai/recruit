"use client";

import { TenantRedirect } from "@/components/tenant-redirect";

/** `/` names no platform: it opens the user's own. */
export default function RootPage() {
  return <TenantRedirect />;
}
