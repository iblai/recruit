"use client";

import { createContext, useContext, useMemo, useState, type ReactNode } from "react";
import { useSelector } from "react-redux";
import { InviteUserDialog } from "@iblai/iblai-js/web-containers";
import { PlatformAccountSheet, type PlatformAccountTab } from "@iblai/iblai-js/web-containers/next";
import { selectRbacPermissions, useSubscriptionConfig } from "@iblai/iblai-js/web-utils";
import { useSession } from "@/hooks/use-session";
import config from "@/lib/iblai/config";
import type { IblaiRootState } from "@/store/iblai-store";

type AccountSheetState = {
  tab: PlatformAccountTab | null;
  inviteOpen: boolean;
  openAccount: (tab: PlatformAccountTab) => void;
  openInvite: () => void;
  closeAccount: () => void;
  closeInvite: () => void;
};

const AccountSheetContext = createContext<AccountSheetState | null>(null);

/** Which Account tab and invite dialog are open: the sidebar's footer and the credits handler open them. */
export function AccountSheetProvider({ children }: { children: ReactNode }) {
  const [tab, setTab] = useState<PlatformAccountTab | null>(null);
  const [inviteOpen, setInviteOpen] = useState(false);
  const value = useMemo<AccountSheetState>(
    () => ({
      tab,
      inviteOpen,
      openAccount: setTab,
      openInvite: () => setInviteOpen(true),
      closeAccount: () => setTab(null),
      closeInvite: () => setInviteOpen(false),
    }),
    [tab, inviteOpen],
  );
  return <AccountSheetContext.Provider value={value}>{children}</AccountSheetContext.Provider>;
}

function useAccountSheet(): AccountSheetState {
  const sheet = useContext(AccountSheetContext);
  if (!sheet) throw new Error("The Account sheet is used outside AccountSheetProvider.");
  return sheet;
}

/** Opens Account on a tab. */
export const useOpenAccount = () => useAccountSheet().openAccount;

/** Opens the invite dialog. */
export const useOpenInvite = () => useAccountSheet().openInvite;

/** The SDK's Account sheet and invite dialog, mounted once inside `CreditsProvider` for its main platform. */
export function AccountSheet() {
  const { tab, inviteOpen, openInvite, closeAccount, closeInvite } = useAccountSheet();
  const { tenantKey, username, email, href } = useSession();
  const { mainTenantKey } = useSubscriptionConfig();
  const rbacPermissions = useSelector((s: IblaiRootState) => selectRbacPermissions(s)) ?? {};
  return (
    <>
      <PlatformAccountSheet
        tab={tab}
        onClose={closeAccount}
        tenantKey={tenantKey}
        username={username}
        email={email}
        onInviteClick={openInvite}
        mainPlatformKey={mainTenantKey}
        authUrl={config.authUrl()}
        currentSpa="recruit"
        platformBaseDomain={config.platformBaseDomain()}
        onboardingBasePath={`${config.appUrl()}${href()}`}
        enableRbac={config.enableRBAC()}
        rbacPermissions={rbacPermissions}
      />
      <InviteUserDialog isOpen={inviteOpen} onClose={closeInvite} tenant={tenantKey} />
    </>
  );
}
