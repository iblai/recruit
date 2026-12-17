/**
 * What the native shell tells recruit at start (contracts/native-links.md): the one platform a build
 * is locked to (`IBL_TENANT`, FR-261), and whether an iOS build may send anyone to a checkout
 * (`IBL_ALLOW_IN_APP_PURCHASE`, FR-262). The providers read it before the app renders.
 */
import { isInAppPurchaseAllowed } from "@iblai/iblai-js/web-utils";

export interface Shell {
  /** The one platform this build serves; "" for any. */
  locked: string;
  /** An iOS build without in-app purchase: the SDK's notice replaces every checkout. */
  noCheckout: boolean;
}

const BROWSER: Shell = { locked: "", noCheckout: false };

/** Inside the Tauri shell. */
export function isTauri(): boolean {
  return (
    typeof window !== "undefined" && ("__TAURI_INTERNALS__" in window || "__TAURI__" in window)
  );
}

async function ask(): Promise<Shell> {
  if (!isTauri()) return BROWSER;
  const [{ invoke }, { platform }] = await Promise.all([
    import("@tauri-apps/api/core"),
    import("@tauri-apps/plugin-os"),
  ]);
  const [locked, purchase] = await Promise.all([
    invoke<string>("get_locked_tenant"),
    isInAppPurchaseAllowed(),
  ]);
  return { locked: locked.trim(), noCheckout: platform() === "ios" && !purchase };
}

let read: Promise<Shell> | undefined;
let known: Shell | undefined;

/** The shell's answers, asked once; a shell that can't answer gets a browser's rules, logged. */
export function readShell(): Promise<Shell> {
  read ??= ask()
    .catch((error: unknown) => {
      console.error("[recruit] The shell's commands could not be read:", error);
      return BROWSER;
    })
    .then((answers) => (known = answers));
  return read;
}

/** The shell's answers once read; a browser's rules before. */
export const shell = (): Shell => known ?? BROWSER;
