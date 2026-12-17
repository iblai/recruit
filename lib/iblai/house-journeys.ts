/**
 * The first-run rules of an ibl.ai app (/iblai-vibe-house-journeys): the platform preview, the
 * trial-gated shell, the credit badge and the first-run gate.
 */
import config from "@/lib/iblai/config";
import { tenantHref, type TenantEntry } from "@/lib/iblai/tenant";

/** The community platform every account belongs to. */
export const mainOrg = (): string => config.mainTenantKey();

type Held = ReadonlyArray<Pick<TenantEntry, "key">>;

/**
 * The platform a signed-in user works in when the address names none (FR-012): the remembered one
 * if they still belong to it and it isn't the community one, else their first other one, else the
 * community one.
 */
export function ownOrg(stored: string, tenants: Held, main = mainOrg()): string {
  if (stored && stored !== main && tenants.some((t) => t.key === stored)) return stored;
  return tenants.find((t) => t.key && t.key !== main)?.key ?? main;
}

/** Where `/` opens: the user's platform, the query and hash kept. */
export const landingPath = (
  stored: string,
  tenants: Held,
  search = "",
  hash = "",
  main = mainOrg(),
) => `${tenantHref(ownOrg(stored, tenants, main))}${search}${hash}`;

export type Entry = {
  /** `enter` one of theirs, `main` the community one, `preview` one they don't belong to. */
  kind: "enter" | "main" | "preview";
  /** The platform the app runs on. */
  org: string;
  /** The platform previewed, when `kind` is `preview`. */
  preview?: string;
};

/**
 * Where a signed-in user works. A platform in the address they belong to is entered; one they
 * don't is previewed with the app running on their own underneath, so the SDK never attempts a
 * join from a link. With no platforms stored yet the address is trusted (the SDK decides).
 */
export function decideEntry({
  routeOrg,
  stored,
  tenants,
  main = mainOrg(),
  locked = "",
}: {
  routeOrg: string;
  stored: string;
  tenants: Held;
  main?: string;
  /** A locked build's platform, whatever the address names (FR-261). */
  locked?: string;
}): Entry {
  const asked = locked || routeOrg;
  if (tenants.length === 0) {
    const org = asked || stored || main;
    return { kind: org === main ? "main" : "enter", org };
  }
  const own = ownOrg(stored, tenants, main);
  if (asked && !tenants.some((t) => t.key === asked)) {
    return { kind: "preview", org: own, preview: asked };
  }
  const org = asked || own;
  return { kind: org === main ? "main" : "enter", org };
}

/** The OS's free-trial rule: on the community platform, not its admin, and in no other. */
export function isTrialUser(
  org: string,
  tenants: ReadonlyArray<TenantEntry>,
  main = mainOrg(),
): boolean {
  return org === main && tenants.length === 1 && tenants[0]?.key === main && !tenants[0]?.is_admin;
}

/** The community platform runs on the sample: reads answer from it, writes open the upgrade. */
export const isSampleOrg = (org: string | null | undefined, main = mainOrg()): boolean =>
  !!org && org === main;

/** The sign-in page with recruit nested inside: where the platform returns a user after a checkout. */
export function loginReturnUrl(origin: string, app = config.iblPlatform()): string {
  return `${config.authUrl()}/login?app=${encodeURIComponent(app)}&redirect-to=${encodeURIComponent(origin)}`;
}

/**
 * ibl.ai's own $0 sign-up, the checkout `ibl.ai/join` resolves to, told to come back here. The
 * platform merges its return parameters into `redirect_url` without disturbing the nested address;
 * the sign-in signs the new platform's admin in and hands back to recruit, and a cancelled checkout
 * returns the same way. The email prefills and locks the checkout, so the new platform attaches to
 * this account.
 */
export function createPlatformUrl(origin: string, email = ""): string {
  const back = loginReturnUrl(origin);
  const params = new URLSearchParams({ redirect_url: back, cancel_url: back });
  if (email) params.set("email", email);
  return `${config.dmUrl()}/api/service/stripe/checkout/redirect/credits-free-plan/?${params}`;
}

export type OnboardingFlow = "admin" | "user";

/**
 * Which flow `/onboarding` runs, the LMS's rule: members get the member flow; admins get it too
 * when the platform has one configured, and the setup flow when none is or `?flow=admin` asks. An
 * agent link is a member link.
 */
export function onboardingFlow({
  isAdmin,
  flowParam,
  agentId,
  formReady,
}: {
  isAdmin: boolean;
  flowParam?: string | null;
  agentId?: string | null;
  /** The platform's form is on and has a question or an agent. */
  formReady: boolean;
}): OnboardingFlow {
  if (!isAdmin) return "user";
  if (flowParam === "admin" || flowParam === "user") return flowParam;
  if (agentId) return "user";
  return formReady ? "user" : "admin";
}

/** Who is sent to `/onboarding` on first run: an admin until setup is done, a member while the form waits. */
export function firstRunTarget({
  isAdmin,
  completed,
  formReady,
  submitted,
}: {
  isAdmin: boolean;
  /** `onboarding.completed` in the admin's own platform metadata. */
  completed: boolean;
  formReady: boolean;
  /** The member's answers are already in the platform's metadata. */
  submitted: boolean;
}): OnboardingFlow | null {
  if (isAdmin) return completed ? null : "admin";
  return formReady && !submitted ? "user" : null;
}
