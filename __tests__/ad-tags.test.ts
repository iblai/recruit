import { describe, expect, it } from "vitest";
import {
  adTagHosts,
  adTags,
  choiceKey,
  isAdsLabel,
  isGoogleTagId,
  isMetaPixelId,
  leadCalls,
  tagGate,
  tagKinds,
  viewCalls,
} from "@/lib/recruit/ad-tags";

const ATTACKS = [
  `G-ABC123'`,
  `G-ABC123"`,
  "G-ABC<script>",
  "G-ABC 123",
  "https://evil.example/G-ABC123",
  "G-ABC123,G-DEF456",
  "",
];

describe("validators", () => {
  it("accept real IDs", () => {
    expect(isGoogleTagId("G-ABC123XYZ")).toBe(true);
    expect(isGoogleTagId("AW-123456789")).toBe(true);
    expect(isGoogleTagId("GT-ABCD1234")).toBe(true);
    expect(isMetaPixelId("123456789012345")).toBe(true);
  });

  it("refuse injection attempts", () => {
    for (const v of ATTACKS) {
      expect(isGoogleTagId(v)).toBe(false);
      expect(isMetaPixelId(v)).toBe(false);
    }
    for (const v of [
      "12345'",
      "12345 6789",
      "<12345>",
      "12345,67890",
      "https://x/12345",
      "g-abc1",
    ]) {
      expect(isMetaPixelId(v)).toBe(false);
      expect(isGoogleTagId(v)).toBe(false);
    }
  });

  it("refuse anything but a string, even one that prints as an ID", () => {
    for (const v of [1234567, ["G-ABC123"], ["1234567"], { id: "G-ABC123" }, null, undefined]) {
      expect(isGoogleTagId(v)).toBe(false);
      expect(isMetaPixelId(v)).toBe(false);
      expect(isAdsLabel(v)).toBe(false);
    }
  });

  it("take a Google Ads conversion label of 4 to 40 letters, digits, - and _", () => {
    for (const v of ["AbC_12-x", "abcd", "a".repeat(40)]) expect(isAdsLabel(v)).toBe(true);
    for (const v of [...ATTACKS, "abc", "a".repeat(41), "ab cd", "ab/cd", "AW-123/abcd"])
      expect(isAdsLabel(v)).toBe(false);
  });
});

describe("adTags", () => {
  it("keeps only the IDs that are safe to load", () => {
    expect(adTags({ googleTagId: "G-ABC123", metaPixelId: "x" })).toEqual({
      googleTagId: "G-ABC123",
    });
    expect(adTags({ googleTagId: "AW-1234567", metaPixelId: "1234567" })).toEqual({
      googleTagId: "AW-1234567",
      metaPixelId: "1234567",
    });
    expect(adTags({ googleTagId: ["G-ABC123"], metaPixelId: 1234567 } as never)).toEqual({});
    expect(adTags({})).toEqual({});
  });

  it("reports a conversion to the Ads label only with an AW- tag (brand-07)", () => {
    expect(adTags({ googleTagId: "AW-1234567", googleAdsLabel: "AbC_12-x" })).toEqual({
      googleTagId: "AW-1234567",
      sendTo: "AW-1234567/AbC_12-x",
    });
    for (const googleTagId of ["G-ABC123", "GT-ABCD1234"])
      expect(adTags({ googleTagId, googleAdsLabel: "AbC_12-x" })).toEqual({ googleTagId });
    expect(adTags({ googleTagId: "AW-1234567", googleAdsLabel: "a b" })).toEqual({
      googleTagId: "AW-1234567",
    });
    expect(adTags({ googleAdsLabel: "AbC_12-x" })).toEqual({});
  });
});

