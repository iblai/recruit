# Feature Specification: The app and its public agent are named Finder, and nothing keeps the earlier name

**Feature Branch**: `008-rename-to-finder` (nominal: no branch is cut; the checkout is on feature
007's branch, `007-web-channel-apify-connectors`)

**Created**: 2026-12-29

**Status**: Draft

**Input**: User description: "rename [the earlier name] to Finder pls", then, on a plan that kept
the names platforms have stored, "nothing keeps [the earlier name] pls", and his answers of
2026-12-29 under Clarifications. This spec never spells the earlier name: it is the word this
feature removes, in its capitalised, lowercase and upper-case forms and in the ordinary English
words built on it.

## Context

One name stood for two things: the app, and the agent prospective students talk to without
signing in. Since feature 006 a saved search describes anyone, students and customers alike, and
the name no longer says what the app does. Both become **Finder**.

The earlier name was in 315 files when this was written: in what people read, in the names of
files, folders, routes and code, in names each platform has stored (the scope its records are
filed under, the key its settings sit under, the names of its agents, tool servers and keys), in
the app's address, repository and installed identity, in ordinary words of the copy and of the
agents' instructions, and through seven features of spec history.

The maintainer's rule is that nothing keeps it. So the app does not read, recognise or redirect
anything under the earlier name, and a platform that used the app before crosses over once, by a
script the maintainer runs, which is given the earlier name as an argument and so never spells
it either. The platform lets an app move its settings and rename its agents and tool servers; it
does not let a record change the app it is filed under. So a platform's settings and agents
cross over, and its records stay behind.

## Clarifications

### Session 2026-12-29

- Q: The earlier name is the app's and the public agent's. Which becomes Finder? → A: Both.
- Q: How deep, beyond the text people read? → A: First "visible text and code names", then,
  shown the list of names that would stay, "nothing keeps [the earlier name] pls": code names and
  the names platforms have stored change too.
- Q: The domain, the repository's address, the desktop identifier, the sign-in return scheme and
  the package name live outside the repo or on installed devices. → A: All change, the domain
  included. Until the maintainer has made the domain and renamed the repository, the native
  shells load a dead address and the README's links answer not found; he accepted that.
- Q: How far does "nothing" reach beyond stored names? → A: All of it: the ordinary words, the
  history (features 001 to 007, the folder of feature 001, released changelog entries), and the
  workspace folder.
- Q: Finder can no longer see what a platform filed under the earlier name. How do existing
  platforms cross over? → A: A one-time move script, run per platform, deleted after the last one.
  Not a clean break, and not a change to the platform.
- Q: The platform's API cannot move a record to another app (the record's app is read-only) and
  cannot delete the earlier settings key (it can only be emptied). How do a platform's prospects,
  schools, applications and pages get into Finder's scope? → A: "Leave records behind": the
  script moves settings, agents and tool servers only. Each platform opens with no prospects or
  pages; `pnpm seed:demo` refills the demo platform and the tutorial's page is made again by
  hand. The earlier records stay on the platform, out of Finder's reach, until someone moves or
  deletes them on the platform's side. Not a copy through the API, and not a platform change.
- Q: Which word replaces the ordinary words? → A: Outreach where people read it or for teams,
  admissions where it is about applying, with every changed sentence listed for him to confirm
  or change (contracts/words.md, FR-V03).
- Q: The knowledge base files each fact under a path that is part of its id. Move the earlier
  facts? → A: No. The workspace folder becomes `finder/`, new facts go under `finder`, the
  earlier ones stay where they are.
- Q: Does the work go through Spec Kit, and when? → A: Yes, as feature 008, now, on this branch.
- Decided while writing, not asked: a platform that crossed over is proven by checkpoints of its
  own (`mov-`), since the journey registry wants an id on every scenario. A first message
  written with an earlier closing line is recognised by its shape, whatever it called the team,
  so no earlier wording is kept in the code (FR-V04). The move leaves the two keys of the earlier
  name until Re-sync has made the new ones, so the public agent's tools never stop (FR-M08). The
  move refuses a platform where someone asked not to be contacted under the earlier name:
  leaving that record behind would make Finder forget it, and Principle VII lets a restriction
  only tighten (FR-M03). Students found on a social channel keep theirs either way, on their
  copy in the CRM app.
- Q: (after the first Chrome pass, 2026-12-29) The demo platform already held a Chief of Staff's
  id under Finder's key, saved by a setup pressed on the new build before the move, so the move
  refused it. A flag that lets the earlier settings take its place, or a one-off command that
  empties it by hand? → A: The flag, `--replace` (FR-M11, mov-10).
