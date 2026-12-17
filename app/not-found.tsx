import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { ErrorNotice } from "@/components/error-notice";
import { buttonVariants } from "@/components/ui/button";

/** An address that matches no page: recruit's notice, on its own (err-06). */
export default async function NotFound() {
  const t = await getTranslations("errors");
  return (
    <main className="flex min-h-dvh flex-col bg-[var(--sidebar-bg,#fafbfc)]">
      <ErrorNotice
        eyebrow={t("code", { code: "404" })}
        title={t("notFound.title")}
        body={t("notFound.body")}
      >
        <Link href="/" className={buttonVariants({ variant: "outline" })}>
          {t("goHome")}
        </Link>
      </ErrorNotice>
    </main>
  );
}
