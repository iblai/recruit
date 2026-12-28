<div align="center">

<a href="https://ibl.ai"><img src="https://ibl.ai/images/iblai-logo.png" alt="ibl.ai" width="300"></a>

# ibl.ai/finder

**The open-source admissions CRM for universities and schools, run by a Chief of Staff agent.**

One agent your whole admissions team talks to, and one that answers prospective students at any hour. Prospects, schools, applications, activities and tags on every ibl.ai platform you belong to, with ibl.ai single sign-on and the platform's own CRM roles, and landing pages that turn a QR code at a college fair into a prospect in your funnel. One codebase for the web and the desktop and mobile shells.

[![Join](https://img.shields.io/badge/Join-blue)](https://ibl.ai/join)
[![About](https://img.shields.io/badge/About-ibl.ai-blue)](https://ibl.ai)
[![Docs](https://img.shields.io/badge/Docs-ibl.ai%2Fdocs-green)](https://ibl.ai/docs)
[![License: MIT](https://img.shields.io/badge/License-MIT-yellow)](LICENSE)
[![SOC 2 Type II](https://img.shields.io/badge/SOC_2-Type_II-blue)](https://ibl.ai)
[![Next.js](https://img.shields.io/badge/Next.js-16-000000?logo=nextdotjs&logoColor=white)](https://nextjs.org)
[![Tauri](https://img.shields.io/badge/Tauri-2-FFC131?logo=tauri&logoColor=white)](https://tauri.app)

**Live:** [finder.iblai.me](https://finder.iblai.me)

![A university landing page made with ibl.ai/finder](docs/images/university-landing-page/11-public-top.jpg)

**Tutorial:** [Make a landing page for a university](docs/university-landing-page.md) · [the live example](https://finder.iblai.me/p/searchcraft/fall-2027-undergraduate-admissions)

[Why ibl.ai/finder](#why-iblaifinder) · [Features](#features) · [Quick Start](#quick-start) · [Gates](#gates) · [Deployment](#deployment) · [Native apps](#native-apps) · [Architecture](#architecture)

</div>

---

## Why ibl.ai/finder

|                                  |                                                                                                                                                                                                                                                                   |
| -------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 🧭 **An agent, not a dashboard** | Home is a conversation. The **Chief of Staff** knows every prospect, school and application, gives today's brief, logs the calls, moves the applications and drafts the outreach and the landing pages, through tools, against the same records the screens show. |
| 💬 **One for students, too**     | **Finder** answers prospective students and families on the landing pages, at `/chat/<platform>` and on the school's own site: it says it is an AI, answers from the school's documents, signs people up for events and hands them to a counselor.                |
| ✋ **Staff stay in charge**      | Nothing an agent drafts goes out until a person approves it. Outreach goes only to people who opted in, within the school's quiet hours, and stops at an opt-out; no agent decides an admission.                                                                  |
| 🔓 **Your code, your data**      | MIT-licensed and self-hostable. Every record lives on your ibl.ai platform, in its CRM under finder's own app scope: no database of the app's own, no second copy.                                                                                                |
| 🏢 **The platform decides**      | Sign in once with ibl.ai SSO and switch between the platforms you belong to, as in [os.ibl.ai](https://os.ibl.ai). Sessions, the CRM roles (Viewer, User, Manager, Inviter), notifications, memory, analytics and billing come from the platform.                 |

---

## Features

- **The Chief of Staff**: Home is the conversation, with today's brief beside it, and a side panel on every other page. Through finder's tool endpoint it searches, creates and updates prospects, schools and applications, logs activities, completes tasks, tags records and drafts messages and landing pages; no tool sends, deletes or merges. An admin sets it up in one press under _Settings → Chief of Staff_.
- **Finder**: the platform's public agent, on every landing page, at `/chat/<platform>` and in a one-line launcher on the school's own site, with no sign-in. It answers only from the documents an admin uploads under _Finder → Sources_, signs people up for events, records what they asked, honors "do not contact me" at once and hands the conversation to a counselor. What a visitor can make it do is fixed in code ([`lib/mcp/student-tools.ts`](lib/mcp/student-tools.ts)).
- **Needs you**: shortlists, handoffs, messages to send and pages to approve. A person sends each message by hand, or an admin presses _Approve and send_ and a sending agent emails it through the school's mail connector, within the quiet hours set under _Settings → Schedule_.
- **Finding students**: public posts on Instagram, Reddit, X and YouTube, as a shortlist a person picks from; off until an admin writes, under _Settings → Connectors_, why the school may contact people it finds.
- **Prospects and schools**: students, families and school contacts with lifecycle stage, counselor and the admissions fields the CRM has no column for (graduation year, entry term, entry type, residency, GPA, parent contact, email and SMS consent); high schools, colleges, universities, community organizations, agencies and employers. Link a prospect to a platform user, merge duplicates, mark who must not be contacted.
- **Applications and funnels**: a board you drag applications across, with stale and deadline badges, and a table; an application page with its stage steps, enrolled or withdrawn (with the reason), program, term, financial aid, scholarship and timeline. A new platform starts with no funnel; an admin creates the admissions funnel from _Applications_ in one press.
- **Into the SIS**: marking an application enrolled offers to invite the student into the school's SIS; invite a whole class at once, and follow who has joined.
- **Landing pages**: "Request information", event and taster-course pages with a live preview, published at `/p/<platform>/<slug>`, server-rendered with no sign-in, with a share link, UTM guidance and an embed snippet. Each is a CRM web form: every submission becomes a prospect with an application in the funnel, tags and a note; identical answers within ten minutes count once, and a honeypot drops bots.
- **Branding and ad tags**: the school's name, logo and accent on the public pages; a Google tag and a Meta Pixel that load only once the visitor allows them.
- **Activities, tags and sources**: calls, meetings, emails, notes and tasks on every record, as Overdue, Today and Upcoming; labels shared across records; college fair, school visit, Common App and the other sources.
- **Conversations and the scoreboard**: admins read what Finder said to each visitor, from which sources and what it did, and the numbers the platform records about outreach.
- **Admissions words on a sales CRM**: the CRM API's names stay in code (person, organization, deal, pipeline, won and lost); people read prospect, school, application, funnel, enrolled and withdrawn, from one English catalog, [`messages/en.json`](messages/en.json). Every request names the `finder` app, so on a platform that also runs the ibl.ai CRM neither sees the other's records.
- **The OS shell**: the SDK's sidebar with the platform's logo and the OS footer cluster, ⌘K, notifications, and Admin mode for admin pages. Open tabs follow a platform switch; out of credits, an admin picks a plan on the page and a member is told to ask their admin.
- **The community platform**: on `main`, anyone tries every page in Admin mode on synthetic data.

---

## Quick Start

```bash
git clone https://github.com/iblai/finder.git
cd finder
pnpm install
cp .env.example .env.local
pnpm dev
```

Open [http://localhost:3000](http://localhost:3000). It sends you to the platform's sign-in app, which brings you back to `/platform/<your platform>`. `.env.local` sets the one required value, `NEXT_PUBLIC_APP_URL`; everything else defaults to hosted `iblai.app` in [`lib/iblai/config.ts`](lib/iblai/config.ts). Node 22 or later and pnpm 12 (`corepack enable`).

A user whose only platform is the community one lands on its sample; an admin's first visit to their own platform opens the setup flow. Then, as an admin: **Applications → Set up admissions**, **Settings → Chief of Staff → Set up the Chief of Staff**, and **Pages → New landing page**. `pnpm seed:demo --platform <key>` seeds the community sample's demo on your own platform: an admissions funnel, sources, tags, three schools, a dozen prospects with applications and activities, and a published "Request information" page. New to ibl.ai? [ibl.ai/join](https://ibl.ai/join) creates your account and your platform.

The `dev` script sets `--no-experimental-webstorage`, so Node's experimental `localStorage` doesn't collide with the SDK's storage guards.

### Scripts

| Command                                                                                                    | What it does                                                                                                                                                 |
| ---------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `pnpm dev` / `pnpm build` / `pnpm start`                                                                   | Dev server on :3000, the production build (standalone; the regular output on Vercel), and serving it                                                         |
| `pnpm typecheck` · `pnpm lint` · `pnpm format:check`                                                       | TypeScript 7, oxlint with zero warnings, oxfmt                                                                                                               |
| `pnpm copy:check`                                                                                          | The one catalog: no missing key, no "tenant" or "organization", no ASCII apostrophe, no copy hard-coded in a component                                       |
| `pnpm test`                                                                                                | Vitest, then the journey registry check                                                                                                                      |
| `pnpm test:coverage`                                                                                       | The unit tests with the coverage gate: 95 % of lines on every file under `lib/` but its hooks                                                                |
| `pnpm e2e:coverage`                                                                                        | The journey registry check on its own (`--complete` for a release)                                                                                           |
| `pnpm e2e:accounts` · `pnpm e2e:stand-ins`                                                                 | The Chrome pass's accounts on a throwaway platform, and test-only stand-ins for the Apify scrapers and the mail connector                                    |
| `pnpm probe`                                                                                               | The platform checks finder relies on, against the platform in `iblai.env`; writes nothing                                                                    |
| `pnpm seed:demo --platform <key>`                                                                          | The demo admissions workspace; asks for an admin's credential on hidden input and keeps it nowhere                                                           |
| `pnpm move:app --platform <key> --username <admin> --from <earlier name>`                                  | Once for a platform that used the app under its earlier name: moves its settings and renames its agents and tool servers, moves no record; `--dry-run` first |
| `pnpm tauri:dev[:ios\|:android]` · `pnpm tauri:build[:ios\|:android\|:msix]`                               | The shell in development, and its builds                                                                                                                     |
| `pnpm shell:smoke[:windows]` · `pnpm shell:touch[:ios\|:android\|:windows]` · `pnpm shell:clear[:windows]` | The desktop shell headless against a local page, the touch tests, and a signed-out start for the next one                                                    |

---

## Gates

Nothing is called working until these pass:

```bash
pnpm typecheck && pnpm lint && pnpm format:check && pnpm copy:check \
  && pnpm test:coverage && pnpm e2e:coverage && pnpm build
```

- The **pre-push hook** (husky) runs them. Never push with `--no-verify`.
- **CI** runs them on every pull request, and fails one that registers fewer checkpoints than its base. It runs no journeys. The shell check runs on every change to the shell ([Native apps](#native-apps)).
- **The Chrome pass** proves a change: through Claude Code's Chrome integration (`claude --chrome`), against the build that would ship on a throwaway platform, never `main`, it drives every checkpoint the change touches and opens every page as an admin and as a member, reading the console and the network. Nothing runs Playwright: the journey files in `e2e/journeys/` are the steps the pass follows. `pnpm e2e:accounts` makes its accounts on the throwaway platform `iblai.env` names, each with its own Chrome profile, signed in by hand ([quickstart §5](specs/001-bootstrap-finder/quickstart.md#5-the-chrome-pass)). The agents' checkpoints need finder at a public https address the platform can call, with the stand-ins behind it.

Every acceptance scenario in the specs ends with its checkpoint ID (`pro-19`), which heads one test and is registered in [`e2e/coverage.json`](e2e/coverage.json) ([its contract](specs/001-bootstrap-finder/contracts/journey-registry.md)). `pnpm e2e:coverage` holds the two together; `--complete`, for a release, also wants every checkpoint registered and the journeys reaching 95 % of the app's lines.

---

## Deployment

The app is a front end plus one server of its own, which renders each page with a per-request content policy, renders the public pages and holds the agents' tool endpoints; it holds no platform secret. The platform provides sign-in, platforms, roles, notifications, memory, analytics, the agents and the CRM API.

- **Vercel**: the project builds the regular Next.js output (`vercel.json` pins the preset). Give it `ENABLE_EXPERIMENTAL_COREPACK=1`, so pnpm 12 is used, and `NEXT_PUBLIC_APP_URL`, `NEXT_PUBLIC_MAIN_TENANT_KEY=main` and `NEXT_PUBLIC_SIS_URL` as project variables. `.vercelignore` keeps `iblai.env`, the e2e sessions and the native shell off a CLI upload.
- **Node**: `pnpm build && pnpm start`. `node .next/standalone/server.js` works too, once `public/` and `.next/static/` are copied beside it, as the Dockerfile does.
- **Docker**: `docker build --build-arg NEXT_PUBLIC_APP_URL=https://finder.example.edu -t iblai-finder . && docker run -p 3000:3000 iblai-finder` runs as the non-root `nextjs` user. `NEXT_PUBLIC_*` values are inlined at build time, so each is a build argument; `.env.local` stays out of the image.
- **A self-hosted platform**: set its addresses (below). For the full backend, ask at [ibl.ai/contact](https://ibl.ai/contact) for an enterprise license and deploy it with [iblai/iblai-infra-cli](https://github.com/iblai/iblai-infra-cli).

`NEXT_PUBLIC_APP_URL` must be the public https origin before an admin sets up the Chief of Staff or Finder: the platform calls the tool endpoints (`/api/mcp/<platform>`) there. Finder's own setup also needs a platform that limits API keys by role. Sign-in needs no registration of the origin.

### Configuration

Everything but `NEXT_PUBLIC_APP_URL` is optional against hosted `iblai.app`; the defaults live in [`lib/iblai/config.ts`](lib/iblai/config.ts), and [`.env.example`](.env.example) lists every variable. There are no server secrets: each agent's setup mints that agent's key, and the platform keeps it.

| Variable                           | Default                  | What it sets                                                                                                                                       |
| ---------------------------------- | ------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------- |
| `NEXT_PUBLIC_APP_URL`              | none (required)          | The public origin of this deployment: every return, link and tool endpoint is built from it, and finder fails loudly without it                    |
| `NEXT_PUBLIC_MAIN_TENANT_KEY`      | `main`                   | The community platform, where a user lands when nothing else resolves, answered by the sample                                                      |
| `NEXT_PUBLIC_SIS_URL`              | none                     | The SIS students are invited into; unset, no invitation or link points at it                                                                       |
| `NEXT_PUBLIC_API_BASE_URL`         | `https://api.iblai.app`  | The consolidated API; the CRM is under `/dm`                                                                                                       |
| `NEXT_PUBLIC_AUTH_URL`             | `https://login.<domain>` | The sign-in app                                                                                                                                    |
| `NEXT_PUBLIC_PLATFORM_BASE_DOMAIN` | `iblai.app`              | The platform's domain; without an API base, services use its subdomains                                                                            |
| `NEXT_PUBLIC_IBL_PLATFORM`         | `mentor`                 | The app the sign-in app is asked for                                                                                                               |
| `NEXT_PUBLIC_OS_URL`               | `https://os.ibl.ai`      | Where "Tune in the Agentic OS" links go                                                                                                            |
| `NEXT_PUBLIC_TAURI_CUSTOM_SCHEME`  | `iblai-finder`           | The scheme the native shells return on                                                                                                             |
| `NEXT_PUBLIC_DEFAULT_AGENT_ID`     | none                     | Pins the Chief of Staff at build time instead of reading it from the platform                                                                      |
| `NEXT_PUBLIC_AGENT_TURNS`          | on                       | `off` hides Approve and send, Enrich and drafting a page, saying why: for a platform whose agent chat refuses finder's origin (`pnpm probe` tells) |
| `NEXT_PUBLIC_DEFAULT_CURRENCY`     | `USD`                    | The currency preselected on a new application                                                                                                      |
| `NEXT_PUBLIC_ENABLE_RBAC`          | `false`                  | The SDK's role-based checks in the shell's footer, the account dialog and Users & roles                                                            |
| `NEXT_PUBLIC_SUPPORT_EMAIL`        | `support@ibl.ai`         | The support address the out-of-credits notice and the chat offer                                                                                   |
| `NEXT_PUBLIC_APIFY_MCP_URL`        | Apify's own              | The connector the four social channels look through; set only to point a test build at a stand-in                                                  |
| `NEXT_PUBLIC_FIRECRAWL_MCP_URL`    | Firecrawl's own          | The Web channel's connector; set only to point a test build at a stand-in                                                                          |

---

## Native apps

`src-tauri/` is a Tauri 2 shell for macOS, Windows, Linux, iOS and Android. It holds no app logic: every shell loads `finder.iblai.me` (`build.frontendDist`), and no pipeline releases native builds. Each is built by hand with the `tauri:build` scripts: macOS and iOS on a Mac (`--target universal-apple-darwin` makes the universal .dmg), the installers and the MSIX on Windows, the AppImage on Linux, Android wherever its SDK is installed.

- **Sign-in** returns to the app on `iblai-finder://` and on the sign-in app's own scheme. Provider sign-in uses the system's sign-in session on macOS and iOS, the browser on Android, and a sign-in window on Windows and Linux.
- **The window** keeps to finder's host, `*.iblai.app`, `*.iblai.org`, `*.stripe.com`, `ibl.ai` and localhost, and blocks any other; outside links and the checkout open outside the app.
- **Build-time flags**: `IBL_TENANT=<key>` locks a build to one platform (sign-in asks for it, there is no switcher, a non-member sees Join only); `IBL_ALLOW_IN_APP_PURCHASE` lets an iOS build show a checkout, which otherwise gives way to the SDK's restriction notice.
- **Your own deployment**: point `build.devUrl` and `build.frontendDist` in [`src-tauri/tauri.conf.json`](src-tauri/tauri.conf.json) at it, and add a self-hosted platform's hosts to the window's list ([the shell's contract](specs/001-bootstrap-finder/contracts/native-links.md)).
- **Projects**: `src-tauri/gen/android` and `src-tauri/gen/apple` are committed.
- **Checks**: CI runs `cargo fmt` on Linux, `cargo check` and `cargo test` with warnings denied on Linux, macOS and Windows, the iOS target check and the Linux smoke test on every shell change. The touch tests (`pnpm shell:touch`) run by hand.

---

## Architecture

```
app/
├── (app)/platform/[tenantKey]/   # one platform: Home, funnel, prospects, schools, applications, activities, tags,
│                                 # landing pages, needs you, conversations, scoreboard, finder, settings, notifications
├── (app)/sso-login-complete/ · mobile-sso-login/ · error/[code]/
├── (public)/p/[tenantKey]/[slug]/ · (embed)/chat/[tenantKey]/   # landing pages · the chat with Finder, no sign-in
└── api/mcp/[tenantKey]/          # the Chief of Staff's tool endpoint; finder/ holds Finder's
components/crm/ · finder/ · house/ · landing/ · chat/ · ui/
lib/crm/                          # the CRM API slice, types, the `finder` app scope, formatting
lib/finder/                      # fields, pages, the agents' setup, outreach, finding, the SIS, the sample, settings
lib/mcp/                          # the protocol, both agents' tools, the call budget
lib/iblai/                        # config, platform resolution, sign-in, credits, the native shell
lib/security/policy.ts · proxy.ts # each page's content policy and frame rule
messages/en.json                  # the one catalog
public/                           # embed.js (the chat launcher), sw.js, the manifest, icons
src-tauri/                        # the native shell
e2e/ · __tests__/                 # the journey files and their registry · unit tests
specs/ · .specify/                # the feature specs and constitution (Spec Kit)
```

The app reads and writes through the platform's CRM API (`/dm/api/crm/…`) with the SDK's session, naming the `finder` app on every request; the platform scopes each request to the platform in the URL. The agents reach the same API through finder's tool endpoints, with the key their setup minted, which the platform keeps. A landing page's form posts straight to the platform's public form endpoint. Finder's own settings (the agents, branding, ad tags, allowed sites, handoffs, the mail connector, the time zone and the sending window) live under `apps.finder` in the platform's metadata. What the app may change is in [`specs/001-bootstrap-finder/spec.md`](specs/001-bootstrap-finder/spec.md) and the [constitution](.specify/memory/constitution.md), and what waits on the platform is under [Waiting on the Platform and the SDK](specs/001-bootstrap-finder/spec.md#waiting-on-the-platform-and-the-sdk).

---

## Contributing

Every change starts in the spec. The [constitution](.specify/memory/constitution.md) holds the rules and wins over everything else; [`specs/001-bootstrap-finder/spec.md`](specs/001-bootstrap-finder/spec.md) holds every route and checkpoint, and each later feature ([002](specs/002-platform-switch-and-credits/spec.md), [003](specs/003-admit-to-sis/spec.md)) names the checkpoints of 001 it changes. A change goes through Spec Kit (`/speckit-specify` to `/speckit-implement`, in [`.claude/skills/`](.claude/skills/)), passes the gates above, is proven in a Chrome pass, and its review ends with a verdict.

Releases: the version moves one step at a time, in `package.json` and the shell's files under `src-tauri/`, and each release adds its entry to [CHANGELOG.md](CHANGELOG.md).

## Resources

- [Documentation](https://ibl.ai/docs)
- [Make a landing page for a university](docs/university-landing-page.md), step by step with screenshots, and [the page it makes](https://finder.iblai.me/p/searchcraft/fall-2027-undergraduate-admissions)
- [Quickstart](specs/001-bootstrap-finder/quickstart.md), proving a change: the gates, the probes, the Chrome pass, the shells
- [The tool endpoints](specs/001-bootstrap-finder/contracts/tool-endpoints.md) · [the public side](specs/001-bootstrap-finder/contracts/public-side.md): the agents' tools and keys; landing pages, the chat, the launcher and the content policy
- [Agentic OS](https://github.com/iblai/os) · [CRM](https://github.com/iblai/crm), the sibling apps
- [@iblai/iblai-js](https://www.npmjs.com/package/@iblai/iblai-js), the ibl.ai SDK

<div align="center">

## License

MIT License. See [LICENSE](LICENSE) for details.

**[ibl.ai](https://ibl.ai)** · Your platform's AI, under your control.

</div>
