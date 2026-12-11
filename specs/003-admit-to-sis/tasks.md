---
description: "Task list for 003-admit-to-sis: invite an enrolled student into the SIS from the application or the enroll confirmation, invite a class from the table, and follow each student's status"
---

# Tasks: Admit students into the SIS

**Input**: design documents in `specs/003-admit-to-sis/`: plan.md, spec.md, research.md,
data-model.md, contracts/, quickstart.md

**Tests**: required (constitution VI, FR-X02). Each story writes its journey tests (`sis-NN`) and
its unit tests before its code, and they fail first. `lib/recruit/sis.ts`, `lib/iblai/config.ts`,
`lib/mcp/tools.ts` and `lib/recruit/sample/data.ts` stay at ≥ 95 % of lines; the hooks, components
and pages are proven by the journeys.

**Conventions**: feature 001's (its tasks.md, "Conventions for every task"), and:

- One test per checkpoint id, titled `sis-NN: …`, registered in `e2e/coverage.json` in the same
  change. sis-26 is retired (R16): no test, entry or task names it.
- A test that sends a real invitation uses an `e2e-sis-<run>-<n>@example.com` address. A test that
  needs only a refusal routes the platform's answer with `page.route` (quickstart §3).
- A change to a feature 001 checkpoint edits its test, its registry entry and its scenario in
  `specs/001-bootstrap-recruit/spec.md` in one change; a changed scenario's tag gains `, changed`,
  as 001's own do.
- **(open: words)** marks a task that drafts its keys from contracts/surfaces.md's proposed words,
  and **(open: leftovers)** one that follows the maintainer's choice in plan.md's Complexity
  Tracking. Neither has a default: a new word is the maintainer's call (constitution V), and the
  plan leaves the deviation to the maintainer. T002 answers both, before the tasks Dependencies
  names.

## Format: `[ID] [P?] [Story] Description`

- **[P]**: can run in parallel (different files, no dependency on an unfinished task)
- **[Story]**: US1–US3 from spec.md

---

## Phase 1: Setup

- [X] T001 Confirm the other session's work is committed: `git status --short` lists nothing but untracked feature folders under `specs/`. This feature edits that session's files (research R18) and builds on others it holds (`e2e/fixtures/agents.ts`, `crm.ts`, `test.ts`, the untracked `e2e/fixtures/sign-in.ts`, `lib/crm/api.ts`). Confirm `package.json` pins `@iblai/iblai-js` at exactly `3.12.0`. Stop if either is false
- [X] T002 (maintainer) Confirm or change the words of contracts/surfaces.md (FR-X01), and choose the journey's leftovers (plan, Complexity Tracking): leave each run's invitations and its two accounts (proposed), make an account for every invitation, or keep a throwaway platform for `sis` alone. Record both answers under this task. The words change T014, T031 and T036 and the journey tests that read them; the leftovers change T009, T011 and T039
  - Leftovers (the maintainer, 2026-12-10): each run leaves its invitations and the two accounts sis-06 and sis-07 make. T009, T011 and T039 follow that.
  - Words (the maintainer, 2026-12-11): they stand as contracts/surfaces.md proposes them ("go", asked whether they stand). Checked key by key, the catalog holds every one; three lines format their numbers (`{count, number}`), which changes no word.

---

## Phase 2: Foundational (blocks every story)

**Purpose**: the pure rule, the SIS's address, the shared reads and the invitation, the sample's
answers, and a registered journey with its fixture. Nothing visible changes yet.

