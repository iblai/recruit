/**
 * Recruit's four tools (FR-132; contracts/tool-endpoints.md): what the agent students talk to may
 * do for a visitor who is not signed in. The visitor steers the model, so the boundary is here and
 * not in the prompt: no tool returns a person's data; a person on file gains only notes, a linked
 * conversation, email consent where it is empty, and less contact; arguments carry length and
 * format limits; a repeat answers as the first did. Importable in the browser: setup and Settings
 * list `STUDENT_TOOLS`.
 */
import { openStages } from "@/lib/crm/deals";
import type {
  Activity,
  Deal,
  Paginated,
  Person,
  PersonInput,
  Pipeline,
  WebForm,
} from "@/lib/crm/types";
import { applicationTitle } from "@/lib/recruit/admissions";
import { bookedEvent, contactRefusal, eventMessage } from "@/lib/recruit/follow-ups";
import { foundOf } from "@/lib/recruit/found";
import {
  eventIsOpen,
  eventWhen,
  fromWebForm,
  toWebForm,
  type LandingPage,
} from "@/lib/recruit/landing-pages";
import type { RecruitSettings } from "@/lib/recruit/org-settings";
import type { Crm, Platform } from "./platform";
import { errorResult, type JsonSchema, type ToolDefinition } from "./protocol";

export type StudentToolContext = Platform;

const AI = "Recruit (AI)";
/** What the model reads of any failure: no platform words reach a visitor (rec-13). */
export const FAILED =
  "That did not go through. Tell the person plainly that it was not saved, and offer a counselor.";

const enc = encodeURIComponent;
const str = (v: unknown) => (typeof v === "string" ? v.trim() : "");

// No markup, address or link: a name ends up in a greeting a person may send.
const NAME: JsonSchema = { type: "string", maxLength: 80, pattern: "^[^<>@/:]{1,80}$" };
const EMAIL: JsonSchema = {
  type: "string",
  maxLength: 254,
  pattern: "^[^\\s@]+@[^\\s@]+\\.[^\\s@]+$",
};
const PHONE: JsonSchema = { type: "string", maxLength: 32, pattern: "^[0-9+() .-]{7,32}$" };
const CONVERSATION: JsonSchema = {
  type: "string",
  maxLength: 64,
  pattern: "^[A-Za-z0-9-]{8,64}$",
  description:
    "Always pass this: the `conversation` value from the context metadata, exactly as given.",
};

/** Who a chat's record goes to: the program's counselor, else `fallback`, else the handoff person (FR-136). */
export function counselorFor(
  settings: Pick<RecruitSettings, "counselors" | "handoffCounselorId">,
  program?: string | null,
  fallback?: number | null,
): number | null {
  const byProgram = settings.counselors?.[(program ?? "").trim().toLowerCase()];
  return byProgram ?? fallback ?? settings.handoffCounselorId ?? null;
}

/** The status only, for the server's log: a body can carry what the visitor typed. */
export function studentFailure(e: unknown): string {
  console.error("Recruit public tool failed:", e instanceof Error ? e.message : "unknown");
  return FAILED;
}

/** Email consent from the chat, for the email the visitor gave (research R11). */
const consent = (now: Date) => ({
  email_consent: true,
  email_consent_at: now.toISOString(),
  email_consent_by: "chat",
});

const metadataOf = (crm: Crm, person: Person, patch: Record<string, unknown>) =>
  crm.send<Person>("PATCH", `/persons/${enc(person.id)}/metadata/`, patch);

/** `person` with this chat among their conversations, the 20 latest. */
async function linkConversation(crm: Crm, person: Person, conversation: string): Promise<Person> {
  const old = Array.isArray(person.metadata?.conversations)
    ? (person.metadata.conversations as unknown[]).filter((c): c is string => typeof c === "string")
    : [];
  if (!conversation || old.includes(conversation)) return person;
  return metadataOf(crm, person, { conversations: [...old, conversation].slice(-20) });
}

/** Email consent set on someone on file only where it is empty: staff's No stands. */
async function consentWhereEmpty(crm: Crm, person: Person, now: Date): Promise<Person> {
  const said = person.metadata?.email_consent;
  return said === undefined || said === null ? metadataOf(crm, person, consent(now)) : person;
}

