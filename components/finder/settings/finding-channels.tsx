"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { ConfirmDialog } from "@/components/crm/confirm-dialog";
import { LoadingScreen } from "@/components/loading-screen";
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
  type Press,
  type Stopped,
  type Why,
} from "@/lib/finder/channel-connectors";
import { runsAnything } from "@/lib/finder/connectors";
import { CHANNELS, type FoundPlatform } from "@/lib/finder/found";
import { searchesOn } from "@/lib/finder/schedule";
import { useChannelConnectors, type Pressed } from "@/lib/finder/use-channel-connectors";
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
  const { status, statusError, busy, hold, run, isShown } = useChannelConnectors(chiefId);
  const tasks = useSearchTasks(chiefId);
  // Each key lives here from the paste to the press that sends it, and nowhere else (FR-C02).
  const [apify, setApify] = useState("");
  const [firecrawl, setFirecrawl] = useState("");
  const [asked, setAsked] = useState<Asked | null>(null);
  const [failed, setFailed] = useState<{ at: Pressed; lines: string[] } | null>(null);
  useHoldsEdits(!!apify || !!firecrawl);
  const still = !isAdmin || !!busy;

  const say = (why: Why): string => {
    if (why.kind === "platform") return why.detail;
    if (why.kind === "missingTools")
      return t("channels.missingTools", { tools: why.tools.join(", ") });
    if (why.kind === "tooLong")
      return t("channels.tooLong", { channel: CHANNELS[why.channel].label });
    return t(`channels.${why.kind}`);
  };
  /** Where they pressed; as a toast when the tab was left meanwhile. */
  const tell = (at: Pressed, lines: string[]) => {
    if (!lines.length) return;
    if (isShown()) setFailed({ at, lines });
    else toast.error(lines.join(" "));
  };
  /** `words` around the reason, but for the one that is a sentence of its own, and what is left. */
  const fail = (at: Pressed, { why, stray, keyLeft }: Stopped, words: (why: string) => string) =>
    tell(at, [
      why.kind === "tooLong" ? say(why) : words(say(why)),
      ...(stray ? [t("stray", { name: stray })] : []),
      ...(keyLeft ? [t("keyLeft")] : []),
    ]);
  /** One press: its failures shown before cleared, a dialog closed, a refused read of the settings said. */
  const pressed = async <T extends { ok: true }>(
    at: Pressed,
    act: (press: Press) => Promise<T | Stopped>,
    words: (why: string) => string,
  ): Promise<T | null> => {
    setFailed(null);
    try {
      const done = await run(at, act);
      if (done?.ok) return done;
      if (done) fail(at, done, words);
    } catch (e) {
      tell(at, [words(apiErrorMessage(e))]);
    } finally {
      setAsked(null);
    }
    return null;
  };
  const notOn = (channel: FoundPlatform, why: Why) =>
    t("channels.failing", { channel: CHANNELS[channel].label, why: say(why) });
  /** Whether a channel's row is there to say why it isn't on: one that is off says nothing. */
  const isOff = (channel: FoundPlatform) =>
    status?.rows.some((row) => row.channel === channel && row.state === "off");

  const connect = async (replacing: boolean) => {
    const key = apify.trim();
    setApify("");
    const words = (why: string) => t("apify.failed", { why });
    const done = await pressed("apify", (press) => connectApify(press, key), words);
    if (!done) return;
    toast.success(replacing ? t("apify.replaced") : t("apify.connected", { n: done.on.length }));
    tell(
      "apify",
      done.failing.filter(({ channel }) => isOff(channel)).map((f) => notOn(f.channel, f.why)),
    );
  };

  const disconnect = async () => {
    const words = (why: string) => t("apify.disconnectFailed", { why });
    if (await pressed("apify", disconnectApify, words)) toast.success(t("apify.disconnected"));
  };

  const move = async (channel: FoundPlatform, on: boolean) => {
    const { label } = CHANNELS[channel];
    const words = (why: string) =>
      t(on ? "channels.failing" : "channels.offFailed", { channel: label, why });
    const done = await pressed(channel, (press) => switchChannel(press, channel, on), words);
    if (done?.state === "on")
      toast.success(t("channels.turnedOn", { channel: label, n: done.tools ?? 0 }));
    if (done?.state === "off") toast.success(t("channels.turnedOff", { channel: label }));
  };

  /** Off is asked first when a saved search looks there (chan-08), but never to take off a connector left on (chan-22). */
  const press = async ({ channel, state }: ChannelRow, on: boolean) => {
    if (!on && state !== "leftOn") {
      setFailed(null);
      try {
        // Held like a press: the count takes a while, and another switch must wait for it.
        const saved = await hold(channel, () => tasks(SAVED));
        if (!saved || !isShown()) return;
        const searches = searchesOn(saved, channel);
        if (searches) return setAsked({ what: "switchOff", channel, searches });
      } catch (e) {
        const { label } = CHANNELS[channel];
        return tell(channel, [
          t("channels.offFailed", { channel: label, why: apiErrorMessage(e) }),
        ]);
      }
    }
    return move(channel, on);
  };

  const keyWeb = async (replacing: boolean) => {
    const key = firecrawl.trim();
    setFirecrawl("");
    const act = replacing ? replaceFirecrawlKey : addFirecrawlKey;
    const words = (why: string) => t("firecrawl.failed", { why });
    const done = await pressed("firecrawl", (press) => act(press, key), words);
    if (!done) return;
    toast.success(t(replacing ? "firecrawl.replaced" : "firecrawl.added"));
    if (done.why && isOff("web")) tell("firecrawl", [notOn("web", done.why)]);
  };

  const unkeyWeb = async () => {
    const words = (why: string) => t("firecrawl.removeFailed", { why });
    const done = await pressed("firecrawl", removeFirecrawlKey, words);
    if (!done) return;
    toast.success(t("firecrawl.removed"));
    if (done.why && isOff("web")) tell("firecrawl", [notOn("web", done.why)]);
  };

  const failure = (at: Pressed) =>
    failed?.at === at ? (
      <div role="alert" className="text-destructive grid gap-1 text-xs">
        {failed.lines.map((line) => (
          <p key={line}>{line}</p>
        ))}
      </div>
    ) : null;

  const word = (row: ChannelRow) => {
    const channel = CHANNELS[row.channel].label;
    if (row.state === "on") return t("channels.on", { n: row.tools });
    if (row.state === "waiting") return t(row.rekey ? "channels.rekey" : "channels.waiting");
    if (row.state === "failing") return notOn(row.channel, row.why);
    if (row.state === "detached" || row.state === "leftOn")
      return t(`channels.${row.state}`, { channel });
    return "";
  };

  // Nothing is drawn on a guess: neither a key asked for that is there, nor a switch (conn-11).
  if (statusError)
    return (
      <p role="alert" className="text-destructive text-xs">
        {t("statusFailed", { why: apiErrorMessage(statusError) })}
      </p>
    );
  if (!status) return <LoadingScreen className="h-40 min-h-0 bg-transparent" />;

  return (
    <div className="grid gap-3">
      {status.apify ? (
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
          action={t("apify.connect")}
          onSubmit={() => void connect(false)}
        />
      )}
      {failure("apify")}
      <div className="grid gap-1">
        <h3 id="finding-channels" className="text-sm font-medium text-gray-900">
          {t("channels.title")}
        </h3>
        <ul aria-labelledby="finding-channels" className="divide-y divide-gray-100">
          {status.rows.map((row) => {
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
                    checked={row.state !== "off"}
                    disabled={still}
                    onCheckedChange={(on) => void press(row, on)}
                  />
                </div>
                {failure(row.channel)}
                {row.channel === "web" ? (
                  <>
                    {status.firecrawl ? (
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
                        action={t("firecrawl.add")}
                        onSubmit={() => void keyWeb(false)}
                      />
                    )}
                    {failure("firecrawl")}
                  </>
                ) : null}
              </li>
            );
          })}
        </ul>
      </div>
      {status.notOurs.map(({ id, name, url }) => (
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
          onSubmit={() => void connect(true)}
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
          onSubmit={() => void keyWeb(true)}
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

/** A key's masked field, which Enter sends, with its button at the end of the line when it has one. */
function KeyField({
  id,
  label,
  hint,
  value,
  onChange,
  disabled,
  action,
  onSubmit,
}: {
  id: string;
  label: string;
  hint?: string;
  value: string;
  onChange: (value: string) => void;
  disabled: boolean;
  action?: string;
  onSubmit: () => void;
}) {
  const ready = !disabled && !!value.trim();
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
          onKeyDown={(e) => {
            if (e.key !== "Enter" || !ready) return;
            e.preventDefault();
            onSubmit();
          }}
          disabled={disabled}
          aria-describedby={hint ? `${id}-hint` : undefined}
          className="h-9"
        />
        {action ? (
          <Button variant="outline" size="sm" className="h-9" disabled={!ready} onClick={onSubmit}>
            {action}
          </Button>
        ) : null}
      </div>
      {hint ? (
        <p id={`${id}-hint`} className={grey}>
          {hint}
        </p>
      ) : null}
    </div>
  );
}