describe("the consent gate (brand-09, pub-31)", () => {
  const both = { googleTagId: "G-ABC123", metaPixelId: "1234567" };

  it("asks until the visitor chooses, and loads only after Allow", () => {
    expect(tagGate(both, false, null)).toBe("ask");
    expect(tagGate(both, false, "something else")).toBe("ask");
    expect(tagGate(both, false, "allow")).toBe("on");
    expect(tagGate(both, false, "decline")).toBe("off");
    expect(tagGate({ metaPixelId: "1234567" }, false, null)).toBe("ask");
  });

  it("never loads for staff signed in on the site, whatever was chosen", () => {
    for (const choice of [null, "allow", "decline"])
      expect(tagGate(both, true, choice)).toBe("off");
  });

  it("asks nothing on a page whose platform set no tag", () => {
    expect(tagGate({}, false, null)).toBe("off");
    expect(tagGate({}, false, "allow")).toBe("off");
  });

  it("keeps the choice per platform", () => {
    expect(choiceKey("acme")).toBe("recruit:ad-tags:acme");
    expect(choiceKey("acme")).not.toBe(choiceKey("other"));
  });
});

describe("what the tags are told", () => {
  const now = new Date("2026-12-02T10:00:00Z");
  const all = { googleTagId: "AW-1234567", sendTo: "AW-1234567/AbC_12-x", metaPixelId: "1234567" };

  it("reports the page view, turning off what collects form data on its own first (pub-29)", () => {
    expect(viewCalls(all, now)).toEqual([
      ["gtag", "consent", "default", { ad_user_data: "denied" }],
      ["gtag", "js", now],
      ["gtag", "config", "AW-1234567"],
      ["fbq", "set", "autoConfig", false, "1234567"],
      ["fbq", "init", "1234567"],
      ["fbq", "track", "PageView"],
    ]);
    expect(viewCalls({ metaPixelId: "1234567" }, now).map(([tag]) => tag)).toEqual([
      "fbq",
      "fbq",
      "fbq",
    ]);
    expect(viewCalls({}, now)).toEqual([]);
  });

  it("reports one lead for a submission the platform filed as new, and nothing else (pub-30)", () => {
    expect(leadCalls(all, true)).toEqual([
      ["gtag", "event", "generate_lead"],
      ["gtag", "event", "conversion", { send_to: "AW-1234567/AbC_12-x" }],
      ["fbq", "track", "Lead"],
    ]);
    expect(leadCalls({ googleTagId: "G-ABC123" }, true)).toEqual([
      ["gtag", "event", "generate_lead"],
    ]);
    expect(leadCalls({ metaPixelId: "1234567" }, true)).toEqual([["fbq", "track", "Lead"]]);
  });

  it("reports nothing for identical answers the platform filed once already", () => {
    expect(leadCalls(all, false)).toEqual([]);
    expect(leadCalls({}, true)).toEqual([]);
  });

  it("names the tags in the footer's words", () => {
    expect(tagKinds({ googleTagId: "G-ABC123" })).toBe("google");
    expect(tagKinds({ metaPixelId: "1234567" })).toBe("meta");
    expect(tagKinds(all)).toBe("both");
  });
});

describe("adTagHosts", () => {
  it("names no host without tags", () => {
    expect(adTagHosts({})).toEqual({ connectSrc: [], frameSrc: [] });
  });

  it("names only the hosts of the tags set", () => {
    const ga = adTagHosts({ googleTagId: "G-ABC123" });
    expect(ga.connectSrc).toContain("https://*.google-analytics.com");
    expect(ga.connectSrc).not.toContain("https://www.googleadservices.com");
    expect(ga.connectSrc).not.toContain("https://www.facebook.com");
    expect(ga.frameSrc).toEqual(["https://www.googletagmanager.com"]);

    const ads = adTagHosts({ googleTagId: "AW-1234567" });
    expect(ads.connectSrc).toContain("https://www.googleadservices.com");
    expect(ads.frameSrc).toEqual([
      "https://www.googletagmanager.com",
      "https://td.doubleclick.net",
    ]);
    // Every source is an https origin, so nothing here can widen a directive past a host.
    for (const host of [...ads.connectSrc, ...ads.frameSrc]) {
      expect(host).toMatch(/^https:\/\/[*a-z0-9.-]+$/);
    }

    expect(adTagHosts({ metaPixelId: "1234567" })).toEqual({
      connectSrc: ["https://www.facebook.com"],
      frameSrc: [],
    });
  });
});
