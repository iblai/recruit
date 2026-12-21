# Data model: saved searches for anyone, and instructions without tool lists

Recruit stores nothing new. A saved search is still a task of the Chief of Staff on the platform,
and an agent's instructions are still a field of that agent there. This feature changes what
recruit writes into both, and how it reads a search back. Decisions are in
[research.md](research.md); the exact texts are in [contracts/](contracts/).

## Saved search (a platform task of the Chief of Staff)

In the app (`lib/recruit/schedule.ts`):

| Field | Type | Rule |
| --- | --- | --- |
| `who` | string | who to look for: one line, 10 to 300 characters after trimming and joining runs of white space |
| `channels` | channel[] | at least one of Instagram, Reddit, X, YouTube |
| `where` | string, optional | 300 characters at most |
| `every` | `"day"` or `"week"` | 7:00 on the school's clock, every day or every Monday |

Gone: `program`, `area`, `classYear`.

On the platform, written once at Save search and never updated:

| Task field | From |
| --- | --- |
| `title` | `Find: ` + `who` when that is 160 characters at most; otherwise `Find: ` + the first 153 characters of `who` + `…`, 160 in all |
| `prompt` | the request of contract `saved-search.md`, whose first line is `Saved search: ` + `who` |
| `task.crontab`, `task.start_time` | `every` and the school's time zone, as today |
| `task.one_off` | `false`; a Run now is a copy with `true` |
| `task.enabled` | `true`; recruit never turns one off, and lists only those that are on |
| `task.name` | the platform's own, `<title>_<id>_periodic_agent`, 200 characters at most; the name recruit sends is ignored |

### Reading a task as a search

| Kind | Told by | `who` shown | Other fields |
| --- | --- | --- | --- |
| made by this feature | `prompt` begins `Saved search: ` | the rest of that line | the schedule, from the crontab |
| made before it | `title` begins `Find students: ` | the rest of the title | the schedule, from the crontab |
| not a search | neither, or `one_off` | | not listed |

The list asks only for tasks that are enabled and match `saved search`, page after page, so a
task spent by Run now, or a search turned off outside recruit, never reaches this reading.

A search is never converted from one kind to the other, and never edited: an admin deletes it and
saves another.

### Where `who` travels

| Place | Reads |
| --- | --- |
| the Saved searches list | the search's line |
| the run's request | its first line, and the criteria it hands the shortlist tool |
| the shortlist (`metadata.shortlist.criteria`, feature 001's) | the review's title and the line under Needs you |
| a kept person (`metadata.found.criteria`, feature 001's) | "What was asked for" on their record |

No field is added to a shortlist or a person.

## Standing instructions (a field of each agent on the platform)

| Agent | Built by | Inputs | Depends on its tools |
| --- | --- | --- | --- |
| The Chief of Staff | `systemPrompt` | the institution's name | no (today: the list of 28) |
| Recruit | `studentPrompt` | the institution's name, the school's voice | no (today: the list of four, and whether they are connected) |

- Written by setup when the agent is made and, in every run of setup or Re-sync, at the `prompt`
  step: the same text both times, and never again at `wire`.
- An agent set up before this feature holds the older text until an admin runs either.

Rules:

- No tool's name appears in either text: none of either endpoint's, and no scraper of
  `FINDING_ACTORS` (`lib/recruit/connectors.ts`) in either of its forms, `owner/name` as listed
  and `owner--name` as the connector names the tool.
- The Chief of Staff's is under 5,555 characters; Recruit's is at most 3,047. Both are measured
  with no institution name and no voice, as today's 11,110 and 3,047 were.
- Each keeps the words feature 001's journeys quote (contract `instructions.md`, "Sentences
  feature 001's journeys quote").

## The look guide (in code, `lib/recruit/found.ts`)

One line per channel, beside the channel's other facts (its label, its handle's shape, whether it
takes messages):

| Channel | `look` |
| --- | --- |
| `instagram` | public hashtags and places |
| `reddit` | a named community's public listing; its scraper cannot search |
| `x` | search terms, near a place when one is asked for |
| `youtube` | videos found by search, then their comments, whose authors are the handles |

Read by `shortlist_found_students`'s description (all four) and by a saved search's request (the
chosen ones). No line holds a scraper's name.

## The `conversation` argument (in code, `lib/mcp/student-tools.ts`)

One description, shared by each of Recruit's tools that takes it: "Always pass this: the
`conversation` value from the context metadata, exactly as given." Its type, length and pattern
are unchanged, and it stays optional to the tool.

## The shortlist's task (written by `shortlist_found_students`, `lib/mcp/tools.ts`)

| Field | Now | Before |
| --- | --- | --- |
| `title` | `People found: ` + the criteria, 255 characters at most | `Students found: ` + the criteria |

Nothing reads the title back: a shortlist is told by `metadata.shortlist`. One filed before keeps
its title.

## The closing line (in code, `lib/recruit/found.ts`)

| | Text |
| --- | --- |
| now | `This is the recruiter team at <institution>. We saw your public post on <channel>. If you would rather not hear from us, say so and we will not message you again.` |
| before | the same with `the admissions team` |

- `found.ts` gives a closing line as it was before: for the line above, the same line with
  `the admissions team`; for any other line, nothing.
- `withLine(body, line)` keeps its two arguments. It leaves `body` ending with `line` exactly
  once, and without the line as it was before, which it gets from `line` itself.
- A draft's stored text (`comment` of its activity, feature 001's) is not rewritten; the line is
  settled each time the draft is shown, copied or sent. The review's Message field starts from
  the stored text with the earlier line replaced, and compares against that same text to tell
  whether the person edited it.
