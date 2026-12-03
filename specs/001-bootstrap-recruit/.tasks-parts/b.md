## Phase 3: User Story 1 - Sign in and land on your platform (Priority: P1, slice 1) 🎯 MVP

**Goal**: sign in through the ibl.ai sign-in app and land on your own platform, across platforms
and tabs.

**Independent Test**: spec US1: a deep link to a prospect survives sign-in; a switch from the
profile menu with a second tab open; an expired session; a log out (journey `auth`).

### Tests for User Story 1

- [ ] T025 [US1] Write `e2e/journeys/auth.journey.spec.ts`: auth-01 to auth-20 (no auth-15), one test per id, registered in `e2e/coverage.json`
- [ ] T026 [P] [US1] Unit tests first for `components/tenant-redirect.tsx`, `lib/iblai/sso-redirect.ts`, `lib/iblai/tenant.ts` and `lib/iblai/house-journeys.ts`: the landing rule (FR-012), the return path (FR-011), the switch and the checkout return

### Implementation for User Story 1

- [ ] T027 [US1] Port `app/(app)/page.tsx` and `components/tenant-redirect.tsx`, conformed: the remembered platform only while the user still belongs to it (auth-05; FR-012); memberships read once before anything renders, with the spinner, and a failed read says so with Try again (auth-07)
- [ ] T028 [P] [US1] Port `app/(app)/sso-login-complete/page.tsx` (the SDK's landing; its caption only the accessible name; FR-011) and replace the first recruit's hand-written `app/(app)/mobile-sso-login/page.tsx` with the SDK's landing: only the session's keys stored, a missing or invalid payload opens `/error/400` (auth-19, auth-20)
- [ ] T029 [US1] Wire sign-in, switch, sign-out and expiry in `lib/iblai/auth-utils.ts` and `providers/iblai-providers.tsx`: straight to the sign-in app as `mentor` with the address's platform (reference: Sign-in app addresses), the other tab following and the eight-second switch lock, a 401 signing in again, logout keeping only `tenant`, the cross-app cookies off on localhost and `*.iblai.me` (auth-06, auth-08 to auth-12, auth-16; FR-013)
- [ ] T030 [US1] The free checkout's return moving a session from `main` to the new platform, and a platform on its own domain, in `lib/iblai/house-journeys.ts` (auth-14, auth-17)

**Checkpoint**: journey `auth` green.

---

## Phase 4: User Story 2 - Find your way around the shell (Priority: P1, slice 1) 🎯 MVP

**Goal**: every page in the OS's shell: the SDK's sidebar, recruit's rows and the footer, the top
bar, the breadcrumbs, the profile menu and the User / Admin switch.

**Independent Test**: spec US2: walk every row and footer row as an admin in Admin mode, collapse
the sidebar, read every page's breadcrumbs, switch to User mode, and repeat as a member (journey
`nav`).

### Tests for User Story 2

