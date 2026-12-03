"use client";

import { useTranslations } from "next-intl";
import { Spinner } from "@iblai/iblai-js/web-containers";
import { cn } from "@/lib/utils";

/**
 * The one loading screen, the OS's look: the SDK spinner alone (FR-251), its label the accessible
 * name. `overlay` covers the viewport while something saves or redirects.
 */
export function LoadingScreen({
  label,
  overlay = false,
  className,
}: {
  label?: string;
  overlay?: boolean;
  className?: string;
}) {
  const t = useTranslations("shell");
  return (
    <output
      aria-live="polite"
      aria-label={label ?? t("loading")}
      className={cn(
        "flex items-center justify-center bg-white",
        overlay ? "fixed inset-0 z-[9999]" : "min-h-screen w-full",
        className,
      )}
    >
      <Spinner className="h-14 w-14 text-[#2563EB]" />
    </output>
  );
}