- Found by the move's first real run, 2026-12-29: the demo platform holds two people who asked not
  to be contacted under the earlier name, and the move refused it, as written here that morning.
  A refusal leaves such a platform no way across, so the move carries those people into Finder's
  scope with the mark instead (FR-M03, mov-11). The author's change, for the maintainer to
  overturn; nobody else is copied.

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Everyone reads Finder, and a platform holds Finder's names (Priority: P1)

A counselor signs in and the app is Finder: in the browser tab, in the sidebar, on every page,
in the address of the public agent's page. A visitor on a school's page is greeted by Finder. An
admin who sets the agents up finds them on the platform as Finder and Finder Outbox, with tool
servers and keys named for Finder, and the records the app files are filed under Finder's own
scope. A platform that has nothing under Finder's names, because it is new or because it has not
crossed over yet, opens as a platform never set up.

**Why this priority**: it is the rename. Everything else in this feature serves it.

**Independent Test**: on a throwaway platform never used with the app, open every sidebar page
as an admin and as a member, set up both agents, then read the platform's own lists of agents,
tool servers and keys.

**Acceptance Scenarios**:

1. **Given** a signed-in admin, **When** they open each page of the sidebar, **Then** the browser tab's title ends `ibl.ai/finder`, the sidebar's row for the public agent reads Finder, and that row opens `/platform/<platform>/finder` under the heading Finder. _(ren-01)_
2. **Given** a platform where an admin sets up the Chief of Staff, Finder and the mail connector with this build, **When** the platform's own lists are read, **Then** the public agent is named Finder and the mail relay Finder Outbox, the tool servers are `ibl.ai/finder tools` and `ibl.ai/finder public tools` at `/api/mcp/<platform>` and `/api/mcp/<platform>/finder`, and the keys are `finder-tools` and `finder-student-tools`. _(ren-02)_
3. **Given** a platform that used the app under the earlier name and has not crossed over, **When** an admin opens it with this build, **Then** it reads as a platform never set up: no prospects, schools or applications, the setup cards for both agents, no error, and none of its earlier records. _(ren-03)_

---

### User Story 2 - A platform's settings and agents cross over once (Priority: P1)

The maintainer deploys Finder and, for each platform that used the app before, runs one command
with the platform's key and the earlier name. A dry run first tells him what would move and what
would stay behind. The real run moves the platform's settings, renames its public agent, its mail
relay and its tool servers, renames the mark on people the app found, and tells him what moved
and what is left: the two keys of the earlier name, which still serve the agents, the emptied
settings key, and the count of records that stay under the earlier name. He presses Re-sync for
each agent, runs the command again, and it removes those keys. The school's admins find their
agents, branding and switches as they were, and a visitor's chat link opens the same chat. Its
prospects and pages are not in Finder: the platform starts its records again.

**Why this priority**: without it every existing platform opens as one never set up, with a
second pair of agents made beside the first when an admin sets up again.

**Independent Test**: set a throwaway platform up on the build before this feature with the demo
workspace, both agents, the mail connector and a published page; deploy this build; run the
command dry, then for real, press Re-sync twice, run it again; read the platform's own lists and
open the app, the chat and the page's address.

**Acceptance Scenarios**:

