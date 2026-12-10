"use client";

import { useCallback, useMemo, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useDispatch, useSelector } from "react-redux";
import { useTranslations } from "next-intl";
import { Search } from "lucide-react";
import { skipToken } from "@reduxjs/toolkit/query/react";
import { InviteUserDialog } from "@iblai/iblai-js/web-containers";
import {
  PLATFORM_SIDEBAR_NAV_MUTED,
  PlatformAccountSheet,
  PlatformSidebar,
  PlatformSidebarCollapsedLabelFlyout,
  useSidebar,
  type PlatformAccountTab,
  type PlatformSidebarFooterActionId,
  type PlatformSidebarSectionConfig,
  type PlatformSidebarSectionContext,
} from "@iblai/iblai-js/web-containers/next";
import { selectRbacPermissions, setOpenPricingModal, type Tenant } from "@iblai/iblai-js/web-utils";
import { useAdminMode } from "@/components/crm/admin-mode";
import { PAGES, useCommandPalette, type PageKey } from "@/components/crm/command-palette";
import { useSampleMode } from "@/hooks/use-sample-mode";
import { useSession } from "@/hooks/use-session";
import { useListActivitiesQuery } from "@/lib/crm/api";
import { formatNumber } from "@/lib/crm/format";
import config from "@/lib/iblai/config";
import { isTrialUser } from "@/lib/iblai/house-journeys";
import { platformName } from "@/lib/iblai/platform-name";
import { canCountNeedsYou, needsYouQueries } from "@/lib/recruit/needs-you-query";
import { cn } from "@/lib/utils";
import type { IblaiRootState } from "@/store/iblai-store";

const EVERY_MINUTE = { pollingInterval: 60_000 } as const;

/** Needs you's count from the platform's filters (nav-03); nothing until every count is in. */
function useNeedsYouCount(): number | undefined {
  const { userId, tenantKey, isAdmin } = useSession();
  const { adminMode } = useAdminMode();
  const permissions = useSelector((s: IblaiRootState) => selectRbacPermissions(s));
  const queries = canCountNeedsYou(permissions, tenantKey, isAdmin)
    ? needsYouQueries({ adminMode, userId })
    : [];
  const counts = [
    useListActivitiesQuery(queries[0] ?? skipToken, EVERY_MINUTE),
    useListActivitiesQuery(queries[1] ?? skipToken, EVERY_MINUTE),
    useListActivitiesQuery(queries[2] ?? skipToken, EVERY_MINUTE),
  ].filter((_, i) => queries[i]);
  if (counts.some((c) => c.currentData === undefined)) return undefined;
  return counts.reduce((sum, c) => sum + (c.currentData?.count ?? 0), 0);
}

/**
 * The SDK's `PlatformSidebar`, the OS's shell: the platform's logo, New conversation, recruit's
 * rows (FR-014) and the SDK footer as shipped, its rows opening the SDK's dialogs in place.
 */
