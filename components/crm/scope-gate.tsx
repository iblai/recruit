"use client";

import type { ReactNode } from "react";
import { useParams } from "next/navigation";
import { useSelector } from "react-redux";
import { useTranslations } from "next-intl";
import { CircleAlert } from "lucide-react";
import { EmptyState } from "@/components/crm/empty-state";
import { SCOPE_MISSING } from "@/lib/crm/app";
import type { CrmApiError } from "@/lib/crm/types";
import type { IblaiRootState } from "@/store/iblai-store";

/** The scope refusal a CRM call ended in: recruit's own check, or the platform's 503. */
function refusal(entry?: { error?: unknown }): string | undefined {
  const error = entry?.error as CrmApiError | undefined;
  if (error?.detail === SCOPE_MISSING) return SCOPE_MISSING;
  const code = (error?.data as { code?: unknown } | undefined)?.code;
  return code === "app_scope_unavailable" ? error?.detail || SCOPE_MISSING : undefined;
}

// Each platform's refusal, held for the visit after its calls leave the cache; a reload asks again.
const refused = new Map<string, string>();

/**
 * Once a CRM call finds the platform can't keep recruit's records apart, every page's body says so
 * for the rest of the visit, with the sidebar and top bar kept (err-09, err-10): a page that took
 * the refusal for "no records yet" would look like an empty CRM.
 */
export function CrmScopeGate({ children }: { children: ReactNode }) {
  const t = useTranslations("shell");
  const platform = useParams<{ tenantKey?: string }>()?.tenantKey ?? "";
  const seen = useSelector((state: IblaiRootState) =>
    [...Object.values(state.crmApi.queries), ...Object.values(state.crmApi.mutations)]
      .map(refusal)
      .find(Boolean),
  );
  if (seen) refused.set(platform, seen);
  const detail = refused.get(platform);
  // The region stays on the page, so a refusal that lands later is announced (a11y-11).
  return (
    <>
      {detail ? null : children}
      <output className={detail ? "block flex-1 overflow-auto p-4 md:p-6" : "sr-only"}>
        {detail ? (
          <EmptyState
            level={1}
            icon={<CircleAlert aria-hidden />}
            title={t("scopeTitle")}
            description={detail}
          />
        ) : null}
      </output>
    </>
  );
}
