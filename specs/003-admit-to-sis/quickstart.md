# Quickstart: proving admission into the SIS

## 1. Before starting

- The other session's uncommitted changes are committed (research R18), and `git status` is
  clean.
- Feature 002's T003 has landed, or this feature carries it (R16).
- The maintainer has chosen the journey's leftovers (plan, Complexity Tracking), and before the
  hand-over has confirmed the new words (contract `surfaces.md`), as tasks.md's T002 records. No
  default stands.
- Test accounts exist (`pnpm e2e:accounts`) on the throwaway platform: the admin, a CRM Manager
  (`PLAYWRIGHT_MANAGER_*`), a CRM User (`PLAYWRIGHT_MEMBER_*`) and a CRM Inviter
  (`PLAYWRIGHT_INVITER_*`), each in its own Chrome profile, signed in by hand (constitution VI).
- The build under test sets `NEXT_PUBLIC_SIS_URL`. Production names `https://sis.iblai.me`.

## 2. Gates

| Gate | What it checks here |
| --- | --- |
| `pnpm typecheck` | |
| Lint | the `lint` script run as `rtk proxy ./node_modules/.bin/oxlint --max-warnings 0`, because the Bash hook rewrites `pnpm lint` |
| `pnpm format:check` | |
| `pnpm copy:check` | |
| `pnpm test:coverage` | `lib/recruit/sis.ts`, `lib/iblai/config.ts`, `lib/mcp/tools.ts` and `lib/recruit/sample/data.ts` at ≥ 95 % lines each; `__tests__/journey-coverage.test.ts` among the tests |
| `pnpm e2e:coverage` | now reading every spec's checkpoints; sis-26 is retired and appears nowhere |
| `pnpm e2e:coverage --complete` | every checkpoint of each spec with one registered (a spec not started is named, not failed), and the floors: 6 checkpoints per 1,000 app lines, 95 % of app lines reached |
| `pnpm build` | |

## 3. Journeys

Run against the build that would ship, on the throwaway platform, with `E2E` records and
`e2e-sis-<run>-<n>@example.com` addresses. A student's account comes from the `sis` fixture's
SCIM call (research R17), never from an inbox.

**`sis`**, in the order the checkpoints build on each other:

| Who | What runs | Expected | Checkpoints |
| --- | --- | --- | --- |
| CRM Manager | enroll an application with the box | it reads Invited | sis-15 |
| CRM Manager | the button on another student | "Invited … to the SIS", and the record shows who and when | sis-01 to sis-03 |
| | the fixture makes that student's account | the prospect is linked within 90 s; the application reads In the SIS and offers no invitation; the admin's Open in the SIS points at `<sis>/platform/<key>/students`, and the CRM Manager sees none; the platform's users list them with neither admin nor staff | sis-06, sis-08, SC-005 |
| CRM Manager | one refusal routed with `page.route` (a 400 with a message, then one with none) | the platform's message, then "Could not send the invitation", where they acted; nothing reads Invited | sis-04 |
| CRM Manager | invite an account made beforehand | it joins at once | sis-07 |
| | an invitation the fixture sent first | the 409 reads "already waiting" with no date | sis-05 |
| CRM Manager | a student without an email, then one marked Do not contact | the button is disabled with its reason | sis-09, sis-10 |
| CRM Manager | open and withdrawn applications | they show nothing | sis-11 |
| CRM Manager | change a student's email after the invitation | it reads "Invited to the SIS as <old>", and the button is back | sis-29 |
| CRM Manager | link an Invited student's prospect to the CRM Manager's own account, as pro-37 links the member's | it reads In the SIS | sis-28 |
| CRM Manager | the record write routed to fail, from the button and from the enroll box | "…but it wasn’t recorded on the application", the application reads Not invited, and a second press records it as already waiting | sis-34 |
| CRM Manager | the records read routed to fail | the application says the status couldn’t be read and offers no button; the enroll confirmation says it in the box's place and still enrolls | sis-35 |
| CRM User | the button | the permission message | sis-12 |
| CRM User | the enroll confirmation | the who-invites line, with no box | sis-33 |
| CRM User | a bulk run | it stops at the first refusal | sis-23 |
| Admin in Admin mode | the confirmation | no admin or staff choice; the request body holds neither | sis-13 |
| CRM Manager | the spec's twelve applications | 8 to invite and 3 skipped by reason; one invitation for the student selected twice; the summary agrees; a second run invites nobody | sis-17 to sis-21 |
| CRM Manager | one refusal routed with `page.route`, as house-24 routes its own | that student is listed with the platform's reason, and the rest are sent | sis-20 |
| CRM Manager | one record write routed to fail, Stop mid-run, then run again | the second run invites only the rest and records the unrecorded student as already waiting; a third invites nobody | sis-22 |
| CRM Manager | the students' reads routed to fail | "Couldn’t read the selected students…", and no request reaches `/invite/` | sis-36 |
| CRM Manager | withdraw, then reopen, an Invited student's application | the confirmations note that the invitation stays | sis-16 |
| CRM Manager | the table and the prospect page | the table's column, "Invited" alone on the undated record; the prospect page's status and no Invite to platform | sis-25, sis-27, sis-32 |
| CRM Inviter | a linked prospect, then an invited one | In the SIS, then no status and no permission message; no records read | sis-37 |
| tool layer | `tools.call(key, "mark_enrolled", …)`, as cos-05 calls its tools | the `sis` line; no tool sends an invitation | sis-31 |
| community platform | a press of each Invite to the SIS | the upgrade opens, and no request reaches `/invite/`; the sample shows each status | sis-14, sis-24, sis-30 |

**Re-run** the journeys this feature changes:

- `app`: app-08, app-12, app-31, app-33, app-34, app-35, app-43;
- `pro`: pro-21; pro-33 to pro-36 are gone;
- `set`: set-24;
- `mem`: mem-12;
- `cos`: mark_enrolled;
- the community sample's journey.

**After the run** the sweep removes the `E2E` prospects, retired ones included, and their
applications. The invitations and the students' accounts are left as T002 chose (plan, Complexity
Tracking).

Since constitution 4.0.0 these checkpoints are driven in Chrome through `claude --chrome`, not run
by Playwright: their tests are the written steps, a request a step routes is answered by a
`window.fetch` patch in the page, and a fixture's platform call is made from a script that prints
no token. The hand-over names the pass: the build, the checkpoints driven, the pages and the
findings.

## 4. Touch test

Through `claude --chrome`, in the Chrome profile kept for tests, one action at a time
(constitution VI), as the CRM Manager, signed in by hand:

1. On an enrolled application, press Invite to the SIS, then Cancel.
2. On Applications with Status Enrolled, select a row, press the toolbar's Invite to the SIS, then
   Cancel at the confirmation.
3. Open a prospect: it shows its status, and no Invite to platform.

Expected:

- The console is clean, and nothing scrolls sideways at 390 px, or at the narrowest width the
  window reaches, named in the report.
- Measured with `getBoundingClientRect`:
  - Invite to the SIS shares the actions cluster's row (its top and bottom), the cluster ending on
    the card's content edge, and the status item's top sits on the muted line's. At 390 px the
    cluster wraps under the title and starts on its left edge.
  - The header's selection checkbox and every row's start on one vertical line.
  - The toolbar's Invite to the SIS ends on the table's right edge, where the toolbar's right
    cluster ends without it.