export function AppSidebar() {
  const t = useTranslations("nav");
  const pathname = usePathname() ?? "/";
  const router = useRouter();
  const dispatch = useDispatch();
  const { href, tenantKey, username, email, isAdmin, currentTenant, tenants } = useSession();
  const { adminMode } = useAdminMode();
  const { isMobile, setOpenMobile } = useSidebar();
  const { open: openPalette } = useCommandPalette();
  // On a phone the sheet closes first, so the palette isn't opened behind it (mob-07).
  const search = useCallback(() => {
    if (isMobile) setOpenMobile(false);
    openPalette();
  }, [isMobile, setOpenMobile, openPalette]);
  const sample = useSampleMode();
  const trial = isTrialUser(tenantKey, tenants);
  const rbacPermissions = useSelector((s: IblaiRootState) => selectRbacPermissions(s)) ?? {};
  const needsYou = useNeedsYouCount();
  const [sheet, setSheet] = useState<PlatformAccountTab | null>(null);
  const [inviteOpen, setInviteOpen] = useState(false);
  const name = platformName(tenantKey, currentTenant);

  // The SDK closes the phone's sheet only for its own links: a dialog opened here closes it first.
  const onFooterAction = useCallback(
    (id: PlatformSidebarFooterActionId) => {
      if (isMobile) setOpenMobile(false);
      if (trial) dispatch(setOpenPricingModal(true));
      else if (id === "notifications") router.push(href("/notifications"));
      else if (id === "invites") setInviteOpen(true);
      else setSheet(id);
    },
    [isMobile, setOpenMobile, trial, dispatch, router, href],
  );

  const sections = useMemo<PlatformSidebarSectionConfig[]>(
    () => [
      {
        type: "custom",
        id: "recruit-nav",
        render: (ctx) => (
          <RecruitNav
            ctx={ctx}
            pathname={pathname}
            href={href}
            adminMode={adminMode}
            needsYou={needsYou}
            onSearch={search}
          />
        ),
      },
    ],
    [pathname, href, adminMode, needsYou, search],
  );

  return (
    <>
      <PlatformSidebar
        logo={<PlatformLogo tenantKey={tenantKey} name={name} home={href()} />}
        primaryAction={{
          label: t("newConversation"),
          // The sample has no Chief of Staff of its own.
          onClick: () => {
            if (isMobile) setOpenMobile(false);
            if (sample) dispatch(setOpenPricingModal(true));
            else router.push(`${href()}?new=${Date.now().toString(36)}`);
          },
        }}
        sections={sections}
        footer={{
          isAdmin,
          isLiveAdmin: isAdmin && adminMode,
          showTrialGatedAdminMenu: trial,
          enableRbac: config.enableRBAC(),
          rbacPermissions,
          tenantKey,
          currentTenant: (currentTenant as unknown as Tenant | undefined) ?? null,
          notificationsAllowed: true,
          invitesUserTypeAllowed: true,
          supportUrl: config.helpCenterUrl(),
          onAction: onFooterAction,
        }}
      />
      <PlatformAccountSheet
        tab={sheet}
        onClose={() => setSheet(null)}
        tenantKey={tenantKey}
        username={username}
        email={email}
        onInviteClick={() => setInviteOpen(true)}
        mainPlatformKey={config.mainTenantKey()}
        authUrl={config.authUrl()}
        currentSpa="recruit"
        platformBaseDomain={config.platformBaseDomain()}
        onboardingBasePath={`${config.appUrl()}${href()}`}
        enableRbac={config.enableRBAC()}
        rbacPermissions={rbacPermissions}
      />
      <InviteUserDialog
        isOpen={inviteOpen}
        onClose={() => setInviteOpen(false)}
        tenant={tenantKey}
      />
    </>
  );
}

/** The logo the platform serves; the ibl.ai mark and the name when none loads (nav-05). */
function PlatformLogo({
  tenantKey,
  name,
  home,
}: {
  tenantKey: string;
  name: string;
  home: string;
}) {
  const t = useTranslations("nav");
  const [failed, setFailed] = useState(false);
  return (
    <Link
      href={home}
      aria-label={t("logoLink", { name })}
      className="flex min-w-0 items-center justify-center"
    >
      {failed ? (
        <span className="flex min-w-0 items-center gap-1.5">
          <Image
            src="/images/iblai-logo.png"
            alt=""
            width={60}
            height={20}
            className="h-4 w-auto"
          />
          <span className="truncate text-[13px] font-semibold text-gray-900">{name}</span>
        </span>
      ) : (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={`${config.dmUrl()}/api/core/orgs/${encodeURIComponent(tenantKey)}/logo/`}
          alt=""
          className="h-8 w-auto max-w-[9.5rem] object-contain"
          onError={() => setFailed(true)}
        />
      )}
    </Link>
  );
}