/** The platform makes a record given no owner its key's owner's (`perform_create`): one meant for nobody is set back. */
async function ownedBy<T extends { id: string | number; owner?: number | null }>(
  crm: Crm,
  resource: "persons" | "activities",
  made: T,
  owner: number | null | undefined,
): Promise<T> {
  if (owner != null || made.owner == null) return made;
  return crm.send<T>("PATCH", `/${resource}/${enc(String(made.id))}/`, { owner: null });
}

/**
 * The person with this email, as the platform's form reuses one, or a new one. Someone on file
 * keeps every field: anyone can type an email, so chat only adds to their record.
 */
async function personFor(
  crm: Crm,
  args: Record<string, unknown>,
  fields: PersonInput,
): Promise<{ person: Person; isNew: boolean }> {
  const email = str(args.email).toLowerCase();
  const conversation = str(args.conversation);
  const existing = await crm.personByEmail(email);
  if (existing)
    return { person: await linkConversation(crm, existing, conversation), isNew: false };
  const phone = str(args.phone);
  const person = await crm.send<Person>("POST", "/persons/", {
    name: [str(args.first_name), str(args.last_name)].filter(Boolean).join(" ") || email,
    primary_email: email,
    ...(phone && { contact_numbers: [phone] }),
    lifecycle_stage: "lead",
    ...fields,
    metadata: {
      source: "recruit-chat",
      ...(phone && { sms_consent: args.text_ok === true }),
      ...(conversation && { conversations: [conversation] }),
      ...fields.metadata,
    },
  });
  return { person: await ownedBy(crm, "persons", person, fields.owner), isNew: true };
}

/** Published event pages still taking sign-ups, soonest first, from the platform's 200 newest pages. */
async function openEvents(ctx: StudentToolContext): Promise<LandingPage[]> {
  const now = ctx.now();
  const { results } = await ctx.crm.get<Paginated<WebForm>>("/web-forms/", {
    ordering: "-created_at",
    page_size: 200,
  });
  return results
    .map(fromWebForm)
    .filter((p) => p.published && p.event && eventIsOpen(p.event, now))
    .sort((a, b) => Date.parse(a.event!.startsAt) - Date.parse(b.event!.startsAt));
}

/** The event page at `slug` when it takes sign-ups now; undefined otherwise. */
async function openEvent(ctx: StudentToolContext, slug: string): Promise<LandingPage | undefined> {
  let page: LandingPage;
  try {
    page = fromWebForm(await ctx.crm.get<WebForm>(`/web-forms/${enc(slug)}/`));
  } catch (e) {
    if ((e as { status?: unknown }).status === 404) return undefined;
    throw e;
  }
  return page.published && page.event && eventIsOpen(page.event, ctx.now()) ? page : undefined;
}

/** The page's open stage, as its form files one: the named funnel, else the default (FR-105). */
async function openStage(crm: Crm, page: LandingPage) {
  const first = async (params: Record<string, string | boolean>) =>
    (await crm.get<Paginated<Pipeline>>("/pipelines/", { ...params, page_size: 1 })).results[0];
  const pipeline =
    (page.pipelineCode ? await first({ code: page.pipelineCode }) : undefined) ??
    (await first({ is_default: true }));
  const stages = openStages(pipeline?.stages);
  return stages.find((s) => s.code === page.stageCode) ?? stages[0];
}

/** Whether this person signed up for the page already: in chat, or through its form. */
async function signedUp(crm: Crm, person: string, slug: string): Promise<boolean> {
  const [bookings, deals] = await Promise.all([
    crm.get<Paginated<Activity>>("/activities/", {
      person,
      metadata__has_key: "booking",
      page_size: 100,
    }),
    crm.get<Paginated<Deal>>("/deals/", { person, metadata__has_key: "event", page_size: 100 }),
  ]);
  return (
    bookings.results.some((a) => bookedEvent(a) === slug) ||
    deals.results.some((d) => d.metadata?.event === slug)
  );
}

const T = <A extends ToolDefinition<StudentToolContext>>(t: A) => t;

