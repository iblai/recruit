import { afterEach, describe, expect, it, vi } from "vitest";
import { adTagHosts } from "@/lib/recruit/ad-tags";
import {
  encodeSettings,
  forwardedSettings,
  policyFor,
  publicRoute,
  SETTINGS_HEADER,
} from "@/lib/security/policy";

const BUCKET = "https://iblai-app-dm-media.s3.amazonaws.com";
const CHAT = { kind: "chat", platform: "acme" } as const;
const PAGE = { kind: "page", platform: "acme" } as const;

afterEach(() => {
  vi.unstubAllEnvs();
});

describe("publicRoute", () => {
  it("names the chat's and a landing page's platform", () => {
    expect(publicRoute("/chat/acme")).toEqual(CHAT);
    expect(publicRoute("/p/acme/open-day")).toEqual(PAGE);
    expect(publicRoute("/chat/acme%20u")).toEqual({ kind: "chat", platform: "acme u" });
  });

  it("gives a key that doesn't decode no platform", () => {
    expect(publicRoute("/chat/%E0%A4%A")).toEqual({ kind: "chat", platform: "" });
    expect(publicRoute("/p/%E0%A4%A/open-day")).toEqual({ kind: "page", platform: "" });
  });

  it("is null on every other page", () => {
    for (const path of [
      "/",
      "/platform/acme",
      "/platform/acme/prospects",
      "/sso-login-complete",
      "/error/403",
      "/chat",
      "/chat/",
      "/chat/acme/x",
      "/p/acme",
      "/p/acme/",
      "/p/acme/open-day/x",
      "/pages/acme/open-day",
    ]) {
      expect(publicRoute(path)).toBeNull();
    }
  });
});

describe("settingsUrl", () => {
  it("is the platform's public metadata read, the first recruit's", async () => {
    vi.stubEnv("NEXT_PUBLIC_API_BASE_URL", "");
    vi.stubEnv("NEXT_PUBLIC_PLATFORM_BASE_DOMAIN", "");
    vi.resetModules();
    const { settingsUrl } = await import("@/lib/security/policy");
    expect(settingsUrl("acme")).toBe("https://api.iblai.app/dm/api/core/orgs/acme/metadata/");
    expect(settingsUrl("acme u/1")).toBe(
      "https://api.iblai.app/dm/api/core/orgs/acme%20u%2F1/metadata/",
    );
  });
});

describe("policyFor", () => {
  const recruit = {
    websiteOrigins: ["https://www.northfield.edu", "https://evil.example; script-src *"],
    googleTagId: "AW-1234567",
    metaPixelId: "1234567",
  };
  const settings = { metadata: { apps: { recruit } } };

  it("refuses all framing on the signed-in app", () => {
    expect(policyFor(null, null)).toEqual({ frameAncestors: "none", connectSrc: [BUCKET] });
  });

  it("lets the sites the platform listed frame the chat", () => {
    expect(policyFor(CHAT, settings)).toEqual({
      frameAncestors: ["https://www.northfield.edu"],
      connectSrc: [BUCKET],
    });
  });

  it("allows a landing page its tags' hosts and leaves its framing open", () => {
    const hosts = adTagHosts({ googleTagId: "AW-1234567", metaPixelId: "1234567" });
    expect(policyFor(PAGE, settings)).toEqual({
      frameAncestors: false,
      connectSrc: [BUCKET, ...hosts.connectSrc],
      frameSrc: hosts.frameSrc,
    });
  });

  it("adds nothing for a platform with no settings or a read that failed", () => {
    for (const none of [{}, null]) {
      expect(policyFor(CHAT, none)).toEqual({ frameAncestors: [], connectSrc: [BUCKET] });
      expect(policyFor(PAGE, none)).toEqual({
        frameAncestors: false,
        connectSrc: [BUCKET],
        frameSrc: [],
      });
    }
  });
});

describe("the forwarded settings", () => {
  const read = (value: string) => forwardedSettings(new Headers({ [SETTINGS_HEADER]: value }));

  it("come through the header whole, names in any script included", () => {
    const settings = {
      platform_key: "acme",
      platform_name: "Université d’Été 大学",
      metadata: { apps: { recruit: { studentVoice: "Warm — never pushy ✓" } } },
    };
    expect(encodeSettings(settings)).toMatch(/^[A-Za-z0-9+/=]+$/);
    expect(read(encodeSettings(settings))).toEqual(settings);
    expect(read(encodeSettings({}))).toEqual({});
  });

  it("carry a read that failed as null", () => {
    expect(read(encodeSettings(null))).toBeNull();
  });

  it("fail loudly when the proxy did not run", () => {
    expect(() => forwardedSettings(new Headers())).toThrow(/proxy\.ts did not run/);
  });
});
