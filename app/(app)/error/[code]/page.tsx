"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useTranslations } from "next-intl";
import { ErrorNotice } from "@/components/error-notice";
import { Button, buttonVariants } from "@/components/ui/button";
import { handleLogout } from "@/lib/iblai/auth-utils";

const NOTICES: Record<string, "badRequest" | "forbidden" | "notFound"> = {
  "400": "badRequest",
  "403": "forbidden",
  "404": "notFound",
};

/** `/error/<code>`: each notice with Go home, and Sign in again for 400 and 403 (FR-253). */
export default function ErrorPage() {
  const t = useTranslations("errors");
  const { code } = useParams<{ code: string }>();
  const notice = Object.hasOwn(NOTICES, code) ? NOTICES[code] : "other";
  const signIn = notice === "badRequest" || notice === "forbidden";

  return (
    <main className="flex min-h-dvh flex-col bg-[var(--sidebar-bg,#fafbfc)]">
      <ErrorNotice
        eyebrow={/^\d{3}$/.test(code) ? t("code", { code }) : undefined}
        title={t(`${notice}.title`)}
        body={t(`${notice}.body`)}
      >
        <Link href="/" className={buttonVariants({ variant: "outline" })}>
          {t("goHome")}
        </Link>
        {signIn ? <Button onClick={() => handleLogout()}>{t("signInAgain")}</Button> : null}
      </ErrorNotice>
    </main>
  );
}
