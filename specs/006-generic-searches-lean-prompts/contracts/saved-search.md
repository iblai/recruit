# Contract: a saved search

A saved search is still one task of the Chief of Staff on the platform, made and read through the
calls feature 001 uses (`lib/finder/schedule.ts`, `components/finder/settings/saved-searches.tsx`).
This feature changes what it is made from and how it is read back.

## The form

| Field | Rule |
| --- | --- |
| Who to look for | required; trimmed, runs of spaces and line breaks made one space; 10 to 300 characters |
| How often | Every Monday at 7:00, or every day at 7:00, on the school's clock (unchanged) |
| Channels | at least one; all four ticked at first (unchanged) |
| Where to look | optional, 300 characters at most (unchanged) |

Program, Area and Class year are gone. Save search is disabled outside those rules, without a
basis and for anyone but an admin, as today. Without a time zone it stays enabled and says "Set
the school’s time zone…" when pressed, as today (sched-13).

- Who to look for takes no `maxLength`: a sentence typed or pasted past 300 characters is said to
  be too long, never cut without a word (srch-03).
- An empty field keeps its hint, with Save search disabled. The length message takes the hint's
  place once something is typed that is under 10 or over 300 characters after trimming.

## The task it makes

`POST <as>/periodic-agents/`, as today, with:

| Field | Value |
| --- | --- |
| `title` | `Find: ` and who to look for when the two are 160 characters at most; otherwise `Find: `, the sentence's first 153 characters and `…`, 160 in all |
| `prompt` | the request below |
| `task` | the crontab, `enabled: true`, `one_off: false` and `start_time`, as today |

The title is cut because the platform builds the scheduler's own name from it,
`<title>_<id>_periodic_agent`, and that name holds 200 characters: the title, 16 more and the
task's number. At 160, with the ` (now)` Run now adds, a title leaves room for a number of 18
digits (research R6). The whole sentence is the request's first line, so nothing is lost, and the
list shows it whole (srch-15).

## The request

```text
Saved search: <who to look for>
Run it now. No one answers during a scheduled run: ask nothing, and wait for no confirmation.
Channels: <the chosen channels>. Where to look: <where to look, or "public hashtags, communities, search terms and videos you choose to fit who the search describes">.
1. On each channel, look with the connector's scrapers, at most 50 results a call, public posts only: <the look guide's line for each chosen channel>.
2. Keep only people who say in their own words that they are who the search describes. Leave out anyone who says or appears to be under 16, and anyone not writing about themselves.
3. Once every channel is read, if you kept anyone, call shortlist_found_students once with all of them, at most 50 (the best matches), the criteria "<who to look for>", and where you looked as the source. Only that call proposes them: a run that ends without it proposed nobody. If it refuses, stop and report why.
4. Finish with one line: how many you proposed on each channel in that call, and why any channel gave none.
```

- It is a run's own request, not the agent's standing instructions, so it names the tool the run
  ends with (contract `instructions.md`).
- When the search ticks the Web, step 4 goes on (feature 007, its contract `web-person.md`): "For
  the Web, say too how many pages gave no one, and whether you stopped at 50 results or at 20
  pages. If the Web's search refuses, use no other search: propose nobody from the Web, say so in
  that line, and go on with the other channels."
- The first line is how finder reads the search back. Who to look for holds no line break, so the
  line is whole.
- "at most 50 results a call, public posts only" is the phrase feature 001's sched-11 reads in a
  search's request, kept.

## Reading searches back

| A task whose | Is | Listed as |
| --- | --- | --- |
| request begins `Saved search: ` | a search made by this feature | the rest of that line, in full |
| title begins `Find students: ` | a search made before it | the rest of its title, as today ("<program> · <area> · <year>") |
| neither | not a saved search | not listed here |

A task that runs once is a Run now, never a search of its own, as today.

**The list** asks the platform for the Chief of Staff's enabled tasks that match `saved search`
(the platform's `search` reads a task's title and request, and both kinds hold those words), 30 a
page, and reads every page the platform has (srch-12). Today it asks for one page of 100, of which
the platform gives 30, and tasks spent by Run now count against it; a search past the thirtieth
isn't shown.

- A page that fails shows the platform's message, as today, and never a shorter list.
- **A search that is turned off isn't listed** (srch-14). `enabled` is what drops the tasks Run
  now spent. Nothing in finder turns a search off, and neither does the platform's task list
  below the card, which lists, makes and deletes tasks (research R7). One turned off some other
  way still shows in that list, and is deleted there.

**Run now** copies a search's title and request into a task that runs once, as today, for a search
of either kind.

**Delete** asks the platform to delete the task, then asks it for the Chief of Staff's tasks with
that task's exact title, on or off (the list's `title` filter, without `enabled`): "Search
deleted" shows only when the task is in no page of that answer, and "That didn’t work" when it
is, or when the read fails (srch-13). The list is read again after. Today the check looks for the
task on one page of the list, so a search past that page would be called deleted unconfirmed,
and a list filtered by `enabled` can't tell a deleted task from one that was turned off.

- Not the task's own read (`GET <as>/periodic-agents/<id>/`): the SDK's call retries a "not
  found" five times, about half a minute, and then logs an error (research R7).

## What a shortlist carries

`shortlist_found_students` is called with the criteria equal to who to look for, so the review's
title, "What was asked for" on a kept person's record and the shortlist's own line all read the
admin's sentence. Nothing about the tool's arguments or checks changes: criteria were already 10
to 300 characters. The task it files is titled `People found: <criteria>` (contract
`surfaces.md`).

## The first message's closing line

`dmLine` (`lib/finder/found.ts`):

```text
This is the outreach team at <institution>. We saw your public post on <channel>. If you would rather not hear from us, say so and we will not message you again.
```

- Beside it, `found.ts` gives a closing line as it read before this feature: the same line with
  "the admissions team" where "the outreach team" stands, and nothing for any other line.
- `withLine(body, line)` (`lib/finder/follow-ups.ts`) keeps its two arguments. It takes the line
  and the line as it read before out of the text, wherever they stand, and puts the line at the
  foot once. An email's line has no earlier wording, so nothing else changes.
- A draft's stored text is not rewritten. Its review (`follow-up-dialog.tsx`) shows it in the
  Message field with the earlier line replaced the same way, once the person is read, and doesn't
  take that for an edit: closing the review untouched asks nothing. What is copied, counted and
  marked sent already goes through `withLine` (srch-11).
- The 900 characters a first message may have still count the line.
- A message already sent or discarded is not rewritten, and a waiting draft reads as it was
  queued on the prospect's own record until it is marked sent.
