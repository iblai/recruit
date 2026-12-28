# Research: the app and its public agent are named Finder

Read on 2026-12-29 from this checkout at `08b7ab0` and the DM at iblai-dm-pro `c41e15450` (the
`dm/v2` checkout). DM paths are under `web/`. Nothing was written to a platform: the platform
`iblai.env` names is on hosted `iblai.app` and carries the README's live example, and the two
behaviours that mattered most were settled by reading.

## R1. A record cannot change the app it is filed under

- **Decision**: the move leaves every CRM record where it is (FR-M04).
- **Evidence**: `ibl-dm-core-apps/ibl-dm-crm-app/crm/serializers/_validators.py:31-43`:
  `class AppField(serializers.CharField)`, "The record's app, read-only", built with
  `super().__init__(read_only=True, **kwargs)`. Each of the nine record serializers declares
  `app = AppField()` (activities, deals, lead_sources, organizations, persons, pipelines,
  saved_views, tags, web_forms). `crm/tests/test_app_scope.py:205`:
  `test_create_stamps_the_callers_app_and_ignores_a_body_app`. The field came with the app scope
  itself (`b493b2e7a`, 2026-10-16), so production has it. Recheck:
  `git grep -n -A9 'class AppField' c41e15450 -- '*crm/serializers/_validators.py'`.
- **Trap**: no serializer lists `app` under `read_only_fields`, and `perform_update` pins no
  scope (`crm/views/base.py:266`), which reads as though a write could move a record. The plan
  of 2026-12-29 said so and was wrong: the field's own class is what makes it read-only.
- **Alternatives considered**: a copy through the API, record by record (ids, created dates,
  stage history and a page's sign-ups are lost: the maintainer declined it); a platform command
  that renames an app (faithful, but a DM change with its own review and release: declined for
  now, and still possible later since nothing here touches the records).

## R2. A metadata key cannot be removed

- **Decision**: one `PUT` writes the settings under Finder's key and `null` under the earlier
  one. The earlier key stays, holding nothing, and every report names it.
- **Evidence**: `ibl-dm-core-apps/ibl-dm-core-app/core/views/platform.py:592-602`, `update_dict`:
  a dict merges into the stored dict, anything else is assigned, `d[k] = v`, so `null` is stored
  as `null`. Knowledge base `0b86cc61`, `1c8bc4a4`, rechecked at `c41e15450`:
  `git grep -n -A10 'def update_dict' c41e15450 -- '*core/views/platform.py'`.
- The app's reader already treats an emptied key as absent (`lib/finder/org-settings.ts`, the
  settings reader), and a `null` subtree reads as no settings.

## R3. An agent's settings write takes a new name (read, not driven)

- `ibl-ai-apps/ibl-ai-mentor-app/ibl_ai_mentor/serializers/mentor_serializers.py`,
  `MentorSettingsRequestSerializer`: `mentor_name`, `display_name`, `proactive_response`.
  `views/mentor_views.py`, `MentorSettingsView`: `if mentor_name: mentor.name = mentor_name`
  (4768) and `mentor_settings_obj.display_name = display_name` (4790).
- The agent's id (`unique_id`) is what the app stores and what the chat's address carries; a new
  name changes neither.
- Proven by the move's first run: step 4 of [contracts/move.md](./contracts/move.md) reads the
  name back and stops when it did not change.

## R4. A tool server's update takes a new name (read, not driven)

- `MCPServerSerializer` lists `name`, `description` and `url` among its fields and none of the
  three under `read_only_fields`; setup already moves a server's `url` with `PATCH`
  (`lib/finder/agent-setup.ts`, the `server` step).
- A connector's name is what the platform keys an agent's connectors by, and OpenAI's label is
  made from it (knowledge base `bf70fc40`). Each keeps a name of its own after the rename.
- Proven by the move's first run, as R3.

## R5. The closing line, by shape

- **Decision**: `lineBefore` gives way to a matcher of any earlier closing line: the text
  `This is the <one word> team at ` followed by the rest of the current line. `withLine` takes
  every such line out and puts the current one at the foot once (FR-V04).
- **Why**: feature 006 kept the wording before it as a literal so a waiting draft would not show
  two lines. Its own wording is now the earlier one, and a literal of it would keep the earlier
  word in the code. The shape covers both, and any later change of the team's word.
- **Checked against**: `lib/finder/follow-ups.ts` `withLine` and `shownDraft`, the two callers.
  A line that only resembles it (another institution, another channel) does not match, because
  the rest of the line is compared whole.

## R6. The pass

