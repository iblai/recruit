---
description: "Task list for 001-bootstrap-recruit: port the first recruit module by module, each module conformed to the spec before it merges"
---

# Tasks: Bootstrap recruit from the first recruit

**Input**: design documents in `specs/001-bootstrap-recruit/`: plan.md, spec.md, research.md,
data-model.md, contracts/, quickstart.md, first-recruit-reference.md

**Tests**: required. FR-270 makes every acceptance scenario one Playwright checkpoint (731 ids),
the request asked that every path be tested, and constitution VI gates every change on the pure and
server modules at ≥ 95 % of lines and the journeys' line reach at ≥ 95 % (research R8, R9). Each
story phase writes its journey and its unit tests before its code.

**Organization**: one phase per user story, in plan.md's nine slices (each ends green), not
strictly by priority: slice 1 carries the cross-cutting stories US14–US16, US22 and US23 beside
sign-in and the shell. Each phase header gives the story's priority and slice.

## Format: `[ID] [P?] [Story] Description`

- **[P]**: can run in parallel (different files, no dependency on an unfinished task)
- **[Story]**: the user story from spec.md (US1–US26)

## Conventions for every task

- **Port, conformed** (research R1): a task that ports a module copies it from iblai/recruit at
  `c687339` (`git show c687339:<path>`) to the same path here, then makes the changes the task
  lists before anything merges; nothing unconformed lands. Paths are the same in both repositories
  unless a task says otherwise. The facts a port needs are in first-recruit-reference.md, cited by
  section ("reference: <section>").
- **Unit tests**: under `__tests__/`, mirroring the source path for new tests; the first recruit's
  tests (`__tests__/<name>.test.ts`) keep their names. Every file in `vitest.config.ts`
  `coverage.include` stays at ≥ 95 % of lines (R9).
- **Journeys**: one test per checkpoint id, titled `<id>: …`, in
  `e2e/journeys/<prefix>.journey.spec.ts`, registered in `e2e/coverage.json` in the same change
  (contracts/journey-registry.md). A scenario that cites two ids is two tests. Records a journey
  makes are `E2E`-named and swept after the run. The fixture of T011 runs axe and fails on a console
  error on every page.
- **Waiting**: a checkpoint whose feature waits on the platform or the SDK is `test.fixme` with its
  reason and `"status": "pending"` in the registry, and its row stays in spec.md's "Waiting on the
  Platform and the SDK" (T023).
- **Sample answers**: a task that adds a read adds its answer to the sample in the same change
  (constitution II; R13).
- **Copy**: every string a task adds is a key in `messages/en.json`; `pnpm copy:check` passes.
- **Probes**: a phase whose features rely on a probe (R14) runs `pnpm probe` first and records the
  result in the hand-over; a failing probe keeps its feature hidden, saying why.
- **Commits**: agents never commit; the maintainer commits and pushes.
- **Done**: a phase is done when quickstart §2's gates pass and its journeys pass locally against
  the build that would ship, with the run named in the hand-over (constitution VI).
- **(maintainer)**: the task needs rei: a decision, a credential, a Mac or a device.

---

## Phase 1: Setup (the repository and the platform)

**Purpose**: an empty, building Next.js app with recruit's identity, and a throwaway platform to
run against.

- [X] T001 Prepare the repository at the workspace root of this checkout for iblai/recruit's `revamp` branch (R12): `git init -b revamp`, the iblai/recruit remote, and `.gitignore` (node_modules, .next, .env*, iblai.env, e2e/.env.development, e2e/.auth, test-results, playwright-report, src-tauri/target); the maintainer makes the root commit and pushes
- [X] T002 Create `package.json` from the first recruit's (plan, Technical Context): name `ibl-recruit`, version `0.1.0` (the release makes it 0.2.0, R12), Node ≥ 22, pnpm 12; the carried dependencies with `@iblai/iblai-js` exactly `3.5.0` (R2; 3.12.0 since 2026-12-04) and `@tauri-apps/plugin-opener` dropped unless T022 finds an importer; dev dependencies carried plus `@axe-core/playwright` and `husky`; the carried scripts (reference: Stack, configuration and operations) plus `copy:check`, `test:coverage`, `e2e:coverage`, `e2e:accounts`, `e2e:stand-ins` and `probe`
- [X] T003 [P] Port the root configuration: `tsconfig.json`, `next.config.ts` (`output: "standalone"` unless on Vercel; React strict mode off only while spec.md lists the voice-hook wait), `postcss.config.mjs`, `.oxlintrc.json`, `.oxfmtrc.json`, `components.json`, `pnpm-workspace.yaml`, `.tool-versions` (Node 26 and pnpm 12, as the first recruit runs), `vercel.json`, `.vercelignore`, `Dockerfile`, `.dockerignore` and `.env.example` (public keys only)
- [X] T004 [P] Port `app/globals.css`, `app/iblai-styles.css` and the root `app/layout.tsx` (fonts, the title template "%s · ibl.ai/recruit", the viewport with `viewport-fit=cover`, the safe-area shell height; reference: Sign-in, storage and the shell); the layout reads the request's nonce and nothing else (R3)
- [X] T005 (maintainer) Create the throwaway platform's `iblai.env` with `/iblai-vibe-connect --origin http://localhost:3000` from an empty directory and move it here unprinted; the platform has role-based access on and accepts localhost, the tunnel host and staging as sign-in returns (quickstart, Prerequisites)
- [ ] T006 (maintainer) Create recruit's staging Vercel project and the public https tunnel the agents' journeys use, the project matching `vercel.json` (quickstart, Prerequisites; R10)
- [X] T007 Run `pnpm install` to write `pnpm-lock.yaml`, then `pnpm build` on the scaffold: it builds with no route but the root layout

---

## Phase 2: Foundational (gates, test infrastructure, the policy, the client, the sample, the shell frame)

**Purpose**: what every story builds on. No story phase starts before this one ends.

### Gates and test infrastructure

- [X] T008 Write `vitest.config.ts`: tests in `__tests__/**/*.test.{ts,tsx}`, v8 coverage over `coverage.include` (`lib/**`, `proxy.ts`'s policy builder, the MCP modules, the sample, the public side's data and metadata), the line threshold at 95 %; `pnpm test:coverage` runs it (R9)
- [X] T009 [P] Port the rebuilt CRM's `scripts/check-copy.mjs` (vibeapps-new/crm at `3d4d3fc`) as `pnpm copy:check` over `messages/en.json`: a key used but missing, an empty value, "tenant", "organization" naming the platform, an ASCII apostrophe; no baseline file (R7; FR-241)
- [X] T010 [P] Wire next-intl to the one catalog, `messages/en.json`, pinned to `en`, and pin the SDK's components to English the way the rebuilt CRM does; no language detection, cookie or profile sync (R7; FR-240)
- [X] T011 [P] Write `e2e/playwright.config.ts` (desktop Chrome; a 390 × 844 project for the phone journeys; the base address from the environment; the run against `pnpm build && pnpm start`), `e2e/auth.setup.ts` (each account signed in through the real sign-in app) and `e2e/fixtures/test.ts`, whose `test` runs axe-core on every page a test visits and fails on a WCAG 2.1 AA violation or a console error (R8; a11y-12, con-01)
- [X] T012 [P] Port the rebuilt CRM's `e2e/scripts/check-journey-coverage.mjs` as `pnpm e2e:coverage`: spec.md's ids against `e2e/coverage.json` and the tests' titles, both ways; each journey's routes against spec.md's route inventory; the density floor; the line reach of 95 %; run inside `pnpm test` (contracts/journey-registry.md)
- [X] T013 [P] Port the rebuilt CRM's `e2e/create-accounts.mjs` as `pnpm e2e:accounts`: an admin, a member for each CRM role the platform lets a journey hold, and a user holding only the community platform (made once by sign-up), written to `e2e/.env.development` unprinted (R10; FR-271)
- [X] T014 [P] Build the test-only stand-ins in `e2e/stand-ins/server.mjs` and `e2e/stand-ins/fixtures/`: an MCP server (Streamable HTTP, JSON) naming the seven Apify scrapers' tools (reference: Channels) that return synthetic public posts and profiles, and a mail tool that records what it is asked to send; `pnpm e2e:stand-ins` starts it behind the tunnel, and `e2e/create-accounts.mjs` registers it as connectors on the throwaway platform (R10; FR-272)
- [X] T015 [P] Write `scripts/probe.mjs` as `pnpm probe`: each probe of R14 against the platform in `iblai.env`, one pass or fail line per probe and no secret printed (contracts/platform-api.md, "probe")
- [X] T016 Write `__tests__/server-shape.test.ts`: it fails when a file under `app/(app)` reads cookies or headers, fetches, or imports server-only code, and when any route handler, server action or proxy exists beyond `proxy.ts`, `app/api/mcp/[tenantKey]/route.ts`, `app/api/mcp/[tenantKey]/recruit/route.ts` and the public side's two pages (R3; FR-006)
- [X] T017 [P] Add the gates to `.github/workflows/ci.yml` (typecheck, lint, format:check, copy:check, test:coverage, build on every pull request; no journey run, constitution VI) and a husky pre-push hook in `.husky/pre-push` running the same gates, as the rebuilt CRM does

### The policy, the client, the sample and the shell frame

