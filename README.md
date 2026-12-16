<div align="center">

<a href="https://ibl.ai"><img src="https://ibl.ai/images/iblai-logo.png" alt="ibl.ai" width="300"></a>

# ibl.ai/recruit

**The open-source recruitment CRM for universities and schools — run by a Chief of Staff agent.**

One agent your whole admissions team talks to, and one that answers prospective students at any hour. Prospects, schools, applications, activities and tags in the shape of a modern CRM. Landing pages that turn a QR code at a college fair into a prospect in your funnel. Built on the [ibl.ai](https://ibl.ai) platform with [iblai/vibe](https://github.com/iblai/vibe).

[![Join](https://img.shields.io/badge/Join-blue)](https://ibl.ai/join)
[![About](https://img.shields.io/badge/About-ibl.ai-blue)](https://ibl.ai)
[![Docs](https://img.shields.io/badge/Docs-ibl.ai%2Fdocs-green)](https://ibl.ai/docs)
[![License: MIT](https://img.shields.io/badge/License-MIT-yellow)](LICENSE)
[![SOC 2 Type II](https://img.shields.io/badge/SOC_2-Type_II-blue)](https://ibl.ai)
[![Built with iblai/vibe](https://img.shields.io/badge/Built_with-iblai%2Fvibe-CC785C)](https://github.com/iblai/vibe)
[![Next.js](https://img.shields.io/badge/Next.js-16-000000?logo=nextdotjs&logoColor=white)](https://nextjs.org)
[![Tauri](https://img.shields.io/badge/Tauri-2-FFC131?logo=tauri&logoColor=white)](https://tauri.app)

<br>

### ⬇️ Get ibl.ai/recruit

<img src="https://img.shields.io/badge/Web-recruit.iblai.me_(coming_soon)-2563eb?style=for-the-badge&logo=googlechrome&logoColor=white" alt="Web — recruit.iblai.me, coming soon" height="42">
&nbsp;
<img src="https://img.shields.io/badge/macOS-(coming_soon)-000000?style=for-the-badge&logo=apple&logoColor=white" alt="macOS — coming soon" height="42">
&nbsp;
<img src="https://img.shields.io/badge/Windows-(coming_soon)-0078D4?style=for-the-badge&logo=windows&logoColor=white" alt="Windows — coming soon" height="42">

<a href="#every-platform-one-codebase"><img src="https://img.shields.io/badge/iOS-App_Store_(coming_soon)-000000?style=for-the-badge&logo=apple&logoColor=white" alt="iOS — coming soon" height="42"></a>
&nbsp;
<a href="#every-platform-one-codebase"><img src="https://img.shields.io/badge/Android-Google_Play_(coming_soon)-3DDC84?style=for-the-badge&logo=android&logoColor=white" alt="Android — coming soon" height="42"></a>

<sub>Hosted web app and published builds coming soon · today: [run it locally](#quick-start) or [deploy it yourself](#deployment) · [how builds are made](#every-platform-one-codebase)</sub>

<br>

[Working from the spec](#working-from-the-spec) · [Why ibl.ai/recruit](#why-iblairecruit) · [Every platform](#every-platform-one-codebase) · [Features](#features) · [Case studies](#case-studies) · [Quick Start](#quick-start) · [Deployment](#deployment) · [Architecture](#architecture)

</div>

---

<div align="center">

**SOC 2 Type II** &nbsp;·&nbsp; Universities, enterprises, and governments run on ibl.ai — [read the case studies →](https://ibl.ai/case-studies)

</div>

---

## Working from the spec

The spec decides what recruit does, and the code follows it. Every change starts there.

### Read in this order

|     | Document                                                                                                                                  | What it holds                                                                                                                               |
| --- | ----------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | [`.specify/memory/constitution.md`](.specify/memory/constitution.md)                                                                      | The seven principles every change keeps. It wins over everything below.                                                                     |
| 2   | [`specs/001-bootstrap-recruit/spec.md`](specs/001-bootstrap-recruit/spec.md)                                                              | The rebuild of the first recruit: every route and journey, the roadmap, the changes from the first recruit, and what waits on the platform. |
| 3   | [`002-platform-switch-and-credits`](specs/002-platform-switch-and-credits/spec.md) · [`003-admit-to-sis`](specs/003-admit-to-sis/spec.md) | Switching platforms and running out of credits; inviting enrolled students into the SIS. Each names the checkpoints of 001 it changes.      |
| 4   | Each feature's `plan.md` · `research.md` · `data-model.md` · `contracts/`                                                                 | How and what: the stack, the decisions behind it, and what is read, written and tested.                                                     |
| 5   | `tasks.md` · `quickstart.md`                                                                                                              | The work, in order, and how a slice is proven end to end.                                                                                   |

### Rules

|                                      |                                                                                                                                                                                                                                                                          |
| ------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| 🧭 **A checkpoint is a requirement** | Every acceptance scenario ends with its checkpoint ID (`pro-19`), which heads its one test, titled `"pro-19: …"`, and is registered in [`e2e/coverage.json`](e2e/coverage.json). "changed" marks behaviour that differs from the first recruit's; "new", what it lacked. |
| ✏️ **Spec before code**              | Every feature goes through Spec Kit: `/speckit-specify`, `/speckit-clarify`, `/speckit-plan`, `/speckit-tasks`, `/speckit-implement`. A later feature lists the checkpoints of 001 it changes.                                                                           |
| 🧱 **Gaps wait on the platform**     | What the platform can't do yet stays out of the app, under "Waiting on the Platform and the SDK" in the feature's spec; a workaround for an SDK defect is listed there too, and goes when the SDK's fix ships.                                                           |
| 📜 **The constitution wins**         | It supersedes any other practice in this repo: every `/speckit-plan` passes its Constitution Check, and it changes only through `/speckit-constitution`, with the maintainer's approval.                                                                                 |

### Enforced by

| Check                    | What it holds every change to                                                                                                                                                                                                                                                                                                                                                                 |
| ------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `pnpm e2e:coverage`      | Every scenario cites a checkpoint, no ID twice; each registered ID heads exactly one test in its journey; each journey's routes are in the route inventory. `--complete`, for a release, also wants every checkpoint registered and the journeys' pages reaching 95% of the app's lines.                                                                                                      |
| CI and the pre-push hook | [`ci.yml`](.github/workflows/ci.yml) and [`.husky/pre-push`](.husky/pre-push) run typecheck, lint, format, `pnpm copy:check` (one English catalog: no missing key, "tenant", "organization" or ASCII apostrophe), `pnpm test:coverage` (95% of lines on every file under `lib/` but its hooks), the journey registry and the build; a pull request may not lose checkpoints against its base. |
| Review                   | Checks the change against the constitution and ends with a verdict.                                                                                                                                                                                                                                                                                                                           |

---

## Why ibl.ai/recruit

|                                  |                                                                                                                                                                                                                                                                    |
| -------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| 🧭 **An agent, not a dashboard** | Home is a conversation. The **Chief of Staff** knows every prospect, school and application, gives today's brief, logs the calls, moves the applications and drafts the outreach and the landing pages — through tools, against the same records the screens show. |
| 💬 **One for students, too**     | **Recruit** answers prospective students and families on the landing pages, at `/chat/<platform>` and on the school's own site: it says it is an AI, answers from the school's documents, signs people up for events and hands them to a counselor.                |
| 🗂️ **A real CRM underneath**     | A modern CRM's information architecture — objects in a sidebar, table and kanban views, record pages with a timeline — on the ibl.ai CRM API, in admissions vocabulary: prospects, schools, applications in funnels, counselors.                                   |
| 🌐 **Prospect-facing pages**     | Publish "Request information", event or taster-course pages at `/p/<platform>/<slug>`: server-rendered, with their own link preview, no sign-in. Every submission lands as a prospect — with an application in the funnel, tags and a note.                        |
| ✋ **Staff stay in charge**      | Nothing an agent drafts goes out until a person approves it. Outreach goes only to people who opted in, within the school's quiet hours, and stops at an opt-out; no agent decides an admission.                                                                   |
| 🔓 **Your code, your data**      | MIT-licensed and self-hostable. Records live in your ibl.ai platform, in the CRM under recruit's own app scope — no second database. SSO, roles, notifications, memory, analytics and billing come from the platform.                                              |
| 📱 **Everywhere**                | One codebase ships as web, macOS, Windows, Linux, iOS and Android (Tauri 2 shells), exactly like [iblai/os](https://github.com/iblai/os) and [iblai/crm](https://github.com/iblai/crm).                                                                            |

---

## Every platform, one codebase

ibl.ai/recruit meets your admissions team wherever they are — the same product, native everywhere.

<div align="center">

| Platform    |     | Status                                                                                                                                                                                                                          |
| ----------- | --- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Web**     | 🌐  | Hosted app coming soon — today, [run it locally](#quick-start) or [deploy it yourself](#deployment); a browser that installs web apps installs it as one                                                                        |
| **macOS**   | 🍎  | Native app (universal .dmg, Intel + Apple Silicon) — built by the [release workflow](.github/workflows/tauri-release-macos-dmg.yml); downloads coming soon                                                                      |
| **Windows** | 🪟  | Native app (x64 + ARM64 installer) — built by the [release workflow](.github/workflows/tauri-release-windows.yml), an MSIX bundle by the [MSIX workflow](.github/workflows/tauri-build-windows-msix.yml); downloads coming soon |
| **Linux**   | 🐧  | Native app (AppImage) — built by the [desktop build workflow](.github/workflows/tauri-build-desktop.yml); downloads coming soon                                                                                                 |
| **iOS**     | 📱  | Native app — built by the [iOS workflow](.github/workflows/tauri-build-ios.yml); App Store listing coming soon                                                                                                                  |
| **Android** | 🤖  | Native app — built by the [Android workflow](.github/workflows/tauri-build-android.yml); Google Play listing coming soon                                                                                                        |

</div>

The native apps are [Tauri 2](https://tauri.app) WebView shells around the deployed app (`src-tauri/`): they load the host [`src-tauri/tauri.conf.json`](src-tauri/tauri.conf.json) names (`https://recruit.iblai.me`) and work once it is live — or point them at your own deployment ([below](#every-surface-on-your-own-backend)). They are built the same way [iblai/os](https://github.com/iblai/os) and [iblai/crm](https://github.com/iblai/crm) ship. Google and Apple sign-in go through the system's sign-in session or browser and return via the `iblai-recruit://` deep link, and a build can be locked to one platform ([build-time flags](#build-time-flags-native-apps)). An `app-v*` tag runs the macOS and Windows release workflows; the other build workflows run by hand.

---

## Features

<table>
<tr>
<td width="50%" valign="top">

**🧭 The Chief of Staff**

- **One agent for the whole team** — an ordinary ibl.ai agent (prompts, LLM, memory, guardrails and analytics tuned in the Agentic OS) with recruit's tool endpoint: what it looks up and changes is what the screens show
- **Today's brief** — open applications by stage, due today and overdue, inquiries in the last seven days, stale applications, deadlines
- **Tools, not tabs** — search, create and update prospects, schools and applications; log activities, complete tasks, tag records; draft messages and landing pages that wait for a person
- **One-press setup** — an admin opens _Settings → Chief of Staff_: the agent, its tool endpoint and its scoped key are created for the platform

**💬 Recruit & outreach**

- **Recruit** — answers prospective students and families on every landing page, at `/chat/<platform>` and on the school's own site, with no sign-in; it says it is an AI, answers from the school's documents, books events and hands over to a counselor
- **Needs you** — shortlists, handoffs, messages to send and pages to approve; nothing an agent drafts goes out until a person approves it, and messages go only to people who opted in, within the school's quiet hours, never after an opt-out
- **Finding students** — public posts on Instagram, Reddit, X and YouTube, as a shortlist a person picks from; off until an admin writes why the school may contact people it finds

**👥 Prospects & schools**

- **Prospects** — students, families and school contacts with lifecycle stage, counselor, contact details and the recruitment fields the API has no column for (graduation year, entry term, entry type, residency, GPA, parent contact, email and SMS consent)
- **Schools & partners** — high schools, colleges, universities, community organizations, agencies and employers, with their type, prospects, applications and timeline
- **Link · merge · Do not contact** — link a prospect to a platform user, merge duplicates, mark who must not be contacted
- **Tags & sources** — labels shared across records; college fair, school visit, Common App and the other sources

</td>
<td width="50%" valign="top">

**🗂️ Applications & funnels**

- **Board and table** — drag applications between funnel stages, or list them; stale and deadline badges
- **Application page** — stage stepper, mark enrolled / withdrawn (with a reason), program, term, entry type, financial aid, scholarship, timeline
- **Into the SIS** — marking an application enrolled offers to invite the student into the school's SIS, already ticked; invite a whole class at once, and follow who has joined
- **Funnels** — a new platform starts with none; an admin creates the admissions funnel from _Applications_ in one press, with stable stage codes (`applied`, …)
- **Activities** — calls, meetings, emails, notes and tasks on every record; overdue / today / upcoming

**🌐 Landing pages**

- **Build** — copy, highlights, hero image, the form's questions and where each answer lands, routing into a funnel stage with source, tags and counselor; an event or a taster course too
- **Publish** — live at `/p/<platform>/<slug>`: server-rendered, no sign-in; a share link, UTM guidance and an embed snippet
- **Every submission is a prospect** — with an application in the funnel, tags and a note; identical answers within ten minutes count once, a honeypot drops bots
- **Branding & ad tags** — the school's name, logo and accent; a Google tag and a Meta Pixel that load only once the visitor allows them

**🏢 Operate & scale**

- **Multi-platform** — the platform is in the URL (`/platform/<platform>/…`); switch through the sign-in app's chooser, and open tabs follow; on the community platform, anyone tries every page on synthetic data
- **SSO & roles** — ibl.ai sign-in; CRM roles (Viewer, User, Manager, Inviter); admin pages need Admin mode
- **Out of credits** — an admin picks a plan on the page; a member is told to ask their admin
- **The OS shell** — the SDK's `PlatformSidebar` with the platform's logo and the OS footer cluster; ⌘K, the command palette
- **Native shells** — macOS, Windows, Linux, iOS and Android via Tauri 2; published builds coming soon

</td>
</tr>
</table>

---

## The Chief of Staff

Every member of the recruitment team — counselors, recruiters, operations, the director — works through one agent. It is an ordinary ibl.ai agent (prompts, LLM, memory, guardrails and analytics are tuned in the Agentic OS) with one addition: recruit exposes a **tool endpoint** the agent calls, so what it looks up and changes is what the team sees.

```
"Give me today's brief."
"Who should we write to today?"
"Log that I toured campus with Priya Natarajan on Tuesday and schedule a follow-up for Friday."
"Draft a warm email to the Fall 2027 admits from Lincoln High who haven't deposited."
"Create a landing page for the Nursing open house — Fall 2027, tag Web inquiry."
"Find students on Reddit who are planning to study nursing."
```

**What it can do** (every tool acts with the CRM User role where the platform limits keys by role, else as the admin who last ran setup; none sends, deletes or merges):

| Area                   | Tools                                                                                                                                                      |
| ---------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------- |
| The brief              | `daily_brief` — open applications by stage, due today / overdue, inquiries in the last seven days, stale applications, deadlines in the next fourteen days |
| Prospects & schools    | `search_prospects`, `get_prospect`, `create_prospect`, `update_prospect`, `list_schools`, `create_school`                                                  |
| Applications           | `list_funnels`, `list_applications`, `create_application`, `move_application`, `mark_enrolled`, `mark_withdrawn`, `update_application`                     |
| Activities, tags, team | `log_activity`, `list_tasks`, `complete_task`, `list_tags`, `tag_record`, `list_team`                                                                      |
| Landing pages          | `list_landing_pages`, `create_landing_page` (drafts stay unpublished until a person publishes them)                                                        |
| Outreach               | `list_outreach_due`, `queue_message`, `queue_event_messages` (each draft waits under _Needs you_ for a person to send it)                                  |
| Finding                | `shortlist_found_students`, `enrich_found_prospect`, `add_found_prospects` (a person picks who is kept)                                                    |

**Where it lives:** Home (`/platform/<platform>`) is the full conversation with today's brief beside it; a **Chief of Staff** button in the top bar opens the same agent in a side panel on every other page.

**Setup:** an admin in Admin mode opens _Settings → Chief of Staff_, or the card on Home, and presses once. Acting as that admin from the browser, recruit creates the agent, registers this deployment's tool endpoint (`/api/mcp/<platform>`, MCP over Streamable HTTP), mints the `recruit-tools` key into the platform's connection (the key passes through the page and recruit keeps no copy; the platform presents it on every tool call), wires the tools, adds suggested prompts and saves the agent's id in the platform's metadata so every member's app finds it. _Re-sync the agent_ restores recruit's prompt and wiring, rotates the key and keeps everything else. The endpoint keeps nothing between calls, stops each call at a fixed budget of platform calls and refuses the community platform. Details: [contracts/tool-endpoints.md](specs/001-bootstrap-recruit/contracts/tool-endpoints.md).

---

## The CRM: admissions words on a modern CRM

The platform's CRM API speaks sales; recruit keeps those names in code and shows admissions language everywhere a human reads it, from one English catalog ([`messages/en.json`](messages/en.json)):

| CRM API (code)        | ibl.ai/recruit (UI)                                                                     |
| --------------------- | --------------------------------------------------------------------------------------- |
| Person                | **Prospect** — a student, a family member or a school contact                           |
| Organization          | **School** — high school, college, university, community organization, agency, employer |
| Deal                  | **Application** — one prospect × one program and term                                   |
| Pipeline / Stage      | **Funnel** / Stage (stable codes, e.g. `applied`)                                       |
| Lead source           | **Source** (college fair, school visit, website…)                                       |
| Owner                 | **Counselor**                                                                           |
| Won / Lost            | **Enrolled** / **Withdrawn** (with a reason)                                            |
| `lead_value`          | **Est. net tuition** (optional)                                                         |
| `expected_close_date` | **Decision deadline**                                                                   |
| `lifecycle_stage`     | Inquiry → Engaged → Applicant → Enrolled · Withdrawn                                    |

Recruit keeps to its own records: every CRM request names the `recruit` app, so on a platform that also uses the ibl.ai CRM, neither sees the other's prospects, schools, applications, activities, funnels, sources, tags or pages (the platform's CRM 1.4.0 keeps apps apart); on a platform that can't, recruit says so and writes nothing. A new platform starts with no funnel; an admin creates the admissions funnel from _Applications_ in one press.

Recruitment fields the API has no column for — graduation year, entry term, entry type, residency, GPA, city, state, country, parent contact, email and SMS consent on prospects; program, term, entry type, financial aid, scholarship on applications; type on schools — live in each record's `metadata`, defined once ([`lib/recruit/fields.ts`](lib/recruit/fields.ts), [`lib/recruit/admissions.ts`](lib/recruit/admissions.ts)) and shared by the dialogs, the record pages, the agents' tools and the landing-page mapping.

**Screens:** Funnel dashboard (tiles, applications by stage, enrolled vs withdrawn, up next) · Prospects table and record page (details, recruitment fields, timeline, applications, link / merge, SIS status) · Schools & partners (with a timeline) · Applications board (drag between stages, stale and deadline badges) and table · Application page (stage stepper, enrolled / withdrawn, Invite to the SIS, fields, timeline) · Activities (overdue / today / upcoming) · Tags · Landing pages · Needs you · Conversations · Scoreboard · Recruit · Settings (Chief of Staff, Schedule, Connectors, Funnels, Sources, Branding, About) · Notifications · Users & roles · ⌘K. The sidebar is the SDK's cross-app `PlatformSidebar`, the same shell as os.ibl.ai: the platform's own logo in the header and the OS footer cluster (Notifications, Invites, Management, API, Secrets, Monetization, Advanced, Support) opening the platform's settings dialogs in place.

---

## Landing pages

Admins build pages in _Landing pages_: copy, highlights, hero image, the form's questions (each mapped to where its answer lands — name, email, phone, school, program, term, graduation year, the other recruitment fields, or kept on the prospect under its own key), and routing (which funnel and stage the application opens in, the source, tags, the counselor who owns submissions). A page can be an event, with its date, place and sign-up deadline in the event's own time zone, or a taster course of a few lessons; Recruit drafts a course, or a page from a brief, from the school's documents, as a draft. A live preview shows the page with its form; **Publish** flips the page live at `/p/<platform>/<slug>`; _Share_ gives the link, UTM guidance and an embed snippet.

Each page is a CRM web form on the platform. A visitor's answers go from their browser straight to its public endpoint, which reuses the prospect with that email or creates one, opens the application, tags both and notes every answer — with no credential in recruit. Identical answers within ten minutes count once, a honeypot drops bots, and the list counts each page's submissions. Recruit's server renders each page per request with its own link preview, keeping each public read for a minute at most. Details: [contracts/public-side.md](specs/001-bootstrap-recruit/contracts/public-side.md).

---

## Recruit: the agent prospective students talk to

The Chief of Staff works for the team. **Recruit** is the platform's second agent, and it works in public: a prospective student or a parent finds it on every landing page, at `/chat/<platform>`, or in the launcher on the school's own site, and talks to it without signing in. It says it is an AI, answers only from the documents an admin uploads under _Recruit → Sources_ and names them, signs people up for events, records what they asked, honors "do not contact me" at once, and hands the conversation to a counselor under _Needs you_. The platform's guardrail blocks a reply that promises admission, a scholarship or an aid amount.

**What a visitor can make it do** is fixed in code, not in the prompt ([`lib/mcp/student-tools.ts`](lib/mcp/student-tools.ts)): `list_events` lists the events open for sign-up, `book_visit` signs a person up as the event page's form would, `save_inquiry` records what they asked and honors "do not contact me" at once, and `request_counselor` hands the conversation to a person. No tool returns a person's record, and an existing prospect's details never change from chat.

**Setup:** an admin in Admin mode opens _Recruit_ and presses once. Signing people up and handing over from chat need recruit at a public https address the platform can call (`/api/mcp/<platform>/recruit`) and a platform that limits API keys by role: the `recruit-student-tools` key is only minted with the CRM User policy, and setup stops rather than use any other. The launcher is one line on the school's site, shown under _Recruit → Website_, and only the sites listed there may show the chat.

**Outreach and finding wait for a person.** The Chief of Staff drafts who is due a message under _Needs you_ (a sign-up with no confirmation, an event three days away, the next step of an application, a student found on a social channel); a person sends each one by hand, or an admin presses _Approve and send_, and a separate sending agent emails it through the school's mail connector. Only people who opted in are written to, within the school's quiet hours (_Settings → Schedule_), and never after an opt-out. Finding stays off until an admin writes, in _Settings → Connectors_, why the school may contact people it finds; a student found on a social channel comes in only when a person picks them from a shortlist, and gets at most one first message, sent by hand on that channel.

**Not built:** texts and calls; a direct message sent by the app; an alert to the counselor outside the app; a returning visitor's earlier messages; a course on the learning platform for one student; connectors to Slate, Salesforce or Banner; agents reading and answering students' email replies — each waits on the platform ([what recruit waits on](specs/001-bootstrap-recruit/spec.md#waiting-on-the-platform-and-the-sdk)). A second message to a found student who did not answer, and looking a student up anywhere but the channel they were found on, are left out on purpose (constitution IV and VII). Turning staff approval off, which the constitution allows, is not built either, nor are separate Admissions Guide, Enrollment Advisor, Financial Aid Advisor and Yield Advisor agents.

---

## Case studies

Universities, enterprises, and government agencies build on ibl.ai — deploying agents on their own infrastructure, with their own models, at a fraction of the cost of closed platforms.

**[Read the case studies →](https://ibl.ai/case-studies)**

---

## Quick Start

```bash
git clone https://github.com/iblai/recruit.git
cd recruit
pnpm install
cp .env.example .env.local      # recruit's address and optional overrides; no secrets (see below)
pnpm dev
```

**Using [Claude Code](https://claude.ai/claude-code) or another coding agent?** Read the [constitution](.specify/memory/constitution.md) and [Working from the spec](#working-from-the-spec) first; the Spec Kit commands ship in [`.claude/skills/`](.claude/skills/), and the [iblai/vibe](https://github.com/iblai/vibe) skills (`npx skills add iblai/vibe --all`) document every platform surface this app uses.

Open [http://localhost:3000](http://localhost:3000). You are sent to [login.iblai.app](https://login.iblai.app) to sign in and come back to `/platform/<your-platform>`. A user whose only platform is the community one lands on its sample there, in Admin mode on synthetic data; an admin's first visit to their own platform opens the setup flow. Then, as an admin: **Applications → Set up admissions**, **Settings → Chief of Staff → Set up the Chief of Staff**, and **Pages → New landing page**. Want sample data on your own platform? `pnpm seed:demo --platform <key>` seeds the community sample's demo: an admissions funnel, sources, tags, three schools, a dozen prospects with applications and activities, and a published "Request information" page. New to ibl.ai? [ibl.ai/join](https://ibl.ai/join) creates your account and your platform. [`quickstart.md`](specs/001-bootstrap-recruit/quickstart.md) walks through proving a change.

Node.js 22+ and pnpm 12 (`corepack enable` picks the pinned version up from `package.json`). The `dev` script sets `NODE_OPTIONS='--no-experimental-webstorage'` so the SDK's browser-storage guards do not collide with Node's `localStorage`; `pnpm seed:demo` runs through `tsx`.

### Scripts

| Command                                                                                | What it does                                                                                                                               |
| -------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------ |
| `pnpm dev`                                                                             | Dev server on port 3000                                                                                                                    |
| `pnpm build` / `start`                                                                 | Production build (standalone output; the regular output on Vercel) / serve it                                                              |
| `pnpm typecheck`                                                                       | TypeScript 7                                                                                                                               |
| `pnpm lint` / `format`                                                                 | oxlint, zero warnings / oxfmt (`pnpm format:check` in CI)                                                                                  |
| `pnpm copy:check`                                                                      | The one English catalog: missing keys, banned words, ASCII apostrophes, copy hard-coded in a component                                     |
| `pnpm test` / `test:coverage`                                                          | Vitest unit tests, then the journey registry / the unit tests with the coverage gate                                                       |
| `pnpm probe`                                                                           | The platform checks recruit relies on, against the platform in `iblai.env`; writes nothing                                                 |
| `pnpm seed:demo --platform <key>`                                                      | Seed the demo recruitment workspace; asks for an admin's credential on hidden input and keeps it nowhere                                   |
| `pnpm tauri:dev` / `tauri:build`                                                       | Desktop shell (needs Rust); `pnpm tauri:dev:ios` / `tauri:dev:android` for a simulator or emulator; `tauri:build:msix` for a Windows MSIX  |
| `pnpm shell:smoke` / `shell:smoke:windows`                                             | The shell headless against a local page: the navigation guard and both sign-in returns (CI runs the Linux one on every shell change)       |
| `pnpm shell:touch` / `shell:touch:windows` / `shell:touch:ios` / `shell:touch:android` | The built shell on this machine (Linux, macOS, Windows), on an iOS simulator or on an Android phone, with the touch-test checklist         |
| `pnpm shell:clear` [`android`, `ios`] / `shell:clear:windows`                          | Forgets the shell's cookies, localStorage and caches on this machine, the phone or the simulator, so the next touch test starts signed out |

---

## Deployment

ibl.ai/recruit is a front end for the ibl.ai platform plus one server of its own, which renders each page with a per-request content policy, renders the public pages and holds the agents' tool endpoints; it holds no platform secret. The platform provides sign-in, platforms, roles, notifications, memory, analytics, the agents and the CRM API; this repository provides the app.

### Option A: Hosted ibl.ai platform

1. **Build and run with Node** — anywhere Next.js runs:

   ```bash
   pnpm build && PORT=3000 pnpm start
   ```

   `NEXT_PUBLIC_APP_URL` is required and goes into the build. On Vercel nothing of this is needed: the project builds the regular Next.js output (`vercel.json` pins the preset) and wants `ENABLE_EXPERIMENTAL_COREPACK=1` so the pnpm 12 that `package.json` pins installs, plus the [Configuration](#configuration) values as project variables — at least `NEXT_PUBLIC_APP_URL` (the public https origin), `NEXT_PUBLIC_MAIN_TENANT_KEY=main` and `NEXT_PUBLIC_SIS_URL`. `.vercelignore` keeps `iblai.env`, the e2e sessions and the native shell off a CLI upload.

2. **Or run with Docker** — the `NEXT_PUBLIC_*` values are build arguments, since `.env.local` stays out of the image:

   ```bash
   docker build --build-arg NEXT_PUBLIC_APP_URL=https://recruit.example.edu -t iblai-recruit . && docker run -p 3000:3000 iblai-recruit
   ```

3. **Set the origin before the agents' setup.** `NEXT_PUBLIC_APP_URL` must be the public https origin when an admin sets up the Chief of Staff or Recruit: the platform calls `/api/mcp/<platform>` there, over https. Sign-in needs no registration of the origin.

### Option B: Self-hosted platform

Set the service URLs in `.env.local` (see [Configuration](#configuration)). If you need the full backend, reach out at [ibl.ai/contact](https://ibl.ai/contact) for an enterprise license and deploy it with [iblai/iblai-infra-cli](https://github.com/iblai/iblai-infra-cli).

### Every surface, on your own backend

Ship **Web, macOS, Windows, Linux, iOS and Android** pointed at your own deployment — one web codebase, with the native apps as WebView shells around it: point `build.devUrl` and `build.frontendDist` in [`src-tauri/tauri.conf.json`](src-tauri/tauri.conf.json) at it, and add a self-hosted platform's hosts to the window's allowed list. **→ [The native shell's contract](specs/001-bootstrap-recruit/contracts/native-links.md)** (the window, the schemes and returns, the commands the app reads).

#### Build-time flags (native apps)

The Tauri shell reads two optional compile-time flags (Rust `option_env!`) and exposes them as commands, which the app reads before it renders ([`lib/iblai/native.ts`](lib/iblai/native.ts)); set them in the build shell before `pnpm tauri build`, as in `IBL_TENANT=acme pnpm tauri build` for a build locked to the "acme" platform:

| Env var                     | Tauri command                  | Default         | Effect                                                                                                                                                                 |
| --------------------------- | ------------------------------ | --------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `IBL_TENANT`                | `get_locked_tenant` → `string` | `""` (unlocked) | **Platform lock**: sign-in asks for that platform, there is no switcher, another platform's address opens its home, a non-member sees Join only. Empty = any platform. |
| `IBL_ALLOW_IN_APP_PURCHASE` | `allow_in_app_purchase` → bool | `false`         | Without it, an iOS build shows the SDK's restriction notice instead of any checkout. Truthy: `1`, `true`, `yes`, `on`.                                                 |

---

## Configuration

All config is `NEXT_PUBLIC_*`, and everything but `NEXT_PUBLIC_APP_URL` is optional against hosted `iblai.app`; [`.env.example`](.env.example) lists the ones below, the [`Dockerfile`](Dockerfile) takes each as a build argument, and the defaults live in [`lib/iblai/config.ts`](lib/iblai/config.ts). There are no server secrets: each agent's setup mints that agent's key, and the platform keeps it.

| Variable                           | Default                   | Description                                                                                                                                         |
| ---------------------------------- | ------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------- |
| `NEXT_PUBLIC_APP_URL`              | — (required)              | **Public origin of this deployment** — every return, link and tool endpoint is built from it (https in production); recruit fails loudly without it |
| `NEXT_PUBLIC_MAIN_TENANT_KEY`      | `main`                    | The community platform — where a user lands when nothing else resolves, answered by the sample                                                      |
| `NEXT_PUBLIC_SIS_URL`              | —                         | The SIS students are invited into; unset, no invitation or link points at it                                                                        |
| `NEXT_PUBLIC_API_BASE_URL`         | `https://api.iblai.app`   | Consolidated API; `/dm` (CRM) and `/lms` derive from it                                                                                             |
| `NEXT_PUBLIC_AUTH_URL`             | `https://login.iblai.app` | The hosted sign-in app                                                                                                                              |
| `NEXT_PUBLIC_PLATFORM_BASE_DOMAIN` | `iblai.app`               | The platform's domain; another one with no API base runs each service on its own host                                                               |
| `NEXT_PUBLIC_IBL_PLATFORM`         | `mentor`                  | `app=` sent to the sign-in app                                                                                                                      |
| `NEXT_PUBLIC_OS_URL`               | `https://os.ibl.ai`       | Where "Tune in the Agentic OS" links go                                                                                                             |
| `NEXT_PUBLIC_TAURI_CUSTOM_SCHEME`  | `iblai-recruit`           | Deep-link scheme the native shells return through after sign-in                                                                                     |
| `NEXT_PUBLIC_DEFAULT_AGENT_ID`     | —                         | Pin the Chief of Staff at build time instead of reading it from the platform                                                                        |
| `NEXT_PUBLIC_AGENT_TURNS`          | on                        | `off` hides Approve and send, Enrich and drafting a page, saying why: for a platform whose agent chat refuses recruit's origin (`pnpm probe` tells) |
| `NEXT_PUBLIC_DEFAULT_CURRENCY`     | `USD`                     | Currency preselected on new applications                                                                                                            |
| `NEXT_PUBLIC_ENABLE_RBAC`          | `false`                   | The SDK's role-based checks in the shell's footer, the account dialog and Users & roles                                                             |
| `NEXT_PUBLIC_SUPPORT_EMAIL`        | `support@ibl.ai`          | The support address the out-of-credits notice and the chat offer                                                                                    |

---

## Architecture

```
recruit/
├── app/
│   ├── (app)/                            # the signed-in app — ibl.ai providers, in the browser
│   │   ├── page.tsx                      # `/` → the user's own platform
│   │   ├── platform/[tenantKey]/
│   │   │   ├── layout.tsx                # the SDK's sidebar and inset around the top bar and the page
│   │   │   ├── page.tsx                  # Home: Chief of Staff conversation + today's brief
│   │   │   ├── dashboard/ · prospects/ · schools/   # Funnel · lists + record pages
│   │   │   ├── applications/             # board · table · application page
│   │   │   ├── activities/ · tags/ · needs-you/ · conversations/ · scoreboard/ · recruit/
│   │   │   ├── landing-pages/[slug]      # list · editor with live preview
│   │   │   ├── settings/                 # Chief of Staff · Schedule · Connectors · Funnels · Sources · Branding · About
│   │   │   └── notifications/ · onboarding/ · admin/users/
│   │   └── sso-login-complete/ · mobile-sso-login/ · error/[code]/
│   ├── (public)/p/[tenantKey]/[slug]/ · (embed)/chat/[tenantKey]/   # landing pages · the chat with Recruit — no sign-in
│   └── api/mcp/[tenantKey]/              # the Chief of Staff's tool endpoint; recruit/ holds Recruit's
├── components/
│   ├── crm/                              # sidebar, top bar, ⌘K, tables, boards, dialogs, record widgets
│   ├── recruit/                          # chief-of-staff, landing pages, needs you, settings, the SIS
│   ├── house/                            # first run, preview, sample notice, credits and upgrade dialogs
│   ├── landing/ · chat/                  # the public page, its form and ad tags · the public chat
│   └── ui/                               # shadcn/ui (Base UI) primitives
├── lib/
│   ├── crm/                              # CRM types · RTK Query slice · the `recruit` app scope · formatting
│   ├── recruit/                          # fields · pages · agents' setup · outreach · finding · SIS · sample · settings
│   ├── mcp/                              # protocol (JSON-RPC / Streamable HTTP) · both agents' tools · budget
│   ├── iblai/                            # config · platform · sign-in · credits · native shell
│   └── security/policy.ts                # each page's content policy and frame rule
├── proxy.ts                              # every page's nonce policy; a public page's platform settings
├── providers/ · store/ · hooks/ · messages/en.json   # Redux > English > Auth > Tenant · store · hooks · the one catalog
├── public/                               # embed.js (the chat launcher) · sw.js · manifest · icons
├── scripts/                              # seed-demo.ts · probe.mjs · check-copy.mjs · shell tests
├── src-tauri/                            # Tauri 2 shell (macOS · Windows · Linux · iOS · Android)
├── e2e/ · __tests__/                     # checkpoints (journey files, never run) + coverage.json · Vitest
└── specs/ · .specify/                    # Spec Kit: the three features · the constitution
```

### Data flow

```
Team member ─► React pages ─► RTK Query (lib/crm/api.ts) ─► api.iblai.app/dm/api/crm/…?app=recruit   Authorization: Token <dm_token>
            └► SDK <Chat> ─► ibl.ai agent runtime ─► POST /api/mcp/<platform> (Bearer <recruit-tools key>)
                                                        └► lib/mcp/tools.ts ─► Api-Token <same key> ─► …/dm/api/crm/…
Visitor ─────► /p/<platform>/<slug> (rendered per request) ─► the form ─► the platform's public form endpoint
            └► /chat/<platform> ─► SDK <Chat> ─► Recruit ─► POST /api/mcp/<platform>/recruit (Bearer <recruit-student-tools key>)
```

Sign-in is the platform's hosted round trip; `TenantProvider` signs in again when the platform in the URL differs from the session's. The CRM API infers the platform from the token, so everything you see belongs to the platform in the URL. Recruit's own settings — the agents, branding, ad tags, allowed sites, handoffs, the mail connector, the time zone and the sending window — live under `apps.recruit` in the platform's public metadata, which the platform deep-merges on each write, so no database of our own.

---

## Testing

This project is covered by Vitest unit tests in [`__tests__/`](__tests__/) and end-to-end checkpoints in [`e2e/`](e2e/). **Every change in behaviour comes with a checkpoint** that fails before it and passes after; a feature is done when a Claude-driven Chrome pass has driven every checkpoint it touches and opened every page as an admin and as a member, against the build that would ship on a throwaway platform. Nothing runs Playwright: the journey files in `e2e/journeys/` are the written steps the pass follows, and no CI runs them:

| Command              | What it does                                                                                                                                                                                                |
| -------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `pnpm test`          | Vitest — config, platform resolution, sign-in, the CRM client, the tool endpoints, the agents' setup, landing pages, outreach, finding, the SIS, the content policy, the sample — then the journey registry |
| `pnpm test:coverage` | The unit tests with the coverage gate CI runs: 95% of lines on every file under `lib/` but its hooks                                                                                                        |
| `pnpm shell:smoke`   | The Tauri shell headless (`shell:smoke:windows` on Windows): the navigation guard and both sign-in returns on a local page                                                                                  |
| `pnpm e2e:accounts`  | Once: an admin and one member per CRM role on the throwaway platform `iblai.env` names                                                                                                                      |
| `pnpm e2e:stand-ins` | Test-only stand-ins for the Apify scrapers and the mail connector, which the finding and sending journeys use                                                                                               |

The checkpoints share one throwaway platform, never `main`: only the community-sample checkpoints visit it, and they write nothing there. `pnpm e2e:accounts` makes the accounts with the Platform API Token in `iblai.env` (`PLATFORM`, `TOKEN`) once the platform confirms the token is its own, saves them in the gitignored `e2e/.env.development` and prints no value. The sign-in app's bot check refuses an automated sign-in, so each account has its own Chrome profile, which you sign in to by hand; the pass, driven through Claude Code's Chrome integration (`claude --chrome`), asks you to pick the profile when it changes account ([quickstart §5](specs/001-bootstrap-recruit/quickstart.md#5-the-chrome-pass)). The agents' checkpoints need recruit at a public https address the platform can call, and the stand-ins behind it. `e2e/coverage.json` registers every checkpoint by journey, with the routes each journey visits ([its contract](specs/001-bootstrap-recruit/contracts/journey-registry.md)); keep it in sync when user-facing behaviour changes.

---

## Contributing

We welcome contributions! Start with [Working from the spec](#working-from-the-spec): a change in behaviour begins in the spec, and the [constitution](.specify/memory/constitution.md) holds the rules — the OS's look, the one server, failing loudly, private student records, one English vocabulary, proof end to end and staff in charge. If you use AI-assisted tooling, read the constitution first.

---

## Resources

- [Documentation](https://ibl.ai/docs)
- [Quickstart](specs/001-bootstrap-recruit/quickstart.md) — proving a change: the gates, the probes, the journeys, the touch test, the shells
- [The tool endpoints](specs/001-bootstrap-recruit/contracts/tool-endpoints.md) · [the public side](specs/001-bootstrap-recruit/contracts/public-side.md) — the agents' tools and keys; landing pages, the chat, the launcher and the content policy
- [Agentic OS](https://github.com/iblai/os) · [CRM](https://github.com/iblai/crm) — the sibling apps this one mirrors; the CRM is the general-purpose sibling
- [Vibe](https://github.com/iblai/vibe) — the skills and SDK toolkit this app is built with
- [@iblai/iblai-js](https://www.npmjs.com/package/@iblai/iblai-js) — the ibl.ai SDK

---

<div align="center">

## License

MIT License. See [LICENSE](LICENSE) for details.

<br>

**[ibl.ai](https://ibl.ai)** · Your organization's AI, under your control.

</div>
