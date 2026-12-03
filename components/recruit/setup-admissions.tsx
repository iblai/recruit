"use client";

import { useState } from "react";
import { Plus } from "lucide-react";
import { useTranslations } from "next-intl";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  useCreateLeadSourceMutation,
  useCreatePipelineMutation,
  useCreateStageMutation,
  useLazyListLeadSourcesQuery,
  useLazyListPipelinesQuery,
} from "@/lib/crm/api";
import { apiErrorMessage, toastApiError } from "@/lib/crm/errors";
import { SetupError, setUpAdmissions } from "@/lib/recruit/admissions";

/** Where a setup stands, for the page that keeps it on screen until it is done. */
export type SetupState = "running" | "done" | "failed";

/**
 * Set up admissions (FR-055): the default funnel with its stages and the sources the platform
 * lacks. A refused step is named with the platform's reason; pressing again finishes the rest.
 */
export function SetUpAdmissions({ onState }: { onState: (state: SetupState) => void }) {
  const t = useTranslations("admissions");
  const [findFunnels] = useLazyListPipelinesQuery();
  const [findSources] = useLazyListLeadSourcesQuery();
  const [createFunnel] = useCreatePipelineMutation();
  const [createStage] = useCreateStageMutation();
  const [createSource] = useCreateLeadSourceMutation();
  const [busy, setBusy] = useState(false);

  const run = async () => {
    setBusy(true);
    onState("running");
    try {
      await setUpAdmissions({
        findFunnel: async (code) => (await findFunnels({ code, page_size: 1 }).unwrap()).results[0],
        createFunnel: (body) => createFunnel(body).unwrap(),
        createStage: (pipeline, body) => createStage({ pipeline, body }).unwrap(),
        hasSource: async (code) => (await findSources({ code, page_size: 1 }).unwrap()).count > 0,
        createSource: (body) => createSource(body).unwrap(),
      });
      toast.success(t("ready"));
      onState("done");
    } catch (err) {
      if (err instanceof SetupError)
        toast.error(
          t("failed", {
            step: t(`steps.${err.step.kind}`, { name: err.step.name }),
            detail: apiErrorMessage(err.reason),
          }),
        );
      else toastApiError(err);
      onState("failed");
    } finally {
      setBusy(false);
    }
  };

  return (
    <Button className="ibl-button-primary" onClick={() => void run()} disabled={busy}>
      <Plus data-icon="inline-start" aria-hidden /> {busy ? t("settingUp") : t("setUp")}
    </Button>
  );
}
