# The first recruit, carried for planning

Implementation facts from iblai/recruit at `c687339` (`feat/recruit-agent`) that the plan needs, so planning does not reopen the first recruit's repository except for the texts named under "Texts carried verbatim". The spec is the source for behaviour; this file is the source for names, shapes and numbers.

## Stack, configuration and operations

**The first recruit's stack** (package `ibl-recruit` 0.1.0): Node 22 or later (the tool versions
pin 26), pnpm 12.11.2, Next.js 16.4.5, React 19.3.1, `@iblai/iblai-js` 2.59.0 (web-utils 2.18.0,
web-containers 1.59.0, data-layer 1.38.1), next-intl 4.14.9, Vitest 5, Playwright 1.64, Tauri
CLI 2.12, Tailwind 4, TypeScript 7, oxlint and oxfmt. The rebuild pins the current SDK release
exactly and re-runs every journey on an upgrade (constitution VI).

**Scripts carried**: `typecheck`, `lint` (oxlint, no warnings), `format` / `format:check` (oxfmt),
`test` (Vitest), `test:e2e` (Playwright with `e2e/playwright.config.ts`), `tauri:*` (dev and
build for desktop, iOS, Android and the Windows MSIX), `shell:smoke`, `shell:touch` (desktop,
Windows, iOS, Android), `shell:clear`, `screenshots`, `seed:demo`, `e2e:accounts`. The rebuild
adds `copy:check` and `test:coverage` (constitution VI).

**CI** in the first recruit: `ci.yml` plus Tauri workflows for Android, desktop, iOS, the Windows
MSIX, a Tauri check, the macOS DMG release and the Windows release. None runs the journeys
(constitution VI).

**Configuration** (public build values; none is a secret): the community platform key
(`NEXT_PUBLIC_MAIN_TENANT_KEY`, default `main`), recruit's address (`NEXT_PUBLIC_APP_URL`), the
API base, the platform base domain, the realtime host, a pinned agent id, and the default currency
(USD). Defaults: API `https://api.iblai.app` with `/dm`, `/lms` and `/axd`; sign-in
`https://login.<domain>`; realtime `wss://asgi.data.<domain>`; sign-in app `mentor`; scheme
`iblai-recruit`; app name `ibl.ai/recruit`; help `https://ibl.ai/support`; the OS
`https://os.ibl.ai`. The local setup file (`iblai.env`) names the domain, platform, username,
project, architecture, access and focus; its contents are never read into the spec.

## Sign-in, storage and the shell

**Session storage** (the SDK's): `tenant`; `current_tenant` (key, admin flag, org, platform name,
advertising, enterprise, paywall, monetization); `tenants`; `userData`; `axd_token` and its
expiry; `dm_token` and its expiry; `edx_jwt_token`; `redirect-to`; `visiting_tenant`; the switch
lock `ibl_tenant_switch_lock` (8 seconds). Every logout and sign-in redirect clears local storage
except `tenant`.

**Recruit's own storage**: `recruit:user-mode:<platform>` = "1" in User mode; `recruit.assistant.open`
("1" or "0"); `recruit.home.brief` ("0" hides the brief); the applications view; session storage
`house_setup_sent` (the platform key). Cookies: `sidebar_state` (7 days); `ibl_tenant_switching`
(cleared on load); the cross-app `ibl_*` cookies only where sync is on (not localhost, 127.0.0.1,
[::1] or `*.iblai.me`).

**Sign-in app addresses**: sign in `<auth>/login?app=mentor&redirect-to=<origin>[&tenant=<p>][&logout=1][&scheme=iblai-recruit]`;
switch `<auth>/login/complete?tenant=<p>&redirect-to=<origin>`; log out
`<auth>/logout?redirect-to=<origin>&tenant=<p>`; join `<auth>/join?tenant=<p>&redirect-to=<address>`.
The return is `/sso-login-complete?data=<json>[&redirect-path=/…]`, where the path must match
`^/(?![/\\])`; the native return is `/mobile-sso-login?data=<json>`. The shell rewrites
`iblai-recruit://` and `iblai-mentor://` onto recruit's address.

