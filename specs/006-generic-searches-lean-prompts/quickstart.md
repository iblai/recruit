# Quickstart: proving saved searches for anyone, and instructions without tool lists

## 1. Before starting

- The maintainer has confirmed the new copy (contract `surfaces.md`) and read the two agents'
  proposed instructions (contract `instructions.md`), as tasks.md's T002 records.
- T003's check has passed on the throwaway platform: the task list answers `enabled`, `search`
  and `page` through the SDK's call, a task spent by Run now reads disabled, the list's
  `title` filter answers with a task of exactly that title whether it is on or off, and a
  300-character sentence saves and runs now (research R6, R7).
- Test accounts exist (`pnpm e2e:accounts`): the admin and a CRM User, each in its own Chrome
  profile, signed in by hand (constitution VI). The build under test is at its https address, with
  the stand-ins up (`E2E_STAND_INS_URL`), since the agents call recruit's tools there.
- Both agents are set up, a basis is written, and the school's time zone is set.

## 2. Gates

| Gate | What it checks here |
| --- | --- |
| `pnpm typecheck` | |
| Lint | the `lint` script run as `rtk proxy ./node_modules/.bin/oxlint --max-warnings 0`, because the Bash hook rewrites `pnpm lint` |
| `pnpm format:check` | |
| `pnpm copy:check` | the three new keys and `peopleFound`; the four removed from `savedSearches` and `studentsFound` are used nowhere |
| `rg -n 'Students found' e2e __tests__` | nothing but the holder's name and a shortlist filed the old way: every locator and expectation reads "People found" |
| `rg -n '"Program"\|"Area"\|Class year' e2e/journeys/find.journey.spec.ts e2e/journeys/sched.journey.spec.ts` | nothing: no test finds the form by a field it lost |
| `pnpm test:coverage` | ≥ 95 % lines each on `lib/recruit/agent-setup.ts`, `lib/recruit/schedule.ts`, `lib/recruit/found.ts`, `lib/recruit/follow-ups.ts`, `lib/mcp/tools.ts` and `lib/mcp/student-tools.ts`; no tool's name in either agent's instructions, and each sentence feature 001's journeys quote still in them; the Chief of Staff's under 5,555 characters; every description at most 1,024 |
| `pnpm e2e:coverage` | the `srch` and `prm` journeys' 25 checkpoints registered under their prefixes |
| `pnpm e2e:coverage --complete` | at the release: every checkpoint of each started spec, and the floors |
| `pnpm build` | |

## 3. Journeys

Driven in Chrome through `claude --chrome`, one action at a time, on the throwaway platform against
the build that would ship. The journey files hold the written steps; nothing runs them. Every
record a journey makes is `E2E`-prefixed and swept, and every search it saves is deleted.

**`srch`**

| Who | What runs | Expected | Checkpoints |
| --- | --- | --- | --- |
| Admin | Settings → Schedule → Saved searches | Who to look for with its hint; no Program, Area or Class year; the section speaks of people | srch-02, srch-07 |
| Admin | nothing typed; then nine characters; then 301, pasted | the hint and Save search disabled; then the length message in the hint's place each time, all 301 characters still in the field | srch-03 |
| Admin | save "E2E adults in Chicago thinking of going back to school for nursing", weekly, Instagram and Reddit, timed from the first key to "Search saved" | listed by that sentence with its schedule; "Search saved"; the task's request opens `Saved search: ` with the sentence; under a minute (SC-001) | srch-01 |
| script | make a search the old way: a task titled `Find students: E2E Nursing · Chicago · 2027` with the old request | listed by its old line beside the new one; Run now and Delete work on it | srch-06 |
| script, then Admin, then the platform | save "People in Chicago who say they want to study nursing" for Instagram and Reddit, words the stand-in's posts answer; Run now, with the Apify stand-in | a shortlist whose criteria are the sentence, people from both channels, and a line per channel in the run's answer | srch-04 |
| script, then Admin, then the platform | save and run that search and "Shop owners in Chicago asking about bookkeeping courses" over the stand-in's same posts | its shortlist keeps the same rules: the stand-in's under-16 post and its business page are in neither shortlist, and no shortlist records the health condition one poster names, kept or not | srch-05 |
| CRM User | Needs you | both shortlists under "People found"; each review is titled with its sentence | srch-08 |
| CRM User | ask the Chief of Staff "Find shop owners in Chicago asking about bookkeeping courses" | it confirms who to look for and where, and asks for no program or class year | srch-09 |
| CRM User | keep one person from a shortlist; let daily outreach run | the draft closes with "This is the recruiter team at …" | srch-10 |
| script, then CRM User | queue a first message whose text ends with the old line; open its review, close it untouched, open it again, copy it, mark it sent | the Message field ends with the new line once and the old one is nowhere in it; closing asks nothing; the same in what is copied and in the text saved as sent | srch-11 |
| script, then Admin | make 31 saved searches and three tasks spent by Run now on the Chief of Staff; open Saved searches | all 31 listed, none of the three; the network shows the list's second page asked for | srch-12 |
| Admin | Delete the search listed last of the 31; then Delete another with the platform's delete refused | the first is gone with "Search deleted" within a few seconds, after the platform's answer for its title no longer held it, and the console stays clean; the second says "That didn’t work" and stays listed | srch-13 |
| script, then Admin | make one saved search switched off | not listed under Saved searches; shown in the platform's task list below, and deleted there | srch-14 |
| Admin, then the platform | save a sentence of 300 characters; Run now, with the Apify stand-in | listed whole; the platform's task list shows it cut with "…"; the shortlist's criteria are the whole sentence | srch-15 |

