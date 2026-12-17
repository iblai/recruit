## Phase 17: User Story 6 - Publish a landing page and take sign-ups (Priority: P1, slice 4) 🎯 MVP

**Goal**: public pages built and published by admins, rendered by recruit's server with their own
link previews, and every submission filed by the platform as a prospect.

**Independent Test**: spec US6: create, map, route and publish a page; submit it signed out on a
phone; find the prospect, application, tags, note and email consent; submit twice, trip the
honeypot, unpublish (journeys `page`, `pub`).

### Tests for User Story 6

- [ ] T096 [US6] Write `e2e/journeys/page.journey.spec.ts` (page-01 to page-32, page-37 to page-60, page-66) and `e2e/journeys/pub.journey.spec.ts` (pub-01 to pub-23, pub-27, pub-28, pub-33, pub-35), registered; pages and their prospects are `E2E`-named and swept; page-61 to page-65 come with Recruit (T133), page-33 to page-36, page-67 and pub-24 to pub-26 with US18, pub-29 to pub-32 with US21
- [ ] T097 [P] [US6] Unit tests first for `lib/recruit/landing-pages.ts` (the address rule, the problems, publishing, a new page's defaults, where answers land, utm tags and click ids) and `lib/recruit/public-page.ts` (the public side's data, metadata and states)

### Implementation for User Story 6

- [ ] T098 [US6] Run the public form probes (read and submit) in `scripts/probe.mjs` first and record them (R14)
- [ ] T099 [US6] Port `lib/recruit/landing-pages.ts` (reference: Landing pages, the public side and Recruit): data-model.md Landing page.name, Landing page.slug (written from the title until edited, unique, fixed once made), Landing page.fields (the problems), Landing page.routing, Landing page.metadata (the page copy), Landing page.success_title and Landing page.success_message; a new page's defaults (FR-103) with the system question for data-model.md Prospect.email_consent (R11)
- [ ] T100 [US6] Port the list, conformed: `app/(app)/platform/[tenantKey]/landing-pages/page.tsx`: paged and ordered by the platform, each row's count with its own error, the Published switch on data-model.md Landing page.is_active with the problems, Copy link, Open, Duplicate at an address the platform reports free, Delete; the controls for admins in Admin mode only (page-01 to page-16; FR-100)
- [ ] T101 [US6] Port `components/recruit/landing-pages/landing-page-dialog.tsx`, conformed: the address following the title and checked on the platform, Program, Entry term, Funnel and Starting stage; no "From a brief" part until Recruit is set up (page-17 to page-21, page-60)
- [ ] T102 [US6] Port the editor, conformed: `app/(app)/platform/[tenantKey]/landing-pages/[slug]/page.tsx` and `components/recruit/landing-pages/fields-editor.tsx`: the header, Content, Form (the system question a locked row), Routing and Share tabs, the plain problems list, Save and Published rules, read-only for anyone but an admin in Admin mode, the hero image over https, the live preview (no submit, no tags), and the unsaved-changes prompt (page-22 to page-32, page-37 to page-59, page-66; FR-101, FR-102)
- [ ] T103 [US6] Write the public side: `app/(public)/layout.tsx`, `app/(public)/p/[tenantKey]/[slug]/page.tsx` with `generateMetadata`, `components/landing/landing-page-view.tsx` and `components/landing/landing-form.tsx` (ported), over `lib/recruit/public-page.ts`: per request from the platform's public read and the settings `proxy.ts` forwarded, the four states of contracts/public-side.md, the form's validation, honeypot, thank-you, errors, utm tags and click ids and the `email_consent` answer, the texts line only when the form asks for a phone or SMS consent, the footer, the phone layout, English only (pub-01 to pub-23, pub-27, pub-28, pub-33; FR-104 to FR-108)
- [ ] T104 [P] [US6] Add the sample's answers for web forms, submissions and the public read on `main`, whose forms send nothing and say so, in `lib/recruit/sample/respond.ts` (page-58, pub-35; R13)

**Checkpoint**: journeys `page` and `pub` green for their ids so far.

---

## Phase 18: User Story 18 - Run events and taster courses (Priority: P3, slice 4)

**Goal**: event pages in their own time zone, and taster courses of short lessons beside the form.

