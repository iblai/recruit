"use client";

import { useState, type ReactNode } from "react";
import { useTranslations } from "next-intl";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { ConfirmDialog } from "@/components/crm/confirm-dialog";
import { useHoldsEdits } from "@/hooks/use-holds-edits";
import { useSession } from "@/hooks/use-session";
import { apiErrorMessage } from "@/lib/crm/errors";
import {
  addFirecrawlKey,
  connectApify,
  disconnectApify,
  removeFirecrawlKey,
  replaceFirecrawlKey,
  switchChannel,
  type ChannelRow,
  type Stopped,
  type Why,
} from "@/lib/finder/channel-connectors";
import { runsAnything } from "@/lib/finder/connectors";
import { CHANNELS, PLATFORMS, type FoundPlatform } from "@/lib/finder/found";
import { channelOn } from "@/lib/finder/org-settings";
import { searchesOn } from "@/lib/finder/schedule";
import { useChannelConnectors, type Pressed } from "@/lib/finder/use-channel-connectors";
import { useFinderSettings } from "@/lib/finder/use-finder-settings";
import { SAVED, useSearchTasks } from "@/lib/finder/use-search-tasks";

const grey = "text-muted-foreground text-xs";

/** What is asked before it is done. */
type Asked =
  | { what: "replaceApify" | "disconnect" | "replaceFirecrawl" }
  | { what: "switchOff"; channel: FoundPlatform; searches: number };

/**
 * The Finding card's channels (chan-01 to chan-24): Apify's key once for the four social channels, a
 * switch and a status for each of the five, and Firecrawl's optional key under the Web's.
 */
