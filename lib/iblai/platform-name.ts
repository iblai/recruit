import { shortTenantKey, tenantDisplayName, type TenantEntry } from "@/lib/iblai/tenant";
import messages from "@/messages/en.json";

/** A platform as users read it: its own name, else "Platform <key>" (FR-243). */
export function platformName(key: string, entry?: TenantEntry | null): string {
  return (
    tenantDisplayName(entry ?? { key }) ||
    messages.shell.unnamedPlatform.replace("{key}", shortTenantKey(key))
  );
}