1. **Given** a platform with settings, agents and records under the earlier name, **When** the command runs with `--dry-run`, **Then** it lists what it would move and the count of each kind of record that would stay behind, and the platform is unchanged. _(mov-01)_
2. **Given** the same platform, **When** the command runs, **Then** the settings sit under Finder's key and the earlier key holds nothing, the mark on found people's copies in the CRM app carries Finder's name, the public agent is Finder and the mail relay Finder Outbox, each tool server and channel connector carries Finder's name with the two tool endpoints at their new addresses, and the report names as left the two earlier keys, the emptied settings key and the count of records under the earlier name. _(mov-02)_
3. **Given** the platform after that run, **When** an admin opens Settings, the Chief of Staff's tab, Finder's page and Connectors, **Then** branding, the time zone and sending window, both agents, the mail connector, the allowed sites, the handoffs and each channel's switch read as they did before, while Schools, Applications and Landing pages read as on a platform with no records yet and Prospects holds only the people carried for Do not contact. _(mov-03)_
4. **Given** the platform after that run, **When** a visitor opens the chat at `/chat/<platform>`, **Then** it answers as before and greets “Hi, I’m Finder, an AI agent for <institution>. Ask me about programs, costs, deadlines or visiting.”, and a page published before the move says it is not available at `/p/<platform>/<slug>`. _(mov-04)_
5. **Given** the platform after that run, **When** an admin presses Re-sync for the Chief of Staff and for Finder and the command runs again, **Then** each agent has its tools, the two earlier keys are gone, and the command names what only the platform can remove: the emptied settings key and the records under the earlier name. _(mov-05)_
6. **Given** a platform that already holds settings under Finder's key, **When** the command runs without `--replace`, **Then** it refuses, names the agents each key holds and the flag, and changes nothing. _(mov-06)_
7. **Given** a run the platform refuses part-way, **When** it stops, **Then** it names the step, what had moved and what had not, and a second run finishes the move without doing anything twice. _(mov-07)_
8. **Given** a public agent whose greeting an admin has rewritten, **When** the command runs, **Then** the greeting is kept as written, while one still at its default is rewritten for Finder. _(mov-08)_
9. **Given** a platform with nothing under the earlier name, or a credential the platform refuses, **When** the command runs, **Then** it says so and writes nothing. _(mov-09)_
10. **Given** a platform where both keys hold settings, **When** the command runs with `--replace`, **Then** the earlier settings take the place of everything Finder's key held, and the report names each agent and tool server that key had named, which stay on the platform for the maintainer to delete. _(mov-10)_
11. **Given** people who asked not to be contacted under the earlier name, **When** the command runs, **Then** each is in Finder's scope with who they are and the mark, once however often it runs; one who wrote in again since the deploy keeps the record they have, marked; and nobody else is copied. _(mov-11)_
12. **Given** a credential that may not list the platform's keys, **When** the command runs, **Then** it finishes all the same, naming the two earlier keys as left and how to remove them; and a run that stops says whether it had written anything. _(mov-12)_

---

### Edge Cases

- **Between the deploy and a platform's move** its admins see a Finder never set up and its
  public agent's tools answer nothing. The move follows the deploy at once; nothing in the app
  bridges the gap.
- **A platform's records stay behind.** Prospects, schools, applications, activities, tags, pages
  and their sign-ups stay under the earlier name, where no build of Finder reads them, and a
  page published before the move says it is not available. The demo platform is refilled with
  `pnpm seed:demo`; a real platform's records wait for a move on the platform's side.
- **Someone asked not to be contacted** under the earlier name: the move carries them into
  Finder's scope with the mark, and their other records stay behind like everyone's (mov-11). A
  student found on a social channel also keeps the mark on their copy in the CRM app.
- **An admin set Finder up on an unmoved platform**, so two sets of agents exist: the move
  refuses (mov-06). The maintainer deletes one set, or runs it with `--replace` to keep the
  earlier one (mov-10).
- **An address under the earlier name**, the page's or the tool endpoint's, is not a route: it
  answers as any unknown address does, with no redirect.
- **A first message drafted before this feature** and still waiting closes with an earlier line.
  Its review, what is copied and what is saved as sent carry the new line once (FR-V04).
- **A school's own site** that embeds the chat, and every shared link and printed code, points at
  the earlier domain. They keep working for as long as the maintainer keeps that domain serving
  the app; the path of every public address is unchanged.
- **An installed desktop or mobile app** stays on a device as a second app under its earlier
  identity, loading the earlier domain. Nothing removes it.
- **What the browser kept** under the earlier name (the Admin mode choice, the offline copy) is
  not read: each starts as on a first visit. The worker drops an offline copy made under any
  earlier name, recognising it by the shape of its name.
- **What the SDK keeps per app** on the platform under the app's name starts empty under Finder.
- **Free text already on the platform**, a note saying who found someone, a record's source,
  stays as written. The app reads neither.

## Requirements *(mandatory)*

### Functional Requirements

**The name**

- **FR-N01**: Every string a person reads MUST name the app and the public agent Finder: the
  catalog, the agents' greeting and instructions, the tool descriptions, the web manifest, the
  offline page, the README, the docs and the scripts' own output (ren-01).
- **FR-N02**: No file, folder, route, identifier, catalog key, test or comment in the repo MAY
  contain the earlier name. The page of the public agent is `/platform/[tenantKey]/finder` and
  its tool endpoint `/api/mcp/[tenantKey]/finder`; the earlier addresses are not routes, and
  nothing redirects from them.
- **FR-N03**: The names the app gives a platform MUST be Finder's: the scope `finder` on every
  CRM request, settings under `apps.finder`, the mark `finder_found`, the keys `finder-tools` and
  `finder-student-tools`, the source `finder-chat`, the agents Finder and Finder Outbox, the tool
  servers `ibl.ai/finder tools`, `ibl.ai/finder public tools` and `ibl.ai/finder · <channel>`,
  and the name the app gives the SDK (ren-02).
