# Contract: the agents' tool endpoints

Two MCP servers on finder's one server (constitution II), called only by the platform's agent
runtime. Each serves one agent's tools with that agent's own key; neither reaches the other's.

## Transport (both)

- MCP over Streamable HTTP in JSON mode, protocol 2025-06-18 (also 2025-03-26 and 2024-11-05).
- `POST` only: a GET answers 405, a DELETE 204, a notification 202; a request carries at most ten
  messages (else 400).
- Auth: `Authorization: Bearer <key>`, the key the agent's setup minted and the platform keeps in
  the agent's connection. No bearer → 401. Every platform call forwards it as `Api-Token <key>`, so
  the platform authorizes each one; the endpoint holds no secret.
- Each call: reads the platform's settings with the key, confirms the `finder` scope, refuses a
  key on the community platform, counts its platform calls against a budget (300 by default,
  research R5) and stops with a message the agent can read; keeps nothing after it answers.
- Arguments are checked for required fields, types, enums, length and patterns; a refusal reads
  "Invalid arguments: …". A platform failure reaches the model as "Platform request failed
  (<status>): …", never a stack or a token.

## The Chief of Staff — `POST /api/mcp/[tenantKey]`

Server `iblai-finder`; key `finder-tools` (the CRM User policy where the platform limits keys by
role, else the admin who ran setup).

| Tool                                                                        | Does                                                                                                             | Refuses or limits                                                                                                                                                                       |
| --------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `daily_brief`                                                               | open applications by stage, due today and overdue, inquiries in 7 days, stale applications, deadlines in 14 days | —                                                                                                                                                                                       |
| `search_prospects`, `get_prospect`                                          | finds and reads prospects                                                                                        | 100 a search, 25 by default                                                                                                                                                             |
| `create_prospect`                                                           | adds a prospect                                                                                                  | an email on file (names who has it); a social handle as the only contact; an email or a phone for a name found on the Web (007)                                                                                                                |
| `update_prospect`                                                           | edits a prospect                                                                                                 | never Do not contact, consent, `found` or conversations; no email or phone for someone found on the Web (007)                                                                                                                                 |
| `list_schools`, `create_school`                                             | schools                                                                                                          | a name in use                                                                                                                                                                           |
| `list_funnels`, `list_applications`, `create_application`                   | funnels and applications                                                                                         | no funnel ("This platform has no funnel yet…")                                                                                                                                          |
| `move_application`, `mark_enrolled`, `mark_withdrawn`, `update_application` | moves and closes                                                                                                 | withdraw needs a reason; enrolled also sets the prospect Enrolled                                                                                                                       |
| `log_activity`, `list_tasks`, `complete_task`                               | activities                                                                                                       | needs a prospect or an application                                                                                                                                                      |
| `list_tags`, `tag_record`, `list_team`                                      | tags and the team                                                                                                | —                                                                                                                                                                                       |
| `list_landing_pages`, `create_landing_page`                                 | pages                                                                                                            | always a draft; an existing source; a free address                                                                                                                                      |
| `list_outreach_due`                                                         | who is due a message and why; expires old shortlists and handles                                                 | the cadence, consent, opt-outs, 7 days, one open draft, the daily allowance, 50 a list                                                                                                  |
| `queue_message`                                                             | queues one draft under Needs you                                                                                 | everything `list_outreach_due` checks; links only to finder's pages and the school's sites; 200-character subject, 4,000-character body; a direct message 900 characters with the line  |
| `queue_event_messages`                                                      | confirmations or reminders for an event's sign-ups                                                               | skips and counts the uncontactable; the allowance                                                                                                                                       |
| `shortlist_found_students`                                                  | proposes a shortlist                                                                                             | needs the basis; the channel switched on; 1 to 50 people, each with a handle, or on the Web a page and no handle; 5 waiting; 200 a day; 90-day ids (feature 007)                        |
| `enrich_found_prospect`                                                     | saves a profile read on the found channel                                                                        | not opted out; a social-channel find, never one from the Web (feature 007); the field limits                                                                                            |
| `add_found_prospects`                                                       | adds contacts at published work addresses                                                                        | needs the basis; 50 a call; 200 a day; an email on file is skipped; anyone known as found on the Web from the page given as the source is refused (feature 007)                         |

None deletes, merges, sends or publishes.

## Finder — `POST /api/mcp/[tenantKey]/finder`

Server `iblai-finder-public`; key `finder-student-tools`, minted only with the CRM User policy
(setup refuses a platform that cannot limit keys by role).

| Tool                | Requires                                                            | Does                                                                                                                                                         |
| ------------------- | ------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `list_events`       | —                                                                   | up to 20 open, published events, soonest first, in each event's zone                                                                                         |
| `book_visit`        | event, first name, last name, email (phone and texts only if given) | files as the page's form would, logs a visit, sets email consent where empty, drafts a confirmation; the same email twice answers "booked" and files nothing |
| `save_inquiry`      | email, summary (`email_ok: false` is an opt-out)                    | notes "Inquiry in chat" on their record, sets email consent where empty, or opts them out at once (and marks the CRM app's copy)                             |
| `request_counselor` | email, reason, summary                                              | a handoff under Needs you to the routed counselor; one open handoff a person                                                                                 |

No tool returns a person's data or changes an existing prospect's details; the one change a
visitor can make to a person is less contact. Notes are signed "Finder (AI)".