- [ ] T031 [US2] Write `e2e/journeys/nav.journey.spec.ts`: nav-01 to nav-21, one test per id, registered; the footer's tests find the dialog by its name, as the OS's journey 28 does (R2)
- [ ] T032 [P] [US2] Unit tests first for `lib/iblai/platform-name.ts` (a platform with no name reads "Platform <key>") and `lib/recruit/needs-you-query.ts` (the count's platform filters)

### Implementation for User Story 2

- [ ] T033 [US2] Port `components/crm/app-sidebar.tsx` whole, conformed: the rows of FR-014 (the admin rows for admins in Admin mode and everyone on `main`), New conversation, the logo or the name with `lib/iblai/platform-name.ts`, ⌘B and the seven-day state, labels and the Needs you count when collapsed, the SDK 3.5.0 footer as shipped (T023), and the onboarding link built from the configured address (nav-01 to nav-12; FR-017)
- [ ] T034 [P] [US2] Port `components/crm/breadcrumbs.tsx` (every page named, Needs you, Conversations, Scoreboard, Recruit and onboarding included; no crumb to a missing page; nav-13) and `components/crm/user-menu.tsx` (the switcher, the Account tab for admins, Help, Log out; nav-15)
- [ ] T035 [US2] Finish `components/crm/top-bar.tsx` and `components/crm/admin-mode-switch.tsx`: leaving Admin mode on any admin page opens Home (nav-16, nav-17), the switch and `components/house/credit-badge.tsx` reachable on a phone through the profile menu (nav-19; mob-02), the toaster at the bottom right (nav-20); Admin mode kept under data-model.md "On the device" `recruit:user-mode:<platform>`
- [ ] T036 [US2] The sidebar's Needs you count from the platform's filters through `lib/recruit/needs-you-query.ts`, refreshed every minute, a counselor's own items and every shortlist until the "no counselor" filter ships (nav-03; FR-170; spec Waiting)
- [ ] T037 [US2] Prove the signed-in app's frame refusal with nav-21 and the policy builder's unit test in `__tests__/lib/security/policy.test.ts` (FR-016)

**Checkpoint**: journeys `auth` and `nav` green.

---

## Phase 5: User Story 15 - Recover from errors and lost connections (Priority: P2, slice 1)

**Goal**: every failure said plainly where it happens.

**Independent Test**: spec US15: each error notice, an unknown address, a platform that ignores the
app scope, the network cut, a Viewer's refused write, a stale tab (journey `err`).

### Tests for User Story 15

- [ ] T038 [US15] Write `e2e/journeys/err.journey.spec.ts`: err-01 to err-06, err-09 to err-13 and err-16, registered; the scope refusals use a platform state stubbed at the network boundary where the throwaway platform cannot produce it

### Implementation for User Story 15

- [ ] T039 [P] [US15] Port `app/(app)/error/[code]/page.tsx` (400 "Bad request", 403 "No access to this platform", 404 "Not found", any other "Something went wrong"; Sign in again and Go home; FR-253) and write `app/not-found.tsx`, recruit's notice inside the shell for a platform address and on its own otherwise (err-06)
- [ ] T040 [US15] Finish `components/crm/scope-gate.tsx`: "Recruit can’t open this platform’s CRM" with the platform's reason on every page of the visit, the setup wizard included, until a reload asks again (err-09, err-10), and the confirmation before the first list (err-11; T020)
- [ ] T041 [US15] The stale tab after a switch elsewhere in `providers/iblai-providers.tsx` (err-16), and the network and permission messages through `lib/crm/errors.ts` where the user acted (err-12, err-13)

**Checkpoint**: journey `err` green.

---

## Phase 6: User Story 16 - Every page is clean, accessible and in plain English (Priority: P2, slice 1)

**Goal**: WCAG 2.1 AA, no console errors, one English vocabulary and English formats on every page.

**Independent Test**: spec US16: axe and the console on every page the journeys visit; the shell,
the palette and a dialog with the keyboard and a screen reader; the browser and the profile in
Spanish (journeys `a11y`, `con`, `lang`).

### Tests for User Story 16

- [ ] T042 [US16] Write `e2e/journeys/a11y.journey.spec.ts` (a11y-01 to a11y-07, a11y-09, a11y-11 to a11y-13), `e2e/journeys/con.journey.spec.ts` (con-01, as an admin and as a member) and `e2e/journeys/lang.journey.spec.ts` (lang-01, lang-02, lang-04 to lang-07), registered

### Implementation for User Story 16

- [ ] T043 [US16] Accessibility in the shell: a "Skip to content" link first in `app/(app)/platform/[tenantKey]/layout.tsx` (a11y-09), the scope and sample notices announced as status (a11y-11), decorative icons hidden (a11y-13), the shell's names (a11y-01 to a11y-04), one top-level title per page in `components/crm/page-header.tsx` (a11y-06), the spinner's live region in `components/loading-screen.tsx` (a11y-05) and the palette's hidden title (a11y-07)
- [ ] T044 [US16] English formats in `lib/crm/format.ts`: dates, numbers, amounts and currencies with `en`, plurals from the catalog (lang-06; FR-242); a browser or profile in Spanish, French or Chinese keeps recruit, its public side and its chat in English (lang-04, lang-05; T010)
- [ ] T045 [P] [US16] Port `components/radix-pointer-events-guard.tsx` while spec.md's Waiting table lists the SDK's dialog teardown, and delete it in the change that takes the SDK's fix (T023)

**Checkpoint**: journeys `a11y`, `con` and `lang` green on every page built so far; each later phase
keeps them green on its own pages.

---

## Phase 7: User Story 14 - Manage the team, and work as a member (Priority: P2, slice 1)

**Goal**: admins manage people and CRM roles in the SDK's Users & roles; members meet only what
their role allows.

**Independent Test**: spec US14: invite a member, see it pending, give the CRM User role; as that
member walk every page (journey `mem`).

### Tests for User Story 14

- [ ] T046 [US14] Write `e2e/journeys/mem.journey.spec.ts`: mem-01 to mem-12, registered

### Implementation for User Story 14

- [ ] T047 [US14] Port `app/(app)/platform/[tenantKey]/admin/users/page.tsx`: the SDK's management surface with Invite user and Pending invites, closing to Home, "this platform" in its description, breadcrumbs only to real pages, the upgrade dialog on `main` (mem-01 to mem-05, mem-08 to mem-10); the footer's Invites and the platform sheets (mem-06, mem-07) and the Account tab (mem-11) through T033 and T034
- [ ] T048 [US14] A refused action shows the permission message where the member acted, for every CRM role, through `lib/crm/errors.ts` (mem-12; FR-004)

**Checkpoint**: journey `mem` green.

---

## Phase 8: User Story 22 - Jump anywhere with ⌘K (Priority: P3, slice 1)

**Goal**: any record, any new record and any page the user may open, from the keyboard.

**Independent Test**: spec US22: open the palette with ⌘K and Search…, find each record kind,
create each kind, go to each page, break the search (journey `pal`).

### Tests for User Story 22

- [ ] T049 [US22] Write `e2e/journeys/pal.journey.spec.ts`: pal-01 to pal-09, registered

### Implementation for User Story 22

- [ ] T050 [US22] Port `components/crm/command-palette.tsx`, conformed: ⌘K toggles it, the platform's search after 200 ms with six of each kind, the New entries, the Go to entries limited to what the user may open (Needs you, Conversations, Scoreboard and Recruit added), the search's failure shown, no stale results (pal-01 to pal-09); add the sample's answers for `/search/` in `lib/recruit/sample/respond.ts` (R13)

**Checkpoint**: journey `pal` green.

---

## Phase 9: User Story 23 - Read notifications (Priority: P3, slice 1)

**Goal**: the platform's notifications from the bell and the footer.

**Independent Test**: spec US23: send a notification to a member and an admin and open it from the
bell, the footer and the list (journey `notif`).

### Tests for User Story 23

- [ ] T051 [US23] Write `e2e/journeys/notif.journey.spec.ts`: notif-01 to notif-05, registered

### Implementation for User Story 23

- [ ] T052 [US23] Port `app/(app)/platform/[tenantKey]/notifications/[[...id]]/page.tsx` ("Notifications — Recruit events and platform alerts for you" over the SDK's list and detail; notif-04), the bell in `components/crm/top-bar.tsx` (notif-01, notif-02) and the trial user's footer row (notif-05; FR-254)

**Checkpoint**: slice 1 done: journeys `auth`, `nav`, `err`, `a11y`, `con`, `lang`, `mem`, `pal` and
`notif` green, the run named in the hand-over.

---
