# Data model: Bootstrap finder from the first finder

Finder keeps no store of its own (Principle II). Every record below lives on the ibl.ai platform:
in the DM's CRM app under the `finder` scope, in the platform's metadata, or as a platform agent.
Names in `code` are the platform's; the words users see are the spec's (Principle V). Shapes, limits
and orderings are in [first-finder-reference.md](first-finder-reference.md); the routes are in
[contracts/platform-api.md](contracts/platform-api.md).

## Records in the CRM (scope `finder`)

### Prospect (`person`)

- Fields: `name` (required, 255), `primary_email`, `emails`, `contact_numbers`, `job_title`
  (Intended program), `organization` (School), `owner` (Counselor), `lifecycle_stage`
  (`lead` Inquiry · `qualified` Engaged · `opportunity` Applicant · `customer` Enrolled ·
  `churned` Withdrawn), `unique_id` (External id, 128, unique per platform and app), `active`,
  `tags`, the linked platform user.
- Metadata: the admissions fields (`graduation_year`, `entry_term`, `entry_type`, `residency`,
  `gpa`, `city`, `state`, `country`, `parent_name`, `parent_email`, `sms_consent`), Do not contact
  (`opted_out`, `opted_out_at`), email consent (`email_consent`, `email_consent_at`,
  `email_consent_by`: `form`, `chat` or a staff member's id; research R11), `found` (where an agent
  found them, their words and profile, `profile` after an enrichment; for someone found on the Web,
  the page and the name it showed in place of a handle, and never a `profile`), `conversations`
  (up to 20 chat ids).
- Someone found on a channel: `unique_id` is `<channel>:<handle>`, or on the Web `web:` and 16
  hexadecimal characters made from the page's address and the name; their tag is "Found on
  <channel>", or "Found on the Web" (feature 007's data-model.md, "Who a Web person is").
- Rules: a merge moves applications, activities and tags to the prospect kept and leaves the
  duplicates inactive; a delete is refused while applications exist; only a person sets
  `opted_out`, `email_consent`, `sms_consent`, `found` or `conversations` (FR-154); a chat or a form
  sets `email_consent` only where it is empty; Do not contact copied to the CRM app is never removed
  there.

### School (`organization`)

- Fields: `name` (required, unique per platform and app), `owner`, `tags`; metadata `school_type`
  (`high_school`, `community_college`, `university`, `community_organization`, `agency`,
  `employer`, `other`) and the address (`street`, `city`, `state`, `postal_code`, `country`).
- Rules: a delete keeps its prospects and applications, without the school. One school record,
  "Students found on social channels", holds the shortlists (below).

### Application (`deal`)

- Fields: `title`, `person` (required), `organization`, `pipeline` and `stage` (required),
  `lead_source`, `owner`, `expected_close_date` (Decision deadline), `lead_value` and `currency`
  (Est. net tuition), `description` (Notes), `status`, `lost_reason` (255), `closed_at`, `tags`;
  metadata `program`, `term`, `entry_type`, `financial_aid`, `scholarship`, and from a page `event`
  and `course`. The platform adds `is_stale`, `person_name` and `organization_name`.
- State transitions:

  ```text
  open ──move to an Enrolled stage (confirmed)──▶ won (Enrolled)
  open ──move to a Withdrawn stage (reason)─────▶ lost (Withdrawn)
  won | lost ──move to an open stage (confirmed)▶ open   (closed_at cleared)
  ```

  Every move writes the platform's "Stage changed" note on the application and the prospect.
  Marking an application enrolled also sets the prospect's stage to Enrolled (FR-053).

### Funnel and stage (`pipeline`, `stage`), and Source (`lead source`)

- Funnel: `name`, `code` (slug, fixed), `is_default` (one per platform and app), `rotten_days`
  (stale after; 0 = never; 30 by default). Stage: `name`, `code` (unique in its funnel),
  `probability` (0 to 100), outcome (`is_won`, `is_lost`, or in progress), `sort_order`. Source:
  `name`, `code` (slug, unique per platform and app).
- Rules: a funnel or stage that applications use cannot be deleted; making one funnel the default
  unflags the other. The admissions template is in the reference.

### Activity (`activity`)

