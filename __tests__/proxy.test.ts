import { unstable_doesMiddlewareMatch } from "next/experimental/testing/server";
import { NextRequest, type NextResponse } from "next/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  encodeSettings,
  forwardedSettings,
  SETTINGS_HEADER,
  settingsUrl,
} from "@/lib/security/policy";
import { KEPT_MS } from "@/lib/iblai/kept";
import { config, proxy } from "@/proxy";

// The SDK's ESM build imports `next/server` without an extension, so the real `applyCsp` loads
// from the CommonJS build of web-utils, which `@iblai/iblai-js/security/next` re-exports.
vi.mock("@iblai/iblai-js/security/next", async () => {
  const { createRequire } = await import("node:module");
  const stub = createRequire(import.meta.url).resolve("@iblai/iblai-js/security/next");
  return createRequire(stub)("@iblai/web-utils/security/next");
});

const BUCKET = "https://iblai-app-dm-media.s3.amazonaws.com";
const fetchMock = vi.fn<typeof fetch>();

// Each test ten minutes after the last: the platform's answers are kept a minute.
let minute = Date.now();

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime((minute += 10 * KEPT_MS));
  vi.stubGlobal("fetch", fetchMock);
  vi.stubEnv("CSP_MODE", "");
  vi.stubEnv("CSP_REPORT_URI", "");
});

afterEach(() => {
  fetchMock.mockReset();
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
  vi.useRealTimers();
});

/** The platform's next answer to a settings read. */
const answer = (body: unknown, status = 200) =>
  fetchMock.mockResolvedValueOnce(
    new Response(typeof body === "string" ? body : JSON.stringify(body), { status }),
  );

const visit = (path: string, headers?: HeadersInit) =>
  proxy(new NextRequest(`https://recruit.example.edu${path}`, { headers }));

/** One directive of the enforced policy. */
const directive = (response: NextResponse, name: string) =>
  response.headers
    .get("content-security-policy")
    ?.split("; ")
    .find((d) => d.startsWith(`${name} `));

// NextResponse.next hands the page its request headers as `x-middleware-request-<name>`.
const forwarded = (response: NextResponse) =>
  forwardedSettings({ get: (name) => response.headers.get(`x-middleware-request-${name}`) });

