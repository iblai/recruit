/**
 * The CRM app's own records: the platform's CRM asked with no `app`, which is what the CRM app
 * shows (reference: The CRM app's copy). Finder's one write outside its scope is there: a found
 * student's copy carries Do not contact once they ask, and finder never takes it off (FR-036,
 * FR-196). Called with the session's `Token …` or an agent's `Api-Token …`; every row read back
 * must be the CRM app's.
 */
import config from "@/lib/iblai/config";
import type { Activity, CrmApiError, Paginated, Person, Tag } from "@/lib/crm/types";
import { CHANNELS, channelTag, foundOf, webIdOf, type Found } from "@/lib/finder/found";
import messages from "@/messages/en.json";

/** What became of the CRM app's copy; `stopped` when it carries Do not contact. */
export interface CrmCopy {
  copy: "added" | "on_file" | "none";
  stopped: boolean;
}

/** The tag the copy carries once they asked not to be contacted. */
export const DO_NOT_CONTACT_TAG = "Do not contact";

// What a handle looks like on each channel a student is found on.
const HANDLES: Record<string, RegExp> = {
  instagram: /^[a-z0-9._]{1,30}$/,
  reddit: /^[a-z0-9_-]{3,20}$/,
  x: /^[a-z0-9_]{1,15}$/,
  youtube: /^[\p{L}\p{N}._-]{3,30}$/u,
};

/**
 * The copy's `unique_id`, `<channel>:<handle>`, from the checked handle in `metadata.found`, or for
 * the Web from the page and the name there (the record's own `unique_id` and name are fields staff
 * edit); null for anyone not found on a channel.
 */
export function copyIdOf(person: Pick<Person, "metadata">): string | null {
  const read = foundOf(person);
  if (read?.platform && !CHANNELS[read.platform].handles)
    return read.post_url && read.name ? webIdOf(read.post_url, read.name) : null;
  const found = person.metadata?.found as { platform?: unknown; handle?: unknown } | undefined;
  const platform = String(found?.platform ?? "");
  const handle = String(found?.handle ?? "")
    .trim()
    .replace(/^@|^\/?u\//i, "")
    .toLowerCase();
  return Object.hasOwn(HANDLES, platform) && HANDLES[platform].test(handle)
    ? `${platform}:${handle}`
    : null;
}

type Call = <T>(path: string, init?: { method: string; body: unknown }) => Promise<T>;

const failure = (status: CrmApiError["status"], detail: string, data?: unknown): CrmApiError => ({
  status,
  detail,
  data,
});

/** The CRM with no `app`; a refusal throws the platform's status and words, as finder's client does. */
function crmApp(authorization: string): Call {
  return async (path, init) => {
    let response: Response;
    try {
      response = await fetch(`${config.dmUrl()}/api/crm${path}`, {
        method: init?.method ?? "GET",
        headers: { Authorization: authorization, "Content-Type": "application/json" },
        body: init ? JSON.stringify(init.body) : undefined,
      });
    } catch {
      throw failure("FETCH_ERROR", messages.crm.network);
    }
    const data = await response.json().catch(() => undefined);
    if (!response.ok) {
      const detail = (data as { detail?: unknown } | undefined)?.detail;
      throw failure(response.status, typeof detail === "string" ? detail : "", data);
    }
    return data;
  };
}

// The CRM app's records carry a blank `app`: anything else is another app's, or a platform without scopes.
const crmApps = (row: unknown) => (row as { app?: unknown } | null)?.app === "";
const own = <T>(row: T): T => {
  if (!crmApps(row)) throw failure(503, messages.prospects.copy.notApart);
  return row;
};

/**
 * Brings the CRM app's copy of a student found on a channel in line with finder's record.
 * When a person has just `kept` them, the copy is made if missing, with its channel tag and a note
 * (find-19). Once they asked not to be contacted, the copy carries Do not contact, and a mark
 * already there stays whatever finder's record says (find-20, find-21).
 */
export async function syncCrmCopy(
  authorization: string,
  person: Person,
  kept = false,
): Promise<CrmCopy> {
  const uid = copyIdOf(person);
  const found = foundOf(person);
  if (!uid || !found?.platform) return { copy: "none", stopped: false };
  const optedOut = person.metadata?.opted_out === true;
  const call = crmApp(authorization);
  let copy = await copyOf(call, uid);
  const outcome: CrmCopy["copy"] = copy ? "on_file" : "added";
  if (!copy) {
    // Made only at a pick, and never for someone who asked not to be contacted.
    if (!kept || optedOut) return { copy: "none", stopped: optedOut };
    copy = own(
      await call<Person>("/persons/", {
        method: "POST",
        body: {
          name: person.name,
          unique_id: uid,
          ...(person.job_title && { job_title: person.job_title }),
          lifecycle_stage: "lead",
          metadata: { found: person.metadata?.found },
        },
      }),
    );
  }
  if (kept) {
    // On every pick, so a retry after a half-made copy finishes it.
    await attach(call, copy, await tagNamed(call, channelTag(found.platform)));
    await noteOnce(call, copy.id, found);
  }
  const marked = copy.tags?.some((t) => t.name === DO_NOT_CONTACT_TAG) ?? false;
  if (optedOut && !marked) await attach(call, copy, await tagNamed(call, DO_NOT_CONTACT_TAG));
  return { copy: outcome, stopped: optedOut || marked };
}

/** The note that tells the CRM app's users where the student came from, made once. */
async function noteOnce(call: Call, person: string, found: Found) {
  const { results } = await call<Paginated<Activity>>(
    `/activities/?person=${person}&metadata__has_key=finder_found&page_size=1`,
  );
  if (results.length) return;
  const tag = channelTag(found.platform!);
  await call("/activities/", {
    method: "POST",
    body: {
      type: "note",
      title: tag,
      comment: `${tag} by Finder${found.said ? `: “${found.said}”` : ""}\n${found.profile_url}`,
      person,
      is_done: true,
      metadata: { finder_found: true },
    },
  });
}

/** The copy by its exact id: `search` is a substring match, so its pages are walked. */
// ponytail: ten pages of substring hits; a `unique_id` filter when the platform gains one.
async function copyOf(call: Call, uid: string): Promise<Person | undefined> {
  for (let page = 1; page <= 10; page++) {
    const data = await call<Paginated<Person>>(
      `/persons/?search=${encodeURIComponent(uid)}&page_size=100&page=${page}`,
    );
    const hit = data.results.map(own).find((p) => p.unique_id === uid);
    if (hit || !data.next_page) return hit;
  }
  return undefined;
}

/** The CRM app's tag by name, made when missing. */
async function tagNamed(call: Call, name: string): Promise<Tag> {
  const { results } = await call<Paginated<Tag>>(
    `/tags/?name__iexact=${encodeURIComponent(name)}&page_size=5`,
  );
  const hit = results.find((t) => crmApps(t) && t.name.toLowerCase() === name.toLowerCase());
  if (hit) return hit;
  return own(await call<Tag>("/tags/", { method: "POST", body: { name, color: "#6b7280" } }));
}

/** Attaches a tag the copy doesn't carry yet; one attached meanwhile (409) is success. */
async function attach(call: Call, copy: Person, tag: Tag) {
  if (copy.tags?.some((held) => held.id === tag.id)) return;
  try {
    await call(`/persons/${copy.id}/tags/`, { method: "POST", body: { tag_id: tag.id } });
  } catch (e) {
    if ((e as CrmApiError).status !== 409) throw e;
  }
}
