"use client";

import { createContext, useContext, useState, type ReactNode } from "react";

/**
 * The OS's User / Admin switch (FR-015): an admin sees recruit as members do in User mode. A view
 * preference only; what must stay admin-only keys on `useSession().isAdmin`. Kept per platform
 * under `recruit:user-mode:<platform>`.
 */
type AdminMode = { isAdmin: boolean; adminMode: boolean; setAdminMode: (on: boolean) => void };

const AdminModeContext = createContext<AdminMode>({
  isAdmin: false,
  adminMode: false,
  setAdminMode: () => {},
});

export function AdminModeProvider({
  isAdmin,
  tenantKey,
  children,
}: {
  isAdmin: boolean;
  tenantKey: string;
  children: ReactNode;
}) {
  const key = `recruit:user-mode:${tenantKey}`;
  const [mode, setMode] = useState(() => localStorage.getItem(key) !== "1");
  const setAdminMode = (on: boolean) => {
    if (on) localStorage.removeItem(key);
    else localStorage.setItem(key, "1");
    setMode(on);
  };
  return (
    <AdminModeContext.Provider value={{ isAdmin, adminMode: isAdmin && mode, setAdminMode }}>
      {children}
    </AdminModeContext.Provider>
  );
}

export const useAdminMode = () => useContext(AdminModeContext);