- [X] T003 [P] In `e2e/scripts/check-journey-coverage.mjs` (R16, FR-X02): carry feature 002's T003 unless it has landed (`rg -n '^const SPEC' e2e/scripts/check-journey-coverage.mjs` still names only feature 001's spec): read checkpoint ids from every `specs/*/spec.md` (ids unique across specs, each error naming its spec file) and keep the route inventory from `specs/001-bootstrap-recruit/spec.md`. Landed or not, make `--complete` hold rule 5 only for a spec with at least one registered id, printing each spec it skips with its count. Test both in a new `__tests__/journey-coverage.test.ts` importing the script's `readSpec` and `check` (nothing imports it today): ids across specs, a duplicate across specs, a spec not started skipped and named, and a half-done one failing `--complete`. When this task carries 002's T003, mark that one done in `specs/002-platform-switch-and-credits/tasks.md` with "carried by 003's T003"
- [X] T004 [P] Write `__tests__/lib/recruit/sis.test.ts` for every function of contracts/sis-invitation.md but `planBulk`: a case per rule T005 cites, both sides of each branch, and `inviteOutcome` for 409, 422, 403, another status and none
- [X] T005 Implement `lib/recruit/sis.ts` to pass T004 (contracts/sis-invitation.md, `planBulk` excepted): `readSisRecord` and `sisRecordPatch` (data-model.md Invitation record.`email`, `sent_at`, `sent_by`, `sent_by_name`), `sisStatus` (data-model.md SIS status.Status and its "newest" rule), `sisBlock` (data-model.md Block reason.Reason), `canInvite` (data-model.md Permission to invite.`canInvite`, reading the map as `canCountNeedsYou` does in `lib/recruit/needs-you-query.ts`; `undefined` when `permissions` is and the user isn't an admin) and `canListApplications` (data-model.md Permission to list applications.`canListApplications`, the same with `can_view_crm_deals`), `inviteOutcome` (data-model.md Invite outcome.Outcome, through `errorStatus` from `lib/crm/api.ts`), `sisRedirect` and `sisStudentsUrl` (data-model.md SIS address.`sisRedirect`, `sisStudentsUrl`); `pnpm test:coverage` holds the file at ≥ 95 %
  - Changed in implementing (2026-12-10): the SDK's store starts the RBAC map as `{}`, never `undefined`, so the rule "`undefined` when `permissions` is" never held. `canInvite` and `canListApplications` read a missing `/platforms/<key>/` entry as `undefined`, as `settingsAccess` does (contract and data model updated).
- [X] T006 [P] Add `sisUrl()` to `lib/iblai/config.ts` (data-model.md SIS address.`config.sisUrl()`): `NEXT_PUBLIC_SIS_URL` in the literal env map beside `NEXT_PUBLIC_OS_URL`, read with no default; test it unset, set, and with trailing slashes in `__tests__/config.test.ts`, adding the key to its list of variables; add `# NEXT_PUBLIC_SIS_URL=https://sis.iblai.me` beside `NEXT_PUBLIC_OS_URL` in `.env.example` (R7)
- [X] T007 Add `lib/recruit/use-sis.ts` with `useSisStatus(personId?, { enrolled? })` and `useInviteToSis()` per contracts/sis-invitation.md: the person; the student's records (every page) and, with `enrolled`, the prospect page's enrolled application, both only while data-model.md Permission to list applications.`canListApplications` holds (from `selectRbacPermissions` and `useSession().isAdmin`); each skipped while `personId` is undefined; `status` undefined while loading, after a failed read, and when the records aren't read and the prospect isn't linked (sis-35, sis-37); the invitation through `useInvitePersonMutation` with `{ redirect_to }` only when `sisRedirect(config.sisUrl(), tenantKey)` gives one, never `is_admin`, `is_staff` or `enrollment_config` (FR-A02); after `sent` and `waiting`, `sisRecordPatch` through `usePatchMetadataMutation` on each of `deals` in order (data-model.md Invitation record.`email`, `sent_at`, `sent_by`, `sent_by_name`, the last two from `useSession()`'s `userId` and `displayName`), a failed write keeping the outcome and setting `unrecorded` (sis-34); no request in sample mode and no toast (depends on T005, T006)
  - `sis.failed` went into `messages/en.json` with this task, because the hook reads it and `pnpm copy:check` refuses a key the catalog lacks; T014 adds the rest of US1's keys.
- [X] T008 [P] Add research R15's enrolled applications to `lib/recruit/sample/data.ts` (one with a record whose data-model.md Invitation record.`sent_at` is set; one whose prospect is linked, `platform_user` set and `active: false`; one with neither), and test in `__tests__/lib/recruit/sample/reads.test.ts` that the sample answers the person by id, `?person=&metadata__has_key=sis_invitation` and `?person=&status=won` with them; `__tests__/sample.test.ts` and the `smp` journey's counts still hold, or change with the reason given (constitution II, FR-A14)
  - Done with five students, not three (2026-12-10). The visitor owns a quarter of the active prospects (sample.test, smp-13), and the one who joined is retired, so four more had to be active. They are the sample's alone, so `pnpm seed:demo` is unchanged: invited with a date, invited while waiting, not invited, not invited with a record for an old address, and joined. The counts moved from 12 to 17 prospects in `sample.test.ts`, `respond.test.ts`, `respond-funnel.test.ts` and fun-18's test; smp's counts are read from the sample and hold.
- [X] T009 [P] Add `e2e/fixtures/sis.ts` (R17): an `E2E` prospect with an application closed as enrolled, made through `crmOf`'s `call` (an `e2e-sis-<stamp()>-<n>@example.com` email unless none is asked for; Do not contact on request); an invitation sent first through the platform, for sis-05; a student's account made by SCIM as `e2e/create-accounts.mjs` makes one, authorised by a key minted as `mintKey`'s owner path mints it (`POST /api/core/platform/api-tokens/` without a policy) and dropped after, never passing `platform_orgs`; a poll of the prospect until `platform_user` is set, 90 s at most; the platform's users read as the admin. Create `e2e/journeys/sis.journey.spec.ts` with `sweep(browser)` before and after, as `app.journey.spec.ts` does, and no tests yet; register it in `e2e/coverage.json` with routes `/platform/[tenantKey]/applications`, `/platform/[tenantKey]/applications/[id]`, `/platform/[tenantKey]/prospects/[id]` and `/api/mcp/[tenantKey]` and no checkpoints; `pnpm e2e:coverage` passes **(open: leftovers)**
  - The fixture's `sisPlatform(admin, key).user(email)` returns the platform's row as it comes: T011 asserts `is_admin` and `is_staff` are present and false, since a missing field would also read as false.

**Checkpoint**: the gates of quickstart §2 pass; every journey passes unchanged.

---

## Phase 3: User Story 1 — Invite a committed student from their application (P1) 🎯 MVP

**Goal**: a CRM Manager or an admin invites one enrolled student from the application or from the
enroll confirmation. The application shows who invited them, when, and that they joined. The
prospect page's Invite to platform is gone, and no agent invites. **Independent test**: spec US1's,
through sis-01 to sis-16 and sis-31 to sis-35.

### Tests for User Story 1

- [X] T010 [P] [US1] Journey tests sis-01 to sis-05 and sis-09 to sis-13 in `e2e/journeys/sis.journey.spec.ts`, registered, as `pageAs("manager")` on T009's applications: the button and its hint (sis-01); the confirmation's words (sis-02); "Invited <email> to the SIS" and the record with who and when, the two presses under 30 s (sis-03, SC-001); a 400 with a message routed, then one without, and nothing reading Invited (sis-04); an invitation T009 sent first reading "already waiting" with no date (sis-05); no primary email, then Do not contact, disabling the button with each reason (sis-09, sis-10); an open and a withdrawn application offering none (sis-11); `pageAs("member")` refused with the permission message (sis-12); `pageAs("admin")` in Admin mode offered no admin or staff choice, the request body holding neither (sis-13)
  - Ran 2026-12-11 on the build T039 names (Chrome headless, one worker), after the maintainer's sign-in by hand: 29 of the 36 checkpoints passed first (14.7 min). sis-01 and sis-19 failed on the browser's `net::ERR_NETWORK_CHANGED`. sis-05, sis-15, sis-22, sis-34 and sis-35 failed on the tests' own errors, now fixed: a 409's record is `{ email }` alone, there was no default funnel to count, and axe read a toast fading out. The seven then passed (2.7 min).
- [X] T011 [US1] Journey tests sis-06 to sis-08 in `e2e/journeys/sis.journey.spec.ts`, registered: invite, then make the account with T009's fixture; the prospect is linked within 90 s, and the application reads In the SIS with no invitation and no Open in the SIS for the CRM Manager, while `pageAs("admin")` sees Open in the SIS at `<NEXT_PUBLIC_SIS_URL>/platform/<key>/students` and the platform's users list the student with neither `is_admin` nor `is_staff` (sis-06, SC-005); an account made first, then the invitation, joining at once (sis-07); a prospect already linked, on a second enrolled application, reading In the SIS with no invitation offered (sis-08) **(open: leftovers)**
  - Passed on their first run (2026-12-11, as T010's). sis-06 proved R17: an account made by SCIM took its waiting invitation, and the prospect was linked within 90 s.
- [X] T012 [US1] Journey tests sis-15, sis-33, sis-16, sis-34 and sis-35 in `e2e/journeys/sis.journey.spec.ts`, registered: the enroll confirmation from Mark enrolled, the stepper's Enrolled stage and a card dropped on Enrolled shows the Spinner with Confirm disabled and Cancel enabled until its reads are in, then the box checked; confirmed once for real from Mark enrolled, enrolling then inviting, and cancelled from the others; a routed refusal reading "Marked enrolled, but the invitation wasn’t sent: <reason>" with Invite to the SIS left on the application (sis-15); as `pageAs("member")` the who-invites line and no box, and for a student without an email or marked Do not contact their reason (sis-33); withdraw and reopen of an Invited student's application and of one In the SIS, each confirmation carrying its note (sis-16); the record write routed to fail, from the button and from the enroll confirmation, reading `sis.unrecorded` where they acted, the application reading Not invited, and a second press meeting "already waiting" and recording it (sis-34); the records read routed to fail, the application showing `sis.statusFailed` and no Invite to the SIS, and the enroll confirmation showing it in the box's place and still enrolling, with no request to `/invite/` (sis-35)
  - Only the board's drop shows the Spinner: the record page has read the student's status before Mark enrolled or the stepper can be pressed, and the dialog shares that read.
  - Ran 2026-12-11, as T010's. sis-15, sis-34 and sis-35 passed once their test errors were fixed. sis-35 now waits for its "Application marked enrolled" toast to leave, because the closing audit landed on the toast's own exit (sonner's 4 s) and read it mid-fade.
- [X] T013 [US1] Journey tests sis-14, sis-31 and sis-32 in `e2e/journeys/sis.journey.spec.ts`, registered: on the community platform (`pageAs("community")`) a press of Invite to the SIS opens the upgrade dialog and no request reaches `/invite/`, counted as smp-08 counts (sis-14, SC-006); `tools.call(key, "mark_enrolled", …)` as cos-05 calls its tools, answering its `sis` line, with no tool offering an invitation (sis-31); a prospect's page with no Invite to platform and no Invite as admin, in User and in Admin mode (sis-32)

### Implementation for User Story 1

- [X] T014 [P] [US1] Add US1's keys to `messages/en.json` from contracts/surfaces.md: `sis.status.*`, `sis.open`, `sis.statusFailed`, `sis.invite`, `sis.inviteHint`, `sis.blocked.*`, `sis.confirm.*`, `sis.sent`, `sis.waiting`, `sis.unrecorded`, `sis.alreadyIn`, `sis.failed`, `sis.enroll.*` and `sis.stays.*`, and change `settings.about.crmRoles.manager.mandate` and `….inviter.mandate` (R14); `pnpm copy:check` **(open: words)**
  - Drafted from the proposals in contracts/surfaces.md (2026-12-10), which T002 confirmed unchanged on 2026-12-11.
- [X] T015 [P] [US1] Give `ConfirmDialog` an optional `children` slot between its header and footer in `components/crm/confirm-dialog.tsx`, and `LostDialog` an optional `note` under its description in `components/crm/deals/lost-dialog.tsx`; give both an optional `confirmDisabled` that disables Confirm alone, since their `loading` disables Cancel too; each prop with a one-line doc; every other caller unchanged (R8, R9)
- [X] T016 [P] [US1] Add `components/recruit/sis/sis-status.tsx`: the status item of contracts/surfaces.md ("Application record", Status) from `useSisStatus` (data-model.md SIS status.Status, `stale` as `sis.status.invitedAs`; data-model.md Invitation record.`sent_at` and `sent_by_name` in the Invited line, dated as the record's other dates are), and Open in the SIS as a link styled like the muted line's prospect link, opening `sisStudentsUrl(config.sisUrl(), tenantKey)` in a new tab, absent without an address and for anyone but an admin (`useSession().isAdmin`, the SIS's own gate, R7) (data-model.md SIS address.`sisStudentsUrl`); `sis.statusFailed` when the read failed, and nothing when `status` is undefined after the reads (sis-35, sis-37)
- [X] T017 [P] [US1] Add `components/recruit/sis/sis-invite-button.tsx`: Invite to the SIS as an outline small button with the `sis.inviteHint` tooltip, disabled with its reason for data-model.md Block reason.Reason `no-email` and `do-not-contact`; in sample mode a press opens the upgrade and reads nothing (`dispatch(setOpenPricingModal(true))` as `components/recruit/chief-of-staff/setup-card.tsx` does, or feature 002's `openHouseUpgrade` once its T021 has landed); otherwise the `ConfirmDialog`, with no admin or staff choice in any mode, then `useInviteToSis().invite({ person, deals: [deal.id] })` and its outcome where they acted, by data-model.md Invite outcome.Outcome: `crm.forbidden` for `forbidden`, the status read again for `in-sis`, `apiErrorMessage(err, …)` for `failed` (FR-A04), and `sis.unrecorded` in place of `sis.sent` or `sis.waiting` when `unrecorded` is set (sis-34)
- [X] T018 [US1] On the application record, `app/(app)/platform/[tenantKey]/applications/[id]/page.tsx`: the status item (T016) in the header's muted line on an enrolled application, and on the student's other applications once Invited or In the SIS (FR-A06); Invite to the SIS (T017) beside Reopen when the status is read and data-model.md Block reason.Reason is none, `no-email` or `do-not-contact`, never while it loads or after it failed; the page's Spinner waiting for the status as it waits for the record; `sis.statusFailed` in the item's place when the read fails (sis-35) (depends on T016, T017)
- [X] T019 [US1] In `useStageMoves`, `components/crm/deals/stage-moves.tsx`, per contracts/sis-invitation.md ("The enroll confirmation"): for an `enroll` or `won` ask, read `useSisStatus(deal.person)` and `canInvite` (data-model.md Permission to invite.`canInvite`, from `selectRbacPermissions` as `components/crm/app-sidebar.tsx` reads it and `usePermissionsLoaded` as `app/(app)/platform/[tenantKey]/settings/page.tsx` reads it); until both are in, hold the Spinner in a fixed-height body, as `components/crm/people/person-merge-dialog.tsx`'s `min-h-40` list does, with `confirmDisabled` set and Cancel enabled; take the block from `sisBlock({ status: "won" }, person, status)`, the application as the move leaves it (data-model.md Block reason.Reason); then the checked box, the who-invites line, the block reason or nothing, in `ConfirmDialog`'s `children`; on Confirm run the move, then `enrollProspect`, then, when checked, the invitation and its toast, a refusal reading `sis.enroll.notSent` and a send left unrecorded `sis.unrecorded` (sis-34); reset the box on each open; a failed read shows `sis.statusFailed` in the box's place, Confirm enabled, and Mark enrolled still works with no invitation (sis-35). For `lost` and `reopen` asks, the same read, the same Spinner rule and the `sis.stays.*` note, through `LostDialog`'s `note` and `confirmDisabled` and `ConfirmDialog`'s `children` and `confirmDisabled` (R8, R9, FR-A01, FR-A12, FR-A13; depends on T015)
- [X] T020 [US1] Remove Invite to platform from `app/(app)/platform/[tenantKey]/prospects/[id]/page.tsx` (its button, tooltip and `PersonInviteDialog`), delete `components/crm/people/person-invite-dialog.tsx`; move `prospects.invite.alreadyLinked` to `prospects.link.alreadyLinked` and point `components/crm/people/person-link-user-dialog.tsx` at it (its `ti` reads `prospects.invite` at line 35 for line 55's refusal), then delete `prospects.invite.*`, `prospects.record.invite`, `prospects.record.inviteHint` and `prospects.record.inviteBlocked`, and `prospects.record.needsEmail` and `prospects.record.alreadyLinked`, which only `inviteBlocked`'s rule reads, from `messages/en.json`; `rg -n "PersonInviteDialog|person-invite-dialog|prospects\.invite" app components lib` then finds nothing, `rg -n useInvitePersonMutation lib/recruit/use-sis.ts` finds T007's use, `pnpm copy:check` passes, and pro-37's test (Link to user) still passes (R12, FR-A11; after T014)
- [X] T021 [P] [US1] In `lib/mcp/tools.ts`, end `mark_enrolled`'s description with contracts/surfaces.md's "Agents" sentence and add its `sis` line ("No invitation sent: …") to the result, whatever the student's status; test both in `__tests__/mcp.test.ts`; no tool gains an invitation, and `update_application` keeps `additionalProperties: false` (R13, FR-A15)
- [X] T022 [US1] Change feature 001's journeys and registry for this story (spec "Changes to feature 001"): app-08, app-31, app-34 and app-43 assert the box where it shows and uncheck it before confirming, so they send no invitation; pro-33 to pro-36's tests leave `e2e/journeys/pro.journey.spec.ts` and their entries leave `e2e/coverage.json`; mem-12's and set-24's tests and descriptions follow the new role words where they assert them (in `e2e/journeys/app.journey.spec.ts`, `mem.journey.spec.ts`, `set.journey.spec.ts`)
  - The box shows only for a student with a primary email, so the prospects these four tests enroll gained an `example.com` address of the run. pro-44's test lost its `Invite to platform` line too, which T020's removal broke and this task didn't name; app-08's, app-31's and app-34's titles and registry entries name the offer.
- [X] T023 [US1] Edit `specs/001-bootstrap-recruit/spec.md` in the same change as T019, T020 and T022: app-08, app-31, app-34, app-33, app-35, mem-12 and set-24 take the "After this feature" column, their tags gaining `, changed`; remove the scenarios pro-33 to pro-36 and retire FR-033, naming the four ids once there as retired by feature 003 (FR-A11, sis-32); FR-091's role lines follow T014; drop the prospect page's invitation from US3's summary ("invite them to the platform") and Independent Test ("invite it"), and the "Invite as admin" clause from the "Roles are mirrored" bullet under "Changes from the first recruit" (spec, below "Changes to feature 001"); `pnpm e2e:coverage` passes
  - pro-37 onward keep their numbers, so the list skips 33 to 36 as the ids do; 001 has 727 checkpoints, all registered.

**Checkpoint**: sis-01 to sis-16 and sis-31 to sis-35 pass; the `app`, `pro`, `mem`, `set` and
`cos` journeys pass; the gates pass.

---

## Phase 4: User Story 2 — Invite a whole class at once (P2)

**Goal**: select enrolled applications in the table, confirm the counts by reason, and invite one
student at a time with progress and a summary, nobody twice. **Independent test**: spec US2's
twelve applications, through sis-17 to sis-24 and sis-36.

### Tests for User Story 2

- [X] T024 [P] [US2] Extend `__tests__/lib/recruit/sis.test.ts` for `planBulk`: one entry per student however many of their applications are selected; a student planned on their selected enrolled applications alone; a student with only open or withdrawn ones skipped as `not-enrolled`; each other skip by its reason; the counts; and the spec's twelve applications giving 8 to invite and 3 skipped
- [X] T025 [P] [US2] Journey tests sis-17 to sis-24 and sis-36 in `e2e/journeys/sis.journey.spec.ts`, registered, as the CRM Manager on Status Enrolled: selecting a row, the page, and "Select all N that match" (sis-17); the twelve applications counted 8 and 3 by reason (sis-18); the progress and the summary, recording the time per student for SC-002 (sis-19); one refusal routed (sis-20); one invitation for the student selected twice (sis-21); Stop mid-run, one student's record write routed to fail before it, then a second run inviting only the rest and recording that student as already waiting, and a third inviting nobody (sis-22); `pageAs("member")` stopping at the first refusal with the permission message (sis-23); the community platform's press opening the upgrade with no request to `/invite/` (sis-24); the students' records read routed to fail, the dialog showing `sis.bulk.readFailed` with no request to `/invite/` (sis-36)
  - Ran 2026-12-11, as T010's. sis-19 (the network) and sis-22 (a test error) passed on the rerun. sis-19 measured 936 ms a student and 856 ms a round of reads, which estimates 100 students at about 115 s (SC-002).
  - Written and registered (2026-12-11), as T010's. "Select all" is reached with the table's own query rewritten to three a page (`pageAt`), so seven applications span pages without fifty-one: the platform still pages them. A run sends in the table's order, so sis-22 and sis-23 read that order rather than assume it.

### Implementation for User Story 2

- [X] T026 [US2] Implement `planBulk` in `lib/recruit/sis.ts` to pass T024 (data-model.md Bulk plan.`invite`, `skipped`, `counts`; Block reason.Reason for each skip); the file stays at ≥ 95 %
  - A student neither the read nor the row names is named by their id.
- [X] T027 [US2] Add `useBulkSisInvite()` to `lib/recruit/use-sis.ts` per contracts/sis-invitation.md, through data-model.md Bulk run's states: read the students four at a time (`dispatch(crmApi.endpoints.getPerson.initiate(id))` and their records), plan with `planBulk`, then send one student at a time through `useInviteToSis().invite`, each record written before the next; by data-model.md Invite outcome.Outcome, `waiting` is counted and listed, `forbidden` stops the run, any other refusal is listed and the run goes on, and a send left unrecorded is listed; a failed read ends in `failed` with its message before anything is sent (sis-36); `stop()` and leaving the page take effect after the student being sent (R10, FR-A07; depends on T026)
  - `stopAsked` tells the dialog that Stop was pressed while the student being sent finishes; a second Confirm press can't start a second run.
- [X] T028 [US2] Add `components/recruit/sis/sis-bulk-dialog.tsx`: a `Dialog`, as the withdraw reason's, through data-model.md Bulk run's states: the Spinner while reading, in a fixed-height body as T019's; `sis.bulk.readFailed` when a read fails (sis-36); the counts by reason with Confirm and Cancel, the progress with Stop, and the summary listing every student not invited with their reason (contracts/surfaces.md, "Bulk dialog"; depends on T027)
  - Its Close is `shell.close`, the corner button's word, rather than a new key.
- [X] T029 [P] [US2] Give `DealsTable` (`components/crm/deals/deals-table.tsx`) an optional selection column: a checkbox for the page in the header and one per row, each with an accessible name, shown only when its new props are passed; every other caller unchanged (R11)
  - The table's outer columns now start and end on the page's gutter (`md:pl-6`, `md:pr-6`), as the toolbar and the pagination do, so the new first column lines up with the search box, as T040 measured.
- [X] T030 [US2] On Applications, `app/(app)/platform/[tenantKey]/applications/page.tsx`, while Status is Enrolled or All statuses and the view is the table: keep the selection across pages and clear it when the funnel, status, filters or search change; offer `sis.bulk.selectAll` once the page's rows are all selected, reading the table's own query (`tableParams`, every page) for the matching applications' ids and prospects; close the toolbar with `sis.bulk.button` counting distinct students; in sample mode a press opens the upgrade as T017's does, otherwise the bulk dialog (R10; depends on T028, T029)
  - A new query resets the selection, so going back to the earlier query doesn't bring it back.
- [X] T031 [P] [US2] Add the `sis.bulk.*` keys to `messages/en.json` from contracts/surfaces.md; `pnpm copy:check` **(open: words)**
  - `bulk.reason.waiting`, `bulk.reason.notSent`, `bulk.reasonLine`, `bulk.left` and the table's two checkbox names (`applications.table.selectPage`, `selectRow`) had no row in contracts/surfaces.md and were added there as proposals (2026-12-11), which T002 confirmed with the rest.
- [X] T032 [US2] Change app-12 for the selection column: its test in `e2e/journeys/app.journey.spec.ts`, its entry in `e2e/coverage.json` and its scenario in `specs/001-bootstrap-recruit/spec.md`, in the same change as T030

**Checkpoint**: sis-17 to sis-24, sis-36 and the `app` journey pass; `lib/recruit/sis.ts` holds
≥ 95 %.

---

## Phase 5: User Story 3 — Follow who has joined (P2)

**Goal**: each application and prospect shows the student's status, the table marks who was
invited, and the sample shows every status. **Independent test**: spec US3's, through sis-25,
sis-27 to sis-30 and sis-37.

### Tests for User Story 3

- [X] T033 [P] [US3] Journey tests sis-25, sis-27 to sis-30 and sis-37 in `e2e/journeys/sis.journey.spec.ts`, registered: the SIS column showing "Invited · <date>" on dated records, "Invited" on sis-05's undated one, and nothing on the others, in the table's muted text, under Enrolled and All statuses and absent under Open and Withdrawn (sis-25); a prospect's page in each status, Not invited linking to the enrolled application, In the SIS in place of Inactive, with Open in the SIS for `pageAs("admin")` only, nothing for a prospect with neither (sis-27); an Invited student's prospect linked by Link to user to the CRM Manager's own account, whose email differs, as pro-37's test links the member's, reading In the SIS (sis-28); a changed primary email reading "Invited to the SIS as <old email>", with the button back (sis-29); the sample's applications in each status (sis-30); as `pageAs("inviter")`, a linked prospect reading In the SIS and an unlinked, invited one showing no status and no permission message for it, with no request for `metadata__has_key=sis_invitation` (sis-37)
  - Passed on their first run (2026-12-11, as T010's). sis-27 needs a build naming the SIS, as sis-06 does, and sis-30 reads the sample's five students (T008).

### Implementation for User Story 3

- [X] T034 [US3] Add the SIS column to `DealsTable` (`components/crm/deals/deals-table.tsx`), after Status: `sis.column`, each cell from its row's own `readSisRecord(metadata)` (data-model.md Invitation record.`sent_at` for the date, `sis.cell.invitedNoDate` without one), in the table's muted text, shown only when asked; no read per row and no SIS filter. Turn it on from `app/(app)/platform/[tenantKey]/applications/page.tsx` while Status is Enrolled or All statuses (R11, FR-A08; after T029 and T030, which edit the same files)
  - An application without a record shows an empty cell rather than the table's dash, since a row can't tell Not invited (R11).
- [X] T035 [US3] In the prospect page's header, `app/(app)/platform/[tenantKey]/prospects/[id]/page.tsx`, show `useSisStatus(id, { enrolled: true })` where the Inactive chip sits. A linked prospect shows In the SIS in place of Inactive, with Open in the SIS for an admin, while a prospect retired by a merge keeps Inactive. Invited shows its date. Not invited shows `sis.prospectNotInvited`, linking the enrolled application by its title. With neither, nothing shows. "Linked to platform user #N" stays. The page's Spinner waits for the status, and a failed read shows `sis.statusFailed` in its place. Someone without data-model.md Permission to list applications.`canListApplications` (a CRM Inviter, pro-45) reads neither the records nor the enrolled application: a linked prospect shows In the SIS from the person read, and any other shows nothing (R12, sis-27, sis-37; after T020)
  - The Spinner waits for the status on the first read only, so a later refetch doesn't blank the page; a merged prospect keeps Inactive because it isn't linked.
- [X] T036 [P] [US3] Add `sis.column`, `sis.cell.*` and `sis.prospectNotInvited` to `messages/en.json` from contracts/surfaces.md; `pnpm copy:check` **(open: words)**
- [X] T037 [US3] Change pro-21 (In the SIS in place of Inactive for a linked prospect) and app-12 (the SIS column): their tests in `e2e/journeys/pro.journey.spec.ts` and `e2e/journeys/app.journey.spec.ts`, their entries in `e2e/coverage.json` and their scenarios in `specs/001-bootstrap-recruit/spec.md`, in the same change as T034 and T035
  - pro-21's merged prospect is retired by `POST /persons/merge/`, as pro-38's test does; app-12 also checks Withdrawn keeps the plain columns.

**Checkpoint**: sis-25, sis-27 to sis-30 and sis-37 pass; the `pro` (pro-45 included) and `app`
journeys pass.

---

## Phase 6: Polish and cross-cutting

- [X] T038 Format (oxfmt) only the files this feature changed; then `pnpm typecheck`, `rtk proxy ./node_modules/.bin/oxlint --max-warnings 0`, `pnpm format:check`, `pnpm copy:check`, `pnpm test:coverage`, `pnpm e2e:coverage`, `pnpm e2e:coverage --complete` (every checkpoint of each started spec, and the 95 % reach floor, which no hook or CI run holds) and `pnpm build` (quickstart §2)
  - 2026-12-11, on the tree as it stands: 33 files formatted; typecheck, whole-repo oxlint, `format:check` and `copy:check` (1734 strings) pass; `test:coverage` 63 files, 810 tests, lines 99.53 % (`sis.ts` 100 %, `config.ts` 96.55 %, `tools.ts` 99.14 %); `e2e:coverage` and `--complete` pass with 003 at 36 of 36 and 001 at 727 of 727; `pnpm build` passes.
- [X] T039 Run quickstart §3 against the build that would ship, built with `NEXT_PUBLIC_SIS_URL=https://sis.iblai.me`: the `sis` journey, then `app`, `pro`, `set`, `mem`, `cos` and `smp`. SC-002 holds when sis-19's time per student, times 100, plus the reads, stays under five minutes; the hand-over says it is estimated that way, not measured on 100 students. Name the run (build, Chrome headless, counts) in the hand-over, and leave or clear the leftovers as T002 chose. The hand-over waits for T002's words: the catalog and the tests carry them, not the proposals **(open: words)** **(open: leftovers)**
  - Ran 2026-12-11 on `NEXT_PUBLIC_APP_URL=http://localhost:3000 NEXT_PUBLIC_SIS_URL=https://sis.iblai.me pnpm build`, headless Chrome, Playwright 1.65.1, one worker. `sis` passed 36 of 36: 29 at first, then 7 on a rerun (T010's note). The re-runs passed 30 of 30 in 7.2 min: app-08, app-12, app-31, app-33, app-34, app-35, app-43, pro-21, pro-37, pro-44, set-24, mem-12, cos-07 (`mark_enrolled`), fun-18 and all of `smp`.
  - SC-002 holds by estimate: sis-19's 936 ms a student and 856 ms a round of reads put 100 students at about 115 s. That is estimated, not measured on 100 students.
  - After T040's two fixes, on a fresh build, sis-01, sis-17, sis-18, sis-25, app-12, app-31, app-34, pro-21 and pro-37 passed. sis-17 and app-12 needed a second run after `net::ERR_NETWORK_CHANGED`.
  - Handed over 2026-12-11, T002's words standing: the catalog and the tests carry them. Every other checkpoint last ran on the build before T040's fixes, which differs only in the record header's `basis-64` and the checkbox's dash. The leftovers stay, as T002 chose.
- [X] T040 Run quickstart §4's touch test with `npx @playwright/cli@latest`, headless Chrome, one command at a time, as the CRM Manager; measure each edge it names with `getBoundingClientRect`, the selection column's and the toolbar's among them
  - Done 2026-12-11 on the build T039 names, at 1440 × 900 and 390 × 844, on an `E2E` funnel, prospect and application made for it (the next sweep removes them). The three steps ran with no console error, no refused request, no invitation sent and no sideways scroll.
  - Measured: Invite to the SIS shares the actions cluster's row (top 109, bottom 137, as Reopen and More actions, 8 px apart), and the cluster ends on the card's content edge (1395). The status item's top sits on the muted line's (151). The header's selection checkbox and every row's start on the search box (x 280 at 1440, 16 at 390). The toolbar's Invite to the SIS ends on New application's right edge and the toolbar's content edge (1416, and 374 at 390).
  - Two defects found and fixed. At 390 the record's title was squeezed to 11–48 px beside its actions; with `basis-64` the actions now wrap under the title. The select-page box drew a check when partly selected; it now draws a dash.
  - The table is wider than its pane at 1440 with the sidebar open (1304 px on Enrolled, 1195 px on Open, in a 1184 px pane), so "ends on the table's right edge" holds only where the table fits. The maintainer kept the scroll (2026-12-11).
- [ ] T041 (maintainer) Set `NEXT_PUBLIC_SIS_URL=https://sis.iblai.me` in the production deployment before the release (R7)
- [X] T042 Report what was verified for the knowledge base: whether sis-06's first run proved that an account made by SCIM takes its waiting invitation (R17), and the leftovers a run leaves. The session saves it with `smooth new -p recruit`; subagents don't write entries
  - Saved 2026-12-11 (`smooth show 78911cf2`). sis-06 proved R17 on its first run. Each run leaves its invitations and sis-06's and sis-07's accounts. The same entry holds the toast-exit audit race, the platform having no funnel after `app`, the header squeeze, the indeterminate checkbox and the table's width at 1440.

---

## Dependencies

- T001 before everything. T002's leftovers before T009, T011 and T039. T014, T031 and T036 may
  draft the proposed words before T002; T002's words come before T039, and every key and test
  they change follows them. No default stands in either.
- Phase 2 before every story: T004 → T005 → T007, and T006 → T007. T003 before any task that
  registers a `sis-NN` id (T010 to T013, T025, T033). T009 before every journey test.
- US1: T010 to T013 first, and failing. T015 → T019; T016 and T017 → T018; T014 → T020 (the same
  catalog). T022 and T023 land with T019 and T020.
- US2: T024 and T025 first, and failing. T024 → T026 → T027 → T028 → T030; T029 → T030; T032
  lands with T030.
- US3: T033 first, and failing. T034 follows T029 and T030, and T035 follows T020, because they
  edit the same files; by behaviour US3 needs only Phase 2. T037 lands with T034 and T035.
- T038 to T042 last.

## Parallel examples

- Phase 2: T003, T004, T006, T008 and T009 together; then T005; then T007.
- US1: T010, T014, T015, T016, T017 and T021 together; then T011 to T013 (one file); then T018,
  T019 and T020; then T022 and T023.
- US2: T024, T025, T029 and T031 together; then T026, T027 and T028; then T030 and T032.
- US3: T033 and T036 together; then T034 and T035; then T037.

## Implementation strategy

MVP = Phase 1, Phase 2 and US1: the hand-over itself. That means one student at a time, from the
application or the enroll confirmation, with the prospect page's old invitation gone. Until US3
lands, the prospect page shows no SIS status (sis-27, sis-37).

After the MVP:

1. US2: a class at once.
2. US3: the table's column, and the status on the prospect page.

Each phase ends with the gates passing and its journeys passing against the build that would
ship, with the run named.