**Independent Test**: spec US18: an event in another zone, published, signed up for and closed; a
course with lessons edited, published and read on a phone (journeys `page`, `pub`, `tst`).

### Tests for User Story 18

- [ ] T105 [US18] Add page-33 to page-36 and page-67 to `e2e/journeys/page.journey.spec.ts`, pub-24 to pub-26 to `e2e/journeys/pub.journey.spec.ts`, and write `e2e/journeys/tst.journey.spec.ts` (tst-04 to tst-09, tst-11; tst-01 to tst-03 and tst-10 come with Recruit, T133), registered
- [ ] T106 [P] [US18] Unit tests first for the event and lesson rules in `lib/recruit/landing-pages.ts`: the zone, open until the deadline else the start, the display format, the lesson limits

### Implementation for User Story 18

- [ ] T107 [US18] Events in the editor (`app/(app)/platform/[tenantKey]/landing-pages/[slug]/page.tsx`) and on the public page (`components/landing/landing-page-view.tsx`): the Event switch (10:00 a week out in the chosen zone), Ends, Sign up by, Place, and a Time zone picker that keeps the event's zone when a date is edited (page-67, new), all in data-model.md Landing page.metadata; the date and time in the event's zone, and the form closed after the deadline, its sign-ups carrying data-model.md Application.event (page-33 to page-36, pub-24 to pub-26; FR-110)
- [ ] T108 [US18] Port `components/recruit/landing-pages/lessons-editor.tsx` and the lessons in `components/landing/landing-page-view.tsx`: 2 to 6 lessons in data-model.md Landing page.metadata, their limits, numbered on the public page with the first open, one edge on a 390-pixel phone, and the course remembered on its sign-ups in data-model.md Application.course (tst-04 to tst-09, tst-11; FR-111)

**Checkpoint**: journeys `page`, `pub` and `tst` green for their ids so far.

---

## Phase 19: User Story 21 - Brand the pages and measure the ads (Priority: P3, slice 4)

**Goal**: pages in the school's brand; the school's ad tags loaded only with the visitor's consent.

**Independent Test**: spec US21: every Branding field in the preview and on a published page; a
Google tag and a Meta Pixel; a bad id refused; declined and accepted tags; one lead per sign-up
(journeys `brand`, `pub`).

### Tests for User Story 21

- [ ] T109 [US21] Write `e2e/journeys/brand.journey.spec.ts` (brand-01 to brand-09) and add pub-29 to pub-32 to `e2e/journeys/pub.journey.spec.ts`, registered; the tags' requests are observed, never sent to Google or Meta from a test
- [ ] T110 [P] [US21] Unit tests first for `lib/recruit/ad-tags.ts` (the id formats, the hosts, the consent gate, one lead per new submission) and `lib/recruit/org-settings.ts` (branding fallbacks; a write that unsets with `null`)

### Implementation for User Story 21

- [ ] T111 [US21] Port `lib/recruit/org-settings.ts` and `components/recruit/settings/branding-tab.tsx`, conformed: data-model.md Recruit's settings.institutionName, Recruit's settings.logoUrl, Recruit's settings.accentColor and Recruit's settings.contactEmail, their validation and fallbacks; "of this platform" in the Settings description (brand-01 to brand-03, brand-08; FR-120)
- [ ] T112 [US21] Ad measurement: data-model.md Recruit's settings.googleTagId, Recruit's settings.googleAdsLabel and Recruit's settings.metaPixelId in the tab (brand-04 to brand-07); `components/landing/ad-tags.tsx` loading nothing until Allow in a quiet footer line, the choice kept under data-model.md "On the device" (the ad-tag choice), never for a staff session or in the preview, one lead per submission the platform filed as new, and no form answer reaching a tag (brand-09, pub-29 to pub-32; FR-121)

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

