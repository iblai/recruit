# Feature Specification: Bootstrap finder from the first finder

**Feature Branch**: `001-bootstrap-finder`

**Created**: 2026-12-01

**Status**: Draft

**Input**: User description: "bootstrap finder SPA from the existing finder SPA (the earlier app’s checkout) . have every functionality here and the roadmap. make sure every user path / story is documented and tested well."

## Clarifications

### Session 2026-12-01

- Q: How strict is "SPA"? → A: The signed-in app is a single-page app; finder keeps one server
  for its agents' tool endpoints (constitution 1.0.0, Principle II).
- Q: Which languages does finder support, now that the first finder ships Spanish, French and
  Chinese? → A: English only, as ratified (rei, 2026-12-01). The three catalogs and the
  visitor-language detection on public pages are dropped (FR-240); the agents still reply in the
  language a person writes in.
- Q: Finding students on social channels against Principle VII's opt-in and the scope line? → A:
  Keep it as the first finder runs it: one first message sent by hand to a student found on a
  social channel, email to contacts at a published work address, and the copy of a kept student
  in the CRM app's records (FR-190 to FR-197). The constitution was amended to 2.0.0 (VII and the
  scope line).
- Q: The public pages and the chat under the single-page rule? → A: Finder's one server renders
  them per request, with each page's link preview, a content policy and the chat's frame rule
  (FR-104). The constitution was amended to 2.0.0 (II).
- Q: Static signed-in pages can't carry a per-request nonce; which content policy do they get?
  → A: A per-request nonce policy on every page, as the first finder, the CRM and the SIS have,
  chosen over a fixed policy that allows inline scripts and over a Vite build (rei, 2026-12-01,
  while planning). The server renders each signed-in page per request only to carry it and
  fetches nothing for it (FR-006). The constitution was amended to 3.0.0 (II, Platform & Stack).

### Session 2026-12-09

