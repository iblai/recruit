/**
 * Follow-ups (US12): messages the agents draft and a person sends. Each is an activity marked
 * `metadata.follow_up`; a handoff is one marked `metadata.handoff`. The checks here run at draft,
 * review and send alike, so a person is never written to who could not be drafted for. Pure.
 */
import type { Activity, Person } from "@/lib/crm/types";
import { CHANNELS, dmLine, earlierLine, foundOf } from "@/lib/finder/found";
import { eventWhen, type PageEvent } from "@/lib/finder/landing-pages";

/** `dm`: a message on the channel a student was found on, sent by hand from the school's account. */
export type Channel = "email" | "text" | "dm";

/** A step in a draft's life: when, and who or how. */
export interface Stamp {
  at: string;
  by?: string | number;
  via?: string;
  detail?: string;
}

/** `metadata.follow_up` (data-model.md Activity): a draft and its state. */
export interface FollowUp {
  channel: Channel;
  /** `confirmation`, `reminder`, `nudge` or `reply`. */
  kind: string;
  /** Who wrote it: an agent's name ends in " (AI)". */
  by?: string;
  /** The event page it is about, so a sign-up gets one of each kind. */
  event?: string;
  /** The cadence step it answers (`<stage>:<what>:<days>`, `lib/finder/outreach.ts`). */
  step?: string;
  /** A person pressed Approve and send: the claim, held three minutes. */
  approved?: Stamp;
  /** It went out: through the sending agent (`via`), or by hand (`by`). */
  sent?: Stamp;
  /** The sending agent said no (`detail`); it may be sent again. */
  failed?: Stamp;
  /** Nobody knows whether it went out (`detail`); the claim stays. */
  unknown?: Stamp;
  /** A person decided not to send it: done, and nobody was written to. */
  discarded?: Stamp;
}

/** `metadata.handoff`: a conversation Finder passed to a person. */
export interface Handoff {
  reason?: string;
  /** The chat session the student was in. */
  conversation?: string;
}

/** Why a person may not be written to on a channel; the browser words each from its catalog. */
export type ContactProblem =
  | "opted_out"
  | "found_social"
  | "found_page"
  | "found_contact"
  | "no_email"
  | "no_email_consent"
  | "no_dm"
  | "no_profile"
  | "no_phone"
  | "no_texts";

type Reachable = Pick<Person, "primary_email" | "contact_numbers" | "metadata">;

const yes = (v: unknown) => v === true || v === "true";

/**
 * What stops writing to this person on `channel`, or null (FR-174): Do not contact first; a student
 * found on a social channel only by hand there; a person found on the Web never; a contact found at a
 * published address by email only, the one exception to consent (constitution VII); everyone else
 * with an address and consent.
 */
export function contactProblem(person: Reachable, channel: Channel): ContactProblem | null {
  const said = person.metadata ?? {};
  if (said.opted_out === true) return "opted_out";
  const found = foundOf(person);
  if (channel !== "dm" && found?.platform)
    return CHANNELS[found.platform].handles ? "found_social" : "found_page";
  if (channel === "text" && found) return "found_contact";
  if (channel === "email") {
    if (!person.primary_email) return "no_email";
    return found || yes(said.email_consent) ? null : "no_email_consent";
  }
  if (channel === "dm") {
    if (found?.platform && !CHANNELS[found.platform].dm) return "no_dm";
    return found?.profile_url ? null : "no_profile";
  }
  if (!person.contact_numbers?.length) return "no_phone";
  return yes(said.sms_consent) ? null : "no_texts";
}

const REFUSALS: Record<Exclude<ContactProblem, "no_dm">, string> = {
  opted_out: "They asked not to be contacted.",
  found_social: "They were found on a social channel: they are written to there, by hand.",
  found_page: "They were found on the Web: they are never written to.",
  found_contact: "They were found at a published address: they are written to by email only.",
  no_email: "There is no email address on file.",
  no_email_consent: "No consent to email.",
  no_profile: "There is no profile on file.",
  no_phone: "There is no phone number on file.",
  no_texts: "They did not ask for texts.",
};

/** The sentence the agents read for `contactProblem`; "" when they may write. */
export function contactRefusal(person: Reachable, channel: Channel): string {
  const problem = contactProblem(person, channel);
  if (problem === "no_dm")
    return `${CHANNELS[foundOf(person)!.platform!].label} has no direct messages: they hear from the school only if they sign up.`;
  return problem ? REFUSALS[problem] : "";
}

const record = (v: unknown) =>
  v && typeof v === "object" && !Array.isArray(v) ? (v as Record<string, unknown>) : null;
const word = (v: unknown) => (typeof v === "string" ? v : undefined);

