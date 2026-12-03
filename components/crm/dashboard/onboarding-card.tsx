"use client";

import Link from "next/link";
import { ClipboardList, UserPlus } from "lucide-react";
import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import { useSession } from "@/hooks/use-session";

const STEPS = ["prospects", "applications", "activity"] as const;

/** A platform with no prospects and no applications: where to start, plainly (fun-03). */
export function OnboardingCard() {
  const t = useTranslations("dashboard.onboarding");
  const { href } = useSession();
  return (
    <section className="rounded-xl border border-[var(--border-color,#e5e7eb)] bg-white">
      <div className="px-6 py-8 md:px-10">
        <h2 className="text-xl font-semibold tracking-tight text-gray-900">{t("title")}</h2>
        <p className="text-muted-foreground mt-1.5 max-w-lg text-sm">{t("body")}</p>
        <div className="mt-5 flex flex-wrap gap-2">
          <Button className="ibl-button-primary" render={<Link href={href("/prospects?new=1")} />}>
            <UserPlus data-icon="inline-start" aria-hidden /> {t("addProspect")}
          </Button>
          <Button variant="outline" render={<Link href={href("/applications?new=1")} />}>
            <ClipboardList data-icon="inline-start" aria-hidden /> {t("openApplication")}
          </Button>
        </div>
        <p className="text-muted-foreground mt-4 text-xs">
          {t.rich("pages", {
            link: (chunks) => (
              <Link
                href={href("/landing-pages")}
                className="font-medium text-gray-900 underline underline-offset-2"
              >
                {chunks}
              </Link>
            ),
          })}
        </p>
      </div>
      <ol className="grid gap-px border-t border-gray-100 bg-gray-100 sm:grid-cols-3">
        {STEPS.map((step, i) => (
          <li key={step} className="bg-white px-5 py-4">
            <span
              aria-hidden
              className="flex size-6 items-center justify-center rounded-full bg-gray-100 text-xs font-semibold text-gray-700"
            >
              {i + 1}
            </span>
            <p className="mt-2 text-sm font-medium text-gray-900">{t(`steps.${step}.title`)}</p>
            <p className="text-muted-foreground mt-0.5 text-xs">{t(`steps.${step}.body`)}</p>
          </li>
        ))}
      </ol>
    </section>
  );
}
