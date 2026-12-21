---
description: "Task list for 006-generic-searches-lean-prompts: a saved search described in one sentence for any audience, the first message's new closing line, and both agents' standing instructions without any tool's name, list or recipe"
---

# Tasks: saved searches for anyone, and instructions without tool lists

**Input**: design documents in `specs/006-generic-searches-lean-prompts/`: plan.md, spec.md,
research.md, data-model.md, contracts/, quickstart.md

**Tests**: required (constitution VI, FR-X02). Each story writes its unit tests before its code,
and they fail first; its journey tests (`srch-NN`, `prm-NN`) land in the same change as the code.
`lib/recruit/agent-setup.ts`, `lib/recruit/schedule.ts`, `lib/recruit/found.ts`,
`lib/recruit/follow-ups.ts`, `lib/mcp/tools.ts` and `lib/mcp/student-tools.ts` stay at ≥ 95 % of
lines; the components and the page are proven by the journeys.

**Conventions**: feature 001's (its tasks.md, "Conventions for every task"), and:

- One test per checkpoint id, titled `srch-NN: …` or `prm-NN: …`, registered in
  `e2e/coverage.json` in the same change. The journey files are the written steps of a Chrome pass
  (constitution VI); nothing runs them, so a journey test is proven in T030, not when it is
  written. `pnpm typecheck` does read them: a journey test that imports a new builder or fixture
  is written after it.
- A change to a feature 001 checkpoint follows spec.md's "Changes to feature 001". A scenario
  that changes edits its test, its registry entry and its scenario in
  `specs/001-bootstrap-recruit/spec.md` in one change, and its tag gains `, changed`, as 001's own
  do. A test that changes though its scenario stands edits the test alone.
- **(open: words)** marks a task that drafts its keys from contracts/surfaces.md's proposed words,
  and **(open: instructions)** one that writes the agents' instructions from
  contracts/instructions.md. Neither has a default: a new word is the maintainer's call
  (constitution V). T002 answers both, before the tasks Dependencies names.
- No task puts a tool's name into an agent's standing instructions, whatever a test or a pass
  shows: a fix goes into the tool's description or a run's request (research R8).

## Format: `[ID] [P?] [Story] Description`

- **[P]**: can run in parallel (different files, no dependency on an unfinished task)
- **[Story]**: US1 and US2 from spec.md

---

## Phase 1: Setup

- [x] T001 Confirm nothing else is in flight: `git status --short` lists nothing but untracked feature folders under `specs/`, `package.json` pins `@iblai/iblai-js` at exactly `3.12.0`, and `git diff --stat e87690b -- lib/recruit/agent-setup.ts lib/recruit/schedule.ts lib/recruit/found.ts lib/recruit/follow-ups.ts lib/mcp/tools.ts components/recruit/settings/saved-searches.tsx components/recruit/needs-you/follow-up-dialog.tsx` prints nothing. Stop if any of the three is false, unless the difference is feature 005 landed first: then its `lock` step in setup stays as 005 left it, and T026 replaces its web search sentence with this feature's text (research R11)
  - 2026-12-22, on branch `006-generic-searches-lean-prompts` cut from `main`@e87690b: `git status --short` lists only the untracked folders `specs/004` to `specs/007`; `@iblai/iblai-js` is `3.12.0`; the `git diff --stat` prints nothing. Feature 005 has not landed.