**The free checkout**: `<dm>/api/service/stripe/checkout/redirect/credits-free-plan/?redirect_url=<auth>/login?app=mentor&redirect-to=<recruit>&cancel_url=<same>[&email=]`,
pinned byte for byte by a unit test. Upgrade Plan: the SDK's credit balance asks
`…/stripe/pricing-page-session/` with the same return. The upgrade dialog opens on the store's
`subscription.openPricingModal`.

**The SDK's store and data layer**: the data layer is initialised (platform, LMS, legacy LMS,
storage, and sign in again on 401) before anything renders; the store holds every SDK API plus the
slices the SDK's selectors name: chat, chatInput, chatSliceShared, files, rbac, subscription,
topBanner, imagePreviews, appleRestriction, monetization.

**The CRM client**: base `<dm>/api/crm`, `Authorization: Token <dm_token>`, `app=recruit` on every
call; refusals are the local scope miss or the platform's 503 `app_scope_unavailable`; results are
kept 60 seconds after their last use.

**The admin gate**: `/platform/<p>/` followed by `admin`, `settings`, `recruit` or `scoreboard`, or
the conversation list, needs Admin mode (or the community platform). Admin mode is on for an admin
or anyone on the community platform.

**First run**: an admin's record is the user's platform metadata `onboarding.completed`; a
member's form is the platform metadata `user_onboarding_form` with its submission; flows
`?flow=admin|user` and `/onboarding/<agentId>`; the admin is sent once a session.

**Footer and badge**: the footer rows are the SDK's rules; the credit badge shows when signed in,
payments are on, the platform has a paywall or is the community one, and the user is an admin in
Admin mode or a trial user (on the community platform, holding only it, and not its admin).

**Sizes and keys**: a phone is narrower than 768 pixels; the Chief of Staff label shows from 640;
⌘K / Ctrl+K toggles the palette (a 200 ms pause, then `/search/?q=&limit=6`); ⌘B / Ctrl+B toggles
the sidebar. The shell's height is `calc(100dvh - env(safe-area-inset-top) - env(safe-area-inset-bottom))`
with the body padded by the insets and `viewport-fit=cover`; the top bar is 4rem, white, with a
`#D0E0FF` hairline; titles read "%s · ibl.ai/recruit".

**The sample's answers** (reads only): persons, organizations, pipelines and their stages, lead
sources, deals, activities, tags, search, the overview, members, web forms and their submissions.
Pages of 20 by default; default orders persons and deals newest first, organizations and tags by
name, activities by start; filters by equality, ranges, `metadata__has_key`, tags by id or name,
name contains and search on every term; search returns 5 by default; the overview covers six
months. An unknown read is a 404; any other method opens the upgrade dialog. Built once per day
per visitor (the visitor is id 9101, "you", when unknown); emails are `@example.edu`. Its inputs
are the demo data the seed script also uses (prospects, schools, tags, lifecycle, a landing page),
so the seed and the sample change together.

**The service worker**: `/sw.js`, scope `/`; it answers offline with the offline notice and a 503
for requests, takes the SET_TAURI, SET_OFFLINE, SKIP_WAITING, CLEAR_CACHE and GET_CACHE_STATUS
messages, registers after load and checks for updates hourly.

**The native shell** (Tauri 2): id `ai.ibl.recruit`, product Recruit; the window loads the
deployed recruit (`build.devUrl` and `build.frontendDist` point at its host, with no
`beforeDevCommand`); `withGlobalTauri` on; capability `default` for the main window with remote
`https://*.iblai.app/*` and localhost; the mobile deep-link scheme `iblai-recruit`; plugins
opener, deep-link and os; commands `open_external_url`, `allow_in_app_purchase` and
`get_locked_tenant`; bundles dmg, app, nsis, msi and appimage; minimums iOS 15, Android SDK 24,
macOS 10.15. Self-hosted platforms add their hosts to the shell's allowed list, and every origin,
`iblai-recruit://` included, must be an allowed sign-in return on each platform.

