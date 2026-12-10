import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { PublicWebForm } from "@/lib/crm/types";
import config from "@/lib/iblai/config";
import { KEPT_MS } from "@/lib/iblai/kept";
import { whiteTextContrast } from "@/lib/recruit/org-settings";
import {
  pageBranding,
  pageMetadata,
  publicFormUrl,
  readPublicPage,
} from "@/lib/recruit/public-page";

const fetchMock = vi.fn<typeof fetch>();
const now = new Date("2026-10-15T12:00:00Z");

// Each test ten minutes after the last: the platform's answers are kept a minute.
let minute = Date.now();

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime((minute += 10 * KEPT_MS));
  vi.stubGlobal("fetch", fetchMock);
});
afterEach(() => {
  fetchMock.mockReset();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  vi.useRealTimers();
});

const form: PublicWebForm = {
  app: "recruit",
  slug: "open-day",
  name: "Open day",
  metadata: {
    headline: "Come see us",
    subheadline: "Tour the campus.",
    heroImageUrl: "https://acme.edu/hero.jpg",
  },
  fields: [
    {
      key: "email",
      label: "Email",
      type: "email",
      required: true,
      placeholder: "",
      help: "",
      options: [],
    },
  ],
  success_title: "",
  success_message: "",
};

const settings = (recruit: Record<string, unknown> = {}, extra: Record<string, unknown> = {}) => ({
  platform_key: "acme",
  platform_name: "Acme",
  metadata: { apps: { recruit }, ...extra },
});

const answer = (body: unknown, status = 200) =>
  fetchMock.mockResolvedValueOnce(
    new Response(typeof body === "string" ? body : JSON.stringify(body), { status }),
  );