- **FR-N04**: The app MUST NOT read, recognise, fall back to or write anything under the earlier
  name. A platform with nothing under Finder's names is a platform never set up (ren-03).
- **FR-N05**: The names outside the repo MUST follow in every file that carries them: the
  address `finder.iblai.me`, the repository `iblai/finder`, the package `ibl-finder`, the
  desktop identifier `ai.ibl.finder`, the sign-in return scheme `iblai-finder`, the window and
  launcher name Finder, and the committed Android and Apple projects.
- **FR-N06**: Checkpoint ids keep their prefixes. They are ids, cited in the knowledge base and
  the specs, and none spells the earlier name.

**The words**

- **FR-V01**: The ordinary words built on the earlier name MUST go from the copy, the agents'
  instructions, the tool descriptions and the code's own names.
- **FR-V02**: Where people read it, or for a team, the word is outreach: “This is the outreach
  team at <institution>.”, “Your outreach team’s chief of staff”. Where it is about applying, it
  is admissions: the Admissions section of a prospect's details, “the AI admissions agent of
  <school>”. A sentence neither fits is reworded.
- **FR-V03**: Every changed sentence MUST be listed, before and after, in `contracts/words.md`,
  the earlier word shown there as `▢`, and the maintainer confirms or changes each before it
  ships.
- **FR-V04**: A first message's closing line as it read before, whatever it called the team,
  MUST be recognised by its shape, so a waiting draft shows, copies and is saved with the current
  line once. No earlier wording is kept in the code.

**The move**

- **FR-M01**: One command,
  `pnpm move:app --platform <key> --username <admin> --from <earlier name> [--dry-run]`, MUST move
  a platform. It takes the credential on hidden input, as `pnpm seed:demo` does, and
  keeps it nowhere.
- **FR-M02**: Every earlier name it looks for MUST be made from `--from`; the script holds no
  literal of it.
- **FR-M03**: Before any write it MUST refuse a platform that already holds settings under
  Finder's key (mov-06, mov-09). A restriction is never left behind: each person who asked not to
  be contacted under the earlier name MUST be carried into Finder's scope, with who they are and
  the mark, exactly once; one already there by the same email is marked instead (mov-11).
- **FR-M04**: It MUST write the platform's settings under Finder's key and empty the earlier one,
  and rename the mark on found people's copies in the CRM app. Beyond FR-M03's people it MUST NOT move,
  copy or delete a CRM record: the records under the earlier name stay, and it reports how many
  of each kind
  (mov-02, mov-03).
- **FR-M05**: It MUST rename the public agent and the mail relay, rewrite a greeting that is
  still the earlier default and keep one an admin wrote, rename each tool server and channel
  connector, and point the two tool endpoints at their new addresses (mov-02, mov-04, mov-08).
- **FR-M06**: `--dry-run` MUST report the same list and write nothing (mov-01).
- **FR-M07**: It MUST stop at the first refusal, saying which step, what moved and what did not,
  and MUST be safe to run again: a step already done is skipped (mov-07).
- **FR-M08**: It MUST leave the two keys of the earlier name while no key of Finder's exists,
  naming them as left, and remove them once Re-sync has made Finder's. Every run ends by naming
  what only the platform can remove (mov-05). A credential that may not list keys MUST NOT stop
  it: the keys are named as left, with how to remove them; and a dry run that stops MUST say
  that nothing was written (mov-12).
- **FR-M09**: It MUST NOT rewrite free text on the platform.
- **FR-M10**: The script and its tests are deleted once the last platform has moved.
- **FR-M11**: With `--replace` it MUST NOT refuse a platform whose two keys both hold settings:
  it empties Finder's key, writes the earlier settings there, and names in its report each agent
  and tool server Finder's key had named and the earlier settings do not. It deletes none of
  them (mov-10).

**The record**

- **FR-H01**: Features 001 to 007, the constitution and the released changelog entries MUST read
  with Finder's names and the new words; the folder of feature 001 is
  `specs/001-bootstrap-finder`, and every link into it follows.
- **FR-H02**: A citation of something outside the repo that carries the earlier name is made
  another way: a remote branch by its commit, a knowledge-base entry by its id.
- **FR-H03**: Feature 001's route inventory MUST name the two routes of FR-N02.

**The proof**

- **FR-X01**: A search for the earlier name, in any case, over the tree and over the tracked
  paths MUST print nothing. The same search is run before the change, to show it prints, and a
  search for the new name after it, to show the search reads the tree.
- **FR-X02**: The platform behaviours the move rests on are settled before it is built (Waiting
  on the Platform and the SDK): two were refuted by reading and changed this spec, and two stand
  as read, proven by the move's first run on a platform, which stops at a refusal.

