# Changelog

## 0.2.0 — 2026-12-18

ibl.ai/recruit rebuilt from its spec (`specs/`) on the OS shell and
`@iblai/iblai-js` 3.12.0.

- **The OS shell** — the platform in the URL (`/platform/<platform>/…`), the
  SDK's sidebar with the platform's logo, ⌘K, notifications, Admin mode for
  admin pages; on the community platform, every page on synthetic data.
- **Chief of Staff** — Home is the conversation with today's brief beside it,
  and a side panel on every other page; one-press setup in Settings → Chief of
  Staff. The tool server `/api/mcp/<platform>` covers prospects, schools,
  applications, activities, tags, landing pages, outreach and finding; no tool
  sends, deletes or merges.
- **Recruit** — the public agent at `/chat/<platform>`, on every landing page
  and in a launcher on the school's own site, with no sign-in: answers from the
  school's documents, books events, hands over to a counselor. Admins read
  every conversation and the scoreboard.
- **Needs you** — what the agents draft waits for a person: messages go only
  to people who opted in, within quiet hours; students found on Instagram,
  Reddit, X and YouTube come as a shortlist a person picks from.
- **Prospects, schools and applications** — link a prospect to a platform
  user, merge duplicates, Do not contact; tags in name order; the board and
  table, enrolled / withdrawn with a reason; the admissions funnel created
  from Applications in one press. Recruit's records stay apart from the ibl.ai
  CRM's on the same platform.
- **Into the SIS** — marking an application enrolled offers to invite the
  student into the school's SIS; a whole class can be invited at once, and who
  has joined is shown.
- **Landing pages** — each a CRM web form, server-rendered at
  `/p/<platform>/<slug>`; events and taster courses; ad tags that load only
  once the visitor allows them.
- **Platforms and credits** — open tabs follow a platform switch without
  losing a draft; an admin out of credits picks a plan on the page, a member
  is told to ask their admin.
- **Sessions and headers** — a platform outage no longer signs anyone out: the
  app says it couldn't load the platforms and offers Try again.
  `X-Content-Type-Options`, `Referrer-Policy` and `Permissions-Policy` on
  every response.
- **Native shells** — macOS, Windows, Linux, iOS and Android via Tauri 2,
  built by hand with the `tauri:build` scripts.

## 0.1.0 — 2026-10-12

First release of ibl.ai/recruit, derived from ibl.ai/crm.

- **Chief of Staff** — an ibl.ai agent as the home screen and a side panel on
  every page; one-click setup (Settings → Chief of Staff, or `pnpm setup:agent`)
  that creates the agent, registers this app's MCP tool server and wires it.
- **Tool server** — `/api/mcp/<org>`: MCP over Streamable HTTP (dependency-free),
  22 recruitment tools (brief, prospects, schools, funnels, applications,
  activities, tags, team, landing pages), bearer-token protected.
- **Recruitment vocabulary** over the CRM API: prospects, schools & partners,
  applications in funnels, counselors, enrolled / withdrawn; lifecycle
  Inquiry → Engaged → Applicant → Enrolled · Withdrawn.
- **Recruitment fields** in record metadata (graduation year, entry term,
  entry type, residency, GPA, parent contact, SMS consent; program, term,
  financial aid, scholarship; school type), shared by dialogs, pages, tools
  and forms.
- **Landing pages** — builder with live preview, publish switch, embed
  snippet; public server-rendered pages at `/p/<org>/<slug>`; submissions
  become prospect + school + application + tags + note.
- **Funnel dashboard**, Today brief, Branding settings, demo seed script.
