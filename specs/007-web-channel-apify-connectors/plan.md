# Implementation Plan: a Web channel, and a connector for each channel made by recruit

**Branch**: `007-web-channel-apify-connectors` (nominal; no branch is cut yet, the checkout is on
feature 006's branch) | **Date**: 2026-12-22 | **Spec**: [spec.md](spec.md)

**Input**: Feature specification from `specs/007-web-channel-apify-connectors/spec.md`

## Summary

Two changes, with no new route and no change to the platform:

- **Connectors made by recruit, one for each channel** (US1). Settings → Connectors' Finding card
  loses its address to copy and gains five rows with a switch each, the Apify key for the four
  social channels, and an optional Firecrawl key for Web. Recruit makes each channel's connector
  with the calls its own setup already uses for its tool endpoints (research R2), remembers its
  id, and attaches or detaches it as the switch says. Each address is 32 to 88 characters, so
  every combination fits the platform's 200 (R5).
- **The Web channel** (US2). A found person may be someone with no handle: a name and the page
  they wrote on. Web's connector is Firecrawl's, with no key by default (R7). The finding tool
  takes such a person, the review, the record, the tag and the Scoreboard show them, and nothing
  ever writes to them or enriches them (R8, R9, R12).

Planning found four things the spec didn't have:

- **Recruit already makes connectors in production**, for its own endpoints. The calls are known
  to work; only `auth_type: "none"` for Web and several Apify connectors on one agent are new,
  and both are probed first (R17).
- **Firecrawl counts use without a key by the caller's address**, which is the platform's. Every
  school on a platform shares one unpublished daily allowance, so the optional key matters more
  than "a higher limit" suggests (R7).
- **A Firecrawl key adds about thirty tools**, a people and company look-up among them, and
  nothing leaves them out. The rule against looking a person up then rests on the instructions
  alone (R7, spec FR-W12).
- **The finding tool's description is at its cap**: 1,015 of the 1,024 characters feature 006
  holds it to, measured, and only because its first sentence stops listing the channels (R9).

The analysis of 2026-12-22 found five more, all now in the design:

- **The description breaks in Phase 2, not in User Story 2.** It is built from the list of
  channels, so it passes its cap the moment Web joins. Its first sentence changes with the
  channel (R9).
- **A connector's key was looked up in a capped list**, here and in feature 001's setup. Both
  now ask the platform for that connector's connection (R2).
- **Feature 001's tool for contacts with a published address takes an email from any source.**
  It now refuses the people it can recognise as found on the Web; the rest is an instruction,
  and the spec says so (R19, FR-W14, the maintainer's decision).
- **The CRM app's copy needs a handle today.** A kept Web person keeps the name as found beside
  the page, and the copy's id is built from the two (R8).
- **The platform's check runs on a connector attached to nothing**, so a key is checked before
  its connector goes onto the Chief of Staff, and a wrong key leaves nothing to undo (R2, R6).

A second read of the revised documents found two more, also in the design now:

- **Off has to be enforced where people are proposed.** Web's page reader opens any public page,
  a social channel's among them, so the finding tool refuses a person on a channel whose switch
  is off (R4, FR-C15).
- **The platform's API doesn't take `clean_output`**, so nothing is sent for it and every
  connector has the platform's default (R2).

The maintainer confirms in T002: the new copy (contract `surfaces.md`), the twelve readings the
spec lists as the author's, the Chief of Staff's four changed sentences and its new one, and
whether Principle VII should name the Web.

## Technical Context

**Language/Version**: TypeScript on Node ≥ 22, pnpm (feature 001's).

**Primary Dependencies**: `@iblai/iblai-js` 3.12.0 as pinned, unchanged; Next 16. No SDK component
is added or changed. No new dependency: the digest of a Web person's id is a few lines of its
own.

**Storage**: none added on recruit's side. Two more keys of recruit's settings in the platform's
public metadata, and up to five connector rows on the platform (data-model).

**Testing**:

- Vitest at ≥ 95 % lines on every `lib/` file touched, against a stubbed platform for the
  connector calls.
- Journeys `chan` and `web` (new prefixes, 42 checkpoints) as written steps, driven in Chrome on a
  throwaway platform at an https address with the stand-ins.
- Four probes on the throwaway platform before anything is built on what they show (R17).

**Target Platform**: the web app and its Tauri shells (no shell-specific code).

**Project Type**: Next.js web app (feature 001's layout).

**Performance Goals**:

- Connect Apify answers in the time of four connectors' calls each (read or make, key, check,
  attach), run one channel after another; a switch in the time of one check and one attach.
- A turn of the Chief of Staff asks each attached connector for its tools, up to five, together.
- The card opens with one read of recruit's settings, one of the Chief of Staff's, a read of
  each connector recruit saved and of its connection (five at most of each), and one check for
  each whose switch is on.
- The saved-search form adds one read, the Chief of Staff's settings, and no check.

**Constraints**:

- English only. No route, no server state, no key on recruit's server or in the browser's storage.
- A connector's address at most 200 characters, checked before any call.
- Every tool description at or under 1,024 characters.
- Recruit changes only connectors whose ids it saved.
- Built on feature 006's code: merged, or its branch with this feature's cut from it.

**Scale/Scope**:

- Fourteen source files changed and two added; three files that declare the build's variables;
  thirteen unit test files, one of them new; two journeys added and seven edited.
- 42 checkpoints: chan-01 to chan-24, web-01 to web-18. 32 functional requirements and 8 success
  criteria.
- Earlier features: fourteen rows of feature 001, five things of feature 006, one story of
  feature 005, and two reads of feature 001's setup (spec, "Changes to earlier features"). The
  task list names the tests.

## Constitution Check

*Gate before Phase 0 and again after Phase 1.* Constitution 4.0.0.

| Principle | Check | Result |
| --- | --- | --- |
| I. Looks and behaves like the OS | The card's address and Copy give way to five rows in the card's own list style, with a switch each and grey status text. No chip, no accent colour, nothing that competes for attention. Rows, switches and fields are aligned by measuring in the touch test. | Pass |
| I. SDK as shipped | The platform's own connector list stays below the cards. No SDK component is touched. | Pass |
| II. Existing endpoints, one server | Every call exists in production: `mcp-servers`, `mcp-server-connections`, an agent's settings, `verify`, the platform's metadata. Setup already makes the writes and `pnpm e2e:accounts` the check; the read of one connector, the filtered read of a connection and the two deletes are in the platform's source and new to recruit. No route, no server state. | Pass |
| II. Lists use the platform's filters | Recruit's connectors are read by saved id. A connector's connection is asked for with the platform's `server` and `scope` filters, never picked out of a page of every connection; feature 001's setup, which did that, changes with it. The count of searches that look on a channel reads feature 006's list, which follows the platform's pages. | Pass |
| II. A feature that waits stays out | Nothing waits, if the probes hold. One that fails puts a row under the spec's Waiting section and holds its story out. A way to limit a connector's tools is proposed there and not waited on. | Pass, pending T003 |
| II. Community platform's sample | No Chief of Staff there: the card says so (conn-01). No read is added. | Pass |
| III. Fail loudly | A channel reads on only after the platform's check lists that channel's own tools, and every keyed connector is checked, on the Chief of Staff or not. A refused connect, switch or key says the platform's reason where the admin pressed. An address too long is refused before any call. An attach reads back and says when it didn't hold. A switch and the Chief of Staff that disagree are said on the row. A Web limit is said in the run's closing line, with no second search behind it. | Pass |
| III. Probed before relied on | Four probes are the first tasks (R17). | Pass, pending T003 |
| IV. Records private; credentials | Recruit keeps neither key: each goes from a masked field to the platform's connection in the admin's session. Recruit's server has no route that takes one. The two new settings are public and hold no secret. A Web person keeps a name, a page and their own words, and no contact detail. | Pass |
| V. English, one vocabulary | Every string a page renders is a catalog key (`surfaces.md`). "Web" is the maintainer's word; the rest are proposals for T002. A tag and a note written into records stay in code, as feature 001's are. | Pass, pending T002 |
| VI. Done end to end | Each change in behaviour has a checkpoint but two, recorded under Complexity Tracking; the rows for a switch and a Chief of Staff that disagree, a deleted connector made again and the finding tool's refusal of a channel that is off each have one (chan-21 to chan-24). The gates, then `chan`, `web` and the earlier checkpoints this feature changes, in Chrome on a throwaway platform; the hand-over names the pass. | Pass, with two deviations |
| VII. Staff in charge | A person found on the Web is kept only by a person's tick and is never written to, the stricter reading of a principle that names four channels and YouTube. The tool for contacts with a published address refuses the Web people it can recognise; that an address read on such a page is never given to it is an instruction, and nothing enforces it. Nobody is looked up by name; with a Firecrawl key the connector offers tools that could, the instructions forbid them and the card says so. | Pass, with both stated; naming the Web in the principle is asked in T002 |
| Workflow: plans name endpoints and sample answers | below | Pass |

**Endpoints used** (all in production; `<as>` is `/api/ai-mentor/orgs/<p>/users/<u>`):

- `GET POST PATCH <as>/mcp-servers/` and `GET <as>/mcp-servers/<id>/`; `DELETE <as>/mcp-servers/<id>/` for a connector made a moment before whose id couldn't be saved
- `POST <as>/mcp-servers/<id>/verify/`
- `GET POST PATCH DELETE <as>/mcp-server-connections/`, the `GET` always with `?server=<id>&scope=platform`
- `GET PUT <as>/mentors/<id>/settings/`
- `GET PUT /api/core/orgs/<p>/metadata/`
- the CRM calls feature 001's finding tool and review already make

**Sample answers added**: none (R14).

**Tools added**: none. `shortlist_found_students` takes a person with a page and no handle,
refuses one on a channel that is switched off, and its description changes;
`enrich_found_prospect` refuses a Web person; `add_found_prospects` refuses a person it
recognises as found on the Web, and its description says what it never takes.

**Re-check after Phase 1, and after the analysis**: the design adds one module for the connector
calls, one channel, three facts each channel answers for itself (`handles`, `enrich`, `tag`),
and two settings. Two deviations, below.

## Project Structure

### Documentation (this feature)

```text
specs/007-web-channel-apify-connectors/
├── plan.md
├── research.md
├── data-model.md
├── quickstart.md
├── contracts/
│   ├── connections.md
│   ├── web-person.md
│   └── surfaces.md
├── checklists/requirements.md
└── tasks.md                      # /speckit-tasks
```

### Source Code (repository root)

```text
lib/iblai/config.ts                               # Apify's and Firecrawl's addresses, the defaults theirs
Dockerfile, .env.example, README.md               # the two build variables, declared where the others are
lib/recruit/
├── found.ts                                      # the Web channel; handles, enrich and tag for each channel; a page's address; a Web person's id; the candidate, the kept person and their reading back without a handle; the look line
├── connectors.ts                                 # each channel's tools and address; the length an address may have; which connectors are ours and which are named as not ours
├── channel-connectors.ts                         # new: connect, switch, replace, disconnect, Firecrawl's key, the card's status
├── use-channel-connectors.ts                     # new: the card's hook over it
├── org-settings.ts                               # channels, channelServerIds
├── schedule.ts                                   # a search's channels take web; reading a search's channels back; the closing step when Web is ticked
├── agent-setup.ts                                # the Chief of Staff's four changed sentences and its new one; setup's reads of its connector and of that connector's connection
├── crm-app.ts                                    # the copy's id, tag and note for a Web person
└── follow-ups.ts                                 # why an email or a text to a Web person is refused
lib/mcp/tools.ts                                  # the finding tool's arguments, refusals (a channel switched off among them) and description; Enrich's refusal; the refusal and description of the tool for contacts with a published address
components/recruit/settings/connectors-tab.tsx    # the Finding card
components/recruit/settings/saved-searches.tsx    # the channels that are on
components/recruit/needs-you/shortlist-dialog.tsx # a Web person's line
components/recruit/found-card.tsx                 # a Web person's Found, no Enrich
messages/en.json
e2e/stand-ins/server.mjs, e2e/stand-ins/fixtures/ # Apify by key and by channel; Firecrawl, with its pages
e2e/fixtures/                                     # channels switched on by script, as Connect does
e2e/journeys/chan.journey.spec.ts                 # new
e2e/journeys/web.journey.spec.ts                  # new
e2e/journeys/{conn,find,enr,score,sched,srch,prm}.journey.spec.ts, e2e/coverage.json
__tests__/found.test.ts, __tests__/found-tools.test.ts, __tests__/mcp.test.ts, __tests__/connectors.test.ts
__tests__/crm-app.test.ts, __tests__/config.test.ts, __tests__/channel-connectors.test.ts (new)
__tests__/recruit-settings.test.ts, __tests__/scoreboard.test.ts, __tests__/follow-ups.test.ts
__tests__/outreach.test.ts                        # where the tool for contacts with a published address is tested
__tests__/lib/recruit/schedule.test.ts, __tests__/lib/recruit/agent-setup.test.ts
specs/001-bootstrap-recruit/spec.md               # the rows "Changes to earlier features" lists
specs/001-bootstrap-recruit/contracts/tool-endpoints.md, data-model.md  # what the three finding tools take
specs/006-generic-searches-lean-prompts/          # srch-01 in its spec; its contracts instructions.md and saved-search.md
```

`e2e/create-accounts.mjs` is not changed: the connector it registers by hand is the one recruit
didn't make, which conn-09 and chan-14 need.

**Structure Decision**: feature 001's single Next.js app, with one new pure module and its hook.

- A channel says for itself whether it has handles, takes a message and can be enriched, and
  what its tag is (data-model). Outreach and the Scoreboard already ask the channel. The review,
  the record, the tag and the CRM app's copy read a handle or the channel's label today, and are
  changed to ask it, so Web reaches them through its own facts and not through a branch in each.
- The connector calls live in one module that takes the platform's fetch, so they are tested
  against a stub and run only in an admin's browser. Setup's read of its own connector's
  connection uses the same function. The finding tool's refusal of a channel that is off is the
  one part that runs on recruit's server, where recruit's settings already reach every tool.
- Web's provider is one entry of the channel-connector table: its address, its tools, whether it
  takes a key. Another provider would change that entry and nothing else.

## Complexity Tracking

| Deviation | Why needed | Simpler alternative rejected because |
| --- | --- | --- |
| FR-C07's refusal of an address too long has no checkpoint (Principle VI). A unit test holds the refusal, and another that every channel's address is under the length. | An address comes from the build's configuration and the channel table. No press in the app makes one too long. | Driving it needs a second build configured with a base address over a hundred characters long, and a second pass, to show a message no real build reaches. |
| The change to feature 001's setup, which now asks for its connector's connection by filter and for its connector by saved id, has no checkpoint (Principle VI). A unit test holds the calls and what follows them. | What it changes shows only on a platform with more than 30 connector connections, or more than 30 connectors that carry recruit's name. | Making 31 of either on the throwaway platform for one pass, and removing them after, to show a second isn't made. |
