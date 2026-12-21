import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

// `lib/iblai/config.ts` captures `process.env.NEXT_PUBLIC_*` at load, as Next.js inlines them.
const PUBLIC_KEYS = [
  "NEXT_PUBLIC_API_BASE_URL",
  "NEXT_PUBLIC_AUTH_URL",
  "NEXT_PUBLIC_BASE_WS_URL",
  "NEXT_PUBLIC_LEGACY_LMS_URL",
  "NEXT_PUBLIC_PLATFORM_BASE_DOMAIN",
  "NEXT_PUBLIC_MAIN_TENANT_KEY",
  "NEXT_PUBLIC_IBL_PLATFORM",
  "NEXT_PUBLIC_TAURI_CUSTOM_SCHEME",
  "NEXT_PUBLIC_APP_NAME",
  "NEXT_PUBLIC_APP_URL",
  "NEXT_PUBLIC_SUPPORT_EMAIL",
  "NEXT_PUBLIC_HELP_CENTER_URL",
  "NEXT_PUBLIC_DOCUMENTATION_URL",
  "NEXT_PUBLIC_OS_URL",
  "NEXT_PUBLIC_SIS_URL",
  "NEXT_PUBLIC_ENABLE_RBAC",
  "NEXT_PUBLIC_ENABLE_GRAVATAR_ON_PROFILE_PIC",
  "NEXT_PUBLIC_DEFAULT_CURRENCY",
  "NEXT_PUBLIC_DEFAULT_AGENT_ID",
  "NEXT_PUBLIC_APIFY_MCP_URL",
  "NEXT_PUBLIC_FIRECRAWL_MCP_URL",
];

async function loadConfig(values: Record<string, string> = {}) {
  for (const [key, value] of Object.entries(values)) vi.stubEnv(key, value);
  vi.resetModules();
  return (await import("@/lib/iblai/config")).default;
}

beforeEach(() => {
  for (const key of PUBLIC_KEYS) vi.stubEnv(key, "");
});

afterEach(() => {
  vi.unstubAllEnvs();
});

describe("hosted iblai.app defaults", () => {
  it("signs in through login.iblai.app as the `mentor` app", async () => {
    const config = await loadConfig();
    expect(config.authUrl()).toBe("https://login.iblai.app");
    expect(config.iblPlatform()).toBe("mentor");
  });

  it("routes every service through the consolidated API", async () => {
    const config = await loadConfig();
    expect(config.dmUrl()).toBe("https://api.iblai.app/dm");
    expect(config.lmsUrl()).toBe("https://api.iblai.app/lms");
  });

  it("fills in the remaining defaults", async () => {
    const config = await loadConfig();
    expect(config.mainTenantKey()).toBe("main");
    expect(config.platformBaseDomain()).toBe("iblai.app");
    expect(config.baseWsUrl()).toBe("wss://asgi.data.iblai.app");
    expect(config.legacyLmsUrl()).toBe("https://learn.iblai.app");
    expect(config.appName()).toBe("ibl.ai/recruit");
    expect(config.supportEmail()).toBe("support@ibl.ai");
    expect(config.documentationUrl()).toBe("https://github.com/iblai/recruit#readme");
    expect(config.helpCenterUrl()).toBe("https://ibl.ai/support");
    expect(config.osUrl()).toBe("https://os.ibl.ai");
    expect(config.tauriCustomScheme()).toBe("iblai-recruit");
    expect(config.defaultCurrency()).toBe("USD");
    expect(config.defaultAgentId()).toBe("");
    expect(config.enableRBAC()).toBe(false);
    expect(config.enableGravatarOnProfilePic()).toBe(true);
  });
});

