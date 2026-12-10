# Feature Specification: Admit students into the SIS

**Feature Branch**: `003-admit-to-sis` (nominal: the work lives on iblai/recruit's `revamp` branch, as
features 001's and 002's do)

**Created**: 2026-12-10

**Status**: Draft

**Input**: User description: "add the functionality to admit students into SIS (invite?)"

## Context

Recruit's work ends when a student commits and their application closes as enrolled. The school's
next system is the SIS, ibl.ai's student information system, which runs on the same platform.
Nothing carries a committed student from one to the other today: someone tells the SIS's staff,
who invite the student again by hand.

The SIS has one way in, and it is an invitation. It lists as a student every member of the
platform who is neither an admin nor staff, so admitting a student into the SIS means inviting
them to the school's platform as a student; nothing in the SIS itself is called. Recruit already
sends that invitation from a prospect's page (feature 001's Invite to platform, pro-33 to pro-36),
but tied to no application, recorded nowhere and one person at a time. This feature makes the
invitation the funnel's last step: sent by staff from an enrolled application, recorded on it,
followed until the student joins, and sent to a whole class at once. The prospect page's Invite to
platform goes, so this is the one invitation recruit sends.

What the platform does with the invitation, in its production release (6.16.1):

- It invites the student's email, and emails them only when the platform's notification settings
  send invitation emails, which its seeded settings don't. Signing up with that email makes them a
  member of the platform, with nothing more to accept, whether or not the email went.
