## Phase 23: User Story 10 - Answer students with Recruit (Priority: P2, slice 6)

**Goal**: the agent students talk to, in public, honest about being an AI, acting only through its
four tools, set up and tuned by admins.

**Independent Test**: spec US10: set up Recruit on a platform that limits keys by role, upload a
document, list a site; signed out, ask, sign up, opt out and ask for a counselor; find each result;
an unlisted site refused (journeys `chat`, `rec`, `page`, `tst`).

### Tests for User Story 10

- [ ] T132 [US10] Write `e2e/journeys/chat.journey.spec.ts` (chat-01 to chat-23, signed out) and `e2e/journeys/rec.journey.spec.ts` (rec-01 to rec-38, no rec-12 or rec-22), registered; rec-01 to rec-16 call Recruit's tool endpoint as the platform does, with Recruit's key
- [ ] T133 [US10] Add page-61 to page-65 to `e2e/journeys/page.journey.spec.ts` and tst-01 to tst-03 and tst-10 to `e2e/journeys/tst.journey.spec.ts`, registered
- [ ] T134 [P] [US10] Unit tests first for `lib/mcp/student-tools.ts` (each tool's arguments, limits and refusals over a stubbed fetch), Recruit's path through `lib/recruit/agent-setup.ts`, and `lib/recruit/draft-page.ts`

### Implementation for User Story 10

- [ ] T135 [US10] Run the probes for Recruit in `scripts/probe.mjs` (keys limited by role, an agent turn from recruit's origin) first and record them (R14)
- [ ] T136 [US10] Port Recruit's tool endpoint, conformed: `app/api/mcp/[tenantKey]/recruit/route.ts` and `lib/mcp/student-tools.ts` (contracts/tool-endpoints.md): the key, settings and scope on every call, the budget, `main` refused, no in-memory write limit (spec Waiting); `book_visit` filing as the page's form would (FR-133); the visit and the inquiry written with data-model.md Activity.booking and Activity.inquiry; data-model.md Prospect.email_consent set only where empty; the opt-out marking the CRM app's copy through `lib/recruit/crm-app.ts`; handoffs routed by data-model.md Recruit's settings.counselors and Recruit's settings.handoffCounselorId, one open per person; the argument limits and failures (rec-01 to rec-11, rec-13 to rec-16; FR-132)
- [ ] T137 [US10] Port Recruit's setup to the browser through `lib/recruit/agent-setup.ts` (reference: Recruit's setup): data-model.md Recruit's settings.studentAgentId, Recruit's settings.studentMcpServerId, Recruit's settings.studentSetupCompletedAt and Recruit's settings.studentVoice; refused without role-limited keys and on `main`; every step's outcome in the setup log, failures included; Run setup again; a voice save keeping the institution's name (rec-17 to rec-21, rec-23 to rec-25, rec-28, rec-37, rec-38; FR-130, FR-135)
- [ ] T138 [US10] Port `app/(app)/platform/[tenantKey]/recruit/page.tsx` and `components/recruit/agent-frame.tsx`, conformed: the nine tabs, the SDK's tabs as shipped with a failed grant read shown, Website (the chat page, data-model.md Recruit's settings.websiteOrigins, the launcher's line), Handoffs (a removed program written as `null` to data-model.md Recruit's settings.counselors), Channels, the spinner (rec-26, rec-27, rec-29 to rec-36; FR-134, FR-136)
- [ ] T139 [US10] Port the public chat: `app/(embed)/chat/[tenantKey]/page.tsx` (a server component with `generateMetadata`, noindex), `components/chat/public-chat.tsx` and `public/embed.js`: the AI notice, the greeting and starters, no staff session, every extra feature off, the page's context, no band inside a page, each turn's metadata, the page's own words in English, the launcher, and the frame rule from `proxy.ts` (chat-01 to chat-23; FR-131, FR-134)
- [ ] T140 [US10] Port drafting to the browser: `lib/recruit/draft-page.ts` asking Recruit through `lib/recruit/agent-turn.ts`; "From a brief" in the New dialog, saved with the dialog's funnel, stage, program and term (page-61 to page-65; FR-114); "Draft the course" (tst-01 to tst-03); Recruit answering from a lesson (tst-10)
- [ ] T141 [P] [US10] Add the sample's answers for Recruit's page and settings on `main` in `lib/recruit/sample/respond.ts` (rec-38; R13)

**Checkpoint**: journeys `chat` and `rec` green, and `page` and `tst` whole.

---

## Phase 24: User Story 19 - Read every conversation and the scoreboard (Priority: P3, slice 6)

