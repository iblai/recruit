# Implementation Plan: the app and its public agent are named Finder

**Branch**: `008-rename-to-finder` (nominal: no branch is cut; the checkout is on
`007-web-channel-apify-connectors`) | **Date**: 2026-12-29 | **Spec**: [spec.md](./spec.md)

**Input**: Feature specification from `/specs/008-rename-to-finder/spec.md`

## Summary

Every occurrence of the earlier name leaves the repo: 28 word shapes in 322 files, 110 tracked
paths. One scripted pass does the names, a table of sentences does the ordinary words, and a
search that prints nothing is the proof (FR-X01).

- **Names** (FR-N01 to FR-N06): paths move with `git mv`; text takes three case-preserving
  rules once the ordinary words and the outside citations have been rewritten by their own rules
  ([contracts/names.md](./contracts/names.md)). The names a platform stores change with the rest,
  and the app reads nothing under the earlier ones.
- **Words** (FR-V01 to FR-V04): outreach or admissions, sentence by sentence
  ([contracts/words.md](./contracts/words.md)), confirmed by the maintainer (T002). A first
  message's earlier closing line is recognised by shape, so `lib/finder/found.ts` keeps no earlier
  wording.
- **The move** (FR-M01 to FR-M10): `pnpm move:app` moves a platform's settings in one write,
  renames its agents and tool servers and the found mark, and reports what stays behind
  ([contracts/move.md](./contracts/move.md)). It moves no record: the platform does not let a
  record change its app (research R1).
- **The record** (FR-H01 to FR-H03): features 001 to 007 and the changelog take the same rules;
  feature 001's folder becomes `specs/001-bootstrap-finder`.
- **Last**: the workspace folder becomes `finder/`, after everything is committed.

## Technical Context

**Language/Version**: TypeScript 7 on Node 22; Rust 2021 for the native shell.

**Primary Dependencies**: Next.js 16 (App Router), `@iblai/iblai-js` 3.12.0 (pinned, untouched),
next-intl, Tauri 2. No dependency is added.

**Storage**: none of the app's own. A platform holds the app's settings in its metadata and its
records in the DM's CRM app, each under the app's name.

**Testing**: Vitest (`pnpm test:coverage`, 95 % of lines for each file under `lib/**`), the
journey registry (`pnpm e2e:coverage`), `cargo test` and `pnpm shell:smoke` for the shell, and a
Claude-driven Chrome pass.

**Target Platform**: the browser, and the Tauri shells on macOS, Windows, Linux, iOS, Android.

**Project Type**: web application with one server, plus a native shell that loads it.

**Performance Goals**: none new. A platform's move makes a few dozen requests on the demo platform, plus
one for each hundred people it walks, and ends in under five minutes (SC-003).

**Constraints**: nothing in the tree may spell the earlier name, this plan and its artifacts
included; the move script is given it as an argument. No new route, no change to the platform
or the SDK.

**Scale/Scope**: 322 files and 110 paths; 12 new checkpoints; one script of about 200 lines.

## Constitution Check

_Gate before Phase 0 and again after Phase 1._ Constitution 4.0.1.

| Principle | Check | Result |
| --- | --- | --- |
| I. Looks and behaves like the OS | No layout, component or style changes; a row, a heading and a tab title read another word. | Pass |
| II. Existing endpoints, one server | No route is added: the public agent's page and tool endpoint change address, and the one server still holds three things. The move uses calls that exist in production (below). | Pass |
| II. Community platform's sample | The sample's records carry Finder's scope; no read is added. | Pass |
| III. Fail loudly | A platform with nothing under Finder's names reads as never set up, which is the truth the app can see (FR-N04). The move stops at the first refusal, names it, and refuses rather than leave an opt-out behind. | Pass |
| III. Probed before relied on | Two behaviours were refuted by reading and changed the spec (R1, R2). Two stand as read, proven by the move's first run (R3, R4). | Pass, pending T027 |
| IV. Records private; credentials | The move takes its credential on hidden input and keeps it nowhere; it prints counts, never a person's name, an address or a token. | Pass |
| V. English, one vocabulary | Every changed sentence is in `contracts/words.md`; catalog keys follow. "Outreach" and "admissions" are the maintainer's choice of 2026-12-29. | Pass, pending T002 |
| VI. Done end to end | Every gate after each stage; `pnpm shell:smoke`; 12 checkpoints, six proven by the move's unit tests and six driven in Chrome. No Chrome pass can run in the session that builds this: it is owed, and named in the report. | Pass, pass owed |
| VII. Staff in charge | Nobody who asked not to be contacted is forgotten: such a platform does not cross over (mov-06). The greeting still says the agent is an AI. | Pass |
| Workflow: a change touches only what its task names | The rename touches every file that carries the name, by its nature; each stage is one commit. | Pass |

