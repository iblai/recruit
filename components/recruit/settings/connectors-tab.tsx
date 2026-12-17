"use client";

import { useEffect, useState } from "react";
import { useTranslations } from "next-intl";
import { toast } from "sonner";
import { McpTab } from "@iblai/iblai-js/web-containers/next";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { SimpleSelect } from "@/components/crm/simple-select";
import { AgentFrame } from "@/components/recruit/agent-frame";
import { LoadingScreen } from "@/components/loading-screen";
import { useHoldsEdits } from "@/hooks/use-holds-edits";
import { useSession } from "@/hooks/use-session";
import { apiErrorMessage } from "@/lib/crm/errors";
import { platformFetch, rowsOf } from "@/lib/iblai/platform";
import { FINDING_CONNECTOR_URL, connectorOf, type Connector } from "@/lib/recruit/connectors";
import { BASIS_LENGTH, hasBasis } from "@/lib/recruit/found";
import { NotAMailbox, mailConnectors, setupOutbox } from "@/lib/recruit/outbox";
import { useRecruitSettings } from "@/lib/recruit/use-recruit-settings";

const card = "rounded-xl border border-[var(--border-color,#e5e7eb)] bg-white p-4";

/**
 * Settings → Connectors (conn-01 to conn-13): which connector sends approved mail, the terms of
 * finding students (`finding`), and the platform's own connector list for the Chief of Staff.
 */
export function ConnectorsTab() {
  const t = useTranslations("connectors");
  const { agentId, isLoading } = useRecruitSettings();

  if (isLoading) return <LoadingScreen className="h-96 min-h-0 bg-transparent" />;
  if (!agentId) return <p className="text-sm text-gray-600">{t("needsAgent")}</p>;

  return (
    <div className="grid gap-4">
      <Mail chiefId={agentId} />
      <Finding chiefId={agentId} />
      <p className="max-w-2xl text-sm text-gray-600">{t("body")}</p>
      {/* The platform's list fills a frame of its own height (conn-12). */}
      <div className="flex h-[40rem] flex-col overflow-hidden rounded-xl border border-[var(--border-color,#e5e7eb)] bg-white">
        <AgentFrame agentId={agentId}>
          <McpTab />
        </AgentFrame>
      </div>
    </div>
  );
}

/** The connector approved mail goes through, and the postal address found people are shown (conn-02 to conn-06, conn-13). */
function Mail({ chiefId }: { chiefId: string }) {
  const t = useTranslations("connectors");
  const { tenantKey, username, isAdmin } = useSession();
  const { settings, update, refetch } = useRecruitSettings();
  const [choices, setChoices] = useState<{ value: string; label: string }[] | null>(null);
  const [listError, setListError] = useState<unknown>(null);
  const [chosen, setChosen] = useState<string | null>(null);
  const [address, setAddress] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let live = true;
    mailConnectors(tenantKey, username)
      .then(
        (rows) =>
          live && setChoices(rows.map((r) => ({ value: String(r.id), label: r.name ?? "" }))),
      )
      .catch((e: unknown) => live && setListError(e));
    return () => {
      live = false;
    };
  }, [tenantKey, username]);

  const saved = settings.mailConnector ? String(settings.mailConnector.id) : "";
  const pick = chosen ?? saved;
  const postal = address ?? settings.mailingAddress ?? "";
  useHoldsEdits(pick !== saved || postal.trim() !== (settings.mailingAddress ?? "").trim());

  const save = async () => {
    setBusy(true);
    try {
      if (pick !== saved)
        await setupOutbox({
          platform: tenantKey,
          username,
          connectorId: pick ? Number(pick) : null,
          chiefId,
        });
      if (postal.trim() !== (settings.mailingAddress ?? ""))
        await update({ mailingAddress: postal });
      await refetch();
      toast.success(t("saved"));
    } catch (e) {
      toast.error(e instanceof NotAMailbox ? t("notAMailbox") : t("didntSave"), {
        description: e instanceof NotAMailbox ? undefined : apiErrorMessage(e, "") || undefined,
      });
    } finally {
      setBusy(false);
    }
  };

  return (
    <section aria-labelledby="mail-title" className={`${card} grid max-w-2xl gap-3`}>
      <div className="grid gap-1">
        <h2 id="mail-title" className="text-sm font-semibold text-gray-900">
          {t("mailTitle")}
        </h2>
        <p className="text-sm text-gray-600">{t("mailBody")}</p>
      </div>
      <div className="grid gap-1.5">
        <Label htmlFor="mail-connector">{t("mailConnector")}</Label>
        <SimpleSelect
          id="mail-connector"
          value={pick}
          onChange={setChosen}
          options={choices ?? []}
          emptyLabel={t("none")}
          placeholder={t("none")}
          size="sm"
          disabled={!isAdmin || !choices}
        />
        {listError ? (
          <p role="alert" className="text-destructive text-xs">
            {apiErrorMessage(listError)}
          </p>
        ) : null}
      </div>
      <div className="grid gap-1.5">
        <Label htmlFor="mail-address">{t("address")}</Label>
        <Textarea
          id="mail-address"
          rows={2}
          maxLength={300}
          value={postal}
          onChange={(e) => setAddress(e.target.value)}
          disabled={!isAdmin}
          aria-describedby="mail-address-hint"
        />
        <p id="mail-address-hint" className="text-muted-foreground text-xs">
          {t("addressHint")}
        </p>
      </div>
      <div>
        <Button
          size="sm"
          className="ibl-button-primary"
          disabled={busy || !isAdmin}
          onClick={() => void save()}
        >
          {t("save")}
        </Button>
      </div>
    </section>
  );
}

