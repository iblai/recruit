# Contract: where the SIS shows, and its words

Every string is a key in `messages/en.json`, under `sis` unless said otherwise, written with `’`
and `…`. "SIS", "Invite to the SIS" and "In the SIS" are new words, and every line below is
copy the maintainer confirmed on 2026-12-11 (FR-X01, tasks.md T002). Each surface follows its
page's own language: muted text, outline buttons, no accent (constitution I).

## Application record (`app/(app)/platform/[tenantKey]/applications/[id]/page.tsx`)

- **Status**: one more item in the header's muted line (prospect, school, funnel, deadline),
  shown on an enrolled application and, once Invited or In the SIS, on the student's others:

  | Key | Text |
  | --- | --- |
  | `status.notInvited` | Not invited |
  | `status.invitedBy` | Invited to the SIS · {date} by {name} |
  | `status.invited` | Invited to the SIS · {date} |
  | `status.invitedNoDate` | Invited to the SIS |
  | `status.invitedAs` | Invited to the SIS as {email} |
  | `status.inSis` | In the SIS |
  | `open` | Open in the SIS |
  | `statusFailed` | Couldn’t read the SIS status: {reason} |

  Open in the SIS is a link styled like the line's prospect link, opening the SIS's Students page
  in a new tab. It shows only to an admin, since the SIS opens that page to admins only. The
  page's Spinner waits for the status as it waits for the record, and a failed read shows
  `statusFailed` in the item's place, with no Invite to the SIS (sis-35).
- **Invite to the SIS**: an outline small button with a tooltip, beside Reopen. It shows on an
  enrolled application whose student is Not invited.

  | Key | Text |
  | --- | --- |
  | `invite` | Invite to the SIS |
  | `inviteHint` | Invites them as a student; once they sign up with their email, the SIS lists them |
  | `blocked.noEmail` | Add a primary email first |
  | `blocked.doNotContact` | {name} is marked Do not contact |

  The last two disable it, and the tooltip gives the reason.
- **Confirmation** (`ConfirmDialog`):

  | Key | Text |
  | --- | --- |
  | `confirm.title` | Invite {name} to the SIS? |
  | `confirm.body` | We’ll invite <b>{email}</b> to {platform} as a student; once they sign up with that email, the SIS lists them. The platform emails them only if its notification settings send invitations. |
  | `confirm.submit` | Invite |

  It offers no admin or staff choice in any mode (sis-13). No line says the platform emailed the
  invitation: recruit can't know (FR-A04).
- **Outcome**, where they acted:

  | Key | Text |
  | --- | --- |
  | `sent` | Invited {email} to the SIS |
  | `waiting` | An invitation is already waiting for {email} |
  | `unrecorded` | Invited {email} to the SIS, but it wasn’t recorded on the application: {reason} |
  | `alreadyIn` | {name} is already in the SIS |
  | `failed` | Could not send the invitation |

  A refused right says `crm.forbidden`. `unrecorded` also follows the enroll confirmation (sis-34).

## Enroll, withdraw and reopen confirmations (`components/crm/deals/stage-moves.tsx`)

| Key | Text | When |
| --- | --- | --- |
| `enroll.box` | Also invite {name} to the SIS | a checkbox, checked, below the description: the student is Not invited with no block, and `canInvite` |
| `enroll.whoInvites` | A CRM Manager or an admin invites {name} into the SIS | the same student, and `canInvite === false` |
| `blocked.noEmail`, `blocked.doNotContact` | (above) | the student has that block |
| `statusFailed` | (above) | the status read failed; Confirm still enrolls, and no invitation goes (sis-35) |
| `enroll.notSent` | Marked enrolled, but the invitation wasn’t sent: {reason} | a toast after the move, when the invitation was refused |
| `stays.invited` | {name}’s invitation to the SIS stays: the platform can’t withdraw it. | withdraw or reopen, for an Invited student |
| `stays.inSis` | {name} stays in the SIS; the SIS’s staff end a membership there. | withdraw or reopen, for a student In the SIS |

The lines read as the dialog's description does. The checkbox is the shadcn `Checkbox` the old
invite dialog used. The block is the application's as the move leaves it (data-model, Block
reason). Until the reads are in, the body holds the SDK Spinner at a fixed height, as the merge
dialog's list does (`min-h-40`), and Confirm alone is disabled.

## Applications table (`app/(app)/platform/[tenantKey]/applications/page.tsx`, `components/crm/deals/deals-table.tsx`)

The SIS column and the selection column show while Status is Enrolled or All statuses. The board
gets neither.