## Records, fields and the platform's CRM rules

**Words.** The platform's CRM API speaks sales; recruit keeps those names in code and shows
admissions words: Person → Prospect, Organization → School ("Schools & partners" as a list),
Deal → Application, Pipeline → Funnel, Stage → Stage, Lead source → Source, Owner → Counselor,
won / lost → Enrolled / Withdrawn, `lead_value` → "Est. net tuition", `expected_close_date` →
"Decision deadline", `job_title` → "Intended program".

**Enumerations.**

- Prospect stage (`lifecycle_stage`): `lead` Inquiry (the default), `qualified` Engaged,
  `opportunity` Applicant, `customer` Enrolled, `churned` Withdrawn.
- Activity type: `call` Call, `meeting` Meeting, `email` Email, `note` Note, `task` Task, `lunch`
  Visit, `deadline` Deadline. New activity defaults to Task; a timeline note is saved as done; a
  reminder sets `reminder_at` to the start.
- Application status: `open` Open, `won` Enrolled, `lost` Withdrawn.
- School type (`metadata.school_type`): `high_school`, `community_college`, `university`,
  `community_organization`, `agency`, `employer`, `other`.

**Recruitment fields**, all in each record's `metadata`, defined once and shared by the dialogs,
the record pages, the agents' tools and the landing-page mapping:

- Prospect: `graduation_year` (last year to six years ahead, 8 values), `entry_term`, `entry_type`
  (`first_year`, `transfer`, `graduate`, `international`, `continuing_ed`), `residency`
  (`in_state`, `out_of_state`, `international`), `gpa` (a 4.0 scale number), `city`, `state`,
  `country`, `parent_name`, `parent_email`, `sms_consent` (boolean).
- Application: `program`, `term` (shown as "Entry term"), `entry_type`, `financial_aid`
  (boolean), `scholarship`.
- Entry terms: the next eight of Spring, Summer and Fall, starting with Spring in January, Summer
  in February to May and Fall in June to December; the value is the label ("Fall 2027").
- Coercion: a number must be finite; a boolean accepts true, "true", "on", "yes" and 1; strings
  are trimmed; "" clears. An edit is a merge patch on the record's metadata where `null` removes.
- Other prospect metadata: `opted_out` and `opted_out_at` (Do not contact), `found` (an agent
  found them), `conversations` (chat ids). The Origin filter is `metadata__has_key=found`.
- Default application title: "<Name> — <Program> · <Term>", else "<Name> — Application".

**The admissions template.** Funnel "Admissions" / `admissions`, stale after 14 days, made as the
default; stages in order `inquiry` Inquiry 10, `engaged` Engaged 25, `applied` Applied 45,
`admitted` Admitted 65, `deposited` Deposited 90, `enrolled` Enrolled 100 (won), `withdrawn`
Withdrawn 0 (lost); sources `college_fair` College fair, `school_visit` School visit,
`campus_tour` Campus tour, `common_app` Common App, `referral` Referral, `web` Website.

**The platform's CRM rules** (production DM):

- One default funnel per platform and app; stale days default to 30 and 0 turns stale off; codes
  are slugs of 64 characters at most, funnel and source codes unique per platform and app, stage
  codes unique within their funnel.
- A stage move takes a stage id or code in the same funnel, recomputes the status from the
  stage's outcome, sets the closing time on close and clears it on reopen, and writes a "Stage
  changed" note on the application and the prospect. Enroll and withdraw take an optional stage
  code; the withdraw reason is 255 characters at most.
- Deletes: a prospect is refused while it has applications (409 naming what protects it) and its
  activities go with it; a school leaves its prospects and applications without it; an
  application takes its activities; a funnel or stage that holds applications is refused (409); a
  source leaves its applications without it.