- [ ] T002 (maintainer) Confirm or change, and record each answer under this task: the words of contracts/surfaces.md (FR-X01), "People found: <criteria>" for a shortlist task's title among them; the two agents' proposed instructions in contracts/instructions.md; and the readings the analysis left to the author (checklists/requirements.md, iteration 4), a search turned off on the platform not being listed and "without such a tool, say so" staying in the instructions among them. The words change T006, T007, T017 and the journey tests that read them (T012 to T016); the instructions change T022 and T026
- [ ] T003 Check on the throwaway platform what research R6 and R7 rely on, with a script that prints no token or one Chrome step, and record the answers under this task: that the Chief of Staff's task list answers `enabled=true` and `search=saved search` through `useGetPeriodicAgentsQuery` (`@iblai/iblai-js/data-layer`); that a task spent by Run now reads disabled; that a second page is reached with `page=2` and the answer says whether another follows; that the list's `title` filter answers with a task of exactly that title whether it is on or off, and with none once it is deleted; that a task saved switched on with a start time a year away lists as enabled; and that a task whose title is 160 characters, made as contracts/saved-search.md has it from a 300-character sentence, saves and takes a Run now. A list check that fails changes T019 to make the call through `platformFetch` (`lib/iblai/platform.ts`); a title that fails changes the cut in T009 and T018. Either is said in the hand-over
  - Not run: no platform was reached from this session. Settled by reading only, 2026-12-21: `@iblai/data-layer` 2.4.0's `periodicAgentsListParams` passes `enabled`, `page`, `page_size`, `search` and `title` to the platform as given. Still to see on the throwaway platform: what it answers, a spent Run now reading disabled, a second page, the `title` filter, and a 160-character title taking a Run now.

---

## Phase 2: Foundational (blocks both stories)

**Purpose**: the look guide both stories read, the one tool and the one argument whose words
change, and the fixtures that need no new code. Nothing a page shows changes yet but one row of
Settings → Chief of Staff's table.

