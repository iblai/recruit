"use client";

import { Suspense, useEffect } from "react";
import { useSearchParams } from "next/navigation";
import { useTranslations } from "next-intl";
import { SsoLogin } from "@iblai/iblai-js/web-containers/next";
import { LoadingScreen } from "@/components/loading-screen";
import { LOCAL_STORAGE_KEYS } from "@/lib/iblai/auth-utils";
import { parseSsoData, resolveSsoRedirectPath } from "@/lib/iblai/sso-redirect";

/** The sign-in app's return: the SDK's landing stores the session and opens the saved page (FR-011). */
function Landing() {
  const t = useTranslations("auth");
  const valid = parseSsoData(useSearchParams().get("data")) !== null;

  // The SDK's landing does nothing without a session and throws on a broken one: say so instead.
  useEffect(() => {
    if (!valid) window.location.replace("/error/400");
  }, [valid]);

  return (
    <>
      <LoadingScreen label={t("completingSignIn")} />
      {valid ? (
        <SsoLogin
          localStorageKeys={LOCAL_STORAGE_KEYS}
          redirectPathKey={LOCAL_STORAGE_KEYS.REDIRECT_TO}
          resolveRedirectPath={resolveSsoRedirectPath}
        />
      ) : null}
    </>
  );
}

export default function SsoLoginCompletePage() {
  return (
    <Suspense fallback={<LoadingScreen />}>
      <Landing />
    </Suspense>
  );
}
