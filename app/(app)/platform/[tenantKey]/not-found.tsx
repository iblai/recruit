"use client";

import Link from "next/link";
import { useTranslations } from "next-intl";
import { ErrorNotice } from "@/components/error-notice";
import { buttonVariants } from "@/components/ui/button";

/** A platform address that matches no page: recruit's notice inside the shell (err-06). */
export default function PlatformNotFound() {
  const t = useTranslations("errors");
  return (
    <ErrorNotice
      eyebrow={t("code", { code: "404" })}
      title={t("notFound.title")}
      body={t("notFound.body")}
    >
      <Link href="/" className={buttonVariants({ variant: "outline" })}>
        {t("goHome")}
      </Link>
    </ErrorNotice>
  );
}
