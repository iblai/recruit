# Feature Specification: Platform switching and running out of credits

**Feature Branch**: `002-platform-switch-and-credits` (nominal: the work lives on iblai/recruit's
`revamp` branch, as feature 001's does)

**Created**: 2026-12-09

**Status**: Draft

**Input**: User description: "update the recruit revamp […] plan using spec kit to use latest new
tenant switcher and credit exhaustion popup"

## Context

Feature 001 already ships the parts of this the SDK gave it: the profile menu's **Organizations**
item opens the sign-in app's chooser in its own tab (auth-08), a tab left behind follows a switch
made in another (auth-09, err-16), and the house dialogs (`UpgradeModal`) render the SDK's plan
picker, contact-your-admin notice and Apple notice from the store (house-19 to house-24). This
feature brings recruit to the SDK's current design for both, as the CRM revamp and vibe-starter
now run them:

- **Switching**: the profile menu offers the chooser to everyone, the hand-back always opens the
  chosen platform, and every other tab follows without losing work in progress.
- **Out of credits**: every refusal for credits, wherever it comes from (the Chief of Staff chat,
  the SDK's settings tabs, recruit's own agent calls), reaches one handler; an admin gets the plan
  picker on the page instead of being sent to the Agentic OS in another tab, and a trial user gets
  the SDK's plan picker instead of the house's one-door dialog.

Checkpoint ids are new (`sw-NN`, `cred-NN`); where this feature changes a feature 001 checkpoint,
it says so under "Changes to feature 001".

## Clarifications

### Session 2026-12-09

Run first without the maintainer (defaults recorded as assumptions), then four answers from the
user, relayed by the coordinator the same day. cred-07 stayed open until the session of 2026-12-11.

- Q: Who counts as an admin when credits run out? → A: `is_admin` on the platform in the address,
  in Admin and User mode alike, as the SDK decides it (FR-C02).
- Q: Which "main" do the billing dialogs name? → A: the SDK's main platform
  (`mainTenantKey` of the subscription config), never a key recruit reads from its own env (FR-C08).
- Q: Does the anonymous public chat change? → A: no; chat-07 stays as it is (Out of scope).
- Q: Does this feature bump the SDK? → A: no; it runs on the pin the branch holds (3.12.0), whose
  web-utils already carries the 402 routing and the chooser unchanged in 4.2.1 (research R1).
- Q: What does an admin in User mode get when credits run out? → A (the user): the same
  change-mode picker; "Add One-Time Credits" turns Admin mode on, then opens Account › Billing. The
  user's reading of constitution IV: the picker is a dialog, not an admin surface, and Admin mode
  is entered only on that explicit click. The maintainer confirmed that reading on 2026-12-11; the
  constitution is not amended (cred-04, cred-05, FR-C03).
- Q: Who sees the profile menu's Organizations? → A (the user): everyone in an unlocked build
  (sw-01). Feature 001's nav-15 changes with it; its spec is updated later (T033).
- Q: What do other open tabs do after a switch? → A (the user): they follow to the new platform's
  Home as soon as the sign-in finishes (on the new session); a tab with unsaved changes or a
  running request stays, shows "You switched to {platform} in another tab." with Go, and follows
  once idle; its writes on the old platform fail loudly (sw-05, sw-09 to sw-11, FR-S03, FR-S05,
  FR-S06).
- Q: What does a trial user, an advertising platform's member, or a refusal carrying a pricing
  table get? → A (the user): the SDK's four-card "Choose Your Plan"; a "why it opened" marker
  beside the shared store flag keeps the house trial gate's "Upgrade for free" (cred-14, FR-C10).

### Session 2026-12-11

- Q: Where does an admin go whose platform has no paywall, so Account shows no Billing tab? → A
  (the maintainer): a notice in recruit that the platform is out of credits and that ibl.ai adds
  them, with Contact ibl.ai opening a message to the support address (`NEXT_PUBLIC_SUPPORT_EMAIL`);
  no other app opens. Its words are proposed in contracts/credits-handler.md for the maintainer to
  confirm (cred-07, FR-C03, FR-C09).
- Q: Does the maintainer confirm the User-mode reading of constitution IV (the picker is a dialog,
  not an admin surface)? → A: confirmed; the constitution is not amended (cred-05, FR-C03).

## User Scenarios & Testing *(mandatory)*

### User Story 1 - An admin out of credits picks or changes a plan on the page (Priority: P1)

An admin of a school's platform asks the Chief of Staff something, or trains a source, and the
platform refuses: the credits are spent. Today recruit opens the Agentic OS in a new tab. Instead
the plan picker opens over the page they were on, marking the plan they hold, so they can change it
or go on to add credits without leaving recruit.

**Why this priority**: the admin is the only person who can end the outage, and every minute in
another app is a minute the school's agents are down.

**Independent Test**: as an admin of a platform with a paywall, make the chat's turn answer 402;
the toast shows and the plan picker opens in place with the current plan marked; Add One-Time
Credits opens Account › Billing, turning Admin mode on first when it was off.

**Acceptance Scenarios**:

1. **Given** an admin on a platform with billing on, **When** the platform refuses a Chief of Staff turn for credits, **Then** the SDK's toast "You've run out of credits. Add credits to continue." shows and the plan picker opens over the same page, in change mode. _(cred-01)_
2. **Given** the picker is open in change mode, **Then** the platform's current plan reads "Current Plan", and a platform still on the free trial of the main platform has no card marked. _(cred-02)_
3. **When** they choose another plan and the platform confirms the change, **Then** the badge and the picker show the new plan without a reload. _(cred-03)_
4. **When** they press Add One-Time Credits, **Then** the picker closes, Admin mode is turned on if it was off, and Account opens on its Billing tab. _(cred-04)_
5. **Given** the admin is in User mode, **When** credits run out, **Then** they get the same picker and stay in User mode until they press Add One-Time Credits. _(cred-05)_
6. **Given** recruit cannot read the platform's plan, **When** credits run out, **Then** a message says recruit couldn’t read the plan, and no picker opens with a guessed plan. _(cred-06)_
7. **Given** an admin on a platform with no paywall, **When** credits run out, **Then** a notice says the platform is out of credits and that ibl.ai adds its credits, and Contact ibl.ai opens a message to the support address; no other app opens. _(cred-07)_

---

### User Story 2 - Every out-of-credits refusal reaches one place (Priority: P1)

Credits are spent by more than the chat: recruit's own drafting, enrichment and outbox turns, and
the SDK's settings tabs all call the platform. Whichever refuses, the person sees the same one next
step once, and the place they acted still says what failed.

**Why this priority**: today a refusal outside the chat shows only a local error; nobody is told
the credits are out or what to do.

**Independent Test**: refuse, with 402, a draft of a landing page, an enrichment and a call made by
an SDK settings tab; each shows its local error and the role's next step once.

**Acceptance Scenarios**:

1. **Given** recruit's own agent call (drafting a page, enriching a prospect, sending from the outbox) is refused for credits, **Then** the local error shows where they acted, as today, and the role's next step opens once. _(cred-08)_
2. **Given** an admin, **When** a call made by an SDK component on recruit's pages (a Recruit settings tab) is refused for credits, **Then** the admin's picker of US1 opens once, and no other app opens. _(cred-09)_
3. **Given** one refusal reaches recruit twice within a second, **Then** the next step opens once. _(cred-10)_
4. **Given** a 402 that is an item paywall's (it names an item or its access), **Then** recruit does not treat it as spent credits. _(cred-11)_
5. **Given** a next step is already open, **When** another refusal arrives, **Then** no second dialog stacks on it. _(cred-12)_

---

### User Story 3 - A member or a trial user out of credits sees their own next step (Priority: P2)

A counselor (a member, not an admin) runs out: they are told their platform is out of credits and
can contact its admin. A user on the free trial, holding only the community platform, an advertising
platform's member, or anyone the refusal hands a pricing table, gets the SDK's "Choose Your Plan"
with the main platform's plans. The house's trial gate (footer rows, sample writes) keeps its
"Upgrade for free" door.

**Why this priority**: the SDK already routes these; this story keeps them right as the admin path
changes around them, and proves each.

**Independent Test**: as a member, refuse a turn for credits: "Your organization has run out of
credits" with Contact Now. With a pricing table in the refusal: "Choose Your Plan" with its plan
cards. Then a trial user's footer row: still "Upgrade for free".

**Acceptance Scenarios**:

1. **Given** a member of a platform (not its admin), **When** credits run out, **Then** the SDK's contact-your-admin notice opens, and Contact Now opens a message to the platform's support address. _(cred-13)_
2. **Given** a refusal carrying a pricing table, or a trial user, **When** credits run out, **Then** the SDK's "Choose Your Plan" opens with the main platform's plan cards, not the house's single "Upgrade for free" door. _(cred-14)_
3. **Given** a member of a platform the platform flags as advertising, **When** credits run out, **Then** they get the same "Choose Your Plan". _(cred-15)_
4. **Given** a desktop or iOS build that may not sell in the app, **When** anyone runs out, **Then** the SDK's Apple notice opens instead of any checkout. _(cred-16)_
5. **Given** a trial user, **When** they press a trial-gated footer row or a sample write after a "Choose Your Plan" was closed, **Then** the house's "Upgrade for free" opens, as house-19 has it. _(cred-17)_

---

### User Story 4 - Switching platforms through the sign-in app's chooser (Priority: P2)

A counselor who works for two schools opens the profile menu's Organizations, picks the other
school in the sign-in app's chooser, and lands on its Home; every other recruit tab they had open
follows once the switch is done, unless it holds work in progress, which it keeps until they are
done; none of them drags the session back or writes to the old school.

**Why this priority**: feature 001 has the switch working; this story opens the item to everyone,
protects work in other tabs and proves the chooser's hand-back in every case the CRM found wrong.

**Independent Test**: with two platforms and two tabs, pick the other in the chooser; the chooser's
tab closes, this tab lands on the other platform's Home, the second tab follows only after the new
session is stored; with an unsaved edit open in the second tab it stays, says so, and follows once
the edit is closed.

**Acceptance Scenarios**:

1. **Given** a signed-in user in an unlocked build, **When** they open the profile menu, **Then** Organizations is offered, whatever number of platforms they hold. _(sw-01)_
2. **When** they press Organizations, **Then** the sign-in app's chooser opens in its own tab, asked to switch and to return to recruit, and the page they were on stays as it was. _(sw-02)_
3. **Given** they close the chooser without picking, **Then** nothing changes: same platform, same session. _(sw-03)_
4. **When** they pick a platform, **Then** this tab is handed the new session and opens that platform's Home. _(sw-04)_
5. **Given** a second recruit tab is open with no work in progress, **Then** it moves to the new platform's Home as soon as the new session is stored, and it never sends the user to sign in again for the old platform. _(sw-05)_
6. **Given** the profile menu's platform row, **Then** it opens platform settings only for that platform's admin (or a person the platform's roles let manage it), never on the community platform; for anyone else it is a label. _(sw-06)_
7. **Given** a locked build, **Then** the menu offers no Organizations item and the row is not shown, as nat-22 has it. _(sw-07)_
8. **Given** the desktop or mobile shell, **When** they press Organizations, **Then** the chooser opens in the app's own window, and its hand-back returns to recruit there. _(sw-08)_
9. **Given** a second tab holding unsaved changes or a running request, **When** the switch finishes, **Then** it stays and shows "You switched to {platform} in another tab." with Go, which opens the new platform's Home. _(sw-09)_
10. **Given** that tab, **When** its changes are saved or discarded and its requests have ended, **Then** it follows to the new platform's Home by itself. _(sw-10)_
11. **Given** that tab, **When** it tries to save on the old platform, **Then** the save fails where they acted with "You switched to {platform} in another tab. Go there, or reload, to carry on.", and nothing is written. _(sw-11)_

---

### Edge Cases

- **The community platform chosen while holding another**: recruit's `/` (auth-05) and the SDK's
  two-platform rule both open the user's own platform instead; this feature keeps that and the
  hand-back is proven on a platform of their own (feature 001's Waiting row "The SDK's two-platform
  rule…" covers the rest).
- **A popup blocker**: the SDK navigates this tab to the chooser instead; the hand-back still opens
  the chosen platform's Home.
- **A switch under way in this tab**: a stale tab never redirects while the SDK's switch lock is
  held (auth-09 stays true).
- **A trial user with one platform presses Organizations**: the chooser lists the community
  platform alone; choosing it changes nothing.
- **A running request finishes with an error after the switch**: the error shows where they acted;
  the tab then follows (sw-10).
- **A refusal while a house dialog is open** (the trial upgrade, the contact notice): nothing new
  stacks (cred-12).
- **A refusal on the community platform's sample**: the sample makes no platform call that spends
  credits, so none arrives; a sample write still opens "Upgrade for free" (cred-17).
- **A refusal on a platform previewed by a non-member**: the preview has no shell and makes no call
  that spends credits.
- **The plan changed in another tab**: the change-mode picker reads the plan when it opens, not
  from a copy.

## Requirements *(mandatory)*

### Functional Requirements

**Out of credits**

- **FR-C01**: Every refusal for spent credits on recruit's signed-in pages MUST reach one handler,
  mounted once per platform page, which asks the SDK for the next step; the anonymous public side
  is not included.
- **FR-C02**: The next step MUST be the SDK's decision: the Apple notice on a build that may not
  sell in the app; for an admin (`is_admin` on the platform in the address, in either mode) the
  admin step of FR-C03; for a trial user, an advertising platform's non-admin or a refusal carrying
  a pricing table, the SDK's "Choose Your Plan"; for everyone else the contact-your-admin notice.
- **FR-C03**: An admin's step MUST open the SDK's plan picker on the page, in change mode, in Admin
  or User mode, marking the platform's current plan (none while the platform is on the main
  platform's free trial); a confirmed change refreshes the plan everywhere recruit shows it; Add
  One-Time Credits closes the picker, turns Admin mode on if it was off, and opens Account on
  Billing. Nothing else changes the mode. On a platform with billing off (no paywall, and not the
  community platform) the step MUST instead be cred-07's notice, in either mode.
- **FR-C04**: The picker in change mode MUST NOT open before the platform's plan is read; a failed
  read MUST say so and open nothing built on a guess.
- **FR-C05**: Recruit's own agent calls (drafting, enrichment, the outbox) and recruit's own REST
  calls MUST keep their local error and also hand a credits refusal to the handler.
- **FR-C06**: The handler MUST drop a repeat of a refusal within one second, and MUST NOT stack a
  dialog on one already open.
- **FR-C07**: A 402 that belongs to an item paywall MUST NOT be handled as spent credits.
- **FR-C08**: Every billing component recruit mounts (the pickers, the credit badge, Account) MUST
  name the SDK's main platform as its main platform, and return a checkout through the sign-in
  page with recruit nested in it.
- **FR-C09**: The admin step of an SDK component outside the chat (a settings tab's refusal) MUST
  be the same as the chat's: no SDK component sends an admin to another app or adds a URL parameter
  recruit ignores.
- **FR-C10**: The shared upgrade flag MUST carry why it opened: recruit's own house gate (trial
  footer rows, sample writes, the setup card, the other house openers) opens "Upgrade for free";
  anything else (a refusal) opens the SDK's "Choose Your Plan". The reason is cleared when the
  dialog closes.

**Switching platforms**

- **FR-S01**: The profile menu's Organizations item MUST open the sign-in app's chooser through the
  SDK (its own tab on the web, the app's window in the shell), offered to everyone in an unlocked
  build, and hidden in a locked one.
- **FR-S02**: The chooser's hand-back MUST open the chosen platform's Home in this tab.
- **FR-S03**: Every other recruit tab without work in progress MUST follow a finished switch to the
  new platform's Home (through `/`, as err-16 has it), triggered by the new session being stored,
  never by a platform key written when a switch only starts, and never while the SDK's switch lock
  is held.
- **FR-S04**: The profile menu's platform row MUST pass the platform's roles to the SDK, so it opens
  settings only for those who may manage the platform.
- **FR-S05**: A tab holding unsaved changes or a running request MUST NOT follow; it MUST show
  "You switched to {platform} in another tab." with Go, in the quiet style of the sample notice,
  and MUST follow by itself once it holds neither.
- **FR-S06**: Once the session is another platform's, a write from a tab still on the old platform
  MUST fail where the user acted with sw-11's message and send nothing to the platform.

**Both**

- **FR-X01**: Every string recruit adds MUST be an English catalog key; words the SDK renders
  ("organization" in its toasts, its contact notice and its menu item) follow the SDK and are
  listed under "Waiting on the Platform and the SDK".
- **FR-X02**: Each checkpoint above MUST be a journey test registered in the journey registry, and
  the registry check MUST read this spec's checkpoints beside feature 001's.

### Changes to feature 001

Feature 001's spec is not amended here (the maintainer's choice, and another session is editing
it). These of its checkpoints change meaning when this feature lands; their journeys change with it,
and their wording in 001's spec follows later (T033):

| 001 checkpoint | Today | After this feature |
| --- | --- | --- |
| nav-15 | the platform switcher shows with two or more platforms | Organizations shows to everyone in an unlocked build (sw-01) |
| house-24 | a 402 with a pricing table opens the upgrade dialog ("Upgrade for free") | the dialog is the SDK's four-card "Choose Your Plan" (cred-14); its journey's locator (`Choose|Change Your Plan`) still holds |
| (none) | an admin's chat refusal opens the Agentic OS in a new tab | the picker on the page (cred-01), or cred-07's notice where the platform has no paywall |
| err-16 | a tab left behind goes to `/` | unchanged, unless it holds work in progress (sw-09) |

### Waiting on the Platform and the SDK

| Waiting on | The app until then | What it needs | Pull request |
| --- | --- | --- | --- |
| "Platform" in the SDK's credit toasts and contact notice | the SDK says "Your organization has run out of credits" and "Pick a plan" in its own words | the SDK's catalog change (with feature 001's FR-243 row) | none yet |
| The SDK exporting its Add Credits dialog | Add One-Time Credits closes the picker and opens Account › Billing, where Add Credits is | `AddCreditsModal` exported, so it can open in place | none yet |
| The SDK's RBAC rule with RBAC off | `checkRbacPermission` lets everyone through when `enableRbac` is false, so recruit turns it on for a non-admin's profile menu: the platform row then follows the roles the SDK loads (sw-06); an admin's menu keeps the build's setting, since the settings' API tab asks for a permission the SDK never loads | an off setting that denies, or the tokens' permission loaded with the rest | none yet |
| The SDK's organization field buttons | Organization settings › Organization shows an edit button beside each field as an icon with no name, which axe's button-name rule fails; sw-06 closes the dialog before its audit | a name on each button, such as "Edit name" | none yet |

### Key Entities

- **Credits refusal**: the platform's 402 for spent credits: its sentence, an optional pricing
  table (only for the account owner on a trial), and where it came from.
- **Next step**: what the person is shown: the Apple notice, the change-mode picker, cred-07's
  notice (an admin whose platform has no paywall), "Choose Your Plan", or the contact notice.
- **Upgrade reason**: why the shared upgrade flag is set: the house gate, or not (a refusal).
- **Platform plan**: the platform's billing answer: plan key, free-trial flag, the platform it
  belongs to; read when the change-mode picker opens.
- **Platform switch**: a chooser round trip: started in one tab, finished when the new session is
  stored, followed by the others once each is idle.
- **Work in progress**: a tab's unsaved changes (an edit form or dialog holding changes) or running
  request (a save, an agent turn, a platform call under way).

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: An admin out of credits reaches the plan picker on the page they were on in one step
  (no new tab, no navigation), in 100 % of the journey runs of cred-01.
- **SC-002**: Every credits refusal the journeys raise (chat, recruit's own calls, an SDK tab) shows
  exactly one next step, never zero and never two.
- **SC-003**: After a switch in one tab, every other open recruit tab without work in progress
  settles on the new platform within 10 seconds of the new session, and none of them ever asks to
  sign in again for the old one.
- **SC-004**: No unsaved change is lost and no write reaches the old platform after a switch, in
  100 % of the journey runs of sw-09 to sw-11.
- **SC-005**: No user-visible string recruit adds says "tenant", and the copy check passes.

## Assumptions

- Billing is on for the hosted platform (recruit's credit badge already assumes it); "billing on"
  for a platform means it shows a paywall or is the community platform, the SDK's own rule.
- An admin in User mode gets the admin's picker and enters Admin mode only by pressing Add One-Time
  Credits (the user's decision; the maintainer confirmed its reading of constitution IV on
  2026-12-11).
- "Unsaved changes" are the edits recruit's own forms and dialogs hold; the SDK's own dialogs (the
  Account sheet, the agent tabs) report none, so a tab showing only those follows.
- The SDK stays at 3.12.0; moving to 4.2.1 is a change of its own that re-runs every journey
  (constitution VI), planned separately.
- The signed-in app refuses all framing, so the SDK's in-iframe chooser hand-off and the embedded
  agent's credits frame never reach recruit.

## Out of scope

- The anonymous public chat and landing pages (chat-07 and its Waiting row stay as they are).
- Spend caps (a 429 the chat handles itself).
- Recruit's own Billing page: Account › Billing is the SDK's and stays the place to add credits.
- The SDK 4.2.1 upgrade.
