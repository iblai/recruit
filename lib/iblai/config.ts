/**
 * ibl.ai/recruit's configuration: public build values, with hosted iblai.app's defaults in code.
 * With no env at all every service goes through https://api.iblai.app and sign-in through
 * https://login.iblai.app; `.env.local` (from `.env.example`) points a self-hosted platform's
 * deployment elsewhere. The platform itself comes from the address (`/platform/[tenantKey]/…`).
 */

// Next.js inlines NEXT_PUBLIC_* values only where they appear as literal references.
const env = {
  NEXT_PUBLIC_API_BASE_URL: process.env.NEXT_PUBLIC_API_BASE_URL,
  NEXT_PUBLIC_AUTH_URL: process.env.NEXT_PUBLIC_AUTH_URL,
  NEXT_PUBLIC_BASE_WS_URL: process.env.NEXT_PUBLIC_BASE_WS_URL,
  NEXT_PUBLIC_LEGACY_LMS_URL: process.env.NEXT_PUBLIC_LEGACY_LMS_URL,
  NEXT_PUBLIC_PLATFORM_BASE_DOMAIN: process.env.NEXT_PUBLIC_PLATFORM_BASE_DOMAIN,
  NEXT_PUBLIC_MAIN_TENANT_KEY: process.env.NEXT_PUBLIC_MAIN_TENANT_KEY,
  NEXT_PUBLIC_IBL_PLATFORM: process.env.NEXT_PUBLIC_IBL_PLATFORM,
  NEXT_PUBLIC_TAURI_CUSTOM_SCHEME: process.env.NEXT_PUBLIC_TAURI_CUSTOM_SCHEME,
  NEXT_PUBLIC_APP_NAME: process.env.NEXT_PUBLIC_APP_NAME,
  NEXT_PUBLIC_APP_URL: process.env.NEXT_PUBLIC_APP_URL,
  NEXT_PUBLIC_SUPPORT_EMAIL: process.env.NEXT_PUBLIC_SUPPORT_EMAIL,
  NEXT_PUBLIC_HELP_CENTER_URL: process.env.NEXT_PUBLIC_HELP_CENTER_URL,
  NEXT_PUBLIC_DOCUMENTATION_URL: process.env.NEXT_PUBLIC_DOCUMENTATION_URL,
  NEXT_PUBLIC_OS_URL: process.env.NEXT_PUBLIC_OS_URL,
  NEXT_PUBLIC_SIS_URL: process.env.NEXT_PUBLIC_SIS_URL,
  NEXT_PUBLIC_ENABLE_RBAC: process.env.NEXT_PUBLIC_ENABLE_RBAC,
  NEXT_PUBLIC_ENABLE_GRAVATAR_ON_PROFILE_PIC:
    process.env.NEXT_PUBLIC_ENABLE_GRAVATAR_ON_PROFILE_PIC,
  NEXT_PUBLIC_DEFAULT_CURRENCY: process.env.NEXT_PUBLIC_DEFAULT_CURRENCY,
  NEXT_PUBLIC_DEFAULT_AGENT_ID: process.env.NEXT_PUBLIC_DEFAULT_AGENT_ID,
  NEXT_PUBLIC_AGENT_TURNS: process.env.NEXT_PUBLIC_AGENT_TURNS,
  NEXT_PUBLIC_APIFY_MCP_URL: process.env.NEXT_PUBLIC_APIFY_MCP_URL,
  NEXT_PUBLIC_FIRECRAWL_MCP_URL: process.env.NEXT_PUBLIC_FIRECRAWL_MCP_URL,
};

/** The build-time value when it isn't empty, else the fallback. */
export const getEnv = (key: keyof typeof env, fallback = ""): string => env[key] || fallback;

const domain = () => getEnv("NEXT_PUBLIC_PLATFORM_BASE_DOMAIN", "iblai.app");

// Hosted iblai.app goes through the consolidated API (its per-service hosts refuse the sign-in's
// tokens); another domain with no API base runs each service on its own host.
const apiBase = () =>
  getEnv("NEXT_PUBLIC_API_BASE_URL", domain() === "iblai.app" ? "https://api.iblai.app" : "");