- Merge (`POST /persons/merge/` with the primary and the duplicates) moves applications,
  activities and tags and marks the duplicates inactive. Link (`POST /persons/<id>/link-user/`).
  Invite (`POST /persons/<id>/invite/` with `is_admin`): 409 when an invitation exists; `is_admin`
  needs the platform-invitations right and is refused for API keys.
- Unique: school name, tag name (64 at most, color 7 characters), person `unique_id` (128 at
  most), each per platform and app; a person's name is 255 at most; an activity needs an
  application, a prospect or a school.
- Search: persons by name, email, program and external id; deals by title and description;
  activities by title, comment and location; schools and tags by name; sources and funnels by
  name and code.
- Ordering: persons by name, email, program, stage, created and updated; deals by title, value,
  status, deadline, closed, created and updated; activities by title, type, start, end, done,
  done time, created and updated; stages by order, name, code and probability. Persons, deals and
  activities default to newest first; schools, tags and sources to name; a tie-break on id keeps
  pages stable.
- Filters: persons by stage, counselor, school, email, active, tags, created range and metadata
  key; deals by status, funnel, stage, counselor, source, prospect, school, tags, deadline and
  created ranges and metadata key; activities by type, done, counselor, application, prospect,
  school, start range and metadata key; schools by counselor, name (contains or exact) and tags;
  tags by name.
- The board (`GET /deals/board/?pipeline=&limit=`, limit 1 to 200, default 100) takes the list
  filters and search and returns per stage its count, total, weighted total, `has_more` and
  applications. A deal carries `is_stale`, `person_name` and `organization_name`.
- Members (`GET /members/?query=`) match username or name; an email shows only to callers with the
  user-list right; any CRM list role may read them.
- The overview echoes `app`, leaves out sections the caller cannot list, counts open applications,
  value and weighted value across funnels, and stages for the default funnel (or `?pipeline=`);
  its currency is the most common one, its month and day use the platform's time zone, and its
  enrolled and withdrawn months cover six months.
- Page sizes: the platform defaults to 50 and sets no maximum; recruit shows prospects, schools
  and the applications table 50 a page, activities and tags 100.

**Recruit's scope.** Every CRM request carries `app=recruit` (persons, organizations, deals,
activities, pipelines, lead sources, tags, web forms, views). A list must hold only recruit rows,
a record must be recruit's, a search bucket only recruit rows, and the overview must echo
`recruit`; stages, submissions, tags on a record, metadata, merge, board and members carry no
app. Writes wait until the overview has echoed the scope once in the visit. The platform's own
refusal is `app_scope_unavailable`.

**Stored in the browser.** `recruit:user-mode:<platform>` = "1" while in User mode; the
applications view (Board or Table). `NEXT_PUBLIC_DEFAULT_CURRENCY` presets the currency.

**Small lists.** Withdraw reasons: Enrolled elsewhere, Cost / financial aid, Denied admission,
Incomplete application, Changed plans, Deferred a year. Currencies: USD, EUR, GBP, CAD, AUD, CHF,
JPY, INR, BRL, MXN, SGD, ZAR, plus the configured default. Tag palette: twelve colors.

## Landing pages, the public side and Recruit

**Web forms on the platform** (production DM):

- Admin routes: create, read, update and delete by slug at `/dm/api/crm/web-forms/?app=recruit`.
  A PATCH replaces fields, routing and metadata whole when sent. A DELETE keeps the persons,
  applications and notes it made. Submissions come newest first, paged, with a date window. Order
  by name, slug, created or updated; search by name and slug.
- Public read: `GET /dm/api/crm/orgs/<platform>/web-forms/<slug>/?app=recruit`, no credential,
  not throttled; it returns `app`, `slug`, `name`, `metadata`, the fields without their targets,
  `success_title` and `success_message`. Accept it only when `app` is `recruit`.
- Public submit: `POST /dm/api/crm/orgs/<platform>/web-forms/<slug>/submissions/?app=recruit`,
  JSON up to 64 KB: `{answers, utm, page_url, website}`. Answers: 201 `{created, submission_id}`;
  400 `{issues: {<key> or non_field_errors: [message]}}`; 404; 413; 415; 429. Throttled per
  network at 20 a minute by default.
