"use client";

import { Suspense, useEffect } from "react";
import { useSearchParams } from "next/navigation";
import { useTranslations } from "next-intl";
import { LoadingScreen } from "@/components/loading-screen";
import { parseSsoData, sessionOnly } from "@/lib/iblai/sso-redirect";

/** The native apps' return: its session alone goes on to the SDK's landing; nothing else is stored. */
function NativeLanding() {
  const t = useTranslations("auth");
  const searchParams = useSearchParams();

  useEffect(() => {
    const data = parseSsoData(searchParams.get("data"));
    if (!data) {
      window.location.replace("/error/400");
      return;
    }
    const params = new URLSearchParams(searchParams);
    params.set("data", JSON.stringify(sessionOnly(data)));
    window.location.replace(`/sso-login-complete?${params}`);
  }, [searchParams]);

  return <LoadingScreen label={t("completingSignIn")} />;
}

export default function MobileSsoLoginPage() {
  return (
    <Suspense fallback={<LoadingScreen />}>
      <NativeLanding />
    </Suspense>
  );
}