**`prm`**

| Who | What runs | Expected | Checkpoints |
| --- | --- | --- | --- |
| Admin | Re-sync the Chief of Staff; read its instructions on the platform | no tool of either endpoint named, and no scraper as listed or as the connector names it; under 5,555 characters | prm-01 |
| Admin | Run setup again for Recruit; read its instructions | no tool named | prm-02 |
| CRM User; a visitor | ask each agent "What can you do?" | each answers with what its tools do | prm-03 |
| CRM User | "Who should we write to today?" | who is due, one draft queued each, nothing sent | prm-04 |
| a visitor | ask Recruit to sign up for an `E2E` visit day | booked, and told so; the sign-up's record holds the conversation it came from; its confirmation is due at the next outreach run, as for a sign-up on the page | prm-05 |
| Admin, then a visitor | set Recruit up with its tool endpoint out of reach, as feature 001's rec-16 does (the `toolless` fixture); the same question to Recruit | its instructions are the same text as with tools; it says it can't sign anyone up here and points to the page's form | prm-06 |
| reading; then the platform | the two agents' instructions, the shortlist tool's description and the new search's request | how to look on each channel is in the last two and not in the first | prm-07 |
| script | put the old instructions back on the Chief of Staff, as an agent not yet re-synced has, from the fixture that keeps feature 001's text | it answers the brief as before; Re-sync warns that it replaces the instructions, then does | prm-08 |
| Admin | Settings → Chief of Staff | "What the agent can do" lists the 28 tools, as before; the finding tool's row reads "Propose people found…" | prm-09 |
| script, then Admin | with the Chief of Staff re-synced, Run now on a search made the old way, with the Apify stand-in | a shortlist is proposed from it, as before the instructions changed | prm-10 |

**Driven again**, because they wait for an agent's own reply or run and its instructions changed
(SC-005, research R8). The list is fixed, ten checkpoints:

- the Chief of Staff in a chat: find-02 and find-04 as changed, find-03 as feature 001 wrote it;
- a saved search's run: sched-11;
- Enrich's turn: enr-02, enr-07;
- Recruit in a chat: chat-10, chat-18, lang-07, tst-10.

**Driven because this feature edits them** (spec, "Changes to feature 001"): sched-07 to sched-12;
find-01; need-01, need-03, need-05, need-08 and need-14; find-29; out-13; rec-16. need-06 is
edited and not driven: feature 001 holds it back. And read once more,
unedited, since they read an agent's instructions: cos-10, cos-18, rec-28 and rec-37.

A checkpoint that fails here is fixed in a tool's description or a run's request, never by putting
a tool's name back into the instructions (research R8).

**After the run** every `E2E` search is deleted and both agents are re-synced.

## 4. Touch test

Through `claude --chrome`, in the Chrome profile kept for tests, as the admin, signed in by hand:

1. Settings → Schedule: type in Who to look for, tick and untick a channel, save, delete.
2. Needs you: open a shortlist's review and close it.
3. Open every sidebar page, as the admin and as a member.

Expected:

- The console is clean, and nothing scrolls sideways at 390 px.
- Measured with `getBoundingClientRect`: Who to look for starts on the left edge How often starts
  on, and ends on the right edge Where to look ends on; its hint starts on the same left edge.
- axe finds nothing on Saved searches; the field has a name and is tied to its hint.