**Goal**: what Recruit said and did, and the numbers the platform records.

**Independent Test**: spec US19: Conversations and a transcript from the list, a handoff and a
prospect; each tile against the platform's records (journeys `conv`, `score`).

### Tests for User Story 19

- [ ] T142 [US19] Write `e2e/journeys/conv.journey.spec.ts` (conv-01 to conv-09) and `e2e/journeys/score.journey.spec.ts` (score-01 to score-09), registered
- [ ] T143 [P] [US19] Unit tests first for `lib/recruit/scoreboard.ts`: stage moves from "Stage changed" notes, the windows, office hours in the school's zone, "Not recorded" against an error

### Implementation for User Story 19

- [ ] T144 [US19] Port `app/(app)/platform/[tenantKey]/conversations/page.tsx` and `.../conversations/[sessionId]/page.tsx`, conformed: Recruit's chats for admins in Admin mode, a transcript with its sources and actions and its time in English, the failure copy, a member's way back to Home, `main` over the sample (conv-01 to conv-09; FR-210)
- [ ] T145 [US19] Port `app/(app)/platform/[tenantKey]/scoreboard/page.tsx` and `lib/recruit/scoreboard.ts`, conformed: the eight tiles, office hours in the zone of data-model.md Recruit's settings.timeZone, a failed read shown as an error, "Where students are talking" (score-01 to score-09; FR-211)
- [ ] T146 [P] [US19] Add the sample's answers for Conversations, a transcript and the scoreboard's reads in `lib/recruit/sample/respond.ts` (conv-04, conv-09, score-09; R13)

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

- [ ] T147 [US17] Write `e2e/journeys/find.journey.spec.ts` (find-01 to find-29) and `e2e/journeys/enr.journey.spec.ts` (enr-01 to enr-11), and add sched-07 to sched-12 to `e2e/journeys/sched.journey.spec.ts` and conn-07 to conn-11 to `e2e/journeys/conn.journey.spec.ts`, registered; the searches read the Apify stand-in (T014), and the shortlist tools are called through the tool endpoint
- [ ] T148 [P] [US17] Unit tests first for `lib/recruit/found.ts` (handles, limits, expiry, the added lines), `lib/recruit/connectors.ts` (pinned, a key kept per person), `lib/recruit/crm-app.ts` (the keep path) and the saved searches in `lib/recruit/schedule.ts`

### Implementation for User Story 17

- [ ] T149 [US17] Port `lib/recruit/found.ts` and the tools `shortlist_found_students` and `add_found_prospects` in `lib/mcp/tools.ts`, conformed: off without data-model.md Recruit's settings.foundBasis; the limits and expiry of data-model.md Activity.shortlist (FR-191); the published contact's email lines and postal address (FR-195); the first message's line, its channel and its length (FR-197) (find-01 to find-07, find-15 to find-18, find-26 to find-29)
- [ ] T150 [US17] Port `components/recruit/needs-you/shortlist-dialog.tsx` to the browser, conformed: Add selected making Inquiry prospects with data-model.md Prospect.found and Prospect.unique_id (`<platform>:<handle>`) and the tag "Found on <channel>", their CRM-app copy through `lib/recruit/crm-app.ts` (FR-196), Discard all, the failures, and a student kept again whose copy carries Do not contact (find-08 to find-14, find-19 to find-25; FR-192)
- [ ] T151 [US17] Port enrichment to the browser: `components/recruit/found-card.tsx` with a new `lib/recruit/enrich.ts` (one Chief of Staff turn through `lib/recruit/agent-turn.ts`) and the tool `enrich_found_prospect`: the profile in data-model.md Prospect.found, its limits, the timeline note, and the refusals (enr-01 to enr-11; FR-193)
- [ ] T152 [US17] Port `components/recruit/settings/saved-searches.tsx` with `lib/recruit/schedule.ts`: program, area, class year, how often, channels and where to look, Run now and Delete, every day or every Monday at 7:00 in the school's zone (sched-07 to sched-12; FR-194)
- [ ] T153 [US17] Port Connectors' finding card in `components/recruit/settings/connectors-tab.tsx` and `lib/recruit/connectors.ts`: data-model.md Recruit's settings.foundBasis (empty turns finding off), the limited Apify address to copy (reference: Channels), the warnings for an unlimited connector and a per-person key, Share the key, and the status read's failure shown (conn-07 to conn-11; FR-190)

**Checkpoint**: slice 7 done: journeys `find`, `enr`, `sched` and `conn` whole and green, the run
named.

---