- Fields: `type` (`call`, `meeting`, `email`, `note`, `task`, `lunch` shown as Visit, `deadline`),
  `title`, `owner`, `person`, `deal` (the deal must be the person's), `organization`,
  `schedule_from`, `schedule_to` (not before the start), `location`, `comment`, `reminder_at`,
  `is_done`, `done_at`. At least one of person, deal or organization.
- Markers in metadata turn an activity into one of finder's working records:

| Marker      | What it is                                                                                       | Made by                                       | Closed by                            |
| ----------- | ------------------------------------------------------------------------------------------------ | --------------------------------------------- | ------------------------------------ |
| `handoff`   | a conversation Finder passed to a person (`reason`, `conversation`)                              | Finder's tool                                 | a person's Done                      |
| `follow_up` | a drafted message (`channel`, `kind`, `by`, `event`, `step`, state below)                        | the Chief of Staff's tools, Finder's sign-up  | a send, a hand send, or Discard      |
| `shortlist` | people found, waiting for a pick (`criteria`, `source`, `basis`, `people`, `passed`, `reviewed`) | the Chief of Staff's tool                     | Add selected, Discard all, or expiry |
| `booking`   | a sign-up from the chat                                                                          | Finder's tool                                 | none                                 |
| `inquiry`   | a chat inquiry                                                                                   | Finder's tool                                 | none                                 |

- A drafted message's states:

  ```text
  open ──Approve and send──▶ approved (claim, 3 min) ──▶ sent | failed (retryable) | unknown
  open ──Mark sent────────▶ sent (by a person)
  open ──Discard──────────▶ discarded (kept as a done note "Not sent: …")
  ```

  A send refuses outside the school's quiet hours, without consent for the channel, or after an
  opt-out; an unknown outcome blocks a second send.

- A shortlist's life: proposed (1 to 50 people) → reviewed (Add selected or Discard all) or
  expired after 14 days unreviewed (its people erased, its counts kept); the ids of those passed
  over are kept 90 days from the proposal.

### Tag, Landing page and Submission

- Tag: `name` (64, unique), `color` (a six-digit hex).
- Landing page (`web form`): `name` (title), `slug` (unique, fixed), `is_published` (published),
  `fields` (50 at most: key, label, type, required, options, targets), `routing` (open an
  application, funnel, stage, source code, tags, person stage, owner), metadata (the page copy, the
  `event` with its IANA zone, the `course` lessons), `success_title`, `success_message`. Every
  finder page carries the system question `email_consent` (research R11).
- Submission: the platform's record of a posted form (answers, utm and click ids, page address),
  read newest first by the page's editor and counted on the list.

## Finder's settings (platform metadata, `apps.finder`)

Read, merged and written back; `null` unsets a key. Written by admins in Admin mode, read by every
page and, with the agents' keys, by the tool endpoints and the public side.

| Group                | Keys                                                                                                                                                                                        |
| -------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| The Chief of Staff   | `agentId`, `mcpServerId`, `setupCompletedAt`, `toolsAccess` (`crm-user` or `owner`), `institutionName`                                                                                      |
| The sending agent    | `outboxAgentId`, `mailConnector` (`id`, `name`), `mailingAddress`                                                                                                                           |
| Finder               | `studentAgentId`, `studentMcpServerId`, `studentSetupCompletedAt`, `studentVoice`, `websiteOrigins` (20 at most), `counselors` (program → member), `handoffCounselorId`                     |
| Branding and ads     | `logoUrl`, `accentColor`, `contactEmail`, `googleTagId`, `googleAdsLabel`, `metaPixelId`                                                                                                    |
| Outreach and finding | `foundBasis` (10 to 300 characters; empty turns finding off), `dailyDrafts` (1 to 500, 50 by default), `timeZone` (IANA; new), `sendWindow` (`start`, `end`; 8:00 to 21:00 by default; new) |
| Finding's channels   | `channels` (each one's switch: never moved, the four social channels are on and the Web is off), `channelServerIds` (the connector finder made for each); both feature 007's                |

An agent's setup moves through: not set up → agent made (its id saved at once) → tools
registered (https only) → key minted and connected → wired → set up. A failed run resumes from
the saved agent.

## Outside finder's scope: the CRM app's copy

The one write outside `app=finder` (constitution, Platform & Stack): for a kept student, a person
in the CRM app's own records (`unique_id` `<channel>:<handle>`, or a Web person's id made again
from `metadata.found`), its tag "Found on <channel>" or "Found on the Web", a once-only note, and
"Do not contact" when they opt out, never removed.

## On the device

Never a record (Principle IV). Only:

| Where           | Key                                            | What                                                                                                             |
| --------------- | ---------------------------------------------- | ---------------------------------------------------------------------------------------------------------------- |
| local storage   | the SDK's session keys                         | `tenant`, `current_tenant`, `tenants`, `userData`, the tokens and their expiry, `redirect-to`, `visiting_tenant` |
| local storage   | `finder:user-mode:<platform>`                  | "1" while in User mode                                                                                           |
| local storage   | `finder.assistant.open`, `finder.home.brief`   | the Chief of Staff panel, and whether the brief shows                                                            |
| local storage   | the applications view                          | Board or Table                                                                                                   |
| local storage   | the ad-tag choice (public pages)               | Allow or No thanks, per site                                                                                     |
| session storage | `house_setup_sent`                             | the admin's first-run redirect, once a session                                                                   |
| cookie          | `sidebar_state`                                | the sidebar, 7 days                                                                                              |

## The community sample

Synthetic records answered in the browser on `main` with the platform's list parameters (pages of
20, the platform's default orders, its filters and search), built once a day per visitor: the
visitor owns a quarter, three synthetic counselors the rest; emails at `@example.edu`. It answers
every read finder makes (research R13); an unknown read is not found; any write opens the upgrade
dialog. Its inputs are the demo data the seed script also uses.
