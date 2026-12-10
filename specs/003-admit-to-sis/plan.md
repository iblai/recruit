# Implementation Plan: Admit students into the SIS

**Branch**: `003-admit-to-sis` (nominal; the work lives on `revamp`) | **Date**: 2026-12-10 |
**Spec**: [spec.md](spec.md)

**Input**: Feature specification from `specs/003-admit-to-sis/spec.md`

## Summary

Make the platform invitation the funnel's last step, through the CRM's person invitation
(`POST /api/crm/persons/{id}/invite/`, research R1, R2):

- **One student** (US1): Invite to the SIS on an enrolled application.
  - The enroll confirmation holds a checked "Also invite" box for someone the platform lets invite,
    and a line saying who invites for anyone else (R6, R8).
  - Each invitation sent or found waiting is recorded in the application's metadata,
    `sis_invitation` (R3).
- **A class** (US2): select enrolled applications in the table and confirm counts by reason (R10).
  - Each student's prospect and records are read once.
  - Invitations go one student at a time, with progress and a summary.
  - A second run invites only those still left.
- **Following** (US3): each student has one status (R4), shown on the application and the prospect
  page. The table shows the row's own record (R11, R12).
  - In the SIS comes from the prospect's link to an account.
  - Invited comes from a record for the current email.
  - Not invited otherwise.
- **Removed**: the prospect page's Invite to platform, with Invite as admin (R12). The agents gain
  no invitation, and `mark_enrolled` says a person invites (R13).

Planning and its analysis found three gaps, now in the spec's Waiting section (sis-26 is retired
with them):

- **A row's own SIS status, and a SIS filter**: the deal list can't filter by the prospect's link
  or by a key's absence.
- **Open in the SIS at the student's own record**: no username can be found from a user id. The
  SIS opens its Students page to admins only, so only an admin sees the link (R7).
- **Whether the invitation is emailed**: the platform emails it only when its notification
  settings send invitations, which recruit can't read exactly, so no copy says an email went (R2).

The maintainer answers two things in T002, and no default stands:

- the new words (contract `surfaces.md`), still open, needed before the hand-over;
- the journey's leftovers, a constitution IV deviation (Complexity Tracking), accepted on
  2026-12-10.

## Technical Context

