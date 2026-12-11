# Contract: the invitation into the SIS

## `lib/recruit/sis.ts` (pure, ≥ 95 % lines)

```ts
export const SIS_KEY = "sis_invitation";

export interface SisRecord {
  email: string;
  sent_at: string | null;
  sent_by: number | null;
  sent_by_name: string | null;
}
export type SisStatus =
  | { kind: "in-sis" }
  | { kind: "invited"; record: SisRecord }
  | { kind: "not-invited"; stale?: SisRecord };
export type SisBlock = "not-enrolled" | "in-sis" | "invited" | "no-email" | "do-not-contact";
export type InviteOutcome = "sent" | "waiting" | "in-sis" | "forbidden" | "failed";

readSisRecord(metadata: Record<string, unknown> | undefined): SisRecord | null;
sisRecordPatch(email: string, sent?: { at: string; by: number | null; byName: string | null }):
  { [SIS_KEY]: SisRecord };
sisStatus(person: Pick<Person, "platform_user" | "primary_email">, records: SisRecord[]): SisStatus;
sisBlock(deal: Pick<Deal, "status">, person: Pick<Person, "primary_email" | "metadata">,
  status: SisStatus): SisBlock | null;
canInvite(permissions: object | undefined, tenantKey: string, isAdmin: boolean): boolean | undefined;
canListApplications(permissions: object | undefined, tenantKey: string, isAdmin: boolean):
  boolean | undefined;
inviteOutcome(err: unknown): Exclude<InviteOutcome, "sent">;
sisRedirect(sisUrl: string, tenantKey: string): string | undefined;
sisStudentsUrl(sisUrl: string, tenantKey: string): string | undefined;
planBulk(rows: BulkRow[], students: Map<string, { person: Person; records: SisRecord[] }>): BulkPlan;
```

The rules are the data model's. `inviteOutcome` maps `errorStatus(err)`:

| `errorStatus(err)` | Outcome |
| --- | --- |
| 409 | `waiting` |
| 422 | `in-sis` |
| 403 | `forbidden` |
| anything else | `failed` |

The message the user sees is `apiErrorMessage(err, "Could not send the invitation")`
(`lib/crm/errors.ts`). `canInvite` reads the map as `settingsAccess` does (`lib/crm/pipelines.ts`),
with the flag `can_crm_invite`, and `canListApplications` the same way, with `can_view_crm_deals`:
no entry for the platform reads as `undefined`, since the store starts the map as `{}` and a
failed read leaves it so. `usePermissionsLoaded()` tells a failed read from one not in yet.

## `lib/recruit/use-sis.ts` (hooks; the journeys exercise them)

- `useSisStatus(personId?: string, options?: { enrolled?: boolean })` → `{ status, person,
  enrolled, isLoading, error }`. It reads:
  - `useGetPersonQuery(personId)`;
  - `useListDealsQuery({ person, metadata__has_key: SIS_KEY, page_size: 50 })`, every page,
    when `canListApplications` is true;
  - with `options.enrolled`, for the prospect page only, `{ person, status: "won", page_size: 1 }`
    for `enrolled`, the application to invite from, under the same rule.

  Each is skipped while `personId` is undefined. `status` is `undefined` while a read is loading,
  after one fails (`error` holds it), and when the records aren't read and the prospect isn't
  linked (sis-35, sis-37). RTK Query's cache shares the reads between the record, its dialogs and
  the prospect page.
- `useInviteToSis()` → `invite({ person, deals }) => Promise<{ outcome: InviteOutcome; email:
  string; message?: string; unrecorded?: string }>`. It sends one invitation, then writes the
  record on each of `deals`, in order, for `sent` and `waiting`.
  - A failed record write leaves the outcome as it is and sets `unrecorded` to the write's
    message; the caller shows `sis.unrecorded` (sis-34).
  - It never toasts; the caller says the outcome where the user acted.
  - It refuses with no request when `useSampleMode()` holds. The callers check that first and open
    the upgrade.
- `useBulkSisInvite()` → `{ state, read(rows), send(), stop() }`: the bulk run of the data model,
  built on `useInviteToSis().invite`.
  - Students are read four at a time, with `dispatch(crmApi.endpoints.getPerson.initiate(id))` and
    the records list. A failed read ends the run in `failed` with its message, before anything is
    sent (sis-36).
  - `stop()` takes effect after the student being sent, and so does leaving the page.

## Calls

| Call | When | Body or parameters |
| --- | --- | --- |
| `POST /api/crm/persons/{id}/invite/` | each invitation | `{ redirect_to }` when `sisRedirect` gives one, else `{}`; never `is_admin`, `is_staff` or `enrollment_config` |
| `PATCH /api/crm/deals/{id}/metadata/` | after a `sent` or `waiting` outcome, once per application to record on | `sisRecordPatch(email, sent)` |
| `GET /api/crm/persons/{id}/` | the status, and each student of a bulk run | — |
| `GET /api/crm/deals/?person=&metadata__has_key=sis_invitation` | the student's records, when `canListApplications` | `page_size=50`, every page |
| `GET /api/crm/deals/?person=&status=won` | the prospect page's enrolled application, when `canListApplications` | `page_size=1` |
| `GET /api/crm/deals/?…` (`tableParams`) | "Select all that match" | the table's own query, every page |
| `POST /api/crm/deals/{id}/won/`, `PATCH …/stage/`, `PATCH /api/crm/persons/{id}/` | the enroll confirmation, unchanged | — |

All are in production, and all go through `lib/crm/api.ts` as it stands. On the community
platform, every read has its sample answer (`lib/recruit/sample/respond.ts`) and no write is made.

## The enroll confirmation (`components/crm/deals/stage-moves.tsx`)

`useStageMoves(run)` keeps its signature. For an `enroll` or `won` ask:

```text
open → useSisStatus(deal.person) + canInvite + usePermissionsLoaded
     → Spinner in a fixed-height body until all are in (confirmDisabled; Cancel stays enabled)
     → sisBlock({ status: "won" }, person, status)
     → box | who-invites line | block reason | nothing     (surfaces.md)
     → a failed read: statusFailed in the box's place; Confirm enabled, no invitation (sis-35)
confirm → run(markWon | moveStage) → close → enrollProspect
        → box checked? invite({ person, deals: [deal.id] })
                       → toast: sent | waiting | unrecorded | "Marked enrolled, but the invitation wasn’t sent: <reason>"
```

The box's state resets each time the dialog opens. A `lost` or `reopen` ask reads the same status,
under the same Spinner rule, and passes the note of surfaces.md to `LostDialog`'s `note` or to
`ConfirmDialog`'s `children`. `ConfirmDialog` and `LostDialog` each gain `confirmDisabled`, which
disables Confirm alone: their `loading` disables Cancel too.