describe("build-time overrides", () => {
  it("honors an explicit sign-in address, community platform and sign-in app", async () => {
    const config = await loadConfig({
      NEXT_PUBLIC_AUTH_URL: "https://auth.example.org",
      NEXT_PUBLIC_MAIN_TENANT_KEY: "community",
      NEXT_PUBLIC_IBL_PLATFORM: "crm",
    });
    expect(config.authUrl()).toBe("https://auth.example.org");
    expect(config.mainTenantKey()).toBe("community");
    expect(config.iblPlatform()).toBe("crm");
  });

  it("hangs every service off an explicit API base, on any domain", async () => {
    const config = await loadConfig({
      NEXT_PUBLIC_PLATFORM_BASE_DOMAIN: "example.org",
      NEXT_PUBLIC_API_BASE_URL: "https://api.example.org",
    });
    expect(config.dmUrl()).toBe("https://api.example.org/dm");
    expect(config.lmsUrl()).toBe("https://api.example.org/lms");
  });

  it("uses each service's own host on a self-hosted domain with no API base", async () => {
    const config = await loadConfig({ NEXT_PUBLIC_PLATFORM_BASE_DOMAIN: "example.org" });
    expect(config.platformBaseDomain()).toBe("example.org");
    expect(config.dmUrl()).toBe("https://base.manager.example.org");
    expect(config.lmsUrl()).toBe("https://learn.example.org");
    expect(config.authUrl()).toBe("https://login.example.org");
    expect(config.baseWsUrl()).toBe("wss://asgi.data.example.org");
  });

  it("reads the flags and the pinned agent", async () => {
    const config = await loadConfig({
      NEXT_PUBLIC_ENABLE_RBAC: "true",
      NEXT_PUBLIC_ENABLE_GRAVATAR_ON_PROFILE_PIC: "false",
      NEXT_PUBLIC_DEFAULT_AGENT_ID: "agent-1",
    });
    expect(config.enableRBAC()).toBe(true);
    expect(config.enableGravatarOnProfilePic()).toBe(false);
    expect(config.defaultAgentId()).toBe("agent-1");
  });
});

describe("recruit's one address (FR-017)", () => {
  it("is NEXT_PUBLIC_APP_URL without trailing slashes", async () => {
    const config = await loadConfig({ NEXT_PUBLIC_APP_URL: "https://recruit.example.edu///" });
    expect(config.appUrl()).toBe("https://recruit.example.edu");
  });

  it("fails loudly when it isn't set", async () => {
    const config = await loadConfig();
    expect(() => config.appUrl()).toThrow(/NEXT_PUBLIC_APP_URL is not set/);
  });
});

describe("the SIS's address (spec 003, R7)", () => {
  it("is empty when unset, so nothing links into an SIS the school may not run", async () => {
    const config = await loadConfig();
    expect(config.sisUrl()).toBe("");
  });

  it("is NEXT_PUBLIC_SIS_URL without trailing slashes", async () => {
    const config = await loadConfig({ NEXT_PUBLIC_SIS_URL: "https://sis.iblai.me//" });
    expect(config.sisUrl()).toBe("https://sis.iblai.me");
  });
});

describe("the channels' connector addresses (spec 007)", () => {
  it("are Apify's and Firecrawl's own unless the build names others", async () => {
    const config = await loadConfig();
    expect(config.apifyMcpUrl()).toBe("https://mcp.apify.com");
    expect(config.firecrawlMcpUrl()).toBe("https://mcp.firecrawl.dev/v2/mcp");
  });

  it("follow the build's configuration, without trailing slashes", async () => {
    const config = await loadConfig({
      NEXT_PUBLIC_APIFY_MCP_URL: "https://stand-ins.example.edu/apify/",
      NEXT_PUBLIC_FIRECRAWL_MCP_URL: "https://stand-ins.example.edu/firecrawl//",
    });
    expect(config.apifyMcpUrl()).toBe("https://stand-ins.example.edu/apify");
    expect(config.firecrawlMcpUrl()).toBe("https://stand-ins.example.edu/firecrawl");
  });
});

describe("getEnv", () => {
  it("treats an empty value as unset", async () => {
    vi.resetModules();
    const { getEnv } = await import("@/lib/iblai/config");
    expect(getEnv("NEXT_PUBLIC_APP_NAME", "fallback")).toBe("fallback");
    expect(getEnv("NEXT_PUBLIC_APP_NAME")).toBe("");
  });
});
