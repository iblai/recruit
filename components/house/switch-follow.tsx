"use client";

import { useEffect, useRef, useState } from "react";
import { useSelector } from "react-redux";
import { useTranslations } from "next-intl";
import { Info } from "lucide-react";
import { isTenantSwitchInProgress } from "@iblai/iblai-js/web-utils";
import { useSession } from "@/hooks/use-session";
import { platformName } from "@/lib/iblai/platform-name";
import { findTenant, readStoredTenantKey } from "@/lib/iblai/tenant";
import { leaver, marksStale, mayFollow } from "@/lib/iblai/tenant-follow";
import { isBusy, onIdle } from "@/lib/iblai/work-in-progress";

type State = { crmApi?: { mutations?: Record<string, { status?: string } | undefined> } };

/** The CRM writes under way: the store keeps each mutation while it runs. */
const runningWrites = (s: State) =>
  Object.values(s.crmApi?.mutations ?? {}).filter((m) => m?.status === "pending").length;

// One navigation, however many of the checks below say follow.
const home = leaver(() => {
  window.location.href = "/";
});

/**
 * A switch made in another tab (FR-S03, FR-S05): an idle tab goes to `/`, which opens the session's
 * platform; a tab holding work stays, says so, and follows once it holds none.
 */
export function SwitchFollow() {
  const t = useTranslations("switch");
  const { tenantKey } = useSession();
  const writes = useSelector(runningWrites);
  const latestWrites = useRef(writes);
  const check = useRef(() => {});
  // The new platform's name, read each poll: its list may be stored after its session.
  const [movedTo, setMovedTo] = useState<string | null>(null);

  useEffect(() => {
    check.current = () => {
      const storedTenant = readStoredTenantKey();
      const stale = marksStale({
        token: localStorage.getItem("dm_token"),
        storedTenant,
        tabTenant: tenantKey,
      });
      const busy = isBusy() || latestWrites.current > 0;
      const step = mayFollow({ stale, switchInProgress: isTenantSwitchInProgress(), busy });
      if (step === "follow") home.follow();
      setMovedTo(step === "notice" ? platformName(storedTenant, findTenant(storedTenant)) : null);
    };
    const poll = setInterval(() => check.current(), 2000);
    const stop = onIdle(() => check.current());
    return () => {
      clearInterval(poll);
      stop();
    };
  }, [tenantKey]);

  useEffect(() => {
    latestWrites.current = writes;
    if (writes === 0) check.current();
  }, [writes]);

  if (!movedTo) return null;
  return (
    <output className="flex flex-wrap items-center gap-x-3 gap-y-1 border-b border-gray-200 bg-gray-50 px-4 py-2 text-sm text-gray-700">
      <Info className="size-4 shrink-0 text-gray-500" aria-hidden />
      <span>{t("notice", { platform: movedTo })}</span>
      <button
        type="button"
        className="font-medium text-gray-900 underline underline-offset-4"
        onClick={home.leave}
      >
        {t("go")}
      </button>
    </output>
  );
}