| Key | Text | Where |
| --- | --- | --- |
| `column` | SIS | the column's header, after Status |
| `cell.invited` | Invited · {date} | a row with a dated record, in the table's muted text |
| `cell.invitedNoDate` | Invited | a row with a record without a date |
| `bulk.selectAll` | Select all {count} that match | a quiet text button above the table, once the page's rows are all selected |
| `bulk.button` | Invite to the SIS ({count, plural, one {# student} other {# students}}) | an outline small button closing the toolbar, while anything is selected |
| `applications.table.selectPage` | Select this page’s applications | the selection column's header checkbox, its accessible name (added 2026-12-11) |
| `applications.table.selectRow` | Select {title} | each row's checkbox, its accessible name (added 2026-12-11) |

Changing the funnel, status, filters or search clears the selection. Turning the page keeps it.

**Bulk dialog** (a `Dialog`, as the withdraw reason's):

| Key | Text | Phase |
| --- | --- | --- |
| — | the SDK Spinner | reading |
| `bulk.readFailed` | Couldn’t read the selected students: {reason} | a failed read; nothing is sent (sis-36) |
| `bulk.title` | Invite {count, plural, one {# student} other {# students}} to the SIS? | confirming |
| `bulk.skipped` | {count, plural, one {# student} other {# students}} skipped: | confirming, followed by one line per reason |
| `bulk.reason.notEnrolled` / `.noEmail` / `.doNotContact` / `.invited` / `.inSis` | not enrolled / no primary email / Do not contact / already invited / already in the SIS | confirming and the summary |
| `bulk.progress` | Inviting {done} of {total}… | sending |
| `bulk.stop` | Stop | sending |
| `bulk.done` | Invited {count, plural, one {# student} other {# students}} to the SIS | the summary |
| `bulk.notInvited` | Not invited | the summary: a list heading, then one row per student, with their reason |
| `bulk.unrecorded` | Invited, but not recorded: {reason} | the summary, for that student |
| `bulk.stopped` | Stopped: {reason} | the summary after a 403 or Stop |
| `bulk.reason.waiting` / `.notSent` | already waiting / not sent | the summary (added 2026-12-11) |
| `bulk.reasonLine` | {count} {reason} | confirming, one line per reason under `bulk.skipped` (added 2026-12-11) |
| `bulk.left` | {count, plural, one {# student} other {# students}} not sent | the summary after Stop: `bulk.stopped`'s reason (added 2026-12-11) |

## Prospect page (`app/(app)/platform/[tenantKey]/prospects/[id]/page.tsx`)

- **Removed**: Invite to platform, its tooltip, Invite as admin, and
  `components/crm/people/person-invite-dialog.tsx`, with the keys `prospects.invite.*`,
  `prospects.record.invite`, `prospects.record.inviteHint` and `prospects.record.inviteBlocked`
  (sis-32), and `prospects.record.needsEmail` and `prospects.record.alreadyLinked`, which only
  `inviteBlocked`'s rule reads.
- **Moved**: `prospects.invite.alreadyLinked` becomes `prospects.link.alreadyLinked`, the Link to
  user dialog's refusal (`components/crm/people/person-link-user-dialog.tsx`), with its words.
- **Header**: the status chip goes where the Inactive chip sits.
  - A linked prospect shows In the SIS, with Open in the SIS for an admin, in place of Inactive
    (sis-27, pro-21). A prospect retired by a merge keeps Inactive.
  - Invited shows `status.invited…`.
  - Not invited shows `prospectNotInvited`, "Not invited · Invite from <application>", with the
    application's title as a link.
  - A prospect with no enrolled application and no record shows nothing.
  - For someone the platform doesn't let list applications (a CRM Inviter), only In the SIS shows;
    the records aren't read (sis-37).
  - A failed read shows `statusFailed` in the chip's place.
  - "Linked to platform user #N" stays.

## Settings › About (`messages/en.json`, `settings.about.crmRoles`)

| Key | Today | Proposed |
| --- | --- | --- |
| `manager.mandate` | …and inviting prospects to the ibl.ai platform. | The director of admissions. Everything a User can do, plus changing funnels, stages and sources, and inviting enrolled students into the SIS. |
| `inviter.mandate` | Reads prospects and sends platform invitations — nothing else. … | Reads and lists prospects, and sends nothing in recruit. Suited to a front-desk or student-ambassador account. |

## Agents (`lib/mcp/tools.ts`)

The `mark_enrolled` description ends "It sends no invitation into the SIS: a person invites the
student from the application." Its result gains `sis: "No invitation sent: a person invites the
student into the SIS from the application in recruit."`, true whatever the student's status. These
are the agents' words, in the tool file, not in the catalog.
