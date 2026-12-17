## Phase 10: User Story 3 - Keep every prospect on file (Priority: P1, slice 2) 🎯 MVP

**Goal**: prospects found, paged and named by the platform, with their recruitment fields,
consent, Do not contact, invites, links and merges.

**Independent Test**: spec US3: as a CRM User create, find, filter, edit, invite, link, merge and
delete prospects; as a Viewer see each write refused (journey `pro`).

### Tests for User Story 3

- [ ] T053 [US3] Write `e2e/journeys/pro.journey.spec.ts`: pro-01 to pro-46, registered; a found prospect for pro-26 to pro-28 is seeded through the platform with synthetic `found` metadata
- [ ] T054 [P] [US3] Unit tests first for `lib/recruit/fields.ts`, `lib/recruit/vocabulary.ts`, `lib/recruit/crm-app.ts`, `hooks/use-members.ts` and the persons calls of `lib/crm/api.ts` (search, filters, paging, merge, link, invite)

### Implementation for User Story 3

- [ ] T055 [US3] Port `lib/recruit/fields.ts` and `lib/recruit/vocabulary.ts` (reference: Records, fields and the platform's CRM rules): data-model.md Prospect.graduation_year, Prospect.entry_term, Prospect.entry_type, Prospect.residency, Prospect.gpa, Prospect.city, Prospect.state, Prospect.country, Prospect.parent_name, Prospect.parent_email and Prospect.sms_consent with their coercion; the labels of data-model.md Prospect.lifecycle_stage
- [ ] T056 [US3] Port the list, conformed: `app/(app)/platform/[tenantKey]/prospects/page.tsx`, `components/crm/people/people-table.tsx` and `components/crm/pagination-bar.tsx`: 50 a page with the platform's count, search, the stage, counselor, tag and origin filters searched on the platform, active prospects only (data-model.md Prospect.active, Prospect.tags), the error state instead of an empty list (pro-01 to pro-15; FR-030)
- [ ] T057 [US3] Pick counselors by search: `hooks/use-members.ts` (members by query, paged, no walk) and `components/crm/owner-select.tsx` ("<me> (me)", "Unassigned", "User #N" until names ship), for data-model.md Prospect.owner (pro-06, pro-43; spec Waiting)
- [ ] T058 [US3] Port `components/crm/people/person-dialog.tsx`: data-model.md Prospect.name, Prospect.primary_email, Prospect.contact_numbers, Prospect.organization (schools searched), Prospect.job_title, Prospect.graduation_year, Prospect.entry_term, Prospect.lifecycle_stage and Prospect.owner; Create disabled without a name; the refusals (pro-16 to pro-20)
- [ ] T059 [US3] Port the record, conformed: `app/(app)/platform/[tenantKey]/prospects/[id]/page.tsx`, `components/crm/inline-field.tsx` and `components/crm/people/deals-mini-table.tsx`: the header, the in-place edits, Details with data-model.md Prospect.emails and Prospect.unique_id ("Already in use on this platform"), the Recruitment fields, the tabs (Applications paged; Conversations from data-model.md Prospect.conversations), the not-found and failure states (pro-21 to pro-25, pro-29 to pro-32; FR-031, FR-032)
- [ ] T060 [US3] Do not contact and consent on the record: data-model.md Prospect.opted_out and Prospect.opted_out_at saved with the time, and data-model.md Prospect.email_consent, Prospect.email_consent_at and Prospect.email_consent_by (Yes, No, Not recorded, set by staff); add Email consent beside SMS consent to spec.md's pro-25 and FR-031 in the same change; port `lib/recruit/crm-app.ts` (the CRM app's copy: Do not contact added, never removed; reference: The CRM app's copy) for pro-26 and pro-27 (FR-036, FR-175, FR-196)
- [ ] T061 [US3] Port invite, link, merge and delete, conformed: `components/crm/people/person-invite-dialog.tsx` (Invite as admin only for an admin in Admin mode), `components/crm/people/person-link-user-dialog.tsx` (members searched; "this platform"), `components/crm/people/person-merge-dialog.tsx` (active prospects searched; its copy says the duplicates stay inactive) and the record's delete (refused while applications exist) (pro-33 to pro-42; FR-033 to FR-035)
- [ ] T062 [US3] Roles and the phone on the prospect pages (`app/(app)/platform/[tenantKey]/prospects/page.tsx`, `app/(app)/platform/[tenantKey]/prospects/[id]/page.tsx`): a Viewer's writes refused, an Inviter's refused list showing the permission message, the table scrolling and the record stacking on a phone (pro-44 to pro-46; FR-004)
- [ ] T063 [P] [US3] Add the sample's answers for persons, a person, search and members in `lib/recruit/sample/respond.ts` (R13)

**Checkpoint**: journey `pro` green.

---

## Phase 11: User Story 5 - Log and plan the work around each record (Priority: P1, slice 2) 🎯 MVP

**Goal**: activities logged and scheduled on prospects, schools and applications, worked by date,
ordered and paged by the platform.

**Independent Test**: spec US5: a timeline note, a scheduled task with a reminder, done and not
done, edit, delete, every filter (journey `act`).

### Tests for User Story 5

- [ ] T064 [US5] Write `e2e/journeys/act.journey.spec.ts`: act-01 to act-21, registered
- [ ] T065 [P] [US5] Unit tests first for `lib/crm/activities.ts`: each section's platform query (Overdue, Today, Upcoming, Done), the week starting Monday, earlier today under Today

### Implementation for User Story 5

- [ ] T066 [US5] Port the Activities page, conformed: `app/(app)/platform/[tenantKey]/activities/page.tsx` with `lib/crm/activities.ts`: Mine or Everyone, Open, Done or All, the type and the range, each section its own paged platform query on data-model.md Activity.schedule_from, Activity.is_done and Activity.done_at, the row actions visible and keyboard-reachable, the error state; the Unscheduled section hidden while it waits (act-01 to act-12; FR-071; spec Waiting)
- [ ] T067 [US5] Port `components/crm/activities/activity-dialog.tsx`: data-model.md Activity.type (Task by default), Activity.owner, Activity.title, Activity.person and Activity.deal (both searched; the deal must be the person's; at least one), Activity.schedule_from, Activity.schedule_to (not before the start), Activity.location, Activity.comment, Activity.reminder_at (needs a start) and Activity.is_done (act-13 to act-16; FR-070)
- [ ] T068 [US5] Port `components/crm/activity-timeline.tsx`, conformed: the composer (a Note by default, saved done, one per submission), Open and History as separate paged platform queries, the platform's "Stage changed" notes, and an activity logged on an application naming its prospect (act-17 to act-21; FR-072)
- [ ] T069 [P] [US5] Add the sample's answers for activities and their filters in `lib/recruit/sample/respond.ts` (R13)

**Checkpoint**: journey `act` green.

---

## Phase 12: User Story 8 - Know the schools and partners prospects come from (Priority: P2, slice 2)

**Goal**: schools with their type, address, counselor, prospects, applications and timeline.

**Independent Test**: spec US8: create, find, edit and delete a school; add a prospect from it; log
a note on it (journey `sch`).

### Tests for User Story 8

- [ ] T070 [US8] Write `e2e/journeys/sch.journey.spec.ts`: sch-01 to sch-19, registered
- [ ] T071 [P] [US8] Unit tests first for `components/crm/organizations/school-type.ts` and the organizations calls of `lib/crm/api.ts`

### Implementation for User Story 8

- [ ] T072 [US8] Port the list, conformed: `app/(app)/platform/[tenantKey]/schools/page.tsx` and `components/crm/organizations/organizations-table.tsx`: name search, the counselor and tag filters searched, 50 a page, the error state (sch-01 to sch-06; FR-040; data-model.md School.name, School.owner, School.tags)
- [ ] T073 [US8] Port `components/crm/organizations/organization-dialog.tsx` and `components/crm/organizations/school-type.ts`: data-model.md School.name (required; "Already in use on this platform"), School.school_type, School.street, School.city, School.state, School.postal_code, School.country and School.owner (sch-07 to sch-09)
- [ ] T074 [US8] Port the record, conformed: `app/(app)/platform/[tenantKey]/schools/[id]/page.tsx`: the header, Details, the Prospects and Applications tabs paged, a Timeline tab built on T068's timeline over data-model.md Activity.organization (sch-18, sch-19, new), the delete that keeps its records, the not-found and failure states (sch-10 to sch-19; FR-041)
- [ ] T075 [P] [US8] Add the sample's answers for organizations and an organization's activities in `lib/recruit/sample/respond.ts` (R13)

**Checkpoint**: journey `sch` green.

---

## Phase 13: User Story 20 - Label records with shared tags (Priority: P3, slice 2)

**Goal**: one shared tag list, attached to prospects, schools and applications.

**Independent Test**: spec US20: create, rename, recolor, attach, create inline, filter, detach and
delete a tag; see a Viewer refused (journey `tag`).

### Tests for User Story 20

- [ ] T076 [US20] Write `e2e/journeys/tag.journey.spec.ts`: tag-01 to tag-10, registered

### Implementation for User Story 20

- [ ] T077 [US20] Port the tags, conformed: `app/(app)/platform/[tenantKey]/tags/page.tsx`, `components/crm/tags/tag-color-picker.tsx`, `components/crm/tags/tag-dialog.tsx` and `components/crm/tag-picker.tsx` (searched on the platform; Create only when no tag has that exact name): data-model.md Tag.name ("Already in use on this platform") and Tag.color; the Viewer's refusal; the sample's answers for tags (tag-01 to tag-10; FR-080; R13)

**Checkpoint**: slice 2 done: journeys `pro`, `act`, `sch` and `tag` green, the run named.

---

## Phase 14: User Story 4 - Move applications through the admissions funnel (Priority: P1, slice 3) 🎯 MVP

**Goal**: the admissions funnel set up in one click; applications opened, moved on the platform's
board and table, and closed enrolled or withdrawn.

**Independent Test**: spec US4: set up admissions on a platform with no funnel, open an
application from a prospect, move it on the board and the stepper, enroll one, withdraw one, reopen
one, delete one (journey `app`).

### Tests for User Story 4

- [ ] T078 [US4] Write `e2e/journeys/app.journey.spec.ts`: app-01 to app-48 (no app-40), registered; app-44 to app-47 run first on a platform with no funnel
- [ ] T079 [P] [US4] Unit tests first for `lib/recruit/admissions.ts` (the template, a resumable setup) and `lib/crm/deals.ts` (the board query, the move rules: enroll confirmed, withdraw with a reason, reopen confirmed)

### Implementation for User Story 4

- [ ] T080 [US4] Port the board, conformed: `components/crm/deals/deal-board.tsx` and `components/crm/deals/deal-card.tsx` on the platform's board (`/deals/board/`; contracts/platform-api.md): each stage's count and totals, Show more on `has_more` (app-42), Stale from data-model.md Application.is_stale, the deadline badge from Application.expected_close_date, a drag moved at once and rolled back on refusal, a drop on Enrolled, on Withdrawn or out of a closed stage asking first, and "Move to…" reachable by keyboard and on a phone (app-03 to app-11, app-41; FR-051, FR-052, FR-054)
- [ ] T081 [US4] Port `app/(app)/platform/[tenantKey]/applications/page.tsx` and `components/crm/deals/deals-table.tsx`: 50 a page, the status filter, counselor, source and tag searched on the platform, the platform's search on Board and Table, the view remembered (data-model.md "On the device"), keyboard-reachable rows, the error state (app-01, app-02, app-12 to app-17)
- [ ] T082 [US4] Port `components/crm/deals/deal-dialog.tsx`: data-model.md Application.person (active prospects searched), Application.organization, Application.program, Application.term, Application.entry_type, Application.title (written until typed), Application.pipeline and Application.stage (open stages), Application.lead_source, Application.expected_close_date, Application.owner, Application.lead_value with Application.currency, and Application.description; prefilled from a prospect's or a school's tab (app-18 to app-27; FR-050)
- [ ] T083 [US4] Port the record, conformed: `app/(app)/platform/[tenantKey]/applications/[id]/page.tsx`, `components/crm/deals/stage-stepper.tsx` and `components/crm/deals/lost-dialog.tsx`: the stepper and its confirmations on data-model.md Application.status, Application.lost_reason (required to withdraw) and Application.closed_at (cleared on reopen); Mark enrolled also setting the prospect Enrolled (app-43; FR-053); the fields of data-model.md Application.financial_aid, Application.scholarship and Application.tags; delete; the not-found and failure states (app-28 to app-39)
- [ ] T084 [US4] Port `components/recruit/setup-admissions.tsx` and `lib/recruit/admissions.ts` (reference: The admissions template): data-model.md Funnel.is_default, Funnel.rotten_days, Stage.probability and Source.code as the template sets them; a failed step named and a second press finishing the rest; only an admin in Admin mode sees it (app-44 to app-48; FR-055)
- [ ] T085 [P] [US4] Add the sample's answers for deals, the board, pipelines and stages in `lib/recruit/sample/respond.ts` (R13)

**Checkpoint**: journey `app` green; with Phases 3, 4, 10 and 11 this is the MVP.

---

## Phase 15: User Story 7 - See how the cycle is going (Priority: P2, slice 3)

**Goal**: the platform's own numbers for the cycle, never counted in the browser.

**Independent Test**: spec US7: every tile and panel against the platform's counts; the empty
platform's card; a failed panel (journey `fun`).

### Tests for User Story 7

- [ ] T086 [US7] Write `e2e/journeys/fun.journey.spec.ts`: fun-01 to fun-19, registered
- [ ] T087 [P] [US7] Unit tests first for `lib/crm/dashboard.ts`: the overview's numbers, due today and overdue as platform counts, up next in the platform's order

### Implementation for User Story 7

- [ ] T088 [US7] Port the dashboard, conformed: `app/(app)/platform/[tenantKey]/dashboard/page.tsx`, `components/crm/dashboard/onboarding-card.tsx` (plain), `deals-by-stage-chart.tsx`, `won-lost-chart.tsx` (English months), `up-next-list.tsx` and `recent-lists.tsx`, with their data moved into `lib/crm/dashboard.ts`: full-bleed on `#f5f7fb`, the spinner alone, each panel's own error, English formats (fun-01 to fun-19; FR-085, FR-086)
- [ ] T089 [P] [US7] Add the sample's answers for the overview and the dashboard's lists in `lib/recruit/sample/respond.ts` (R13)

**Checkpoint**: journey `fun` green.

---

## Phase 16: User Story 13 - Shape funnels and sources, and keep to recruit's own records (Priority: P2, slice 3)

**Goal**: funnels, stages and sources tuned by admins and CRM Managers; roles explained; recruit's
records kept apart.

**Independent Test**: spec US13: as an admin in Admin mode and as a CRM Manager, change funnels,
stages and sources; as a member be sent Home (journey `set`).

### Tests for User Story 13

- [ ] T090 [US13] Write `e2e/journeys/set.journey.spec.ts`: set-01 to set-28, registered
- [ ] T091 [P] [US13] Unit tests first for `components/crm/settings/utils.ts` (the slug rule) and `lib/crm/pipelines.ts` (default, delete and order rules)

### Implementation for User Story 13

- [ ] T092 [US13] Port `app/(app)/platform/[tenantKey]/settings/page.tsx`, conformed: the seven tabs, `?tab=`, the access of FR-090 (admins in Admin mode; CRM Managers to Funnels, Sources and About; everyone else Home), and `main` over the sample (set-01 to set-05, set-22)
- [ ] T093 [US13] Port `components/crm/settings/pipelines-tab.tsx`, conformed: data-model.md Funnel.name, Funnel.code (fixed), Funnel.is_default (Make default unflags the old one, set-08) and Funnel.rotten_days; data-model.md Stage.name, Stage.code, Stage.probability, Stage.outcome and Stage.sort_order (reordered by mouse and keyboard, rolled back on refusal); deletes refused while applications use them (set-06 to set-17; FR-056)
- [ ] T094 [US13] Port `components/crm/settings/lead-sources-tab.tsx` (paged by the platform; data-model.md Source.name and Source.code) and `components/crm/settings/about-tab.tsx` ("This platform", the four roles, "Manage roles") (set-18 to set-21, set-23, set-24; FR-057, FR-091)
- [ ] T095 [US13] Prove the scope scenarios set-25 to set-28 against T020, T040 and the sample seam (`lib/crm/app.ts`, `components/crm/scope-gate.tsx`, `lib/recruit/sample/respond.ts`), with the sample's answers for lead sources and the Settings reads (R13)

**Checkpoint**: slice 3 done: journeys `app`, `fun` and `set` green, the run named.

---