- Answer rules: unknown keys are dropped; an email is 254 characters at most and lowercased; a
  number is a float (whole numbers become integers); a date is ISO; a checkbox is a boolean (a
  required one must be checked); a choice must be one of the options; a phone is 64 at most; text
  2,000 at most; a name or an email is required.
- Filing: one lock per form; identical answers within ten minutes return the first submission
  with `created: false`; the person is found by email (case aside, active or linked to a user) and
  only their empty details are filled; a new person gets a name (full name, else first and last,
  else the email), the owner (only if still an active member), the routing's stage and the form;
  the application goes to the funnel by code, else the default, and the stage by code, else the
  first open one (no open stage, no application); its source is looked up, never made; its title
  takes `{name}`, `{form}` and `{<metadata key>}`; tags go on the person and the application; the
  note "Submitted “<name>”" lists the answers and "Page: <address>".
- Tracking: utm keys `utm_[a-z0-9_]{1,32}`, the first eight, values of 1 to 200 characters; the
  page address 500 characters at most, http or https.
- Form limits: a key `^[a-z][a-z0-9_]{0,63}$`, unique; label and placeholder 200, help 500;
  options 100 of 200 at most, unique, dropdowns only; up to five targets a question, unique across
  the form; fixed targets need string types and the email target the email type; 50 questions;
  page copy 64 KB; a slug `^[a-z0-9]+(?:-[a-z0-9]+)*$` of 64 at most, unique per platform and
  app; 20 tags of 64, unique case aside; application metadata 20 keys of 200; an application needs
  a funnel with an open stage; a new source code makes a Source and needs the Pipelines right.

**Where answers land.** Full name, first name, last name, email and phone fill the prospect's own
fields; School the school's name; Program the prospect's program and the application's program;
Entry term the prospect's and the application's term; Message the application's description;
Entry type both records; Graduation year, Residency, City, State / region, Country, Parent /
guardian name, Parent email and SMS consent the prospect's metadata; "Keep as extra field" the
prospect's metadata under the question's key. The application's title is
`{name} — {program} · {term}` (each part only when known), else `{name} — Application`; its
metadata carries the program, term, `event=<slug>` and `course=<slug>`. The page copy lives in the
form's metadata: headline, subheadline, body, highlights, heroImageUrl, ctaLabel, program, term,
event, course.

**Addresses.** NFKD, accents stripped, lowercase, other characters made "-", ends trimmed, 60 at
most. A question key is that slug with "_" and leading non-letters dropped, else `question`.

**Events and courses.** An event is stored as exact instants with an IANA zone; it is open until
its sign-up deadline, else its start; shown in its zone as "Weekday, Month D · h:mm – h:mm". The
default start is 10:00 a week ahead. A course has 2 to 6 lessons: a title of 120, up to four
paragraphs of 600, a question of 200.

**Ad tags.** Ids: Google `^(G|AW|GT)-[A-Z0-9]{4,20}$`; an Ads label `^[A-Za-z0-9_-]{4,40}$`, sent
only with an AW- tag as `AW-…/label`; Meta `^\d{5,20}$`. A page view goes through `gtag config`
and `fbq PageView`; a sign-up sends `generate_lead`, a `conversion` with the Ads label, and `Lead`.
Nothing loads when a staff session is stored in that browser. Click ids gclid, gbraid, wbraid and
fbclid become `utm_<id>`, placed first and dropped over 200 characters; then the utm tags from the
address, keys lowercased, values cut to 200, eight in all. Hosts: Google connect
`*.googletagmanager.com`, `*.google-analytics.com`, `*.google.com`, `*.g.doubleclick.net`,
`pagead2.googlesyndication.com` and frame `www.googletagmanager.com`; an AW- tag adds connect
`www.googleadservices.com` and `ad.doubleclick.net` and frame `td.doubleclick.net`; Meta connect
`www.facebook.com`. The platform's media bucket (`https://iblai-app-dm-media.s3.amazonaws.com`)
stays allowed for chat and Sources uploads.