describe("readPublicPage (contracts/public-side.md)", () => {
  it("reads the platform's public form with no credential, and keeps its answer a minute", async () => {
    answer(form);
    const page = await readPublicPage("acme", "open-day", settings(), now);
    expect(fetchMock).toHaveBeenCalledOnce();
    expect(fetchMock).toHaveBeenCalledWith(publicFormUrl("acme", "open-day"), {
      headers: { Accept: "application/json" },
      cache: "no-store",
    });
    expect(publicFormUrl("a b", "x")).toBe(
      `${config.dmUrl()}/api/crm/orgs/a%20b/web-forms/x/?app=recruit`,
    );
    expect(page).toMatchObject({
      state: "page",
      sample: false,
      page: { title: "Open day", headline: "Come see us", published: true },
      branding: { name: "Acme", accentColor: "#0058cc" },
    });
    expect(page).not.toHaveProperty("chatSrc");
    vi.setSystemTime(Date.now() + KEPT_MS - 1);
    expect(await readPublicPage("acme", "open-day", settings(), now)).toEqual(page);
    expect(fetchMock).toHaveBeenCalledOnce();
  });

  it("puts Recruit's chat on the page once Recruit is set up (pub-27, pub-28)", async () => {
    answer(form);
    expect(
      await readPublicPage("acme", "open-day", settings({ studentAgentId: "a-1" })),
    ).toMatchObject({ chatSrc: "/chat/acme?page=open-day&frame=page" });
  });

  it("hands the page the ad tags its platform set, valid ones only (FR-121)", async () => {
    answer(form);
    const tagged = settings({
      googleTagId: "AW-1234567",
      googleAdsLabel: "Lead_1",
      metaPixelId: "x",
    });
    expect(await readPublicPage("acme", "open-day", tagged)).toMatchObject({
      tags: { googleTagId: "AW-1234567", sendTo: "AW-1234567/Lead_1" },
    });
    expect(await readPublicPage("acme", "open-day", settings())).toMatchObject({ tags: {} });
  });

  it("is not available for an unknown address, a draft, another app's form or an inactive platform (pub-03)", async () => {
    answer({ detail: "Not found." }, 404);
    answer({ detail: "Forbidden." }, 403);
    answer({ ...form, app: "" });
    for (const slug of ["gone", "inactive", "theirs"])
      expect(await readPublicPage("acme", slug, settings())).toEqual({ state: "unavailable" });
    expect(fetchMock).toHaveBeenCalledTimes(3);
    expect(await readPublicPage("", "open-day", settings())).toEqual({ state: "unavailable" });
    expect(await readPublicPage("acme", "", settings())).toEqual({ state: "unavailable" });
  });

  it.each([
    ["the platform throttles", () => answer({ detail: "Request was throttled." }, 429)],
    ["the platform errs", () => answer("<html>Bad gateway</html>", 502)],
    ["the network fails", () => fetchMock.mockRejectedValueOnce(new TypeError("fetch failed"))],
    ["the answer is not JSON", () => answer("<html>OK</html>")],
    ["the answer is not a form", () => answer({ detail: "?" })],
  ])("can't load when %s, and keeps no failure (pub-04)", async (_, fail) => {
    const error = vi.spyOn(console, "error").mockImplementation(() => {});
    fail();
    expect(await readPublicPage("acme", "open-day", settings())).toEqual({ state: "failed" });
    expect(error.mock.calls[0][0]).toMatch(/"open-day" of platform "acme" did not load/);
    answer(form);
    expect(await readPublicPage("acme", "open-day", settings())).toMatchObject({ state: "page" });
  });

  it("serves the answer it keeps for a minute, then reads again and serves no older copy (pub-04)", async () => {
    const error = vi.spyOn(console, "error").mockImplementation(() => {});
    answer(form);
    expect(await readPublicPage("acme", "open-day", settings())).toMatchObject({ state: "page" });
    vi.setSystemTime(Date.now() + KEPT_MS);
    answer("<html>Bad gateway</html>", 502);
    expect(await readPublicPage("acme", "open-day", settings())).toEqual({ state: "failed" });
    expect(error).toHaveBeenCalledOnce();
  });

  it("can't load when the proxy's read of the platform's settings failed", async () => {
    expect(await readPublicPage("acme", "open-day", null)).toEqual({ state: "failed" });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("answers the community platform from the sample, reading nothing (pub-35)", async () => {
    const page = await readPublicPage(config.mainTenantKey(), "request-information", null, now);
    expect(fetchMock).not.toHaveBeenCalled();
    expect(page).toMatchObject({
      state: "page",
      sample: true,
      page: { slug: "request-information", headline: "Find your place here.", published: true },
      branding: { name: "Northfield University" },
    });
    // The sample is no school's page: it measures nothing.
    expect(page).not.toHaveProperty("tags");
    expect(await readPublicPage(config.mainTenantKey(), "nope", null, now)).toEqual({
      state: "unavailable",
    });
  });
});

describe("pageBranding (pub-21)", () => {
  it("takes Recruit's Branding", () => {
    expect(
      pageBranding(
        settings({
          institutionName: " Acme University ",
          logoUrl: "https://acme.edu/logo.png",
          accentColor: "#7C3AED",
          contactEmail: "admissions@acme.edu",
        }),
        "acme",
      ),
    ).toEqual({
      name: "Acme University",
      logoUrl: "https://acme.edu/logo.png",
      accentColor: "#7C3AED",
      contactEmail: "admissions@acme.edu",
    });
  });

  it("falls back to the platform's name, logo and support email, and blue", () => {
    expect(
      pageBranding(
        settings(
          { logoUrl: "http://acme.edu/logo.png", accentColor: "blue" },
          { logo: "https://acme.edu/platform.png", support_email: "help@acme.edu" },
        ),
        "acme",
      ),
    ).toEqual({
      name: "Acme",
      logoUrl: "https://acme.edu/platform.png",
      accentColor: "#0058cc",
      contactEmail: "help@acme.edu",
    });
    expect(
      pageBranding({ ...settings({}, { light_logo: "https://acme.edu/l.png" }) }, "acme"),
    ).toMatchObject({ logoUrl: "https://acme.edu/l.png" });
    // A generated name is no name: the key stands in.
    expect(pageBranding({ platform_name: "2c0da5f7aa3b4c9e8d7f6a5b4c3d2e1f" }, "acme").name).toBe(
      "acme",
    );
    expect(pageBranding(null, "acme")).toEqual({
      name: "acme",
      logoUrl: "",
      accentColor: "#0058cc",
      contactEmail: "",
    });
  });

  it("darkens an accent white text would not read on", () => {
    const { accentColor } = pageBranding(settings({ accentColor: "#ffd100" }), "acme");
    expect(accentColor).not.toBe("#ffd100");
    expect(whiteTextContrast(accentColor)).toBeGreaterThanOrEqual(4.5);
  });
});

describe("pageMetadata (pub-22, pub-23)", () => {
  const branding = pageBranding(settings({ institutionName: "Acme University" }), "acme");

  it("gives a page its tab and its link preview", async () => {
    answer(form);
    const result = await readPublicPage(
      "acme",
      "open-day",
      settings({ institutionName: "Acme University" }),
    );
    expect(pageMetadata(result, "Page not available")).toEqual({
      title: { absolute: "Open day · Acme University" },
      description: "Tour the campus.",
      openGraph: {
        type: "website",
        title: "Come see us",
        description: "Tour the campus.",
        images: ["https://acme.edu/hero.jpg"],
      },
    });
  });

  it("falls back to the headline, and shows no image that isn't https", () => {
    answer({ ...form, metadata: { headline: "Come see us", heroImageUrl: "http://x/a.jpg" } });
    return readPublicPage("acme", "open-day", settings()).then((result) =>
      expect(pageMetadata(result, "Page not available")).toEqual({
        title: { absolute: "Open day · Acme" },
        description: "Come see us",
        openGraph: { type: "website", title: "Come see us" },
      }),
    );
  });

  it("tells search engines to leave an unavailable or failed page, and the sample, alone", async () => {
    const hidden = {
      title: { absolute: "Page not available" },
      robots: { index: false, follow: false },
    };
    expect(pageMetadata({ state: "unavailable" }, "Page not available")).toEqual(hidden);
    expect(pageMetadata({ state: "failed" }, "Page not available")).toEqual(hidden);
    const sample = await readPublicPage(config.mainTenantKey(), "request-information", null, now);
    expect(pageMetadata(sample, "x")).toMatchObject({ robots: { index: false, follow: false } });
    expect(branding.name).toBe("Acme University");
  });
});
