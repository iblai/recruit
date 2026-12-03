"use client";

import { useDispatch } from "react-redux";
import { useTranslations } from "next-intl";
import { Info } from "lucide-react";
import { setOpenPricingModal } from "@iblai/iblai-js/web-utils";

/** On the community platform every page sits under this line: recruit's sample, and the way to one's own (smp-01, mob-08). */
export function SampleNotice() {
  const t = useTranslations("house.sample");
  const dispatch = useDispatch();
  return (
    <output className="flex flex-wrap items-center gap-x-3 gap-y-1 border-b border-gray-200 bg-gray-50 px-4 py-2 text-sm text-gray-700">
      <Info className="size-4 shrink-0 text-gray-500" aria-hidden />
      <span>{t("body")}</span>
      <button
        type="button"
        className="font-medium text-gray-900 underline underline-offset-4"
        onClick={() => dispatch(setOpenPricingModal(true))}
      >
        {t("create")}
      </button>
    </output>
  );
}
