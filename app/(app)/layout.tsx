import type { ReactNode } from "react";
import { IblaiProviders } from "@/providers/iblai-providers";

/** Everything a signed-in user sees runs inside the ibl.ai provider chain, in the browser. */
export default function AppGroupLayout({ children }: { children: ReactNode }) {
  return <IblaiProviders>{children}</IblaiProviders>;
}