const config = {
  authUrl: () => getEnv("NEXT_PUBLIC_AUTH_URL", `https://login.${domain()}`),
  lmsUrl: () => (apiBase() ? `${apiBase()}/lms` : `https://learn.${domain()}`),
  /** The platform's DM: the CRM lives under `/api/crm/`. */
  dmUrl: () => (apiBase() ? `${apiBase()}/dm` : `https://base.manager.${domain()}`),
  legacyLmsUrl: () => getEnv("NEXT_PUBLIC_LEGACY_LMS_URL", `https://learn.${domain()}`),
  baseWsUrl: () => getEnv("NEXT_PUBLIC_BASE_WS_URL", `wss://asgi.data.${domain()}`),
  /** The community platform: where a user lands when nothing else resolves. */
  mainTenantKey: () => getEnv("NEXT_PUBLIC_MAIN_TENANT_KEY", "main"),
  /** `app=` sent to the sign-in app, as the OS sends it, so every platform signs in. */
  iblPlatform: () => getEnv("NEXT_PUBLIC_IBL_PLATFORM", "mentor"),
  tauriCustomScheme: () => getEnv("NEXT_PUBLIC_TAURI_CUSTOM_SCHEME", "iblai-recruit"),
  platformBaseDomain: domain,
  appName: () => getEnv("NEXT_PUBLIC_APP_NAME", "ibl.ai/recruit"),
  /** Recruit's one address: every return and link is built from it (FR-017). */
  appUrl: () => {
    const url = getEnv("NEXT_PUBLIC_APP_URL").replace(/\/+$/, "");
    if (!url)
      throw new Error("NEXT_PUBLIC_APP_URL is not set: recruit's address is set at deployment");
    return url;
  },
  supportEmail: () => getEnv("NEXT_PUBLIC_SUPPORT_EMAIL", "support@ibl.ai"),
  helpCenterUrl: () => getEnv("NEXT_PUBLIC_HELP_CENTER_URL", "https://ibl.ai/support"),
  documentationUrl: () =>
    getEnv("NEXT_PUBLIC_DOCUMENTATION_URL", "https://github.com/iblai/recruit#readme"),
  /** The Agentic OS: agents, billing and the platform's administration. */
  osUrl: () => getEnv("NEXT_PUBLIC_OS_URL", "https://os.ibl.ai"),
  /** The SIS students are invited into; no default, since a school may not run it (spec 003). */
  sisUrl: () => getEnv("NEXT_PUBLIC_SIS_URL").replace(/\/+$/, ""),
  enableRBAC: () => getEnv("NEXT_PUBLIC_ENABLE_RBAC") === "true",
  enableGravatarOnProfilePic: () =>
    getEnv("NEXT_PUBLIC_ENABLE_GRAVATAR_ON_PROFILE_PIC") !== "false",
  defaultCurrency: () => getEnv("NEXT_PUBLIC_DEFAULT_CURRENCY", "USD"),
  /** A Chief of Staff pinned at build time; empty reads the one the platform set up. */
  defaultAgentId: () => getEnv("NEXT_PUBLIC_DEFAULT_AGENT_ID"),
  /** Agent turns from the browser (send, enrich, draft); "off" while the platform's probe fails. */
  agentTurns: () => getEnv("NEXT_PUBLIC_AGENT_TURNS") !== "off",
  /** Apify's connector, which the four social channels' addresses are built on. */
  apifyMcpUrl: () =>
    getEnv("NEXT_PUBLIC_APIFY_MCP_URL", "https://mcp.apify.com").replace(/\/+$/, ""),
  /** Firecrawl's connector, the Web channel's address. */
  firecrawlMcpUrl: () =>
    getEnv("NEXT_PUBLIC_FIRECRAWL_MCP_URL", "https://mcp.firecrawl.dev/v2/mcp").replace(/\/+$/, ""),
};

export default config;