describe("every page but the public ones", () => {
  it("refuses all framing, enforces the nonce policy and reads nothing", async () => {
    for (const path of ["/", "/platform/acme/prospects", "/sso-login-complete", "/p/acme"]) {
      const response = await visit(path);
      const nonce = response.headers.get("x-middleware-request-x-nonce");
      expect(nonce).toBeTruthy();
      expect(directive(response, "script-src")).toContain(`'nonce-${nonce}' 'strict-dynamic'`);
      expect(directive(response, "frame-ancestors")).toBe("frame-ancestors 'none'");
      expect(directive(response, "connect-src")).toContain(BUCKET);
      expect(response.headers.get(`x-middleware-request-${SETTINGS_HEADER}`)).toBeNull();
    }
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("only reports under next dev", async () => {
    vi.stubEnv("NODE_ENV", "development");
    const response = await visit("/");
    expect(response.headers.get("content-security-policy")).toBeNull();
    expect(response.headers.get("content-security-policy-report-only")).toContain(
      "frame-ancestors 'none'",
    );
  });
});

describe("the chat", () => {
  const settings = {
    platform_key: "acme",
    platform_name: "Acme University",
    metadata: { apps: { recruit: { websiteOrigins: ["https://www.acme.edu", "*"] } } },
  };

  it("reads its platform's settings once, with no credential, and lets the listed sites frame it", async () => {
    answer(settings);
    const response = await visit("/chat/acme?embed=true");
    expect(fetchMock).toHaveBeenCalledOnce();
    expect(fetchMock).toHaveBeenCalledWith(settingsUrl("acme"), {
      headers: { Accept: "application/json" },
      cache: "no-store",
    });
    expect(directive(response, "frame-ancestors")).toBe(
      "frame-ancestors 'self' https://www.acme.edu",
    );
    expect(directive(response, "connect-src")).toContain(BUCKET);
    expect(forwarded(response)).toEqual(settings);
  });

  it("forwards its own read over a settings header the visitor sent", async () => {
    answer({});
    const response = await visit("/chat/acme", { [SETTINGS_HEADER]: encodeSettings(settings) });
    expect(directive(response, "frame-ancestors")).toBe("frame-ancestors 'self'");
    expect(forwarded(response)).toEqual({});
  });

  it("gives a platform the platform doesn't know, or an inactive one, no settings", async () => {
    const error = vi.spyOn(console, "error");
    for (const status of [404, 403]) {
      answer({ detail: "Not found." }, status);
      const response = await visit(`/chat/nobody-${status}`);
      expect(directive(response, "frame-ancestors")).toBe("frame-ancestors 'self'");
      expect(forwarded(response)).toEqual({});
    }
    expect(error).not.toHaveBeenCalled();
  });

  it("reads nothing for a platform key that doesn't decode", async () => {
    const response = await visit("/chat/%E0%A4%A");
    expect(fetchMock).not.toHaveBeenCalled();
    expect(directive(response, "frame-ancestors")).toBe("frame-ancestors 'self'");
    expect(forwarded(response)).toEqual({});
  });
});

describe("a landing page", () => {
  it("allows the hosts of the tags its platform set and leaves its framing open", async () => {
    const settings = {
      metadata: { apps: { recruit: { googleTagId: "AW-1234567", metaPixelId: "1234567" } } },
    };
    answer(settings);
    const response = await visit("/p/acme/open-day?utm_source=mail");
    expect(fetchMock).toHaveBeenCalledWith(settingsUrl("acme"), expect.anything());
    expect(directive(response, "frame-ancestors")).toBeUndefined();
    expect(directive(response, "connect-src")).toContain(
      `${BUCKET} https://*.googletagmanager.com`,
    );
    expect(directive(response, "connect-src")).toContain("https://www.facebook.com");
    expect(directive(response, "frame-src")).toContain(
      "https://www.googletagmanager.com https://td.doubleclick.net",
    );
    expect(forwarded(response)).toEqual(settings);
  });

  it("allows no ad host when its platform set no valid tag", async () => {
    answer({ metadata: { apps: { recruit: { googleTagId: "UA-12345", metaPixelId: "x" } } } });
    const response = await visit("/p/acme/open-day");
    expect(directive(response, "connect-src")).not.toContain("https://*.googletagmanager.com");
    expect(directive(response, "connect-src")).not.toContain("https://www.facebook.com");
    expect(directive(response, "frame-src")).not.toContain("https://www.googletagmanager.com");
  });
});

describe("a platform's settings (constitution II, 3.1.0)", () => {
  const listed = { metadata: { apps: { recruit: { websiteOrigins: ["https://www.acme.edu"] } } } };
  const frame = async (path: string) => directive(await visit(path), "frame-ancestors");

  it("are kept a minute for every public page of the platform, then read again", async () => {
    answer(listed);
    expect(await frame("/chat/acme")).toBe("frame-ancestors 'self' https://www.acme.edu");
    await visit("/p/acme/open-day");
    vi.setSystemTime(Date.now() + KEPT_MS - 1);
    expect(await frame("/chat/acme")).toBe("frame-ancestors 'self' https://www.acme.edu");
    expect(fetchMock).toHaveBeenCalledOnce();
    answer({});
    vi.setSystemTime(Date.now() + 1);
    expect(await frame("/chat/acme")).toBe("frame-ancestors 'self'");
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it("are read once for visitors arriving together", async () => {
    answer(listed);
    await Promise.all([visit("/chat/acme"), visit("/p/acme/a"), visit("/p/acme/b")]);
    expect(fetchMock).toHaveBeenCalledOnce();
  });
});

describe("a settings read that fails", () => {
  it.each([
    ["the network fails", () => fetchMock.mockRejectedValueOnce(new TypeError("fetch failed"))],
    ["the platform throttles", () => answer({ detail: "Request was throttled." }, 429)],
    ["the platform errs", () => answer("<html>Bad gateway</html>", 502)],
    ["the answer is not JSON", () => answer("<html>OK</html>")],
    ["the answer is a list", () => answer([])],
    ["the answer is null", () => answer("null")],
  ])("when %s keeps the strictest policy, says so and forwards the failure", async (_, fail) => {
    const error = vi.spyOn(console, "error").mockImplementation(() => {});
    fail();
    fail();
    const chat = await visit("/chat/acme");
    expect(directive(chat, "frame-ancestors")).toBe("frame-ancestors 'self'");
    expect(forwarded(chat)).toBeNull();
    const page = await visit("/p/acme/open-day");
    expect(directive(page, "connect-src")).not.toContain("https://*.googletagmanager.com");
    expect(directive(page, "frame-src")).not.toContain("https://www.googletagmanager.com");
    expect(forwarded(page)).toBeNull();
    expect(error).toHaveBeenCalledTimes(2);
    expect(error.mock.calls[0][0]).toMatch(/platform "acme" did not load/);
  });
});

describe("the matcher", () => {
  const matches = (url: string) => unstable_doesMiddlewareMatch({ config, url });

  it("covers every page, a platform key with a dot included", () => {
    const pages = [
      "/",
      "/platform/acme/prospects",
      "/platform/acme.edu",
      "/sso-login-complete",
      "/chat/acme",
      "/chat/acme.edu?embed=true",
      "/p/acme/open-day",
    ];
    expect(pages.filter((url) => !matches(url))).toEqual([]);
  });

  it("leaves out static files and the tool endpoints", () => {
    const others = [
      "/_next/static/chunks/main.js",
      "/_next/image?url=%2Ficon.svg&w=64&q=75",
      "/favicon.ico",
      "/embed.js",
      "/sw.js",
      "/icon.svg",
      "/icon-256.png",
      "/images/hero.jpg",
      "/api/mcp/acme",
      "/api/mcp/acme/recruit",
    ];
    expect(others.filter(matches)).toEqual([]);
  });
});