**Language/Version**: TypeScript on Node ≥ 22, pnpm (feature 001's).

**Primary Dependencies**: `@iblai/iblai-js` 3.12.0 as pinned in the working tree, unchanged. The
SDK Spinner and RBAC map are already in use, and no SDK component is added. Next 16.4.5. The
`lib/crm/api.ts` endpoints are unchanged (R18). No new dependency.

**Storage**: one deal metadata key on the platform, `sis_invitation` (data-model). Nothing goes in
the browser's storage (constitution IV).

**Testing**:

- Vitest at ≥ 95 % lines for `lib/recruit/sis.ts` and the other `lib/` files changed.
- Playwright journey `sis` (a new prefix) on a throwaway platform, with axe on every page. Students'
  accounts are made by SCIM and addresses are at example.com (R17).
- The `app`, `pro`, `set`, `mem`, `cos` and community-sample journeys run again.

**Target Platform**: the web app and its Tauri shells (no shell-specific code).

**Project Type**: Next.js web app (feature 001's layout).

**Performance Goals**:

- One invitation from the application: two presses, under 30 s (SC-001).
- 100 students with every outcome reported: under five minutes (SC-002; R10 estimates about two).
  It is estimated from sis-19's time per student, since a real run of 100 would leave 100
  invitations that can't be withdrawn.

**Constraints**:

- English only.
- No new route, server code or endpoint.
- The platform's lists and filters only.
- Files another session holds uncommitted (R18) are edited only after that work lands.

**Scale/Scope**:

- Thirteen source files changed, five added and one deleted, plus a new fixture, a new journey and
  two new unit tests.
- 36 checkpoints: sis-01 to sis-37, without sis-26.
- Feature 001: nine checkpoints changed and four removed, and app-43's test unchecks the box.

## Constitution Check

*Gate before Phase 0 and again after Phase 1.* Constitution 3.1.0 (the working tree's).

| Principle | Check | Result |
| --- | --- | --- |
| I. Looks and behaves like the OS | The status is one more item in the record's muted line. Invite to the SIS is an outline button beside Reopen. The table's column uses muted text, and the checkbox is the old invite's. While a status or a class is read, a dialog's body holds the Spinner at a fixed height, as the merge dialog's list does, so it doesn't jump when the reads land. No accent. | Pass |
| I. Workarounds only while a fix is open | The table's record-only column and Open in the SIS at the Students page are each listed under Waiting with what they need. | Pass |
| II. Existing endpoints, one server | The CRM person invite, the deal metadata merge, the deal list and the person read, all in production 6.16.1. No route, server code or proxy is added. | Pass |
| II. Lists use the platform's filters | The column reads its own rows. The SIS filter waits rather than being emulated. A bulk run reads only the students the user selected, by id: a read per chosen record, not a list (R10). | Pass |
| II. Community platform's sample | Every read added has a sample answer (R15). Each press opens the upgrade before any read or write. | Pass |
| III. Fail loudly | Nothing reads as sent before the platform answers (FR-A04), and no copy says the platform emailed it: the email depends on a notification setting recruit can't read exactly, so nothing relies on it (R2). A refused invitation after enrolling says so, and so do a sent one left unrecorded (sis-34) and a failed status or bulk read (sis-35, sis-36). The bulk summary lists every student not invited. The box that would end in a refusal is gated, and so is the prospect page's records read for someone who can't list applications, removing both known triggers (sis-33, sis-37). | Pass |
| IV. Records private; the gate mirrors | The platform decides who invites (`Ibl.CRM/Invite/action`), and the box mirrors `can_crm_invite`. The prospect page reads the records only under `can_view_crm_deals` (R12). Open in the SIS shows only to an admin, as the SIS opens its Students page (R7). Admin or staff is never sent. No student data leaves the platform's records. | Pass |
| IV. Journey records swept | CRM records are swept as always, and the sweep's list already holds the prospects a join retires. Invitations can't be removed, and the students' accounts stay. | **Deviation**, justified under Complexity Tracking; accepted by the maintainer on 2026-12-10 (T002) |
| V. English, one vocabulary | Every string is a catalog key (`surfaces.md`). "SIS", "Invite to the SIS", "In the SIS" and the About copy are proposals. | Pass, pending the maintainer's words in T002, before the hand-over |
| VI. Done end to end | Gates, `pnpm e2e:coverage --complete` among them, then the `sis` journey and the changed journeys on a throwaway platform. The registry reads every spec's checkpoints (R16). | Pass |
| VII. Staff in charge | No tool sends an invitation, and `mark_enrolled` says none went (sis-31). Every invitation is a person's press. The invitation is an account invitation, not outreach (spec Assumptions): the school's quiet hours don't hold it back, and Do not contact stops it, as an opt-out stops outreach (sis-10). | Pass |
| Workflow: plans name endpoints and sample answers | below | Pass |

**Endpoints used** (all in production at Release 6.16.1, all through `lib/crm/api.ts` as it
stands):

- `POST /api/crm/persons/{id}/invite/`
- `PATCH /api/crm/deals/{id}/metadata/`
- `GET /api/crm/persons/{id}/`
- `GET /api/crm/deals/`, with `person`, `status`, `metadata__has_key` and the table's own parameters
- the enroll moves feature 001 already makes: `POST /api/crm/deals/{id}/won/`, the stage move, and
  `PATCH /api/crm/persons/{id}/`
- the RBAC map the SDK already loads

Journeys only:

- SCIM `POST /api/orgs/<org>/scim/v2/Users`
- `POST` and `DELETE /api/core/platform/api-tokens/`
- `GET /api/core/platform/users/`

**Sample answers added**: records and linked prospects in the sample's data (R15).
`lib/recruit/sample/respond.ts` already answers each read.

**Re-check after Phase 1**: unchanged. The design adds one metadata key, a pure module, three hooks
and three components, all in the browser. The deviation stands as recorded.

**Re-check after the analysis** (2026-12-10): the copy no longer says an email went, Open in the
SIS mirrors the SIS's gate, the prospect page's records read mirrors `can_view_crm_deals`, and the
quiet-hours reading is recorded under VII. Four checkpoints joined (sis-34 to sis-37). The
maintainer accepted the deviation as recorded on 2026-12-10.

## Project Structure

### Documentation (this feature)

```text
specs/003-admit-to-sis/
├── plan.md
├── research.md
├── data-model.md
├── quickstart.md
├── contracts/
│   ├── sis-invitation.md
│   └── surfaces.md
├── checklists/requirements.md
└── tasks.md                      # /speckit-tasks
```

### Source Code (repository root)

```text
lib/recruit/
├── sis.ts                        # new, pure: record, status, block, permission mirror, outcome, addresses, bulk plan
└── use-sis.ts                    # new: useSisStatus, useInviteToSis, useBulkSisInvite
lib/iblai/config.ts               # sisUrl() from NEXT_PUBLIC_SIS_URL, no default
lib/mcp/tools.ts                  # mark_enrolled says no invitation went, and who invites
lib/recruit/sample/data.ts        # enrolled applications in each SIS status
components/recruit/sis/
├── sis-status.tsx                # new: the status item and Open in the SIS
├── sis-invite-button.tsx         # new: Invite to the SIS, its confirmation and outcome
└── sis-bulk-dialog.tsx           # new: reading, counts, progress, summary
components/crm/confirm-dialog.tsx # a children slot; confirmDisabled
components/crm/deals/
├── stage-moves.tsx               # the enroll box or who invites; the withdraw and reopen notes; invite after enrolling
├── lost-dialog.tsx               # a note slot; confirmDisabled
└── deals-table.tsx               # optional SIS column and row selection
components/crm/people/
├── person-invite-dialog.tsx      # deleted
└── person-link-user-dialog.tsx   # reads prospects.link.alreadyLinked
app/(app)/platform/[tenantKey]/
├── applications/page.tsx         # selection, Select all that match, the toolbar's Invite to the SIS
├── applications/[id]/page.tsx    # the status and Invite to the SIS
└── prospects/[id]/page.tsx       # Invite to platform removed; the status in the header
messages/en.json, .env.example
e2e/scripts/check-journey-coverage.mjs   # every spec's checkpoints (002's T003, if not landed); --complete per started spec
__tests__/journey-coverage.test.ts       # new
e2e/fixtures/sis.ts               # new: SCIM accounts, the link poll, the platform's users
e2e/journeys/sis.journey.spec.ts  # new
e2e/journeys/{app,pro,set,mem}.journey.spec.ts, e2e/coverage.json
__tests__/lib/recruit/sis.test.ts # new; with __tests__/config.test.ts, __tests__/mcp.test.ts and the sample's tests
specs/001-bootstrap-recruit/spec.md   # the rows "Changes to feature 001" lists, once its session's edits land
```

**Structure Decision**: feature 001's single Next.js app.

- The rule sits in one pure module beside recruit's others in `lib/recruit/`.
- The components sit in `components/recruit/sis/`, beside the other recruit-only surfaces.
- The CRM components this feature extends (`stage-moves`, `deals-table` and the two dialogs) get
  optional slots and props, so every other caller is unchanged. The Link to user dialog changes
  only the key it reads.

## Complexity Tracking

| Deviation | Why needed | Simpler alternative rejected because |
| --- | --- | --- |
| Constitution IV, "every record a journey creates is … swept after the run". The `sis` journey leaves on the throwaway platform its invitations (to `e2e-sis-…@example.com`, about fifteen a run) and the two accounts made for sis-06 and sis-07, which stay members. | An invitation can't be withdrawn: its DELETE is a stub (`smooth show ae14692d`; spec Waiting row). A join, which SC-005 requires, can only be proven by a real account. | Skipping the join would leave SC-005 and sis-06 unproven. Consuming every invitation by making its account would leave about fifteen members a run, each listed by the SIS as a student: more visible than a waiting invitation to an address nobody receives. A throwaway platform kept for `sis` alone was the third choice. The maintainer kept the invitations and the two accounts on 2026-12-10 (T002). |