### Changes to earlier features

| Was | Becomes |
| --- | --- |
| Feature 001: the public agent's page and tool endpoint under the earlier name | `/platform/[tenantKey]/finder`, `/api/mcp/[tenantKey]/finder` (FR-N02, FR-H03) |
| Feature 001: the app's scope, settings key, agent, server and key names | Finder's (FR-N03) |
| Feature 001: the greeting names the agent by the earlier name | “Hi, I’m Finder, an AI agent for <institution>. …” |
| Feature 001: the details section of a prospect headed by the earlier word | Admissions (FR-V02) |
| Feature 001: the native shell's name, identifier and return scheme | Finder, `ai.ibl.finder`, `iblai-finder` (FR-N05) |
| Feature 006: the first message's closing line names the team by the earlier word (srch-10) | “This is the outreach team at <institution>. …” |
| Feature 006: the line naming the admissions team is taken away from a waiting draft (srch-11) | any earlier closing line is, whatever it called the team (FR-V04) |
| Feature 007: a channel's connector is named for the app by the earlier name | `ibl.ai/finder · <channel>` |

### Waiting on the Platform and the SDK

Read in the DM (`v2`@`c41e15450`). Nothing was written to a platform to settle them.

- **A record cannot change its app.** Every CRM serializer declares the record's app with a
  read-only field (`crm/serializers/_validators.py`, `AppField`, there since the app scope
  itself), and a test of the platform's says a body's app is ignored. Moving a platform's
  records is therefore the platform's: one admin-only command that renames an app on a platform.
  Until it exists, records stay behind (FR-M04).
- **A metadata key cannot be removed.** The platform's merge stores `null` as `null` and never
  deletes a key (`core/views/platform.py`, `update_dict`). The earlier settings key stays, holding
  nothing; the same platform command would remove it.
- **An agent's settings write takes a new name and display name**
  (`ibl_ai_mentor/views/mentor_views.py`, `MentorSettingsView`). Read, not driven.
- **A tool server's update takes a new name** (its serializer lists `name` as writable). Read,
  not driven.

### Key Entities

- **A platform's settings for the app**: one subtree of the platform's metadata, under the app's
  name. It holds the ids of the agents and tool servers, branding and every switch.
- **The app's scope**: the name every CRM record of the app is filed under, apart from the CRM
  app's own records.
- **The earlier names**: every name a platform holds that is made from the app's earlier name:
  the scope, the settings key, the found mark, two keys, two agents, the tool servers and channel
  connectors. The move renames all but the scope and the settings key, which only the platform
  can.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: A search for the earlier name over the repo, in any case, finds nothing: no file,
  no path.
- **SC-002**: After its move a platform has every setting, agent and tool server it had, under
  Finder's names, and its chat answers at the address it had.
- **SC-003**: A platform crosses over with two runs of one command and two presses, in under
  five minutes.
- **SC-004**: While a platform crosses over, its public agent's tools never stop answering once
  the first run has finished.
- **SC-005**: Every sentence whose words changed was confirmed by the maintainer before it
  shipped.
- **SC-006**: No person using the app, signed in or not, reads the earlier name on a platform
  set up with this build.
- **SC-007**: No one who asked not to be contacted is forgotten by a move: each is in Finder's
  scope, marked, when it ends.

## Assumptions

- The two platform behaviours that stand as read hold. The move's first run proves or refutes
  each, and a refusal stops it with nothing half-done that a second run cannot finish.
- No platform that crosses over holds records anyone needs in Finder today: the demo platform is
  refilled, and a platform with real records waits for the platform's own move.
- The maintainer makes `finder.iblai.me`, keeps the earlier domain serving the same deployment,
  sets the app's public address, renames the repository and remakes the Windows test
  certificate. None is this feature's to do.
- Few platforms used the app before, and each crosses over within minutes of the deploy.
- A platform's records under the earlier name are never touched by this feature, so a
  platform-side move stays possible at any time.
- The sign-in app needs no registration of the new address or scheme, as it needed none before.
- The knowledge base keeps the earlier facts under their project; the workspace `CLAUDE.md`
  says where, once the maintainer writes the line proposed to him.

## Out of scope

- Moving, copying, joining or deleting a platform's records, and removing its emptied settings
  key: the platform's, by a command it does not have yet.
- Rewriting free text already on a platform.
- Any change to the platform or the SDK.
- The domain, the repository, the product page, the certificate and the installed apps.
- Retaking the tutorial's screenshots and checking the icons, which no search can read.
- Other repos of the workspace whose names resemble the earlier name.