**Snippets.** The page embed:
`<iframe src="<link>" title="<title>" style="width:100%;min-height:900px;border:0" loading="lazy"></iframe>`.
The launcher: `<script src="<recruit>/embed.js" data-platform="<platform>" async></script>`, with
an optional `data-label` ("Ask admissions") and `data-color` (#0058cc); its panel loads
`/chat/<platform>?embed=true`. Allowed sites are exact origins (no path or trailing slash), https
or localhost, de-duplicated, 20 at most.

**Recruit's settings and branding** live beside the others under `apps.recruit`:
`studentAgentId`, `studentMcpServerId`, `studentSetupCompletedAt`, `studentVoice`,
`websiteOrigins`, `counselors` (lowercased program → member id), `handoffCounselorId`,
`institutionName`, `logoUrl`, `accentColor`, `contactEmail`, `googleTagId`, `googleAdsLabel`,
`metaPixelId`. The platform's metadata read is open to anyone; a write deep-merges objects,
replaces arrays, and unsets a key only with `null`, so removing a nested entry means writing it
as `null`. Branding falls back: name to the institution name, the platform's name or key; logo to
the platform's logo; accent to #0058cc; email to the platform's support email.

**Recruit's tool endpoint.** MCP (2025-06-18, also 2025-03-26 and 2024-11-05), stateless JSON;
server "iblai-recruit-public" / "ibl.ai/recruit public tools". GET 405, DELETE 204, ten messages
a request at most, notifications 202. Each call first checks the key with
`GET /dm/api/crm/pipelines/?page_size=1&app=recruit`. Arguments: a name of 80 at most without
`< > @ / :`; an email of 254; a phone `[0-9+() .-]{7,32}`; a conversation id `[A-Za-z0-9-]{8,64}`;
an event slug of 64; a program of 120; a reason of 200; a summary of 1,000 (inquiry) or 1,500
(handoff). list_events returns 20 at most; book_visit needs the event, first and last name and
email; save_inquiry needs an email and a summary, and `email_ok: false` is an opt-out;
request_counselor needs an email, a reason and a summary. Notes are signed "Recruit (AI)"; a visit
is the activity type `lunch`; records carry `booking`, `inquiry`, `handoff` and `follow_up`
markers with their conversation; a person keeps 20 conversations at most.

**Recruit's setup.** The key `recruit-student-tools` under the policy "CRM User": delete the old
one (no trailing slash on the address), mint with that policy, verify with an `Api-Token` read of
funnels, and refuse when keys cannot be limited by role (never an owner key). The agent comes from
template `ai-mentor`; every run puts back anonymous access, visibility to anyone, no Explore
listing, safety on, and virtual machine, memory and sub-agents off; creation alone sets the safety
prompt and response, the suggested-prompt starters and the proactive greeting. Its tool server is
`<recruit>/api/mcp/<platform>/recruit` (Streamable HTTP, token auth, platform scope); its
connection holds the key as Bearer; its tools are `mcp` and that server.

**Texts carried verbatim** from iblai/recruit@c687339: Recruit's instructions, greeting, guardrail
and starters (`lib/recruit/agent.ts`), the drafting prompts and their limits (title 120, headline
120, subheadline 400, highlights six of 160, term 60, button 40, place 200;
`lib/recruit/draft-page.ts`), the chat page's context for Recruit (`app/(embed)/chat/[tenantKey]/page.tsx`),
the outreach and finding prompts (`lib/recruit/schedule.ts`), and the outbox's prompt
(`lib/recruit/outbox.ts`). Each chat turn also carries the conversation, where it runs
(`landing-page`, `site-widget` or `chat-page`) and the page.

## The agents, outreach and finding

**Recruit's settings on the platform** live in the platform's metadata under `apps.recruit`, read
then merged and written back, where `null` unsets a key: `agentId`, `mcpServerId`,
`setupCompletedAt`, `toolsAccess` (`crm-user` or `owner`), `outboxAgentId`, `mailConnector`
(`id`, `name`), `mailingAddress`, `foundBasis`, `dailyDrafts`, `institutionName`,
`websiteOrigins`, `counselors` (program → member id), `handoffCounselorId`, `studentAgentId`. The
rebuild adds the school's time zone and sending window.

**Chief of Staff setup, as the admin, in order.**

0. Read the platform's metadata.
1. Reuse `apps.recruit.agentId` if its settings answer (a 404 makes a new one); otherwise create
   the agent from template `ai-mentor` named "Chief of Staff" with its display name, description
   and system prompt, and save `agentId` at once.
2. Put the system prompt and the description (errors on the description are ignored).
3. With an https tool endpoint only: find the server by its address (`<tool endpoint>/api/mcp/<platform>`)
   or known id, fix its address if it moved, else create it: name "ibl.ai/recruit tools",
   transport `streamable_http`, auth `token`, scope `platform`, enabled, not featured, raw output.
4. Mint `recruit-tools`: delete any old token of that name (404 is fine); find the policy named
   exactly "CRM User"; create the token with that policy; probe
   `GET /dm/api/crm/pipelines/?page_size=1&app=recruit` with it; on 401, 403 or no policy, mint an
   owner token instead. Put it in the platform-scoped connection (Bearer, active), updating the old
   connection or creating one.
5. Read the agent's settings, merge `tool_slugs` with `mcp` (not `mcp-tool`) and `mcp_servers`
   with the server, and write them with tools allowed.
6. Add the missing suggested prompts in category "Recruitment" (retry without the category when
   the platform refuses it). Best effort.
7. Save `agentId`, `mcpServerId`, `toolsAccess`, `setupCompletedAt` and `institutionName`.

The rebuild runs these steps in the browser; the tool endpoint's address comes from the build's
configuration. Probe that the platform accepts the `Api-Token` header from recruit's origin.

**The sending agent ("Recruit Outbox").** Template `ai-mentor`; not anonymous; visible to the
platform's admins only; no explore listing, virtual machine, memory, sub-agents or starter
prompts; tools `mcp` plus the one mail connector. A send asks: "Send this one email now with your
mail tool, exactly as given." followed by the email as JSON, and reads the last flat JSON with
`sent` counts in the answer. A draft's states: open; `approved` (by, at; a claim held three
minutes); `sent` (at, via; done); `failed` (at, detail; the claim dropped, retryable); `unknown`
(at, detail; the claim kept); sent by hand (at, by; done); `discarded` (at, by; kept as a done
note "Not sent: …"). Subject 200 characters at most, body 4,000.

