# Contract: the move

```text
pnpm move:app --platform <key> --username <admin> --from <earlier name> [--dry-run] [--replace]
```

- `--platform`: the platform's key. `--username`: the admin the credential belongs to, which the
  agents' routes carry in their address. `--from`: the earlier name, lower case, the only place
  it is ever given. `--dry-run`: read, report, write nothing. `--replace`: when Finder's key
  already holds settings, the earlier ones take their place.
- The credential is asked on hidden input, or read from a pipe: a platform admin's API key, or
  `Token <session token>`. It is kept nowhere and never printed (`scripts/credential.ts`, shared
  with `scripts/seed-demo.ts`).
- The app's public address comes from `NEXT_PUBLIC_APP_URL`, as `pnpm probe` reads it, and must
  be https: the two tool endpoints are pointed at it.
- Exit codes: 0 done, or nothing to do; 1 refused or stopped; 2 wrong arguments.

## The earlier names, all made from `--from`

| Name | Made as |
| --- | --- |
| scope; settings key | `<from>`; `apps.<from>` |
| found mark | `<from>_found` |
| keys | `<from>-tools`, `<from>-student-tools` |
| agents | `<From>`, `<From> Outbox` |
| a default greeting | the app's own greeting with `<From>` where it says Finder, for any institution |
| tool servers and connectors | a name or description holding `ibl.ai/<from>` |

Finder's side of each comes from the app's own constants, never from a second literal.

## Steps

Each step reads before it writes and is skipped when already done (FR-M07).

1. **Read** the platform's metadata. Nothing under either key: say so, exit 0 (mov-09).
2. **Check**, only while the earlier key holds settings:
   - Finder's key already holds settings: refuse (mov-06), unless `--replace` was given, in
     which case note each agent and tool server it names that the earlier settings do not
     (mov-10);
   - note the counts that stay behind: prospects, schools, open applications, open activities.
3. **Who asked not to be contacted** (mov-11), while the earlier key holds settings: the people
   of the earlier scope with the mark are read; each not carried yet is made in Finder's scope
   with their name, addresses, numbers, own id and the app's fields, and `carried_from` naming
   the record they came from. One already in Finder's scope by the same email is marked instead.
   Never their school, their counselor or their activities.
4. **Settings**: one `PUT` with the settings under `apps.finder` and `null` under `apps.<from>`.
   With `--replace` a `PUT` of `null` under `apps.finder` goes first, since the platform merges a
   write into what is there.
5. **Agents**: for the public agent and the mail relay named in the settings, when the name is
   still the earlier one, `PUT` the new name and display name, then read it back; a greeting
   that is the earlier default is rewritten for the institution in the settings (mov-08).
6. **Tool servers**: for each id in the settings (two tool servers, a connector for each
   channel), `PATCH` the name and description that hold the earlier name, and for the two tool
   servers the address.
7. **The found mark**: each activity of the CRM app's own records marked `<from>_found` is
   written again with `finder_found` in its place.
8. **Keys**: an earlier key is deleted only when Finder's key of the same kind exists; otherwise
   it is named as left, with the press that replaces it. Listing keys takes a session: with an
   API key the platform answers 401, and the move names both keys as left instead of stopping
   (mov-12).
9. **Report**: what moved, what was already done, what is left that a press removes (the keys),
   what only the platform can remove (the emptied settings key and the records counted in
   step 2), and what `--replace` displaced.

`--dry-run` runs steps 1 and 2 and prints what steps 3 to 8 would do (mov-01).

## Refusals

| When | It says | Writes |
| --- | --- | --- |
| The platform refuses the credential | the status, and that nothing was read | nothing |
| Both keys hold settings, without `--replace` | which agents each names, and the flag | nothing |
| The app's address is missing or not https | which variable to set | nothing |
| The platform refuses a step | the step, what had moved, what had not, and that a second run finishes it; in a dry run, that nothing was written | nothing further |

## What it never does

Beyond the people of step 3 it moves, copies and deletes no CRM record. It rewrites no free
text, prints no name, address or token, and touches nothing on the platform that the settings do not name (FR-M04, FR-M09).

## Checkpoints

| Id | Proven by |
| --- | --- |
| mov-01, mov-02, mov-06 to mov-12 | `__tests__/move-app.test.ts`, against a stubbed platform and a neutral earlier name |
| mov-03, mov-04, mov-05 | `e2e/journeys/mov.journey.spec.ts`, driven in Chrome on a platform the maintainer has moved |