- A person who already has an ibl.ai account under that email joins at once.
- Once they join, the platform links their prospect to their account and retires the prospect,
  which leaves Prospects and the pickers (feature 001's Waiting row "Prospects linked to a user
  staying on the list"); their applications stay.
- A waiting invitation can't be withdrawn or sent again, and nothing in an invitation to the
  platform enrolls the student in a course.

Checkpoint ids are new (`sis-NN`); where this feature changes a feature 001 checkpoint, it says so
under "Changes to feature 001".

## Clarifications

### Session 2026-12-10

The draft asked three questions, and the user answered them the same day; the other defaults stand
as assumptions.

- Q: Which applications may be invited into the SIS? → A: Only those closed as enrolled, in any
  funnel. The enroll confirmation offers the invitation, checked, and an enrolled application not
  yet invited keeps its own Invite to the SIS (FR-A01, sis-11, sis-15).
- Q: What does an admission carry? → A: The invitation alone. The SIS's staff fill in the school
  record in the SIS, and courses on joining wait on the platform (FR-A10).
- Q: What becomes of feature 001's Invite to platform on a prospect's page? → A: It goes, with
  Invite as admin. The prospect's page shows the student's SIS status and points to the enrolled
  application (FR-A11, sis-27, sis-32).

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Invite a committed student into the SIS from their application (Priority: P1)

A student commits, and the counselor closes their application as enrolled. The same confirmation
invites them into the SIS, or the counselor presses Invite to the SIS on the enrolled application
later. The platform invites the student to the school's platform; once they sign up with that
email they are a student in the SIS, and the application says who invited them, when, and that they
have joined.

**Why this priority**: it is the hand-over itself. Without it every committed student is entered
again by hand in the SIS, and a student can fall between the two.

**Independent Test**: on a throwaway platform, as a CRM Manager, mark an `E2E` application
enrolled with the invitation checked, for a prospect whose email belongs to no account; the
application reads Invited. Create a password account with that email by script: the SIS lists the
student, and the application reads In the SIS.

**Acceptance Scenarios**:

1. **Given** an application closed as enrolled, whose prospect has a primary email, isn't marked Do not contact and is Not invited, **Then** it shows Invite to the SIS with the hint "Invites them as a student; once they sign up with their email, the SIS lists them". _(sis-01)_
2. **When** they press it, **Then** "Invite <name> to the SIS?" / "We’ll invite <email> to <platform> as a student; once they sign up with that email, the SIS lists them. The platform emails them only if its notification settings send invitations." asks first. _(sis-02)_
3. **When** they confirm and the platform confirms the invitation, **Then** "Invited <email> to the SIS" shows, and the application reads "Invited to the SIS · <date>" with who sent it. _(sis-03)_
4. **Given** the platform refuses, **Then** "You don’t have permission to do that" shows for a refused right, else the platform's message, else "Could not send the invitation", where they acted; the application does not read Invited. _(sis-04)_
5. **Given** an invitation is already waiting for that email (sent from the SIS, or from a prospect's page before this feature), **When** they invite, **Then** "An invitation is already waiting for <email>" shows, and the application reads Invited to the SIS without a date it doesn’t know. _(sis-05)_
6. **Given** the student has signed up with the invited email, **When** the application is next opened, **Then** it reads "In the SIS", with Open in the SIS for an admin when recruit knows the SIS's address (FR-A09). _(sis-06)_
7. **Given** the prospect's email already belongs to an ibl.ai account, **When** the invitation is sent, **Then** they join at once, and the application reads In the SIS once the platform has linked them. _(sis-07)_
8. **Given** the prospect is already linked to an account on the platform, **Then** the application reads In the SIS and offers no invitation. _(sis-08)_
9. **Given** the prospect has no primary email, **Then** Invite to the SIS is disabled with "Add a primary email first". _(sis-09)_
10. **Given** the prospect is marked Do not contact, **Then** Invite to the SIS is disabled with "<name> is marked Do not contact". _(sis-10)_
11. **Given** an open or withdrawn application, **Then** it offers no Invite to the SIS. _(sis-11)_
12. **Given** a CRM User, **When** they press Invite to the SIS, **Then** the platform's refusal shows the permission message. _(sis-12)_
13. **Given** an admin in Admin mode, **Then** the confirmation offers no admin or staff choice: the student joins as a student. _(sis-13)_
14. **Given** the community platform, **When** anyone presses Invite to the SIS, **Then** the upgrade path opens and nothing is sent. _(sis-14)_
15. **Given** the enroll confirmation (Mark enrolled, the stepper's Enrolled stage, a card dropped on Enrolled) for a student who is Not invited, opened by someone the platform lets invite, **Then** it holds "Also invite <name> to the SIS", checked; confirming closes the application as enrolled, then sends the invitation, and a refused invitation reads "Marked enrolled, but the invitation wasn’t sent: <reason>" and leaves Invite to the SIS on the application. _(sis-15)_
16. **Given** that confirmation opened by someone the platform doesn't let invite (a CRM User), or for a student without a primary email or marked Do not contact, **Then** it holds no box and says in its place why no invitation goes: "A CRM Manager or an admin invites <name> into the SIS", or sis-09's or sis-10's reason. _(sis-33)_
17. **Given** an application whose student is Invited or In the SIS, **When** they withdraw or reopen it, **Then** the confirmation says the invitation, or the student's place in the SIS, stays, and that the SIS's staff end a membership there. _(sis-16)_
18. **Given** the Chief of Staff is asked to invite a student into the SIS, **Then** it answers that a person invites from the application, and nothing is sent. _(sis-31)_
19. **Given** a prospect's page, **Then** it offers no Invite to platform and no Invite as admin: recruit invites only from an enrolled application. _(sis-32)_
20. **Given** the platform confirms the invitation but recruit can't record it on the application, **Then** "Invited <email> to the SIS, but it wasn’t recorded on the application: <reason>" shows where they acted (the button or the enroll confirmation); the application reads Not invited, and inviting again finds the invitation waiting and records it (sis-05). _(sis-34)_
21. **Given** the student's SIS status can't be read, **Then** the application shows "Couldn’t read the SIS status: <reason>" in the status's place and no Invite to the SIS, and the enroll confirmation shows it in the box's place, still enrolls, and sends no invitation. _(sis-35)_

---

### User Story 2 - Invite a whole class at once (Priority: P2)

At the end of a cycle the office hands over the class: tens to hundreds of students. A counselor
narrows the Applications table to them, selects them, and invites them all in one action. Every
student's outcome is reported, and nobody is invited twice.

**Why this priority**: one at a time (US1) works for a few students; a class handed over by hand
is where students get missed.

**Independent Test**: select twelve `E2E` enrolled applications, among them one whose prospect has
no email, one marked Do not contact, one already invited, and two of the same prospect, and
invite: the confirmation counts 8 students to invite and 3 skipped by reason, the summary agrees,
and a second run invites nobody.

**Acceptance Scenarios**:

1. **Given** the Applications table listing enrolled applications (Status Enrolled or All statuses), **When** a member selects applications (a row, every row on the page, or every application the filters match), **Then** Invite to the SIS shows in the toolbar with the number of students. _(sis-17)_
2. **When** they press it, **Then** the confirmation says how many students will be invited and how many are skipped, by reason: not enrolled, no primary email, Do not contact, already invited, already in the SIS. _(sis-18)_
3. **When** they confirm, **Then** progress shows ("Inviting 12 of 80…"), and the summary reads "Invited N students to the SIS" and lists every student not invited, with the reason. _(sis-19)_
4. **Given** the platform refuses some, **Then** those are listed with the platform's reason and the rest are sent; nothing refused reads as invited. _(sis-20)_
5. **Given** two selected applications of the same student, **Then** one invitation is sent. _(sis-21)_
6. **Given** the run stops partway (Stop, a dropped connection, a closed page), **Then** running it again invites only those still not invited, and records as waiting any invitation the first run sent but didn’t record. _(sis-22)_
7. **Given** a refused right (a CRM User), **Then** the run stops at the first refusal with the permission message and reports nothing as sent. _(sis-23)_
8. **Given** the community platform, **When** anyone presses Invite to the SIS, **Then** the upgrade path opens and nothing is sent. _(sis-24)_
9. **Given** the selected students can't be read, **Then** the dialog says "Couldn’t read the selected students: <reason>", and nothing is sent. _(sis-36)_

---

### User Story 3 - Follow who has joined (Priority: P2)

Before term starts, the counselor and the SIS's staff need to know who is still missing. Each
application and its prospect show where the student stands (Not invited, Invited or In the SIS),
and the Applications table marks who has been invited.

**Why this priority**: an invitation nobody follows is how a committed student misses the first
day, and the status is what keeps US2's second run from inviting anyone twice.

**Independent Test**: with `E2E` enrolled applications in each status, the table marks the invited
ones, and each application and prospect page shows its student's status.

**Acceptance Scenarios**:

1. **Given** the table listing enrolled applications, **Then** a SIS column shows "Invited · <date>" on each application recruit recorded an invitation on, "Invited" where the record has no date, and nothing on the others, in the table's own grey; whether a student has joined shows on the application and the prospect, since a row can't say it yet (Waiting on the Platform and the SDK). _(sis-25)_
2. **Given** a prospect's page, **Then** it shows their SIS status as their applications do: Not invited with a link to the enrolled application to invite from, Invited with its date, or In the SIS with Open in the SIS for an admin, which a prospect retired by joining reads rather than Inactive; a prospect with no enrolled application and no invitation shows none. _(sis-27)_
3. **Given** a student who signed up with another email, **Then** their applications stay Invited; once a counselor links the prospect to that account (pro-37), they read In the SIS. _(sis-28)_
4. **Given** a prospect whose primary email changed after the invitation, **Then** the application reads "Invited to the SIS as <old email>", and Invite to the SIS is offered again for the new email. _(sis-29)_
5. **Given** the community platform, **Then** the sample's applications show students in each status, answered in the browser. _(sis-30)_
6. **Given** a CRM Inviter, who can't read applications, **Then** a prospect's page shows In the SIS for a linked prospect and no SIS status otherwise, never a permission message for it. _(sis-37)_

---

### Edge Cases

- **Two counselors invite the same student at once**: the platform keeps one invitation; the
  second is told one is already waiting (sis-05).
- **An invitation sent from the SIS, or from a prospect's page before this feature**: recruit
  learns of it when it tries to invite (sis-05) or once the student joins (sis-06); it records no
  date it doesn't know.
- **An application the Chief of Staff marks enrolled**: no invitation goes (FR-A15); the
  application shows the student's status, and a student Not invited keeps Invite to the SIS for a
  person.
- **A platform whose notification settings hold invitation emails back**: the invitation still
  waits, and the student joins by signing up with the invited email. Recruit can't tell whether an
  email went, so it never says one did, and staff tell the student (Waiting on the Platform).
- **A student who joins as admin or staff** (invited that way by someone else): the SIS lists them
  under Staff; recruit reads In the SIS, since it follows the link to an account, not the role.
- **A membership the SIS deactivates later**: recruit still reads In the SIS (Assumptions).
- **A prospect merged after the invitation**: the merge moves the applications and their
  invitation records to the prospect kept; a different email there is sis-29's case.
- **A prospect or application deleted after the invitation**: the invitation still waits on the
  platform, and nothing in recruit shows it.
- **A K-12 student with no email of their own**: staff add the student's own email to the prospect
  first; a parent's email is never invited as the student.
- **The platform links the student a little after they join** (a background job): until then the
  application reads Invited, and the next load after the link reads In the SIS.

## Requirements *(mandatory)*

### Functional Requirements

**Inviting**

- **FR-A01**: Invite to the SIS MUST be offered only on applications closed as enrolled (their
  funnel's won outcome), in any funnel. The enroll confirmation (Mark enrolled, the stepper's
  Enrolled stage, a card dropped on Enrolled) MUST offer it, checked, for a student who is Not
  invited, to someone the platform lets invite (sis-15, sis-33), and an enrolled application whose
  student is Not invited keeps its own Invite to the SIS.
- **FR-A02**: The invitation MUST make the student a member of the platform in the address with
  neither admin nor staff rights, whoever sends it and in whichever mode.
- **FR-A03**: The invitation MUST go to the prospect's primary email only. It MUST NOT be offered
  while the prospect has no primary email or is marked Do not contact, and each disabled control
  says why.
- **FR-A04**: Recruit MUST NOT show an invitation as sent before the platform confirms it, nor say
  that the platform emailed it, which recruit can't know. A refusal shows where the user acted: the
  permission message for a refused right, the platform's message otherwise.
- **FR-A05**: Each invitation recruit sends, or finds already waiting, MUST be recorded on the
  application it was sent from, in recruit's own records on the platform: the email, and when and
  by whom when recruit sent it. A record that can't be written MUST say that the invitation went
  but wasn't recorded, and the student's next invitation records it as waiting (sis-34, sis-22).
- **FR-A06**: A student's SIS status MUST be In the SIS when their prospect is linked to an account
  on the platform; Invited when an invitation is recorded for their current primary email; Not
  invited otherwise. It is the student's: their prospect's page and every enrolled application of
  theirs show it, and their other applications show it once it is Invited or In the SIS. A status
  that can't be read says so in its place and offers no invitation (sis-35). Someone the platform
  doesn't let list applications sees In the SIS from the prospect alone, and no other status
  (sis-37).
- **FR-A07**: A bulk invitation MUST count, before anything is sent, the students to invite and
  those skipped, by reason; say so and send nothing when the students can't be read (sis-36); send
  at most one invitation per student; list every student not invited with the reason; stop at a
  refused right; and, run again, invite only those still not invited.
- **FR-A08**: While the Applications table lists enrolled applications, it MUST show a SIS column
  with the invitation recruit recorded on each row, and let rows be selected for US2. A row's Not
  invited or In the SIS, and filtering by SIS status, wait on the platform; recruit never reads a
  row's prospect one by one to fill them, nor filters a capped list in the browser.
- **FR-A09**: When recruit knows the SIS's address, the invitation MUST send the student to the
  SIS's page for the platform once they join, and each student In the SIS MUST offer an admin Open
  in the SIS, opening the SIS's Students page for the platform, which the SIS opens to admins only
  (their own record waits on the platform); without the address, the platform's own landing applies
  and no link shows.
- **FR-A10**: Admission into the SIS MUST carry the invitation alone. Recruit writes nothing into
  the student's school record (Student ID, Grade Level, Enrollment Status, guardians), which the
  SIS's staff fill in, and enrolls them in no course (Waiting on the Platform: Courses on joining).
- **FR-A11**: Feature 001's Invite to platform, with its Invite as admin, MUST leave the prospect's
  page: Invite to the SIS from an enrolled application is the only invitation recruit sends, and
  the prospect's page shows the SIS status instead (sis-27, sis-32).
- **FR-A12**: The withdraw and reopen confirmations of an application whose student is Invited or
  In the SIS MUST say that the invitation, or the student's place in the SIS, stays, and that the
  SIS's staff end a membership in the SIS.
- **FR-A13**: Who may invite MUST follow the platform: the right to invite and to read applications
  (CRM Managers and platform admins hold both); anyone else's try is refused by the platform and
  shows the permission message. The UI's gate mirrors the platform's check and never replaces it:
  the enroll confirmation's checked box shows only to someone the platform's permission check lets
  invite, so marking enrolled never ends in a refusal nobody asked for (sis-33).
- **FR-A14**: On the community platform, every Invite to the SIS (one or many) MUST open the
  upgrade path and send nothing, and every SIS status recruit reads MUST have a sample answer.
- **FR-A15**: The agents MUST NOT send an invitation into the SIS; only a person's press does.

**Both**

- **FR-X01**: Every string recruit adds MUST be an English catalog key with typographic `’` and
  `…`; "SIS", "Invite to the SIS" and "In the SIS" are new words, the maintainer's to confirm
  (Principle V).
- **FR-X02**: Each checkpoint above MUST be a journey test registered in the journey registry, and
  the registry check MUST read this spec's checkpoints beside features 001's and 002's.

### Changes to feature 001

| 001 checkpoint | Today | After this feature |
| --- | --- | --- |
| app-08, app-31, app-34 | the enroll confirmation closes the application as enrolled | it also holds "Also invite <name> to the SIS", checked, for someone the platform lets invite, and says who invites otherwise (sis-15, sis-33) |
| app-43 | marking enrolled moves the prospect's stage too | unchanged; its test unchecks the box before confirming, as app-08's, app-31's and app-34's do, so no invitation goes |
| app-12 | the table's columns and Status filter | while it lists enrolled applications, a SIS column joins them and rows can be selected (sis-17, sis-25); no SIS filter yet |
| app-33, app-35 | the reopen and withdraw confirmations | they say that an invitation or a place in the SIS stays (sis-16) |
| pro-21 | a retired prospect reads Inactive | one linked to an account reads In the SIS (sis-27) |
| pro-33 to pro-36, FR-033 | Invite to platform on a prospect's page, with Invite as admin | gone; the page shows the SIS status (sis-27, sis-32) |
| mem-12, set-24, FR-091 | an Inviter invites; About says a Manager invites "prospects to the ibl.ai platform" and an Inviter "sends platform invitations" | an Inviter reads and lists prospects and sends nothing in recruit; About says a Manager invites enrolled students into the SIS |

Feature 001's prose loses the prospect page's invitation with them: its US3 summary ("invite them to
the platform") and Independent Test ("invite it"), and the "Invite as admin" clause of its "Roles
are mirrored" bullet under "Changes from the first recruit".

### Waiting on the Platform and the SDK

| Waiting on | The app until then | What it needs | Pull request |
| --- | --- | --- | --- |
| Withdrawing or resending a waiting invitation | an invitation stays until someone signs up with its email; a mistaken one can't be taken back, and a student who lost the email stays Invited | a platform route that withdraws an invitation to the platform (its delete removes nothing today) and one that sends it again | none yet |
| Courses on joining | the student joins with no course; the SIS's staff enroll them there | the platform enrolling an invitee in the courses or programs their invitation to the platform names (it stores them today and never acts on them) | none yet |
| A row's SIS status, and filtering by it (sis-25, FR-A08; the filter was sis-26, now retired) | the column shows only the invitation recruit recorded on the row; who has joined shows on the application and the prospect; there is no SIS filter, and the bulk invitation's confirmation counts who is invited, in the SIS or neither | the deal list saying whether its prospect is linked to an account, with a filter for that and one for a metadata key's absence | none yet |
| Open in the SIS at the student's own record (FR-A09) | Open in the SIS opens the SIS's Students page for the platform, where staff search by email; the SIS opens that page to admins only, so only an admin sees the link | the prospect naming its linked account's username, or the members list found by user id | none yet |
| Knowing whether the invitation is emailed (FR-A04) | the confirmation says the platform emails the invitation only if its notification settings send invitations; staff tell the student to sign up when they don't | the invitation's answer saying whether an email went, or the platform's notification settings readable by a CRM Manager, the platform-wide default applied | none yet |
| Prospects linked to a user staying on the list (feature 001's row) | every student who joins leaves Prospects and the pickers; their applications keep them, and their page reads In the SIS | a way to tell merged prospects from linked ones | none yet |

### Key Entities

- **Invitation to the SIS**: the platform's invitation of one email to the school's platform as a
  student. It waits until someone signs up with that email, or an existing account uses it at
  once, and it can't be withdrawn.
- **Invitation record**: what recruit keeps on the application it invited from: the email, and
  when and by whom when recruit sent it.
- **SIS status**: a student's place (Not invited, Invited, In the SIS), from their invitation
  records and their prospect's link to an account.
- **Student in the SIS**: a member of the platform who is neither admin nor staff. Their school
  record (Student ID, Grade Level, Enrollment Status, guardians) is the SIS's.
- **SIS address**: where the school's SIS is served, as recruit's deployment names it.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: A counselor invites a student into the SIS from the application in two presses and
  under 30 seconds, in every run of sis-01 to sis-03.
- **SC-002**: Staff invite a class of 100 students in one action, with every student's outcome
  reported, in under five minutes, estimated from the journey's time per student: a real run of
  100 would leave 100 invitations that can't be withdrawn.
- **SC-003**: Across the journeys, zero invitations go to a prospect marked Do not contact, to one
  without a primary email, from an application not closed as enrolled, or twice to one student.
- **SC-004**: Every invitation recruit shows as sent is one the platform confirmed: zero false
  "sent", and every refusal shows its reason where the user acted.
- **SC-005**: A student who signs up with the invited email is among the SIS's students and reads
  In the SIS in recruit, in every run of sis-06.
- **SC-006**: Zero requests reach the community platform's real records.
- **SC-007**: Every acceptance scenario passes as its own checkpoint on a throwaway platform
  against the build that would ship, and the hand-over names that run.

## Assumptions

- The SIS is ibl.ai's SIS on the same platform. It lists every member who is neither admin nor
  staff as a student, so recruit makes no call into the SIS. A school that doesn't run the SIS
  still gets the student an account on its platform. A school's own SIS (Banner, PowerSchool) is
  reached only through the platform's connectors (Principle II) and is not in this feature.
- The invitation is an account invitation the platform sends at a person's press, not recruitment
  outreach: the school's quiet hours don't hold it back, and Do not contact stops it (Principle
  VII's opt-out).
- The controls say "Invite to the SIS", not "Admit": "Admitted" is already the funnel's stage for
  the school's decision, which this action doesn't make.
- The invitation email is the platform's: recruit doesn't write it, and can't tell whether it went,
  since the platform sends it only when its notification settings send invitation emails (Waiting
  on the Platform).
- The SIS's address is a setting of recruit's deployment, one per deployment, since both apps serve
  every platform under their own address.
- In the SIS means the student joined; recruit doesn't follow their membership after that, so a
  membership the SIS deactivates still reads In the SIS.
- For a K-12 student, the invitation goes to the student's own email on the prospect; a parent
  joins the SIS as a guardian through the SIS, not through this feature.
- A CRM Inviter can't read applications (feature 001's pro-45), so an invitation from an
  application is a CRM Manager's or an admin's; with the prospect page's invitation gone, an
  Inviter only reads and lists prospects in recruit (Clarifications, 2026-12-10), and sees a
  student's SIS status only once they're In the SIS (sis-37).

## Out of scope

- Any agent sending an invitation (FR-A15); a Chief of Staff answer to "who still has to join?"
  may follow as its own feature.
- Anything inside the SIS: its directory, its record, its enrollment and its own invitations;
  recruit writes no school record and enrolls the student in no course (FR-A10).
- Withdrawing or resending invitations (Waiting on the Platform and the SDK).