**Tool endpoint protocol.** MCP over Streamable HTTP (JSON mode), server info `iblai-recruit`.
The platform presents `Authorization: Bearer <key>`; every platform call forwards it as
`Api-Token <key>`. No bearer → 401; more than ten messages → 400; GET → 405; DELETE → 204.
Arguments are checked for required fields, types, enums, maximum length and patterns. Errors the
model sees carry the platform's body, never a stack or a token. The Chief of Staff's endpoint is
`/api/mcp/<platform>`; Recruit's is `/api/mcp/<platform>/recruit`.

**Cadence.** Reminder 3 days before an event; 7 days between messages; 50 at most a list; steps
more than 30 days overdue are skipped. Steps by stage (days in the stage): inquiry course 2, event
9, check-in 23; engaged event 3, check-in 14; applied check-in 5, event 19; admitted welcome 2,
check-in 9, check-in 23; deposited check-in 10, check-in 40; any other stage a check-in at the
funnel's stale days, else 14. A step is due from its day to 30 days after; its key is
`<stage>:<what>:<days>`, stamped only by code on an email nudge. The daily allowance (1 to 500,
default 50) counts the drafts made in 24 hours whose author ends in " (AI)".

**Drafts and handoffs on the platform.** A handoff is an open task with `metadata.handoff`
(reason, conversation). A draft is an activity with `metadata.follow_up` (channel `email`, `text`
or `dm`; kind `confirmation`, `reminder`, `nudge` or `reply`; by; event; step). Needs you asks the
platform with `metadata__has_key`, refreshed every 60 seconds.

