"use client";

import { CircleAlert } from "lucide-react";
import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/crm/empty-state";
import { apiErrorMessage } from "@/lib/crm/errors";

/** A list that failed: the platform's reason and Try again, never an empty list (Principle III). */
export function LoadError({
  error,
  onRetry,
  className,
}: {
  error: unknown;
  onRetry: () => void;
  className?: string;
}) {
  const t = useTranslations("common");
  return (
    <EmptyState
      icon={<CircleAlert aria-hidden />}
      title={t("loadFailed")}
      description={apiErrorMessage(error)}
      action={
        <Button variant="outline" onClick={onRetry}>
          {t("tryAgain")}
        </Button>
      }
      className={className}
    />
  );
}
