"use client";

import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useTranslations } from "next-intl";
import { ChevronRight } from "lucide-react";
import { PAGES } from "@/components/crm/command-palette";
import { useSession } from "@/hooks/use-session";
import { platformName } from "@/lib/iblai/platform-name";
import { tenantDisplayName } from "@/lib/iblai/tenant";
import { useRecruitSettings } from "@/lib/recruit/use-recruit-settings";

export interface Crumb {
  label: ReactNode;
  href?: string;
}

const CrumbContext = createContext<{ crumbs: Crumb[]; setCrumbs: (c: Crumb[]) => void }>({
  crumbs: [],
  setCrumbs: () => {},
});

export function BreadcrumbProvider({ children }: { children: ReactNode }) {
  const [crumbs, setCrumbs] = useState<Crumb[]>([]);
  return <CrumbContext.Provider value={{ crumbs, setCrumbs }}>{children}</CrumbContext.Provider>;
}

/** A page names itself past the platform, e.g. a record after its list; else the address does. */
export function useBreadcrumbs(crumbs: Crumb[]) {
  const { setCrumbs } = useContext(CrumbContext);
  const key = JSON.stringify(
    crumbs.map((c) => [typeof c.label === "string" ? c.label : "", c.href]),
  );
  useEffect(() => {
    setCrumbs(crumbs);
    return () => setCrumbs([]);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
}

// The sections outside the sidebar's rows; `/admin` itself is no page, so it has no crumb.
const OTHER_SECTIONS = [
  { key: "notifications", path: "/notifications" },
  { key: "usersAndRoles", path: "/admin/users" },
  { key: "onboarding", path: "/onboarding" },
] as const;

/** The platform's name, then the page the address names (nav-13). */
export function Breadcrumbs() {
  const t = useTranslations("shell");
  const tn = useTranslations("nav");
  const { crumbs } = useContext(CrumbContext);
  const pathname = usePathname() ?? "/";
  const { tenantKey, currentTenant, href } = useSession();
  // The sample's on the community platform, never main's real settings (smp-15).
  const institution = useRecruitSettings().settings.institutionName;
  const root =
    tenantDisplayName(currentTenant) ||
    (typeof institution === "string" && institution.trim()) ||
    platformName(tenantKey, currentTenant);

  const rest = pathname.slice(href().length);
  const section = [...PAGES.filter((p) => p.path), ...OTHER_SECTIONS].find(
    (s) => rest === s.path || rest.startsWith(`${s.path}/`),
  );
  const derived: Crumb[] = section ? [{ label: tn(section.key), href: href(section.path) }] : [];
  const items: Crumb[] = [{ label: root, href: href() }, ...(crumbs.length ? crumbs : derived)];

  return (
    <nav aria-label={t("breadcrumb")} className="flex min-w-0 items-center text-sm">
      {items.map((item, i) => {
        const last = i === items.length - 1;
        return (
          <span key={i} className="flex min-w-0 items-center">
            {i > 0 ? (
              <ChevronRight className="mx-1 size-3.5 shrink-0 text-gray-300" aria-hidden />
            ) : null}
            {item.href && !last ? (
              <Link
                href={item.href}
                className="max-w-[10rem] truncate text-[#646464] hover:text-gray-900 sm:max-w-[16rem]"
              >
                {item.label}
              </Link>
            ) : (
              <span
                className={
                  last
                    ? "max-w-[12rem] truncate font-medium text-gray-900 sm:max-w-[20rem]"
                    : "max-w-[10rem] truncate text-[#646464]"
                }
                aria-current={last ? "page" : undefined}
              >
                {item.label}
              </span>
            )}
          </span>
        );
      })}
    </nav>
  );
}
