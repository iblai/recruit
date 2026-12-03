import type { Metadata } from "next";
import { headers } from "next/headers";
import { NextIntlClientProvider } from "next-intl";
import { getTranslations } from "next-intl/server";
import { cache } from "react";
import { LandingPageView } from "@/components/landing/landing-page-view";
import { pageMetadata, readPublicPage } from "@/lib/recruit/public-page";
import { forwardedSettings } from "@/lib/security/policy";
import messages from "@/messages/en.json";

type Params = Promise<{ tenantKey: string; slug: string }>;

function decoded(segment: string): string {
  try {
    return decodeURIComponent(segment);
  } catch {
    return "";
  }
}

// One read per request, shared by the link preview and the page; nothing outlives the request.
const load = cache(async (tenantKey: string, slug: string) =>
  readPublicPage(decoded(tenantKey), decoded(slug), forwardedSettings(await headers())),
);

export async function generateMetadata({ params }: { params: Params }): Promise<Metadata> {
  const { tenantKey, slug } = await params;
  const t = await getTranslations("landing");
  return pageMetadata(await load(tenantKey, slug), t("unavailable.tab"));
}

/** `/p/<platform>/<slug>` (FR-104): a published landing page, rendered per request, no sign-in. */
export default async function PublicLandingPage({ params }: { params: Params }) {
  const { tenantKey, slug } = await params;
  const result = await load(tenantKey, slug);
  const t = await getTranslations("landing");

  if (result.state !== "page") {
    return (
      <main className="flex min-h-dvh items-center justify-center bg-[#f7f8fa] px-6">
        <div className="max-w-md rounded-2xl border border-gray-200 bg-white p-8 text-center shadow-sm">
          {result.state === "failed" ? (
            <h1 className="text-lg font-semibold text-gray-900">{t("failed")}</h1>
          ) : (
            <>
              <h1 className="text-lg font-semibold text-gray-900">{t("unavailable.title")}</h1>
              <p className="mt-2 text-sm text-gray-600">{t("unavailable.body")}</p>
            </>
          )}
        </div>
      </main>
    );
  }

  // The visitor's form is the one part that runs in the browser; it gets its own words only.
  return (
    <NextIntlClientProvider messages={{ landing: messages.landing }}>
      <LandingPageView
        page={result.page}
        platform={decoded(tenantKey)}
        branding={result.branding}
        chatSrc={result.chatSrc}
        tags={result.tags}
        sample={result.sample}
      />
    </NextIntlClientProvider>
  );
}