**Endpoints the move uses** (all in production; `<as>` is `/api/ai-mentor/orgs/<p>/users/<u>`):

- `GET PUT /api/core/orgs/<p>/metadata/`
- `GET /api/crm/overview/?app=<earlier>` and `GET /api/crm/persons/?app=<earlier>` (read only)
- `GET PATCH /api/crm/activities/` with no app, for the found mark on the CRM app's copies
- `GET PUT <as>/mentors/<id>/settings/`
- `GET PATCH <as>/mcp-servers/<id>/`
- `GET DELETE /api/core/platform/api-tokens/`

**Sample answers added**: none.

## Project Structure

### Documentation (this feature)

```text
specs/008-rename-to-finder/
├── plan.md
├── research.md
├── data-model.md
├── quickstart.md
├── contracts/
│   ├── names.md      # the rules of the pass, the paths, the audit
│   ├── words.md      # every changed sentence, for the maintainer
│   └── move.md       # the command: arguments, steps, report, refusals
├── checklists/requirements.md
└── tasks.md          # /speckit-tasks
```

### Source Code (repository root)

```text
app/(app)/platform/[tenantKey]/finder/page.tsx   # was the public agent's page
app/api/mcp/[tenantKey]/finder/route.ts          # was its tool endpoint
components/finder/                               # moved
lib/finder/                                      # moved; found.ts recognises an earlier line by shape
lib/crm/app.ts                                   # the scope
lib/move-app.ts                                  # the move's steps, pure over an injected call (new)
scripts/move-app.ts                              # arguments, credential, fetch, report (new)
scripts/credential.ts                            # the hidden reader, shared with seed-demo.ts (new)
__tests__/move-app.test.ts                       # mov-01, 02, 06 to 09 against a stubbed platform (new)
__tests__/lib/finder/                            # moved
e2e/journeys/ren.journey.spec.ts                 # ren-01 to ren-03 (new)
e2e/journeys/mov.journey.spec.ts                 # mov-03 to mov-05 (new)
e2e/coverage.json                                # words, routes, two journeys
messages/en.json                                 # names, words, two keys renamed
public/sw.js · public/manifest.webmanifest · public/embed.js
src-tauri/                                       # names, identifier, scheme, generated projects
specs/001-bootstrap-finder/ … 007-…/             # the record
README.md · docs/ · CHANGELOG.md · package.json · .env.example
```

**Structure Decision**: the app keeps its shape; folders and two routes change name. The move's
steps live in `lib/move-app.ts` so the 95 % gate holds them, with a thin command in `scripts/`;
both are deleted after the last platform (FR-M10).

## Complexity Tracking

| Departure | Why needed | Simpler alternative rejected because |
| --- | --- | --- |
| Six of the move's checkpoints are proven by unit tests, named in the registry as `proof` | A refusal, a dry run and a run cut short are not states a Chrome pass can set up on a hosted platform | Driving them in Chrome would mean breaking the demo platform on purpose |
| `lib/move-app.ts` sits among the app's modules though no page imports it | The coverage gate measures `lib/**` only | A script outside `lib/` would be untested by the gate that every other pure module passes |
| The spec history is rewritten (FR-H01) | The maintainer's rule that nothing keeps the earlier name | Leaving it as written was his first answer, withdrawn the same day |