- The earlier name appears in 28 word shapes. Four are ordinary words and their forms, handled
  sentence by sentence ([contracts/words.md](./contracts/words.md)); four are citations of
  things outside the repo ([contracts/names.md](./contracts/names.md)); every other shape is the
  name itself inside an identifier, a path or a sentence, and three case-preserving rules cover
  them all, compound identifiers included.
- Order matters: citations, then words, then the three rules, then `a` before a vowel, then the
  paths. A check between the second and third steps lists any form of the ordinary words that no
  sentence rule caught.
- Specs 004 and 005 are untracked, so a copy is taken to `/tmp` before the pass and deleted
  after the audit.
- `oxfmt` formats the README and the code (`.oxfmtrc.json` leaves out `specs/**`, `.specify/**`,
  `CHANGELOG.md`, `public/sw.js`, `src-tauri/gen/**`); import order and table padding follow from
  `pnpm format` on the changed files.

## R7. The journey registry

- `e2e/scripts/check-journey-coverage.mjs` reads the route inventory from feature 001's spec by
  its path (`ROUTES_SPEC`), and `__tests__/journey-coverage.test.ts` names the same path. Both
  follow the folder.
- A scenario of any spec must cite a checkpoint id; an id may be proven by a file that names it
  (`proof`) instead of heading a test, as the native shell's are. The move's unit tests are such
  a proof.

## R8. The native shell

- The installable name is in eight places and the generated Android and Apple projects are
  committed (knowledge base `136a5c54`). The identifier is also the Android package, so its
  three Kotlin files move to `ai/ibl/finder`; the Cargo package names the Apple project's
  folders and scheme.
- Checked here: `cargo fmt --check`, `cargo test`, `pnpm shell:smoke`. Not here: the Apple,
  Android and Windows builds.

## R9. What the SDK does with the app's name

- `currentSPA?: string` (`@iblai/web-containers` types): a free string, compared in lower case
  with a platform's custom domains and used as the key of display settings saved per app.
  Nothing of the app's own is read through it; what the SDK saved under the earlier name is not
  read again.

## R10. Who must not be forgotten

- A person's opt-out is `metadata.opted_out` on the app's own record. For a student found on a
  social channel it is also a tag on their copy in the CRM app, which `syncCrmCopy` reads when
  they are kept again (`lib/finder/crm-app.ts`). For anyone else it exists nowhere but the
  record, which stays behind.
- **Decision**: the move carries each of them into Finder's scope with the mark (FR-M03,
  mov-11): a made record, or the mark on the record they already have there by the same email.
  A person's list takes `primary_email` and `metadata__has_key` as filters
  (`crm/filters/persons.py`), and `PATCH /persons/<id>/metadata/` merges.
- **Trap**: the first decision was to refuse such a platform, on the reading that the demo
  workspace has no such person. The seed has none; the demo platform held two, and its first real
  run stopped there with no way across.

## R11. What reading the demo platform showed (2026-12-29)

- `pnpm probe` and the move's dry run both stop at their first authenticated call: the platform
  answers `401 Invalid token` to the token in `iblai.env`. The public metadata read before it
  passed and the move reached its check, so the platform holds settings under the earlier name.
  A dry run needs the maintainer's own credential (T027).
- The probe's checks that need no credential pass for the new address: the platform answers
  `https://finder.iblai.me` on the session and token routes and takes a chat frame from it. The
  address itself answers 404 until the domain exists (T026).
- The maintainer's dry run of the move that evening, with an API key: every read answered (the
  metadata, the overview, people by `metadata__has_key`, an agent's settings, a tool server,
  the notes by `metadata__has_key`), finding 2 people to carry, one tool server and 10 notes.
  `GET /api/core/platform/api-tokens/` answered 401 "Authentication credentials were not
  provided.": that route takes a session, not a key. The command then printed its list under
  "Changed before it stopped" although a dry run writes nothing, and the author read it as a real
  run until the platform's metadata showed otherwise. Both are fixed (mov-12). R3 and R4 stay
  unproven until a real run.
- The maintainer's real run followed, and the platform's own lists, read with the e2e admin's
  session, prove R3 and R4: the public agent is named and displayed "Finder" with its greeting
  rewritten, the mail relay "Finder Outbox", the Chief of Staff's tool server "ibl.ai/finder
  tools" at the new address, and the settings sit under Finder's key with the earlier key
  `null`. Two people were carried with the mark and its time, both test leftovers. Re-sync made
  `finder-tools`; the two earlier keys are still listed, since an API key cannot remove them.