**Shortlists.** Limits: 50 a shortlist, 5 waiting, 200 a day, 14 days unreviewed, 90 days for a
passed-over handle, 900 characters for a direct message. They hang off the school record
"Students found on social channels" as open tasks with `metadata.shortlist` (criteria, source,
basis, at, proposed, people, kept, reviewed, expired); `passed` holds `platform:handle` only. A
kept person has `unique_id` `platform:handle` and `metadata.found` (platform, handle, profile_url,
said, post_url, bio, criteria, source, basis, at, profile), stage Inquiry and no email.

**Channels.** Handles: Instagram `[a-z0-9._]{1,30}`, Reddit `[a-z0-9_-]{3,20}`, X `[a-z0-9_]{1,15}`,
YouTube Unicode 3 to 30. Direct messages on all but YouTube. The limited Apify connector is
`https://mcp.apify.com?tools=` with `apify/instagram-scraper`, `apify/instagram-hashtag-scraper`,
`trudax/reddit-scraper-lite`, `apidojo/tweet-scraper`, `apidojo/twitter-user-scraper`,
`streamers/youtube-scraper` and `streamers/youtube-comments-scraper`; the X scrapers need a paid
Apify plan. A connector is "pinned" when its address names only those; its key is "ignored" when
it is stored per person rather than for the platform.

**Enrichment.** Bio 300 characters; website https without a query, 200; city and state 80; school
and program 120; class year 19xx or 20xx; interests five of 40; up to three posts of 500 with
their link on that channel. Stored at `found.profile` with its time. Scraper calls: Instagram by
direct URL with details; Reddit by start URL, 25 items; X by the handle five times (the billing
minimum), 5 items; YouTube by start URL, 1 result.

**Scheduled runs** (the platform's agent tasks; crontabs run in UTC): `{mentor, title, prompt,
task: {name, crontab, enabled, one_off, start_time}}`. Daily outreach: title and name "Daily
outreach", 8:00 in the school's time zone. A saved search: "Find students: <program> · <area>[ ·
<year>]", its name the title cut to 170 characters plus a timestamp (task names must be unique),
every day or every Monday at 7:00. Run now: a one-off every-minute task titled "… (now)" that the
platform switches off after one run.

**The scoreboard.** Stage moves come from the notes titled "Stage changed" with "A → B" in their
text, matched by stage name, the latest 100 per window; the codes it counts are `applied` and
`deposited`; windows are the last 30 days and the same days a year earlier; where students are
talking covers 90 days.

**Lines recruit adds.** To a social-channel student: "This is the admissions team at
<institution>. We saw your public post on <channel>. If you would rather not hear from us, say so
and we will not message you again." To a published contact: "This message is from
<institution>. We found your address through <source, links shown as their host>. If you would
rather not hear from us, reply to say so and we will not write to you again." followed by the
postal address.

**The CRM app's copy.** Written with no `app` (the CRM app's own records): the person (name,
`unique_id` `<platform>:<handle>`, program, Inquiry, the found record with their words, basis and
criteria), the tag "Found on <channel>" (made grey when missing) attached, a once-only note
"Found on <channel> by Recruit: “<words>” <profile>", and "Do not contact" when they opt out,
never removed. It refuses any row whose `app` is not blank. Staff write it with their session; a
chat opt-out by a kept student writes it with Recruit's `recruit-student-tools` key.

**Unit tests to carry**: mcp, tools-key, outreach, outbox, crm-app, found, found-tools,
follow-ups, connectors, needs-you, scoreboard, admin-agent, prospect-routes, agent-permissions.