function stamp(v: unknown): Stamp | undefined {
  if (v === true) return { at: "" };
  const s = record(v);
  if (!s) return undefined;
  const by = typeof s.by === "number" ? s.by : word(s.by);
  return {
    at: word(s.at) ?? "",
    ...(by !== undefined && { by }),
    ...(word(s.via) && { via: word(s.via) }),
    ...(word(s.detail) && { detail: word(s.detail) }),
  };
}

const STATES = ["approved", "sent", "failed", "unknown", "discarded"] as const;

export function followUpOf(activity: Pick<Activity, "metadata">): FollowUp | null {
  const f = record(activity.metadata?.follow_up);
  if (!f) return null;
  const out: FollowUp = {
    channel: f.channel === "text" || f.channel === "dm" ? f.channel : "email",
    kind: word(f.kind) ?? "reply",
    ...(word(f.by) && { by: word(f.by) }),
    ...(word(f.event) && { event: word(f.event) }),
    ...(word(f.step) && { step: word(f.step) }),
  };
  for (const state of STATES) {
    const s = stamp(f[state]);
    if (s) out[state] = s;
  }
  return out;
}

export function handoffOf(activity: Pick<Activity, "metadata">): Handoff | null {
  const h = record(activity.metadata?.handoff);
  if (!h) return null;
  return {
    ...(word(h.reason) && { reason: word(h.reason) }),
    ...(word(h.conversation) && { conversation: word(h.conversation) }),
  };
}

/** The event page a chat sign-up (`metadata.booking`) was for. */
export const bookedEvent = (activity: Pick<Activity, "metadata">): string =>
  word(record(activity.metadata?.booking)?.event) ?? "";

/** A confirmation or a reminder for someone signed up to an event, for a person to read and send. */
// ponytail: English, as finder is; the visitor's language once a sign-up records it.
export function eventMessage(
  kind: "confirmation" | "reminder",
  person: Pick<Person, "name">,
  page: { title: string; event: PageEvent },
): { subject: string; body: string } {
  const first = person.name?.trim().split(/\s+/)[0] || "there";
  const details = [eventWhen(page.event), page.event.place].filter(Boolean).join("\n");
  return kind === "reminder"
    ? {
        subject: `Reminder: ${page.title}`,
        body: `Hi ${first},\n\nA reminder about ${page.title}.\n\n${details}\n\nWe look forward to seeing you.`,
      }
    : {
        subject: `Confirmation: ${page.title}`,
        body: `Hi ${first},\n\nYou are signed up for ${page.title}.\n\n${details}\n\nIf your plans change, reply to this message.`,
      };
}

/** Where an address was found, a link in it named by its host: an agent wrote it, so it is never a link. */
function sourceName(source: string): string {
  return source.replace(/(?:https?:\/\/|www\.)[^\s<>"')\]]+/gi, (link) => {
    try {
      return new URL(/^www\./i.test(link) ? `https://${link}` : link).hostname;
    } catch {
      return "";
    }
  });
}

/** The line at the foot of every email to a contact found at a published address (FR-195). */
export function foundLine(institution: string, source: string, mailingAddress?: string): string {
  const address = mailingAddress?.trim() ? ` ${mailingAddress.trim()}.` : "";
  return `This message is from ${institution}. We found your address through ${sourceName(source)}. If you would rather not hear from us, reply to say so and we will not write to you again.${address}`;
}

/**
 * The line finder adds for someone found, on that channel, "" for anyone else (FR-178); null
 * when it can't be written: a published contact's ends with the school's postal address (FR-195).
 */
export function addedLine(
  person: Pick<Person, "metadata">,
  channel: Channel,
  institution: string,
  mailingAddress?: string,
): string | null {
  const found = foundOf(person);
  if (channel === "dm" && found?.platform) return dmLine(institution, found.platform);
  if (channel !== "email" || !found || found.platform) return "";
  return mailingAddress?.trim() ? foundLine(institution, found.source, mailingAddress) : null;
}

/** `body` with `line` at its foot exactly once, any earlier wording of it taken away; no line leaves it as it is. */
export function withLine(body: string, line: string): string {
  if (!line) return body;
  const earlier = earlierLine(line);
  const rest = (earlier ? body.replace(earlier, "") : body).split(line).join("").trimEnd();
  return `${rest}\n\n${line}`;
}

/** A draft's stored text as its review shows it: `line` where an earlier wording of it stood. */
export function shownDraft(stored: string, line: string): string {
  return earlierLine(line)?.test(stored) ? withLine(stored, line) : stored;
}

/** The `mailto:` or `sms:` link a person sends an approved message from. */
export function sendLink(
  channel: Exclude<Channel, "dm">,
  to: string,
  subject: string,
  body: string,
): string {
  const q = encodeURIComponent;
  // The `@` stays literal: not every mail app decodes it in the address.
  return channel === "email"
    ? `mailto:${q(to).replace(/%40/g, "@")}?subject=${q(subject)}&body=${q(body)}`
    : `sms:${q(to)}?&body=${q(body)}`;
}