- [ ] T113 [US9] Write `e2e/journeys/home.journey.spec.ts` (home-01 to home-26, the real chat) and `e2e/journeys/cos.journey.spec.ts` (cos-01 to cos-28), registered; cos-01 to cos-13 and cos-26 to cos-28 call the tool endpoint as the platform does, with the Chief of Staff's key, so they are deterministic; the journeys run against the build behind the tunnel (R10)
- [ ] T114 [P] [US9] Unit tests first for `lib/mcp/protocol.ts`, `lib/mcp/budget.ts`, `lib/mcp/tools.ts` (each tool's inputs, refusals and platform calls over a stubbed fetch), `lib/recruit/agent-setup.ts` (the steps in order, a run resumed from the saved agent, the key held only in memory) and `lib/recruit/agent-turn.ts`

### Implementation for User Story 9

- [ ] T115 [US9] Run the setup probes in `scripts/probe.mjs` (the token, policy and agent routes from recruit's origin; the platform reaching an https tool endpoint) first and record them (R14)
- [ ] T116 [US9] Port the tool endpoint, conformed (R5; contracts/tool-endpoints.md): `lib/mcp/protocol.ts`, `lib/mcp/tools.ts` (28 tools) and a new `lib/mcp/budget.ts` as pure modules, and `app/api/mcp/[tenantKey]/route.ts`: the key forwarded as `Api-Token`, the settings and the scope read with it on every call, nothing kept between calls, the budget (300 by default), `main` refused; no tool sets data-model.md Prospect.opted_out, Prospect.email_consent, Prospect.sms_consent, Prospect.found or Prospect.conversations (FR-154); `create_prospect` refuses an email on file and a handle-only person (find-18); the reads use the platform's filters and paging (FR-153, FR-155)
- [ ] T117 [US9] Port the setup to the browser: `lib/recruit/agent-setup.ts` (from `lib/recruit/agent.ts`; reference: The agents, outreach and finding), `components/recruit/chief-of-staff/setup-card.tsx` and `components/recruit/settings/chief-of-staff-tab.tsx`: data-model.md Recruit's settings.agentId (saved at once), Recruit's settings.mcpServerId, Recruit's settings.setupCompletedAt, Recruit's settings.toolsAccess and Recruit's settings.institutionName; the https check with no configuration names; re-sync's warning; an existing agent; `main` refused; the agent made available to members (home-12 to home-17, cos-14 to cos-25; FR-152, FR-156)
- [ ] T118 [US9] Port Home and the panel, conformed: `app/(app)/platform/[tenantKey]/page.tsx`, `components/recruit/chief-of-staff/chat.tsx`, `brief.tsx`, `assistant-panel.tsx` and `lib/recruit/use-agent-permissions.ts`: the conversation, New conversation (a fresh thread in the panel too), Today and the panel remembered under data-model.md "On the device" (`recruit.home.brief`, `recruit.assistant.open`), the brief from the platform's counts with each part's own error, a refused member told so and never signed out (home-01 to home-11, home-18 to home-26; FR-150, FR-151)
- [ ] T119 [P] [US9] Add the sample's answers for Home on `main` (no agent; the brief's numbers) in `lib/recruit/sample/respond.ts` (home-18, home-23, home-24; R13)

**Checkpoint**: journeys `home` and `cos` green.

---

## Phase 21: User Story 11 - Act on what needs you (Priority: P2, slice 5)

**Goal**: everything an agent prepared, waiting for a person.

**Independent Test**: spec US11: a seeded handoff, draft, shortlist and unpublished page, seen as a
counselor and as an admin in Admin mode; a handoff closed (journey `need`).

### Tests for User Story 11

- [ ] T120 [US11] Write `e2e/journeys/need.journey.spec.ts`: need-01 to need-16, registered; the items are seeded through the platform with their markers
- [ ] T121 [P] [US11] Unit tests first for `lib/recruit/use-needs-you.ts` with `lib/recruit/needs-you-query.ts` (each kind paged by the platform; who sees what) and `components/recruit/needs-you/review.ts`

### Implementation for User Story 11

- [ ] T122 [US11] Port `app/(app)/platform/[tenantKey]/needs-you/page.tsx` and `lib/recruit/use-needs-you.ts`, conformed: four lists of data-model.md Activity.handoff, Activity.follow_up and Activity.shortlist and the unpublished pages, paged by the platform and refreshed every minute; a counselor's own items and every shortlist until the "no counselor" filter ships (spec Waiting); the spinner; each list's own error; the empty copy naming shortlists; Done on a handoff (need-01 to need-15; FR-170, FR-171)
- [ ] T123 [P] [US11] Add the sample's answers for the markers on `main` ("Nothing needs you") in `lib/recruit/sample/respond.ts` (need-16; R13)

**Checkpoint**: journey `need` green.

---

## Phase 22: User Story 12 - Reach out with a person's approval (Priority: P2, slice 5)

**Goal**: the Chief of Staff drafts who is due; a person sends, only with consent, inside quiet
hours, and never after an opt-out.

**Independent Test**: spec US12: daily outreach scheduled and run; who got a draft and why; one
email and a batch approved through the mail stand-in; a hand send; a discard; refusals inside
quiet hours and without consent (journeys `out`, `sched`, `conn`).

### Tests for User Story 12

- [ ] T124 [US12] Write `e2e/journeys/out.journey.spec.ts` (out-01 to out-37, out-39, out-40), `e2e/journeys/sched.journey.spec.ts` (sched-01 to sched-06, and sched-13 once T128 adds it) and `e2e/journeys/conn.journey.spec.ts` (conn-01 to conn-06, conn-12, conn-13), registered; the cadence tests call `list_outreach_due` through the tool endpoint over seeded prospects, and the sends go to the mail stand-in (R10)
- [ ] T125 [P] [US12] Unit tests first for `lib/recruit/outreach.ts` (the cadence), `lib/recruit/follow-ups.ts` (who may be written to, consent included), `lib/recruit/quiet-hours.ts`, `lib/recruit/outbox.ts` (the states, the claim, the rechecks) and `components/recruit/needs-you/review.ts`

### Implementation for User Story 12

- [ ] T126 [US12] Run the agent-turn probe in `scripts/probe.mjs` (a one-shot turn from recruit's origin) first and record it; while it fails, Approve and send stays hidden and says why (R4, R14; spec Waiting)
- [ ] T127 [US12] Port `lib/recruit/outreach.ts` and `lib/recruit/follow-ups.ts`, conformed: the cadence of FR-173; email consent required on data-model.md Prospect.email_consent (FR-174, FR-175); the link check catching bare domains (FR-178); the allowance of data-model.md Recruit's settings.dailyDrafts; and `list_outreach_due`, `queue_message` and `queue_event_messages` in `lib/mcp/tools.ts` on them, writing data-model.md Activity.follow_up (out-01 to out-16)
- [ ] T128 [US12] Write `lib/recruit/quiet-hours.ts`: the window of data-model.md Recruit's settings.sendWindow in the zone of Recruit's settings.timeZone, which has no default; add sched-13 to spec.md in the same change (new: with no time zone set, Approve and send, daily outreach and saved searches ask for it first) (out-39; FR-177; R11)
- [ ] T129 [US12] Port the review and send in the browser, conformed: `components/recruit/needs-you/follow-up-dialog.tsx`, `components/recruit/needs-you/approve-all-dialog.tsx` and `lib/recruit/outbox.ts`, with a new `lib/recruit/agent-turn.ts` sending through the SDK's chat transport (R4): the states and claim of data-model.md Activity.follow_up, the rechecks of consent, address and Do not contact at the press, quiet hours, Approve and send only for an admin in Admin mode, the batch's progress and stop, Open in mail app, Mark sent, Discard, Copy, the 900-character counter and the found-person line (out-17 to out-37, out-39, out-40; FR-176 to FR-178)
- [ ] T130 [US12] Port Settings → Schedule's daily outreach, conformed: `components/recruit/settings/schedule-tab.tsx` and `lib/recruit/schedule.ts`: the run at 8:00 in the school's zone (the UTC note), the platform's task list, Drafts a day on data-model.md Recruit's settings.dailyDrafts, and the time zone and window fields of Recruit's settings.timeZone and Recruit's settings.sendWindow (sched-01 to sched-06, sched-13; FR-172)
- [ ] T131 [US12] Port Settings → Connectors' mail card and the sending agent's setup to the browser, conformed: `components/recruit/settings/connectors-tab.tsx` and `lib/recruit/outbox.ts`: data-model.md Recruit's settings.outboxAgentId, Recruit's settings.mailConnector and Recruit's settings.mailingAddress; the connector taken off the Chief of Staff; recruit's own tools refused as a mail connector; every control disabled for anyone but an admin, the postal address included (conn-01 to conn-06, conn-12, conn-13)

**Checkpoint**: slice 5 done: journeys `home`, `cos`, `need`, `out`, `sched` and `conn` green for
their ids so far, the run named.

---
