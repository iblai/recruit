# Contract: what changes on screen, and its words

Every string a page renders is a key in `messages/en.json`, written with `’` and `…`. Each line
below is a proposal until the maintainer confirms it (spec FR-X01, tasks T002), but for the
closing line of the first message, which is his own wording. Nothing new is added to any page: one
form loses three fields and gains one, and two headings change a word.

## Settings → Schedule → Saved searches (`components/recruit/settings/saved-searches.tsx`)

Under `savedSearches`:

| Key | Text | Note |
| --- | --- | --- |
| `body` | The Chief of Staff looks for people on these schedules, and each run’s shortlist waits under Needs you for a person. | was "…looks for students…" |
| `who` | Who to look for | the field's label; a two-row text area in the Program field's place, the form's full width |
| `whoHint` | Say who they are and what they want, in a sentence: “Adults in Ohio thinking of going back to school for nursing”, or “Shop owners in Austin asking about bookkeeping courses”. | under the field, in the form's muted text |
| `whoLength` | Say who to look for in 10 to 300 characters | under the field in place of the hint, once something is typed that is too short or too long; an empty field keeps the hint |

Removed: `program`, `area`, `areaExample`, `classYear`. Unchanged: the title, How often, Channels,
Where to look and its hint, Run now, Delete, every toast, and the line about the basis.

- A search made by this feature is listed by its sentence, which wraps; one made before is listed
  by its old line. The schedule line under each is unchanged.
- The form keeps its two columns for How often, with Who to look for above them.

## Needs you (`app/(app)/platform/[tenantKey]/needs-you/page.tsx`)

Under `needsYou`:

| Key | Text | Was |
| --- | --- | --- |
| `peopleFound` | People found | `studentsFound`: "Students found" |
| `emptyBody` | People found, handoffs from Recruit, messages waiting to be sent and pages waiting for approval show here. | "Students found, …" |

## The shortlist's review (`components/recruit/needs-you/shortlist-dialog.tsx`)

| Key | Text | Was |
| --- | --- | --- |
| `shortlist.title` | People found | "Students found": the dialog's title only when a shortlist has no criteria |

The title is otherwise the criteria, which are now the search's own sentence.

## What recruit's tool writes into a record

Not catalog keys: the tool endpoint writes them on the server, in code, beside feature 001's
other lines (`lib/mcp/tools.ts`, `lib/recruit/found.ts`).

| Where it shows | Text | Was |
| --- | --- | --- |
| the title of the task a new shortlist is kept as, read on its holder's record and, once reviewed, under Done on the Activities page | People found: <criteria> | "Students found: <criteria>" |
| the closing line of the one first message | contract `saved-search.md` | "This is the admissions team at …" |

A shortlist filed before this feature keeps its title.

## What isn't changed

These still say "students", and are left on purpose (research R9): the Connectors card's title and
body, the school record shortlists hang off ("Students found on social channels"), the Scoreboard's
"Where students are talking" and "No students found in the last 90 days.", the shortlist tool's
refusal at the day's limit, the tools' names, and the other tools' descriptions. Each is a word the
maintainer may change in T002; none is on the way from a search to a shortlist.

## What an agent reads, not a person

One argument's description of Recruit's tools changes (contract `instructions.md`, "Tool
descriptions"). No page shows it.
