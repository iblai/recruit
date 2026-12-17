# Data model: Admit students into the SIS

Recruit stores one thing, the invitation record, in the platform's deal metadata. Everything else
here is read from the platform or derived in the browser (`lib/recruit/sis.ts`, contract
`sis-invitation.md`).

## Invitation record (deal metadata `sis_invitation`)

| Field | Type | Value |
| --- | --- | --- |
| `email` | string | the address the platform invited: a 201's `invitation_email`, or the prospect's primary email for a 409 |
| `sent_at` | ISO 8601 string or `null` | a 201's `created`, else the time the answer came; `null` for a 409 |
| `sent_by` | number or `null` | the inviter's user id (`useSession().userId`); `null` for a 409 |
| `sent_by_name` | string or `null` | the inviter's display name when they sent it; `null` for a 409 |

- **Where**: on the application acted on (US1), or on each selected application of the student
  (US2) (research R3).
- **Write**: `PATCH /api/crm/deals/{id}/metadata/` with `{ sis_invitation: { …all four… } }`,
  never part of the object, because the merge would keep a stale field. A `null` deletes its
  field, so a 409's record is stored as `{ email }` and reads with the other three `null`.
  Recruit never deletes a record. A newer invitation for another email replaces it (sis-29).
- **Read** (`readSisRecord`): an object whose `email` is a non-empty string. Anything else reads
  as no record and isn't shown. A `sent_at` that doesn't parse shows without a date.
- **Sample**: `lib/recruit/sample/data.ts` holds one, dated, on an enrolled application (sis-30).

## SIS status (derived, never stored)

Inputs:

- The prospect: `platform_user`, `primary_email`, `metadata.opted_out` and `name`, from
  `GET /persons/{id}/`.
- The student's records: every `sis_invitation` on their applications, from
  `GET /deals/?person=<id>&metadata__has_key=sis_invitation`, every page, read only when
  `canListApplications` holds (below). Without it, the status is `in-sis` from the prospect
  alone, or none, and nothing shows (sis-37).

| Status | Rule, in order | Shows |
| --- | --- | --- |
| `in-sis` | `platform_user` is set | "In the SIS", and Open in the SIS for an admin when the SIS's address is known |
| `invited` | a record's `email` equals `primary_email`, both trimmed, ignoring case | the newest matching record: "Invited to the SIS · <date> by <name>", "Invited to the SIS · <date>" when it has no sender, or "Invited to the SIS" when it has no date |
| `not-invited` | otherwise | "Not invited"; with `stale`, the newest record for another email: "Invited to the SIS as <old email>" |

"Newest" orders by `sent_at`, and a record without one counts as oldest.

A read that fails gives no status: its place shows "Couldn’t read the SIS status: <reason>", and
nothing offers an invitation (sis-35).

**Transitions**:

| From | To | When |
| --- | --- | --- |
| `not-invited` | `invited` | a 201 or a 409 is recorded |
| `invited` | `in-sis` | the platform links the prospect: the student joined |
| `not-invited` | `in-sis` | a link with no record: a counselor's Link to user (pro-37), an account that already existed, an invitation sent from the SIS and accepted |
| `invited` | `not-invited` | the primary email changes; the record stays, as `stale` |

`in-sis` is final in recruit. Recruit doesn't follow the membership after the join (spec
Assumptions).

**Where it shows** (FR-A06):

- the prospect's page;
- every enrolled application of the student;
- their other applications once the status is `invited` or `in-sis`.

## Block reason

`sisBlock(deal, person, status)` returns the first reason that applies, in this order, or `null`.

| Reason | Rule | On the application | In the bulk confirmation |
| --- | --- | --- | --- |
| `not-enrolled` | `deal.status !== "won"` | no button (sis-11) | "not enrolled" |
| `in-sis` | status `in-sis` | no button; the status shows (sis-08) | "already in the SIS" |
| `invited` | status `invited` | no button; the record shows | "already invited" |
| `no-email` | `primary_email` empty once trimmed | disabled: "Add a primary email first" (sis-09) | "no primary email" |
| `do-not-contact` | `person.metadata.opted_out === true` | disabled: "<name> is marked Do not contact" (sis-10) | "Do not contact" |