export const STUDENT_TOOLS: ToolDefinition<StudentToolContext>[] = [
  T({
    name: "list_events",
    description:
      "The visit days and events people can sign up for now, soonest first, with the date and time in the event's own time zone, the place, the sign-up deadline and the program. Call it before offering or booking one; never invent an event or a date.",
    inputSchema: { type: "object", properties: {}, additionalProperties: false },
    annotations: { title: "List events", readOnlyHint: true },
    handler: async (_args, ctx) => {
      let events: LandingPage[];
      try {
        events = await openEvents(ctx);
      } catch {
        return errorResult("The events could not be read. Offer a counselor instead.");
      }
      return {
        events: events.slice(0, 20).map((p) => ({
          event: p.slug,
          title: p.title,
          when: eventWhen(p.event!),
          time_zone: p.event!.timeZone,
          place: p.event!.place ?? null,
          sign_up_by: p.event!.signUpBy ?? null,
          program: p.program || null,
        })),
      };
    },
  }),
  T({
    name: "book_visit",
    description:
      "Sign the person up for an event from list_events, as the event page's form would. Needs their first name, last name and email; pass a phone number only if they offered one, with text_ok true only if they asked for texts. A confirmation is drafted for staff to review and send: nothing is emailed automatically, so never say an email is on its way.",
    inputSchema: {
      type: "object",
      properties: {
        event: { type: "string", maxLength: 64, pattern: "^[a-z0-9]+(?:-[a-z0-9]+)*$" },
        first_name: NAME,
        last_name: NAME,
        email: EMAIL,
        phone: PHONE,
        text_ok: { type: "boolean" },
        conversation: CONVERSATION,
      },
      required: ["event", "first_name", "last_name", "email"],
      additionalProperties: false,
    },
    annotations: { title: "Book a visit" },
    handler: async (args, ctx) => {
      const now = ctx.now();
      const slug = str(args.event);
      const page = await openEvent(ctx, slug);
      if (!page?.event)
        return errorResult(
          "That event is not open for sign-up. Call list_events for the current ones.",
        );
      const event = page.event;
      const booked = { booked: true, event: page.title, when: eventWhen(event) };
      // The page's counselor, as its form files; else the program's.
      const owner = page.ownerId ?? counselorFor(ctx.settings, page.program);
      let { person, isNew } = await personFor(ctx.crm, args, {
        lifecycle_stage: page.lifecycleStage,
        owner,
        metadata: consent(now),
      });
      if (!isNew) {
        // The same answer either way: whether this email was signed up is not the visitor's to learn.
        if (await signedUp(ctx.crm, person.id, slug)) return booked;
        person = await consentWhereEmpty(ctx.crm, person, now);
      }
      let deal: Deal | undefined;
      const stage = page.createApplication ? await openStage(ctx.crm, page) : undefined;
      if (stage) {
        // The platform made the page's source when the page was saved.
        const source = page.sourceCode ? await ctx.crm.source(page.sourceCode) : undefined;
        deal = await ctx.crm.send<Deal>("POST", "/deals/", {
          title: applicationTitle(person.name, page.program, page.term),
          person: person.id,
          organization: person.organization ?? null,
          pipeline: stage.pipeline,
          stage: stage.id,
          source: source?.id ?? null,
          owner,
          metadata: toWebForm(page).routing?.deal_metadata ?? {},
        });
      }
      for (const name of page.tags) {
        const tag = await ctx.crm.tagNamed(name);
        await ctx.crm.tag("persons", person.id, tag.id);
        if (deal) await ctx.crm.tag("deals", deal.id, tag.id);
      }
      await ctx.crm.send("POST", "/activities/", {
        type: "lunch",
        title: page.title,
        location: event.place ?? "",
        schedule_from: event.startsAt,
        schedule_to: event.endsAt ?? null,
        comment: `Signed up in chat with ${AI}.`,
        person: person.id,
        deal: deal?.id ?? null,
        owner,
        metadata: { booking: { event: slug, conversation: str(args.conversation) } },
      });
      // Written here, not by the model: a visitor steers the model, and this draft can be sent.
      // Nobody is drafted for who may not be emailed (find-17).
      if (!contactRefusal(person, "email")) {
        const { subject, body } = eventMessage("confirmation", person, {
          title: page.title,
          event,
        });
        await ctx.crm.send("POST", "/activities/", {
          type: "email",
          title: subject,
          comment: body,
          person: person.id,
          deal: deal?.id ?? null,
          owner,
          is_done: false,
          metadata: { follow_up: { channel: "email", kind: "confirmation", by: AI, event: slug } },
        });
      }
      return booked;
    },
  }),
  T({
    name: "save_inquiry",
    description:
      "Record that the person wants to hear back, with what they asked. Needs their email; set email_ok false when they ask not to be contacted again, which is honored at once. Pass text_ok true only if they asked for texts.",
    inputSchema: {
      type: "object",
      properties: {
        first_name: NAME,
        last_name: NAME,
        email: EMAIL,
        phone: PHONE,
        program: { type: "string", maxLength: 120 },
        summary: {
          type: "string",
          maxLength: 1000,
          description: "What they asked and what you answered, in two or three sentences.",
        },
        email_ok: { type: "boolean" },
        text_ok: { type: "boolean" },
        conversation: CONVERSATION,
      },
      required: ["email", "summary"],
      additionalProperties: false,
    },
    annotations: { title: "Save an inquiry" },
    handler: async (args, ctx) => {
      const now = ctx.now();
      const program = str(args.program);
      // The one change chat makes to someone on file is less contact, and consent where none was recorded.
      const optOut = args.email_ok === false;
      let { person, isNew } = await personFor(ctx.crm, args, {
        ...(program && { job_title: program }),
        owner: counselorFor(ctx.settings, program),
        metadata: optOut ? {} : consent(now),
      });
      if (!isNew && !optOut) person = await consentWhereEmpty(ctx.crm, person, now);
      const owner = counselorFor(ctx.settings, program, person.owner);
      if (optOut) {
        person = await metadataOf(ctx.crm, person, {
          opted_out: true,
          sms_consent: false,
          opted_out_at: now.toISOString(),
        });
        // A student found on a social channel stops in the CRM app too; a failure is staff's to see, never the visitor's.
        if (foundOf(person)?.platform)
          await ctx.crm.copy(person).catch(() =>
            ctx.crm.send("POST", "/activities/", {
              type: "note",
              title: "Not marked in the CRM app",
              comment:
                "They asked not to be contacted, and Recruit could not mark their copy in the CRM app. Tag it Do not contact there by hand.",
              person: person.id,
              owner,
              is_done: true,
            }),
          );
      }
      await ctx.crm.send("POST", "/activities/", {
        type: "note",
        title: optOut ? "Asked not to be contacted" : "Inquiry in chat",
        comment: `${str(args.summary)}\n\nSaid in chat with ${AI}.`,
        person: person.id,
        owner,
        is_done: true,
        metadata: { inquiry: { conversation: str(args.conversation) } },
      });
      return { saved: true, ...(optOut && { contact_stopped: true }) };
    },
  }),
  T({
    name: "request_counselor",
    description:
      "Hand the conversation to a person: when they ask for one, when the question is about their own application, admission or aid decision, a complaint or a safety concern, or when the documents do not answer. Needs an email so the counselor can reply; the counselor sees your summary and the whole conversation. Promise no response time.",
    inputSchema: {
      type: "object",
      properties: {
        first_name: NAME,
        last_name: NAME,
        email: EMAIL,
        phone: PHONE,
        program: { type: "string", maxLength: 120 },
        reason: { type: "string", maxLength: 200 },
        summary: {
          type: "string",
          maxLength: 1500,
          description: "The conversation so far for the counselor, in two or three sentences.",
        },
        conversation: CONVERSATION,
      },
      required: ["email", "reason", "summary"],
      additionalProperties: false,
    },
    annotations: { title: "Ask for a counselor" },
    handler: async (args, ctx) => {
      const program = str(args.program);
      const { person } = await personFor(ctx.crm, args, {
        ...(program && { job_title: program }),
        owner: counselorFor(ctx.settings, program),
      });
      // One open handoff a person: the counselor already has them.
      const open = await ctx.crm.get<Paginated<Activity>>("/activities/", {
        person: person.id,
        is_done: false,
        metadata__has_key: "handoff",
        page_size: 1,
      });
      if (open.count) return { handed_off: true };
      const owner = counselorFor(ctx.settings, program, person.owner);
      const made = await ctx.crm.send<Activity>("POST", "/activities/", {
        type: "task",
        title: `Talk to ${person.name}`,
        comment: `${str(args.reason)}\n\n${str(args.summary)}\n\nHanded over by ${AI}.`,
        schedule_from: ctx.now().toISOString(),
        person: person.id,
        owner,
        is_done: false,
        metadata: { handoff: { reason: str(args.reason), conversation: str(args.conversation) } },
      });
      // Else nobody: Needs you shows it as "No counselor yet".
      await ownedBy(ctx.crm, "activities", made, owner);
      return { handed_off: true };
    },
  }),
];

export const STUDENT_MCP_INFO = {
  name: "iblai-recruit-public",
  title: "ibl.ai/recruit public tools",
  version: "0.1.0",
  instructions:
    "What Recruit may do for a visitor: list events, sign them up, record an inquiry, hand over to a counselor. Nothing here reads a person's record.",
};
