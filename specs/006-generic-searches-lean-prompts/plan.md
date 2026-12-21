# Implementation Plan: saved searches for anyone, and instructions without tool lists

**Branch**: `006-generic-searches-lean-prompts` (nominal; no branch is cut yet, the checkout is on
`main`) | **Date**: 2026-12-19 | **Spec**: [spec.md](spec.md)

**Input**: Feature specification from `specs/006-generic-searches-lean-prompts/spec.md`

## Summary

Two changes to what recruit writes onto the platform, with no new record, route or tool:

- **Saved searches** (US1): the form's Program, Area and Class year become one sentence, Who to
  look for. The task recruit makes carries it as its request's first line and as the criteria of
  the shortlist it ends with (research R5, R6). Searches saved before are listed and run as they
  were. The first message's closing line names "the recruiter team", and a draft queued with the
  old line shows the new one once, in its review's Message field too (R10).
- **Instructions** (US2): both agents' standing instructions lose every tool's name, list and
  recipe. The Chief of Staff's go from 11,110 characters to 3,942 (R1); Recruit's become one text
  of 3,001 whether or not its tools are connected. The tools already say what was repeated. The one thing
  none of them said, how to look on each channel, becomes a look guide read by the finding tool's
  description and by a saved search's request (R2).

Planning found three things the spec didn't have, and the analysis of 2026-12-21 two more:

- **The list of saved searches shows only the first thirty tasks**, and every Run now leaves one
  behind, so "old searches still list" can't hold there. The list now uses the platform's own
  filters and pages, with a checkpoint that fails today (srch-12). Delete confirms with a read by
  the task's title (srch-13), and a search that is turned off is no longer listed (srch-14, R7).
- **A long sentence can't be the task's title**: the platform builds the scheduler's name from
  it. The title is cut and the request holds the whole sentence (srch-15, R6).
- **Feature 001's journeys quote the instructions.** Nine tests read an agent's instructions on
  the platform. The new texts keep the words six of them read; find-02, out-13 and rec-16 change
  with the texts (R13).
- **Only ten of feature 001's checkpoints wait for an agent's own reply or run.** They are the
  fixed list the pass drives again (R8).
- **Nothing on the platform reads an MCP server's own instructions**, so nothing is moved there
  (R3).

The maintainer confirms two things in T002: the new copy (contract `surfaces.md`), and the two
agents' proposed instructions (contract `instructions.md`).

## Technical Context