- Q: The platform throttles signed-out reads per address (60 a minute by default), and every
  visitor of a public page reads through finder's server; how do public pages stay up under
  traffic? → A: The server keeps each answer the platform gives to a public read (a platform's
  settings, a page's form) for 60 seconds, shared by every visitor in that time; a read that
  fails is never kept and no copy older than 60 seconds is served, so an admin's change reaches
  the public pages within a minute (rei, 2026-12-09). The constitution was amended to 3.1.0 (II).

### Session 2026-12-12

- Q: The platform answers an expired or revoked session 403 "Invalid token." on most of its views
  and 401 only on views that ask for a token first (iblai-platform#3111), so finder showed its
  permission message where it should sign in again; what does a 403 do? → A: It first asks a view
  that answers an ended session 401 whether the session still holds: an ended session signs in
  again, once a page, and comes back to the page; any other answer leaves the refusal as it came
  (rei, 2026-12-12, as the CRM and the SIS do; research R17, auth-21).

## User Scenarios & Testing _(mandatory)_

The rebuilt finder reproduces every route, control, state and journey of the first finder
(iblai/finder at `c687339`, which carries everything on `main` at
`e749966`), changed only where this project's constitution (2.0.0) requires it, and adds the
first finder's roadmap wherever today's platform allows it. The changes are listed under
[Changes from the first finder](#changes-from-the-first-finder), and what waits on the platform
or the SDK under [Waiting on the Platform and the SDK](#waiting-on-the-platform-and-the-sdk).
Everything the first finder's documentation said that still holds is folded into this spec. The
implementation facts the plan needs are in [first-finder-reference.md](first-finder-reference.md);
the plan opens the first finder's repository only for the long texts it carries verbatim (the
agents' prompts), which that file names by path at `c687339`.

**Actors**

- **Visitor**: not signed in; a prospective student, a parent or a family member on a public page,
  in the chat or in the launcher on a school's site.
- **Admin**: an administrator of the platform in the URL. Admin mode is on by default; User mode
  shows what members see.
- **Member**: a counselor or other staff member holding a CRM role on the platform: Viewer, User,
  Manager or Inviter. A Manager also changes funnels, stages and sources.
- **Community visitor**: anyone on the community platform (`main`).
- **Previewer**: a signed-in user who opens a platform they do not belong to.
- **Native-app user**: uses the desktop (macOS, Windows, Linux) or mobile (iOS, Android) app.
- **The Chief of Staff**: the team's agent, acting through finder's tools for a member, or on the
  platform's schedule.
- **Finder**: the agent students talk to, acting through its own tools for a visitor.
- **The sending agent**: holds the school's mail connector and sends one approved email at a time.

**Checkpoints.** Every acceptance scenario ends with the id of the end-to-end checkpoint that
proves it, as `<journey>-<NN>`. A checkpoint the first finder had names its old id ("was C1"),
so parity can be traced: all 52 checkpoints of the first finder's ledger are cited. "changed"
marks behaviour that differs from the first finder's, listed under Changes; "new" marks a
checkpoint for behaviour the first finder lacked. Each id is one test in its journey, and the
journey list registers it (FR-270). A number missing from a journey's range is a path the
rebuild does not carry, named under Changes.

### Route inventory

Every address finder serves, who reaches it, and the stories and checkpoints that exercise it.
Beyond these, every page is checked for console errors (con-01) and accessibility (a11y-12), and
fit on a phone (US24).

| Route                                                                | Who reaches it                                                                 | What it is                                                                | Story                       | Checkpoints                                                                                        |
| -------------------------------------------------------------------- | ------------------------------------------------------------------------------ | ------------------------------------------------------------------------- | --------------------------- | -------------------------------------------------------------------------------------------------- |
| `/`                                                                  | signed-in users; visitors are sent to sign in                                  | picks the user's platform and opens its home                              | US1                         | auth-01, auth-05                                                                                   |
| `/sso-login-complete`                                                | the sign-in app's return                                                       | completes sign-in                                                         | US1                         | auth-02 to auth-04                                                                                 |
| `/mobile-sso-login`                                                  | the native apps' return                                                        | completes native sign-in                                                  | US1, US26                   | auth-19, auth-20                                                                                   |
| `/error/[code]`                                                      | anyone                                                                         | the 400, 403, 404 and other notices                                       | US15                        | err-01 to err-05                                                                                   |
| any unknown address                                                  | anyone                                                                         | finder's not-found notice                                                 | US15                        | err-06                                                                                             |
| `/platform/[tenantKey]`                                              | members and admins; others get the preview; everyone on `main` gets the sample | Home: the Chief of Staff and today's brief, or another platform's preview | US9, US25                   | home-01 to home-26, cos-01 to cos-13, house-12 to house-17, smp-11                                 |
| `/platform/[tenantKey]/dashboard`                                    | members and admins                                                             | Funnel                                                                    | US7                         | fun-01 to fun-19                                                                                   |
| `/platform/[tenantKey]/prospects`, `…/prospects/[id]`                | members and admins                                                             | prospects and a prospect's record                                         | US3, US17                   | pro-01 to pro-46, enr-01 to enr-11                                                                 |
| `/platform/[tenantKey]/schools`, `…/schools/[id]`                    | members and admins                                                             | schools and partners                                                      | US8                         | sch-01 to sch-19                                                                                   |
| `/platform/[tenantKey]/applications`, `…/applications/[id]`          | members and admins                                                             | the board, the table and an application                                   | US4                         | app-01 to app-48                                                                                   |
| `/platform/[tenantKey]/activities`                                   | members and admins                                                             | the activity schedule                                                     | US5                         | act-01 to act-21                                                                                   |
| `/platform/[tenantKey]/tags`                                         | members and admins                                                             | tags                                                                      | US20                        | tag-01 to tag-11                                                                                   |
| `/platform/[tenantKey]/landing-pages`, `…/landing-pages/[slug]`      | members read; admins in Admin mode edit                                        | the pages list and the editor                                             | US6, US18                   | page-01 to page-67                                                                                 |
| `/platform/[tenantKey]/needs-you`                                    | every member                                                                   | shortlists, handoffs, drafts and pages to approve                         | US11                        | need-01 to need-16                                                                                 |
| `/platform/[tenantKey]/conversations`, `…/conversations/[sessionId]` | admins in Admin mode; a handed-over conversation for its counselor             | Finder's chats                                                            | US19                        | conv-01 to conv-09                                                                                 |
| `/platform/[tenantKey]/scoreboard`                                   | admins in Admin mode                                                           | the scoreboard                                                            | US19                        | score-01 to score-09                                                                               |
| `/platform/[tenantKey]/finder`                                       | admins in Admin mode                                                           | Finder's control room                                                     | US10                        | rec-17 to rec-38                                                                                   |
| `/platform/[tenantKey]/settings`                                     | admins in Admin mode; CRM Managers (Funnels, Sources, About)                   | Chief of Staff, Schedule, Connectors, Funnels, Sources, Branding, About   | US9, US12, US13, US17, US21 | set-01 to set-28, cos-14 to cos-24, sched-01 to sched-12, conn-01 to conn-13, brand-01 to brand-08 |
| `/platform/[tenantKey]/notifications[/id]`                           | everyone signed in                                                             | notifications                                                             | US23                        | notif-01 to notif-05                                                                               |
| `/platform/[tenantKey]/onboarding[/agentId]`                         | admins and members on their first run, anyone with an agent link               | the setup flow and the member form                                        | US25                        | house-01 to house-11                                                                               |
| `/platform/[tenantKey]/admin/users`                                  | admins in Admin mode                                                           | Users & roles                                                             | US14                        | mem-01 to mem-12                                                                                   |
| `/p/[tenantKey]/[slug]`                                              | anyone, no sign-in (rendered by finder's server)                               | a landing page, event or taster course                                    | US6, US18, US21             | pub-01 to pub-35, tst-08 to tst-11, brand-09                                                       |
| `/chat/[tenantKey]`                                                  | anyone, no sign-in (rendered by finder's server)                               | the chat with Finder                                                      | US10                        | chat-01 to chat-18                                                                                 |
| `/embed.js`                                                          | schools' websites                                                              | the chat launcher                                                         | US10                        | chat-19 to chat-23                                                                                 |
| `/api/mcp/[tenantKey]`                                               | the platform, with the Chief of Staff's key                                    | the Chief of Staff's tool endpoint                                        | US9                         | cos-26 to cos-28                                                                                   |
| `/api/mcp/[tenantKey]/finder`                                        | the platform, with Finder's key                                                | Finder's tool endpoint                                                    | US10                        | rec-01 to rec-16                                                                                   |
| `/manifest.webmanifest`, `/sw.js`                                    | browsers and installers                                                        | the manifest and the service worker                                       | US26                        | nat-16 to nat-19                                                                                   |

The first finder's sign-in hop (`/api/auth-redirect`), its six admin routes (`/api/admin/agent`,
`/messages/send`, `/outbox`, `/pages/draft`, `/prospects/enrich`, `/prospects/found-sync`) and its
development-only sample pages are not carried; what they did runs in the browser or is gone, as
Changes lists. Its per-request content policy is carried, on every page (FR-006).

### Journey inventory

| #   | Journey                        | Actor                                | Checkpoints                                          | Stories         |
| --- | ------------------------------ | ------------------------------------ | ---------------------------------------------------- | --------------- |
| 1   | Sign-in                        | Visitor, Admin                       | auth-01 to auth-21 (no auth-15)                      | US1             |
| 2   | Shell and navigation           | Admin, Member                        | nav-01 to nav-22                                     | US2             |
| 3   | Command palette                | Admin, Member                        | pal-01 to pal-09                                     | US22            |
| 4   | Prospects                      | Member                               | pro-01 to pro-46                                     | US3             |
| 5   | Applications and funnels       | Admin, Member                        | app-01 to app-48 (no app-40)                         | US4             |
| 6   | Activities                     | Member                               | act-01 to act-21                                     | US5             |
| 7   | Landing pages                  | Admin                                | page-01 to page-67                                   | US6, US18       |
| 8   | Public pages                   | Visitor                              | pub-01 to pub-35 (no pub-34)                         | US6, US18, US21 |
| 9   | Funnel dashboard               | Member                               | fun-01 to fun-19                                     | US7             |
| 10  | Schools                        | Member                               | sch-01 to sch-19                                     | US8             |
| 11  | Home and the Chief of Staff    | Member, Admin                        | home-01 to home-26                                   | US9             |
| 12  | Chief of Staff tools and setup | Admin, Chief of Staff                | cos-01 to cos-28                                     | US9             |
| 13  | The public chat                | Visitor                              | chat-01 to chat-23                                   | US10            |
| 14  | Finder: tools and setup        | Visitor, Admin, Finder               | rec-01 to rec-38 (no rec-12, rec-22)                 | US10            |
| 15  | Needs you                      | Member, Admin                        | need-01 to need-16                                   | US11            |
| 16  | Outreach and sending           | Admin, Chief of Staff, sending agent | out-01 to out-40 (no out-38)                         | US12            |
| 17  | Funnels, sources and scope     | Admin, CRM Manager                   | set-01 to set-28                                     | US13            |
| 18  | Team and members               | Admin, Member                        | mem-01 to mem-12                                     | US14            |
| 19  | Error states                   | Anyone                               | err-01 to err-16 (no err-07, err-08, err-14, err-15) | US15            |
| 20  | Accessibility                  | Admin, Member                        | a11y-01 to a11y-13 (no a11y-08, a11y-10)             | US16            |
| 21  | Console errors                 | Admin, Member                        | con-01                                               | US16            |
| 22  | Language and copy              | Anyone                               | lang-01 to lang-07 (no lang-03)                      | US16            |
| 23  | Finding students               | Admin, Member, Chief of Staff        | find-01 to find-29                                   | US17            |
| 24  | Enrichment                     | Member, Chief of Staff               | enr-01 to enr-11                                     | US17            |
| 25  | Schedule                       | Admin                                | sched-01 to sched-13                                 | US12, US17      |
| 26  | Connectors                     | Admin                                | conn-01 to conn-13                                   | US12, US17      |
| 27  | Events and taster courses      | Admin, Visitor                       | tst-01 to tst-11                                     | US18            |
| 28  | Conversations                  | Admin                                | conv-01 to conv-09                                   | US19            |
| 29  | Scoreboard                     | Admin                                | score-01 to score-09                                 | US19            |
| 30  | Tags                           | Member                               | tag-01 to tag-11                                     | US20            |
| 31  | Branding and ad tags           | Admin, Visitor                       | brand-01 to brand-09                                 | US21            |
| 32  | Notifications                  | Anyone signed in                     | notif-01 to notif-05                                 | US23            |
| 33  | Phone                          | Admin on a phone                     | mob-01 to mob-09                                     | US24            |
| 34  | Community sample               | Community visitor                    | smp-01 to smp-16                                     | US25            |
| 35  | House journeys and first run   | Previewer, Admin, Member             | house-01 to house-24                                 | US25            |
| 36  | Native apps                    | Native-app user                      | nat-01 to nat-26 (no nat-10, nat-13, nat-14)         | US26            |

The native apps are proven by the shells' smoke and touch tests (US26), which run outside the
browser journeys.

### Roadmap

The first finder's roadmap is its README's "Not built" list and its "coming soon" items. With the
product page's promises, each lands here:

| Roadmap item                                                                                   | Where it comes from             | In this feature                           |
| ---------------------------------------------------------------------------------------------- | ------------------------------- | ----------------------------------------- |
| A school's timeline                                                                            | README, Features                | US8 (sch-18, sch-19)                      |
| A prospect follows their enrollment                                                            | README, end to end              | US4 (app-43)                              |
| Show more on a full stage                                                                      | the board's limit               | US4 (app-42)                              |
| An event's time zone                                                                           | the first finder's own note     | US18 (page-67)                            |
| A consent prompt for the ad tags                                                               | README, Not built               | US21 (brand-09)                           |
| Quiet hours                                                                                    | product page; Principle VII     | US12 (out-39)                             |
| Opting in to email                                                                             | product page; Principle VII     | US12 (out-40), US6, US10                  |
| The platform lock (`IBL_TENANT`)                                                               | README, coming soon             | US26 (nat-21 to nat-24)                   |
| In-app purchase (`IBL_ALLOW_IN_APP_PURCHASE`)                                                  | README, coming soon             | US26 (nat-25)                             |
| The Android app                                                                                | README, coming soon             | US26 (nat-07, nat-08)                     |
| Texts and calls                                                                                | README, Not built               | Waiting on the platform                   |
| A direct message sent by the app                                                               | README, Not built               | Waiting on the platform                   |
| An alert to the counselor outside the app                                                      | README, Not built               | Waiting on the platform                   |
| A returning visitor's earlier messages                                                         | README, Not built               | Waiting on the platform                   |
| A course on the learning platform for one student                                              | README, Not built               | Waiting on the platform                   |
| Connectors to Slate, Salesforce and Banner                                                     | README, Not built; product page | Waiting on the platform                   |
| Agents reading and answering email replies                                                     | README, Not built               | Waiting on the platform                   |
| A second message to a found student who did not answer                                         | README, Not built               | not built: Principle VII forbids it       |
| Looking a student up beyond the channel they were found on                                     | README, Not built               | not built: Principles IV and VII          |
| Turning staff approval off                                                                     | Principle VII allows it         | not in this feature (Assumptions)         |
| Four named agents (Admissions Guide, Enrollment Advisor, Financial Aid Advisor, Yield Advisor) | product page                    | not in this feature (Assumptions)         |
| The hosted web app, published builds and store listings                                        | README, coming soon             | deployment and release work (Assumptions) |

### User Story 1 - Sign in and land on your platform (Priority: P1)

A user opens finder, signs in through the ibl.ai sign-in app, and lands on the home of their own
platform. The platform is in the address, so they can move between every platform they belong to,
in one tab or several, and sign out cleanly.

**Why this priority**: nothing else is reachable without it. With the shell (US2) and prospects
(US3) it is the smallest usable finder.

**Independent Test**: As a visitor, open a deep link to a prospect and complete sign-in; land on
it with the session holding both tokens and the platform list. Then switch platforms from the
profile menu with a second tab open, let the session expire, and log out.

**Acceptance Scenarios**:

1. **Given** a signed-out visitor, **When** they open any page of the app, **Then** they go straight to the sign-in app (as the `mentor` app, returning to this site, naming the address's platform), and the page they asked for is remembered. _(auth-01, changed)_
2. **Given** they signed in, **When** the sign-in app sends them back, **Then** the session is stored and they land on the remembered page, else on `/`; the SDK spinner shows alone meanwhile. _(auth-02, was A2, changed)_
3. **Given** the return names a page, **When** it is a plain path on this site, **Then** they land there; an address on another host is ignored. _(auth-03)_
4. **Given** the remembered page belongs to another platform than the one they signed in to, **Then** they land on `/`. _(auth-04)_
5. **Given** a signed-in user opens `/`, **Then** they go to their remembered platform if they still belong to it and it is not the community platform, else to their first other platform, else to the community platform; the query and hash are kept. _(auth-05, was A1, changed)_
6. **Given** a session on platform A, **When** they open a page of platform B they belong to, **Then** the sign-in app signs them into B and they come back to that page; the other platform's credentials are never sent. _(auth-06, was A3)_
7. **Given** a session but no stored platform list, **When** they open a platform page, **Then** their memberships are fetched once before anything renders, with the SDK spinner meanwhile; if that fetch fails, the page says so with Try again. _(auth-07, changed)_
8. **Given** two or more platforms, **When** they pick another in the profile menu's switcher, **Then** this browser's session is cleared, they are signed into it, and they land on its home. _(auth-08)_
9. **Given** two tabs, **When** they switch platform in one, **Then** the other follows, and a stale tab never switches them back while the switch is under way. _(auth-09)_
10. **When** they choose Log out, **Then** storage is cleared except the platform key and they go through the sign-in app's logout. _(auth-10)_
11. **Given** an expired session, **When** a request answers 401, **Then** the session is cleared and they are asked to sign in again. _(auth-11)_
12. **Given** the app runs on a host other than localhost or `*.iblai.me`, **When** they sign in or out in a sibling ibl.ai app on the same parent domain, **Then** this app follows; on localhost and `*.iblai.me` it does not. _(auth-12)_
13. **Given** they delete their account from the profile, **Then** they are logged out. _(auth-13)_
14. **Given** a return from the free checkout to a session still on the community platform, holding it and the new platform, **Then** they are moved to the new platform. _(auth-14, was A4 and H15)_
15. **Given** the address's platform matches the session, **When** the page loads, **Then** the session platform, the platform list (with admin flag and paywall) and the platform permissions are stored. _(auth-16, was A2 and A3)_
16. **Given** a platform registered this host as its own domain, **When** anyone opens the app there, **Then** the address and the session name the platform; the platform's domains are never asked for. _(auth-17, changed)_
17. **Given** any build, **Then** no session token appears in the console; the SDK's logging is muted until the SDK stops writing tokens. _(auth-18, changed)_
18. **Given** the native apps' sign-in return carries its data, **When** it opens, **Then** the SDK's own sign-in landing stores only the session's keys and opens the remembered page. _(auth-19, changed)_
19. **Given** the native return with no data or data that is not valid, **Then** the 400 notice shows; it never spins. _(auth-20, changed)_
20. **Given** a session the platform ends mid-use, **When** a request is refused with 403, **Then** finder asks the platform whether the session still holds and, as it doesn't, they sign in again once and come back to the same page; a refusal while the session holds keeps its message (err-13). _(auth-21, new)_
21. **Given** a signed-in user, **When** the platform can't be reached for their memberships as a page loads, **Then** nobody is signed out for it: finder reads the list itself and, while that fails too, says so with Try again, which opens the page once the platform answers. _(auth-22, new)_

---

### User Story 2 - Find your way around the shell (Priority: P1)

Every page sits in the OS's shell: the SDK's platform sidebar with the platform's logo, finder's
pages and the OS footer cluster, a top bar with breadcrumbs, the Chief of Staff, the bell and the
profile menu, and, for admins, the User / Admin switch.

**Why this priority**: it is how every other page is reached, and it is what makes finder look
and behave like the OS (Principle I).

**Independent Test**: As an admin in Admin mode, walk every sidebar row and footer row, collapse
and expand the sidebar, read the breadcrumbs on every page, open the profile menu, and switch to
User mode; as a member, see only what members see.

**Acceptance Scenarios**:

1. **Given** any platform page, **Then** the sidebar shows Search…, Home, Funnel, Prospects, Schools, Applications, Activities, Pages, Tags and Needs you, the current page highlighted. _(nav-01, was S1)_
2. **Given** an admin in Admin mode, or anyone on the community platform, **Then** Conversations, Scoreboard, Finder and Settings are added. _(nav-02, was S4)_
3. **Given** items wait for them, **Then** Needs you shows the platform's count of them, refreshed every minute. _(nav-03, changed)_
4. **When** they press New conversation, **Then** Home opens on a fresh Chief of Staff conversation. _(nav-04)_
5. **Given** the platform has a logo, **Then** it heads the sidebar and links to Home; without one, the ibl.ai mark and the platform's name show, and a platform with no name reads "Platform <key>". _(nav-05, changed)_
6. **Given** a desktop, **When** they press the sidebar toggle or ⌘B / Ctrl+B, **Then** the sidebar collapses to icons or expands, and stays that way for seven days. _(nav-06)_
7. **Given** a collapsed sidebar, **When** they hover or focus an icon, **Then** its name shows, the search icon opens the palette, and Needs you still shows its count. _(nav-07, changed)_
8. **When** a user who is not on a trial presses Notifications in the footer, **Then** the notifications page opens. _(nav-08, was S3)_
9. **Given** an admin in Admin mode, **Then** the footer shows Notifications, Invites (with the invite right), Management, API (with the right to list API keys), Secrets, Monetization (when the platform sells), Advanced and Support; Invites opens the invite dialog and the others open the "Organization settings" dialog on that tab, in place. _(nav-09, was S3, changed)_
10. **Given** a member, or an admin in User mode, **Then** the footer shows Notifications and Support, and the rows their platform permissions grant. _(nav-10)_
11. **When** anyone presses Support, **Then** the help center opens in a new tab. _(nav-11, was S3)_
12. **Given** an admin opens Management › Onboarding, **Then** the agent link to copy is `<this site>/platform/<platform>/onboarding/<agent>`. _(nav-12, was H10)_
13. **Given** any page, **Then** the breadcrumbs start with the platform's name (for a platform with no name, the institution name from Branding) and name every page, Needs you, Conversations, Scoreboard, Finder and onboarding included; no crumb links to a page that does not exist. _(nav-13, changed)_
14. **Given** any page but Home, **When** they press Chief of Staff in the top bar, **Then** the side panel opens or closes, remembered in this browser. _(nav-14)_
15. **When** they open the profile menu, **Then** it shows their profile, the Account tab (admins), the platform's name (unnamed ones as "Platform <key>"), Organizations in an unlocked build whatever number of platforms they hold (spec 002, sw-01), Help (a new tab) and Log out. _(nav-15, changed)_
16. **Given** an admin, or anyone on the community platform, **When** they flip User / Admin, **Then** the admin rows appear or go, the choice is kept per platform in this browser, and leaving Admin mode on an admin page (Settings, Users & roles, Finder, Scoreboard, Conversations) goes Home. _(nav-16, was S4, changed)_
17. **Given** a member, or an admin in User mode, **When** they open Settings, Finder, Scoreboard, Conversations or Users & roles by address, **Then** Home opens. _(nav-17, was S4)_
18. **Given** a conversation was handed to them, **When** they open its address outside Admin mode, **Then** it opens; only the list of conversations is for admins. _(nav-18)_
19. **Given** an admin in Admin mode on a platform with a paywall, on a desktop, **Then** the credit badge shows their credits, and its panel names the plan with Change Plan when the plan has one, and Add Credits (with Manage Usage once a card is on file). _(nav-19, was H16, changed)_
20. **Given** any action reports a result, **Then** its toast shows at the bottom right with a close button. _(nav-20)_
21. **Given** any page of the signed-in app, **Then** no other site can show it in a frame. _(nav-21, changed)_
22. **Given** any address of finder, a page, a file or a tool endpoint, **Then** its response forbids guessing the file's type, sends other sites only finder's origin, and turns off the camera, microphone, location and payment; framing stays each page's own rule. _(nav-22, new)_

---

### User Story 3 - Keep every prospect on file (Priority: P1)

A counselor keeps the students, families and partner-school contacts they reach. They find
them, add them, edit their details and admissions fields, link or merge duplicates, and mark who
must not be contacted.

**Why this priority**: every application, activity, page sign-up and conversation hangs on a
prospect. With sign-in (US1) and the shell (US2) it is the smallest usable finder.

**Independent Test**: As a CRM User on a throwaway platform, create a prospect, find it by search
and by each filter, edit every field, link it, merge a duplicate into it, delete one without
applications, and see each refusal as a Viewer.

**Acceptance Scenarios**:

1. **Given** a member opens Prospects, **When** it loads, **Then** "Prospects" shows the platform's count, "The students and families you are reaching, plus your contacts at partner schools", and 50 rows a page. _(pro-01)_
2. **Given** the list, **Then** its columns are Name (avatar, name, email), Stage, School (a link), Intended program, Grad year, Counselor, Tags (the first two by name, then "+N") and Created. _(pro-02)_
3. **When** they click a row or press Enter on it, **Then** the prospect opens; the school link opens the school instead. _(pro-03)_
4. **When** they type in "Search by name, email, program…", **Then** after a short pause the platform searches name, email, program and external id, from page 1. _(pro-04)_
5. **When** they pick a Stage ("All stages", Inquiry, Engaged, Applicant, Enrolled, Withdrawn; tip "Inquiry → Engaged → Applicant → Enrolled · Withdrawn"), **Then** the platform filters. _(pro-05)_
6. **When** they pick a Counselor ("Any counselor", "<me> (me)", or a member searched on the platform), **Then** the platform filters. _(pro-06)_
7. **When** they pick a Tag ("All tags"), **Then** the platform filters; the tag list is searched on the platform, never cut at a first page. _(pro-07, changed)_
8. **When** they pick Origin "Found by an agent" (default "Any origin"), **Then** only prospects an agent found show. _(pro-08)_
9. **Given** any search or filter, **When** they press Clear, **Then** every one resets. _(pro-09)_
10. **Given** nothing matches, **Then** "No prospects match these filters" / "Try a different search, stage, counselor or tag." shows with Clear filters. _(pro-10)_
11. **Given** no prospects at all, **Then** "No prospects yet", its description and "Add your first prospect" show. _(pro-11)_
12. **Given** the list is loading, **Then** the SDK spinner shows alone; a refetch announces "Loading prospects" to screen readers. _(pro-12, changed)_
13. **Given** the list, **Then** the pager reads "1–50 of N prospects", with Previous page, Next page and "Page n". _(pro-13)_
14. **Given** the list fails for any reason but the app scope, **Then** the platform's message and Try again show where the list would be, never "No prospects yet". _(pro-14, changed)_
15. **Given** prospects merged into another, **Then** they leave the list, search and pickers, and stay reachable by link, marked Inactive. _(pro-15, changed)_
16. **When** they open New prospect (the button, a `?new=1` link, or ⌘K), **Then** the "New prospect" dialog opens with focus on Name. _(pro-16)_
17. **Given** the dialog, **Then** it holds Name (required), Email, Phone, School ("No school", then schools searched on the platform), Intended program, Graduation year ("Unknown"), Entry term ("Undecided"), Stage (Inquiry) and Counselor (me). _(pro-17, changed)_
18. **Given** no name, **Then** Create prospect is disabled; while saving it shows the spinner. _(pro-18, was C1)_
19. **When** it saves, **Then** "<name> added" shows and the new prospect opens. _(pro-19, was C1)_
20. **Given** the platform refuses, **Then** "You don’t have permission to do that" shows for a 403, else the platform's message, else "Could not create this prospect". _(pro-20, changed)_
21. **Given** the record, **Then** its header shows the name (editable in place), a stage select, "Linked to platform user #N" when linked, with "In the SIS" in place of "Inactive" (feature 003's sis-27), and "Inactive" ("Archived — kept for history, no longer being contacted") when retired by a merge. _(pro-21, changed)_
22. **When** they click a text field, **Then** Enter or leaving the field saves, Escape cancels, and an empty name is not saved. _(pro-22)_
23. **Given** Details, **Then** it holds Email (a mail link), Other emails and Phones (comma-separated), Intended program, School (searched on the platform, with "Open <school>"), Counselor, Stage, External id ("…unique per platform."), Do not contact, Tags, Created and Updated. _(pro-23, changed)_
24. **Given** an edit fails, **Then** "Could not save this change" or the permission message shows; an external id another prospect holds reads "Already in use on this platform" next to the field. _(pro-24, changed)_
25. **Given** Admissions, **Then** it holds Graduation year, Entry term, Entry type, Residency, GPA, City, State / region, Country, Parent / guardian, Parent email, SMS consent and Email consent (Yes, No, "Not recorded"); a select reads "Not set", a text field shows "e.g. …", and clearing a field removes it. _(pro-25)_
26. **When** a person turns Do not contact on, **Then** it saves with its time; a prospect an agent found also has its copy in the CRM app marked Do not contact, and a failure there reads "Saved here, but the CRM app’s copy wasn’t updated: …". _(pro-26)_
27. **When** they turn Do not contact off, **Then** it clears here, and the CRM app's copy keeps its mark. _(pro-27)_
28. **Given** a prospect an agent found, **Then** the Found card and "Enrich from <channel>" show (US17), the button disabled while Do not contact is on. _(pro-28)_
29. **Given** the record, **Then** its tabs are Timeline, Applications, and Conversations when the prospect has chats ("Conversation 1…n"). _(pro-29)_
30. **Given** Applications, **Then** it pages the prospect's applications (Application, Status, Est. net tuition, Stage, Decision deadline) with New application prefilled; with none: "No applications yet" / "<name> has not started an application yet." _(pro-30, changed)_
31. **Given** a prospect that no longer exists, **Then** "This prospect no longer exists" / "The record may have been deleted or merged into another prospect." shows with Back to Prospects. _(pro-31)_
32. **Given** the record cannot be read (refused or failed), **Then** the page says so with the platform's message and a way back, never a spinner that does not end. _(pro-32, changed)_
37. **When** they choose More actions → Link to user, **Then** "Link to a platform user" offers members searched on the platform or a user id (digits); "<name> is now linked to user #N" confirms, "Could not link this prospect" reports a failure. _(pro-37, changed)_
38. **When** they choose Merge duplicates, **Then** "Merge duplicates into <name>" searches active prospects on the platform; they tick some and press "Merge N records". _(pro-38, changed)_
39. **Given** nobody to merge, **Then** "There is no one else to merge yet." or "No matching prospects." shows. _(pro-39)_
40. **When** they confirm "Merge these records?", **Then** it says the duplicates' applications, activities and tags move to <name> and the duplicates stay as inactive records; "Merged N records into <name>" confirms, "Could not merge these prospects" reports a failure. _(pro-40, changed)_
41. **When** they delete a prospect with no applications ("Delete <name>?"), **Then** "<name> deleted" shows and Prospects opens. _(pro-41, changed)_
42. **Given** the prospect has applications, **When** they try to delete it, **Then** the dialog says to delete or move its applications first, and nothing is deleted. _(pro-42, changed)_
43. **Given** a counselor picker, **Then** it searches members on the platform and always offers "<me> (me)" and "Unassigned"; a counselor the platform does not name yet reads "User #N". _(pro-43, changed)_
44. **Given** a CRM Viewer, **Then** every write control shows and each write is refused with the permission message. _(pro-44)_
45. **Given** a CRM Inviter, **Then** a list the platform refuses shows the permission message, never an empty list. _(pro-45, changed)_
46. **Given** a phone, **Then** the table scrolls sideways, the toolbar wraps, and the record stacks into one column. _(pro-46)_

---

### User Story 4 - Move applications through the admissions funnel (Priority: P1)

An admin sets up the admissions funnel in one click. Counselors then open applications (one
prospect applying to one program for one term), move them stage to stage on a board or in a
table, and close them enrolled or withdrawn with a reason.

**Why this priority**: the funnel is how a school sees who is applying and where each one stands;
the Chief of Staff, the dashboard and the scoreboard all read it.

**Independent Test**: As an admin in Admin mode on a platform with no funnel, set up admissions;
as a counselor, open an application from a prospect, move it across the board and the stepper,
mark one enrolled and one withdrawn, reopen one, and delete one.

**Acceptance Scenarios**:

1. **Given** Applications, **Then** a header shows the count, "Every prospect’s application, moving through the stages of your funnel", a Board / Table switch remembered in this browser, and New application. _(app-01)_
2. **Given** the Funnel picker, **Then** it preselects the default funnel and searches the platform's funnels. _(app-02, changed)_
3. **Given** Board, **Then** each stage is a column in order with its name, its probability on open stages (tip "Likelihood of enrolling…"), its count (tip "N applications in this stage") and its est. net tuition total, all as the platform counts them; Enrolled is green, Withdrawn rose. _(app-03, changed)_
4. **Given** a card, **Then** it shows the title, program · term, prospect, school, tuition, counselor, deadline badge, Stale badge and its first two tags by name; a click opens the application. _(app-04)_
5. **Given** a decision deadline, **Then** the card reads "MMM d" in grey, or "Overdue · MMM d" in rose when open and past, with tip "Decision deadline <date>[ — that date has passed]". _(app-05)_
6. **Given** an application the platform marks stale, **Then** "Stale" shows with tip "No movement for N days — the funnel marks applications stale after N days". _(app-06, changed)_
7. **When** they drag a card to another open stage, **Then** it moves at once and moves back with "Could not move the application" when the platform refuses. _(app-07)_
8. **When** they drop a card on Withdrawn, on Enrolled, or out of a closed stage, **Then** the withdraw reason, the enroll confirmation or the reopen confirmation opens first, as on the record page; the enroll confirmation also holds "Also invite <name> to the SIS", checked, for someone the platform lets invite, and says who invites otherwise (feature 003's sis-15, sis-33). _(app-08, changed)_
9. **Given** a card, **Then** its "Move to…" menu lists the other stages and is reachable by keyboard and on a phone, not by hover alone. _(app-09, changed)_
10. **Given** an empty stage, **Then** it reads "Drag an application here to move it to <stage>"; a funnel with no stages reads "This funnel has no stages yet. An admin can add them under Settings → Funnels." _(app-10)_
11. **Given** Board, **Then** the header count is the platform's count for the funnel and filters, not the cards shown. _(app-11, changed)_
12. **Given** Table, **Then** it shows 50 rows a page, a Status filter (Open by default, Enrolled, Withdrawn, All statuses) and the columns Application, Prospect, School, Program, Term, Stage, Status, Counselor, Deadline (rose when overdue) and Est. tuition; while it lists Enrolled or All statuses, a first column selects rows and the page and a SIS column follows Status (feature 003's sis-17, sis-25); each row is reachable by keyboard. _(app-12, changed)_
13. **When** they filter by Counselor ("Any counselor"), Source ("Any source") or Tag ("Any tag"), **Then** the platform filters, and each list is searched on the platform. _(app-13, changed)_
14. **When** they type in "Search applications…", **Then** the platform searches titles and descriptions, on Board and Table alike. _(app-14, changed)_
15. **Given** any filter, search, or a Status other than Open, **When** they press Clear, **Then** all reset; an empty filtered table reads "No applications match these filters." _(app-15)_
16. **Given** no applications and no filters, **Then** "No applications yet", its description and New application show. _(app-16)_
17. **Given** loading, **Then** the SDK spinner shows alone; a list that fails shows the platform's message and Try again, never "No applications yet". _(app-17, changed)_
18. **When** they open New application, **Then** the dialog explains "One application is one prospect applying to one program for one term…". _(app-18, was C3)_
19. **Given** "Search for a prospect…", **When** they type, **Then** the platform's active prospects matching it are offered. _(app-19, was C3, changed)_
20. **When** they pick a prospect, **Then** school, entry term and entry type fill from the prospect. _(app-20)_
21. **Given** the dialog, **Then** it holds School (searched on the platform), Program, Entry term ("No term yet", then the next eight) and Entry type ("Not set", then five). _(app-21, changed)_
22. **Given** the Title, **Then** it writes itself as "<Prospect> — <Program> · <Term>" (or "<Prospect> — Application"); typing overrides it and clearing hands it back. _(app-22)_
23. **Given** the dialog, **Then** Funnel is preset and Stage lists the funnel's open stages, the first preselected. _(app-23)_
24. **Given** the dialog, **Then** it also holds Source ("No source"), Decision deadline, Counselor (me), "Est. net tuition — optional" (an amount of 0 or more and a currency) and Notes. _(app-24)_
25. **Given** no title, prospect, funnel or stage, **Then** Open application is disabled, and after a try the prospect and title are marked invalid. _(app-25)_
26. **When** it saves, **Then** "Application “<title>” opened" shows and the application opens; "Could not open the application" reports a failure. _(app-26, was C3)_
27. **Given** New application from a prospect's or a school's tab, **Then** the prospect or school is prefilled. _(app-27)_
28. **Given** the record, **Then** it shows the title (editable in place; an empty title keeps the old one), status, program, tuition, prospect and school links, funnel, and "Decide by <date>" or "Deadline passed · <date>". _(app-28)_
29. **Given** the stage stepper, **Then** stages show in order: earlier ones ticked, the current one filled, Enrolled and Withdrawn tinted, the probability on open stages, and an "Enrolled" or "Withdrawn" chip when closed. _(app-29)_
30. **When** they click another open stage while the application is open, **Then** it moves and "Moved to <stage>" confirms. _(app-30)_
31. **When** they click the Enrolled stage, **Then** "Move to <stage>?" / "“<title>” moves to <stage> and closes as enrolled." asks first, also holding "Also invite <name> to the SIS", checked, for someone the platform lets invite, and saying who invites otherwise (feature 003's sis-15, sis-33). _(app-31, changed)_
32. **When** they click the Withdrawn stage, **Then** the reason dialog opens for that stage. _(app-32)_
33. **Given** a closed application, **When** they click an open stage or Reopen, **Then** "Reopen this application?" asks that it reopen and clear its closing date, saying that a student's invitation or place in the SIS stays (feature 003's sis-16), and "Application reopened" confirms; Reopen is disabled when the funnel has no open stage. _(app-33, changed)_
34. **When** they press Mark enrolled, **Then** "Mark this application enrolled?" / "…closes as enrolled [at $X estimated net tuition]." asks, also holding "Also invite <name> to the SIS", checked, for someone the platform lets invite, and saying who invites otherwise (feature 003's sis-15, sis-33), and "Application marked enrolled" confirms. _(app-34, was C3, changed)_
35. **When** they press Mark withdrawn, **Then** a required Reason (up to 255 characters) with six suggestions shows, the button disabled until a reason is given, the dialog saying that a student's invitation or place in the SIS stays (feature 003's sis-16), and "Application marked withdrawn" confirms. _(app-35, changed)_
36. **When** they delete ("Delete this application?" / "…and its activity will be permanently removed. The prospect stays."), **Then** "Application deleted" shows and Applications opens. _(app-36)_
37. **Given** Application fields, **Then** they are Program, Entry term, Entry type, Financial aid requested (Yes, No, Not set) and Scholarship offered. _(app-37)_
38. **Given** Details, **Then** it holds Prospect (a link), School (searched on the platform, with "Open school"), Funnel and Stage (read-only), Counselor, Source (searched on the platform), Decision deadline, Est. net tuition (cleared means none), Currency, Enrolled on or Withdrawn on, Why, Tags, Notes, Created and Updated. _(app-38, changed)_
39. **Given** an application that does not exist here, **Then** "Application not found" says it may have been deleted or belong to another platform; one that cannot be read shows the platform's message and a way back. _(app-39, changed)_
40. **Given** a phone, **Then** the board's columns scroll sideways and a card scrolls with them; moving a card uses its "Move to…" menu. _(app-41, changed)_
41. **Given** a stage holding more applications than the board shows, **When** they press Show more, **Then** the next ones load. _(app-42, new)_
42. **When** a counselor marks an application enrolled, **Then** the prospect's stage becomes Enrolled too, as the Chief of Staff's tool does. _(app-43, new)_
43. **Given** finder has no funnel, **When** an admin in Admin mode opens Applications, **Then** "No admissions funnel yet" shows with Set up admissions. _(app-44)_
44. **When** they press Set up admissions, **Then** it reads "Setting up…", makes the default funnel "Admissions" (stale after 14 days) with its seven stages in order and the six sources it lacks, and "The admissions funnel is ready" confirms. _(app-45)_
45. **Given** a step of that setup fails, **Then** the toast names the step and the platform's message, and pressing Set up admissions again keeps what was made and finishes the rest. _(app-46, changed)_
46. **Given** a member, or an admin in User mode, and no funnel, **Then** "An admin sets up the admissions funnel before applications can be opened." shows with no button. _(app-47)_
47. **Given** the funnels cannot be read, **Then** "Applications are unavailable" shows the platform's message (else "The platform did not return the funnels."). _(app-48, changed)_

---

### User Story 5 - Log and plan the work around each record (Priority: P1)

A counselor logs calls, visits, meetings, emails and notes, and schedules tasks and deadlines on
prospects, schools and applications. They work their own list or the team's, by due date.

**Why this priority**: outreach is follow-up; without it the funnel stalls and the Chief of
Staff's brief has nothing to count.

**Independent Test**: As a counselor, add a note from a prospect's timeline, schedule a task with
a reminder from Activities, mark it done and not done, edit it, delete it, and filter by owner,
state, type and date range.

**Acceptance Scenarios**:

1. **Given** Activities, **Then** a header shows the count, "Calls, visits, meetings, tasks and notes across every prospect and application", and New activity. _(act-01)_
2. **When** they switch Mine (the default) or Everyone, **Then** the platform filters by counselor. _(act-02)_
3. **When** they switch Open (the default), Done or All, **Then** the platform filters by state. _(act-03)_
4. **When** they pick a Type ("All types", Call, Meeting, Email, Note, Task, Visit, Deadline), **Then** the platform filters. _(act-04)_
5. **When** they pick a range (Overdue, Today, This week from Monday, Next 7 days, All dates by default), **Then** the platform filters by start time. _(act-05)_
6. **Given** the list, **Then** it shows Overdue, Today, Upcoming and a collapsed Done section, each with its count; each section is its own platform query, ordered and paged by the platform. _(act-06, changed)_
7. **Given** a refetch, **Then** "Refreshing…" shows; each section pages 100 at a time. _(act-07, changed)_
8. **Given** nothing to show, **Then** "Nothing scheduled here" shows with a hint for Mine or Everyone and New activity; a list that fails shows the platform's message and Try again instead. _(act-08, changed)_
9. **Given** a row, **Then** it shows the type's icon, the title (struck through when done), the type, "Today · h:mm a", "Tomorrow · …", "Overdue · MMM d", a date or "Unscheduled", or "done X ago", the details, location, counselor, "logged X ago", and links to its application and prospect. _(act-09)_
10. **When** they press Mark done or Mark not done, **Then** the activity changes state. _(act-10)_
11. **When** they choose More actions → Delete ("Delete this activity?"), **Then** "Activity deleted" confirms. _(act-11)_
12. **Given** a row, **Then** its Edit control is visible, reachable by keyboard and on a phone, and opens "Edit activity". _(act-12, changed)_
13. **When** they open New activity (the button, a `?new=1` link, ⌘K or the dashboard), **Then** the dialog holds Type (Task), Counselor (me; tip "Whose list this shows up on under “Mine”"), Title, Prospect and Application (each searched on the platform, "No prospect" / "No application"), Starts, Ends (not before Starts), Location / link, Details, "Remind the counselor" (needs a start time) and "Already done". _(act-13, changed)_
14. **Given** a missing title, or neither prospect nor application, **Then** "A title is required." and "Link the activity to a prospect or an application — at least one is needed." show; otherwise the hint reads "Pick a prospect, an application, or both." _(act-14)_
15. **Given** a prospect and an application, **Then** the application must be that prospect's; the dialog offers only their applications. _(act-15, changed)_
16. **When** it saves, **Then** "Activity created" or "Activity updated" confirms; a refusal shows the permission message or the platform's. _(act-16, changed)_
17. **Given** a record's timeline, **When** they type a title and press Add (Note by default; "Write a note…", "Log a call…"), **Then** it saves; focusing the box shows Details, When, Location / link and the reminder; a note is saved as done; "Note added" or "Activity logged" confirms. _(act-17, was C4)_
18. **Given** the timeline, **Then** it shows "Open · N" (soonest first) and "History · N" (newest done first), each ordered and paged by the platform; with none: "No activity yet. Log a call, schedule a visit, or leave a note above." _(act-18, changed)_
19. **Given** a stage move, **Then** the platform's "Stage changed" note (`<from> → <to>`) shows on the application's and the prospect's timelines. _(act-19)_
20. **Given** an activity logged on an application, **Then** it names the application's prospect too and shows on both timelines. _(act-20, changed)_
21. **Given** a phone, **Then** the toolbar wraps and every row action stays reachable. _(act-21, changed)_

---

### User Story 6 - Publish a landing page and take sign-ups (Priority: P1)

An admin builds a public page for a program, an open house or a college fair: copy, highlights,
a hero image, the form's questions and where each answer lands, and where submissions go (a
funnel and stage, a source, tags, a counselor). Published, the page lives at
`/p/<platform>/<slug>`, fast, rendered by finder's server with its own link preview, and with no
sign-in. A visitor fills it in from a phone, and every submission arrives as a prospect with an
application, tags and a note.

**Why this priority**: the page is how prospects arrive on their own; with prospects (US3) and
applications (US4) it closes the loop from inquiry to funnel.

**Independent Test**: As an admin in Admin mode on a throwaway platform, create a page, add and
map questions, route it, publish it, open its public link signed out on a phone-sized screen,
submit it, and find the prospect, application, tags and note; submit the same answers again,
trip the honeypot, and unpublish it.

**Acceptance Scenarios**:

1. **Given** a member opens Pages, **When** the list loads, **Then** "Landing pages" shows the count and "Public inquiry and event forms — every submission becomes a prospect in your funnel", and each page's title and `/p/<platform>/<slug>`, Funnel · stage, Submissions, Updated, Published and actions, most recently changed first, paged and ordered by the platform. _(page-01, was L2, changed)_
2. **Given** the list is loading, **Then** the SDK spinner shows alone. _(page-02, changed)_
3. **Given** the platform refuses or fails the list, **Then** "Landing pages are unavailable" shows the platform's reason, else "The platform did not return the pages." _(page-03, changed)_
4. **Given** no pages, **Then** "No landing pages yet" explains pages for QR codes and college fairs, and an admin in Admin mode gets "Create your first page". _(page-04)_
5. **Given** anyone but an admin in Admin mode, **Then** "New landing page" is disabled with "Only platform admins can create pages", and Published, Duplicate and Delete are disabled. _(page-05, changed)_
6. **Given** a row, **Then** Funnel · stage shows the funnel and stage it opens applications in ("default", "first stage"), or "prospect only" when it opens none. _(page-06)_
7. **Given** a row, **Then** Submissions shows that page's count; while loading it reads "—", and a count that failed says so with the platform's message. _(page-07, changed)_
8. **When** someone clicks a row outside its switch and menu, **Then** the editor opens. _(page-08)_
9. **When** an admin turns Published on for a page missing what publishing needs, **Then** "Fix before publishing: <first problem>" shows and nothing is saved. _(page-09)_
10. **When** an admin publishes a ready page, **Then** "“<title>” is live" confirms; turning it off confirms "“<title>” unpublished"; a refusal shows the platform's reason, else "Could not save". _(page-10, was R3)_
11. **Given** the Published switch, **Then** its tip reads "Live — accepting submissions" or "Draft — the public link shows “not available”". _(page-11)_
12. **When** anyone picks Copy link in a row's menu, **Then** the public link is copied ("Link copied"). _(page-12)_
13. **Given** a draft, **Then** Open public page is disabled; for a live page it opens in a new tab. _(page-13)_
14. **When** an admin picks Duplicate, **Then** a draft "<title> (copy)" is made at the first free address of `<slug>-copy`, `-copy-2`, `-copy-3`… as the platform reports them, and "Page duplicated as a draft" confirms. _(page-14, changed)_
15. **When** an admin deletes a page ("Delete “<title>”?" / "The public link stops working immediately. Prospects already captured stay in the CRM."), **Then** "Page deleted" confirms. _(page-15)_
16. **When** an admin presses New landing page, Create your first page, opens `…/landing-pages?new=1` or picks it in ⌘K, **Then** the "New landing page" dialog opens. _(page-16, was L2 and R3)_
17. **When** they type a Title, **Then** the address follows it (lowercase, dashes, 60 characters at most) until they edit it by hand, and the hint shows `/p/…/<slug>`. _(page-17, was L2)_
18. **Given** an address another page uses, as the platform reports it, **Then** "That slug is already used by another page." shows and Create page stays disabled. _(page-18, changed)_
19. **Given** the dialog, **Then** it offers an optional Program, an optional Entry term ("Any term", or the next eight), the Funnel (the default preselected) and the Starting stage ("First stage", or that funnel's open stages). _(page-19)_
20. **When** they press Create page, **Then** a draft is made with the standard questions and copy, "Landing page created — it is a draft until you publish it" confirms, and the editor opens. _(page-20, was L2 and R3)_
21. **Given** the platform refuses the new page (a funnel with no open stage, an address in use), **Then** "Could not create the page" shows with the reason. _(page-21)_
22. **Given** the editor, **Then** its header shows the title and `/p/<platform>/<slug>`, a Live / Draft switch, Copy link (the address in its tip), Open (disabled for a draft) and Save (disabled until something changes), with four tabs and the live preview below. _(page-22, was L2)_
23. **Given** the editor is loading, **Then** the SDK spinner shows alone. _(page-23, changed)_
24. **Given** the page is gone, **Then** "This landing page no longer exists" / "It may have been deleted." shows; any other failure shows "Could not load this page" with the reason; both offer Back to landing pages. _(page-24, changed)_
25. **Given** the page lacks anything publishing needs, **Then** a plain list of every problem shows above the tabs, drafts included. _(page-25, changed)_
26. **Given** a problem the platform would refuse, **Then** Save is disabled; on a live page, a publishing problem disables Save too. _(page-26)_
27. **When** an admin presses Save, **Then** the whole page saves and "Page saved" confirms; a refusal shows the reason, else "Could not save". _(page-27)_
28. **When** an admin flips Published in the editor, **Then** with problems "Fix before publishing: …" (or "Fix before saving: …" when turning it off) shows; otherwise the page saves and "Page is live" or "Page unpublished" confirms. _(page-28, was R3)_
29. **Given** anyone but an admin in Admin mode in the editor, **Then** every field is read-only and Save and Published are disabled. _(page-29, changed)_
30. **Given** Content, **Then** it holds Title ("Browser tab and the list; not shown as the headline."), Headline ("Find your place here.") and Subheadline. _(page-30)_
31. **When** they type Highlights and Paragraphs one per line, **Then** highlights show as a checklist and paragraphs under the headline; typed line breaks survive a save. _(page-31)_
32. **Given** Content, **Then** it also holds Hero image URL (https only), Button label, Thank-you title and Thank-you message. _(page-32, changed)_
33. **Given** Form ("Form (n)"), **Then** it explains that each question says where its answer lands, and that an email and a name are required. _(page-37)_
34. **Given** a question, **Then** the admin sets its label, type (Text, Email, Phone, Number, Date, Dropdown, Paragraph, Checkbox), where it is stored (Keep as extra field, First name, Last name, Full name, Email, Phone, School (find or create), Program of interest, Entry term, Graduation year, Entry type, Residency, City, State / region, Country, Parent / guardian name, Parent email, SMS consent, Message → application notes), a placeholder, Required, Move up, Move down and Remove. _(page-38)_
35. **When** they type a label and never set the key by hand, **Then** the key ("key <key>") follows the label. _(page-39)_
36. **When** a question becomes a Dropdown, **Then** "Option 1, Option 2" appear, edited comma-separated. _(page-40)_
37. **When** they press Add a question, **Then** "New question" (key `question`, `question_2`…) is added as an extra field. _(page-41)_
38. **Given** bad questions, **Then** the problems read "Every question needs a label.", "<name> needs a key…", "Field key … is used twice.", "… needs between 1 and 100 options.", "… lists an option twice.", "… maps to Email, so it must be an Email question.", "… must be a text, email, phone, dropdown or paragraph question.", "<a> and <b> save to the same place." and "Use at most 50 questions." _(page-42)_
39. **Given** publishing, **Then** the page needs a headline, a question, one question mapped to Email and one mapped to Name or First name. _(page-43)_
40. **Given** Routing, **When** "Open an application for each submission" is off ("Off = create the prospect and a note only."), **Then** Funnel and Starting stage are disabled. _(page-44)_
41. **When** they pick a Funnel ("Default funnel"), **Then** the stage resets and Starting stage ("First stage") lists that funnel's open stages. _(page-45)_
42. **Given** Routing, **Then** it holds Default program ("Used when the form has no program question.") and Default entry term ("Any term"). _(page-46)_
43. **When** they type a Source code, **Then** it is lowercased with other characters made "-", recorded on each application and made on first use; a bad one reads "Source codes use letters, numbers, - and _ (at most 64)." _(page-47)_
44. **Given** Tags (comma-separated, put on the prospect and the application), **Then** at most 20 tags of 1 to 64 characters, no repeats, each refused with its own message. _(page-48)_
45. **Given** Prospect stage, **Then** the choices are Inquiry, Engaged and Applicant, for prospects the page creates. _(page-49)_
46. **Given** "Counselor who owns submissions", **Then** the admin picks a member, searched on the platform, or "Unassigned". _(page-50, changed)_
47. **Given** Share, **Then** it shows the Public link with Copy ("Link copied") and "Add ?utm_source=…&utm_campaign=… to track where inquiries come from; they are stored with each submission." _(page-51)_
48. **Given** Share, **Then** "Embed on your website" shows the snippet: full width, at least 900 pixels tall, loaded lazily. _(page-52)_
49. **Given** Share, **Then** "<n> so far · see prospects" links to Prospects. _(page-53)_
50. **Given** the editor, **Then** a scaled live preview shows the page as visitors see it, branded from Settings → Branding and following each keystroke, beside the tabs on wide screens and below them otherwise. _(page-54)_
51. **Given** Finder is set up, **Then** the preview shows "Ask a question / Our AI agent answers in seconds, at any hour." where the chat goes. _(page-55)_
52. **When** they submit the preview's form, **Then** nothing is sent; the thank-you shows with "Back to the form (preview)". _(page-56)_
53. **Given** ad tags are set, **Then** the preview never loads them. _(page-57)_
54. **Given** the community platform, **Then** Pages lists the sample's published "Request information" page and its sample submissions; a write opens the upgrade dialog. _(page-58, changed)_
55. **Given** the Chief of Staff drafted a page, **Then** it shows here as a draft it cannot publish. _(page-59)_
56. **Given** unsaved changes, **When** they leave the editor, **Then** it asks first. _(page-66, new)_
57. **Given** Finder is not set up, **Then** the New dialog has no "From a brief" part. _(page-60)_
58. **When** an admin writes a brief (2,000 characters at most), keeps "A page" and presses Draft the page, **Then** it reads "Drafting…", Finder writes the title, headline, subheadline, highlights, program, term and button from the school's documents, and the draft saves with the dialog's funnel, stage, program and term and opens in the editor. _(page-61, changed)_
59. **Given** the brief names an event, **Then** the draft carries its start, end, place and sign-up deadline in the event's time zone; a date with no year means the next one. _(page-62)_
60. **Given** the drafted address is taken, **Then** -2, -3… is added until the platform reports it free. _(page-63, changed)_
61. **Given** Finder's answer is unusable (not the expected shape, no title, over a minute, refused), **Then** "Finder could not draft this page. <reason>" shows and nothing is saved. _(page-64)_
62. **Given** the Draft button, **Then** it is disabled without a brief (a page) or a program (a taster course), while drafting, and until the list loads. _(page-65)_
63. **Given** a published page, **When** a visitor opens its link or QR code, **Then** with no sign-in they see the institution's band (logo, name, "Admissions"), the headline and subheadline, the hero image, the paragraphs, the highlights, the program and term, and the form. _(pub-01)_
64. **Given** a phone, **Then** everything stacks in one column with the form last; on a large screen the form sits on the right and stays in view. _(pub-02, was P4)_
65. **Given** an unknown address, a draft, another app's form or an inactive platform, **Then** "This page is not available" / "The link may be out of date or the page has not been published yet. Please contact the admissions office directly." shows, hinting at nothing that exists. _(pub-03, was L1)_
66. **Given** the platform fails or throttles and the server holds no answer of the last 60 seconds, **Then** "This page can’t load right now. Please try again in a few minutes." shows; no older copy is served. _(pub-04, changed)_
67. **Given** the form, **Then** each question shows its label, a red * when required, its help and its placeholder; dropdowns start at the placeholder or "Choose…"; Paragraph, Checkbox, School and Program questions take the full width. _(pub-05)_
68. **Given** a phone, **Then** phone questions open the phone pad, numbers the decimal pad, and name, email, phone, city, state and country offer autofill. _(pub-06)_
69. **When** the visitor presses the button (the page's label, or "Request information"), **Then** it reads "Sending…" and stays disabled until the platform answers. _(pub-07, was P1)_
70. **Given** the platform files the answers, **Then** a thank-you replaces the form: the page's title (else "Thanks") and its message. _(pub-08)_
71. **Given** a required answer is missing or an email, number, date or choice is invalid, **Then** each message shows under its question with "Please fix the highlighted fields." above the button; typing clears that question's message. _(pub-09)_
72. **Given** neither a name nor an email, **Then** "A name or an email address is required." shows. _(pub-10)_
73. **Given** the page was unpublished after it opened, **Then** "This page is no longer accepting requests." shows. _(pub-11)_
74. **Given** more than 20 submissions a minute from one network, **Then** "Too many requests from your network. Please try again in a minute." shows. _(pub-12)_
75. **Given** any other failure, **Then** "We could not send your request right now. Please try again in a few minutes." shows; with no connection, "We could not reach the server. Check your connection and try again." _(pub-13)_
76. **Given** identical answers within ten minutes (a double click or a reload), **Then** the visitor sees the thank-you and nothing is filed twice. _(pub-14)_
77. **Given** a bot fills the hidden Website field, **Then** it gets a normal thank-you and nothing is stored. _(pub-15)_
78. **Given** a submission, **Then** the platform reuses the prospect with that email (filling only empty details) or creates one with the page's stage and counselor, opens "Name — Program · Term" in the page's funnel and stage when the page opens one, puts the page's tags on both, and logs a note listing every answer and the page's address; the prospect's email consent is Yes. _(pub-16, changed)_
79. **Given** the address carries utm tags or ad click ids (gclid, gbraid, wbraid, fbclid), **Then** up to eight are kept with the submission, click ids first. _(pub-17)_
80. **Given** a form that asks for a phone or SMS consent, **Then** under the button reads "We use what you share only to contact you about admissions. Message and data rates may apply to texts; reply STOP to opt out."; a form that asks neither drops the texts sentence. _(pub-18, changed)_
81. **Given** the footer, **Then** it shows the institution's name, the admissions email as a mail link, and "Powered by ibl.ai". _(pub-19)_
82. **Given** a browser set to Spanish, French or Chinese, **Then** the page stays in English. _(pub-20, was P1, changed)_
83. **Given** Branding, **Then** the band and buttons use the accent (blue when unset or invalid), and the name and logo fall back to the platform's. _(pub-21)_
84. **Given** a shared link, **Then** its preview card shows the headline, subheadline and hero image, and the tab reads "<title> · <institution>". _(pub-22)_
85. **Given** an unavailable page, **Then** the tab reads "Page not available" and search engines are told not to index it. _(pub-23)_
86. **Given** Finder is set up, **Then** a chat titled "Ask a question" sits on the page under the copy (beside the form on large screens) and loads when it scrolls into view. _(pub-27, was P1 and P4)_
87. **Given** Finder is not set up, **Then** the page has no chat. _(pub-28, was P3)_
88. **Given** a school embeds the page with the snippet, **Then** it shows inside their site. _(pub-33)_
89. **Given** the community platform, **Then** its public addresses show the sample's pages, whose forms and chat send nothing and say so. _(pub-35, changed)_

---

### User Story 7 - See how the cycle is going (Priority: P2)

A director or counselor opens Funnel to see the platform's own totals for this cycle: open
applications, inquiries, tuition in the funnel, enrollments, what is due, applications by stage,
enrolled against withdrawn, and what is next.

**Why this priority**: it is how a team knows whether outreach is working, but every number on
it comes from records the P1 stories create.

**Independent Test**: On a throwaway platform with seeded prospects, applications and activities,
open Funnel and compare every tile and panel with the platform's own counts; empty the platform
and see the getting-started card; break the connection and see the error.

**Acceptance Scenarios**:

1. **Given** a member opens Funnel, **When** it loads, **Then** the header reads "Funnel" / "How this cycle is going — inquiries, open applications and enrollments", with New prospect, Log activity and New application. _(fun-01)_
2. **When** they press New prospect, Log activity or New application, **Then** that page opens with its New dialog open. _(fun-02)_
3. **Given** a platform with no prospects and no applications, **Then** a plain "Your admissions workspace is ready" card offers Add a prospect, Open an application and "Publish a landing page", in three steps. _(fun-03, changed)_
4. **Given** the data is loading, **Then** the SDK spinner shows alone, and nothing else paints until the numbers are in. _(fun-04, changed)_
5. **Given** the data, **Then** the page runs full-bleed on the analytics background, and "Open applications" shows the platform's open count across every funnel ("across every funnel", with a tip). _(fun-05, changed)_
6. **Given** the data, **Then** "Inquiries this month" counts prospects created since the 1st, with "N prospects on record". _(fun-06)_
7. **Given** the data, **Then** "Est. net tuition" shows the open estimates in compact English currency ("$X in funnel", or "add estimates on applications"), in the currency most open applications use. _(fun-07, changed)_
8. **Given** the data, **Then** "Weighted yield" shows the open estimates times each stage's probability. _(fun-08)_
9. **Given** the data, **Then** "Enrolled this month" shows the count with its value, or "since the 1st". _(fun-09)_
10. **Given** the data, **Then** "Due today" shows the platform's count of open activities due today, with "N overdue items" or "nothing overdue", and overdue in amber. _(fun-10, changed)_
11. **Given** the data, **Then** "Applications by stage" shows the default funnel's open stages as bars sized by est. net tuition, with compact labels, tip "N applications · $X", the funnel's name and "Open board". _(fun-11)_
12. **Given** the funnel has no open applications, **Then** "No open applications in this funnel yet." shows. _(fun-12)_
13. **Given** the data, **Then** "Enrolled vs withdrawn" shows the last six months, labelled in English; with none: "No enrollments or withdrawals in the last six months." _(fun-13, changed)_
14. **Given** the data, **Then** "Up next" lists the six soonest open activities in the platform's order, with "View all"; with none: "Nothing scheduled. Your team is all caught up." _(fun-14, changed)_
15. **Given** the data, **Then** "New prospects" lists the five newest (stage, then program · entry term, else email); with none: "No prospects yet." _(fun-15)_
16. **Given** the data, **Then** "Recent applications" lists the five newest ("<prospect> · added X ago", tuition, status); with none: "No applications yet." _(fun-16)_
17. **Given** the totals or a list fail, **Then** the panel that failed shows the platform's message and Try again, never a zero or an empty panel. _(fun-17, changed)_
18. **Given** the community platform, **Then** every number comes from the sample (US25). _(fun-18)_
19. **Given** a phone, **Then** the tiles go to one column, then two, three and six as the screen widens, and the panels stack. _(fun-19)_

---

### User Story 8 - Know the schools and partners prospects come from (Priority: P2)

A counselor keeps the high schools, colleges, community organizations, agencies and employers
their prospects come from, with each one's type, address, counselor, prospects, applications
and timeline.

**Why this priority**: schools are how outreach territories are worked, but a prospect can be
kept without one.

**Independent Test**: As a counselor, create a school, find it by name, counselor and tag, edit
every field, add a prospect from it, log a note on it, and delete it; see its prospects and
applications keep their records.

**Acceptance Scenarios**:

1. **Given** a member opens Schools, **Then** "Schools & partners" shows the count, its description and 50 rows a page. _(sch-01)_
2. **Given** the list, **Then** its columns are Name, Type, City / State (else Country), Counselor, Tags and Created; a row click or Enter opens the school. _(sch-02)_
3. **When** they type in "Search schools by name…", **Then** after a short pause the platform matches names. _(sch-03)_
4. **When** they filter by Counselor or Tag (each searched on the platform) and press Clear, **Then** the filters apply and reset. _(sch-04, changed)_
5. **Given** nothing matches, **Then** "No schools match these filters" / "Try a different name, counselor or tag." shows; with no schools at all, "No schools yet" and "Add your first school". _(sch-05)_
6. **Given** the list fails, **Then** the platform's message and Try again show, never "No schools yet". _(sch-06, changed)_
7. **When** they open New school (the button, a `?new=1` link or ⌘K), **Then** the dialog holds Name (required), Type ("Not set" and seven types), Street, City, State / region, Postal code, Country and Counselor (me). _(sch-07)_
8. **Given** no name, **Then** Create school is disabled; when it saves, "<name> added" confirms and the school opens. _(sch-08, was C2)_
9. **Given** a name another school holds, **Then** "Already in use on this platform" shows next to the field; any other refusal shows the platform's message, else "Could not create this school". _(sch-09, changed)_
10. **Given** the record, **Then** it shows the name (editable in place), "<type> · <City, State> · N prospects", Add prospect, and More actions → Delete school. _(sch-10)_
11. **Given** Details, **Then** it holds Type, the five address lines (clearing one removes it), Counselor, Tags, Created and Updated. _(sch-11)_
12. **Given** Prospects, **Then** it pages this school's prospects (Intended program, Grad year, Counselor) with "N prospects" and Add prospect, which opens the dialog prefilled and stays on the page. _(sch-12, changed)_
13. **Given** no prospects from the school, **Then** "No prospects from here yet" / "Add the students you are reaching at <school>…" shows. _(sch-13)_
14. **Given** Applications, **Then** it pages this school's applications with New application prefilled; with none: "No prospect from <school> has started an application yet." _(sch-14, changed)_
15. **When** they delete ("Delete <name>?" / "…prospects and applications stay — they simply lose their school."), **Then** "<name> deleted" shows and Schools opens; its prospects and applications keep their records. _(sch-15)_
16. **Given** a school that no longer exists, **Then** "This school no longer exists" / "It may have been deleted by someone else on your team." shows; one that cannot be read shows the platform's message and a way back. _(sch-16, changed)_
17. **Given** a phone, **Then** the table scrolls sideways and the record stacks into one column. _(sch-17)_
18. **Given** a school, **When** a counselor opens its Timeline tab, **Then** the activities logged on the school show, open and history, paged by the platform. _(sch-18, new)_
19. **Given** the school's timeline, **When** they log a note there, **Then** it is saved against the school. _(sch-19, new)_

---

### User Story 9 - Work with the Chief of Staff (Priority: P2)

Every member of the outreach team works through one agent, the Chief of Staff. Home is the
whole conversation with today's brief beside it; a Chief of Staff button opens the same agent
beside every other page. It looks up and changes the records the screens show, through finder's
tool endpoint, and never sends, deletes or merges anything. An admin sets it up in one press.

**Why this priority**: the product is "an agent, not a dashboard", but every record and screen it
works on already stands without it (P1).

**Independent Test**: As an admin in Admin mode on a throwaway platform with the tool endpoint
reachable over https, set up the Chief of Staff, ask for today's brief, ask it to add a prospect,
log a call and move an application, and check each change on its record page; re-sync it; as a
member, open the side panel on Prospects and start a new conversation.

**Acceptance Scenarios**:

1. **Given** a member on a platform with a Chief of Staff, **When** they open Home, **Then** the page is titled "Chief of Staff", greets them with "Good to see you, <first name> — ask about prospects, applications, deadlines, or hand off the follow-ups", and the conversation fills it. _(home-01)_
2. **Given** Home while the settings load, **Then** the SDK spinner shows alone. _(home-02, changed)_
3. **When** they press New conversation in the header, **Then** a fresh thread starts. _(home-03)_
4. **Given** a link naming an earlier session, **When** Home opens with it, **Then** that thread resumes. _(home-04)_
5. **When** they press Funnel, **Then** the Funnel dashboard opens. _(home-05)_
6. **Given** a wide screen, **When** they press Today, **Then** the brief hides or shows, and the choice is remembered in this browser. _(home-06)_
7. **Given** the brief, **Then** it shows Open applications, Due today (with "N overdue"), Prospects and Live landing pages, each linking to its list. _(home-07)_
8. **Given** the default funnel, **Then** the brief shows each stage's bar and count, with Full dashboard. _(home-08)_
9. **Given** the brief, **Then** "Up next" lists four activities with All activities, and "New prospects" lists four with Add. _(home-09)_
10. **Given** no prospects, **Then** the brief reads "No prospects yet — publish a landing page or add one." _(home-10)_
11. **Given** a read for the brief fails, **Then** that part of the brief shows the platform's message, never zeros. _(home-11, changed)_
12. **Given** no Chief of Staff and a member who is not an admin, **Then** "Meet your Chief of Staff" says "A platform admin has not set up the Chief of Staff yet. Ask them to open Settings → Chief of Staff." _(home-12, changed)_
13. **Given** no Chief of Staff and an admin, **Then** the card shows whether the platform can reach finder's tool endpoint over https, "Institution name (how the agent refers to you)", Set up the Chief of Staff, and Settings. _(home-13, changed)_
14. **When** the admin presses Set up the Chief of Staff and it succeeds, **Then** "Chief of Staff is ready" shows, the setup log lists each step, and the conversation replaces the card. _(home-14)_
15. **Given** setup fails, **Then** the platform's message (else "Setup failed") shows with the step that failed. _(home-15, changed)_
16. **Given** the setup status cannot be read, **Then** the error shows and Set up stays disabled. _(home-16)_
17. **Given** the tool endpoint is not reachable over https, **Then** the card warns that the Chief of Staff would get no tools, in plain words with no configuration names. _(home-17, changed)_
18. **Given** the community platform, **Then** there is no Chief of Staff: the card's Create Your Platform opens the upgrade dialog, and the brief shows the sample's numbers. _(home-18)_
19. **Given** any page but Home, **When** they press Chief of Staff in the top bar, **Then** the panel opens beside the page and pressing again hides it; open or closed is remembered. _(home-19)_
20. **When** they press the panel's New conversation, **Then** a fresh thread starts without leaving the page. _(home-20, changed)_
21. **When** they press Close, **Then** the panel closes; on a phone it covers the page from the right. _(home-21)_
22. **Given** Home, **Then** the top-bar button and the panel are absent. _(home-22)_
23. **Given** no Chief of Staff, or the community platform, **When** the panel opens, **Then** it shows the short setup card. _(home-23)_
24. **When** they choose New conversation in the sidebar, **Then** Home opens on a fresh thread; on the community platform the upgrade dialog opens. _(home-24)_
25. **Given** a member the platform does not let chat with the Chief of Staff, **When** they open Home, **Then** "You can’t use the Chief of Staff on this platform" shows; they are never signed out for it. _(home-25, changed)_
26. **Given** the conversation, **Then** its message box stays disabled until the agent's permissions load. _(home-26)_
27. **When** a member asks "Give me today’s brief.", **Then** it answers with open applications by stage, due today and overdue, inquiries in the last seven days, stale applications and deadlines in the next fourteen days. _(cos-01)_
28. **Given** a new conversation, **Then** eight suggested prompts are offered, among them "Who should we write to today?" and "Find students on Reddit who are planning to study nursing." _(cos-02)_
29. **Given** a question about people or numbers, **Then** it looks up prospects, applications, tasks, schools, tags, the team and pages before it answers. _(cos-03)_
30. **Given** "add a prospect" with an email already on file, **Then** it is refused, naming who has it. _(cos-04)_
31. **Given** a request to change Do not contact, email or SMS consent, where someone was found, or their conversations, **Then** it is refused: these are set by a person only. _(cos-05, cos-06, changed)_
32. **Given** application requests, **Then** it opens, moves, enrolls, withdraws (with a reason) and edits applications; on a platform with no funnel it says "This platform has no funnel yet…". _(cos-07, changed)_
33. **Given** work to record, **Then** it logs an activity on a prospect or an application, completes tasks and tags records. _(cos-08)_
34. **Given** "create a landing page", **Then** it drafts an unpublished page with an existing source and a free address, gives its link and editor link, and the page waits under Pages to approve. _(cos-09)_
35. **Given** a request to delete or merge, **Then** it says it cannot and points to the record page. _(cos-10)_
36. **Given** any request to send, **Then** it sends nothing; its drafts wait under Needs you. _(cos-11)_
37. **Given** a tool the platform refuses, **Then** the agent is told "Platform request failed (<status>): …". _(cos-12)_
38. **Given** a platform that cannot keep apps apart, **Then** every tool fails with the scope message. _(cos-13)_
39. **Given** an admin in Admin mode on Settings → Chief of Staff, **Then** "The agent" shows Status ("Set up · <date>" or "Not set up yet"), the agent id, and the tool server ("MCP server #id → <address>" or "Not registered"), dates in English. _(cos-14, changed)_
40. **When** they press "Tune in the Agentic OS" or "Open the conversation", **Then** the agent opens in the OS, or Home opens. _(cos-15)_
41. **Given** the setup card, **Then** it reads "Checking…", then whether the platform can reach the tool endpoint over https. _(cos-16, changed)_
42. **Given** an Institution name, **When** they press Set up the Chief of Staff, **Then** as that admin finder creates the agent, registers the tool endpoint, mints the `finder-tools` key into the platform's connection (the key passes through the page and is never stored by finder), wires the tools, adds the prompts and saves the ids, and "Chief of Staff created" shows with the step log. _(cos-17, changed)_
43. **Given** an agent exists, **When** they press Re-sync the agent, **Then** finder's prompt and wiring are restored (replacing a prompt edited in the OS, as the button warns), the key rotates, everything else in the OS stays, and "Chief of Staff re-synced" shows. _(cos-18, changed)_
44. **Given** a platform that limits keys by role, **Then** the tools act with the CRM User role; otherwise as the admin who ran setup, and the tool table says which. _(cos-19)_
45. **Given** the tool endpoint is not reachable over https, **When** setup runs, **Then** the agent is made with no tools, and the log says so. _(cos-20)_
46. **Given** setup failed after the agent was created, **When** it runs again, **Then** it reuses that agent. _(cos-21)_
47. **Given** a member who is not an admin, or an unreadable status, **Then** Set up is disabled. _(cos-22)_
48. **When** they choose "Use an agent you already have instead" and save an id, **Then** "Agent saved. Run setup to give it finder’s tools." confirms; a malformed id reads "That does not look like an agent id…". _(cos-23)_
49. **Given** the tab, **Then** "What the agent can do" lists every tool with its first sentence and whether it reads or writes. _(cos-24)_
50. **Given** the community platform, **Then** no Chief of Staff can be set up and the tool endpoint refuses its calls. _(cos-25, changed)_
51. **Given** the platform lists the tool endpoint's tools with the key, **Then** the Chief of Staff's 28 tools come back. _(cos-26)_
52. **Given** a call with no key, more than ten messages, a GET or a DELETE, **Then** the tool endpoint answers 401, 400, 405 or 204. _(cos-27)_
53. **Given** a tool call, **Then** the endpoint reads the platform's settings and records with the key the platform presented, keeps nothing between calls, and stops at its per-call budget of platform calls with a message the agent can read. _(cos-28, changed)_

---

### User Story 10 - Answer students with Finder (Priority: P2)

Finder is the platform's second agent, and it works in public. A prospective student or a parent
finds it on a landing page, at `/chat/<platform>`, or in the launcher on the school's own site,
and talks to it without signing in. It says it is an AI, answers only from the school's documents,
signs people up for events, records what they asked, honors "do not contact me" at once, and
hands them to a counselor. What a visitor can make it do is fixed in its tools, never in its
prompt. An admin sets it up in one press and controls what it knows, how it sounds, where it may
appear and who gets its handoffs.

**Why this priority**: answering at any hour is the product page's promise, but every page and
record works without it (P1).

**Independent Test**: As an admin in Admin mode on a throwaway platform that limits keys by role,
set up Finder, upload a document, list an allowed site, then as a signed-out visitor ask a
question answered by the document, sign up for an event, ask not to be contacted and ask for a
counselor; find each result on the records and under Needs you; open the chat framed by an
unlisted site and see it refused.

**Acceptance Scenarios**:

1. **Given** a platform with Finder, **When** a visitor opens the chat page, **Then** with no sign-in they see the band, "You’re chatting with an AI agent, not a person. It answers from <institution>’s published information and can bring in a counselor.", and the chat. _(chat-01, was R6)_
2. **Given** Finder's tools are not connected, **Then** the line ends at "…published information." _(chat-02)_
3. **Given** no Finder, or an unknown platform, **Then** "This chat is not available" / "The link may be out of date. Please contact the admissions office directly." shows, with no AI line. _(chat-03, was P2)_
4. **Given** the chat is starting, **Then** the SDK spinner shows alone. _(chat-04)_
5. **Given** the chat is ready, **Then** it greets "Hi, I’m Finder, an AI agent for <institution>. Ask me about programs, costs, deadlines or visiting." and offers "What programs do you offer?", "When is the application deadline?", "Can I visit campus?" and "How much does it cost, and is there financial aid?" _(chat-05)_
6. **Given** the chat, **Then** it offers no voice, dictation, screen share, file upload, camera, canvas, memory, prompts, skills or cowork. _(chat-06)_
7. **Given** the platform refuses for billing, **Then** the line reads "The agent can’t answer right now. Please contact the admissions office." _(chat-07)_
8. **Given** a staff member is signed in on the same browser, **Then** the visitor stays anonymous; no staff session rides along. _(chat-08)_
9. **Given** a returning visitor, **Then** a new conversation starts and earlier messages are not shown. _(chat-09)_
10. **Given** a conversation, **Then** Finder says it is an AI in its first reply and whenever asked, answers only from the school's documents naming the document, offers a counselor (or the admissions office's contact) when the documents don't answer, never promises admission, a scholarship or aid nor states a figure not in the documents, replies in the visitor's language, and asks for personal details only when needed (never a social security number, password, payment or health details). _(chat-10)_
11. **Given** a reply that promises admission, a scholarship or an aid amount, or gives medical, legal or immigration advice, **Then** the platform's guardrail blocks it and the visitor reads "I can’t answer that reliably. An admissions counselor can help you with it." _(chat-11)_
12. **Given** the chat sits on a landing page, **Then** Finder knows the page, its event's date and place, its lessons, and whether the form beside it is still open. _(chat-12, was P1)_
13. **Given** a chat link that names a page but is not framed in it, **Then** Finder is told the visitor came from that page. _(chat-13)_
14. **Given** the link names a draft or a malformed page, **Then** Finder knows only the institution and the admissions email. _(chat-14)_
15. **Given** the chat is inside a landing page, **Then** it drops its own band. _(chat-15)_
16. **Given** each turn, **Then** Finder is told the conversation id and where it runs (landing page, site widget, chat page), so what it saves links back to this chat. _(chat-16)_
17. **Given** the tab, **Then** it reads "Chat with admissions · <institution>" and search engines are told not to index it. _(chat-17)_
18. **Given** a browser set to Spanish, French or Chinese, **Then** the chat page's own words stay in English; Finder's replies follow the visitor's language. _(chat-18, changed)_
19. **Given** a school pasted the launcher with its platform, **Then** an "Ask admissions" button sits at the bottom right of their site (its label and color can be set), opening the chat in a panel (up to 400 × 640, fitting phones) that the button hides and shows again. _(chat-19)_
20. **Given** the launcher lacks the platform, **Then** no button appears and the console says "Finder: the embed script needs a data-platform attribute." _(chat-20)_
21. **Given** a site not listed under Finder → Website, **Then** the browser refuses to show the chat in it. _(chat-21)_
22. **Given** a listed site, **Then** the chat loads with the band and the AI line, and Finder knows it runs as a site widget. _(chat-22)_
23. **Given** the launcher button, **Then** it announces whether the panel is open. _(chat-23)_
24. **When** a visitor asks about visits, **Then** Finder lists up to 20 open, published events, soonest first, with the date and time in the event's time zone, the place, the sign-up deadline and the program. _(rec-01)_
25. **Given** the events cannot be read, **Then** Finder offers a counselor instead. _(rec-02)_
26. **When** a visitor gives a first name, last name and email (a phone, and texts, only if they offer them) for an open event, **Then** they are signed up exactly as the page's form would file them (the prospect reused by email or created, the application in the page's funnel, the page's tags on both, the page's stage and counselor), a visit is logged on their record, email consent is Yes, and a confirmation is drafted for staff to send; nothing is emailed. _(rec-03, changed)_
27. **Given** the event is closed, unpublished or not an event, **Then** Finder is told it is not open and lists the current events. _(rec-04)_
28. **Given** that email is already signed up for that event, **Then** Finder gets the same "booked" answer, so the visitor never learns what is on file, and nothing is filed twice. _(rec-05)_
29. **When** a visitor wants to hear back, **Then**, given an email and a summary, a note "Inquiry in chat" lands on their record (found or new), owned by the program's counselor, and email consent is Yes. _(rec-06, changed)_
30. **When** a visitor asks not to be contacted, **Then** their record is marked opted out (texts off too) at once with the note "Asked not to be contacted"; for a student found on a social channel the CRM app's copy gets Do not contact, or a note asks staff to tag it by hand. _(rec-07)_
31. **When** a visitor asks for a person, raises their own application, decision or aid, makes a complaint or a safety concern, or the documents don't answer, **Then**, given an email, reason and summary, "Talk to <name>" goes under Needs you, linked to the conversation, to the program's counselor, else the person's counselor, else the platform's handoff person. _(rec-08)_
32. **Given** that person already has an open handoff, **Then** no second one is made. _(rec-09)_
33. **Given** an existing prospect, **Then** the chat never changes their details: it only links the conversation and adds notes; the one change it can make is less contact. _(rec-10)_
34. **When** a visitor asks to see a record, a status or a decision, **Then** Finder cannot: no tool returns a person's data. _(rec-11)_
35. **Given** a platform failure during a write, **Then** Finder says it did not go through and offers a counselor; no platform text reaches the visitor. _(rec-13)_
36. **Given** malformed details (a name with < > @ / :, a bad email or phone, text too long), **Then** the tool refuses with "Invalid arguments: …". _(rec-14)_
37. **Given** a caller without a working platform key, **Then** Finder's tool endpoint answers 401 and runs nothing. _(rec-15)_
38. **Given** the tools are not connected, **Then** Finder only answers: it points to the page's form and the admissions office's contact and never claims a booking or a save. _(rec-16)_
39. **Given** an admin in Admin mode, **Then** the sidebar shows Finder and its page opens; for a member, or outside Admin mode, the row is gone and the address opens Home. _(rec-17)_
40. **Given** the community platform, **Then** Finder's page explains that the community platform cannot host an agent the public talks to, and setting it up opens the upgrade path. _(rec-38, changed)_
41. **Given** the page is loading, **Then** the SDK spinner shows alone. _(rec-18, changed)_
42. **Given** Finder is not set up, **Then** "Set up Finder" explains it and asks the "Name of the school", prefilled from Branding. _(rec-19, changed)_
43. **When** the admin presses Set up Finder, **Then** it reads "Setting up…"; as that admin, finder mints the `finder-student-tools` key with the CRM User policy (the key passes through the page and is never stored), creates and configures the agent, registers its tool endpoint and connection, adds the prompts and saves the ids; "Finder is set up" confirms, the tabs appear, and the setup log shows every step, failures included. _(rec-20, changed)_
44. **Given** the platform does not limit keys by role, **Then** setup stops with "This platform does not limit API keys by role, so Finder’s public tools cannot be set up safely. Turn on role-based access for the platform, then run setup again." and leaves no agent behind. _(rec-21)_
45. **Given** finder's tool endpoint is not reachable over https, **Then** Finder is made and answers from its sources, and the header reads "Answers questions only. Signing up and handing over from chat need finder’s tools at a public https address." _(rec-23, changed)_
46. **Given** the tools are connected, **Then** the header reads "Answers questions, signs visitors up and hands over to a counselor." _(rec-24)_
47. **Given** setup ran, **Then** Finder is open to anonymous visitors and hidden from Explore, has safety on and virtual machine, memory and sub-agents off, has its guardrail, greeting and starters, and has its own tool endpoint as its only tool. _(rec-25)_
48. **Given** Finder is set up, **Then** its tabs are Sources, Name and voice, AI notice, Guardrails, Model, Spend, Website, Handoffs and Channels; on a phone they scroll sideways. _(rec-26)_
49. **Given** Sources, **Then** the admin uploads the catalog, costs, deadlines and aid policy (50 MB at most a file) with the SDK's documents tab. _(rec-27)_
50. **When** the admin saves "How should Finder sound?" (1,500 characters at most; "A few plain sentences…"), **Then** setup runs again with that voice and the institution's name, and "Saved" or the error shows; the SDK's agent settings sit below. _(rec-28, changed)_
51. **Given** an admin in Admin mode, **Then** Run setup again re-syncs Finder, warning that it rotates the key and puts back finder's prompt and tools. _(rec-37, changed)_
52. **Given** AI notice, Guardrails (flagged prompts hidden), Model and Spend, **Then** each is the SDK's tab, as shipped. _(rec-29)_
53. **Given** the SDK tabs, **Then** their buttons appear only with the admin's grants on Finder; a grant read that fails shows its error. _(rec-30, changed)_
54. **Given** Website, **Then** "Chat page" links to `https://<finder>/chat/<platform>`. _(rec-31)_
55. **When** the admin lists "Sites that may show the chat", one per line, **Then** an invalid line reads "Use full addresses that start with https://, with nothing after the site’s name." and disables Save; Save stores the list. _(rec-32)_
56. **Given** Website, **Then** "Paste this before </body> on your site" shows the launcher's line. _(rec-33)_
57. **Given** Handoffs, **Then** the admin sets "Handoffs go to" (a counselor or "No one in particular") and By program rows (Program, Counselor, Remove), with Add a program and Save; a program removed or renamed is gone after Save. _(rec-34, changed)_
58. **Given** Channels, **Then** Website shows Connected; Email shows "Through <connector>, one approved message at a time." or Not connected with its hint; Text and Phone show "Not connected · Not available yet." _(rec-35)_
59. **Given** any save fails, **Then** the platform's message, else "That didn’t save", shows. _(rec-36)_

---

### User Story 11 - Act on what needs you (Priority: P2)

Nothing an agent prepares acts without a person. Shortlists of students found, handoffs from
Finder, messages waiting to be sent and pages waiting for approval gather under Needs you, where
a counselor or an admin picks them up.

**Why this priority**: it is where people stay in charge of the agents (Principle VII); without
the agents (US9, US10) it is empty.

**Independent Test**: Seed a handoff, a drafted message, a shortlist and an unpublished page on a
throwaway platform; as a counselor see only their own and unassigned items, as an admin in Admin
mode see everyone's and the pages; close the handoff.

**Acceptance Scenarios**:

1. **Given** any member, **When** they press Needs you (with its count) in the sidebar, **Then** the page lists People found, Handed to a person, Messages to send and Pages to approve, each with "· N". _(need-01, was R1, changed)_
2. **Given** the page is loading, **Then** the SDK spinner shows alone. _(need-02, changed)_
3. **Given** a list fails to load, **Then** that list shows the platform's message in its place; the pages list too. _(need-03, need-04, changed)_
4. **Given** nothing waits, **Then** "Nothing needs you" / "People found, handoffs from Finder, messages waiting to be sent and pages waiting for approval show here." _(need-05, changed)_
5. **Given** a counselor, **Then** only their own and unassigned items show, and every shortlist; an admin in Admin mode sees everyone's. _(need-06)_
6. **Given** Admin mode, **Then** unpublished pages show with Review, which opens the editor. _(need-07)_
7. **Given** the page is open, **When** a minute passes, **Then** the lists and the sidebar's count refresh; each list pages through the platform rather than stopping at 100. _(need-08, changed)_
8. **Given** a handoff, **Then** it shows its title (linked to the prospect), the reason and summary, the counselor or "No counselor yet", Open conversation when there was a chat, and Done. _(need-09, was R4)_
9. **When** they press Done on a handoff, **Then** it leaves the list; a failure reads "That didn’t save". _(need-10, was R4, changed)_
10. **Given** Finder hands a visitor over, **Then** "Talk to <name>" carries the reason, the summary and "Handed over by Finder (AI)", and goes to the program's counselor, else the prospect's counselor, else the platform's "Handoffs go to" person, else nobody. _(need-11, was R4)_
11. **Given** an open handoff, **When** Finder hands the same person over again, **Then** no second handoff is made. _(need-12)_
12. **Given** a drafted message, **Then** it shows the title, the text and the counselor, with Review. _(need-13, was R5)_
13. **Given** a shortlist, **Then** it shows what was asked, "<where> · N people · <when>" and Review. _(need-14, was R10)_
14. **Given** an admin in Admin mode, a mail connector and at least one email waiting, **Then** Approve and send all shows. _(need-15, changed)_
15. **Given** the community platform, **Then** Needs you answers from the sample: "Nothing needs you". _(need-16)_

---

### User Story 12 - Reach out with a person's approval (Priority: P2)

Every morning the Chief of Staff works out who is due a message and why (a sign-up with no
confirmation, an event three days away, the next step of an application, a student found on a
social channel) and drafts each one under Needs you. A person sends it: an email through the
school's mail connector with Approve and send, or a message from their own mail, phone or the
school's social account. Nobody is written to who did not opt in, outside quiet hours, or after
asking not to be.

**Why this priority**: timely follow-up is what moves a prospect, and it is the riskiest thing the
app does, so every send is a person's press.

**Independent Test**: On a throwaway platform with a mail connector and prospects at each stage,
schedule daily outreach, run it, and check who got a draft and who did not (and why); approve one
email, approve a batch, send one by hand, discard one, and try to send inside quiet hours and to
someone without consent.

**Acceptance Scenarios**:

1. **Given** daily outreach is scheduled, **When** the platform runs the Chief of Staff each morning, **Then** it lists who is due, queues one short message per person under Messages to send, ends with a one-line count, and sends nothing. _(out-01)_
2. **Given** someone signed up for an event still to come, through a page or the chat, **When** outreach runs, **Then** a confirmation is drafted for them. _(out-02)_
3. **Given** an event within three days whose confirmation was sent, **When** outreach runs, **Then** a reminder is drafted. _(out-03)_
4. **Given** an open application, **When** a step of its stage comes due, **Then** that step (a taster course, an event, a check-in, a welcome) is drafted once. _(out-04)_
5. **Given** a course step, **When** a published taster course matches the prospect's program and is not the one they came through, **Then** its link is offered; otherwise the step is skipped. _(out-05)_
6. **Given** an event step, **Then** the soonest published event still open for sign-up, for their program or for all, that they have not joined is offered. _(out-06)_
7. **Given** a step more than 30 days past due, **When** outreach is first switched on, **Then** it is not drafted. _(out-07)_
8. **Given** an enrolled or withdrawn prospect, or one with an open handoff, **Then** no nudge is drafted. _(out-08)_
9. **Given** a draft waiting, or a message sent in the last seven days, **Then** the next nudge waits; discarded drafts do not count. _(out-09)_
10. **Given** the daily allowance (Settings → Schedule, 50 by default), **When** the agents' drafts in 24 hours reach it, **Then** nothing more is queued and the agent is told to try again tomorrow; one list holds at most 50 and reports the rest as left over. _(out-10)_
11. **Given** people who may not be written to, **When** outreach lists, **Then** they are left out and counted. _(out-11)_
12. **Given** a course or event link, **Then** it is finder's own page, tagged with where the person was found and who sent it, and offered only when finder has an https address. _(out-12)_
13. **When** a member asks "Who should we write to today?", **Then** the Chief of Staff follows the same steps. _(out-13)_
14. **Given** a member asks for drafts, **Then** each is refused with why when the person opted out, has no address, has no consent for that channel, already has a draft waiting, was written to in the last seven days, is past the allowance, was found on a social channel (no email or text, ever), would break the direct-message rule, or is a record retired by a merge. _(out-14, changed)_
15. **Given** a draft with a link to anywhere but finder's pages or the school's sites, bare domains included, **Then** it is refused: "Leave it out: a person can add it when they review the draft." _(out-15, changed)_
16. **Given** an event page, **When** a member asks for confirmations or reminders for everyone signed up, **Then** the standard text is drafted for each, the people who cannot be contacted are skipped and counted, and the rest past the allowance wait for another request. _(out-16)_
17. **When** they press Review on a draft, **Then** the dialog shows To, Subject (email), Message, and for someone found the line finder adds. _(out-17, was R5)_
18. **Given** the dialog, **Then** its description says which applies: "This can’t be sent: <why>"; whether it went out is not known; "A staff member sends this from the school’s own account."; "Approve and send goes out through <connector>. Nothing leaves until you press it."; or "Finder sends nothing itself. Send it from your own mail or phone, then mark it sent." _(out-18, changed)_
19. **When** they press Open in mail app or Open in messages, **Then** their own app opens with the message filled in. _(out-19, was R5)_
20. **Given** they sent it themselves, **When** they press Mark sent, **Then** it is recorded as sent by them and leaves the list ("Marked sent"). _(out-20, was R5)_
21. **When** they press Discard, **Then** the draft is kept as a done note "Not sent: …" and that step is never drafted again; discarding a found student's message gives up the one message. _(out-21)_
22. **When** they press Copy, **Then** the whole text, the added line included, is copied ("Copied"). _(out-22)_
23. **Given** consent changed since the draft, **Then** Open, Mark sent and Approve and send are disabled with the reason. _(out-23)_
24. **Given** a direct-message draft, **Then** To reads "@handle on <channel>", Open profile opens the profile, a "N of 900 characters" counter shows (red when over), and Mark sent is disabled while over. _(out-24)_
25. **Given** an admin in Admin mode, a mail connector and an email draft, **When** they press Approve and send, **Then** the sending agent sends it unchanged through the school's mail, "Sent through <connector>" confirms, and it leaves the list. _(out-25, changed)_
26. **Given** a last-moment problem (opted out, address changed, someone already sending, no longer waiting, too long, an empty subject), **Then** "It was not sent. <why>" shows. _(out-26)_
27. **Given** the sending agent says no, **Then** "It was not sent. <its reason>" shows, and the person can retry or send it by hand. _(out-27)_
28. **Given** no clear answer, **Then** the dialog says it is not known whether it went out; Approve and send is hidden and Discard disabled. _(out-28)_
29. **Given** a member who is not an admin in Admin mode, **Then** Approve and send is not offered; they open the message in their own mail or ask an admin. _(out-29, changed)_
30. **Given** two approvals of one draft within three minutes, **When** the second arrives, **Then** "Someone is already sending this." shows. _(out-30)_
31. **When** they press Approve and send all, **Then** every email that would go is listed (name, address, subject; expand for the whole text), with the reason beside each one that will not: "Not an email", "No email address on file", "Asked not to be contacted", "No consent to email", "Already approved; it may have gone out". _(out-31, changed)_
32. **When** they press Send N messages, **Then** they go one at a time ("<done> of <total>") and end with "<sent> sent · <failed> not sent · <unknown> not known" and each failure's reason. _(out-32)_
33. **Given** a batch under way, **When** the dialog closes, **Then** nothing after the message in flight is sent. _(out-33)_
34. **Given** a person cannot be read, **Then** "Could not read the messages: …" shows; with nothing to send, Send is disabled. _(out-34)_
35. **Given** Do not contact is on, **Then** agents do not draft, review refuses and sending refuses. _(out-35, was R11)_
36. **Given** Do not contact, **Then** its hint reads "Set by a person only. Agents cannot change it." _(out-36)_
37. **Given** a visitor tells Finder not to contact them, **Then** email and texts stop at once. _(out-37)_
38. **Given** the school's quiet hours (Settings → Schedule: its time zone, and the hours messages may go, 8:00 to 21:00 by default), **When** someone presses Approve and send, one or all, outside them, **Then** nothing is sent and the dialog says when sending opens; Open in mail app and Mark sent show the same warning. _(out-39, new)_
39. **Given** a prospect with no consent to email, **When** outreach lists, a person reviews, or anyone sends, **Then** they are left out and counted, and review and send refuse with "No consent to email". Consent is Yes when the person gave their email on a page, at a sign-up or in the chat, or when staff record it; agents never set it. _(out-40, new)_
40. **Given** Settings → Schedule and no Chief of Staff, **Then** "Set up the Chief of Staff first." shows. _(sched-01, was R7)_
41. **When** they press Schedule daily outreach, **Then** a daily run at 8:00 in the school's time zone is created ("Daily outreach scheduled", or "That could not be scheduled"). _(sched-02, was R7, changed)_
42. **Given** a scheduled run, **Then** it reads "Scheduled: every day at <time>" with a note that the platform's list shows its clock in UTC and that the hour moves with daylight saving. _(sched-03, was R7, changed)_
43. **Given** Schedule, **Then** the platform's own task list for the Chief of Staff (Schedule Task, edit, run logs) shows. _(sched-04, was R7)_
44. **When** they save "Drafts a day" (a whole number from 1 to 500), **Then** "Saved" confirms; its hint reads "The most messages the agents may write in 24 hours on this platform, from 1 to 500. Each one still waits for a person." _(sched-05)_
45. **Given** a CRM Manager who is not an admin, **Then** Settings offers no Schedule tab, and `?tab=schedule` opens Funnels (FR-090). _(sched-06, changed)_
46. **Given** no time zone in Settings → Schedule, **When** someone presses Approve and send, one or all, or schedules daily outreach or a saved search, **Then** nothing is sent or scheduled and "Set the school’s time zone in Settings → Schedule first." shows. _(sched-13, new)_
47. **Given** Connectors and no Chief of Staff, **Then** "Set up the Chief of Staff first." shows. _(conn-01, was R8)_
48. **Given** Connectors, **Then** "Mail for approved messages" lists the platform's connectors (not finder's tools) under Mail connector, with "None: messages are sent by hand". _(conn-02, was R8)_
49. **When** they choose a mail connector and save, **Then** a separate sending agent that only admins can reach gets that connector and nothing else, the connector is taken off the Chief of Staff, and "Saved" confirms. _(conn-03)_
50. **When** they choose None and save, **Then** the sending agent loses its connector and Approve and send disappears. _(conn-04)_
51. **Given** finder's own tools are chosen as the mail connector, **Then** "Choose the school’s mail connector, not finder’s own tools." refuses. _(conn-05, changed)_
52. **When** they save a Postal address, **Then** it is added at the foot of every email to someone found. _(conn-06)_
53. **Given** Connectors, **Then** below the cards, "Connectors give the Chief of Staff tools…" and the platform's own connector list (Add Connector) for the Chief of Staff show. _(conn-12, was R8)_
54. **Given** a CRM Manager who is not an admin, **Then** Settings offers no Connectors tab, the postal address with it, and `?tab=connectors` opens Funnels (FR-090). _(conn-13, changed)_

---

### User Story 13 - Shape funnels and sources, and keep to finder's own records (Priority: P2)

An admin, or a CRM Manager, tunes the funnels, their stages and the sources prospects come in
through. Everyone can read what each CRM role may do. Finder reads and writes only its own
records on the platform, and says so plainly when the platform cannot keep apps apart.

**Why this priority**: the default funnel from Set up admissions (US4) is enough to start; this
story is how a school makes it its own, and how its records stay apart from the CRM app's.

**Independent Test**: As an admin in Admin mode, create a funnel, make it the default, reorder,
add and delete stages, set its stale days, add and delete sources, and read About; as a CRM
Manager who is not an admin, do the same in Funnels and Sources; as a member, be sent Home.

**Acceptance Scenarios**:

1. **Given** an admin in Admin mode, **Then** Settings is in the sidebar and opens "Settings" / "The Chief of Staff, funnels, sources and branding of this platform", with the tabs Chief of Staff (the default), Schedule, Connectors, Funnels, Sources, Branding and About; a `?tab=` link opens its tab, and an unknown tab opens Chief of Staff. _(set-01, changed)_
2. **Given** a member who is neither an admin nor a CRM Manager, or an admin in User mode, **When** they open Settings, **Then** Home opens. _(set-02)_
3. **Given** an admin on Settings, **When** they switch to User mode, **Then** Home opens. _(set-03)_
4. **Given** the community platform, **Then** Settings opens over the sample in Admin mode, and every write there opens the upgrade path (US25). _(set-04, changed)_
5. **Given** an admin, **Then** "User | Admin" sits in the top bar (tip "Admin mode shows Settings and Users & roles…"), remembered per platform in this browser, and stays reachable on a phone. _(set-05, changed)_
6. **Given** Funnels, **Then** it lists each funnel (name, Default badge, code, "N stages") with New funnel, and selects the chosen one, else the default, else the first; with none: "No funnels yet". _(set-06)_
7. **Given** a funnel, **Then** its editor shows the name (editable in place), the read-only code, "Default funnel" or Make default, and Delete. _(set-07)_
8. **When** they press Make default, **Then** the funnel becomes the default and the old default stops being one; "“<name>” is now the default funnel" confirms. _(set-08, changed)_
9. **When** they edit "Stale after N days without movement", **Then** it takes a whole number of 0 or more (30 when unset; 0 means never stale), and the stage count shows beside it. _(set-09)_
10. **When** they delete a funnel ("…Applications that still sit in this funnel must be moved first."), **Then** "Funnel deleted" confirms, or "Applications still sit in this funnel — move them to another funnel first." refuses. _(set-10)_
11. **When** they drag stages by mouse or keyboard ("Drag to reorder — the order is the board’s column order."), **Then** "Stage order saved" confirms, and the order moves back when the platform refuses. _(set-11)_
12. **Given** a stage row, **Then** it has a handle ("Reorder <stage>"), the name (editable in place), the code, a probability from 0 to 100 with its bar and tip, an Outcome (In progress, Enrolled, Withdrawn) and Delete. _(set-12)_
13. **When** they delete a stage ("Delete stage “<name>”?"), **Then** "Stage deleted" confirms, or "Applications still sit in this stage — move them first." refuses. _(set-13)_
14. **When** they press Add stage ("It is appended to the end of the funnel…"), **Then** Name, Code (written from the name), Probability (50) and Outcome are asked, name and code required, and "Stage added" confirms. _(set-14)_
15. **When** they press New funnel, **Then** Name, Code ("The stable identifier used by the API — it cannot be changed later."), Stale after (30) and "Make it the default" are asked, and "Funnel “<name>” created" confirms. _(set-15)_
16. **Given** a funnel with no stages, **Then** "No stages yet. Add the first one — applications need somewhere to sit." shows. _(set-16)_
17. **Given** the platform refuses a Settings write, **Then** "You don’t have permission to do that" shows. _(set-17, changed)_
18. **Given** Sources, **Then** "How prospects find you — …" (with its tip), New source, and the platform's paged list of Name (editable in place), Code, Created and Delete show. _(set-18, changed)_
19. **Given** no sources, **Then** "No sources yet" shows with New source. _(set-19)_
20. **When** they create a source ("A channel prospects and applications come in through."), **Then** Name and Code (written from the name) are asked, and "Source “<name>” created" confirms. _(set-20)_
21. **When** they delete a source ("…Applications that point at this source lose it…"), **Then** "Source deleted" confirms. _(set-21)_
22. **Given** a CRM Manager who is not a platform admin, **Then** Settings shows Funnels, Sources and About, and nothing else; a CRM User reads funnels and sources in the pickers but cannot change them. _(set-22, changed)_
23. **Given** About, **Then** "This platform" shows its name, platform key, API base and "App … · community platform <main>", a paragraph, and "ibl.ai docs" and "Support" links. _(set-23, changed)_
24. **Given** About, **Then** "Team roles" explains the four CRM roles, a Manager inviting enrolled students into the SIS and an Inviter reading and listing prospects and sending nothing in finder, links "Manage roles" to Users & roles, and says "Only CRM Managers and platform admins can change funnels, stages and sources." _(set-24, changed)_
25. **Given** any request for records, **Then** it asks for finder's own records, and before the first write of a visit finder confirms that the platform keeps them apart. _(set-25)_
26. **Given** a platform that answers with another app's record or cannot keep apps apart, **Then** every page shows "Finder can’t open this platform’s CRM" / "This platform’s CRM doesn’t keep apps’ records apart yet…", never an empty list. _(set-26, changed)_
27. **Given** an expired session, **Then** sign-in starts again; a lost connection reads "Network error — check your connection." _(set-27)_
28. **Given** the community platform, **When** someone writes, **Then** the upgrade dialog opens, with no error toast. _(set-28, changed)_

---

### User Story 14 - Manage the team, and work as a member (Priority: P2)

An admin invites counselors and gives each a CRM role in Users & roles, the SDK's management
surface. A member works with what their role allows, and never meets an admin page.

**Why this priority**: a school runs finder as a team; a single admin can work without it.

**Independent Test**: As an admin in Admin mode, invite a member, see the invite pending, assign
the CRM User role; as that member, walk every page and see only member surfaces.

**Acceptance Scenarios**:

1. **Given** an admin in Admin mode, **When** they open Users & roles, **Then** the SDK's management surface shows users, groups, roles, policies, teams and alerts, where the CRM Viewer, User, Manager and Inviter roles are given, under a description that says "this platform". _(mem-01, changed)_
2. **When** they press Invite user, **Then** the SDK's invite dialog opens. _(mem-02)_
3. **When** they press Pending invites, **Then** the SDK's invited-users dialog opens. _(mem-03)_
4. **When** they close the management surface, **Then** Home opens. _(mem-04)_
5. **When** they press Manage roles in Settings › About, **Then** Users & roles opens. _(mem-05)_
6. **Given** an admin in Admin mode with the invite right, **When** they press Invites in the footer, **Then** the invite dialog opens. _(mem-06)_
7. **When** they press Management, API, Secrets, Monetization or Advanced, **Then** the "Organization settings" dialog opens on that tab, in place. _(mem-07, was H10, changed)_
8. **Given** a member, or an admin in User mode, **When** they open Users & roles by address, **Then** Home opens. _(mem-08)_
9. **Given** the community platform, **When** anyone opens Users & roles, **Then** the upgrade dialog opens and Home follows, since the real platform's people are never shown there. _(mem-09)_
10. **Given** Users & roles, **Then** its breadcrumbs lead only to pages that exist. _(mem-10, changed)_
11. **Given** an admin in either mode, **When** they open the profile menu, **Then** the Account tab is offered. _(mem-11)_
12. **Given** a member, **Then** every page they reach works with their CRM role: a Viewer reads, a User edits records and moves applications, a Manager also changes funnels and sources and invites enrolled students into the SIS, and an Inviter reads and lists prospects and sends nothing in finder; a refused action shows the permission message where they acted. _(mem-12, changed)_

---

### User Story 15 - Recover from errors and lost connections (Priority: P2)

A failure is said plainly where it happens: a bad link, no access, a page that does not exist, a
platform that cannot keep finder's records apart, a lost connection or a refused action.

**Why this priority**: finder must never fake a success or hide a failure (Principle III).

**Independent Test**: Open each error notice, an unknown address, a platform whose CRM ignores the
app scope, and a page with the network cut; refuse an action as a Viewer; leave a tab stale after
switching platforms in another.

**Acceptance Scenarios**:

1. **Given** a bad link or sign-in hand-over, **When** `/error/400` opens, **Then** "Bad request — Something in that link was not right." shows with Go home and Sign in again. _(err-01)_
2. **Given** the SDK cannot put them on the requested platform, **When** it gives up, **Then** `/error/403` "No access to this platform" shows. _(err-02, changed)_
3. **Given** `/error/404`, **Then** "Not found — We could not find what you were looking for." shows. _(err-03)_
4. **Given** any other code, **Then** "Something went wrong — Please try again." shows. _(err-04)_
5. **When** they press Sign in again on an error page, **Then** they are logged out through the sign-in app and asked to sign in; Go home goes to `/`. _(err-05)_
6. **Given** an address that matches no page, **When** it opens, **Then** finder's own not-found notice shows inside the shell for a platform address and on its own otherwise, with Go home. _(err-06, changed)_
7. **Given** a platform, **When** the first list of a visit is about to load, **Then** finder first asks the platform to confirm it keeps finder's records apart, so an empty list is never taken for proof. _(err-11, changed)_
8. **Given** the platform answers that it cannot keep apps apart, **Then** the page body shows "Finder can’t open this platform’s CRM" with the platform's reason, while the sidebar and top bar stay. _(err-09, changed)_
9. **Given** one such refusal, **Then** every page of the visit shows it until the platform is checked again on reload, the setup wizard included. _(err-10)_
10. **Given** the network is down, **When** a request fails, **Then** "Network error — check your connection." shows where they acted. _(err-12)_
11. **Given** they lack the CRM permission, **When** the platform answers 403, **Then** "You don’t have permission to do that" shows. _(err-13, changed)_
12. **Given** a tab left behind after a switch in another tab, **When** its platform no longer matches the session, **Then** it goes to `/` unless a switch is under way or it holds work in progress (spec 002, sw-09). _(err-16)_

---

### User Story 16 - Every page is clean, accessible and in plain English (Priority: P2)

Every page meets WCAG 2.1 AA, logs no console errors, speaks one English vocabulary, and formats
dates, numbers and amounts the English way, whatever language the browser or the profile names.
The agents still answer people in the language they write in.

**Why this priority**: it holds on every page of every other story; the journeys check it
everywhere they go.

**Independent Test**: Run axe on every page the journeys visit; tab through the shell, the
palette and a dialog with a screen reader; open the app with the browser and the profile in
Spanish; watch the console on every page.

**Acceptance Scenarios**:

1. **Given** the sidebar, **When** a page is open, **Then** its link is marked as the current page. _(a11y-01)_
2. **Given** the collapsed sidebar, **When** they tab through it, **Then** every icon has an accessible name and a label. _(a11y-02)_
3. **Given** the top bar, **Then** a screen reader hears "Toggle sidebar", the "Admin mode" switch, the Chief of Staff toggle (pressed or not) and the "Breadcrumb" navigation with its current crumb. _(a11y-03)_
4. **Given** the platform's logo, **When** it takes focus, **Then** it is named "<platform> — Home". _(a11y-04)_
5. **Given** something is loading, **Then** the SDK spinner is a polite live region named "Loading" or its caption. _(a11y-05)_
6. **Given** a page, **Then** it has one top-level title. _(a11y-06)_
7. **Given** the palette, **When** it opens, **Then** it has a title and description for screen readers, and focus lands in its input. _(a11y-07)_
8. **Given** a page, **Then** a "Skip to content" link is the first stop for the keyboard. _(a11y-09, changed)_
9. **Given** the scope refusal or the sample notice, **When** it appears, **Then** screen readers announce it. _(a11y-11, changed)_
10. **Given** decorative icons, **Then** screen readers skip them. _(a11y-13)_
11. **Given** every page a journey visits, **Then** axe finds no WCAG 2.1 AA violation. _(a11y-12, changed)_
12. **Given** every page a journey visits, as an admin and as a member, **Then** the console shows no errors. _(con-01, new)_
13. **Given** any page, **Then** every word finder shows comes from one English catalog, pinned to English for the SDK's components too. _(lang-01, lang-02, changed)_
14. **Given** a browser or a profile in Spanish, French or Chinese, **Then** finder, its public pages and its chat stay in English; there is no language choice, detection, language cookie or profile-language sync. _(lang-04, lang-05, changed)_
15. **Given** amounts and dates, **Then** they use English formats, never the browser's. _(lang-06, changed)_
16. **Given** a student writes in another language, **When** an agent answers, **Then** it answers in theirs. _(lang-07)_

---

### User Story 17 - Find students and keep the ones who fit (Priority: P3)

Asked in chat, or on a saved search's schedule, the Chief of Staff reads public posts on
Instagram, Reddit, X and YouTube through the school's limited Apify connector and proposes a
shortlist of people who said in their own words that they want the program. A person ticks who
is kept; nobody else becomes a prospect. A kept student gets at most one first message, sent by
hand on the channel they were found on. Staff can read a kept student's public profile on that
channel, and nowhere else. Contacts with a published work address can be added and emailed.
Nothing happens until an admin writes why the school may contact people it finds.

**Why this priority**: it is the top of the README's funnel, but it rests on a third-party
connector, a written basis and counsel's judgement; every other story works without it.

**Independent Test**: On a throwaway platform with a basis written and a stub of the limited
connector, propose a shortlist, keep one person and pass over another, check the prospect, its
tag and its copy in the CRM app, enrich it, mark it Do not contact, and save, run and delete a
saved search.

**Acceptance Scenarios**:

1. **Given** no basis written, **Then** finding is off: Connectors says so, saved searches are disabled, and the tools refuse "Nothing saved. An admin must first write…". _(find-01, was R12)_
2. **Given** a member asks to find students and the Chief of Staff has the limited Apify connector, **Then** it first confirms who to look for and where, reads public posts (50 at most a call) and proposes a shortlist under Needs you. _(find-02, changed)_
3. **Given** no such connector, **Then** the Chief of Staff says so. _(find-03)_
4. **Given** search results, **Then** the agent keeps only people who say in their own words that they are who the request describes, and leaves out anyone under 16, anyone not writing about themselves, and any protected characteristic. _(find-04, changed)_
5. **Given** a proposed shortlist, **Then** it holds 1 to 50 people, at most five shortlists wait at once, at most 200 people are proposed a day on the platform, criteria run 10 to 300 characters and the source 3 to 200; bad handles and links, and a bad page address, are refused and counted. _(find-05, changed)_
6. **Given** someone passed over in the last 90 days, already waiting, or listed twice, **Then** they are left out and counted. _(find-06, was R10)_
7. **Given** a handle already on file, **Then** review shows "Already on file" (a link) and it cannot be ticked. _(find-07)_
8. **When** they press Review on a shortlist, **Then** it shows the criteria, "Tick who to keep. Nothing is kept about anyone else.", where the agent looked, "Why the school may write", and for each person their name, "@handle on <channel>", their words, Open post, why they match, their bio and program · place · "Class of"; a person found on the Web shows "<site> · Web" and Open page instead. _(find-08, was R10, changed)_
9. **Given** someone on file with the same name, **Then** "Possible match: <name>" links to them. _(find-09)_
10. **When** they press Add selected (N), **Then** each kept person becomes an Inquiry prospect with no email or phone, tagged "Found on <channel>", or "Found on the Web", and copied into the CRM app; only the others' ids are kept; the shortlist closes with "N prospects added, N already on file". _(find-10, was R10, changed)_
11. **When** they press Discard all, **Then** the shortlist closes, only handles are kept, and "Shortlist discarded" confirms. _(find-11)_
12. **Given** a ticked handle already on file, **When** added, **Then** it counts as already on file and is still tagged and copied. _(find-12)_
13. **Given** a failure part way, **Then** "Added N before <name> could not be added: …" or "…could not be copied to the CRM app: …. Press Add selected again to finish." shows and the shortlist stays open. _(find-13)_
14. **Given** closing fails, **Then** "The shortlist could not be cleared, so it stays open: …" shows. _(find-14)_
15. **Given** a shortlist unreviewed for 14 days, **When** the agent next lists outreach or proposes, **Then** its people are erased and only the counts stay. _(find-15)_
16. **Given** passed-over handles, **When** 90 days pass from the proposal, **Then** they are removed. _(find-16)_
17. **Given** a student kept from a social channel, **When** anyone drafts or sends an email or a text to them, **Then** it is refused, even after their record gains an address. _(find-17)_
18. **Given** a person whose only contact is a social handle, **When** the Chief of Staff tries to add them with a prospect tool, **Then** the tool refuses; such people come in only through a shortlist. _(find-18, changed)_
19. **Given** a kept student, **Then** the CRM app gets a copy (name, handle id, program, where they were found and what they said) tagged "Found on <channel>", with the note "Found on <channel> by Finder: “<words>” <profile>"; a Web person's copy is tagged "Found on the Web", with the note "Found on the Web by Finder: “<words>” <page>". _(find-19, was R10, changed)_
20. **When** staff turn Do not contact on for a kept student, **Then** the CRM app's copy is tagged "Do not contact". _(find-20, was R11)_
21. **When** they turn it off in finder, **Then** the copy keeps "Do not contact". _(find-21, was R11)_
22. **Given** the copy cannot be updated, **Then** "Saved here, but the CRM app’s copy wasn’t updated: …" shows. _(find-22)_
23. **Given** a student kept again whose copy carries "Do not contact", **Then** finder marks them Do not contact too, with a note. _(find-23)_
24. **Given** a kept student opts out in the chat, **Then** the copy is marked; a failure leaves the note "Not marked in the CRM app". _(find-24)_
25. **Given** a platform whose CRM cannot keep apps apart, **When** copying, **Then** "This platform’s CRM doesn’t keep apps’ records apart, so finder won’t write to the CRM app." shows. _(find-25)_
26. **Given** a basis, **When** the agent adds contacts with a published work address (counselors, advisers, published lists), **Then** each becomes an Inquiry marked found (source, basis, when) with no phone; an email already on file is skipped unchanged; anyone the tool recognises as found on the Web is refused and counted; at most 50 a call and 200 a day; it reports counts only. _(find-26, changed)_
27. **Given** a bad source, no basis or more than 50, **Then** "Nothing added. …" refuses. _(find-27)_
28. **Given** such a contact, **When** outreach runs, **Then** they get one introduction email ending with who is writing, where the address was found, how to stop and the school's postal address. _(find-28)_
29. **Given** a kept student who never had a message, **When** outreach runs, **Then** one first message is drafted for the channel they were found on, under 900 characters with the line "This is the outreach team at <institution>. We saw your public post on <channel>. If you would rather not hear from us, say so and we will not message you again."; a person sends it by hand from the school's account; nobody found on YouTube or on the Web is written to; there is never a second one. _(find-29, changed)_
30. **Given** a found prospect, **When** the record opens, **Then** Found shows the channel's @handle (opening the profile), "What they said" with Open post, "What was asked for", "Where the agent looked", "Why the school may write" and when; a person found on the Web shows the site (opening the page), Open page and no Enrich. _(enr-01, changed)_
31. **When** they press Enrich from <channel>, **Then** "Reading their <channel> profile…" shows while the Chief of Staff reads only that profile and saves the bio, website, school, place, class year, interests and up to three of their own posts; "Profile saved" confirms. _(enr-02)_
32. **Given** a new read, **Then** it replaces the last one and fills program, city, state and class year only where they are empty. _(enr-03)_
33. **Given** a read, **Then** the timeline gets "Read their public <channel> profile — Saved from their profile: …" and "Profile read <when>" shows. _(enr-04)_
34. **Given** a student who opted out, **Then** Enrich is disabled with "They asked not to be contacted, so nothing more is gathered about them." _(enr-05)_
35. **Given** no basis, a record retired by a merge, or someone not found on a social channel, **When** they press Enrich, **Then** "Not enriched: <why>" shows; a person found on the Web has no Enrich, and is never looked up beyond their page. _(enr-06, changed)_
36. **Given** a private or missing profile, or a failed read, **Then** "Not enriched: <the agent’s one sentence>" shows. _(enr-07)_
37. **Given** no Chief of Staff, **Then** "Not enriched: Set the Chief of Staff up first." shows. _(enr-08)_
38. **Given** a read that takes over a minute, **Then** "Still reading after a minute: reload the page shortly to see whether it was saved." shows. _(enr-09)_
39. **Given** a member the platform does not let chat with the Chief of Staff, **When** they press Enrich, **Then** the platform's refusal shows. _(enr-10)_
40. **Given** a contact found at a published address, **Then** Found shows the source, basis and when only, with no Enrich. _(enr-11)_
41. **When** an admin writes "Why the school may contact people it finds" (10 to 300 characters; empty turns finding off) and saves, **Then** "Saved" confirms. _(conn-07, was R12, changed)_
42. **When** they press Copy beside Connector address (Apify, limited to the seven scrapers), **Then** "Copied" confirms; the hint says X needs a paid Apify plan. _(conn-08)_
43. **Given** an Apify connector on the Chief of Staff that is not limited to those scrapers, **Then** the card warns that it can run anything else. _(conn-09)_
44. **Given** a limited connector whose key is stored for one person, **When** they press Share the key, **Then** "The Chief of Staff can use the key now." confirms. _(conn-10)_
45. **Given** the connector's status cannot be read, **Then** the card shows the platform's message instead of no warning. _(conn-11, changed)_
46. **Given** a basis, **When** they fill Who to look for, How often (Every Monday at 7:00 or Every day at 7:00), Channels (all four by default) and an optional "Where to look" and press Save search, **Then** the search is listed by its own words with its schedule and "Search saved" confirms. _(sched-07, was R12, changed)_
47. **Given** no basis, **Then** "No search runs until an admin writes, under Connectors, why the school may contact people it finds." shows and the form is disabled. _(sched-08, was R12, changed)_
48. **When** they press Run now, **Then** "It starts within a minute; who it finds waits under Needs you." shows. _(sched-09)_
49. **When** they press Delete on a saved search, **Then** it is gone ("Search deleted"), or "That didn’t work" shows. _(sched-10, was R12, changed)_
50. **Given** a saved search's time, **When** the platform runs the Chief of Staff with it, **Then** it looks on each chosen channel (50 results at most a call), keeps the matches, proposes one shortlist, and reports per channel. _(sched-11)_
51. **Given** a daylight-saving change, **Then** saved searches and daily outreach move an hour, as the schedule says. _(sched-12)_

---

### User Story 18 - Run events and taster courses (Priority: P3)

A landing page can be an event (an open house, a campus tour, an info session) with its date,
place and sign-up deadline in the event's own time zone; people sign up through its form or
through Finder. It can also be a taster course: a few short lessons about a program, drafted by
Finder from the school's documents, read without an account, with the form and Finder beside
them. Outreach then links each prospect to the course for their program and the next open event.

**Why this priority**: events and courses turn interest into visits and applications, but a plain
page (US6) already takes sign-ups.

**Independent Test**: As an admin in Admin mode, make an event page in another time zone and
publish it, sign up through the form and through the chat, close its sign-ups; draft a taster
course from a program, edit its lessons, publish it, and read it signed out on a phone.

**Acceptance Scenarios**:

1. **When** the admin turns Event on, **Then** Starts is set to 10:00 a week from today in the chosen time zone, and "Times are in <zone>." shows. _(page-33, was R3, changed)_
2. **Given** Event is on, **Then** Starts, Ends, Sign up by and Place can be set. _(page-34, was R3)_
3. **Given** Event is on, **Then** a Time zone picker sets the event's zone, and editing a date keeps that zone rather than the editor's own. _(page-67, new)_
4. **Given** bad event dates, **Then** the problems read "Give the event a date and time.", "The event needs a time zone.", "The event ends after it starts.", "Sign-ups close before the event starts." and "Keep the place under 200 characters." _(page-35)_
5. **When** the admin turns Event off and saves, **Then** the page is no longer an event. _(page-36)_
6. **Given** an event page, **Then** its date and time show in the event's own time zone ("Saturday, March 13 · 10:00 AM – 1:00 PM") with the place below. _(pub-24, was R3 and P1)_
7. **Given** sign-ups have closed (the sign-up deadline, or else the start, has passed), **Then** "Sign-ups for this event have closed." replaces the form. _(pub-25, was R3)_
8. **Given** an end that is not after the start, **Then** only the start shows. _(pub-26)_
9. **Given** Finder is set up, **When** the admin picks "A taster course", **Then** the field is labelled Program; until a program is typed the hint reads "Enter the program below, then draft the course…", and after, "Finder writes a few short lessons about this program from your sources. You review them before anything is published." _(tst-01)_
10. **When** the admin presses Draft the course with a program (120 characters at most) and an optional emphasis, **Then** Finder writes 2 to 6 lessons with the title, headline, subheadline and button (else "Ask about this program"); the draft saves at `<program>-taster-course` and the editor opens. _(tst-02)_
11. **Given** fewer than two usable lessons, **Then** "Finder could not draft this page. Its answer had too few lessons: the documents may say too little about <program>." shows. _(tst-03)_
12. **When** the admin presses Add lessons under Lessons ("A short taster course: 2 to 6 lessons, read without an account, above the chat."), **Then** two empty lessons appear. _(tst-04)_
13. **Given** a lesson, **Then** it has a title ("Lesson n title"), text with one paragraph per line, an optional question to think about, Move up, Move down and Remove lesson; removing the last lesson removes the course. _(tst-05)_
14. **Given** fewer than six lessons, **Then** Add lesson shows. _(tst-06)_
15. **Given** course problems, **Then** they read "A course has 2 to 6 lessons.", "Lesson n needs a title.", a title over 120 characters, "… needs some text.", more than four paragraphs, a paragraph over 600 characters, and a question over 200. _(tst-07)_
16. **Given** a published course, **Then** a visitor sees numbered lessons, the first open, each with its paragraphs and "Think about it:" question, and the form beside them. _(tst-08, was P4)_
17. **Given** a phone 390 pixels wide, **Then** the lessons, the chat and the form share one left and right edge and nothing scrolls sideways. _(tst-09, was P4)_
18. **Given** Finder is on the course, **Then** it answers a question about a lesson from that lesson's own text. _(tst-10)_
19. **Given** a sign-up through the course, **Then** its application remembers the course, so outreach never offers that course back. _(tst-11)_

---

### User Story 19 - Read every conversation and the scoreboard (Priority: P3)

An admin reads what Finder said to each visitor, from which sources and what it did, before
stepping in; and sees the numbers the platform records about outreach, never an estimate.

**Why this priority**: it is how staff stay in charge of Finder and know it works, once Finder
(US10) is live.

**Independent Test**: As an admin in Admin mode on a platform where Finder has chatted, open
Conversations and a transcript, open one from a handoff and from a prospect's tab, and read each
scoreboard tile against the platform's records.

**Acceptance Scenarios**:

1. **Given** an admin in Admin mode with Finder set up, **When** they open Conversations, **Then** the platform's list of Finder's chats shows. _(conv-01, was R1)_
2. **Given** Finder is not set up, **Then** "Finder is not set up yet" / "An admin sets it up under Finder." shows. _(conv-02)_
3. **Given** a member, or Admin mode off, **Then** the Conversations row is hidden and its address opens Home. _(conv-03, was R2)_
4. **Given** the community platform, **Then** Conversations opens over the sample's chats. _(conv-04, changed)_
5. **When** they press Open conversation on a handoff, **Then** the whole conversation shows: the visitor's and Finder's turns, "From: <sources>", "Did: <actions>" and the start time in English; the context Finder was given stays hidden. _(conv-05, changed)_
6. **Given** a prospect who chatted, **When** their Conversations tab opens, **Then** it lists "Conversation 1…" links. _(conv-06)_
7. **Given** a transcript that cannot be read, **Then** "This conversation could not be loaded" / "It may be older than the platform keeps, or your role may not read conversations." shows with Back to conversations. _(conv-07)_
8. **Given** a member, **When** they press Back to conversations, **Then** Home opens. _(conv-08)_
9. **Given** the community platform, **When** a transcript link opens, **Then** the sample answers it, never the platform's real chats. _(conv-09, changed)_
10. **Given** an admin in Admin mode, **When** Scoreboard opens, **Then** eight tiles and "Where students are talking" show. _(score-01, was R1)_
11. **Given** Finder's calls in the last 30 days, **Then** "Median model response time" shows in seconds with "Last 30 days · Per call to the model; one answer takes several. · N last year". _(score-02)_
12. **Given** Finder's history, **Then** "Conversations" shows the total and "Outside office hours" counts, of the latest 100, those outside 9 to 5 on weekdays in the school's time zone. _(score-03, changed)_
13. **Given** recorded stage changes, **Then** "Applications completed", "Deposits" and "Withdrawn after a deposit" show with last year's numbers and "From the stage changes the platform recorded." or "Of the latest N stage changes." _(score-04)_
14. **Given** event sign-ups, **Then** "Visits and events booked" shows for the last 30 days with last year's. _(score-05)_
15. **Given** any platform, **Then** "Aid forms finished" reads "Not recorded". _(score-06)_
16. **Given** no Finder or no matching stage, **Then** the tile reads "Not recorded"; given a read that fails, it shows the platform's message instead. _(score-07, changed)_
17. **Given** the last 90 days, **Then** each channel shows Proposed and Kept, the top eight places looked, "From the latest 100." when partial, or "No students found in the last 90 days." _(score-08, was R10)_
18. **Given** a member, Admin mode off, or the community platform, **Then** the Scoreboard row is hidden and its address opens Home, except on the community platform, where it opens over the sample. _(score-09, was R2, changed)_

---

### User Story 20 - Label records with shared tags (Priority: P3)

Counselors keep one shared list of tags and attach them to prospects, schools and applications
("Found on Instagram", "Fall 2027", "Do not contact").

**Why this priority**: tags help filter and route, but every other story works without them.

**Independent Test**: As a counselor, create a tag, rename and recolor it, attach it to a
prospect from the record, create one inline, filter a list by it, detach it, and delete it; as a
Viewer, see each write refused.

**Acceptance Scenarios**:

1. **Given** Tags, **Then** a header shows the count, "One shared vocabulary for prospects, schools and applications", New tag and "Search tags…" (searched on the platform), 100 a page with a pager. _(tag-01)_
2. **Given** a tag, **Then** its card shows a color button, the name (editable in place; an empty name is not saved), "Created <date>", Delete, a chip preview and the hex. _(tag-02)_
3. **When** they change a color, **Then** twelve swatches and "Custom hex" ("Use a 6-digit hex like #0058cc.") are offered; a swatch picked puts its hex in the field, even the color the tag has. _(tag-03, changed)_
4. **When** they delete a tag ("Delete “<name>”?" / "…The records themselves are kept."), **Then** "Tag deleted" confirms. _(tag-04)_
5. **When** they create one ("New tag": Name, where Enter submits; Color, by default the next in the palette; Preview), **Then** "Tag “<name>” created" confirms; with no name, "A name is required." _(tag-05, was C5)_
6. **Given** no tags, or none matching, **Then** "No tags yet" or "No tags match that search" shows with New tag. _(tag-06)_
7. **Given** a name another tag holds (64 characters at most), **Then** "Already in use on this platform" shows next to the field. _(tag-07, changed)_
8. **Given** a CRM Viewer, **When** they rename, recolor, delete or create, **Then** "You don’t have permission to do that" shows. _(tag-08, changed)_
9. **Given** a prospect, school or application, **When** they press Add tag, **Then** "Find or create a tag…" searches the platform's tags; picking one attaches or detaches it, "Create “<text>”" creates and attaches it, and "No matching tag." or "No tags yet." shows when there is nothing. _(tag-09, changed)_
10. **When** they press × on a chip, **Then** the tag detaches; a refusal shows the platform's message. _(tag-10)_
11. **Given** New tag is open, **When** the list arrives after they typed a name or picked a color, **Then** both stay; until they pick one, the color is the palette's next. _(tag-11, new)_

---

### User Story 21 - Brand the pages and measure the ads (Priority: P3)

An admin gives the public pages the school's name, logo, accent and admissions email, and adds
the school's Google tag and Meta Pixel so that page views and sign-ups count as conversions. A
visitor decides whether those tags load.

**Why this priority**: pages work unbranded and unmeasured; this makes them the school's own and
ties them to its ad spend.

**Independent Test**: As an admin in Admin mode, set every Branding field and see the preview and
a published page follow; set a Google tag and a Meta Pixel, refuse a bad id, then as a visitor
open the page, decline the tags and see nothing load, accept and sign up, and see one lead
reported.

**Acceptance Scenarios**:

1. **Given** an admin opens Settings → Branding, **Then** "Landing-page branding" offers Institution name (its placeholder the platform's name), Logo URL (https), Accent color (a picker and a hex) and Admissions contact email, with a preview of the band and the button. _(brand-01, changed)_
2. **When** they save, **Then** a non-hex accent reads "Accent color must be a 6-digit hex value like #0058cc", a logo not on https "Logo must be an https URL", and an email that is not one "Admissions contact email must be an email address"; otherwise "Branding saved". _(brand-02, changed)_
3. **Given** empty fields, **Then** pages fall back to the platform's name, logo and support email, and to blue. _(brand-03)_
4. **Given** Ad measurement, **Then** it offers Google tag ID ("Starts with G- or GT- (Analytics) or AW- (Ads)."), Google Ads conversion label ("Needs an AW- tag ID.") and Meta Pixel ID ("Digits only."), under "Landing pages can load these tags and report each sign-up as a conversion. Leave a field empty to load nothing." _(brand-04, changed)_
5. **When** a value is not an id, **Then** "That does not look like a valid ID." shows under it and Save tags is disabled. _(brand-05, was R9)_
6. **When** they save the tags, **Then** "Tags saved" confirms, an emptied field stops that tag, and a failure reads "That didn’t save". _(brand-06)_
7. **Given** a label without an AW- tag, **Then** no conversion is reported. _(brand-07)_
8. **Given** Settings, **Then** it reads "The Chief of Staff, funnels, sources and branding of this platform". _(brand-08, changed)_
9. **Given** the platform set a Google tag or a Meta Pixel, **When** a visitor opens a page, **Then** no tag loads until they choose Allow in a quiet line at the foot ("This page can measure sign-ups for <institution>’s ads." Allow · No thanks); the choice is kept on that device, and No thanks loads nothing. _(brand-09, new)_
10. **Given** the visitor allowed the tags, **Then** they report the page view, and the footer says "This page uses a Google tag / a Meta Pixel / Google and Meta tags to measure sign-ups." _(pub-29, changed)_
11. **Given** a sign-up the platform filed as new, **Then** the tags get one lead: Google "generate_lead" (with a conversion to the Ads label) and Meta "Lead"; identical answers filed once report once, and no form answer ever reaches a tag. _(pub-30, changed)_
12. **Given** a staff member is signed in on the same site in that browser, **Then** no tag loads. _(pub-31)_
13. **Given** a tag fails, **Then** the page and the form still work. _(pub-32)_

---

### User Story 22 - Jump anywhere with ⌘K (Priority: P3)

From any page, the keyboard reaches any prospect, school or application, starts any new record,
and opens any page the user may open.

**Why this priority**: a shortcut; everything it reaches is reachable from the sidebar.

**Independent Test**: As an admin and as a member, open the palette with ⌘K and with Search…,
find a record of each kind, create each kind, go to each page, and break the search request.

**Acceptance Scenarios**:

1. **Given** any platform page, **When** they press ⌘K / Ctrl+K or Search… in the sidebar, **Then** the palette opens; the shortcut also closes it. _(pal-01, was S2)_
2. **When** they type, **Then** after a short pause it lists up to six each of prospects (with email), schools and applications (with est. net tuition) from the platform's search. _(pal-02, was S2)_
3. **When** they pick a result, **Then** its record opens. _(pal-03)_
4. **When** they pick New prospect, school, application, activity or landing page, **Then** that page opens with its New dialog. _(pal-04, was S2)_
5. **When** they pick a Go to entry, **Then** that page opens; the entries are Home, Funnel, Prospects, Schools, Applications, Activities, Landing pages, Tags and Needs you for everyone, and Conversations, Scoreboard, Finder and Settings only for those who may open them. _(pal-05, pal-06, changed)_
6. **Given** the search request fails, **When** they type, **Then** the palette says so with the platform's message. _(pal-07, changed)_
7. **Given** a new query, **When** its results load, **Then** the previous query's matches never show meanwhile. _(pal-08)_
8. **When** they press Esc, **Then** it closes; ↑ and ↓ move and ↵ opens. _(pal-09)_

---

### User Story 23 - Read notifications (Priority: P3)

Everyone signed in reads the platform's notifications from the bell or the footer.

**Why this priority**: the platform sends few notifications about finder's own records today, so
this is mostly the platform's own alerts.

**Independent Test**: Send a notification to a member and an admin; open it from the bell and
from the footer, and open the list.

**Acceptance Scenarios**:

1. **Given** a platform page on a desktop or a phone, **Then** the bell in the top bar shows their notifications for this platform. _(notif-01)_
2. **When** they open a notification from the bell, or view them all, **Then** the notifications page opens with that one selected, or the newest, as the SDK opens it. _(notif-02, changed)_
3. **Given** a user not on a trial, **When** they press Notifications in the footer, **Then** the notifications page opens. _(notif-03, was S3)_
4. **Given** the notifications page, **Then** "Notifications — Finder events and platform alerts for you" heads the SDK's list and detail; admins get the SDK's admin features. _(notif-04, changed)_
5. **Given** a trial user, **When** they press Notifications in the footer, **Then** the upgrade dialog opens instead, and the bell still works. _(notif-05, was H2)_

---

### User Story 24 - Use finder on a phone (Priority: P3)

A counselor at a college fair works on a phone: the sidebar becomes a sheet, the panels stack,
and every control stays reachable.

**Why this priority**: outreach happens away from desks, but each page already works on a
desktop.

**Independent Test**: At 390 × 844, open every page from the sheet, use the Chief of Staff panel,
switch User / Admin, search, and check that nothing hides under the status bar or scrolls
sideways where it should not.

**Acceptance Scenarios**:

1. **Given** a phone, **When** they press the menu button, **Then** the sidebar opens as a sheet and closes once they pick a page. _(mob-01)_
2. **Given** a phone, **Then** the User / Admin switch and the credit badge stay reachable from the profile menu. _(mob-02, changed)_
3. **Given** a screen narrower than 640 pixels, **Then** the Chief of Staff toggle is an icon with an accessible name. _(mob-03, changed)_
4. **Given** a phone, **When** the Chief of Staff panel opens, **Then** it covers the page from the right at full height inside the safe area; from 768 pixels it sits beside the page. _(mob-04)_
5. **Given** a notched phone, **Then** the shell fills the safe area exactly: nothing under the status bar, nothing cut at the bottom. _(mob-05)_
6. **Given** a phone, **Then** the breadcrumbs truncate while the bell and the profile menu stay. _(mob-06)_
7. **Given** a phone, **When** they want to search, **Then** Search… in the sheet opens the palette. _(mob-07)_
8. **Given** a phone on the community platform, **Then** the sample notice wraps under the top bar. _(mob-08)_
9. **Given** a phone, **When** the preview of another platform or the onboarding opens, **Then** it is the SDK's full-height onboarding canvas, and the sector grid fits 390 × 844. _(mob-09)_

---

### User Story 25 - Try finder on the community platform, start or join a platform, and set it up (Priority: P3)

Anyone on the community platform (`main`) tries the whole of finder on synthetic data, in Admin
mode, and nothing they do reaches the platform; a write opens the free checkout instead. A
signed-in user who opens a platform they do not belong to sees a preview to join it, make their
own or go back. An admin's first visit to a new platform runs the setup flow inside the shell; a
member answers the platform's onboarding form once.

**Why this priority**: it is how new schools find and start finder, but every working school
lives on its own platform.

**Independent Test**: As a user holding only the community platform, walk every page of the
sample in Admin mode, try a write and follow Upgrade for free to the free checkout; as a member of
another platform, open a third platform's address and join it; as a new platform's admin, finish
setup; as a member with a form, answer it.

**Acceptance Scenarios**:

1. **Given** anyone on `/platform/main`, **Then** a notice under the top bar says the data is a sample, with Create Your Platform. _(smp-01, was D1 and H12)_
2. **When** they press Create Your Platform, **Then** the upgrade dialog opens. _(smp-02, was D5 and H14)_
3. **Given** the sample, **When** they open Prospects, Schools, Applications, Activities, Tags or Pages, **Then** synthetic records list, answered in the browser with the platform's search, filters, order and paging. _(smp-03, was D2, D3 and H12)_
4. **When** they open a sample record, **Then** its page shows. _(smp-04, was D2)_
5. **Given** a record or a list the sample does not have, **Then** it is not found, as the platform would answer. _(smp-05)_
6. **When** they open Funnel, **Then** its tiles and charts come from the sample. _(smp-06, was D1)_
7. **When** they search with ⌘K, **Then** the matches come from the sample. _(smp-07)_
8. **When** they save anything, **Then** nothing reaches the platform and the upgrade dialog opens, with no error toast. _(smp-08, was D4 and H13, changed)_
9. **Given** anyone on `main`, **Then** they are in Admin mode, with the admin rows and the User / Admin switch. _(smp-09, was H12)_
10. **When** they open Settings, Conversations, Scoreboard or Finder, **Then** each opens over the sample, and a write opens the upgrade dialog. _(smp-10, changed)_
11. **When** they open Home or the Chief of Staff panel, **Then** "Meet your Chief of Staff" shows Create Your Platform and no agent. _(smp-11)_
12. **When** they press New conversation, **Then** the upgrade dialog opens. _(smp-12)_
13. **When** they come back the same day, **Then** they see the same records, dated from today; they own a quarter of them and three synthetic counselors the rest. _(smp-13)_
14. **Given** the sample, **Then** Needs you's count comes from the sample. _(smp-14)_
15. **Given** the sample, **When** a page reads finder's settings (branding in the breadcrumbs, Home, the panel), **Then** the sample answers, never main's real settings. _(smp-15, changed)_
16. **Given** `main`, **Then** no first-run redirect happens. _(smp-16)_
17. **Given** a user holding only the community platform, **When** they sign in, **Then** they land on `/platform/main` in the shell, with the admin footer rows (Invites, Management, API, Secrets, Monetization, Advanced). _(house-18, was H1, changed)_
18. **Given** a trial user, **When** they press any footer row, Notifications included, **Then** the upgrade dialog opens, and Esc closes it. _(house-19, was H2)_
19. **When** they press Upgrade for free, **Then** ibl.ai's free checkout opens with their email, and success and cancel both return through the sign-in app to finder. _(house-20, was H14 and D5)_
20. **Given** they cancel the checkout, **Then** they come back the same way, still on their old platform. _(house-21)_
21. **Given** a trial user on a desktop, **Then** the credit badge shows their credits, and its panel names the plan Trial with Upgrade. _(house-22, was H16, changed)_
22. **When** they press Upgrade, **Then** the plan picker opens with the community platform's plans, and a chosen plan's checkout returns through the sign-in app to finder. _(house-23, was H16, changed)_
23. **Given** the platform answers with a pricing table (402), **Then** the SDK's "Choose Your Plan" opens with the main platform's plans (spec 002, cred-14). _(house-24)_
24. **Given** a signed-in user opens a platform they are not a member of, **Then** they see its logo and name (its key until the name loads) and "You’re not a member of {name} yet…", with no shell. _(house-12, was H3)_
25. **When** they press Join {name}, **Then** the sign-in app's join page for that platform opens and returns to this address. _(house-13, was H3)_
26. **When** they press Create Your Own Platform, **Then** ibl.ai's free sign-up opens with their email and returns through the sign-in app to finder. _(house-14, was H4)_
27. **When** they press Back to My Platform, **Then** their own platform's Home opens. _(house-15, was H9)_
28. **Given** the platform has no logo, **Then** the preview leaves it out. _(house-16)_
29. **Given** a signed-out user opens a platform they do not belong to, **Then** they sign in first; there is no anonymous preview. _(house-17)_
30. **Given** an admin who has not finished setup, off `main`, **When** they open any platform page, **Then** once a session the setup flow opens inside the shell. _(house-01, was H5)_
31. **Given** the setup flow on a platform with a readable key, **Then** it skips the name and goes to the sector, Invite your team, then "You’re All Set" ("{platform} is ready. Head in."); Complete goes Home, and Home stays Home afterwards. _(house-02, was H5)_
32. **Given** a named platform whose sector is set, **Then** only the team step and the finish remain (Step 1 of 2, no Back). _(house-03, was H11)_
33. **Given** they finished setup, **When** they come back, **Then** they stay on Home. _(house-04, was H6)_
34. **Given** an admin in User mode who has not finished setup, **Then** they are still sent to setup. _(house-05)_
35. **Given** a member whose platform's onboarding form is on and unanswered, **Then** they are sent to it on every visit until they answer; after it, "Meet {agent}" or "You’re All Set", and Continue goes Home. _(house-06, was H7)_
36. **Given** a member and nothing configured, **When** they open onboarding, **Then** "Nothing to set up yet" shows and Continue goes Home. _(house-07, was H8)_
37. **Given** an admin opens the member flow or an agent link, **Then** they see the member flow and their answers are not submitted. _(house-08)_
38. **Given** an agent link, **When** a member completes it, **Then** the last step introduces that agent and Continue goes Home. _(house-09)_
39. **Given** the last step of either flow, **When** they press Back, **Then** the previous step returns. _(house-10)_
40. **Given** the first-run check fails, **Then** the page says so with Try again; it never lets them past silently. _(house-11, changed)_

---

### User Story 26 - Use finder as a desktop or mobile app (Priority: P4)

Finder ships as a native app on macOS, Windows, Linux, iOS and Android: a Tauri window around the
deployed finder that signs in through the system's sign-in, opens outside links outside, and fits
the phone's safe area. A build can be locked to one school's platform.

**Why this priority**: the web app is the product; the shells carry it to the stores and the
desktop.

**Independent Test**: The shell smoke test on each desktop, the macOS VM for the desktop app, and
the phone touch tests: sign in with a password and with Google, follow a deep link from a cold
start, open an outside link, and run a build locked to a platform.

**Acceptance Scenarios**:

1. **Given** the desktop app, **When** it starts, **Then** a "Finder" window (1200 × 800) loads the deployed finder. _(nat-01)_
2. **Given** a page navigates elsewhere, **Then** only finder's host, `*.iblai.app`, `*.iblai.org`, `*.stripe.com`, `ibl.ai` and localhost load in the window; anything else is blocked and only its origin is logged. _(nat-02, changed)_
3. **Given** a password sign-in in the window, **When** the sign-in app returns on `iblai-mentor://…/sso-login-complete`, **Then** the window loads finder's sign-in return with the same query. _(nat-03)_
4. **Given** Google or Apple sign-in on macOS, **Then** a private system sign-in session runs it and its `iblai-finder://` callback loads the sign-in return. _(nat-04)_
5. **Given** Google or Apple sign-in on Windows or Linux, **Then** a "Sign In" window (500 × 700) runs it, hands the callback to the main window and closes. _(nat-05)_
6. **Given** iOS, **Then** a system sign-in session runs the provider and returns through `iblai-finder://`. _(nat-06)_
7. **Given** Android, **Then** the system browser runs the provider and the `iblai-finder://` link brings them back to the sign-in return. _(nat-07)_
8. **Given** a deep link before the window exists (a cold start on a phone), **When** the window opens, **Then** it loads the sign-in return. _(nat-08)_
9. **Given** a deep link to anything but the sign-in returns, **Then** it is ignored. _(nat-09)_
10. **Given** the app runs in the shell, **When** it needs a sign-in, **Then** it goes straight to the sign-in app with `scheme=iblai-finder`. _(nat-11)_
11. **Given** a phone, **Then** the safe area applies, the page fills the screen, iOS stops bouncing past the edges, and Google or Apple sign-in links open in the system browser. _(nat-12)_
12. **Given** a build made with `IBL_TENANT=<platform>`, **When** a signed-out user opens it, **Then** sign-in asks for that platform and they land on its home. _(nat-21, new)_
13. **Given** a locked build, **Then** the profile menu has no platform switcher. _(nat-22, new)_
14. **Given** a locked build, **When** an address or a link names another platform, **Then** the locked platform's home opens. _(nat-23, new)_
15. **Given** a locked build and a user who is not a member of its platform, **When** they sign in, **Then** they see its preview with Join, without Create Your Own Platform. _(nat-24, new)_
16. **Given** an iOS build without in-app purchase, **When** a trial-gated click, the credit badge's Upgrade or Create Your Own Platform happens, **Then** the SDK's restriction notice shows instead of the checkout. _(nat-25, changed)_
17. **Given** a build with in-app purchase, or any other build, **When** the upgrade dialog's Upgrade for free is pressed, **Then** the checkout opens outside the app: the system browser on desktop and Android, a sign-in session on iOS. _(nat-15, nat-26)_
18. **Given** the shell is offline, **When** a page or request is made, **Then** the service worker serves "You’re offline" from finder's catalog with Try again (requests answer 503). _(nat-16, changed)_
19. **Given** the shell, **When** the SDK checks the network, **Then** the shell answers it. _(nat-17, changed)_
20. **Given** any browser, **When** a signed-in page loads, **Then** the service worker registers after load, checks hourly for updates, and an "App update available" toast offers Update. _(nat-18)_
21. **Given** a browser that installs web apps, **When** they install finder, **Then** "Finder" opens standalone at `/` with icons of 192, 512 and 1024 pixels and one theme color. _(nat-19, changed)_
22. **Given** the iOS project, **Then** the `iblai-finder` URL scheme is committed with it. _(nat-20, changed)_

---

### Edge Cases

- A user holding the community platform and exactly one other is moved to the other by the SDK, so
  they never see the sample.
- Right after Join, the stored platform list can lag, so the preview may show once more until the
  memberships are read again.
- A trial user's footer Notifications opens the upgrade dialog; the bell still works.
- A scope refusal holds for the rest of the visit, the setup wizard included, until a reload asks
  the platform again.
- A platform with no name reads "Platform <key>" in the sidebar, the switcher and the breadcrumbs.
- The hosted address is set at deployment: the README promised finder.ibl.ai, the first finder's
  code used finder.iblai.me.
- A prospect merged into another leaves the lists, search and pickers; its record stays reachable
  by link, marked Inactive.
- A prospect with applications cannot be deleted. A school can be: its prospects and
  applications keep their records without it.
- An activity scheduled earlier today is under Today, not Overdue, on Activities and in the
  dashboard's counts alike.
- Tuition totals add currencies unconverted, as the tuition help says.
- A funnel's stale days of 0 means never stale; otherwise stale counts whole days without
  movement.
- A funnel or stage that applications still use cannot be deleted; a platform has exactly one
  default funnel for finder.
- A tag, school, member or prospect past any first page is still found by search, and "Create" is
  never offered for a tag that already exists.
- Accepting an invitation links the prospect to the new user; the platform also retires any
  CRM-app contact with the same email, which finder cannot prevent.
- A CRM Viewer sees every control and each write is refused with the permission message. A list
  the platform refuses a CRM Inviter shows the permission message.
- A chat sign-up is not a form submission, so the page's Submissions count leaves it out.
- A program's counselor is matched by the program's exact name, case aside: "Nursing" is not
  "B.S. Nursing".
- Anyone who types an email in the chat can opt that person out (less contact only) or sign them
  up; a person's approval is the only check on the confirmation drafted to that address.
- Inside the embed snippet, the host page's utm tags and click ids do not reach the form.
- A page address over 500 characters is not stored with a submission; a click id over 200 is
  dropped; a utm value is cut to 200.
- Duplicate copies the original's routing, its source code included.
- A page's address never changes once made.
- Staff signed in on the same browser never see the ad tags fire.
- On a phone, the form comes after the lessons, the chat, the hero, the paragraphs and the
  highlights.
- Every Finder setup run, a voice save included, mints a new key; a tool call at that moment can
  fail once. A run puts back Finder's own tools, removing any an admin attached in the OS.
- With a key minted as the admin (a platform that does not limit keys by role), the Chief of
  Staff's tools stop working when that admin leaves or loses rights, until another admin re-runs
  setup.
- Re-sync rotates the key, so a scheduled run under way at that moment may fail once.
- Saving the outbox takes the mail connector off the Chief of Staff; adding it back through Add
  Connector gives it back, so Connectors says when the Chief of Staff holds it.
- Discarding a found student's first message gives up the one message; a discarded introduction
  to a published contact stops further introductions.
- Expiry of shortlists (14 days) and passed-over handles (90 days from the proposal) runs when the
  agent next lists outreach or proposes, so without runs they last until the next one.
- The two 200-a-day limits are separate: people proposed in shortlists, and found people created.
- A found student who later signs up with an email gets a new record by that email, with consent,
  and ordinary outreach from then on.
- The Reddit scraper cannot search without a login, so only named subreddits work.
- The Chief of Staff's own chats are not listed in finder; Conversations shows Finder's.
- The daily allowance counts both agents' drafts; Finder's booking confirmations do not wait on
  it.
- A course or event link carries the prospect's id, so the page knows who it went to.

## Requirements _(mandatory)_

### Functional Requirements

**Platform and data**

- **FR-001**: Every record MUST live on the ibl.ai platform, in the DM's CRM app under finder's
  scope, and be read and written through the platform's endpoints in production. Finder keeps no
  store of its own. Its one write outside that scope is the CRM app's copy of a kept student
  (FR-196).
- **FR-002**: Lists MUST use the platform's search, ordering, filters and paging. Nothing is
  counted, filtered or sorted in the browser from a partial list, and no capped list stands in for
  a lookup.
- **FR-003**: Every page and request of the signed-in app MUST be scoped to the platform in the
  address (`/platform/[tenantKey]`). A user with a platform of their own never defaults to the
  community platform.
- **FR-004**: What a user may do MUST follow their CRM role and admin status on that platform, as
  the platform checks them. Admin surfaces need admin AND Admin mode, except on the community
  platform. A refusal shows where the user acted.
- **FR-005**: Before the first list of a visit, and so before any write, finder MUST have the
  platform confirm that it keeps finder's records apart. A platform that cannot shows the scope
  notice on every page.
- **FR-006**: Finder's server MUST hold only the per-request content policy, the agents' tool
  endpoints (FR-155, FR-132) and the public side (FR-104). It renders every page per request with
  a nonce-based policy and its framing rule; a signed-in page is rendered only to carry it, fetches
  nothing and reads no session on the server, and talks to the platform from the browser.

**Sign-in and the shell**

- **FR-010**: Every route but the sign-in landings, the error notices, the public pages and the
  chat MUST need a signed-in session. A visitor goes straight to the sign-in app (as `mentor`) and
  comes back to where they were going. A session the platform no longer accepts signs in again the
  same way, whether the platform answers 401 or, for an ended session, 403 (auth-11, auth-21). A
  platform that can't be reached is never a reason to sign anyone out: finder says it couldn't
  load their platforms, with Try again (auth-22).
- **FR-011**: The sign-in landing MUST store the session, then open the saved path if it is a plain
  path on this site naming the session's platform, and home otherwise. The native landing uses the
  SDK's own handling. A missing or broken payload opens the 400 notice.
- **FR-012**: The app root MUST open the user's platform: the remembered one if they still belong
  to it and it is not the community platform, else their first other platform, else the community
  platform.
- **FR-013**: When the address names another platform than the session's, finder MUST sign in
  again for the address's platform and never send the other's credentials. A switch made in
  another tab is followed.
- **FR-014**: The shell MUST be the SDK's sidebar and inset: finder's rows (Home, Funnel,
  Prospects, Schools, Applications, Activities, Pages, Tags, Needs you; and Conversations,
  Scoreboard, Finder and Settings for admins in Admin mode and for everyone on the community
  platform), the OS footer cluster as the SDK ships it, and a top bar with the breadcrumbs, the
  Chief of Staff toggle, the bell, the profile menu, the User / Admin switch for admins, and the
  credit badge where the platform sells.
- **FR-015**: Admin mode MUST be on by default for an admin and kept per platform in the browser;
  User mode shows what members see.
- **FR-016**: No other site may show the signed-in app in a frame, and no session token may appear
  in the console. Every response MUST forbid guessing a file's type, send other sites only finder's
  origin, and turn off the camera, microphone, location and payment.
- **FR-017**: Every return address (sign-in, checkout, pricing, landing-page links, the onboarding
  link) MUST come from finder's one configured address.

**Prospects**

- **FR-030**: Prospects MUST list the platform's active prospects of finder's scope, 50 a page,
  with the platform's count, search (name, email, program, external id) and filters (stage,
  counselor, tag, "Found by an agent"). A prospect merged into another is reachable by link only.
- **FR-031**: A prospect MUST hold a name (required), emails, phones, school, intended program,
  stage (Inquiry, Engaged, Applicant, Enrolled, Withdrawn), counselor, external id (unique per
  platform), tags, Do not contact with its time, and the admissions fields: graduation year,
  entry term, entry type, residency, GPA, city, state / region, country, parent / guardian,
  parent email, SMS consent and email consent.
- **FR-032**: A text field MUST save on Enter or on leaving it and cancel on Escape; clearing a
  admissions field removes it.
- **FR-033**: Retired by feature 003, with pro-33 to pro-36: a prospect's page invites no one; a
  CRM Manager or an admin invites an enrolled student into the SIS from the application.
- **FR-034**: Link to user and Merge duplicates MUST search the platform. A merge moves the
  duplicates' applications, activities and tags to the prospect kept and leaves the duplicates as
  inactive records, and its copy says so.
- **FR-035**: Deleting a prospect MUST be refused while it has applications, with a message that
  says so; otherwise the prospect and its activities are deleted.
- **FR-036**: Do not contact MUST save with its time. For a prospect an agent found, turning it on
  MUST also mark the CRM app's copy (FR-196) and say so when that fails; turning it off MUST leave
  the copy's mark in place.

**Schools**

- **FR-040**: Schools MUST list the platform's schools, 50 a page, with name search and counselor
  and tag filters. A school holds a name (unique per platform), a type (high school, community
  college, university, community organization, agency, employer, other), street, city, state /
  region, postal code, country, counselor and tags.
- **FR-041**: A school's Prospects, Applications and Timeline tabs MUST page through the platform.
  Deleting a school keeps its prospects and applications, without the school.

**Applications and funnels**

- **FR-050**: An application MUST be one prospect applying to one program for one term: a title
  (written from the prospect, program and term until typed), prospect, school, funnel, stage,
  program, entry term, entry type, financial aid requested, scholarship offered, source, decision
  deadline, counselor, est. net tuition with its currency, notes and tags.
- **FR-051**: The board MUST show each stage of the chosen funnel with the platform's counts and
  totals per stage, and load more of a stage on demand. The table pages 50 at a time. Both use
  the platform's search and its counselor, source, tag and status filters.
- **FR-052**: Every move MUST use the platform's stage move. Moving into an Enrolled stage MUST
  confirm, into a Withdrawn stage MUST ask a reason (required, 255 characters at most), and out of
  a closed stage MUST confirm the reopen, on the board and the record alike. A move shown at once
  MUST move back with a message when the platform refuses it.
- **FR-053**: Marking an application enrolled MUST also set its prospect's stage to Enrolled.
- **FR-054**: Stale and overdue MUST come from the platform: stale is a whole number of days
  without movement at or past the funnel's setting (0 turns it off); overdue is an open
  application past its decision deadline.
- **FR-055**: Set up admissions MUST, when finder has no funnel, make the default funnel
  "Admissions" (`admissions`, stale after 14 days) with the stages Inquiry 10, Engaged 25,
  Applied 45, Admitted 65, Deposited 90, Enrolled 100 (enrolled) and Withdrawn 0 (withdrawn), and
  the sources College fair, School visit, Campus tour, Common App, Referral and Website it lacks.
  A second press MUST finish what a failed one left. Only an admin in Admin mode sees it.
- **FR-056**: Platform admins in Admin mode and CRM Managers MUST be able to change funnels: the
  name, the default (one per platform; making one the default unflags the other), stale days,
  and stages (name, code, probability from 0 to 100, outcome, order). A funnel or stage that
  applications still use cannot be deleted. Codes are slugs, fixed once made.
- **FR-057**: Sources MUST be listed and paged by the platform, created with a name and a code,
  renamed, and deleted; applications keep their records without the source.

**Activities**

- **FR-070**: An activity MUST be a call, meeting, email, note, task, visit or deadline, with a
  title, counselor, a prospect or an application or both (the application must be the
  prospect's), start, end (not before the start), location or link, details, a reminder (which
  needs a start) and a done state.
- **FR-071**: Activities MUST filter by counselor (Mine, Everyone), state, type and date range,
  and show Overdue, Today, Upcoming and Done as separate platform queries, each ordered and paged
  by the platform.
- **FR-072**: A timeline MUST show a record's open activities soonest first and its history
  newest first, each paged by the platform. An activity logged on an application also names its
  prospect.

**Tags**

- **FR-080**: Tags MUST be one list per platform for finder (a name of 64 characters at most,
  unique; a color as a six-digit hex), searched and paged by the platform, attachable to
  prospects, schools and applications from each record, and creatable inline.

**The Funnel dashboard**

- **FR-085**: Funnel MUST show the platform's own numbers: open applications, inquiries this
  month, est. net tuition and weighted yield of open applications, enrolled this month,
  activities due today and overdue, the default funnel's applications by stage, enrolled and
  withdrawn per month for six months, the six soonest open activities, and the five newest
  prospects and applications. Nothing on it is counted, summed or sorted in the browser from a
  partial list.
- **FR-086**: The dashboard MUST run full-bleed on the analytics background. A panel that fails
  shows its own error.

**Settings**

- **FR-090**: Settings MUST open for platform admins in Admin mode (Chief of Staff, Schedule,
  Connectors, Funnels, Sources, Branding, About) and for CRM Managers (Funnels, Sources, About).
  Everyone else goes Home.
- **FR-091**: About MUST show the platform's name, key, API base and community platform, links to
  the docs and support, and the four CRM roles: a Viewer reads; a User edits records and moves and
  closes applications; a Manager also changes funnels, stages and sources and invites enrolled
  students into the SIS; an Inviter reads and lists prospects and sends nothing in finder.

**Landing pages and the public side**

- **FR-100**: Landing pages MUST be the platform's web forms in finder's scope, listed and paged
  by the platform (most recently changed first), each with its submission count. Only admins in
  Admin mode create, edit, publish, duplicate or delete them; everyone else reads them.
- **FR-101**: A page MUST hold its title, address (lowercase letters, digits and dashes, 60
  characters at most when written from the title, unique per platform), headline, subheadline,
  paragraphs, highlights, hero image (https), button label, thank-you title and message, its
  questions (50 at most) and where each answer lands, and its routing: whether to open an
  application, the funnel, starting stage, default program and term, source code, tags (20 at
  most), prospect stage (Inquiry, Engaged, Applicant) and counselor.
- **FR-102**: Publishing MUST need a headline, a question, an Email mapping and a Name or First
  name mapping. The editor lists every problem, and Save is disabled while the platform would
  refuse one.
- **FR-103**: A new page MUST start with ten questions (first name, last name and email,
  required; mobile phone, school, graduation year, program, start term, message, and "Text me
  about deadlines and events"), the default funnel, the source `landing-<slug>`, the tag "Web
  inquiry", stage Inquiry, the button "Request information", the thank-you "Thanks — we have your
  request" / "A counselor will reach out within two business days. Watch your inbox for next
  steps.", and draft state.
- **FR-104**: Finder's server MUST render `/p/<platform>/<slug>` and `/chat/<platform>` per
  request from the platform's public reads, holding no credential and keeping each answer the
  platform gives for 60 seconds, shared by every request in that time (a failed read is never
  kept, so an admin's change shows within a minute): each page with its own link preview (title,
  description, image) and search-engine rule, a content policy for that request, the ad-tag hosts
  only on a page whose platform set tags, and for the chat a frame rule that names the sites the
  platform listed. These addresses stay outside `/platform/[tenantKey]` because printed QR codes
  and pasted snippets already use them.
- **FR-105**: A submission MUST go from the visitor's browser to the platform's public form
  endpoint in finder's scope. The platform files it (reusing the prospect by email and filling
  only empty details, opening the application, tagging both, noting every answer), drops identical
  answers within ten minutes and honeypot bots, and allows each network 20 a minute.
- **FR-106**: A page MUST read "This page is not available" for an unknown address, a draft,
  another app's form or an inactive platform, hinting at nothing, and "This page can’t load right
  now…" when the platform fails.
- **FR-107**: On the community platform the public addresses MUST show the sample's pages, whose
  forms and chat send nothing.
- **FR-108**: The form MUST keep up to eight utm tags and ad click ids with the submission, click
  ids first, and record email consent for the person it files.

**Events and taster courses**

- **FR-110**: An event page MUST store its start, end, sign-up deadline and place with a time zone
  chosen in the editor, show them in that zone, and stop taking sign-ups after the deadline, else
  the start.
- **FR-111**: A taster course MUST have 2 to 6 lessons (a title of 120 characters at most; up to
  four paragraphs of 600; an optional question of 200), shown with the form and the chat. Its
  sign-ups remember the course.
- **FR-114**: A page or course drafted from a brief MUST come from Finder's answer from the
  school's documents, asked as the admin from the browser, save as a draft with the dialog's
  funnel, stage, program and term, and never publish itself.

**Branding and ad measurement**

- **FR-120**: Branding MUST set every public page's institution name, logo (https), accent (a
  six-digit hex) and admissions email, falling back to the platform's.
- **FR-121**: Ad tags (a Google tag starting G-, GT- or AW-, a Google Ads conversion label, a Meta
  Pixel id) MUST load only after the visitor allows them, never for staff signed in on the same
  browser and never in the preview. They report the page view and one lead per new submission,
  and never receive a form answer.

**Finder, the agent students talk to**

- **FR-130**: Finder MUST be a platform agent open to anonymous visitors and hidden from Explore,
  with safety on and virtual machine, memory and sub-agents off, a guardrail that blocks promises
  of admission, scholarships or aid amounts and medical, legal or immigration advice, its greeting
  and four starters, and its own tool endpoint as its only tool.
- **FR-131**: Finder MUST tell visitors it is an AI agent on the page and in its first reply,
  answer from the school's documents and name them, offer a counselor when they do not answer, and
  reply in the visitor's language.
- **FR-132**: Finder MUST have exactly four tools on its own tool endpoint, with its own
  `finder-student-tools` key limited to the CRM User policy: list_events (20 open, published
  events at most), book_visit, save_inquiry and request_counselor. Setup MUST refuse a platform
  that cannot limit keys by role. No tool returns a person's data or changes an existing
  prospect's details; the one change a visitor can make to a person is less contact.
- **FR-133**: A chat sign-up MUST file as the page's form would (FR-105), log a visit, and draft a
  confirmation; it sends nothing.
- **FR-134**: Only finder's own pages and the sites listed under Finder → Website (exact https
  addresses, 20 at most) MUST be able to show the chat.
- **FR-135**: Finder's setup MUST run in the browser as an admin in Admin mode, refuse the
  community platform, and show each step's outcome. Run setup again and a voice save MUST keep the
  institution's name.
- **FR-136**: A handoff from Finder MUST go to the program's counselor, else the person's
  counselor, else the platform's "Handoffs go to" person; a program removed from Handoffs is gone
  once saved.

**The Chief of Staff**

- **FR-150**: Home MUST be the Chief of Staff's conversation with today's brief beside it on wide
  screens (hideable, remembered in the browser); every other page MUST offer the same agent in a
  side panel. Both start a new thread on request.
- **FR-151**: The brief MUST show the platform's open applications, due today and overdue,
  prospects, live landing pages, the default funnel's stages, four activities up next and the four
  newest prospects.
- **FR-152**: Setup MUST run in the browser as an admin in Admin mode: it reuses or creates the
  agent "Chief of Staff" (keeping its id from the first step, so a failed run is resumed), gives it
  finder's prompt, registers finder's tool endpoint (over https only), gives the agent a key
  limited to the CRM User role where the platform limits keys by role (else one acting as the
  admin), wires the tools and the suggested prompts, and records the setup, the institution's name
  and how the tools act on the platform. The key passes through the page and is never stored by
  finder. Re-sync repeats every step and rotates the key. The steps in order are in
  [first-finder-reference.md](first-finder-reference.md).
- **FR-153**: The Chief of Staff MUST have exactly these 28 tools on finder's tool endpoint.
  Reads: daily_brief, search_prospects, get_prospect, list_schools, list_funnels,
  list_applications, list_tasks, list_tags, list_team, list_landing_pages. Writes: create_prospect,
  update_prospect, create_school, create_application, move_application, mark_enrolled,
  mark_withdrawn, update_application, log_activity, complete_task, tag_record,
  create_landing_page, list_outreach_due, queue_message, shortlist_found_students,
  enrich_found_prospect, add_found_prospects, queue_event_messages. None deletes, merges, sends
  or publishes.
- **FR-154**: No tool may set Do not contact, email or SMS consent, where someone was found, or
  their conversations. Creating a prospect MUST be refused for an email already on file and for a
  person whose only contact is a social handle.
- **FR-155**: The tool endpoint MUST answer only calls that bear a key, take at most ten messages
  a request, act only with the presented key, read the platform's settings with that key, keep
  nothing between calls, stop each call at a fixed budget of platform calls with a message the
  agent can read, and refuse the community platform.
- **FR-156**: Setup MUST make the Chief of Staff available to the platform's members. A member the
  platform still refuses MUST be told so, and never signed out for it.

**Needs you**

- **FR-170**: Needs you MUST list, paged by the platform and refreshed every minute, the
  shortlists (for every member), the handoffs and drafts (a counselor's own and the unassigned;
  everyone's for an admin in Admin mode) and the unpublished pages (for admins in Admin mode). The
  sidebar shows how many.
- **FR-171**: A handoff MUST carry the reason, a summary and the conversation, and go to the
  program's counselor, else the prospect's counselor, else the platform's handoff person. A person
  has at most one open handoff.

**Outreach**

- **FR-172**: Daily outreach MUST be a run of the Chief of Staff the platform schedules for 8:00
  in the school's time zone. It drafts; it never sends.
- **FR-173**: Who is due MUST follow the cadence: a confirmation for a sign-up to an event still to
  come; a reminder three days before an event whose confirmation was sent; and, by days in the
  stage, Inquiry course 2, event 9, check-in 23; Engaged event 3, check-in 14; Applied check-in 5,
  event 19; Admitted welcome 2, check-in 9, check-in 23; Deposited check-in 10, check-in 40; any
  other stage a check-in at the funnel's stale days (else 14). A step is due from its day until 30
  days after. The stage clock is the newest "Stage changed" note, else the creation date; the
  application that drives it is the furthest along, then the longest in its stage.
- **FR-174**: Nothing MUST be drafted for a person who opted out, has no address for the channel,
  has no consent for it, already has a draft waiting, was written to in the last seven days, is
  enrolled, withdrawn or handed over, was found on a social channel (for email or text), or was
  retired by a merge. The agents' drafts stop at the daily allowance (1 to 500 in 24 hours, 50 by
  default); one list holds at most 50.
- **FR-175**: Email consent MUST be Yes when a person gave their email on a page form, at a
  sign-up or in the chat, or when staff record it; SMS consent when they ticked it on a form, said
  so in the chat, or staff record it. Only a person sets consent.
- **FR-176**: Every message MUST go out on a person's press: Approve and send (an admin in Admin
  mode, one or a batch, through a separate sending agent that holds the mail connector and nothing
  else, which the Chief of Staff cannot reach), or a hand send marked sent. Each send rechecks
  consent, the address and Do not contact; a claim holds for three minutes; an unknown outcome
  blocks a second send.
- **FR-177**: Approve and send MUST refuse outside the school's quiet hours (its time zone and
  sending window in Settings → Schedule, 8:00 to 21:00 by default) and say when sending opens; a
  hand send shows the same warning.
- **FR-178**: A draft MUST NOT link anywhere but finder's pages and the school's sites. A message
  to someone found carries the line finder adds (FR-197, FR-195) at draft, review, batch and send.

**Finding students**

- **FR-190**: Finding MUST stay off until an admin writes why the school may contact people it
  finds (10 to 300 characters). The limited Apify connector, naming only the seven scrapers, is the
  finding tool finder offers.
- **FR-191**: A shortlist MUST hold 1 to 50 people; at most five wait at once; at most 200 people
  are proposed a day on the platform; an unreviewed shortlist is emptied after 14 days; a
  passed-over person's handle is kept 90 days from the proposal, and nothing else about them.
- **FR-192**: Only a person's tick MUST make a found person a prospect: an Inquiry with no email or
  phone, tagged "Found on <channel>".
- **FR-193**: Enrichment MUST read only the profile on the channel the student was found on,
  through the Chief of Staff, save their bio, website, school, place, class year, interests and up
  to three of their own posts, and note the read on the timeline. It never runs for someone who
  opted out.
- **FR-194**: A saved search MUST be a run of the Chief of Staff the platform schedules (every day
  or every Monday at 7:00 in the school's time zone), with Run now and Delete.
- **FR-195**: A contact with a published work address MUST be added only by the Chief of Staff
  with a basis written (50 a call, 200 a day), is written to by email only, and every email to them
  ends with who is writing, where the address was found, how to stop, and the school's postal
  address.
- **FR-196**: A kept student MUST be copied into the CRM app's own records (name, handle id,
  program, where they were found and what they said, the tag, a note). Do not contact MUST reach
  the copy and is never removed from it; a copy marked Do not contact marks the student in finder
  when they are kept again. This is finder's only write outside its own scope.
- **FR-197**: A student found on a social channel MUST get at most one message, a first one sent by
  hand on the channel they were found on (never on YouTube, never by email or text), under 900
  characters with the line "This is the outreach team at <institution>. We saw your public post
  on <channel>. If you would rather not hear from us, say so and we will not message you again."

**Conversations and the scoreboard**

- **FR-210**: Conversations MUST list Finder's chats for admins in Admin mode and show a
  transcript's turns, sources and actions. On the community platform both answer from the sample.
- **FR-211**: The scoreboard MUST show only what the platform records: median model response
  time, conversations, conversations outside office hours (in the school's time zone),
  applications completed, deposits, withdrawn after a deposit, visits and events booked, aid forms
  finished ("Not recorded"), and where students are talking, each with last year's figure where
  the platform has one. A read that fails is an error, never "Not recorded".

**The community platform and the house journeys**

- **FR-220**: On the community platform everyone, its admins included, MUST work in a sample
  answered in the browser from synthetic data with the platform's list parameters, in Admin mode.
  Every read finder makes has a sample answer (an unknown one is not found); nothing reads or
  writes main's real records, finder's settings included; every write opens the upgrade dialog,
  with no error.
- **FR-221**: The sample MUST stay the same through a day, dated from today, with a quarter of its
  records owned by the visitor and the rest by three synthetic counselors.
- **FR-222**: A user holding only the community platform MUST land on it in the shell. Upgrade for
  free opens ibl.ai's free checkout with their email and returns through the sign-in app; the
  return moves them to their new platform.
- **FR-223**: A signed-in user on a platform they do not belong to MUST see its preview, with Join,
  Create Your Own Platform and Back to My Platform.
- **FR-224**: An admin's first visit to a platform whose setup is not finished MUST open the SDK's
  setup flow inside the shell, once a session; a member with an unanswered onboarding form is sent
  to it until they answer. A failed check says so.

**Language and copy**

- **FR-240**: Finder MUST be English only: one English catalog holds every string, the SDK's
  components are pinned to English, and there are no other catalogs and no language choice,
  detection, cookie or sync. The agents reply in the language a person writes in.
- **FR-241**: `pnpm copy:check` MUST fail on a key used but missing, an empty value, a banned word
  ("tenant", or "organization" for the platform) or an ASCII apostrophe.
- **FR-242**: Dates, numbers and amounts MUST use English formats.
- **FR-243**: The words MUST be the house vocabulary: prospects, schools, applications, the funnel
  and its stages, activities, landing pages, sources, tags and counselors; "platform" for what
  users sign in to; and the institution's name, or "the school", where the first finder said "the
  university".

**Phone, accessibility, errors and notifications**

- **FR-250**: Every page MUST meet WCAG 2.1 AA: a skip link, an accessible name on every control,
  and keyboard reach to every action. The journeys run axe on every page they visit.
- **FR-251**: Loading MUST be the SDK spinner alone.
- **FR-252**: Every page MUST work at 390 × 844 with every control reachable.
- **FR-253**: The error notices MUST be 400 "Bad request", 403 "No access to this platform", 404
  "Not found" and, for any other code, "Something went wrong", each with Go home, and with Sign in
  again for 400 and 403. An address that matches nothing shows finder's not-found notice.
- **FR-254**: Notifications MUST be the SDK's bell and page.

**Native apps**

- **FR-260**: The Tauri shells MUST load the deployed finder, allow only finder's host and the
  sign-in, platform, payment and ibl.ai hosts in the window, run provider sign-in in the system's
  sign-in session or browser and return through `iblai-finder://`, and hold no app logic.
- **FR-261**: A build made with `IBL_TENANT` MUST be locked to that platform: sign-in asks for it,
  there is no switcher, another platform's address opens its home, and a non-member sees its
  preview with Join only.
- **FR-262**: An iOS build without `IBL_ALLOW_IN_APP_PURCHASE` MUST show the SDK's restriction
  notice instead of any checkout.
- **FR-263**: The service worker MUST serve finder's offline notice and offer updates; the
  manifest names Finder with icons of 192, 512 and 1024 pixels.

**Testing**

- **FR-270**: Every acceptance scenario MUST be one end-to-end checkpoint under its id, registered
  in the journey list. A carried id names the first finder's checkpoint.
- **FR-271**: The journeys MUST run against the build that would ship, on a throwaway platform with
  test accounts made by script (an admin, a member for each CRM role the platform lets a journey
  hold, and a user holding only the community platform). Every record they make is
  `E2E`-prefixed and swept after the run.
- **FR-272**: A journey that needs the Chief of Staff or Finder MUST set it up on the throwaway
  platform with finder's tool endpoints reachable over https. A journey that needs a third party
  (the Apify scrapers, a mail connector) runs against a stand-in for it that holds no real
  person's data.
- **FR-273**: The native shells MUST pass `pnpm shell:smoke`; the desktop app is proven in a macOS
  VM.

### Key Entities

- **Platform**: the ibl.ai platform a school signs in to, named by its key in the address. It
  holds the school's members and their CRM roles, finder's settings and the agents.
- **Prospect** (the CRM's person): a student, a family member or a school contact, with a stage,
  a counselor, the admissions fields, email and SMS consent, Do not contact, where an agent found
  them, tags and conversations.
- **School** (the CRM's organization): a high school, college, community organization, agency or
  employer prospects come from.
- **Application** (the CRM's deal): one prospect applying to one program for one term, in a funnel
  stage, with a decision deadline, a tuition estimate, a source, a counselor and its outcome.
- **Funnel and stage** (the CRM's pipeline and stages): ordered stages, each with a probability
  and an outcome; one funnel is the default.
- **Source** (the CRM's lead source): where prospects and applications come from.
- **Activity**: a call, meeting, email, note, task, visit or deadline on a prospect, a school or an
  application. Handoffs, drafted messages and shortlists are activities that carry their own
  markers.
- **Tag**: a label shared by prospects, schools and applications.
- **Landing page** (the CRM's web form): public copy, questions and routing; it may be an event or
  a taster course; its submissions become prospects.
- **Drafted message**: a message an agent queued for a person to send, with its channel, its kind
  and its state (open, approved, sent, failed, unknown, discarded).
- **Shortlist**: people an agent found in public posts, waiting for a person's pick; the handles
  of those passed over are kept 90 days.
- **Handoff**: a conversation Finder passed to a person, with its reason and summary.
- **Agent**: the Chief of Staff, Finder and the sending agent, each a platform agent; the first
  two have a tool endpoint on finder's server and a key of their own.
- **Finder's settings**: per platform, in the platform's metadata: the agents, branding, ad tags,
  allowed sites, handoff routing, the mail connector, the basis for finding, the daily allowance,
  the time zone and the sending window.

### Changes from the first finder

Each change is required by the constitution, fixes a defect found in the first finder, or adds a
roadmap item.

**Sign-in, the shell and the house journeys**

- Server pieces are gone (Principle II as amended): the sign-in hop (`/api/auth-redirect`; the SDK
  goes straight to the sign-in app) and the six admin routes. The per-request content policy
  stays, on every page, and now also refuses framing for the signed-in app; no route sent a frame
  rule, so any site could frame the workspace. The signed-in pages fetch nothing on the server.
- The native sign-in landing uses the SDK's handling and fails loudly. It wrote every key of a
  deep link's data into storage, so a crafted link could plant a platform list or a redirect, and
  it spun forever without data.
- Loading captions become the spinner's accessible name (Principle I).
- The scope is confirmed before the first list, not only before a write; an empty list passed the
  check, the very "No prospects yet" failure Principle III cites.
- The palette's failed search and the first-run check's failure say so; both passed silently
  (Principle III).
- Needs you's count comes from the platform's filters; it counted the first 100 of each kind and
  filtered them in the browser (Principle II).
- On the community platform, finder's settings come from the sample, not main's real settings;
  Settings, Conversations, Scoreboard and Finder open over the sample; a sample write shows no
  error toast.
- Copy (Principle V): the shell, the errors, the scope notice, Notifications and Users & roles move
  into the catalog; "Organization <key>" fallbacks read "Platform <key>"; "No access to this
  platform"; the Spanish, French and Chinese catalogs and the visitor-language detection are gone.
- Accessibility (Principle I): a skip link; the scope and sample notices are announced; axe runs
  in the journeys; the phone's Chief of Staff toggle has a name; the User / Admin switch and the
  credit badge are reachable on a phone.
- The palette lists Needs you, Conversations, Scoreboard and Finder, and only what the user may
  open; the breadcrumbs name every page, and no crumb links to a missing page.
- Finder's own not-found notice replaces the framework's.
- One configured address serves every return and link; three sources disagreed (FR-017).
- The unused local copy of the SDK's sidebar is not carried (Principle I).
- Native: ibl.ai is allowed in the window (Support was blocked); the shell answers the SDK's network
  check (it failed every three seconds); the offline notice says Finder (it said "IBL Agent") and
  comes from the catalog; the manifest gets 192 and 512-pixel icons and one theme color; the iOS
  URL scheme is committed.
- New from the roadmap: the platform lock (`IBL_TENANT`) and the iOS restriction notice
  (`IBL_ALLOW_IN_APP_PURCHASE`), which the shell exposed and the app never read.

**Records, lists and settings**

- Lists, pickers and names come from the platform (Principle II):
  - the board's columns, counts and totals come from the platform's board, not up to 5,000
    applications counted in the browser; a full stage loads more on demand
  - applications search runs on the platform; it searched the cards loaded, or the table's
    current page
  - Stale comes from the platform; it was worked out in the browser
  - the dashboard's "Due today", overdue and "Up next" come from the platform's counts and order,
    not from the first 100 open activities
  - Activities' sections and every timeline are platform queries, ordered and paged; they were
    one page of 100 grouped and sorted in the browser
  - the school, prospect, application, tag, source, funnel and member pickers search the
    platform; they offered the first 100 (members: up to 2,000 walked into memory)
  - merge candidates are searched on the platform, active only; they were the first 100
    filtered in the browser
  - a prospect's Applications tab and a school's Prospects and Applications tabs page; they
    stopped at 50
  - a prospect merged into another leaves the lists; the first finder kept listing it
- A failure says so (Principle III):
  - a list, tile or panel that fails shows the platform's message and Try again; it showed
    "No prospects yet", zeros or an empty panel
  - a record that cannot be read says so; it showed a skeleton forever
  - Set up admissions names the step that failed, and a second press finishes the rest; it was
    15 writes with no rollback, and a retry hit the funnel already made
- Copy says what the platform does (Principle III):
  - deleting a prospect with applications is refused up front; it promised "Applications stay"
    and then failed
  - Merge says the duplicates stay as inactive records; it said they are deleted
  - Reopen says it clears the closing date; it said the decision date
  - Make default moves the default; it failed whenever another funnel was the default
- Every move asks first: dropping a card on Withdrawn asks a reason, on Enrolled confirms, and
  out of a closed stage confirms the reopen; the board did none of these (Principle III).
- Marking an application enrolled also sets its prospect to Enrolled, as the Chief of Staff's
  tool already did.
- An activity on an application also names its prospect, so it shows on both timelines, and an
  activity's application must be its prospect's.
- Roles are mirrored (Principle IV): a CRM Manager reaches Funnels, Sources and About (they were
  sent Home); a list the platform refuses shows the permission message (an Inviter saw "No
  prospects yet").
- The app looks like the OS (Principle I): the SDK spinner replaces every skeleton; the dashboard
  runs full-bleed on the analytics background with neutral tiles; the getting-started card is
  plain; a card's "Move to…" and an activity's Edit are visible and reachable by keyboard, not by
  hover alone; table rows take focus; the User | Admin switch stays reachable on a phone.
- On the community platform, Settings opens over the sample in Admin mode; it raised the upgrade
  dialog and went Home (Principle II).
- Copy (Principle V): "platform" replaces "organization" for what users sign in to; typographic
  apostrophes; no emoji ("Enrolled 🎓" becomes "Application marked enrolled"); dates, numbers and
  amounts in English formats (they used the browser's locale); plurals from the catalog.
- Clearing est. net tuition removes the estimate; it saved 0.
- New from the roadmap: a school's Timeline tab, which the README promised, and Show more on a
  full stage.

**Landing pages, the public side and Finder**

- The public pages and the chat stay rendered by finder's server, with each page's link preview
  and the chat's frame rule (Principle II as amended). Nothing is kept between requests: the first
  finder kept a 60-second copy and served it stale when the platform failed, so an unpublished
  page or old allowed sites could outlive an outage; a failure now says so (Principle III).
- Public pages and the chat are in English (Principle V); the first finder picked Spanish, French
  or Chinese from the browser, which checkpoint P1 asserted.
- Finder's tool endpoint drops its in-memory limit of 30 writes a minute (state between calls,
  and multiplied by every server instance), its settings cache and its scope flag, and reads the
  settings with its key (Principle II). A platform limit is waited on.
- The pages list, the free-address checks and Duplicate use the platform's order, paging and
  lookups; they used the first 100 pages sorted in the browser (Principle II).
- Landing-page and Finder controls need Admin mode (Principle IV); a non-admin's editor fields
  are read-only, where they took typing that could never be saved.
- The SDK spinner replaces the grey placeholders; the problems box, the Live badge, the switches
  and the icon chips are neutral (Principle I).
- The copy moves into the catalog; "platform" replaces "organization"; the institution's name or
  "the school" replaces "the university" (Principle V).
- Fixes (Principle III):
  - a voice save keeps the institution's name; it reverted Finder to "the university"
  - a program removed from Handoffs is removed; the platform's merge kept it
  - Run setup again exists; only a voice save could reconnect the tools
  - a failed grant read and setup's failed steps show; they were only logged
  - a submission count that failed says so; it read "—"
  - the not-found copy no longer says "renamed", since an address never changes
  - the hero image must be https, as the logo already was
  - the Google tag hint names GT-, which was already accepted
  - the texts line shows only when the form asks for a phone or SMS consent
  - the ad tags report one lead per new submission; a duplicate reported a second
  - a page drafted from a brief keeps the dialog's stage, program and term
  - leaving the editor with unsaved changes asks first
  - a chat sign-up files exactly as the page's form does; it tagged only the prospect, always set
    Inquiry and put the program's counselor first
- New: a time zone picker for events (the editor used the browser's zone and rewrote it on any
  edit); the ad-tag consent line from the README's roadmap, with no form answer ever reaching a
  tag; email consent recorded by pages and the chat (Principle VII).
- The development-only sample pages are gone; the journeys use pages on the throwaway platform.
- On the community platform the public addresses show the sample; they read main's real records.

**The agents, outreach and finding**

- The six server routes are gone (Principle II). Setting up the Chief of Staff and the sending
  agent, Approve and send, Enrich, keeping found students and drafting pages run in the browser as
  the signed-in person, with the same platform calls. The setup key passes through the page and
  is never stored.
- The tool endpoint keeps nothing between calls (it cached settings for 60 seconds and held a
  scope flag), reads settings with the key it is given (it read them anonymously), stops each call
  at a budget of platform calls (one call could make about 2,000), and refuses the community
  platform (Principle II).
- Email consent is new, and nobody without it is drafted or sent to; agents can no longer set
  SMS consent (Principle VII). The first finder emailed anyone with an address who had not opted
  out.
- Quiet hours are new: the school's time zone and sending window, enforced by Approve and send
  (Principle VII). The first finder had none.
- Approve and send, one or all, needs Admin mode, not only admin status (Principle IV); members no
  longer see a button the platform then refuses.
- A draft's link check catches bare domains too.
- The prospect tools refuse a person whose only contact is a social handle; only the prompt
  forbade it.
- A failure says so (Principle III): the brief, the scoreboard, the Needs you pages list and the
  connector status showed zeros, "Not recorded", nothing or no warning; a failed settings read made
  Home say "not set up".
- The SDK spinner replaces the skeletons and the loading screen (Principle I).
- A member the platform does not let use the Chief of Staff is told so; the SDK signed them out.
- The panel's New conversation starts a fresh thread; it resumed the cached one.
- On the community platform, Conversations, Scoreboard and Settings open over the sample; they
  raised the upgrade dialog and went Home (Principle II).
- Office hours, daily outreach and saved searches use the school's time zone; they used the
  browser's.
- Needs you pages its lists; each stopped at 100. Its empty copy now names shortlists.
- Copy (Principle V): "platform" for "organization"; the institution's name or "the school" for
  "the university", since finder serves K-12 schools too; no configuration names in what users
  read; dates in English formats; typographic apostrophes.

### Waiting on the Platform and the SDK

What finder waits on outside this repository (constitution I, II and V). Each entry says what the
app does until then and what it needs. A pull request is added when one carries the change, and
the entry goes once its release is in production and finder has taken it.

| Waiting on                                                                                                         | The app until then                                                                                                                                                                                           | What it needs                                                                                                               | Pull request |
| ------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------- | ------------ |
| "Platform" in the SDK's profile menu, account dialog and onboarding (FR-243)                                       | the SDK shows "Organizations" in the profile menu, "Organization settings" naming the footer's dialog, and "Organization name" and "Your organization has not set up an onboarding experience" in onboarding | the SDK's catalog change                                                                                                    | none yet     |
| The SDK's Profile dialog without its Language field (FR-240)                                                       | the field shows; saving it changes the user's ibl.ai-wide language, which finder ignores                                                                                                                     | a way to hide the field                                                                                                     | none yet     |
| The SDK's dates in English formats (FR-242)                                                                        | some Profile and Account tabs format dates in the browser's language                                                                                                                                         | the SDK formatting dates in its provider's locale                                                                           | none yet     |
| The SDK's dialogs closing cleanly (FR-250)                                                                         | a guard restores clicks and focus when a dialog leaves the page unclickable                                                                                                                                  | the SDK fix                                                                                                                 | none yet     |
| The SDK's secondary grey meeting WCAG AA (FR-250)                                                                  | finder's own grey is darkened to #6c7480 (4.6:1 on the shell); the credit badge and the activity panel keep the SDK's #717985 (4.4:1 on white)                                                               | the SDK's #717985 darkened to 4.5:1 or more                                                                                 | none yet     |
| The SDK's profile button named for what it shows (FR-250)                                                          | the button shows the user's initials but is named "More options", which axe's Label in Name rule (WCAG 2.5.3) fails; the journeys' audit skips that rule on that button only, noting it on each test         | the SDK naming the button so its name contains what it shows                                                                | none yet     |
| The SDK sidebar's New conversation in AA grey (FR-250) | finder's stylesheet paints its label #5f5f61, the grey of finder's own rows; the SDK's #687482 is 4.48:1 on the button's hover tint   | the SDK's #687482 darkened to 4.5:1 or more on #f8f8f9 | none yet |
| The SDK's alerts asking only for groups the user may read (FR-250) | a member whose role may send notifications gets the Alerts tab, whose forms list the platform's user groups; the platform refuses that list (403) and the console says so; the journeys ignore that one refusal | the SDK listing groups only with the right to read them |  none yet |
| The SDK's notification template cards (FR-250) | the admin's Notifications templates mark each card `role="listitem"` with `aria-pressed` and `aria-expanded`, which axe's ARIA rule fails; the journeys' audit skips that rule on those cards only | the cards as buttons, or the list without the pressed and expanded states | none yet |
| The SDK's onboarding agent picker and its summary line (FR-250) | Organization settings › Onboarding's agent search is an input with `aria-expanded` and `aria-autocomplete` but no combobox role, and each agent's summary line is #9ca3af on white (2.5:1); the audit skips those nodes only | the input given `role="combobox"` and the summary a grey of 4.5:1 or more | none yet |
| The SDK's profile links in Users (FR-250) | Users › each person's name and email open their profile through a link labelled “View profile for <name>”, which doesn’t always hold the text the cell shows; the audit skips that rule on those links only | the label holding what the cell shows | none yet |
| The SDK's notification tabs (FR-250) | Notifications labels its tabs' wrapper “Notification sections”, a `div` with no role, where axe allows no label; the audit skips that rule on that wrapper only | the label on the tab list, or the wrapper given a role | none yet |
| The SDK's bell menu (FR-250) | the bell's menu holds View all and Mark all as read as buttons, which axe's rule for a menu's children fails, and View all leaves it open on the page it opens; the audit skips that rule on the SDK's menus only | the two as menu items, and View all closing the menu | none yet |
| The SDK's credit menu (FR-250) | on a desktop the credit badge's panel is a menu holding the balance, the plan and plain buttons (Upgrade, Add credits), none of them menu items, which axe's rule for a menu's children fails; the audit skips that rule on the SDK's menus only | the panel as a popover, or its actions as menu items | none yet |
| The SDK's notification list (FR-250) | Notifications labels each row “Unread: <title>, <time>” while it also shows the body, and Mark all as read “Mark all N unread notifications as read” while it shows “Mark all as read”; the audit skips that rule on those two only | labels that begin with the text shown | none yet |
| The SDK's reasoning toggle (FR-250) | a reply's “Thought” toggle is #6b7280 on the reply's grey, under 4.5:1; the audit skips that label only | a grey of 4.5:1 or more on the reply's background | none yet |
| The SDK chat's welcome heading (FR-250) | a new chat's agent name is an `h1`, so Home holds two top-level titles, finder's and the chat's; the journeys count finder's only   | the heading level a host's prop, or an `h2` inside a host page | none yet |
| The SDK chat's welcome block (FR-250) | a new chat's welcome block never scrolls, so in a frame too short for it the greeting slides under the starter prompts; a landing page's chat frame is 34rem tall, which holds a three-line greeting at 390 pixels, and a longer one still slides under | a welcome block that scrolls or shrinks to its frame | none yet |
| The SDK composer taking focus on load (FR-250) | outside embed mode the composer focuses itself as it mounts, so on Home the first Tab passes “Skip to content”; the journeys check that it still does | the composer leaving focus to a host page, as it does in embed mode | none yet |
| The SDK's menus hiding the page (FR-250) | while an SDK menu is open (the profile menu, the bell) Radix marks the rest of the page `aria-hidden` and leaves it focusable, which axe fails; the audit skips that rule on the nodes Radix marked only | the page made `inert` while the menu is open | none yet |
| The SDK asking finder's desktop shell for the OS's commands (FR-250)  | inside a shell the SDK asks for the OS's local-model commands (`check_ollama_status`, `get_system_memory`) and its computer-use driver's (`check_cua_driver_status`), which finder's shell doesn't have, and logs each refusal; the journeys ignore those three logs  | those checks only where the host says it has the feature | none yet |
| The SDK's activity rows (FR-250) | Settings › Schedule's list of runs makes each row a `div` with the button role and puts its own controls inside it, which axe fails as nested controls; the audit skips that rule on those rows only | the row's open action a button beside its controls | none yet |
| The SDK's prompt gallery tabs (FR-250) | the composer's Prompt Gallery draws its category tabs with no tab panels, so each tab's `aria-controls` names an element that isn't there, which axe's ARIA values rule fails; the audit skips that rule on those tabs only | the tabs given their panels, or no `aria-controls` | none yet |
| The SDK's auto-recharge chip (FR-250) | Account › Billing shows auto-recharge's state in a chip of #6a7282 on #f3f4f6 (4.4:1); the audit skips that chip only | a grey of 4.5:1 or more on the chip's tint | none yet |
| The SDK's task run greys (FR-250) | a task's run logs title their stat cards in #898989 (3.5:1 on white), and the selected task's time line is #6b7280 on its blue; the audit skips those two only | greys of 4.5:1 or more on their backgrounds | none yet |
| The SDK's Web Crawler icon (SC-003, rec-27) | Sources › Add Resources shows the Web Crawler's icon from `/la-toile.png`, which the SDK doesn't ship; finder serves the OS's copy from `public/la-toile.png`, to be removed with this entry  | the SDK bundling or inlining the icon | none yet |
| The SDK's data layer passing on a refusal's status and message (SC-008) | it throws `{status, data}` and RTK reduces that to `{}`; finder's own settings writes and the agent tabs' grant read go around it, and the SDK's other reads (conversations, the Scoreboard's chat tiles, schedules, saved searches, the first-run check) show a general message  | the data layer returning `{ error }` with the platform's status and body | none yet |
| The data layer handing on a refusal for credits at once (spec 002, cred-09) | it asks again five times with growing waits before its 402 handler runs, so an SDK tab's refusal (Sources' upload) reads “Submitting” for about 31 s before the plan picker opens | 402 among the statuses the data layer never retries, beside 400, 401 and 403 | none yet |
| The SDK's history list saying when it can't be read (conv-01) | a failed read of Finder's chats shows "No conversations found"  | the history tab showing its read's error | none yet |
| A billing refusal when a public conversation starts (chat-07) | a refusal during a reply reads "The agent can’t answer right now. Please contact the admissions office."; one when the conversation starts shows nothing, as the SDK drops session errors for an agent anyone can view | the SDK passing that 402 to `on402Error` for a public agent | none yet |
| The SDK's credit badge asking about in-app purchase (FR-262, nat-15) | on macOS and iOS the badge's Upgrade, Add credits and plan buttons show the restriction notice even in a build with in-app purchase | the badge asking `isInAppPurchaseAllowed`, as the SDK's other purchase gates do | none yet |
| No session token in the SDK's console logging (FR-016)                                                             | console logging is muted                                                                                                                                                                                     | the SDK no longer logging tokens                                                                                            | none yet     |
| An ended session answered 401 on every view (FR-010, auth-21) | a 403 first asks a view that answers an ended session 401 whether the session holds (research R17) | the DM answering an expired or revoked token 401 everywhere | iblai-platform#3111 (an issue; no pull request yet) |
| The SDK's two-platform rule naming the configured community platform                                               | it names `main`, so a user holding main and one other is moved to the other and never sees the sample                                                                                                        | the SDK reading the configured key                                                                                          | none yet     |
| The sign-in returning to finder's configured address (FR-017)                                                      | a sign-in returns to the address the page was served from; switches, sign-out, checkouts and links use the configured one                                                                                    | the SDK's sign-in redirect taking a return address                                                                          | none yet     |
| The SDK's profile sheet offering the User / Admin switch on the community platform (FR-015)                        | on a phone on `main` the switch is missing; the desktop top bar has it                                                                                                                                       | the SDK's profile sheet not hiding the switch for the key `main`                                                            | none yet     |
| Activities with no counselor as a filter: Needs you's "mine or unassigned" (FR-170)                                | a counselor sees their own handoffs and drafts and every shortlist; unassigned handoffs and drafts show to admins in Admin mode                                                                              | a "no counselor" filter on activities                                                                                       | none yet     |
| Pages waiting for approval in the Needs you count (FR-170)                                                         | the count leaves them out; it counts only what the platform can filter                                                                                                                                       | a published filter on the platform's web forms                                                                              | none yet     |
| A platform's own logo, or none (FR-014)                                                                            | the sidebar shows the logo the platform serves, which is the community platform's for a platform with none; the ibl.ai mark and the name show only when none loads                                           | the logo route saying when a platform has no logo of its own                                                                | none yet     |
| Counselor names on rows (FR-031, FR-050, FR-070)                                                                   | a counselor the platform does not name reads "User #N"                                                                                                                                                       | the counselor's name beside its id on prospect, school, application and activity rows (the change the rebuilt CRM waits on) | none yet     |
| Prospects linked to a user staying on the list (FR-030)                                                            | the platform retires a prospect when it links one to a user (by hand or when they accept an invitation), so it leaves Prospects and the pickers like a merged one; it stays reachable by link                | a way to tell merged prospects from linked ones                                                                             | none yet     |
| The Unscheduled section of Activities (FR-071)                                                                     | the section is hidden; unscheduled activities show on their records' timelines                                                                                                                               | a "no start time" filter on activities (the CRM waits on it too)                                                            | none yet     |
| Done ordered by when it was done (FR-071, FR-072)                                                                  | Done and History are ordered by last change                                                                                                                                                                  | the completion time set on every move to done (the CRM waits on it too)                                                     | none yet     |
| An application's estimate left empty (app-38)                                                                      | clearing est. net tuition saves 0 and reads "Not estimated", so an estimate of 0 reads the same                                                                                                              | a net-tuition estimate the platform can leave empty                                                                         | none yet     |
| A returning visitor's earlier messages (README "Not built")                                                        | each visit starts a new conversation                                                                                                                                                                         | an anonymous chat session the visitor can resume with a secret they hold                                                    | none yet     |
| A course on the learning platform for one student (README "Not built")                                             | taster courses are public pages                                                                                                                                                                              | course authoring and per-learner enrollment an agent's key may call                                                         | none yet     |
| An event's sign-up deadline on form posts (FR-110)                                                                 | the page hides the form after the deadline; a post sent directly is still filed                                                                                                                              | the platform refusing a submission after the form's deadline                                                                | none yet     |
| Events beyond 200 forms for Finder (FR-132)                                                                        | Finder lists events from the first 200 forms, newest first                                                                                                                                                   | a filter for published event forms                                                                                          | none yet     |
| A key's own platform at the tool endpoints (FR-155)                                                                 | the endpoints refuse the community platform by the address; a key minted on `main` presented at another platform's address would act on `main`'s records | a route that tells an agent's key which platform it belongs to                                                              | none yet     |
| A write limit for Finder's public tools (FR-132)                                                                   | none beyond the platform's own limits on the key and the agent                                                                                                                                               | a rate limit on the key or the agent                                                                                        | none yet     |
| Submission counts on the pages list in one request (FR-100)                                                        | one count request per row                                                                                                                                                                                    | counts on the form list                                                                                                     | none yet     |
| One claim per draft (FR-176)                                                                                       | a three-minute claim, read then written: two presses in the same second can both send                                                                                                                        | a conditional write the platform refuses when the draft is already claimed                                                  | none yet     |
| The browser holding the agents' chat turns: Approve and send, Enrich, a page from a brief (FR-176, FR-193, FR-114) | the turn goes over the chat socket, which answers finder's origin (`pnpm probe`, 2026-12-04), and Enrich's and Approve and send's whole turns pass in the journeys at an https address (enr-02, enr-07, out-25, out-27, out-32, out-33, T166); a build for a platform whose probe fails sets `NEXT_PUBLIC_AGENT_TURNS=off`, which hides those three controls and says why  | the HTTP chat fallback needs `content-type` in the platform's allowed CORS headers | none yet     |
| Agents reading and answering email replies; a "stop" reply turning Do not contact on (README "Not built")          | replies reach the school's own mailbox; a person turns Do not contact on                                                                                                                                     | the platform's agent mailbox (AgentEmailbox)                                                                                | none yet     |
| Texts and calls sent by the app (README "Not built")                                                               | a text draft opens the person's own messages app                                                                                                                                                             | a platform SMS and voice sender                                                                                             | none yet     |
| A direct message sent by the app (README "Not built")                                                              | a person sends the one first message by hand                                                                                                                                                                 | a sending connector on the platform; Principle VII still allows only the one message                                        | none yet     |
| An alert to the counselor outside the app (README "Not built")                                                     | handoffs and drafts wait under Needs you                                                                                                                                                                     | platform notifications for an app's own CRM records                                                                         | none yet     |
| Connectors to Slate, Salesforce and Banner (README "Not built")                                                    | none                                                                                                                                                                                                         | the platform's connectors for them; finder reaches a school's own CRM only through them (Principle II)                      | none yet     |

## Success Criteria _(mandatory)_

### Measurable Outcomes

- **SC-001**: Every acceptance scenario in this spec passes as its own checkpoint in one run
  against the build that would ship, on a throwaway platform, and the hand-over names that run.
- **SC-002**: All 52 checkpoints of the first finder's ledger are cited by a scenario here, and
  every address the first finder served is reproduced or named under Changes.
- **SC-003**: No page any journey visits shows a WCAG 2.1 AA violation or a console error, for an
  admin and for a member.
- **SC-004**: A visitor on a phone opens a published landing page and submits it in under two
  minutes, and the submission is on the Prospects list, with its application, on the next load.
- **SC-005**: Across the outreach journeys, no message reaches a person without a staff member's
  press, outside the school's quiet hours, without consent (but for the constitution's carve-out
  for people found in public), or after they opted out: zero such sends.
- **SC-006**: Across the community-sample journeys, zero requests reach the community platform's
  real records.
- **SC-007**: In every list journey, the count, order and paging match the platform's for the same
  filters.
- **SC-008**: Every failure the journeys provoke (a refused write, a failed list, a lost
  connection, a platform that cannot keep apps apart) shows its message where the user acted;
  none reads as empty or as success.
- **SC-009**: A shared landing page's link preview shows that page's headline and image, and the
  chat refuses to show inside a site the school did not list.
- **SC-010**: In the staging touch test, unthrottled, every signed-in page shows its content within
  three seconds of navigation, and a public page within two.
- **SC-011**: Across every page, nothing shows in a language other than English.

## Assumptions

- The first finder is iblai/finder at `c687339`, which includes `main` at
  `e749966`; nothing after it is in scope.
- Whether the plan starts from a copy of the first finder's code is the plan's call. If it does,
  the constitution first gains the CRM's port rule: behaviour carried from the copy stays only
  until the slice that replaces it, and the spec lists it meanwhile.
- The production platform carries the CRM app scope, API keys limited by role, the board, member
  search and the public web-form routes. Each is probed on the target platform before a feature
  relies on it (Principle III).
- The hosted address (the README promised finder.ibl.ai; the first finder's code used
  finder.iblai.me), the published desktop builds and the store listings are deployment and
  release work, not paths in this spec; every platform's allowed sign-in returns and the shells
  name the address chosen.
- Turning staff approval off, which Principle VII allows, is not in this feature: every message and
  page waits for a person's press.
- The product page's four named agents are not in this feature; finder has the Chief of Staff,
  Finder and the sending agent.
- Quiet hours default to 8:00 to 21:00 in the school's time zone, and each school can change them.
- Where the first finder's copy said "the university", finder says the institution's name or
  "the school", since it serves K-12 schools and other organizations too. New words are the
  maintainer's to confirm (Principle V).
- For a K-12 prospect, staff record the family's email and phone as the prospect's, or in the
  parent / guardian fields; outreach goes to the prospect's own email and phone, with consent.
- The Apify scrapers and the school's mail connector are third-party services the school chooses;
  the journeys use stand-ins for them (FR-272).
- The browser may reach the platform's agent chat for Approve and send, Enrich and drafting a page;
  this is probed first, and until it holds those controls wait (Waiting on the Platform and the
  SDK).