/**
 * Why the school may contact people it finds, and the connector limited to finding them (FR-190,
 * conn-07 to conn-11): finding stays off until the basis is written.
 */
function Finding({ chiefId }: { chiefId: string }) {
  const t = useTranslations("connectors.finding");
  const { tenantKey, username, isAdmin } = useSession();
  const { settings, update, refetch } = useRecruitSettings();
  const [basis, setBasis] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  // The Apify connectors on the Chief of Staff; read again after a key is shared.
  const [apify, setApify] = useState<Connector[] | null>(null);
  const [statusError, setStatusError] = useState<unknown>(null);
  const [reads, setReads] = useState(0);
  const base = `/api/ai-mentor/orgs/${encodeURIComponent(tenantKey)}/users/${encodeURIComponent(username)}`;

  useEffect(() => {
    let live = true;
    platformFetch<{ mcp_servers?: unknown }>(
      `${base}/mentors/${encodeURIComponent(chiefId)}/settings/`,
    )
      .then((s) => {
        if (!live) return;
        const rows = rowsOf(s.mcp_servers as { results?: unknown[] } | unknown[]).filter(
          (r): r is { id: number } => !!r && typeof r === "object" && "id" in r,
        );
        setApify(rows.map(connectorOf).filter((c) => c.pinned !== null));
        setStatusError(null);
      })
      // Not known is said, never shown as no warning (conn-11).
      .catch((e: unknown) => live && setStatusError(e));
    return () => {
      live = false;
    };
  }, [base, chiefId, reads]);

  const text = (basis ?? settings.foundBasis ?? "").trim();
  useHoldsEdits(text !== (settings.foundBasis ?? "").trim());
  const [min, max] = BASIS_LENGTH;
  const goodBasis = !text || (text.length >= min && text.length <= max);

  const save = async () => {
    setBusy(true);
    try {
      if (await update({ foundBasis: text })) {
        await refetch();
        toast.success(t("saved"));
      }
    } catch (e) {
      toast.error(t("didntSave"), { description: apiErrorMessage(e, "") || undefined });
    } finally {
      setBusy(false);
    }
  };

  // Only a connector limited to the scrapers, with a key one person holds: the platform then sends it for everyone.
  const shareKey = async (c: Connector) => {
    setBusy(true);
    try {
      await platformFetch(`${base}/mcp-servers/${c.id}/`, {
        method: "PATCH",
        body: { auth_scope: "platform" },
      });
      toast.success(t("keyShared"));
      setReads((n) => n + 1);
    } catch (e) {
      toast.error(apiErrorMessage(e, t("didntSave")));
    } finally {
      setBusy(false);
    }
  };

  return (
    <section aria-labelledby="finding-title" className={`${card} grid max-w-2xl gap-3`}>
      <div className="grid gap-1">
        <h2 id="finding-title" className="text-sm font-semibold text-gray-900">
          {t("title")}
        </h2>
        <p className="text-sm text-gray-600">{t("body")}</p>
      </div>
      <div className="grid gap-1.5">
        <Label htmlFor="finding-basis">{t("basis")}</Label>
        <Textarea
          id="finding-basis"
          rows={3}
          maxLength={max}
          value={basis ?? settings.foundBasis ?? ""}
          onChange={(e) => setBasis(e.target.value)}
          disabled={!isAdmin}
          aria-invalid={!goodBasis}
          aria-describedby="finding-basis-hint"
        />
        <p
          id="finding-basis-hint"
          className={goodBasis ? "text-muted-foreground text-xs" : "text-destructive text-xs"}
        >
          {!goodBasis
            ? t("basisLength")
            : hasBasis(settings.foundBasis)
              ? t("basisHint")
              : t("off")}
        </p>
      </div>
      <div className="grid gap-1.5">
        <Label htmlFor="finding-address">{t("address")}</Label>
        <div className="flex gap-2">
          <Input
            id="finding-address"
            readOnly
            value={FINDING_CONNECTOR_URL}
            aria-describedby="finding-address-hint"
            className="h-9 font-mono text-xs"
          />
          <Button
            variant="outline"
            size="sm"
            className="h-9"
            onClick={async () => {
              await navigator.clipboard.writeText(FINDING_CONNECTOR_URL);
              toast.success(t("copied"));
            }}
          >
            {t("copy")}
          </Button>
        </div>
        <p id="finding-address-hint" className="text-muted-foreground text-xs">
          {t("addressHint")}
        </p>
        {statusError ? (
          <p role="alert" className="text-destructive text-xs">
            {t("statusFailed", { why: apiErrorMessage(statusError) })}
          </p>
        ) : null}
        {(apify ?? [])
          .filter((c) => c.pinned === false)
          .map((c) => (
            <p key={c.id} className="text-xs text-gray-700">
              {t("open", { name: c.name })}
            </p>
          ))}
        {(apify ?? [])
          .filter((c) => c.pinned && c.keyIgnored)
          .map((c) => (
            <div key={c.id} className="flex flex-wrap items-center gap-2">
              <p className="text-xs text-gray-700">{t("keyIgnored", { name: c.name })}</p>
              <Button
                variant="outline"
                size="sm"
                disabled={busy || !isAdmin}
                onClick={() => void shareKey(c)}
              >
                {t("shareKey")}
              </Button>
            </div>
          ))}
      </div>
      <div>
        <Button
          size="sm"
          className="ibl-button-primary"
          disabled={busy || !isAdmin || !goodBasis}
          onClick={() => void save()}
        >
          {t("save")}
        </Button>
      </div>
    </section>
  );
}
