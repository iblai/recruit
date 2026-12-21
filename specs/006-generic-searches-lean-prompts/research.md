# Research: saved searches for anyone, and instructions without tool lists

Read on 2026-12-19 from this checkout (`main`, HEAD `e87690b`, with specs 004 to 006 untracked),
the DM at iblai-dm-pro `303898b40` (the `dm/v2` checkout; DM paths are under
`web/ibl-ai-apps/ibl-ai-mentor-app/ibl_ai_mentor/`), and `@iblai/iblai-js` 3.12.0 as installed.
Paths are this repo's unless they name another. The lengths were measured by building both
agents' instructions and reading every tool's description with `pnpm exec tsx`. Nothing was run
against a platform or a model: R8 says what the pass must prove.

Re-read on 2026-12-21 after the analysis of the three documents (the same checkout and HEAD;
`@iblai/web-containers` 2.12.0 as installed). What it changed is in R6, R7, R8, R9, R10, R11 and
R13.

## R1. What an agent is told, and by what

- **Decision**: three places, each with one job (contract `instructions.md`): the standing
  instructions hold rules, a tool's own description holds everything about that tool, and a run's
  or a press's own request says what that turn is to do.
- **Rationale**: the tools already say what the instructions repeat. `daily_brief` says "Call
  this first when asked how things are going"; `create_prospect`, "Check search_prospects first";
  `list_funnels`, "Call it before creating or moving an application"; `list_outreach_due`, who is
  due and which link to use; `create_landing_page`, that it stays unpublished and returns its
  editor's link; three tools, that a person found on a social channel comes in only through a
  shortlist. Each of Recruit's tools that takes the conversation describes the value on its
  `conversation` argument, but none requires it and the description doesn't say to pass it
  (`lib/mcp/student-tools.ts` `CONVERSATION`), so that description gains "Always pass this":
  the one argument whose words change. A scheduled run goes through the same runner as a chat, so its tools load the same
  way (`smooth show 3351b085`).
- **Measured today**: the Chief of Staff's instructions are 11,110 characters, 37 of their 56
  lines naming a tool (8,542 characters); Recruit's are 3,047 with its tools and 2,615 without.
- **Measured for the proposal**: the Chief of Staff's are 3,942 characters and Recruit's 3,001,
  with no institution name and no voice, and neither names a tool (contract `instructions.md`):
  a third of today's for the Chief of Staff, under FR-I07's 5,555, and under Recruit's 3,047.
- **Alternatives**: keeping a short list of tool names "for orientation": it is the copy the
  request removes, and goes stale the same way. Moving the text into the MCP server's own
  `instructions`: nothing in the platform reads them (R3).

## R2. Where the one thing no tool says goes: how to look on each channel

The instructions carry one piece of tool knowledge that no tool repeats: which kind of place to
read on each channel, and that Reddit's scraper can't search (`smooth show ef932598`). Apify's
tools describe their own inputs, not recruit's way of using them.

- **Decision**: a **look guide**, one line per channel in `lib/recruit/found.ts`, read in two
  places: `shortlist_found_students`'s description (for a chat request) and a saved search's own
  request (for the channels it chose). It names no scraper: "a named community's public listing;
  its scraper cannot search" is enough for the agent to pick the tool that reads a listing.
- **Why that tool**: it is the one tool every finding ends with, so its description is read in
  every chat that could look for people, and FR-I03 names it. Its description is 583 characters;
  with the guide and the change from "students" to "people" it stays under 1,024 (R4).
- **Enrichment needs nothing new**: the recipe for reading one profile already travels with the
  press (`enrichPrompt` builds it from `readWith`), and `enrich_found_prospect` says the profile is
  read "on the channel they were found on and nowhere else". The paragraph in the instructions
  was a second copy.
- **Alternatives**: a tool that answers the guide on request: a new tool, which the spec rules
  out. The guide in the saved search's request only: a chat request to find people would have
  none.

## R3. The MCP server's own instructions

Recruit's endpoint answers `initialize` with 303 characters of instructions
(`RECRUIT_MCP_INFO.instructions`). Nothing was found that reads a server's instructions on the
platform's side: `rg -i 'server_instructions|\.instructions\b|InitializeResult|serverInfo'` over
`langchain/tools.py`, `utils/mcp*.py` and `services/mcp*.py` finds nothing (control, run again
on 2026-12-21: `_load_sanitized_mcp_tools` is found three times in `tools.py`; the control first
written here, `load_mcp_tools`, matches nothing).

- **Decision**: nothing the agent must know is put there, and it is left as it is. The spec's
  Waiting section gets no row: recruit doesn't wait on it.

## R4. How long a tool's description may be