The enroll confirmation opens before the move, so it reads the application as the move leaves it:
`sisBlock({ status: "won" }, person, status)`, where `not-enrolled` never applies (sis-15, sis-33).

## Invite outcome

What one invitation came to, from the platform's answer (research R2):

| Outcome | Answer | Recorded | Bulk run |
| --- | --- | --- | --- |
| `sent` | 201 | yes, with `sent_*` | counted as invited |
| `waiting` | 409 | yes, the email only | counted as already waiting, listed |
| `in-sis` | 422 | no; the status is read again | listed as already in the SIS |
| `forbidden` | 403 | no | the run stops |
| `failed` | any other refusal, or no connection | no | listed with the platform's message |

A sent invitation whose record failed is still `sent`. Where the user acted it reads "Invited
<email> to the SIS, but it wasn’t recorded on the application: <reason>" (sis-34), and in a bulk
run "Invited, but not recorded: <reason>". The application reads Not invited until the student's
next invitation meets the 409 and records it (sis-22, sis-34).

## Permission to invite

`canInvite(permissions, tenantKey, isAdmin)`:

- `true` for an admin;
- else the RBAC map's `/platforms/<key>/` `can_crm_invite === true`;
- `undefined` while the map has no entry for the platform: the store starts it as `{}`, and a
  failed read leaves it so (`usePermissionsLoaded()` tells which).

It decides the enroll confirmation's box only (research R6).

## Permission to list applications

`canListApplications(permissions, tenantKey, isAdmin)`, read the same way with the flag
`can_view_crm_deals` (`Ibl.CRM/Deals/list`). It decides whether the status reads the student's
records and enrolled application (research R12, sis-37).

Open in the SIS shows only to an admin (`useSession().isAdmin`), since the SIS opens its Students
page to admins only (research R7).

## Bulk plan

- **Input**: the selected applications as `{ id, person, person_name, status }`, from the table's
  rows or from every matching page; and, for each distinct student, their prospect and records.
- **Output** (`planBulk`):
  - `invite`: one `{ person, name, email, deals }` per student, where `deals` holds the ids of their
    selected enrolled applications, the ones the record goes on;
  - `skipped`: one `{ person, name, reason }` per student, the reason from the table above;
  - `counts`: students to invite, and students skipped by reason.
- **Rules**:
  - A student is one entry however many of their applications are selected (sis-21).
  - A student with a selected enrolled application is planned on those applications alone.
  - A student whose selected applications are all open or withdrawn is skipped as
    `not-enrolled`.

## Bulk run

```text
reading ──► confirming ──► sending {done, total} ──► finished
   │                          │
   └─► failed (a read)        └─► stopped (403, or Stop)
```

- **reading**: the Spinner, while the students' prospects and records are read. **failed**:
  "Couldn’t read the selected students: <reason>", and nothing is sent (sis-36). **confirming**:
  the counts, with Confirm and Cancel.
- **sending**: one student at a time, each record written before the next invitation, with Stop.
  Leaving the page stops it the same way (sis-22).
- **finished** or **stopped**: the summary. It names those invited and lists every student not
  invited with their reason: skipped, refused, already waiting, already in the SIS, not recorded.
  A 403 says the permission message and what was sent before it (sis-23).

## SIS address

| Function | Value |
| --- | --- |
| `config.sisUrl()` | `NEXT_PUBLIC_SIS_URL` without trailing slashes, or `""` |
| `sisRedirect(sisUrl, key)` | `<sis>/platform/<key>`; `undefined` without an address, over 255 characters, or holding `?`, `&` or `#` |
| `sisStudentsUrl(sisUrl, key)` | `<sis>/platform/<key>/students`; `undefined` without an address |