/** Search… and recruit's rows inside the SDK shell; icons with flyout names when collapsed. */
function RecruitNav({
  ctx,
  pathname,
  href,
  adminMode,
  needsYou,
  onSearch,
}: {
  ctx: PlatformSidebarSectionContext;
  pathname: string;
  href: (path?: string) => string;
  adminMode: boolean;
  needsYou: number | undefined;
  onSearch: () => void;
}) {
  const t = useTranslations("nav");
  const rows = PAGES.filter((p) => !p.adminOnly || adminMode);
  const isActive = (path: string) => {
    const target = href(path);
    if (!path) return pathname === target || pathname === `${target}/`;
    return pathname === target || pathname.startsWith(`${target}/`);
  };
  const count = (key: PageKey) => (key === "needsYou" && needsYou ? needsYou : 0);
  const label = (key: PageKey) =>
    count(key) ? t("needsYouCount", { count: count(key) }) : undefined;

  if (ctx.collapsed) {
    return (
      <>
        <PlatformSidebarCollapsedLabelFlyout label={t("search")}>
          <button
            type="button"
            onClick={onSearch}
            aria-label={t("search")}
            className="inline-flex size-10 cursor-pointer items-center justify-center rounded-lg text-[#5f5f61] transition-colors hover:bg-[#f0f0f0]"
          >
            <Search className="size-4" strokeWidth={1.5} aria-hidden />
          </button>
        </PlatformSidebarCollapsedLabelFlyout>
        {rows.map((row) => {
          const active = isActive(row.path);
          return (
            <PlatformSidebarCollapsedLabelFlyout key={row.key} label={t(row.key)}>
              <Link
                href={href(row.path)}
                onClick={ctx.onAfterNav}
                aria-current={active ? "page" : undefined}
                aria-label={label(row.key) ?? t(row.key)}
                className={cn(
                  "relative inline-flex size-10 items-center justify-center rounded-lg transition-colors hover:bg-[#f0f0f0]",
                  active ? "bg-[#cfe8fa]/40 text-[#0058cc]" : "text-[#5f5f61]",
                )}
              >
                <row.icon className="size-4" strokeWidth={1.5} aria-hidden />
                {count(row.key) ? (
                  <span
                    aria-hidden
                    data-testid="needs-you-count"
                    className="absolute right-0.5 bottom-0.5 text-[10px] leading-none text-[#5f5f61] tabular-nums"
                  >
                    {formatNumber(count(row.key))}
                  </span>
                ) : null}
              </Link>
            </PlatformSidebarCollapsedLabelFlyout>
          );
        })}
      </>
    );
  }

  return (
    <div className="space-y-0.5">
      <button
        type="button"
        onClick={onSearch}
        className="flex h-9 w-full min-w-0 cursor-pointer items-center gap-2 rounded-md border border-[#e0e0e2] bg-white px-2 text-left text-[14px] font-normal text-[#687482] transition-colors hover:bg-[#f8f8f9]"
      >
        <Search
          className="size-4 shrink-0"
          strokeWidth={1.5}
          style={{ color: PLATFORM_SIDEBAR_NAV_MUTED }}
          aria-hidden
        />
        <span className="min-w-0 flex-1 truncate">{t("search")}</span>
        <kbd
          aria-hidden
          className="rounded border border-[#e0e0e2] bg-[#fafafa] px-1 font-sans text-[10px] text-[#5f5f61]"
        >
          {t("searchKey")}
        </kbd>
      </button>
      <ul className="flex flex-col gap-0.5 pt-1">
        {rows.map((row) => {
          const active = isActive(row.path);
          return (
            <li key={row.key}>
              <Link
                href={href(row.path)}
                onClick={ctx.onAfterNav}
                aria-current={active ? "page" : undefined}
                aria-label={label(row.key)}
                className={cn(
                  "flex h-9 w-full min-w-0 items-center gap-2 rounded-md px-2 text-[14px] font-normal transition-colors",
                  active
                    ? "bg-[#cfe8fa]/40 font-medium text-[#0058cc] hover:bg-[#cfe8fa]/50"
                    : "text-[#5f5f61] hover:bg-[#f4f4f4]",
                )}
              >
                <row.icon
                  className="size-4 shrink-0"
                  strokeWidth={1.5}
                  style={{ color: active ? "#0058cc" : PLATFORM_SIDEBAR_NAV_MUTED }}
                  aria-hidden
                />
                <span className="min-w-0 flex-1 truncate">{t(row.key)}</span>
                {/* Keeps the visible text "Needs you 3", part of its name (axe label-content-name-mismatch). */}
                {count(row.key) ? " " : null}
                {count(row.key) ? (
                  <span
                    aria-hidden
                    data-testid="needs-you-count"
                    className="text-xs text-[#5f5f61] tabular-nums"
                  >
                    {formatNumber(count(row.key))}
                  </span>
                ) : null}
              </Link>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