- [X] T018 Write `proxy.ts` and its pure builder `lib/security/policy.ts` (contracts/public-side.md; R3; FR-006, FR-104, FR-016): the SDK's `applyCsp` nonce policy on every page, enforced outside development; `frame-ancestors 'none'` on the signed-in app; on `/chat/<platform>` `'self'` plus data-model.md Recruit's settings.websiteOrigins; on `/p/<platform>/…` the ad-tag hosts (reference: Ad tags) when data-model.md Recruit's settings.googleTagId or Recruit's settings.metaPixelId is set; the platform's public settings read once per request with no cache and forwarded to the page in a request header; static files and `/api/mcp` outside the matcher
- [X] T019 Port the sign-in and platform plumbing, conformed: `lib/iblai/config.ts` (one configured address for every return, FR-017; the defaults in reference: Stack, configuration and operations), `lib/iblai/tenant.ts`, `lib/iblai/auth-utils.ts` (no sign-in hop), `lib/iblai/sso-redirect.ts`, `providers/iblai-providers.tsx` (the SDK's token log lines muted, FR-016), `store/iblai-store.ts` and `hooks/use-session.ts`; the device keys only as data-model.md "On the device" lists them
- [X] T020 Port the CRM client, conformed: `lib/crm/api.ts`, `lib/crm/types.ts`, `lib/crm/app.ts`, `lib/crm/format.ts` and `lib/crm/errors.ts` (from `components/crm/people/crm-error.ts`): `app=recruit` on every call; the scope confirmed by the overview's echo before the first list of a visit and kept per platform in memory, never across platforms (FR-005, err-11); 401 signs in again; "Network error — check your connection."; "You don’t have permission to do that" for a 403; English formats for dates, numbers and amounts (FR-242); reference: Records, fields and the platform's CRM rules
- [X] T021 Port the sample seam, conformed: `lib/recruit/sample/mode.ts` (everyone on `main`), `lib/recruit/sample/respond.ts`, `lib/recruit/sample/data.ts`, `lib/recruit/demo-data.ts` and `scripts/seed-demo.ts`; a sample write opens the upgrade dialog with no toast (FR-220, FR-221; R13; reference: The sample's answers); the stories add their answers
- [X] T022 Port the shell frame the stories build on: `app/(app)/platform/[tenantKey]/layout.tsx` (the gates: first run, scope, the admin gate of reference: The admin gate; Admin mode), `components/crm/top-bar.tsx`, `components/crm/app-sidebar.tsx` (the SDK's `SidebarProvider` → `PlatformSidebar` + `SidebarInset`, rows per FR-014), `components/crm/admin-mode.tsx`, `components/crm/admin-mode-switch.tsx`, `components/crm/page-header.tsx`, `components/crm/scope-gate.tsx` and `components/loading-screen.tsx` (the SDK spinner alone, the text its accessible name; FR-251); confirm which first-recruit dependencies 3.5.0 still needs (T002)
- [X] T023 Check the SDK at 3.5.0 (R2): confirm the footer's rows and dialog and the credit badge, and reword spec.md's nav-09, mem-07, house-22 and house-23 to the SDK as shipped; check each SDK row of spec.md's Waiting table against 3.5.0 and drop the fixed ones; run axe on the shell for the muted grey and, if it still fails, darken recruit's copy in `app/iblai-styles.css` and add its Waiting row; keep the Waiting table current through every later phase
- [X] T024 Run `pnpm probe` against the throwaway platform and record each probe's result in the hand-over; rows of spec.md's Waiting table follow the results (R14)

**Checkpoint**: the gates pass on the scaffold, the probes are recorded, and the registry check runs
with no journey yet.

---

## Phase 3: User Story 1 - Sign in and land on your platform (Priority: P1, slice 1) 🎯 MVP

**Goal**: sign in through the ibl.ai sign-in app and land on your own platform, across platforms
and tabs.

**Independent Test**: spec US1: a deep link to a prospect survives sign-in; a switch from the
profile menu with a second tab open; an expired session; a log out (journey `auth`).

### Tests for User Story 1

- [X] T025 [US1] Write `e2e/journeys/auth.journey.spec.ts`: auth-01 to auth-20 (no auth-15), one test per id, registered in `e2e/coverage.json`
- [X] T026 [P] [US1] Unit tests first for `components/tenant-redirect.tsx`, `lib/iblai/sso-redirect.ts`, `lib/iblai/tenant.ts` and `lib/iblai/house-journeys.ts`: the landing rule (FR-012), the return path (FR-011), the switch and the checkout return

### Implementation for User Story 1

- [X] T027 [US1] Port `app/(app)/page.tsx` and `components/tenant-redirect.tsx`, conformed: the remembered platform only while the user still belongs to it (auth-05; FR-012); memberships read once before anything renders, with the spinner, and a failed read says so with Try again (auth-07)
- [X] T028 [P] [US1] Port `app/(app)/sso-login-complete/page.tsx` (the SDK's landing; its caption only the accessible name; FR-011) and replace the first recruit's hand-written `app/(app)/mobile-sso-login/page.tsx` with the SDK's landing: only the session's keys stored, a missing or invalid payload opens `/error/400` (auth-19, auth-20)
- [X] T029 [US1] Wire sign-in, switch, sign-out and expiry in `lib/iblai/auth-utils.ts` and `providers/iblai-providers.tsx`: straight to the sign-in app as `mentor` with the address's platform (reference: Sign-in app addresses), the other tab following and the eight-second switch lock, a 401 signing in again, logout keeping only `tenant`, the cross-app cookies off on localhost and `*.iblai.me` (auth-06, auth-08 to auth-12, auth-16; FR-013)
- [X] T030 [US1] The free checkout's return moving a session from `main` to the new platform, in `lib/iblai/house-journeys.ts`, and the SDK's custom-domain lookup skipped in `providers/iblai-providers.tsx` (auth-14, auth-17)

**Checkpoint**: journey `auth` green.

---

## Phase 4: User Story 2 - Find your way around the shell (Priority: P1, slice 1) 🎯 MVP

**Goal**: every page in the OS's shell: the SDK's sidebar, recruit's rows and the footer, the top
bar, the breadcrumbs, the profile menu and the User / Admin switch.

**Independent Test**: spec US2: walk every row and footer row as an admin in Admin mode, collapse
the sidebar, read every page's breadcrumbs, switch to User mode, and repeat as a member (journey
`nav`).

### Tests for User Story 2

- [X] T031 [US2] Write `e2e/journeys/nav.journey.spec.ts`: nav-01 to nav-21, one test per id, registered; the footer's tests find the dialog by its name, as the OS's journey 28 does (R2)
- [X] T032 [P] [US2] Unit tests first for `lib/iblai/platform-name.ts` (a platform with no name reads "Platform <key>") and `lib/recruit/needs-you-query.ts` (the count's platform filters)

### Implementation for User Story 2

- [X] T033 [US2] Port `components/crm/app-sidebar.tsx` whole, conformed: the rows of FR-014 (the admin rows for admins in Admin mode and everyone on `main`), New conversation, the logo or the name with `lib/iblai/platform-name.ts`, ⌘B and the seven-day state, labels and the Needs you count when collapsed, the SDK 3.5.0 footer as shipped (T023), and the onboarding link built from the configured address (nav-01 to nav-12; FR-017)
- [X] T034 [P] [US2] Port `components/crm/breadcrumbs.tsx` (every page named, Needs you, Conversations, Scoreboard, Recruit and onboarding included; no crumb to a missing page; nav-13) and `components/crm/user-menu.tsx` (the switcher, the Account tab for admins, Help, Log out; nav-15)
- [X] T035 [US2] Finish `components/crm/top-bar.tsx` and `components/crm/admin-mode-switch.tsx`: leaving Admin mode on any admin page opens Home (nav-16, nav-17), the switch and `components/house/credit-badge.tsx` reachable on a phone through the profile menu (nav-19; mob-02), the toaster at the bottom right (nav-20); Admin mode kept under data-model.md "On the device" `recruit:user-mode:<platform>`
- [X] T036 [US2] The sidebar's Needs you count from the platform's filters through `lib/recruit/needs-you-query.ts`, refreshed every minute, a counselor's own items and every shortlist until the "no counselor" filter ships (nav-03; FR-170; spec Waiting)
- [X] T037 [US2] Prove the signed-in app's frame refusal with nav-21 and the policy builder's unit test in `__tests__/lib/security/policy.test.ts` (FR-016)

**Checkpoint**: journeys `auth` and `nav` green.

---

## Phase 5: User Story 15 - Recover from errors and lost connections (Priority: P2, slice 1)

**Goal**: every failure said plainly where it happens.

**Independent Test**: spec US15: each error notice, an unknown address, a platform that ignores the
app scope, the network cut, a Viewer's refused write, a stale tab (journey `err`).

### Tests for User Story 15

- [X] T038 [US15] Write `e2e/journeys/err.journey.spec.ts`: err-01 to err-06, err-09 to err-13 and err-16, registered; the scope refusals use a platform state stubbed at the network boundary where the throwaway platform cannot produce it

### Implementation for User Story 15

- [X] T039 [P] [US15] Port `app/(app)/error/[code]/page.tsx` (400 "Bad request", 403 "No access to this platform", 404 "Not found", any other "Something went wrong"; Sign in again and Go home; FR-253) and write `app/not-found.tsx`, recruit's notice inside the shell for a platform address and on its own otherwise (err-06)
- [X] T040 [US15] Finish `components/crm/scope-gate.tsx`: "Recruit can’t open this platform’s CRM" with the platform's reason on every page of the visit, the setup wizard included, until a reload asks again (err-09, err-10), and the confirmation before the first list (err-11; T020)
- [X] T041 [US15] The stale tab after a switch elsewhere in `providers/iblai-providers.tsx` (err-16), and the network and permission messages through `lib/crm/errors.ts` where the user acted (err-12, err-13)

**Checkpoint**: journey `err` green.

---

## Phase 6: User Story 16 - Every page is clean, accessible and in plain English (Priority: P2, slice 1)

**Goal**: WCAG 2.1 AA, no console errors, one English vocabulary and English formats on every page.

**Independent Test**: spec US16: axe and the console on every page the journeys visit; the shell,
the palette and a dialog with the keyboard and a screen reader; the browser and the profile in
Spanish (journeys `a11y`, `con`, `lang`).

### Tests for User Story 16

- [X] T042 [US16] Write `e2e/journeys/a11y.journey.spec.ts` (a11y-01 to a11y-07, a11y-09, a11y-11 to a11y-13), `e2e/journeys/con.journey.spec.ts` (con-01, as an admin and as a member) and `e2e/journeys/lang.journey.spec.ts` (lang-01, lang-02, lang-04 to lang-07), registered
  - 2026-12-18: `con.journey.spec.ts` is now `console.journey.spec.ts`. Windows reserves `CON` as a device name, so git for Windows refused to check it out, and the shell check's Windows job failed at checkout on pull request #2. The journey and its checkpoint keep the prefix `con`.

### Implementation for User Story 16

- [X] T043 [US16] Accessibility in the shell: a "Skip to content" link first in `app/(app)/platform/[tenantKey]/layout.tsx` (a11y-09), the scope and sample notices announced as status (a11y-11), decorative icons hidden (a11y-13), the shell's names (a11y-01 to a11y-04), one top-level title per page in `components/crm/page-header.tsx` (a11y-06), the spinner's live region in `components/loading-screen.tsx` (a11y-05) and the palette's hidden title (a11y-07)
- [X] T044 [US16] English formats in `lib/crm/format.ts`: dates, numbers, amounts and currencies with `en`, plurals from the catalog (lang-06; FR-242); a browser or profile in Spanish, French or Chinese keeps recruit, its public side and its chat in English (lang-04, lang-05; T010)
- [X] T045 [P] [US16] Port `components/radix-pointer-events-guard.tsx` while spec.md's Waiting table lists the SDK's dialog teardown, and delete it in the change that takes the SDK's fix (T023)

**Checkpoint**: journeys `a11y`, `con` and `lang` green on every page built so far; each later phase
keeps them green on its own pages.

---

## Phase 7: User Story 14 - Manage the team, and work as a member (Priority: P2, slice 1)

**Goal**: admins manage people and CRM roles in the SDK's Users & roles; members meet only what
their role allows.

**Independent Test**: spec US14: invite a member, see it pending, give the CRM User role; as that
member walk every page (journey `mem`).

### Tests for User Story 14

- [X] T046 [US14] Write `e2e/journeys/mem.journey.spec.ts`: mem-01 to mem-12, registered

### Implementation for User Story 14

- [X] T047 [US14] Port `app/(app)/platform/[tenantKey]/admin/users/page.tsx`: the SDK's management surface with Invite user and Pending invites, closing to Home, "this platform" in its description, breadcrumbs only to real pages, the upgrade dialog on `main` (mem-01 to mem-05, mem-08 to mem-10); the footer's Invites and the platform sheets (mem-06, mem-07) and the Account tab (mem-11) through T033 and T034
- [X] T048 [US14] A refused action shows the permission message where the member acted, for every CRM role, through `lib/crm/errors.ts` (mem-12; FR-004)

**Checkpoint**: journey `mem` green.

---

## Phase 8: User Story 22 - Jump anywhere with ⌘K (Priority: P3, slice 1)

**Goal**: any record, any new record and any page the user may open, from the keyboard.

**Independent Test**: spec US22: open the palette with ⌘K and Search…, find each record kind,
create each kind, go to each page, break the search (journey `pal`).

### Tests for User Story 22

- [X] T049 [US22] Write `e2e/journeys/pal.journey.spec.ts`: pal-01 to pal-09, registered

### Implementation for User Story 22

- [X] T050 [US22] Port `components/crm/command-palette.tsx`, conformed: ⌘K toggles it, the platform's search after 200 ms with six of each kind, the New entries, the Go to entries limited to what the user may open (Needs you, Conversations, Scoreboard and Recruit added), the search's failure shown, no stale results (pal-01 to pal-09); add the sample's answers for `/search/` in `lib/recruit/sample/respond.ts` (R13)

**Checkpoint**: journey `pal` green.

---

## Phase 9: User Story 23 - Read notifications (Priority: P3, slice 1)

**Goal**: the platform's notifications from the bell and the footer.

**Independent Test**: spec US23: send a notification to a member and an admin and open it from the
bell, the footer and the list (journey `notif`).

### Tests for User Story 23

- [X] T051 [US23] Write `e2e/journeys/notif.journey.spec.ts`: notif-01 to notif-05, registered

### Implementation for User Story 23

- [X] T052 [US23] Port `app/(app)/platform/[tenantKey]/notifications/[[...id]]/page.tsx` ("Notifications — Recruit events and platform alerts for you" over the SDK's list and detail; notif-04), the bell in `components/crm/top-bar.tsx` (notif-01, notif-02) and the trial user's footer row (notif-05; FR-254)

**Checkpoint**: slice 1 done: journeys `auth`, `nav`, `err`, `a11y`, `con`, `lang`, `mem`, `pal` and
`notif` green, the run named in the hand-over.

---

## Phase 10: User Story 3 - Keep every prospect on file (Priority: P1, slice 2) 🎯 MVP

**Goal**: prospects found, paged and named by the platform, with their recruitment fields,
consent, Do not contact, invites, links and merges.

**Independent Test**: spec US3: as a CRM User create, find, filter, edit, invite, link, merge and
delete prospects; as a Viewer see each write refused (journey `pro`).

### Tests for User Story 3

- [X] T053 [US3] Write `e2e/journeys/pro.journey.spec.ts`: pro-01 to pro-46, registered; a found prospect for pro-26 to pro-28 is seeded through the platform with synthetic `found` metadata
- [X] T054 [P] [US3] Unit tests first for `lib/recruit/fields.ts`, `lib/recruit/vocabulary.ts`, `lib/recruit/crm-app.ts`, `hooks/use-members.ts` and the persons calls of `lib/crm/api.ts` (search, filters, paging, merge, link, invite)

### Implementation for User Story 3

- [X] T055 [US3] Port `lib/recruit/fields.ts` and `lib/recruit/vocabulary.ts` (reference: Records, fields and the platform's CRM rules): data-model.md Prospect.graduation_year, Prospect.entry_term, Prospect.entry_type, Prospect.residency, Prospect.gpa, Prospect.city, Prospect.state, Prospect.country, Prospect.parent_name, Prospect.parent_email and Prospect.sms_consent with their coercion; the labels of data-model.md Prospect.lifecycle_stage
- [X] T056 [US3] Port the list, conformed: `app/(app)/platform/[tenantKey]/prospects/page.tsx`, `components/crm/people/people-table.tsx` and `components/crm/pagination-bar.tsx`: 50 a page with the platform's count, search, the stage, counselor, tag and origin filters searched on the platform, active prospects only (data-model.md Prospect.active, Prospect.tags), the error state instead of an empty list (pro-01 to pro-15; FR-030)
- [X] T057 [US3] Pick counselors by search: `hooks/use-members.ts` (members by query, paged, no walk) and `components/crm/owner-select.tsx` ("<me> (me)", "Unassigned", "User #N" until names ship), for data-model.md Prospect.owner (pro-06, pro-43; spec Waiting)
- [X] T058 [US3] Port `components/crm/people/person-dialog.tsx`: data-model.md Prospect.name, Prospect.primary_email, Prospect.contact_numbers, Prospect.organization (schools searched), Prospect.job_title, Prospect.graduation_year, Prospect.entry_term, Prospect.lifecycle_stage and Prospect.owner; Create disabled without a name; the refusals (pro-16 to pro-20)
- [X] T059 [US3] Port the record, conformed: `app/(app)/platform/[tenantKey]/prospects/[id]/page.tsx`, `components/crm/inline-field.tsx` and `components/crm/people/deals-mini-table.tsx`: the header, the in-place edits, Details with data-model.md Prospect.emails and Prospect.unique_id ("Already in use on this platform"), the Recruitment fields, the tabs (Applications paged; Conversations from data-model.md Prospect.conversations), the not-found and failure states (pro-21 to pro-25, pro-29 to pro-32; FR-031, FR-032)
- [X] T060 [US3] Do not contact and consent on the record: data-model.md Prospect.opted_out and Prospect.opted_out_at saved with the time, and data-model.md Prospect.email_consent, Prospect.email_consent_at and Prospect.email_consent_by (Yes, No, Not recorded, set by staff); add Email consent beside SMS consent to spec.md's pro-25 and FR-031 in the same change; port `lib/recruit/crm-app.ts` (the CRM app's copy: Do not contact added, never removed; reference: The CRM app's copy) for pro-26 and pro-27 (FR-036, FR-175, FR-196)
- [X] T061 [US3] Port invite, link, merge and delete, conformed: `components/crm/people/person-invite-dialog.tsx` (Invite as admin only for an admin in Admin mode), `components/crm/people/person-link-user-dialog.tsx` (members searched; "this platform"), `components/crm/people/person-merge-dialog.tsx` (active prospects searched; its copy says the duplicates stay inactive) and the record's delete (refused while applications exist) (pro-33 to pro-42; FR-033 to FR-035)
- [X] T062 [US3] Roles and the phone on the prospect pages (`app/(app)/platform/[tenantKey]/prospects/page.tsx`, `app/(app)/platform/[tenantKey]/prospects/[id]/page.tsx`): a Viewer's writes refused, an Inviter's refused list showing the permission message, the table scrolling and the record stacking on a phone (pro-44 to pro-46; FR-004)
- [X] T063 [P] [US3] Add the sample's answers for persons, a person, search and members in `lib/recruit/sample/respond.ts` (R13)

**Checkpoint**: journey `pro` green.

---

## Phase 11: User Story 5 - Log and plan the work around each record (Priority: P1, slice 2) 🎯 MVP

**Goal**: activities logged and scheduled on prospects, schools and applications, worked by date,
ordered and paged by the platform.

**Independent Test**: spec US5: a timeline note, a scheduled task with a reminder, done and not
done, edit, delete, every filter (journey `act`).

### Tests for User Story 5

- [X] T064 [US5] Write `e2e/journeys/act.journey.spec.ts`: act-01 to act-21, registered
- [X] T065 [P] [US5] Unit tests first for `lib/crm/activities.ts`: each section's platform query (Overdue, Today, Upcoming, Done), the week starting Monday, earlier today under Today

### Implementation for User Story 5

- [X] T066 [US5] Port the Activities page, conformed: `app/(app)/platform/[tenantKey]/activities/page.tsx` with `lib/crm/activities.ts`: Mine or Everyone, Open, Done or All, the type and the range, each section its own paged platform query on data-model.md Activity.schedule_from, Activity.is_done and Activity.done_at, the row actions visible and keyboard-reachable, the error state; the Unscheduled section hidden while it waits (act-01 to act-12; FR-071; spec Waiting)
- [X] T067 [US5] Port `components/crm/activities/activity-dialog.tsx`: data-model.md Activity.type (Task by default), Activity.owner, Activity.title, Activity.person and Activity.deal (both searched; the deal must be the person's; at least one), Activity.schedule_from, Activity.schedule_to (not before the start), Activity.location, Activity.comment, Activity.reminder_at (needs a start) and Activity.is_done (act-13 to act-16; FR-070)
- [X] T068 [US5] Port `components/crm/activity-timeline.tsx`, conformed: the composer (a Note by default, saved done, one per submission), Open and History as separate paged platform queries, the platform's "Stage changed" notes, and an activity logged on an application naming its prospect (act-17 to act-21; FR-072)
- [X] T069 [P] [US5] Add the sample's answers for activities and their filters in `lib/recruit/sample/respond.ts` (R13)

**Checkpoint**: journey `act` green.

---

## Phase 12: User Story 8 - Know the schools and partners prospects come from (Priority: P2, slice 2)

**Goal**: schools with their type, address, counselor, prospects, applications and timeline.

**Independent Test**: spec US8: create, find, edit and delete a school; add a prospect from it; log
a note on it (journey `sch`).

### Tests for User Story 8

- [X] T070 [US8] Write `e2e/journeys/sch.journey.spec.ts`: sch-01 to sch-19, registered
- [X] T071 [P] [US8] Unit tests first for `components/crm/organizations/school-type.ts` and the organizations calls of `lib/crm/api.ts`

### Implementation for User Story 8

- [X] T072 [US8] Port the list, conformed: `app/(app)/platform/[tenantKey]/schools/page.tsx` and `components/crm/organizations/organizations-table.tsx`: name search, the counselor and tag filters searched, 50 a page, the error state (sch-01 to sch-06; FR-040; data-model.md School.name, School.owner, School.tags)
- [X] T073 [US8] Port `components/crm/organizations/organization-dialog.tsx` and `components/crm/organizations/school-type.ts`: data-model.md School.name (required; "Already in use on this platform"), School.school_type, School.street, School.city, School.state, School.postal_code, School.country and School.owner (sch-07 to sch-09)
- [X] T074 [US8] Port the record, conformed: `app/(app)/platform/[tenantKey]/schools/[id]/page.tsx`: the header, Details, the Prospects and Applications tabs paged, a Timeline tab built on T068's timeline over data-model.md Activity.organization (sch-18, sch-19, new), the delete that keeps its records, the not-found and failure states (sch-10 to sch-19; FR-041)
- [X] T075 [P] [US8] Add the sample's answers for organizations and an organization's activities in `lib/recruit/sample/respond.ts` (R13)

**Checkpoint**: journey `sch` green.

---

## Phase 13: User Story 20 - Label records with shared tags (Priority: P3, slice 2)

**Goal**: one shared tag list, attached to prospects, schools and applications.

**Independent Test**: spec US20: create, rename, recolor, attach, create inline, filter, detach and
delete a tag; see a Viewer refused (journey `tag`).

### Tests for User Story 20

- [X] T076 [US20] Write `e2e/journeys/tag.journey.spec.ts`: tag-01 to tag-10, registered

### Implementation for User Story 20

- [X] T077 [US20] Port the tags, conformed: `app/(app)/platform/[tenantKey]/tags/page.tsx`, `components/crm/tags/tag-color-picker.tsx`, `components/crm/tags/tag-dialog.tsx` and `components/crm/tag-picker.tsx` (searched on the platform; Create only when no tag has that exact name): data-model.md Tag.name ("Already in use on this platform") and Tag.color; the Viewer's refusal; the sample's answers for tags (tag-01 to tag-10; FR-080; R13)

**Checkpoint**: slice 2 done: journeys `pro`, `act`, `sch` and `tag` green, the run named.

---

## Phase 14: User Story 4 - Move applications through the admissions funnel (Priority: P1, slice 3) 🎯 MVP

**Goal**: the admissions funnel set up in one click; applications opened, moved on the platform's
board and table, and closed enrolled or withdrawn.

**Independent Test**: spec US4: set up admissions on a platform with no funnel, open an
application from a prospect, move it on the board and the stepper, enroll one, withdraw one, reopen
one, delete one (journey `app`).

### Tests for User Story 4

- [X] T078 [US4] Write `e2e/journeys/app.journey.spec.ts`: app-01 to app-48 (no app-40), registered; app-44 to app-47 run first on a platform with no funnel
- [X] T079 [P] [US4] Unit tests first for `lib/recruit/admissions.ts` (the template, a resumable setup) and `lib/crm/deals.ts` (the board query, the move rules: enroll confirmed, withdraw with a reason, reopen confirmed)

### Implementation for User Story 4

- [X] T080 [US4] Port the board, conformed: `components/crm/deals/deal-board.tsx` and `components/crm/deals/deal-card.tsx` on the platform's board (`/deals/board/`; contracts/platform-api.md): each stage's count and totals, Show more on `has_more` (app-42), Stale from data-model.md Application.is_stale, the deadline badge from Application.expected_close_date, a drag moved at once and rolled back on refusal, a drop on Enrolled, on Withdrawn or out of a closed stage asking first, and "Move to…" reachable by keyboard and on a phone (app-03 to app-11, app-41; FR-051, FR-052, FR-054)
- [X] T081 [US4] Port `app/(app)/platform/[tenantKey]/applications/page.tsx` and `components/crm/deals/deals-table.tsx`: 50 a page, the status filter, counselor, source and tag searched on the platform, the platform's search on Board and Table, the view remembered (data-model.md "On the device"), keyboard-reachable rows, the error state (app-01, app-02, app-12 to app-17)
- [X] T082 [US4] Port `components/crm/deals/deal-dialog.tsx`: data-model.md Application.person (active prospects searched), Application.organization, Application.program, Application.term, Application.entry_type, Application.title (written until typed), Application.pipeline and Application.stage (open stages), Application.lead_source, Application.expected_close_date, Application.owner, Application.lead_value with Application.currency, and Application.description; prefilled from a prospect's or a school's tab (app-18 to app-27; FR-050)
- [X] T083 [US4] Port the record, conformed: `app/(app)/platform/[tenantKey]/applications/[id]/page.tsx`, `components/crm/deals/stage-stepper.tsx` and `components/crm/deals/lost-dialog.tsx`: the stepper and its confirmations on data-model.md Application.status, Application.lost_reason (required to withdraw) and Application.closed_at (cleared on reopen); Mark enrolled also setting the prospect Enrolled (app-43; FR-053); the fields of data-model.md Application.financial_aid, Application.scholarship and Application.tags; delete; the not-found and failure states (app-28 to app-39)
- [X] T084 [US4] Port `components/recruit/setup-admissions.tsx` and `lib/recruit/admissions.ts` (reference: The admissions template): data-model.md Funnel.is_default, Funnel.rotten_days, Stage.probability and Source.code as the template sets them; a failed step named and a second press finishing the rest; only an admin in Admin mode sees it (app-44 to app-48; FR-055)
- [X] T085 [P] [US4] Add the sample's answers for deals, the board, pipelines and stages in `lib/recruit/sample/respond.ts` (R13)

**Checkpoint**: journey `app` green; with Phases 3, 4, 10 and 11 this is the MVP.

---

## Phase 15: User Story 7 - See how the cycle is going (Priority: P2, slice 3)

**Goal**: the platform's own numbers for the cycle, never counted in the browser.

**Independent Test**: spec US7: every tile and panel against the platform's counts; the empty
platform's card; a failed panel (journey `fun`).

### Tests for User Story 7

- [X] T086 [US7] Write `e2e/journeys/fun.journey.spec.ts`: fun-01 to fun-19, registered
- [X] T087 [P] [US7] Unit tests first for `lib/crm/dashboard.ts`: the overview's numbers, due today and overdue as platform counts, up next in the platform's order

### Implementation for User Story 7

- [X] T088 [US7] Port the dashboard, conformed: `app/(app)/platform/[tenantKey]/dashboard/page.tsx`, `components/crm/dashboard/onboarding-card.tsx` (plain), `deals-by-stage-chart.tsx`, `won-lost-chart.tsx` (English months), `up-next-list.tsx` and `recent-lists.tsx`, with their data moved into `lib/crm/dashboard.ts`: full-bleed on `#f5f7fb`, the spinner alone, each panel's own error, English formats (fun-01 to fun-19; FR-085, FR-086)
- [X] T089 [P] [US7] Add the sample's answers for the overview and the dashboard's lists in `lib/recruit/sample/respond.ts` (R13)

**Checkpoint**: journey `fun` green.

---

## Phase 16: User Story 13 - Shape funnels and sources, and keep to recruit's own records (Priority: P2, slice 3)

**Goal**: funnels, stages and sources tuned by admins and CRM Managers; roles explained; recruit's
records kept apart.

**Independent Test**: spec US13: as an admin in Admin mode and as a CRM Manager, change funnels,
stages and sources; as a member be sent Home (journey `set`).

### Tests for User Story 13

- [X] T090 [US13] Write `e2e/journeys/set.journey.spec.ts`: set-01 to set-28, registered
- [X] T091 [P] [US13] Unit tests first for `components/crm/settings/utils.ts` (the slug rule) and `lib/crm/pipelines.ts` (default, delete and order rules)

### Implementation for User Story 13

- [X] T092 [US13] Port `app/(app)/platform/[tenantKey]/settings/page.tsx`, conformed: the seven tabs, `?tab=`, the access of FR-090 (admins in Admin mode; CRM Managers to Funnels, Sources and About; everyone else Home), and `main` over the sample (set-01 to set-05, set-22)
- [X] T093 [US13] Port `components/crm/settings/pipelines-tab.tsx`, conformed: data-model.md Funnel.name, Funnel.code (fixed), Funnel.is_default (Make default unflags the old one, set-08) and Funnel.rotten_days; data-model.md Stage.name, Stage.code, Stage.probability, Stage.outcome and Stage.sort_order (reordered by mouse and keyboard, rolled back on refusal); deletes refused while applications use them (set-06 to set-17; FR-056)
- [X] T094 [US13] Port `components/crm/settings/lead-sources-tab.tsx` (paged by the platform; data-model.md Source.name and Source.code) and `components/crm/settings/about-tab.tsx` ("This platform", the four roles, "Manage roles") (set-18 to set-21, set-23, set-24; FR-057, FR-091)
- [X] T095 [US13] Prove the scope scenarios set-25 to set-28 against T020, T040 and the sample seam (`lib/crm/app.ts`, `components/crm/scope-gate.tsx`, `lib/recruit/sample/respond.ts`), with the sample's answers for lead sources and the Settings reads (R13)

**Checkpoint**: slice 3 done: journeys `app`, `fun` and `set` green, the run named.

---

## Phase 17: User Story 6 - Publish a landing page and take sign-ups (Priority: P1, slice 4) 🎯 MVP

**Goal**: public pages built and published by admins, rendered by recruit's server with their own
link previews, and every submission filed by the platform as a prospect.

**Independent Test**: spec US6: create, map, route and publish a page; submit it signed out on a
phone; find the prospect, application, tags, note and email consent; submit twice, trip the
honeypot, unpublish (journeys `page`, `pub`).

### Tests for User Story 6

- [X] T096 [US6] Write `e2e/journeys/page.journey.spec.ts` (page-01 to page-32, page-37 to page-60, page-66) and `e2e/journeys/pub.journey.spec.ts` (pub-01 to pub-23, pub-27, pub-28, pub-33, pub-35), registered; pages and their prospects are `E2E`-named and swept; page-61 to page-65 come with Recruit (T133), page-33 to page-36, page-67 and pub-24 to pub-26 with US18, pub-29 to pub-32 with US21
- [X] T097 [P] [US6] Unit tests first for `lib/recruit/landing-pages.ts` (the address rule, the problems, publishing, a new page's defaults, where answers land, utm tags and click ids) and `lib/recruit/public-page.ts` (the public side's data, metadata and states)

### Implementation for User Story 6

- [X] T098 [US6] Run the public form probes (read and submit) in `scripts/probe.mjs` first and record them (R14)
- [X] T099 [US6] Port `lib/recruit/landing-pages.ts` (reference: Landing pages, the public side and Recruit): data-model.md Landing page.name, Landing page.slug (written from the title until edited, unique, fixed once made), Landing page.fields (the problems), Landing page.routing, Landing page.metadata (the page copy), Landing page.success_title and Landing page.success_message; a new page's defaults (FR-103) with the system question for data-model.md Prospect.email_consent (R11)
- [X] T100 [US6] Port the list, conformed: `app/(app)/platform/[tenantKey]/landing-pages/page.tsx`: paged and ordered by the platform, each row's count with its own error, the Published switch on data-model.md Landing page.is_published with the problems, Copy link, Open, Duplicate at an address the platform reports free, Delete; the controls for admins in Admin mode only (page-01 to page-16; FR-100)
- [X] T101 [US6] Port `components/recruit/landing-pages/landing-page-dialog.tsx`, conformed: the address following the title and checked on the platform, Program, Entry term, Funnel and Starting stage; no "From a brief" part until Recruit is set up (page-17 to page-21, page-60)
- [X] T102 [US6] Port the editor, conformed: `app/(app)/platform/[tenantKey]/landing-pages/[slug]/page.tsx` and `components/recruit/landing-pages/fields-editor.tsx`: the header, Content, Form (the system question a locked row), Routing and Share tabs, the plain problems list, Save and Published rules, read-only for anyone but an admin in Admin mode, the hero image over https, the live preview (no submit, no tags), and the unsaved-changes prompt (page-22 to page-32, page-37 to page-59, page-66; FR-101, FR-102)
- [X] T103 [US6] Write the public side: `app/(public)/layout.tsx`, `app/(public)/p/[tenantKey]/[slug]/page.tsx` with `generateMetadata`, `components/landing/landing-page-view.tsx` and `components/landing/landing-form.tsx` (ported), over `lib/recruit/public-page.ts`: per request from the platform's public read and the settings `proxy.ts` forwarded, the four states of contracts/public-side.md, the form's validation, honeypot, thank-you, errors, utm tags and click ids and the `email_consent` answer, the texts line only when the form asks for a phone or SMS consent, the footer, the phone layout, English only (pub-01 to pub-23, pub-27, pub-28, pub-33; FR-104 to FR-108)
- [X] T104 [P] [US6] Add the sample's answers for web forms, submissions and the public read on `main`, whose forms send nothing and say so, in `lib/recruit/sample/respond.ts` (page-58, pub-35; R13)

**Checkpoint**: journeys `page` and `pub` green for their ids so far.

---

## Phase 18: User Story 18 - Run events and taster courses (Priority: P3, slice 4)

**Goal**: event pages in their own time zone, and taster courses of short lessons beside the form.

**Independent Test**: spec US18: an event in another zone, published, signed up for and closed; a
course with lessons edited, published and read on a phone (journeys `page`, `pub`, `tst`).

### Tests for User Story 18

- [X] T105 [US18] Add page-33 to page-36 and page-67 to `e2e/journeys/page.journey.spec.ts`, pub-24 to pub-26 to `e2e/journeys/pub.journey.spec.ts`, and write `e2e/journeys/tst.journey.spec.ts` (tst-04 to tst-09, tst-11; tst-01 to tst-03 and tst-10 come with Recruit, T133), registered
- [X] T106 [P] [US18] Unit tests first for the event and lesson rules in `lib/recruit/landing-pages.ts`: the zone, open until the deadline else the start, the display format, the lesson limits

### Implementation for User Story 18

- [X] T107 [US18] Events in the editor (`app/(app)/platform/[tenantKey]/landing-pages/[slug]/page.tsx`) and on the public page (`components/landing/landing-page-view.tsx`): the Event switch (10:00 a week out in the chosen zone), Ends, Sign up by, Place, and a Time zone picker that keeps the event's zone when a date is edited (page-67, new), all in data-model.md Landing page.metadata; the date and time in the event's zone, and the form closed after the deadline, its sign-ups carrying data-model.md Application.event (page-33 to page-36, pub-24 to pub-26; FR-110)
- [X] T108 [US18] Port `components/recruit/landing-pages/lessons-editor.tsx` and the lessons in `components/landing/landing-page-view.tsx`: 2 to 6 lessons in data-model.md Landing page.metadata, their limits, numbered on the public page with the first open, one edge on a 390-pixel phone, and the course remembered on its sign-ups in data-model.md Application.course (tst-04 to tst-09, tst-11; FR-111)

**Checkpoint**: journeys `page`, `pub` and `tst` green for their ids so far.

---

## Phase 19: User Story 21 - Brand the pages and measure the ads (Priority: P3, slice 4)

**Goal**: pages in the school's brand; the school's ad tags loaded only with the visitor's consent.

**Independent Test**: spec US21: every Branding field in the preview and on a published page; a
Google tag and a Meta Pixel; a bad id refused; declined and accepted tags; one lead per sign-up
(journeys `brand`, `pub`).

### Tests for User Story 21

- [X] T109 [US21] Write `e2e/journeys/brand.journey.spec.ts` (brand-01 to brand-09) and add pub-29 to pub-32 to `e2e/journeys/pub.journey.spec.ts`, registered; the tags' requests are observed, never sent to Google or Meta from a test
- [X] T110 [P] [US21] Unit tests first for `lib/recruit/ad-tags.ts` (the id formats, the hosts, the consent gate, one lead per new submission) and `lib/recruit/org-settings.ts` (branding fallbacks; a write that unsets with `null`)

### Implementation for User Story 21

- [X] T111 [US21] Port `lib/recruit/org-settings.ts` and `components/recruit/settings/branding-tab.tsx`, conformed: data-model.md Recruit's settings.institutionName, Recruit's settings.logoUrl, Recruit's settings.accentColor and Recruit's settings.contactEmail, their validation and fallbacks; "of this platform" in the Settings description (brand-01 to brand-03, brand-08; FR-120)
- [X] T112 [US21] Ad measurement: data-model.md Recruit's settings.googleTagId, Recruit's settings.googleAdsLabel and Recruit's settings.metaPixelId in the tab (brand-04 to brand-07); `components/landing/ad-tags.tsx` loading nothing until Allow in a quiet footer line, the choice kept under data-model.md "On the device" (the ad-tag choice), never for a staff session or in the preview, one lead per submission the platform filed as new, and no form answer reaching a tag (brand-09, pub-29 to pub-32; FR-121)

**Checkpoint**: slice 4 done: journeys `page`, `pub`, `tst` and `brand` green for their ids so far, the
run named.

---

## Phase 20: User Story 9 - Work with the Chief of Staff (Priority: P2, slice 5)

**Goal**: the team's agent on Home and beside every page, acting through recruit's tool endpoint,
set up in one press.

**Independent Test**: spec US9: set up the Chief of Staff with the tool endpoint reachable over
https, ask for the brief, have it add a prospect, log a call and move an application, re-sync, use
the panel as a member (journeys `home`, `cos`).

### Tests for User Story 9

- [X] T113 [US9] Write `e2e/journeys/home.journey.spec.ts` (home-01 to home-26, the real chat) and `e2e/journeys/cos.journey.spec.ts` (cos-01 to cos-28), registered; cos-01 to cos-13 and cos-26 to cos-28 call the tool endpoint as the platform does, with the Chief of Staff's key, so they are deterministic; the journeys run against the build behind the tunnel (R10)
- [X] T114 [P] [US9] Unit tests first for `lib/mcp/protocol.ts`, `lib/mcp/budget.ts`, `lib/mcp/tools.ts` (each tool's inputs, refusals and platform calls over a stubbed fetch), `lib/recruit/agent-setup.ts` (the steps in order, a run resumed from the saved agent, the key held only in memory) and `lib/recruit/agent-turn.ts`

### Implementation for User Story 9

- [X] T115 [US9] Run the setup probes in `scripts/probe.mjs` (the token, policy and agent routes from recruit's origin; the platform reaching an https tool endpoint) first and record them (R14)
- [X] T116 [US9] Port the tool endpoint, conformed (R5; contracts/tool-endpoints.md): `lib/mcp/protocol.ts`, `lib/mcp/tools.ts` (28 tools) and a new `lib/mcp/budget.ts` as pure modules, and `app/api/mcp/[tenantKey]/route.ts`: the key forwarded as `Api-Token`, the settings and the scope read with it on every call, nothing kept between calls, the budget (300 by default), `main` refused; no tool sets data-model.md Prospect.opted_out, Prospect.email_consent, Prospect.sms_consent, Prospect.found or Prospect.conversations (FR-154); `create_prospect` refuses an email on file and a handle-only person (find-18); the reads use the platform's filters and paging (FR-153, FR-155)
- [X] T117 [US9] Port the setup to the browser: `lib/recruit/agent-setup.ts` (from `lib/recruit/agent.ts`; reference: The agents, outreach and finding), `components/recruit/chief-of-staff/setup-card.tsx` and `components/recruit/settings/chief-of-staff-tab.tsx`: data-model.md Recruit's settings.agentId (saved at once), Recruit's settings.mcpServerId, Recruit's settings.setupCompletedAt, Recruit's settings.toolsAccess and Recruit's settings.institutionName; the https check with no configuration names; re-sync's warning; an existing agent; `main` refused; the agent made available to members (home-12 to home-17, cos-14 to cos-25; FR-152, FR-156)
- [X] T118 [US9] Port Home and the panel, conformed: `app/(app)/platform/[tenantKey]/page.tsx`, `components/recruit/chief-of-staff/chat.tsx`, `brief.tsx`, `assistant-panel.tsx` and `lib/recruit/use-agent-permissions.ts`: the conversation, New conversation (a fresh thread in the panel too), Today and the panel remembered under data-model.md "On the device" (`recruit.home.brief`, `recruit.assistant.open`), the brief from the platform's counts with each part's own error, a refused member told so and never signed out (home-01 to home-11, home-18 to home-26; FR-150, FR-151)
- [X] T119 [P] [US9] Add the sample's answers for Home on `main` (no agent; the brief's numbers) in `lib/recruit/sample/respond.ts` (home-18, home-23, home-24; R13)

**Checkpoint**: journeys `home` and `cos` green.

---

## Phase 21: User Story 11 - Act on what needs you (Priority: P2, slice 5)

**Goal**: everything an agent prepared, waiting for a person.

**Independent Test**: spec US11: a seeded handoff, draft, shortlist and unpublished page, seen as a
counselor and as an admin in Admin mode; a handoff closed (journey `need`).

### Tests for User Story 11

- [X] T120 [US11] Write `e2e/journeys/need.journey.spec.ts`: need-01 to need-16, registered; the items are seeded through the platform with their markers
- [X] T121 [P] [US11] Unit tests first for `lib/recruit/use-needs-you.ts` with `lib/recruit/needs-you-query.ts` (each kind paged by the platform; who sees what) and `components/recruit/needs-you/review.ts`

### Implementation for User Story 11

- [X] T122 [US11] Port `app/(app)/platform/[tenantKey]/needs-you/page.tsx` and `lib/recruit/use-needs-you.ts`, conformed: four lists of data-model.md Activity.handoff, Activity.follow_up and Activity.shortlist and the unpublished pages, paged by the platform and refreshed every minute; a counselor's own items and every shortlist until the "no counselor" filter ships (spec Waiting); the spinner; each list's own error; the empty copy naming shortlists; Done on a handoff (need-01 to need-15; FR-170, FR-171)
- [X] T123 [P] [US11] Add the sample's answers for the markers on `main` ("Nothing needs you") in `lib/recruit/sample/respond.ts` (need-16; R13)

**Checkpoint**: journey `need` green.

---

## Phase 22: User Story 12 - Reach out with a person's approval (Priority: P2, slice 5)

**Goal**: the Chief of Staff drafts who is due; a person sends, only with consent, inside quiet
hours, and never after an opt-out.

**Independent Test**: spec US12: daily outreach scheduled and run; who got a draft and why; one
email and a batch approved through the mail stand-in; a hand send; a discard; refusals inside
quiet hours and without consent (journeys `out`, `sched`, `conn`).

### Tests for User Story 12

- [X] T124 [US12] Write `e2e/journeys/out.journey.spec.ts` (out-01 to out-37, out-39, out-40), `e2e/journeys/sched.journey.spec.ts` (sched-01 to sched-06, and sched-13 once T128 adds it) and `e2e/journeys/conn.journey.spec.ts` (conn-01 to conn-06, conn-12, conn-13), registered; the cadence tests call `list_outreach_due` through the tool endpoint over seeded prospects, and the sends go to the mail stand-in (R10)
- [X] T125 [P] [US12] Unit tests first for `lib/recruit/outreach.ts` (the cadence), `lib/recruit/follow-ups.ts` (who may be written to, consent included), `lib/recruit/quiet-hours.ts`, `lib/recruit/outbox.ts` (the states, the claim, the rechecks) and `components/recruit/needs-you/review.ts`

### Implementation for User Story 12

- [X] T126 [US12] Run the agent-turn probe in `scripts/probe.mjs` (a one-shot turn from recruit's origin) first and record it; while it fails, Approve and send stays hidden and says why (R4, R14; spec Waiting)
- [X] T127 [US12] Port `lib/recruit/outreach.ts` and `lib/recruit/follow-ups.ts`, conformed: the cadence of FR-173; email consent required on data-model.md Prospect.email_consent (FR-174, FR-175); the link check catching bare domains (FR-178); the allowance of data-model.md Recruit's settings.dailyDrafts; and `list_outreach_due`, `queue_message` and `queue_event_messages` in `lib/mcp/tools.ts` on them, writing data-model.md Activity.follow_up (out-01 to out-16)
- [X] T128 [US12] Write `lib/recruit/quiet-hours.ts`: the window of data-model.md Recruit's settings.sendWindow in the zone of Recruit's settings.timeZone, which has no default; add sched-13 to spec.md in the same change (new: with no time zone set, Approve and send, daily outreach and saved searches ask for it first) (out-39; FR-177; R11)
- [X] T129 [US12] Port the review and send in the browser, conformed: `components/recruit/needs-you/follow-up-dialog.tsx`, `components/recruit/needs-you/approve-all-dialog.tsx` and `lib/recruit/outbox.ts`, with a new `lib/recruit/agent-turn.ts` sending through the SDK's chat transport (R4): the states and claim of data-model.md Activity.follow_up, the rechecks of consent, address and Do not contact at the press, quiet hours, Approve and send only for an admin in Admin mode, the batch's progress and stop, Open in mail app, Mark sent, Discard, Copy, the 900-character counter and the found-person line (out-17 to out-37, out-39, out-40; FR-176 to FR-178)
- [X] T130 [US12] Port Settings → Schedule's daily outreach, conformed: `components/recruit/settings/schedule-tab.tsx` and `lib/recruit/schedule.ts`: the run at 8:00 in the school's zone (the UTC note), the platform's task list, Drafts a day on data-model.md Recruit's settings.dailyDrafts, and the time zone and window fields of Recruit's settings.timeZone and Recruit's settings.sendWindow (sched-01 to sched-06, sched-13; FR-172)
- [X] T131 [US12] Port Settings → Connectors' mail card and the sending agent's setup to the browser, conformed: `components/recruit/settings/connectors-tab.tsx` and `lib/recruit/outbox.ts`: data-model.md Recruit's settings.outboxAgentId, Recruit's settings.mailConnector and Recruit's settings.mailingAddress; the connector taken off the Chief of Staff; recruit's own tools refused as a mail connector; every control disabled for anyone but an admin, the postal address included (conn-01 to conn-06, conn-12, conn-13)

**Checkpoint**: slice 5 done: journeys `home`, `cos`, `need`, `out`, `sched` and `conn` green for
their ids so far, the run named.

---

## Phase 23: User Story 10 - Answer students with Recruit (Priority: P2, slice 6)

**Goal**: the agent students talk to, in public, honest about being an AI, acting only through its
four tools, set up and tuned by admins.

**Independent Test**: spec US10: set up Recruit on a platform that limits keys by role, upload a
document, list a site; signed out, ask, sign up, opt out and ask for a counselor; find each result;
an unlisted site refused (journeys `chat`, `rec`, `page`, `tst`).

### Tests for User Story 10

- [X] T132 [US10] Write `e2e/journeys/chat.journey.spec.ts` (chat-01 to chat-23, signed out) and `e2e/journeys/rec.journey.spec.ts` (rec-01 to rec-38, no rec-12 or rec-22), registered; rec-01 to rec-16 call Recruit's tool endpoint as the platform does, with Recruit's key
- [X] T133 [US10] Add page-61 to page-65 to `e2e/journeys/page.journey.spec.ts` and tst-01 to tst-03 and tst-10 to `e2e/journeys/tst.journey.spec.ts`, registered
- [X] T134 [P] [US10] Unit tests first for `lib/mcp/student-tools.ts` (each tool's arguments, limits and refusals over a stubbed fetch), Recruit's path through `lib/recruit/agent-setup.ts`, and `lib/recruit/draft-page.ts`

### Implementation for User Story 10

- [X] T135 [US10] Run the probes for Recruit in `scripts/probe.mjs` (keys limited by role, an agent turn from recruit's origin) first and record them (R14)
- [X] T136 [US10] Port Recruit's tool endpoint, conformed: `app/api/mcp/[tenantKey]/recruit/route.ts` and `lib/mcp/student-tools.ts` (contracts/tool-endpoints.md): the key, settings and scope on every call, the budget, `main` refused, no in-memory write limit (spec Waiting); `book_visit` filing as the page's form would (FR-133); the visit and the inquiry written with data-model.md Activity.booking and Activity.inquiry; data-model.md Prospect.email_consent set only where empty; the opt-out marking the CRM app's copy through `lib/recruit/crm-app.ts`; handoffs routed by data-model.md Recruit's settings.counselors and Recruit's settings.handoffCounselorId, one open per person; the argument limits and failures (rec-01 to rec-11, rec-13 to rec-16; FR-132)
- [X] T137 [US10] Port Recruit's setup to the browser through `lib/recruit/agent-setup.ts` (reference: Recruit's setup): data-model.md Recruit's settings.studentAgentId, Recruit's settings.studentMcpServerId, Recruit's settings.studentSetupCompletedAt and Recruit's settings.studentVoice; refused without role-limited keys and on `main`; every step's outcome in the setup log, failures included; Run setup again; a voice save keeping the institution's name (rec-17 to rec-21, rec-23 to rec-25, rec-28, rec-37, rec-38; FR-130, FR-135)
- [X] T138 [US10] Port `app/(app)/platform/[tenantKey]/recruit/page.tsx` and `components/recruit/agent-frame.tsx`, conformed: the nine tabs, the SDK's tabs as shipped with a failed grant read shown, Website (the chat page, data-model.md Recruit's settings.websiteOrigins, the launcher's line), Handoffs (a removed program written as `null` to data-model.md Recruit's settings.counselors), Channels, the spinner (rec-26, rec-27, rec-29 to rec-36; FR-134, FR-136)
- [X] T139 [US10] Port the public chat: `app/(embed)/chat/[tenantKey]/page.tsx` (a server component with `generateMetadata`, noindex), `components/chat/public-chat.tsx` and `public/embed.js`: the AI notice, the greeting and starters, no staff session, every extra feature off, the page's context, no band inside a page, each turn's metadata, the page's own words in English, the launcher, and the frame rule from `proxy.ts` (chat-01 to chat-23; FR-131, FR-134)
- [X] T140 [US10] Port drafting to the browser: `lib/recruit/draft-page.ts` asking Recruit through `lib/recruit/agent-turn.ts`; "From a brief" in the New dialog, saved with the dialog's funnel, stage, program and term (page-61 to page-65; FR-114); "Draft the course" (tst-01 to tst-03); Recruit answering from a lesson (tst-10)
- [X] T141 [P] [US10] Add the sample's answers for Recruit's page and settings on `main` in `lib/recruit/sample/respond.ts` (rec-38; R13)

**Checkpoint**: journeys `chat` and `rec` green, and `page` and `tst` whole.

---

## Phase 24: User Story 19 - Read every conversation and the scoreboard (Priority: P3, slice 6)

**Goal**: what Recruit said and did, and the numbers the platform records.

**Independent Test**: spec US19: Conversations and a transcript from the list, a handoff and a
prospect; each tile against the platform's records (journeys `conv`, `score`).

### Tests for User Story 19

- [X] T142 [US19] Write `e2e/journeys/conv.journey.spec.ts` (conv-01 to conv-09) and `e2e/journeys/score.journey.spec.ts` (score-01 to score-09), registered
- [X] T143 [P] [US19] Unit tests first for `lib/recruit/scoreboard.ts`: stage moves from "Stage changed" notes, the windows, office hours in the school's zone, "Not recorded" against an error

### Implementation for User Story 19

- [X] T144 [US19] Port `app/(app)/platform/[tenantKey]/conversations/page.tsx` and `.../conversations/[sessionId]/page.tsx`, conformed: Recruit's chats for admins in Admin mode, a transcript with its sources and actions and its time in English, the failure copy, a member's way back to Home, `main` over the sample (conv-01 to conv-09; FR-210)
- [X] T145 [US19] Port `app/(app)/platform/[tenantKey]/scoreboard/page.tsx` and `lib/recruit/scoreboard.ts`, conformed: the eight tiles, office hours in the zone of data-model.md Recruit's settings.timeZone, a failed read shown as an error, "Where students are talking" (score-01 to score-09; FR-211)
- [X] T146 [P] [US19] Add the sample's answers for Conversations, a transcript and the scoreboard's reads in `lib/recruit/sample/respond.ts` (conv-04, conv-09, score-09; R13)

**Checkpoint**: slice 6 done: journeys `chat`, `rec`, `page`, `tst`, `conv` and `score` green, the
run named.

---

## Phase 25: User Story 17 - Find students and keep the ones who fit (Priority: P3, slice 7)

**Goal**: public posts read through the limited Apify connector, a person's pick, the one hand-sent
first message, profiles read on the found channel only, published contacts emailed, all off until
the basis is written.

**Independent Test**: spec US17: with a basis and the Apify stand-in, propose a shortlist, keep one
and pass one, check the prospect, tag and CRM-app copy, enrich, mark Do not contact, and save, run
and delete a saved search (journeys `find`, `enr`, `sched`, `conn`).

### Tests for User Story 17

- [X] T147 [US17] Write `e2e/journeys/find.journey.spec.ts` (find-01 to find-29) and `e2e/journeys/enr.journey.spec.ts` (enr-01 to enr-11), and add sched-07 to sched-12 to `e2e/journeys/sched.journey.spec.ts` and conn-07 to conn-11 to `e2e/journeys/conn.journey.spec.ts`, registered; the searches read the Apify stand-in (T014), and the shortlist tools are called through the tool endpoint
- [X] T148 [P] [US17] Unit tests first for `lib/recruit/found.ts` (handles, limits, expiry, the added lines), `lib/recruit/connectors.ts` (pinned, a key kept per person), `lib/recruit/crm-app.ts` (the keep path) and the saved searches in `lib/recruit/schedule.ts`

### Implementation for User Story 17

- [X] T149 [US17] Port `lib/recruit/found.ts` and the tools `shortlist_found_students` and `add_found_prospects` in `lib/mcp/tools.ts`, conformed: off without data-model.md Recruit's settings.foundBasis; the limits and expiry of data-model.md Activity.shortlist (FR-191); the published contact's email lines and postal address (FR-195); the first message's line, its channel and its length (FR-197) (find-01 to find-07, find-15 to find-18, find-26 to find-29)
- [X] T150 [US17] Port `components/recruit/needs-you/shortlist-dialog.tsx` to the browser, conformed: Add selected making Inquiry prospects with data-model.md Prospect.found and Prospect.unique_id (`<platform>:<handle>`) and the tag "Found on <channel>", their CRM-app copy through `lib/recruit/crm-app.ts` (FR-196), Discard all, the failures, and a student kept again whose copy carries Do not contact (find-08 to find-14, find-19 to find-25; FR-192)
- [X] T151 [US17] Port enrichment to the browser: `components/recruit/found-card.tsx` with a new `lib/recruit/enrich.ts` (one Chief of Staff turn through `lib/recruit/agent-turn.ts`) and the tool `enrich_found_prospect`: the profile in data-model.md Prospect.found, its limits, the timeline note, and the refusals (enr-01 to enr-11; FR-193)
- [X] T152 [US17] Port `components/recruit/settings/saved-searches.tsx` with `lib/recruit/schedule.ts`: program, area, class year, how often, channels and where to look, Run now and Delete, every day or every Monday at 7:00 in the school's zone (sched-07 to sched-12; FR-194)
- [X] T153 [US17] Port Connectors' finding card in `components/recruit/settings/connectors-tab.tsx` and `lib/recruit/connectors.ts`: data-model.md Recruit's settings.foundBasis (empty turns finding off), the limited Apify address to copy (reference: Channels), the warnings for an unlimited connector and a per-person key, Share the key, and the status read's failure shown (conn-07 to conn-11; FR-190)

**Checkpoint**: slice 7 done: journeys `find`, `enr`, `sched` and `conn` whole and green, the run
named.

---

## Phase 26: User Story 25 - Try recruit on the community platform, start or join a platform, and set it up (Priority: P3, slice 8)

**Goal**: the whole app on synthetic data on `main`, nothing reaching the platform; the preview, the
free checkout and the first run.

**Independent Test**: spec US25: as a community-only user walk every page of the sample in Admin
mode, try a write and follow Upgrade for free; open another platform's address and join; finish
setup as a new admin; answer a member's form (journeys `smp`, `house`).

### Tests for User Story 25

- [X] T154 [US25] Write `e2e/journeys/smp.journey.spec.ts` (smp-01 to smp-16, as the community-only user; it writes nothing to `main` and fails if any request reaches main's records) and `e2e/journeys/house.journey.spec.ts` (house-01 to house-24), registered
- [X] T155 [P] [US25] Unit tests first for `lib/recruit/sample/respond.ts` over every read recruit makes (contracts/platform-api.md) and `lib/iblai/house-journeys.ts` (the free checkout's address pinned byte for byte; reference: Sign-in, storage and the shell)

### Implementation for User Story 25

- [X] T156 [US25] Finish the sample in `lib/recruit/sample/respond.ts` and `lib/recruit/sample/data.ts`: audit every read of contracts/platform-api.md for a sample answer, recruit's settings read from the sample on `main`, Settings, Conversations, Scoreboard and Recruit opening over it, no first run on `main`, and a write opening the upgrade dialog with no toast (smp-01 to smp-16; FR-220, FR-221)
- [X] T157 [US25] Port the house pieces, conformed: `components/house/first-run-gate.tsx` (once a session; a failed check says so with Try again), `app/(app)/platform/[tenantKey]/onboarding/[[...agentId]]/page.tsx` with `components/house/onboarding-page.tsx` (inside the shell), `components/house/organization-preview.tsx`, `components/house/upgrade-modal.tsx` and `components/house/sample-notice.tsx` (announced) (house-01 to house-24; FR-222 to FR-224)

**Checkpoint**: journeys `smp` and `house` green.

---

## Phase 27: User Story 24 - Use recruit on a phone (Priority: P3, slice 8)

**Goal**: every page and control at 390 × 844.

**Independent Test**: spec US24: every page from the sheet, the panel, the switch, search, and the
safe area on a notched phone (journey `mob`).

### Tests for User Story 24

- [X] T158 [US24] Write `e2e/journeys/mob.journey.spec.ts`: mob-01 to mob-09 on the 390 × 844 project, registered

### Implementation for User Story 24

- [X] T159 [US24] Finish the phone layout across the shell (`components/crm/app-sidebar.tsx`, `components/crm/top-bar.tsx`, `components/crm/breadcrumbs.tsx`, `components/recruit/chief-of-staff/assistant-panel.tsx`): the sidebar as a sheet (mob-01), the switch and the credit badge in the profile menu (mob-02, with T035), the Chief of Staff toggle's name (mob-03), the panel over the page inside the safe area (mob-04, mob-05; reference: Sign-in, storage and the shell), truncating breadcrumbs (mob-06), search from the sheet (mob-07), the sample notice wrapping (mob-08), the onboarding canvas (mob-09) (FR-252)

**Checkpoint**: slice 8 done: journeys `smp`, `house` and `mob` green, the run named.

---

## Phase 28: User Story 26 - Use recruit as a desktop or mobile app (Priority: P4, slice 9)

**Goal**: the Tauri shells around the deployed recruit, signing in through the system, and the
platform lock and purchase rules.

**Independent Test**: spec US26: the smoke test on each desktop, the macOS VM, the phone touch
tests, a cold-start deep link, an outside link, a locked build (journey `nat`, run by the shell
tests).

### Tests for User Story 26

- [X] T160 [US26] Register nat-01 to nat-09, nat-11, nat-12 and nat-15 to nat-26 in `e2e/coverage.json` against the shell tests that prove them (`scripts/shell-test.sh` and its per-OS siblings), with nat-21 to nat-25 also as browser tests in `e2e/journeys/nat.journey.spec.ts` that stub the shell's commands

### Implementation for User Story 26

- [X] T161 [US26] Port `src-tauri/` (Cargo files, `tauri.conf.json`, capabilities, `src/lib.rs`, `build.rs`, `gen/android`, `gen/apple`), conformed (contracts/native-links.md): identity, the deployed host as `devUrl` and `frontendDist` with no dev hook, the allowed hosts with ibl.ai added (nat-02), the network status command answered (nat-17), the iOS URL scheme committed (nat-20) (FR-260)
- [X] T162 [US26] Read the shell's commands at start in a new `lib/iblai/native.ts`: the platform lock (`get_locked_tenant`) in `components/tenant-redirect.tsx`, `components/crm/user-menu.tsx` and the platform layout (nat-21 to nat-24), the SDK's restriction notice on an iOS build without in-app purchase (nat-25), the checkout opened outside the app (nat-15, nat-26) (FR-261, FR-262)
- [X] T163 [P] [US26] Port `public/sw.js` with the offline notice from the catalog (nat-16) and the update toast (nat-18), and write `public/manifest.webmanifest` naming Recruit with icons of 192, 512 and 1024 pixels and one theme color (nat-19; FR-263)
- [X] T164 [US26] Port the shell tests and workflows: `scripts/shell-test.sh`, `scripts/shell-test.ps1`, `scripts/shell-test-ios.sh`, `scripts/shell-test-android.sh`, `scripts/shell-test-clear.sh` and `.github/workflows/tauri-*.yml`; `pnpm shell:smoke` passes on each desktop (nat-01 to nat-09, nat-11, nat-12; FR-273)
  - 2026-12-18: of the workflows only `tauri-check.yml` stays. `main`'s pull request #1 (178bdf5) removed the six build and release workflows as unused, and the maintainer dropped them here too so R12's merge keeps that removal; the bundles are built by hand with the `tauri:build` scripts (`README.md`).
- [ ] T165 [US26] (maintainer) Prove the desktop app in a macOS VM and run the iOS and Android touch tests on devices with `scripts/shell-test-ios.sh` and `scripts/shell-test-android.sh`, recorded in the hand-over

**Checkpoint**: slice 9 done: the shells' smoke and touch tests pass, the macOS VM run recorded.

---

## Phase 29: Polish & cross-cutting concerns

- [X] T166 Run every journey (`e2e/playwright.config.ts`) against the build that would ship: all 731 checkpoints, the pending ones listed with their Waiting rows, and the run named in the hand-over (SC-001)
  - 2026-12-16, on build `2LPLsc8qbmyVAmTpRC7zJ` (465fb79 plus the working tree, `NEXT_PUBLIC_APP_URL=http://localhost:3006 NEXT_PUBLIC_SIS_URL=https://sis.iblai.me`), headless Chrome, Playwright 1.65.1, one worker, with `--retries=1` because the host's network kept changing under Chrome: 781 tests in 3.4 h, 750 passed at once and 10 on their retry (act-06, act-11, act-16, app-45, cos-17, out-18, rec-28, set-20, set-21, sis-35; every first attempt's trace holds `net::ERR_NETWORK_CHANGED`), 9 skipped (the pending ones), 12 failed: the eleven https-only checkpoints on their https precondition, and sis-09, hit by the network on both attempts and passing alone afterwards. The https set has not run on this build.
  - 2026-12-16, ~23:50: a second full run, on build `aOgY4OjTTGhZ-WomzlXzf` (the security headers, T175), was stopped at 240 passed when the maintainer retired Playwright e2e (constitution 4.0.0). The only tests to have failed both attempts were enr-02, enr-07, find-02 and find-04, four of the https-only checkpoints, which fail at http by design. It is a partial run, not a release run.
- [ ] T167 Drive the whole-app touch test live with `npx @playwright/cli@latest`, headless Chrome, one command at a time, at 1440 and at 390 pixels, as an admin, a member and a signed-out visitor; read SC-010's timings on staging, unthrottled (quickstart §6)
  - 2026-12-16: the live passes of 2026-12-09 ran under constitution 3.1.0's rule (headless Chrome at the https address). What stays open, SC-010's timings on recruit's staging deployment, is read through `claude --chrome` in the Chrome profile kept for tests (constitution 4.0.0, T176).
- [X] T168 [P] Run `pnpm e2e:coverage` for the release: every route of spec.md's inventory has its journey, the density and the line reach hold (SC-002, SC-011)
- [X] T169 [P] Review spec.md's "Waiting on the Platform and the SDK" row by row: drop what shipped, add pull request links, and confirm every pending checkpoint has its row
- [X] T170 [P] Audit the copy in `messages/en.json`: `pnpm copy:check` clean; nothing says "tenant", or "organization" for the platform, or "the university" where the institution's name or "the school" belongs (FR-243)
- [X] T171 Remove every SDK workaround whose fix the pinned SDK now carries (T023, T045: `components/radix-pointer-events-guard.tsx`, the muted logging in `providers/iblai-providers.tsx`, strict mode in `next.config.ts`), re-running every journey
- [ ] T172 (maintainer) Release 0.2.0 from `revamp` (`package.json`) when the maintainer decides, one step above `main`'s 0.1.0 (R12)
  - 2026-12-16: 0.2.0 is written where the version lives (`package.json`, `src-tauri/tauri.conf.json`, `src-tauri/Cargo.toml`, its entry in `src-tauri/Cargo.lock`, `src-tauri/AppxManifest.xml`); `main` still holds 0.1.0. The merge into `main` and the deployment stay the maintainer's. `LICENSE` is `main`'s, unchanged, and `README.md` is `main`'s brought to the rebuild, so the merge of R12 drops neither and Settings › About's link to the README lands.
  - 2026-12-18: `CHANGELOG.md` is `main`'s with a 0.2.0 entry above its 0.1.0 one, so the merge keeps it; the entry's date is the day it was written and moves to the day the merge lands. The six Tauri workflows `main` removed are gone here too (T164).
- [X] T173 Sign each journey account in with its password only when a test first needs it, one at a time, and keep its session in `e2e/.auth/` while the sign-in app's own session lasts, at any of recruit's addresses; never send a password again that the sign-in app stopped (`e2e/fixtures/sign-in.ts`, `pnpm e2e:sign-in`, and `pnpm e2e:sign-in:by-hand` while its bot check refuses a headless browser; `pnpm e2e:accounts` at plus-addresses of `E2E_INBOX` when set; in place of `e2e/auth.setup.ts`'s six sign-ins on every run)
- [X] T174 Keep each answer to the public side's platform reads 60 seconds in the server's memory and a failed read never (constitution 3.1.0; FR-104, pub-04; `lib/iblai/kept.ts`, `proxy.ts`, `lib/recruit/public-page.ts`), and make the journeys that change a public page's settings or form, then open it, live with the minute
- [X] T175 Send `X-Content-Type-Options`, `Referrer-Policy` and `Permissions-Policy` on every response, as the SIS and the CRM do, without their `X-Frame-Options`, which would refuse the chat's and the landing pages' frames (FR-016, nav-22; `next.config.ts`, `__tests__/next-config.test.ts`)
  - 2026-12-16: `__tests__/next-config.test.ts` failed, then passed; nav-22 (Playwright, before the switch) failed on a build without the rule (`XE3qRH1U6-96qvaPk6drY`) and passed with nav-21 on `aOgY4OjTTGhZ-WomzlXzf`; `curl` showed the three headers and no `X-Frame-Options` on a page, the public chat, a `public/` script, the manifest, the tool endpoint's 405 and a 404. Open until a Chrome pass drives nav-21 and nav-22 and opens the pages (constitution 4.0.0).
  - 2026-12-18, the Chrome pass of T176's note: nav-22's three headers, and no `X-Frame-Options` or `X-Powered-By`, on a signed-in page, the public chat, a build chunk, `/sw.js`, the tool endpoint's 405, the manifest, a 404 and a landing page; nav-21's page refused in a frame on another origin (`127.0.0.1:3999`), where a landing page framed beside it rendered.
- [X] T176 Carry constitution 4.0.0's Principle VI: e2e is a Claude-driven Chrome pass through `claude --chrome` (every touched checkpoint in full, every sidebar page as an admin and as a member with the console and network read), the journey files are its written steps and nothing runs them, and each test account has its own Chrome profile signed in by the maintainer (quickstart §4–§6, features 002's and 003's quickstarts, `plan.md`, `README.md`, the header of `e2e/playwright.config.ts`, and `package.json` without the scripts that run Playwright)
  - 2026-12-18: the first pass under it, on build `a6u1MO7if_5X9ii8BP1FW` (6e38d25, `VERCEL=1 NEXT_PUBLIC_APP_URL=http://localhost:3006 NEXT_PUBLIC_SIS_URL=https://sis.iblai.me`), on `searchcraft`.
    - As the admin (`e2e-adm-…`):
      - nav-21 and nav-22 (T175).
      - auth-22: the memberships read and the join answered 500 from the first request, in a tab opened from the app. "Recruit couldn’t load your platforms" showed after 37 s, never sent to sign in and keeping the session; Try again opened Prospects.
      - The tags by name on a prospect's record, the Prospects list, an application's card and the Schools list (tag-09, pro-02, app-04, sch-02).
      - sw-10's follow with the stored platform set to `main` in one tab and the follow's navigations counted and cancelled: one navigation for a lone trailing space; the notice for a typed name and for a held save; one navigation once the draft was dropped or the save refused; Go at once on each click.
      - Every sidebar page, and the SDK's Invites and Organization settings.
      - The chat and a landing page signed out.
      - Home, Prospects, Applications, Settings and the chat at 390 px.
    - As the member (`e2e-mem-…`): every sidebar page, and Home and Prospects at 390 px.
    - No request failed and no console error showed, except the member's `core/user-groups` 403 on Notifications, already in spec.md's "Waiting on the Platform and the SDK".
    - Requests were read from Resource Timing. "Set up admissions" ran on `searchcraft` for app-04, and every record the pass made was deleted.

---

## Dependencies & Execution Order

### Phase dependencies

- **Setup (Phase 1)** first; **Foundational (Phase 2)** next, and it blocks every story phase.
- **Slices in order**, each ending green before the next starts:
  1. Phases 3–9: US1 → US2 → US15, US16, US14, US22, US23 (the last five in any order after US2)
  2. Phases 10–13: US3, US5, US8, US20 (US5's timeline before US8's Timeline tab, T074)
  3. Phases 14–16: US4 (Set up admissions before any application journey), US7, US13
  4. Phases 17–19: US6, then US18 and US21
  5. Phases 20–22: US9 (the tool endpoint and the agent turn), then US11 and US12
  6. Phases 23–24: US10 (needs US6's pages and US18's lessons), then US19
  7. Phase 25: US17 (needs US9's tool endpoint, US11's shortlist list, T060's CRM-app copy)
  8. Phases 26–27: US25 (needs every read in place), US24
  9. Phase 28: US26
- **Polish (Phase 29)** last.

### Inside each story phase

- Tests first (the journey and the unit tests), then the probes, then the ports, then the sample's
  answers; the phase ends with its checkpoint line.
- A shared file is touched by one task at a time: `lib/mcp/tools.ts` (T116, T127, T149, T151),
  `lib/recruit/sample/respond.ts` (every sample task), `e2e/coverage.json` (every journey task).

### Cross-story links

- `lib/recruit/agent-turn.ts` (T129) serves Approve and send, drafting (T140) and enrichment (T151).
- `lib/recruit/crm-app.ts` (T060) serves Do not contact (US3), Recruit's opt-out (T136) and keeping
  found students (T150).
- `lib/recruit/quiet-hours.ts` (T128) serves Approve and send (US12), saved searches (T152) and the
  scoreboard's office hours (T145).

## Parallel Example: User Story 3

```bash
# With the journey written (T053), these run together:
Task: "T054 Unit tests first for lib/recruit/fields.ts, vocabulary.ts, crm-app.ts, hooks/use-members.ts and lib/crm/api.ts's persons calls"
Task: "T063 Add the sample's answers for persons, a person, search and members"
# Then the ports that touch different files:
Task: "T055 Port lib/recruit/fields.ts and lib/recruit/vocabulary.ts"
Task: "T057 Pick counselors by search: hooks/use-members.ts and components/crm/owner-select.tsx"
```

## Parallel Example: Phase 2

```bash
Task: "T009 Port the copy check as pnpm copy:check"
Task: "T010 Wire next-intl to the one English catalog"
Task: "T011 Write the Playwright config, auth setup and the axe and console fixture"
Task: "T012 Port the journey-registry check"
Task: "T013 Port the accounts script"
Task: "T014 Build the Apify and mail stand-ins"
Task: "T015 Write scripts/probe.mjs"
```

## Implementation Strategy

### MVP first

1. Phases 1 and 2.
2. Slice 1's US1 and US2, then slice 2's US3 and US5, slice 3's US4 and slice 4's US6: the six P1
   stories. Stop and validate: a school can sign in, keep prospects, log the work, move
   applications through the funnel, and take sign-ups from a published page.
3. Demo the MVP from staging.

### Incremental delivery

Each slice ends green and named (constitution VI) and can be shown on its own: the shell and its
quality (slice 1), the records (2), the funnel (3), the public side (4), the Chief of Staff and
outreach (5), Recruit (6), finding (7), the sample and the phone (8), the native apps (9).

### Notes

- [P] tasks touch different files and depend on nothing unfinished.
- Every task names the spec ids it proves; a phase is not done until those ids pass.
- The maintainer commits; agents never do.