- [x] T004 [P] Add tests to `__tests__/found.test.ts` for the look guide: each of the four channels has a line (data-model.md The look guide.`look`); no line holds a scraper's name, in either form (each of `FINDING_ACTORS` from `lib/recruit/connectors.ts` as listed, and with `/` made `--`); and a helper gives the lines of the channels it is asked for, in their order, each with its channel's label
- [x] T005 Implement the look guide in `lib/recruit/found.ts` to pass T004: one `look` line on each channel beside its label (data-model.md The look guide.`look`, the four texts of that table), and the helper T004 names, with a one-line doc each
- [x] T006 [P] Add tests: in `__tests__/mcp.test.ts`, every description of `RECRUIT_TOOLS` is at most 1,024 characters (research R4), and `shortlist_found_students`'s speaks of people, holds each channel's `look` line and "50 results at most a call, public posts only", and names no scraper in either form; in `__tests__/found-tools.test.ts`, the task a shortlist is filed as is titled `People found: ` and its criteria (data-model.md The shortlist's task.`title`); in `__tests__/student-tools.test.ts`, every description of `STUDENT_TOOLS` is at most 1,024 characters, and the `conversation` argument of each tool that takes it reads as data-model.md The `conversation` argument has it. The tools' names, arguments and refusals are what the existing tests already hold **(open: words)**
- [x] T007 In `lib/mcp/tools.ts`, rewrite `shortlist_found_students`'s description to pass T006 (contracts/instructions.md, "Tool descriptions" and "The look guide"), built from T005's lines so the text is written once, and file its task as `People found: <criteria>`; in `lib/mcp/student-tools.ts`, give the shared `conversation` argument its new description (data-model.md The `conversation` argument). Change nothing else of either file: no other description, and no refusal's words **(open: words)**
  - The description is 892 characters.
- [x] T008 [P] Fixtures that need no new code: in `e2e/stand-ins/fixtures/apify--instagram-hashtag-scraper.json` and `trudax--reddit-scraper-lite.json`, posts for a second audience (shop owners asking about bookkeeping courses): one person writing about themselves, one who says they are 15, one business's page, and one person writing about themselves who also names a health condition, beside the nursing posts `e2e/fixtures/found.ts` already names (its `MAY_KEEP`, `NEVER_KEPT` and `PROTECTED` gain the new handles and the condition); move `toolless` from `e2e/journeys/rec.journey.spec.ts` (rec-16 and rec-23 call it) into `e2e/fixtures/agents.ts`, taking what it closed over as arguments, so prm-06 can set Recruit up without its tools; and keep there the Chief of Staff's instructions as feature 001 wrote them, word for word from `e87690b` (`systemPrompt` built with the 28 tools), for prm-08. Nothing is added for reading or writing an agent's instructions: `platformOf(…).agent` and `.putAgent` in that file already do both
  - Two things differ from this task's words. The second audience's people the search may keep are a list of their own, `MAY_KEEP_SHOP`, so a nursing search that kept one would still fail sched-11; `NEVER_KEPT` gains the two never kept and `PROTECTED` the second condition. And feature 001's instructions are in `e2e/fixtures/old-instructions.ts`, 11,110 characters with no name, since they are long; `toolless` is in `e2e/fixtures/agents.ts`.

**Checkpoint**: the scripts of quickstart §2 pass, its two `rg` rows aside, which hold from the
end of US1; every existing unit test passes unchanged but T006's own.

---

## Phase 3: User Story 1 — Save a search for anyone the platform wants to reach (P1) 🎯 MVP

**Goal**: an admin saves a search by saying who to look for in one sentence; it runs under the same
rules whoever it looks for; searches saved before still list, run and delete, however many tasks
the agent has; the first message closes with "the recruiter team". **Independent test**: spec
US1's, through srch-01 to srch-15 but srch-09, which is User Story 2's to make true.

### Tests for User Story 1

- [x] T009 [P] [US1] Rewrite `__tests__/lib/recruit/schedule.test.ts` for contracts/saved-search.md: who to look for is trimmed, its runs of white space and line breaks joined, and refused outside its length (data-model.md Saved search.`who`); the title is `Find: ` and the sentence when that is 160 characters at most, and otherwise `Find: `, the sentence's first 153 characters and `…`, at 154, 155 and 300 characters (data-model.md Saved search, task field `title`); the request opens `Saved search: ` with the whole sentence, names only the chosen channels with their `look` lines, holds "at most 50 results a call, public posts only", hands the sentence over as the criteria, and gives its default when `where` is empty (data-model.md Saved search.`where`); a task reads back as a search made by this feature, as one made before, or as neither, and never when it runs once (data-model.md Saved search, "Reading a task as a search"); `dailyAt`, `weeklyAt`, `rightAway` and the clock helpers keep their tests
- [x] T010 [P] [US1] Add tests to `__tests__/found.test.ts` and `__tests__/follow-ups.test.ts` for the closing line (data-model.md The closing line): `dmLine` reads "This is the recruiter team at <institution>. …" for each channel; the line as it was before is the same with "the admissions team", and nothing for an email's line or no line; `withLine`, with its two arguments, leaves a text ending with the new line once when the text holds the earlier line, at its foot or in its middle, for the same institution and channel, and is unchanged for a text that already ends with the new line, for an email's line and for no line; a draft's text as its review shows it is the stored text when it holds no earlier line, and the stored text with the new line in the earlier one's place when it does; a first message's 900 characters still count the line
- [x] T011 [US1] Search fixtures in `e2e/fixtures/found.ts`, each deleting what it made: `saveSearch` and `dropSearch`, moved from `e2e/journeys/sched.journey.spec.ts` (where they are local functions) and taking the new search (data-model.md Saved search.`who`, `channels`, `where`, `every`) through T018's builders, saved switched on with a start time a year away, where the journey's own saved it switched off: a search that is off is no longer listed, and one with a far start never comes round during a pass; `oldSearch`, making a task titled `Find students: E2E <program> · <area> · <year>` with the request feature 001 wrote, kept in the fixture word for word from `e87690b`'s `findingPrompt` since `schedule.ts` no longer builds it; a way to make many searches at once; a search switched off; and a task spent by Run now, made disabled and one-off
  - A search that is switched off is `saveSearch` with its last argument false; many searches are a loop over it in the journey.
- [x] T012 [US1] Journey tests srch-01, srch-02, srch-03, srch-06 and srch-07 in a new `e2e/journeys/srch.journey.spec.ts`, registered in `e2e/coverage.json` as journey `srch` (routes `/platform/[tenantKey]/settings`, `/platform/[tenantKey]/needs-you` and, for srch-09, `/platform/[tenantKey]`), as the admin on Settings → Schedule with a basis and a time zone (quickstart §3's first four rows): the field, its hint and no Program, Area or Class year; an empty field with its hint, then the length message at nine characters and at 301 pasted, all 301 still in the field; a search saved and listed by its sentence, its task's request opening `Saved search: `, timed; a search made by T011's `oldSearch` listed by its old line, with Run now and Delete working on it; the section's text
  - The journey is number 40. srch-01 saves the quickstart's sentence and is never run; the runs use sentences the stand-in's posts answer (quickstart §3, corrected).
- [x] T013 [US1] Journey tests srch-04, srch-05 and srch-08 in `e2e/journeys/srch.journey.spec.ts`, registered, at the https address with the Apify stand-in (quickstart §3): Run now on the nursing search proposing one shortlist whose criteria are the sentence, with a line per channel in the run's answer; the bookkeeping search over the same stand-in proposing under the same rules, T008's under-16 post and business page in neither shortlist and the health condition recorded in neither, as sched-11 holds it for the nursing posts; both under "People found" on Needs you as a CRM User, each review titled with its sentence
- [x] T014 [US1] Journey tests srch-10 and srch-11 in `e2e/journeys/srch.journey.spec.ts`, registered: a person kept from a shortlist whose first message, once daily outreach has run, closes with the new line; a first message queued by script with the old line at its foot, whose review shows the new line once in its Message field and the old one nowhere, closes untouched without asking, and copies and marks sent the same text
- [x] T015 [US1] Journey tests srch-12, srch-13, srch-14 and srch-15 in `e2e/journeys/srch.journey.spec.ts`, registered, with T011's fixtures (quickstart §3): 31 saved searches and three tasks spent by Run now on the Chief of Staff, all 31 listed and none of the three, the list's second page asked for; Delete on the search listed last, gone with "Search deleted" within a few seconds, once the platform's answer for its title no longer held it, the console clean, and a delete the platform refuses, "That didn’t work", the search still listed; a search switched off, not listed and shown in the platform's task list below; a sentence of 300 characters listed whole, cut with "…" in the platform's task list, and, run now at the https address with the Apify stand-in, whole as its shortlist's criteria. srch-12 fails on `e87690b`, which is what constitution VI asks of it
- [x] T016 [US1] Change what this story changes of feature 001 (spec.md, "Changes to feature 001"), in the same change as T018 and T019, whose removed builders the `sched` journey imports. Scenarios, each with its test and registry entry: sched-07 in `e2e/journeys/sched.journey.spec.ts` (the form's fields and the listed line); find-04 in `e2e/journeys/find.journey.spec.ts` (people who are who the request describes) and find-29 there (the closing line, which its test writes out); need-01 and need-05 in `e2e/journeys/need.journey.spec.ts` ("People found"); and FR-197's line in `specs/001-bootstrap-recruit/spec.md`. Tests alone: sched-08 to sched-12, through T011's fixtures in place of the journey's own helpers, sched-08 reading the form's new fields; find-01, which finds the form's Program field disabled and now finds Who to look for; and every place that finds the section by its heading, read with `rg -n 'Students found' e2e`: need-03, need-06, need-08, need-14, find-02 and the `find` journey's Review helper
  - Five scenarios of feature 001 changed, each tagged; FR-197's line; and the tests named in spec.md's "Changes to feature 001".

### Implementation for User Story 1

- [x] T017 [P] [US1] Change `messages/en.json` from contracts/surfaces.md: add `savedSearches.who`, `whoHint` and `whoLength`, change `savedSearches.body`, remove `savedSearches.program`, `area`, `areaExample` and `classYear`; rename `needsYou.studentsFound` to `peopleFound` with its new text and change `needsYou.emptyBody`; change `shortlist.title`. `pnpm copy:check` passes once T019 and T020 read the new keys, not before **(open: words)**
  - `pnpm copy:check` passes with T019 and T020 in: 1,742 strings.
- [x] T018 [US1] Rewrite the saved search in `lib/recruit/schedule.ts` to pass T009 (contracts/saved-search.md): the search as data-model.md Saved search.`who`, `channels`, `where` and `every`, with `program`, `area` and `classYear` gone; the title and the request as that contract's "The task it makes" and "The request" have them (data-model.md Saved search, task field `title` and task field `prompt`), the look lines from T005; the two prefixes and the reading back of data-model.md Saved search, "Reading a task as a search"; `OUTREACH_TASK`, `OUTREACH_PROMPT` and the clock helpers untouched
- [x] T019 [US1] In `components/recruit/settings/saved-searches.tsx` (contracts/saved-search.md "The form" and "Reading searches back"; contracts/surfaces.md): replace Program, Area and Class year with Who to look for, a two-row text area the form's full width with no `maxLength`, its hint tied to it with `aria-describedby` and replaced by the length message outside data-model.md Saved search.`who`'s rule once something is typed; keep How often, Channels (data-model.md Saved search.`channels`), Where to look, the basis guard, the time zone's message on Save and the admin gate; save with T018's title and request; list the searches from the platform's enabled tasks that match `saved search`, every page as T003 found them, each shown by T018's reading (its whole sentence, wrapping, or its old line), a failed page showing the platform's message in place of the list; Run now as it is; Delete asking the platform, after the delete, for the agent's tasks with that task's exact title, on or off: "Search deleted" only when the task is in no page of that answer, "That didn’t work" when it is or the read fails, then the list read again. It lands in the same change as T018, whose builders this file imports
  - The task's `name` is still sent as today; the platform ignores it (research R6). Following the pages is `everyPage` in `lib/recruit/schedule.ts`, with its own unit test.
- [x] T020 [P] [US1] In `app/(app)/platform/[tenantKey]/needs-you/page.tsx`, read `needsYou.peopleFound` where it read `studentsFound`; `components/recruit/needs-you/shortlist-dialog.tsx` needs no change, since it reads `shortlist.title` only when a shortlist has no criteria. With T017 and T019 in, `pnpm copy:check`
- [x] T021 [US1] Change the closing line to pass T010 (contracts/saved-search.md, "The first message's closing line"): in `lib/recruit/found.ts`, `dmLine` with "the recruiter team" and, beside it, a closing line as it was before (data-model.md The closing line, "now" and "before"); in `lib/recruit/follow-ups.ts`, `withLine` taking the earlier line away before it adds the current one, its two arguments kept, and the draft's text as its review shows it, each with a one-line doc; in `components/recruit/needs-you/follow-up-dialog.tsx`, the Message field starting from that text once the person is read, the check for edits comparing against it, and Mark sent disabled until the person and the settings are read, as Copy already is: before that the line isn't known, and a draft would be saved as sent with the line it was queued with. `lib/mcp/tools.ts` `queue_message`, `components/recruit/needs-you/review.ts` and `lib/recruit/outbox.ts` call `withLine` as before and need no change

**Checkpoint**: an admin saves and runs a search for any audience; old searches still list, past
the thirtieth task too; the gates pass. srch-09 waits for US2.

---

## Phase 4: User Story 2 — Agents' standing instructions carry no tool information (P1)

**Goal**: setup and Re-sync give each agent instructions that name no tool, the Chief of Staff's
under half their length today, one text for Recruit whether or not its tools are connected; both
agents behave as before. **Independent test**: spec US2's, through prm-01 to prm-10, and srch-09.

### Tests for User Story 2

- [x] T022 [P] [US2] Rewrite the instruction tests in `__tests__/lib/recruit/agent-setup.test.ts` for contracts/instructions.md: `systemPrompt(institution)` and `studentPrompt(institution, voice)` take no tools; neither holds the name of any tool of `RECRUIT_TOOLS` or `STUDENT_TOOLS`, nor any scraper of `FINDING_ACTORS` in either form, as listed and with `/` made `--` (data-model.md Standing instructions, "Rules"); with no institution name and no voice the Chief of Staff's is under 5,555 characters and Recruit's at most 3,047 (the same rules); each rule FR-I02 lists is still there, by one phrase of it; each sentence of contracts/instructions.md's "Sentences feature 001's journeys quote" is there word for word; Recruit's text is the same with an https address and without; setup writes an agent's instructions when it makes the agent and at `prompt`, the same text, and makes no write of them at `wire`; and drop `tools` from every `setupChiefOfStaff` and `setupRecruit` call in the file **(open: instructions)**
  - One more test than this task lists: both texts are compared, word for word, with the two blocks of contracts/instructions.md.
- [x] T023 [US2] Journey tests prm-01, prm-02, prm-07 and prm-09 in a new `e2e/journeys/prm.journey.spec.ts`, registered in `e2e/coverage.json` as journey `prm` (routes from feature 001's inventory: `/platform/[tenantKey]/settings`, `/platform/[tenantKey]`, `/platform/[tenantKey]/recruit` and `/chat/[tenantKey]`), reading instructions with `platformOf(…).agent`: after Re-sync, the Chief of Staff's hold no tool's name and are under 5,555 characters; after Run setup again, Recruit's hold none; how to look on each channel is in `shortlist_found_students`'s description and in a new search's request, and in neither agent's instructions; Settings → Chief of Staff still lists the 28 tools, the finding tool's row reading "Propose people found…"
  - The journey is number 41.
- [x] T024 [US2] Journey tests prm-03, prm-04, prm-05, prm-06, prm-08 and prm-10 in `e2e/journeys/prm.journey.spec.ts`, and srch-09 in `e2e/journeys/srch.journey.spec.ts`, registered, at the https address with a real model (quickstart §3): each agent asked what it can do answering with what its tools do; "Who should we write to today?" listing who is due and queuing one draft each, nothing sent; a visitor signed up for an `E2E` visit day through Recruit, told so, the sign-up's record holding the conversation it came from, the confirmation waiting under Needs you; Recruit set up by T008's `toolless`, its instructions the same text, saying it can't sign anyone up there and pointing to the page's form; with T008's old instructions put back by `.putAgent`, the Chief of Staff still answering the brief, and Re-sync warning before it replaces them; with the Chief of Staff re-synced, Run now on T011's `oldSearch` still proposing a shortlist; and the Chief of Staff asked in the chat to find shop owners confirming who to look for and where, asking for no program or class year
  - The live chats are in a new fixture, `e2e/fixtures/chats.ts`. prm-05 holds the sign-up's conversation and that its confirmation is due at the next outreach run, as out-02 has it for a page's sign-up: nothing waits under Needs you until outreach runs (quickstart §3, corrected).
- [x] T025 [US2] Change what this story changes of feature 001 (spec.md, "Changes to feature 001"). The scenario find-02, with its test and registry entry, in `e2e/journeys/find.journey.spec.ts`: it confirms who to look for and where, its test reading the new sentence in the instructions and "50 results at most a call, public posts only" in `shortlist_found_students`'s description. Tests alone: out-13 in `e2e/journeys/out.journey.spec.ts` (the instructions name no tool; `list_outreach_due`'s own description says who is due), and rec-16 in `e2e/journeys/rec.journey.spec.ts` (`studentPrompt` with two arguments; the sentence on having no tool in place of the one the text no longer holds). find-03, cos-10, chat-10, cos-18, rec-28 and rec-37 are not edited: T022 holds the words they read

### Implementation for User Story 2

- [x] T026 [US2] Rewrite the instructions in `lib/recruit/agent-setup.ts` to pass T022 (contracts/instructions.md, the two texts and "What setup does differently"; data-model.md Standing instructions, "Rules"): `systemPrompt(institution)` as the contract's first text, word for word, with no "Tools you have"; `studentPrompt(institution, voice)` as its second, with the voice after it as today; the agent's spec building its instructions without its tools, written when the agent is made and at the `prompt` step, and the `wire` step no longer rewriting them; `setupChiefOfStaff` and `setupRecruit` no longer taking `tools`; `ToolInfo` and `firstSentence` stay, since Settings reads them; `enrichPrompt` and `readWith` in `lib/recruit/found.ts` stay, since Enrich's own request carries them **(open: instructions)**
  - Both texts are generated from the contract's blocks: 3,942 characters for the Chief of Staff and 3,001 for Recruit, with no institution name and no voice.
- [x] T027 [US2] In `lib/recruit/use-agent-setup.ts`, stop passing `RECRUIT_TOOLS` and `STUDENT_TOOLS` to setup and drop the two imports if nothing else there reads them; `components/recruit/settings/chief-of-staff-tab.tsx` keeps `RECRUIT_TOOLS` for its table (cos-24, prm-09)

**Checkpoint**: both agents' instructions name no tool; the gates pass; srch-09 and prm-10 can now
be driven.

---

## Phase 5: Polish and cross-cutting

- [x] T028 Read `specs/001-bootstrap-recruit/spec.md` against spec.md's "Changes to feature 001" once more and finish any row T016 and T025 left: each of the six changed scenarios tagged `, changed`, FR-197's line, and no scenario still saying a saved search asks for a program, an area or a class year; `rg -n 'Students found|admissions team at' e2e __tests__` finds only the holder's name and the old line where a test writes it on purpose; `rg -n '"Program"|"Area"|Class year' e2e/journeys/find.journey.spec.ts e2e/journeys/sched.journey.spec.ts` finds nothing; `node e2e/scripts/check-journey-coverage.mjs` passes
  - 2026-12-22: the six changed scenarios are tagged; `rg -n 'Students found|admissions team at' e2e __tests__` finds only the old line built on purpose in `__tests__/found.test.ts`; feature 001's spec still says "students found" in one story's opening sentence and in the Scoreboard's own string, both left on purpose; the registry check passes, complete.
- [x] T029 Format (oxfmt) only the files this feature changed; then `pnpm typecheck`, `rtk proxy ./node_modules/.bin/oxlint --max-warnings 0`, `pnpm format:check`, `pnpm copy:check`, `pnpm test:coverage`, `pnpm e2e:coverage`, `pnpm e2e:coverage --complete` and `pnpm build` (quickstart §2); record the counts and the six files' line coverage under this task
  - 2026-12-22, on `006-generic-searches-lean-prompts`: typecheck and lint clean (0 warnings); format and copy check pass (1,742 strings); 891 unit tests in 69 files; lines covered: `agent-setup.ts` 96.73 %, `schedule.ts` 100 %, `found.ts` 99.25 %, `follow-ups.ts` 100 %, `tools.ts` 99.14 %, `student-tools.ts` 99.02 %; registry: 41 journeys, 820 of 950 checkpoints, 25 of 25 for this feature, and `--complete` passes; `pnpm build` passes.
- [ ] T030 Drive quickstart §3 in Chrome through `claude --chrome` on the throwaway platform, against the build that would ship at its https address with the stand-ins up, in the profiles the maintainer signed in to: `srch`, then `prm`; then feature 001's ten checkpoints that wait for an agent's own reply or run (find-02, find-03, find-04, sched-11, enr-02, enr-07, chat-10, chat-18, lang-07, tst-10); then the feature 001 checkpoints this feature edits, and the four it leaves that read an agent's instructions, as quickstart §3 lists both. Time srch-01's save (SC-001). Read the account on screen before the first action; with no Chrome tools in the session, stop and say so. A checkpoint that fails because of the shorter instructions is fixed in a tool's description or a run's request and driven again (research R8). Name the pass under this task: the build, the checkpoints driven, the pages, the findings
  - Not run: this session has no Chrome tools, so nothing was driven. The 25 checkpoints, feature 001's ten that wait for an agent, and the edited ones are all still unproven.
- [ ] T031 Run quickstart §4's touch test in the same way, as the admin and as a member, with the console and the network read; measure with `getBoundingClientRect` that Who to look for starts on the line How often starts on and ends where Where to look ends, and that its hint starts on that line; axe on Saved searches
  - Not run, for the same reason.
- [ ] T032 (maintainer) After the release, Re-sync the Chief of Staff and run Recruit's setup again on each platform in use: an agent keeps the instructions it has until then (FR-I05, prm-08)
- [ ] T033 Report what the pass verified for the knowledge base: whether both agents behaved as before with the shorter instructions and what had to move into a description or a request, whether the 1,024-character cap was met by a model in the pass, and T003's answers. The session saves it with `smooth new -p recruit`; subagents don't write entries

---

## Dependencies

- T001 before everything. T007, T017, T022 and T026 may draft from the proposals before T002;
  T002's answers come before T030, and every key, text and test they change follows them. No
  default stands in either.
- T003 before T019 (how the list is read) and before T018 is called done (the title's cut).
- Phase 2 before both stories: T004 → T005 → T007, and T006 → T007. T008 before T013 (the posts)
  and T024 (`toolless`).
- US1: T009 and T010 first, failing. T009 → T018 → T011 → T012 → T013 → T014 → T015 (the
  fixtures import T018's builders; the four journey tasks write one file). T010 → T021. T017 →
  T019 and T020 (the same catalog keys; `pnpm copy:check` passes only with all three). T018 →
  T019. T011, T016 and T019 land in the same change as T018: the `sched` journey and
  `saved-searches.tsx` both import the builders T018 removes, and `pnpm typecheck` reads them.
  What T016's tests expect is true once T020 and T021 are in too, by the end of the phase.
- US2: T022 first, failing. T022 → T026 → T027. T023 → T024 (one file). T025 lands with T026: it
  rewrites tests T026 makes true, and rec-16 stops compiling when `studentPrompt` loses an
  argument.
- Between the stories: US1 needs only Phase 2. US2's code needs only Phase 2 too, but T024 needs
  T011 (`oldSearch`, for prm-10) and T012 (the `srch` file, for srch-09), and both stories edit
  `e2e/coverage.json` and feature 001's spec. So the journey tasks of US2 follow US1's.
- T028 to T033 last, in order; T032 after the release.

## Parallel examples

- Phase 2: T004, T006 and T008 together; then T005; then T007.
- US1: T009, T010 and T017 together; then T018 with T011, T016 and T019; then T020 and T021; then
  T012 to T015 in order.
- US2: T022 beside any of US1; then T026 and T027; then T023, T024 and T025 once US1's journey
  tasks are in.
- US1's and US2's code can be written side by side after Phase 2; their journey tasks can't.

## Implementation strategy

MVP = Phase 1, Phase 2 and US1: a platform whose prospects aren't students can save a search, and
everyone found reads "the recruiter team". Until US2 lands, the Chief of Staff still asks for a
program and a class year when asked in the chat to find people (srch-09, find-02), and both agents
keep their long instructions.

After the MVP:

1. US2: the instructions, with srch-09, find-02 and prm-10.

Each phase ends with the gates passing. The journeys are proven once, in T030, against the build
that would ship, with the pass named; nothing is called done before it (constitution VI).
