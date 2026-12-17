"use client";

import type { ReactNode } from "react";
import Link from "next/link";
import { BookOpen, ExternalLink, LifeBuoy, ShieldCheck } from "lucide-react";
import { useTranslations } from "next-intl";
import { Button, buttonVariants } from "@/components/ui/button";
import { useSession } from "@/hooks/use-session";
import config from "@/lib/iblai/config";
import { platformName } from "@/lib/iblai/platform-name";

// The platform's CRM roles keep their names; what each may do is said in admissions words.
const ROLES = ["viewer", "user", "manager", "inviter"] as const;

const card = "rounded-xl border border-[var(--border-color,#e5e7eb)] bg-white";
const mono = "rounded bg-gray-100 px-1.5 py-0.5 font-mono text-[11px] text-gray-700";

/** About (FR-091): this platform, the docs and support, and the four CRM roles. */
export function AboutTab({ manageRoles }: { manageRoles: boolean }) {
  const t = useTranslations("settings.about");
  const { tenantKey, currentTenant, href } = useSession();

  return (
    <div className="grid items-start gap-4 xl:grid-cols-2">
      <section className={`${card} p-4`}>
        <h2 className="text-sm font-semibold text-gray-900">{t("platform")}</h2>
        <dl className="mt-3 divide-y divide-gray-100 text-sm">
          <Row label={t("name")}>{platformName(tenantKey, currentTenant)}</Row>
          <Row label={t("key")}>
            <code className={mono}>{tenantKey}</code>
          </Row>
          <Row label={t("apiBase")}>
            <code className={`${mono} break-all`}>{`${config.dmUrl()}/api/crm/`}</code>
          </Row>
          <Row label={t("app")}>
            {t("appValue", { app: config.appName(), main: config.mainTenantKey() })}
          </Row>
        </dl>
        <p className="text-muted-foreground mt-3 text-xs">{t("body")}</p>
        <div className="mt-4 flex flex-wrap gap-2">
          <a
            href={config.documentationUrl()}
            target="_blank"
            rel="noreferrer noopener"
            className={buttonVariants({ variant: "outline", size: "sm" })}
          >
            <BookOpen data-icon="inline-start" aria-hidden /> {t("docs")}
            <ExternalLink data-icon="inline-end" aria-hidden />
          </a>
          <a
            href={config.helpCenterUrl()}
            target="_blank"
            rel="noreferrer noopener"
            className={buttonVariants({ variant: "outline", size: "sm" })}
          >
            <LifeBuoy data-icon="inline-start" aria-hidden /> {t("support")}
            <ExternalLink data-icon="inline-end" aria-hidden />
          </a>
        </div>
      </section>

      <section className={card}>
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-gray-100 px-4 py-3">
          <h2 className="text-sm font-semibold text-gray-900">{t("roles")}</h2>
          {/* Users & roles is an admin page: only an admin in Admin mode is offered it. */}
          {manageRoles ? (
            <Button variant="outline" size="sm" render={<Link href={href("/admin/users")} />}>
              <ShieldCheck data-icon="inline-start" aria-hidden /> {t("manageRoles")}
            </Button>
          ) : null}
        </div>
        <table className="w-full border-separate border-spacing-0 text-sm">
          <thead>
            <tr>
              <th
                scope="col"
                className="text-muted-foreground h-9 border-b border-gray-100 px-4 text-left text-xs font-medium"
              >
                {t("role")}
              </th>
              <th
                scope="col"
                className="text-muted-foreground h-9 border-b border-gray-100 px-4 text-left text-xs font-medium"
              >
                {t("mandate")}
              </th>
            </tr>
          </thead>
          <tbody>
            {ROLES.map((role) => (
              <tr key={role}>
                <th
                  scope="row"
                  className="border-b border-gray-100 px-4 py-2 text-left align-top text-sm font-medium whitespace-nowrap text-gray-900"
                >
                  {t(`crmRoles.${role}.name`)}
                </th>
                <td className="text-muted-foreground border-b border-gray-100 px-4 py-2 align-top text-xs">
                  {t(`crmRoles.${role}.mandate`)}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        <p className="text-muted-foreground px-4 py-3 text-xs">{t("note")}</p>
      </section>
    </div>
  );
}

function Row({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="grid grid-cols-[8rem_minmax(0,1fr)] items-center gap-2 py-2">
      <dt className="text-muted-foreground text-xs font-medium">{label}</dt>
      <dd className="min-w-0 text-sm text-gray-900">{children}</dd>
    </div>
  );
}