- **Decision**: every description of both endpoints stays at or under 1,024 characters, held by a
  test. That is the cap OpenAI puts on a function's description, and the platform serves OpenAI
  models among others; no cap or truncation was found on the platform's side
  (`rg '1024|description\[:|truncat'` over the same files finds nothing).
- **Today**: the longest is `queue_message` at 1,010. `shortlist_found_students` is the only
  description this feature changes.
- **Not verified**: the cap itself, against a model. It is chosen as the tightest known, and the
  longest description already sits just under it in production.

## R5. One sentence in place of three fields

`lib/recruit/schedule.ts` builds a search from `{program, area, classYear, channels, where,
every}`: the title `Find students: <program> · <area> · <year>`, and a request that opens `Run the
saved search "Students interested in <program> who live or study in <area>…"`.

- **Decision**: `{who, channels, where, every}`. The request carries the sentence as its first
  line, `Saved search: <who>`, and as the criteria it hands to `shortlist_found_students`, which
  already takes 10 to 300 characters (contract `saved-search.md`).
- **Rationale**: feature 004's answer of 2026-12-19: a customer is the same kind of person under
  another name, described in the admin's own words. One field, one set of rules, no choice
  between two kinds.
- **What the search no longer supplies**: a kept person's program, place and class year. They
  still come from what the person posted and from their profile, as the shortlist tool's
  arguments and Enrich already have them.
- **Alternatives**: a Students or Customers choice with its own fields: two forms and two
  requests for one behaviour. Keeping Area as its own field: a place is part of who they are, and
  the hint's examples show it in the sentence.

## R6. Titles, and reading a search back

