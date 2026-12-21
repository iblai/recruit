/**
 * Recruit's settings: `apps.recruit` in the platform's public metadata (data-model.md). Pure;
 * written by admins, read by the pages, the tool endpoints and the public side.
 */
import type { FoundPlatform } from "@/lib/recruit/found";

export interface RecruitSettings {
  /** The Chief of Staff (`unique_id`), saved as soon as it is made. */
  agentId?: string;
  /** The platform's record of the Chief of Staff's tool endpoint. */
  mcpServerId?: number;
  /** When an admin last ran the Chief of Staff's setup. */
  setupCompletedAt?: string;
  /** What the tools' key may do: the CRM User role, or all its admin may. */
  toolsAccess?: "crm-user" | "owner";
  /** The agent that sends an approved email, and its one mail connector. */
  outboxAgentId?: string;
  mailConnector?: { id: number; name: string };
  /** The postal address at the foot of an email to a published contact. */
  mailingAddress?: string;
  /** Recruit, the agent students talk to (`unique_id`). */
  studentAgentId?: string;
  /** The platform's record of Recruit's tool endpoint. */
  studentMcpServerId?: number;
  /** When an admin last ran Recruit's setup. */
  studentSetupCompletedAt?: string;
  /** How Recruit sounds, in the school's words. */
  studentVoice?: string;
  /** Who gets a handoff: a member by program (lowercase), then the default. */
  counselors?: Record<string, number | null>;
  handoffCounselorId?: number | null;
  /** Why the school may contact students it finds in public; finding is off until it is written. */
  foundBasis?: string;
  /** Each finding channel's switch; see `channelOn` for a channel that was never moved. */
  channels?: Partial<Record<FoundPlatform, boolean>>;
  /** The connector recruit made for each channel, by its id on the platform. */
  channelServerIds?: Partial<Record<FoundPlatform, number>>;
  /** Drafts the agents may write in 24 hours; 50 when unset. */
  dailyDrafts?: number;
  /** The school's IANA time zone; no default (research R11). */
  timeZone?: string;
  /** Quiet hours' opposite: when a message may go, `HH:MM` in the school's zone; 8:00 to 21:00 when unset. */
  sendWindow?: { start: string; end: string };
  /** Origins of the school's sites that may frame the chat. */
  websiteOrigins?: string[];
  /** The institution's name on the public pages; else the platform's. */
  institutionName?: string;
  /** The public pages' logo, an https URL; else the platform's. */
  logoUrl?: string;
  /** The public pages' accent, a six-digit hex; else blue. */
  accentColor?: string;
  /** The admissions email on the public pages; else the platform's support email. */
  contactEmail?: string;
  /** Google tag loaded on landing pages: `G-…` (Analytics) or `AW-…` (Ads). */
  googleTagId?: string;
  /** Google Ads conversion label a sign-up reports, with an `AW-…` tag only. */
  googleAdsLabel?: string;
  /** Meta Pixel loaded on landing pages. */
  metaPixelId?: string;
  [key: string]: unknown;
}

/** Recruit's settings in a platform's metadata; a key that was unset (`null`) is left out. */
export function readRecruitSettings(metadata: unknown): RecruitSettings {
  const mine = (metadata as { apps?: Record<string, unknown> } | null | undefined)?.apps?.recruit;
  if (!mine || typeof mine !== "object") return {};
  return Object.fromEntries(Object.entries(mine).filter(([, v]) => v !== null)) as RecruitSettings;
}

/** Whether a channel's switch is on: never moved, the four social channels are and the Web isn't (FR-C12). */
export function channelOn(settings: Pick<RecruitSettings, "channels">, channel: FoundPlatform) {
  const set = (settings.channels as Record<string, unknown> | undefined)?.[channel];
  return typeof set === "boolean" ? set : channel !== "web";
}

/** The connector recruit saved for a channel; undefined when it made none. */
export function channelServerId(
  settings: Pick<RecruitSettings, "channelServerIds">,
  channel: FoundPlatform,
) {
  const id = (settings.channelServerIds as Record<string, unknown> | undefined)?.[channel];
  return typeof id === "number" && Number.isInteger(id) && id > 0 ? id : undefined;
}

/** The origins among `list` that are safe to name in a header: `https://host`, or localhost. */
export function cleanOrigins(list: unknown): string[] {
  if (!Array.isArray(list)) return [];
  const ok = (value: unknown) => {
    if (typeof value !== "string") return false;
    try {
      const url = new URL(value);
      const local = url.hostname === "localhost" || url.hostname === "127.0.0.1";
      return url.origin === value && (url.protocol === "https:" || local);
    } catch {
      return false;
    }
  };
  return [...new Set(list.filter(ok) as string[])].slice(0, 20);
}

/** The write of `patch` to recruit's settings: the platform deep-merges it, so an emptied value goes as `null`, which unsets its key. */
export const recruitWrite = (patch: Record<string, unknown>) => ({
  metadata: {
    apps: {
      recruit: Object.fromEntries(
        Object.entries(patch).map(([k, v]) => [
          k,
          typeof v === "string" ? v.trim() || null : (v ?? null),
        ]),
      ),
    },
  },
});

/** The public pages' accent when none is set (FR-120). */
export const DEFAULT_ACCENT = "#0058cc";

export const isHexColor = (value: string) => /^#[0-9a-f]{6}$/i.test(value);

/** The Branding fields an admin types (brand-01). */
export type BrandingField = "institutionName" | "logoUrl" | "accentColor" | "contactEmail";

/** The fields that can't be saved as typed (brand-02); an empty one can: it falls back. */
export function brandingProblems(values: Record<BrandingField, string>): BrandingField[] {
  const https = (url: string) => {
    try {
      return new URL(url).protocol === "https:";
    } catch {
      return false;
    }
  };
  const checks: [BrandingField, (value: string) => boolean][] = [
    ["logoUrl", https],
    ["accentColor", isHexColor],
    ["contactEmail", (email) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)],
  ];
  return checks
    .filter(([field, valid]) => values[field].trim() !== "" && !valid(values[field].trim()))
    .map(([field]) => field);
}

const channels = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));

/** White text's contrast on a six-digit hex colour (WCAG 2.1). */
export function whiteTextContrast(hex: string): number {
  const [r, g, b] = channels(hex).map((c) => {
    const s = c / 255;
    return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  });
  return 1.05 / (0.2126 * r + 0.7152 * g + 0.0722 * b + 0.05);
}

/**
 * The accent pages paint: white text sits on it (the band, the button), so one it reads under
 * 4.5:1 on (WCAG AA) is darkened, every channel alike to keep the hue, until it reads.
 */
export function readableAccent(hex: string): string {
  // ponytail: a light accent turns dark; dark text on it would keep the school's exact colour.
  let out = hex;
  for (let f = 0.99; whiteTextContrast(out) < 4.5; f -= 0.01)
    out = `#${channels(hex)
      .map((c) =>
        Math.round(c * f)
          .toString(16)
          .padStart(2, "0"),
      )
      .join("")}`;
  return out;
}