**Language/Version**: TypeScript on Node ≥ 22, pnpm (feature 001's).

**Primary Dependencies**: `@iblai/iblai-js` 3.12.0 as pinned, unchanged; Next 16. No SDK component
is added or changed. No new dependency.

**Storage**: none added. A saved search stays a platform task, and an agent's instructions a field
of the agent (data-model).

**Testing**:

- Vitest at ≥ 95 % lines on `lib/recruit/agent-setup.ts`, `schedule.ts`, `found.ts`,
  `follow-ups.ts`, `lib/mcp/tools.ts` and `lib/mcp/student-tools.ts`, with tests that no tool is
  named in either agent's instructions and that every description fits.
- Journeys `srch` and `prm` (new prefixes, 25 checkpoints) as written steps, driven in Chrome on a
  throwaway platform at an https address with the Apify stand-in.
- Feature 001's ten checkpoints that wait for an agent's own reply or run are driven again
  with the new instructions: the only proof that the agents behave as before (R8).

**Target Platform**: the web app and its Tauri shells (no shell-specific code).

**Project Type**: Next.js web app (feature 001's layout).

**Performance Goals**:

- Saving a search: one sentence and three choices, under a minute (SC-001).
- The Chief of Staff starts every chat and run with about 7,200 fewer characters of instructions.
- The list makes one request per thirty live searches where it made one in all, and Delete adds
  one read by the deleted task's title.

**Constraints**:

- English only. No route, no stored value, no new tool, no change to what a tool does.
- No tool's name in either agent's standing instructions; a run's own request may name recruit's
  tools.
- Every tool description at or under 1,024 characters (R4).
- Searches saved before are never rewritten.

**Scale/Scope**:

- Eleven source files changed in recruit, none added; two journeys added and five edited
  (`sched`, `find`, `need`, `out`, `rec`); seven unit test files changed.
- 25 checkpoints: srch-01 to srch-15, prm-01 to prm-10.
- Feature 001: six scenarios changed in their texts (sched-07, find-02, find-04, find-29, need-01,
  need-05) and FR-197's line; twelve more tests and one helper changed though their scenario
  stands (sched-08 to sched-12, find-01, need-03, need-06, need-08, need-14, out-13, rec-16, and
  the `find` journey's Review helper); ten checkpoints driven again (spec, "Changes to feature
  001").

## Constitution Check

*Gate before Phase 0 and again after Phase 1.* Constitution 4.0.0.

| Principle | Check | Result |
| --- | --- | --- |
| I. Looks and behaves like the OS | The form loses three fields and gains one text area in their place, in the form's own style; two headings change a word. Nothing is added that competes for attention. Who to look for and its hint start on the line the other fields start on, measured in the touch test. | Pass |
| I. SDK as shipped | The platform's task list stays below the cards. No SDK component is touched. | Pass |
| II. Existing endpoints, one server | The same task, agent-settings and CRM calls as feature 001; the list adds two filters the route already has, and Delete's check a third, `title`. No route, no server state. The two tool endpoints change only one tool's description, the title it files and one argument's description. | Pass |
| II. Lists use the platform's filters | The list of searches stops reading one capped page and keeping rows by prefix: it asks the platform for enabled tasks that match, and follows the pages (R7). | Pass, and it removes an existing breach |
| II. A feature that waits stays out | Nothing waits on the platform. | Pass |
| II. Community platform's sample | Saved searches doesn't render there: it has no Chief of Staff (conn-01, sched-01). No read is added. | Pass |
| III. Fail loudly | A failed page of the list shows the platform's message, never a shorter list. A search that can't be saved says so where the admin pressed. Delete says a search is gone only when the platform, asked for that task by its title, no longer answers with it, and Mark sent waits until the closing line can be settled. A sentence past 300 characters is said to be too long, never cut. T003 checks the two filters on the throwaway platform before the list relies on them. | Pass |
| IV. Records private; credentials | No credential is touched. The rules that keep a found person's data narrow stay in the instructions, word for word where they were rules. | Pass |
| V. English, one vocabulary | Every string a page renders is a catalog key (`surfaces.md`). "People found" replaces "Students found" on the way from a search to a shortlist; records keep "prospects". "The recruiter team" is the maintainer's wording. The closing line and a shortlist task's title stay in code, written into a record by recruit's tools on the server, as feature 001 has them (R12). | Pass, pending the rest of the words in T002 |
| VI. Done end to end | Each change in behaviour has a checkpoint that fails before it: the list past thirty tasks (srch-12), Delete past the first page (srch-13), a search that is turned off (srch-14) and a sentence longer than a title (srch-15) among them. The gates, then `srch`, `prm` and feature 001's ten agent checkpoints in Chrome on a throwaway platform; the hand-over names the pass. | Pass |
| VII. Staff in charge | Every rule that keeps staff in charge stays in the instructions as a rule: nothing is sent, a found person comes in only by a person's choice, one first message by hand, no protected characteristic, nobody under 16. The tools enforce the same rules whatever the instructions say. A customer is found and written to under the same rules as a student. | Pass |
| Workflow: plans name endpoints and sample answers | below | Pass |

**Endpoints used** (all in production; `<as>` is `/api/ai-mentor/orgs/<p>/users/<u>`):

- `GET POST DELETE <as>/periodic-agents/`, the GET now with `enabled`, `search` and `page`, and
  with `title` after a delete, to hear that the task is gone
- `GET PUT <as>/mentors/<id>/settings/` (setup, unchanged)
- the CRM calls feature 001's tools and review already make

**Sample answers added**: none (R12).

**Tools added**: none. One description changes, `shortlist_found_students`'s, with the title of
the task it files; and one argument's description, `conversation` of Recruit's tools.

**Re-check after Phase 1**: unchanged. The design removes two inputs from the functions that build
the instructions, one step's rewrite from setup, and three fields from a form; it adds one field,
one line per channel and one retired line. The analysis added four checkpoints for the list and
the title and one for an old search after Re-sync, and no deviation, so Complexity Tracking is
empty.

## Project Structure

### Documentation (this feature)

```text
specs/006-generic-searches-lean-prompts/
├── plan.md
├── research.md
├── data-model.md
├── quickstart.md
├── contracts/
│   ├── instructions.md
│   ├── saved-search.md
│   └── surfaces.md
├── checklists/requirements.md
└── tasks.md                      # /speckit-tasks
```

### Source Code (repository root)

```text
lib/recruit/
├── agent-setup.ts                # systemPrompt and studentPrompt without tools; the prompt written once, not rewritten at wire
├── use-agent-setup.ts            # stops passing the tools to setup
├── schedule.ts                   # the search as {who, channels, where, every}; its title, request and reading back, old and new
├── found.ts                      # each channel's look line; the closing line, and the one it retires
└── follow-ups.ts                 # withLine takes the retired line away; a draft's text as its review shows it
lib/mcp/tools.ts                  # shortlist_found_students's description: people, and the look guide; its task's title
lib/mcp/student-tools.ts          # the conversation argument says to always pass it
components/recruit/settings/saved-searches.tsx    # Who to look for; the list by the platform's filters and pages; Delete confirmed by a read of the task's title
components/recruit/needs-you/follow-up-dialog.tsx # the Message field starts from the draft with the retired line replaced; Mark sent waits for the person
components/recruit/needs-you/shortlist-dialog.tsx # reads shortlist.title's new text (no code change beyond the key's value)
app/(app)/platform/[tenantKey]/needs-you/page.tsx # the heading's key
messages/en.json
e2e/stand-ins/fixtures/           # posts a customer search and a student search both match; a business page; a health post
e2e/fixtures/agents.ts, e2e/fixtures/found.ts     # Recruit set up without its tools, the Chief of Staff's instructions as they were; searches saved the new way, the old way and by the dozen
e2e/journeys/srch.journey.spec.ts # new
e2e/journeys/prm.journey.spec.ts  # new
e2e/journeys/{sched,find,need,out,rec}.journey.spec.ts, e2e/coverage.json
__tests__/lib/recruit/agent-setup.test.ts, __tests__/lib/recruit/schedule.test.ts
__tests__/found.test.ts, __tests__/follow-ups.test.ts, __tests__/mcp.test.ts, __tests__/found-tools.test.ts
__tests__/student-tools.test.ts
specs/001-bootstrap-recruit/spec.md               # the rows "Changes to feature 001" lists
```

**Structure Decision**: feature 001's single Next.js app, with no new module.

- Each change sits in the pure module that already owns the thing: the search in `schedule.ts`,
  the channels and the closing line in `found.ts`, the instructions in `agent-setup.ts`.
- The look guide is one more fact of a channel, beside its label and its handle's shape, so both
  its readers take it from one place.

## Complexity Tracking

No deviation.