export function FindingChannels({ chiefId }: { chiefId: string }) {
  const t = useTranslations("connectors.finding");
  const { isAdmin } = useSession();
  const { settings } = useFinderSettings();
  const { status, statusError, busy, run } = useChannelConnectors(chiefId);
  const tasks = useSearchTasks(chiefId);
  // Each key lives here from the paste to the answer, and nowhere else (FR-C02).
  const [apify, setApify] = useState("");
  const [firecrawl, setFirecrawl] = useState("");
  const [asked, setAsked] = useState<Asked | null>(null);
  const [failed, setFailed] = useState<{ at: Pressed; text: string; stray?: string } | null>(null);
  useHoldsEdits(!!apify || !!firecrawl);
  const still = !isAdmin || !!busy || !status;

  const say = (why: Why): string => {
    if (why.kind === "platform") return why.detail;
    if (why.kind === "missingTools")
      return t("channels.missingTools", { tools: why.tools.join(", ") });
    if (why.kind === "tooLong")
      return t("channels.tooLong", { channel: CHANNELS[why.channel].label });
    return t(`channels.${why.kind}`);
  };
  /** Where they pressed: `words` around the reason, but for the one that is a sentence of its own. */
  const fail = (at: Pressed, { why, stray }: Stopped, words: (why: string) => string) =>
    setFailed({ at, text: why.kind === "tooLong" ? say(why) : words(say(why)), stray });

  const connect = async (replacing: boolean) => {
    setFailed(null);
    const done = await run("apify", (press) => connectApify(press, apify.trim()));
    setApify("");
    setAsked(null);
    if (!done.ok) return fail("apify", done, (why) => t("apify.failed", { why }));
    toast.success(replacing ? t("apify.replaced") : t("apify.connected", { n: done.on.length }));
  };

  const disconnect = async () => {
    setFailed(null);
    const done = await run("apify", disconnectApify);
    setAsked(null);
    if (!done.ok) return fail("apify", done, (why) => t("apify.disconnectFailed", { why }));
    toast.success(t("apify.disconnected"));
  };

  const move = async (channel: FoundPlatform, on: boolean) => {
    setFailed(null);
    const { label } = CHANNELS[channel];
    const done = await run(channel, (press) => switchChannel(press, channel, on));
    setAsked(null);
    if (!done.ok)
      return fail(channel, done, (why) =>
        t(on ? "channels.failing" : "channels.offFailed", { channel: label, why }),
      );
    if (done.state === "on")
      toast.success(t("channels.turnedOn", { channel: label, n: done.tools ?? 0 }));
    if (done.state === "off") toast.success(t("channels.turnedOff", { channel: label }));
  };

  /** Off is asked first when a saved search looks there (chan-08), but never to take off a connector left on (chan-22). */
  const press = async (row: ChannelRow, on: boolean) => {
    if (on || row.state === "leftOn") return move(row.channel, on);
    setFailed(null);
    try {
      const searches = searchesOn(await tasks(SAVED), row.channel);
      if (searches) return setAsked({ what: "switchOff", channel: row.channel, searches });
    } catch (e) {
      const why = apiErrorMessage(e);
      const { label } = CHANNELS[row.channel];
      return setFailed({
        at: row.channel,
        text: t("channels.offFailed", { channel: label, why }),
      });
    }
    return move(row.channel, false);
  };

  const keyWeb = async (replacing: boolean) => {
    setFailed(null);
    const act = replacing ? replaceFirecrawlKey : addFirecrawlKey;
    const done = await run("firecrawl", (press) => act(press, firecrawl.trim()));
    setFirecrawl("");
    setAsked(null);
    if (!done.ok) return fail("firecrawl", done, (why) => t("firecrawl.failed", { why }));
    toast.success(t(replacing ? "firecrawl.replaced" : "firecrawl.added"));
  };

  const unkeyWeb = async () => {
    setFailed(null);
    const done = await run("firecrawl", removeFirecrawlKey);
    if (!done.ok) return fail("firecrawl", done, (why) => t("firecrawl.removeFailed", { why }));
    toast.success(t("firecrawl.removed"));
  };

  const failure = (at: Pressed) =>
    failed?.at === at ? (
      <div role="alert" className="text-destructive grid gap-1 text-xs">
        <p>{failed.text}</p>
        {failed.stray ? <p>{t("stray", { name: failed.stray })}</p> : null}
      </div>
    ) : null;

  // Until the platform answers, each switch stands where it was left and says nothing.
  const rows: (ChannelRow | { channel: FoundPlatform; state: "unread"; on: boolean })[] =
    status?.rows ??
    PLATFORMS.map((channel) => ({ channel, state: "unread", on: channelOn(settings, channel) }));
  const word = (row: (typeof rows)[number]) => {
    const channel = CHANNELS[row.channel].label;
    if (row.state === "on") return t("channels.on", { n: row.tools });
    if (row.state === "waiting") return t(row.rekey ? "channels.rekey" : "channels.waiting");
    if (row.state === "failing") return t("channels.failing", { channel, why: say(row.why) });
    if (row.state === "detached" || row.state === "leftOn")
      return t(`channels.${row.state}`, { channel });
    return "";
  };

  return (
    <div className="grid gap-3">
      {statusError ? (
        <p role="alert" className="text-destructive text-xs">
          {t("statusFailed", { why: apiErrorMessage(statusError) })}
        </p>
      ) : null}
      {status?.apify ? (
        <fieldset aria-label={t("apify.key")} className="flex min-w-0 items-center gap-2">
          <p className="flex-1 text-sm text-gray-900">{t("apify.connectedState")}</p>
          <Button
            variant="outline"
            size="sm"
            disabled={still}
            onClick={() => setAsked({ what: "replaceApify" })}
          >
            {t("apify.replace")}
          </Button>
          <Button
            variant="outline"
            size="sm"
            disabled={still}
            onClick={() => setAsked({ what: "disconnect" })}
          >
            {t("apify.disconnect")}
          </Button>
        </fieldset>
      ) : (
        <KeyField
          id="apify-key"
          label={t("apify.key")}
          hint={t("apify.hint")}
          value={apify}
          onChange={setApify}
          disabled={still}
        >
          <Button
            variant="outline"
            size="sm"
            className="h-9"
            disabled={still || !apify.trim()}
            onClick={() => void connect(false)}
          >
            {t("apify.connect")}
          </Button>
        </KeyField>
      )}
      {failure("apify")}
      <div className="grid gap-1">
        <h3 id="finding-channels" className="text-sm font-medium text-gray-900">
          {t("channels.title")}
        </h3>
        <ul aria-labelledby="finding-channels" className="divide-y divide-gray-100">
          {rows.map((row) => {
            const { label } = CHANNELS[row.channel];
            const id = `channel-${row.channel}`;
            return (
              <li key={row.channel} className="grid gap-2 py-2">
                <div className="flex items-center gap-3">
                  <span className="w-20 shrink-0 text-sm text-gray-900">{label}</span>
                  <span id={id} className={`${grey} min-w-0 flex-1`}>
                    {word(row)}
                  </span>
                  <Switch
                    aria-label={label}
                    aria-describedby={id}
                    // A connector left on the Chief of Staff shows on: off is the press that helps.
                    checked={row.state === "unread" ? row.on : row.state !== "off"}
                    disabled={still}
                    onCheckedChange={(on) => row.state !== "unread" && void press(row, on)}
                  />
                </div>
                {failure(row.channel)}
                {row.channel === "web" ? (
                  <>
                    {status?.firecrawl ? (
                      <div className="flex items-center gap-2">
                        <p className={`${grey} flex-1`}>{t("firecrawl.addedNote")}</p>
                        <Button
                          variant="outline"
                          size="sm"
                          disabled={still}
                          onClick={() => setAsked({ what: "replaceFirecrawl" })}
                        >
                          {t("firecrawl.replace")}
                        </Button>
                        <Button
                          variant="outline"
                          size="sm"
                          disabled={still}
                          onClick={() => void unkeyWeb()}
                        >
                          {t("firecrawl.remove")}
                        </Button>
                      </div>
                    ) : (
                      <KeyField
                        id="firecrawl-key"
                        label={t("firecrawl.key")}
                        hint={t("firecrawl.hint")}
                        value={firecrawl}
                        onChange={setFirecrawl}
                        disabled={still}
                      >
                        <Button
                          variant="outline"
                          size="sm"
                          className="h-9"
                          disabled={still || !firecrawl.trim()}
                          onClick={() => void keyWeb(false)}
                        >
                          {t("firecrawl.add")}
                        </Button>
                      </KeyField>
                    )}
                    {failure("firecrawl")}
                  </>
                ) : null}
              </li>
            );
          })}
        </ul>
      </div>
      {status?.notOurs.map(({ id, name, url }) => (
        <div key={id} className="grid gap-1 text-xs text-gray-700">
          <p>{t("notOurs", { name })}</p>
          {runsAnything(url) ? <p>{t("open", { name })}</p> : null}
        </div>
      ))}

      <ConfirmDialog
        open={asked?.what === "replaceApify"}
        onOpenChange={(open) => {
          if (open) return;
          setApify("");
          setAsked(null);
        }}
        title={t("apify.replace")}
        description={t("apify.replaceAsk")}
        confirmLabel={t("apify.replace")}
        confirmDisabled={!apify.trim()}
        loading={busy === "apify"}
        onConfirm={() => connect(true)}
      >
        <KeyField
          id="apify-key-new"
          label={t("apify.key")}
          hint={t("apify.hint")}
          value={apify}
          onChange={setApify}
          disabled={!!busy}
        />
      </ConfirmDialog>
      <ConfirmDialog
        open={asked?.what === "disconnect"}
        onOpenChange={(open) => !open && setAsked(null)}
        title={t("apify.disconnect")}
        description={t("apify.disconnectAsk")}
        confirmLabel={t("apify.disconnect")}
        loading={busy === "apify"}
        onConfirm={disconnect}
      />
      <ConfirmDialog
        open={asked?.what === "replaceFirecrawl"}
        onOpenChange={(open) => {
          if (open) return;
          setFirecrawl("");
          setAsked(null);
        }}
        title={t("firecrawl.replace")}
        confirmLabel={t("firecrawl.replace")}
        confirmDisabled={!firecrawl.trim()}
        loading={busy === "firecrawl"}
        onConfirm={() => keyWeb(true)}
      >
        <KeyField
          id="firecrawl-key-new"
          label={t("firecrawl.key")}
          value={firecrawl}
          onChange={setFirecrawl}
          disabled={!!busy}
        />
      </ConfirmDialog>
      {asked?.what === "switchOff" ? (
        <ConfirmDialog
          open
          onOpenChange={(open) => !open && setAsked(null)}
          title={t("channels.switchOff", { channel: CHANNELS[asked.channel].label })}
          description={t("channels.offAsk", {
            n: asked.searches,
            channel: CHANNELS[asked.channel].label,
          })}
          confirmLabel={t("channels.switchOff", { channel: CHANNELS[asked.channel].label })}
          loading={busy === asked.channel}
          onConfirm={() => move(asked.channel, false)}
        />
      ) : null}
    </div>
  );
}

/** A key's masked field, with its button at the end of the line. */
function KeyField({
  id,
  label,
  hint,
  value,
  onChange,
  disabled,
  children,
}: {
  id: string;
  label: string;
  hint?: string;
  value: string;
  onChange: (value: string) => void;
  disabled: boolean;
  children?: ReactNode;
}) {
  return (
    <div className="grid gap-1.5">
      <Label htmlFor={id}>{label}</Label>
      <div className="flex gap-2">
        <Input
          id={id}
          type="password"
          autoComplete="off"
          value={value}
          onChange={(e) => onChange(e.target.value)}
          disabled={disabled}
          aria-describedby={hint ? `${id}-hint` : undefined}
          className="h-9"
        />
        {children}
      </div>
      {hint ? (
        <p id={`${id}-hint`} className={grey}>
          {hint}
        </p>
      ) : null}
    </div>
  );
}