- The platform's title holds 255 characters (`models/periodic_agents.py`: `title =
  models.CharField(max_length=255)`), and a sentence may be 300, so `Find: ` and the sentence
  can't always be the title.
- The tighter limit is the scheduler's own name, which the platform builds from the title:
  `f"{self.title}_{self.id}_periodic_agent"`, the title, 16 characters and the task's number,
  in a name that holds 200 (django-celery-beat's limit, from `smooth show 1cc28f65`, not re-read
  here). The name `saved-searches.tsx` sends (`taskName`) is ignored: the task's serializer
  holds `name` read-only and saves `name=instance.create_task_name()`
  (`serializers/mentor_serializers.py`, `PeriodicTaskSerializer` and the periodic agent's
  `create`). Today's fields allow a title of 225 characters, which that name can't hold.
- **Decision**: the whole title is 160 characters at most: `Find: ` and the sentence, or `Find: `,
  the sentence's first 153 characters and `…`. With Run now's ` (now)` that is 166, which leaves
  the name room for a task number of 18 digits. The list reads the whole sentence from the
  request's first line, so a long one is shown in full (srch-15).
- **Not verified**: a 300-character sentence saved, and run now, on a platform. T003 does both.
- **Old and new together**: a task is a search made by this feature when its request begins
  `Saved search: `, and one made before when its title begins `Find students: `. Old ones are
  shown by their title, as today, and never rewritten (FR-G04): the platform's update of a task
  looks broken (`smooth show 3351b085`, unconfirmed), and nothing here needs it.

## R7. The list reads more than its first thirty

`saved-searches.tsx` asks for one page of 100 tasks and keeps those with the prefix. The platform
gives 30 at most (`views/mentor_views.py` `MentorResultsSetPagination`: `max_page_size = 30`), and
every Run now leaves a spent task that counts, so searches past the thirtieth task aren't shown.
srch-06 can't hold on such a platform.

- **Decision**: the list asks for the Chief of Staff's tasks that are enabled and match `saved
  search`, and follows the pages. The platform's `enabled` filter drops the tasks Run now spent,
  and its `search` reads the title and the request (`search_fields = ["title", "description",
  "prompt"]`), where both kinds of search hold those words.
- **The SDK's call takes them**: `aiMentorOrgsUsersPeriodicAgentsList` lists `enabled`, `page`,
  `pageSize`, `search` and `title` among its arguments (`@iblai/iblai-api` 4.166.0-ai). The first
  task confirms on the throwaway platform that the hook passes them and that a spent Run now reads
  disabled; if either fails, the call is made through `platformFetch`, as setup's are.
- This is the list using the platform's own filters and pages (constitution II), in the one
  function this feature rewrites anyway.
- **A checkpoint that fails before it**: srch-12 lists more than thirty saved searches beside
  spent Run nows. Today's one page shows thirty tasks at most, so it fails there (constitution
  VI).
- **Delete confirms with a read by the task's title**: today `drop` reads one page of the list
  again and looks for the task (`saved-searches.tsx`, "whether the task is gone decides"), since
  the platform answers a delete with no body and the SDK reports that as a failure. With a list
  of several pages that check would call a search on a later page deleted without the platform's
  word, and a list filtered by `enabled` can't tell a deleted task from one turned off. Delete
  now asks for the agent's tasks with that exact title, on or off, and looks for the task's id
  (srch-13, constitution III). `title` is a filter the route has, exact by django-filter's
  default, and the SDK's list call passes it: `periodicAgentsListParams` in `@iblai/data-layer`
  2.4.0 sends `enabled`, `mentor_id`, `page`, `page_size`, `search` and `title` as given.
- **Alternative, rejected**: the task's own read (`useLazyGetPeriodicAgentQuery`). That call is
  built by the SDK's generic builder with no expected error status, which retries every failure
  but 400, 401 and 403 five times from one second (`QUERYFN_MAX_RETRIES`,
  `NEVER_RETRY_STATUSES`) and then logs `[data-layer] API error`. A "not found" would take about
  31 seconds to say "Search deleted", past the 30 that sched-10 waits, with an error in a console
  the journeys and the touch test hold clean.
- **A search that is turned off isn't listed** (srch-14), since `enabled` is the filter that drops
  spent Run nows. That costs nothing a person can reach: recruit never turns a search off, the
  platform turns a task off itself only after a one-off run or for a task chained to another
  (`models/periodic_agents.py`, `previous_agent`), and the SDK's task list under the card can't
  either: `tasks-tab.js` in `@iblai/web-containers` 2.12.0 uses the list, create and delete calls,
  and nothing in that package's build calls the update or partial-update call (control: the same
  search finds the three it does use). A search turned off through the API still shows in that
  list, as Disabled until it has run and by its last run's outcome after (`deriveTaskStatus`),
  and is deleted there. Today such a search is listed with a schedule it no longer keeps.
- **That a spent Run now reads disabled** has a second source: the same file's comment, "one-off
  tasks are auto-disabled by Celery beat after running". Still not seen on a platform (T003).
- **Feature 001's journeys lean on the old behaviour**: the `sched` journey saves its searches
  with `enabled: false`, "switched off: only what a test runs happens", and then acts on the
  listed row in sched-08 to sched-12. Their fixture now saves a search switched on with a start
  time a year away, so it is listed and still never comes round during a pass.
- **The filters the route has**: `enabled`, `title` (exact), `status`, `username`, `mentor_id`
  and four of a task chain (`filtersets.py` `PeriodicAgentFilterSet`); none tells a task that
  runs once, so `one_off` is still read from each row.

## R8. Proving the agents still behave

Shorter instructions change what a model reads, and no unit test can say what it then does.

- **Unit** (≥ 95 % lines on every `lib/` file touched): neither set of instructions holds any
  tool's name (every name of both endpoints, and each of the seven scrapers as listed and as
  the connector names it, with `--`); the Chief of Staff's are under 5,555
  characters and Recruit's no longer than 3,047; setup writes them once and doesn't rewrite them
  at `wire`; every description is at most 1,024 characters and `shortlist_found_students`'s holds
  the look guide; the search's title, request and reading back, old and new; the closing line, and
  `withLine` with a draft that holds the old one.
- **In Chrome, with a real model**: feature 001's checkpoints that wait for an agent's own reply
  or run are driven again with the new instructions (quickstart §3), beside this feature's own:
  `prm-03` to `prm-06`, `prm-08`, `prm-10` and `srch-04`, `srch-05`, `srch-09`, `srch-15`. That
  is SC-005, and the only proof of it.
- **Which of feature 001's those are**: ten. For the Chief of Staff, find-02, find-03 and
  find-04 (a chat), sched-11 (a search's run), enr-02 and enr-07 (Enrich's turn); for Recruit,
  chat-10, chat-18, lang-07 and tst-10. Read from the journey files: the tests that wait for a
  reply (`ai-message-body`, in the test or in the `ask` it calls) or are held to an https address
  because "the platform calls recruit's tools over https", less those that stand a socket in for
  the model (`routeWebSocket`, `recruitTurns`). A search for calls of `ask(` alone misses lang-07
  and tst-10, which write the wait out. Every other
  agent checkpoint plays the agent itself by calling its tools (out-01, rec-09), is refused
  before a model runs (feature 002's `cred`), or reads what the agent is told (R13).
- **If an agent misbehaves in the pass**: the fix goes where the knowledge belongs, the tool's
  description or the run's request, never back into the instructions as a tool's name.

## R9. What still says "students"

Left as they are, on purpose (spec Assumptions; contract `surfaces.md`): the tools' names; the
other tools' descriptions; the shortlist tool's refusal at the day's limit; the school record
shortlists hang off, "Students found on social channels"; the Scoreboard's "Where students are
talking" and "No students found in the last 90 days."; the Connectors card, which feature 005
rewrites; and the suggested prompt "Find students on Reddit who are planning to study nursing."
(cos-02).

- **One more thing changes**: the title of the task a shortlist is kept as, "Students found:
  <criteria>" (`lib/mcp/tools.ts`), becomes "People found: <criteria>". It doesn't only show on
  the holder's record: the review marks the task done, and the Activities page's Done section
  asks for done activities with no other filter (`lib/crm/activities.ts` `sectionParams`), so a
  reviewed shortlist is listed there by its title. Read from the code, not driven.
- A search for customers would otherwise file "Students found: Shop owners in Austin…".

## R10. The closing line

`dmLine` is quoted in one place a found person reads, and `withLine` strips the *current* line
before adding it, so a draft queued with the old line would be shown with both (`follow-up-dialog`
adds the line when it shows a draft; `queue_message` added it when it queued).

- **Decision**: `withLine` also removes the line as it was before this feature, for the same
  institution and channel (contract `saved-search.md`). It keeps its two arguments: the earlier
  line is the current one with the team's earlier name, which `found.ts` gives.
- **The review shows the stored text**: `follow-up-dialog.tsx` puts a draft's `comment` into its
  Message field as stored (`setBody(activity?.comment ?? "")`), and only what is copied, counted
  and saved goes through `withLine`. `queue_message` stores the text with its line, so an old
  draft would show the admissions team's line in the field above a note that the recruiter
  team's is added. The field therefore starts from the stored text with the earlier line
  replaced, and the dialog's check for edits compares against that text, not the stored one, so
  opening and closing a draft asks nothing.
- **Not changed**: a prospect's timeline shows a waiting draft's stored text as it is
  (`activity-timeline.tsx`), until the message is marked sent and saved with the new line.
- **Where "the admissions team" stays**: the page-drafting requests, the outbox agent's
  description and the Chief of Staff's own instructions. None is sent to anyone found.

## R11. The other two features

- **005** (planned, not built) adds a sentence for web search to the Chief of Staff's
  instructions (its R9, mcp-27): use it to find where people post, never to look a person up by
  name, handle or email. The rule isn't in today's instructions; the nearest is Enrich's "Never
  look them up anywhere else". This feature's text ends "Finding people" with that rule, naming
  no tool and saying where it applies, so it no longer reads against "search the records for
  them by email or name" two sections up.
- **This feature owns the instructions' text.** Built first, it leaves 005 nothing to add there,
  and how to use web search goes into the look guide when 005 is planned again. Built second,
  T026 replaces 005's sentence with this text and leaves 005's `lock` step in setup as it is.
  Both touch `lib/recruit/agent-setup.ts`.
- **004** (specified, not planned) said saved searches stay as they are; its FR-T07 is corrected
  when it is planned again. Its brief's "Who to look for" is the field this feature adds.

## R12. The constitution

Nothing here needs an exception: no route, no stored value, no new platform call (the list uses
two more filters of one it already makes), no sample answer (the community platform has no Chief
of Staff, so Saved searches doesn't render there), and no new element on any page.

- **Principle V and the closing line**: it stays in code (`dmLine`), as feature 001 has it, and
  so does a shortlist task's title. Both are written into a record on the server by recruit's
  tools, where no page's catalog is read; the principle names strings a component renders.

## R13. What feature 001's journeys read of the instructions

Nine reads of an agent's `system_prompt` in the journeys (`rg -n 'system_prompt' e2e/journeys`),
seven of them expecting exact words. A rewrite that drops a quoted sentence fails that test, and
`tsconfig.json` includes the journeys, so a changed function signature fails `pnpm typecheck`.

| Test | Reads | With this feature's texts |
| --- | --- | --- |
| find-02 | "First confirm what is missing: the program, the place, the class year, and where to look." and "Ask a scraper for at most 50 results and read public posts only." | changes: the new sentence, and the finding tool's description |
| find-03 | "without such a tool, say so." | stands: the words are kept |
| out-13 | 'For "who should we write to" or a scheduled outreach run, call list_outreach_due' | changes: a tool's name can't stay |
| chat-10 | five rules of "Always", and "say so and (offer a counselor\|point to the admissions office)." | stands: the words are kept |
| rec-16 | the whole text built with `studentPrompt(…, "", null)`, and three sentences of the text without tools | changes: two arguments, one text |
| cos-10 | "You cannot delete or merge records. Point the user to the record page in the app for that." | stands: the words are kept |
| cos-18, rec-37, rec-28 | how the text begins; rec-28 also how it ends with a voice | stand |

- **Decision**: the proposed texts keep every quoted sentence they can, so three tests change
  and six stand; the unit test holds each kept sentence, so a later edit of the instructions
  fails there first.
- **The same on the other story**: the heading "Students found" is how eight places in the `find`
  and `need` journeys find the section (need-06's among them, a test marked `fixme`); sched-08 to
  sched-12 build their searches through helpers that take a program and an area; and find-01,
  sched-07 and sched-08 find the form's fields by the labels it loses. Each is listed in the
  spec's "Changes to feature 001".
