"use client";

import { useEffect, useState } from "react";
import { useTranslations } from "next-intl";
import {
  STAFF_KEYS,
  choiceKey,
  leadCalls,
  tagGate,
  tagKinds,
  viewCalls,
  type AdTags as Tags,
  type TagCall,
} from "@/lib/recruit/ad-tags";

type Queue = ((...args: unknown[]) => void) & {
  queue?: unknown[][];
  callMethod?: (...args: unknown[]) => void;
  push?: unknown;
  loaded?: boolean;
  version?: string;
};
type TagWindow = Window & { dataLayer?: unknown[]; gtag?: Queue; fbq?: Queue; _fbq?: Queue };

// The tags this page loaded, once its visitor allowed them: a sign-up reports to these only.
let loaded: Tags | undefined;

function stored(key: string, storage: "localStorage" | "sessionStorage" = "localStorage") {
  try {
    return window[storage].getItem(key);
  } catch {
    return null;
  }
}

function addScript(src: string) {
  const script = document.createElement("script");
  script.async = true;
  script.src = src;
  document.head.appendChild(script);
}

function call(calls: TagCall[]) {
  const w = window as TagWindow;
  for (const [tag, ...args] of calls) w[tag]?.(...args);
}

/** Loads the vendors' scripts and reports the page view (pub-29); a tag that fails never breaks the page (pub-32). */
function load(tags: Tags) {
  if (loaded) return;
  loaded = tags;
  const w = window as TagWindow;
  try {
    if (tags.googleTagId) {
      w.dataLayer = w.dataLayer || [];
      // gtag.js reads the `arguments` object, not an array.
      w.gtag = function () {
        // eslint-disable-next-line prefer-rest-params
        w.dataLayer!.push(arguments);
      };
      addScript(
        `https://www.googletagmanager.com/gtag/js?id=${encodeURIComponent(tags.googleTagId)}`,
      );
    }
    if (tags.metaPixelId) {
      const fbq: Queue = (...args: unknown[]) => {
        if (fbq.callMethod) fbq.callMethod(...args);
        else fbq.queue!.push(args);
      };
      fbq.queue = [];
      fbq.push = fbq;
      fbq.loaded = true;
      fbq.version = "2.0";
      w.fbq = w._fbq = fbq;
      addScript("https://connect.facebook.net/en_US/fbevents.js");
    }
    call(viewCalls(tags));
  } catch {
    // Measurement never blocks the visitor.
  }
}

/** Tells the tags the visitor allowed of a sign-up: one lead when the platform filed it as new (pub-30). */
export function reportSignUp(created: boolean) {
  if (!loaded) return;
  try {
    call(leadCalls(loaded, created));
  } catch {
    // Measurement never blocks the visitor.
  }
}

/**
 * The quiet line at the foot of a page whose platform set tags: nothing loads until the visitor
 * allows it, the choice is kept on the device, and staff signed in on this site get neither
 * (brand-09, pub-29, pub-31).
 */
export function AdTags({
  tags,
  platform,
  institution,
}: {
  tags: Tags;
  platform: string;
  institution: string;
}) {
  const t = useTranslations("landing.adTags");
  const [gate, setGate] = useState<"off" | "ask" | "on">("off");

  useEffect(() => {
    // A tag's script could read a staff session stored on this site.
    const staff = STAFF_KEYS.some((k) => stored(k) || stored(k, "sessionStorage"));
    setGate(tagGate(tags, staff, stored(choiceKey(platform))));
  }, [tags, platform]);

  useEffect(() => {
    if (gate === "on") load(tags);
  }, [gate, tags]);

  const choose = (choice: "allow" | "decline") => {
    try {
      localStorage.setItem(choiceKey(platform), choice);
    } catch {
      // Kept for this visit only.
    }
    setGate(choice === "allow" ? "on" : "off");
  };

  if (gate === "off") return null;
  return (
    <p className="basis-full">
      {gate === "on" ? (
        t("uses", { tags: tagKinds(tags) })
      ) : (
        <>
          {t("ask", { institution })}{" "}
          <button
            type="button"
            onClick={() => choose("allow")}
            className="font-medium underline underline-offset-2"
          >
            {t("allow")}
          </button>
          {" · "}
          <button
            type="button"
            onClick={() => choose("decline")}
            className="underline underline-offset-2"
          >
            {t("decline")}
          </button>
        </>
      )}
    </p>
  );
}
