# Specification Quality Checklist: Saved searches for anyone, and agents' instructions without tool lists

**Purpose**: Validate specification completeness and quality before proceeding to planning
**Created**: 2026-12-19
**Feature**: [spec.md](../spec.md)

## Content Quality

- [x] No implementation details (languages, frameworks, APIs)
- [x] Focused on user value and business needs
- [x] Written for non-technical stakeholders
- [x] All mandatory sections completed

## Requirement Completeness

- [x] No [NEEDS CLARIFICATION] markers remain
- [x] Requirements are testable and unambiguous
- [x] Success criteria are measurable
- [x] Success criteria are technology-agnostic (no implementation details)
- [x] All acceptance scenarios are defined
- [x] Edge cases are identified
- [x] Scope is clearly bounded
- [x] Dependencies and assumptions identified

## Feature Readiness

- [x] All functional requirements have clear acceptance criteria
- [x] User scenarios cover primary flows
- [x] Feature meets measurable outcomes defined in Success Criteria
- [x] No implementation details leak into specification

## Notes

- Iteration 1 (2026-12-19): no marker. Both halves of the request are plain, and the one open
  word, "customers", was settled the same day for feature 004 (the same kind of person under
  another name). 18 checkpoints, nine `srch-NN` and nine `prm-NN`, each defined once; every
  checkpoint, feature 001 checkpoint and `FR-` reference resolves, and the journey registry check
  passes with the spec in place.
- Iteration 2 (2026-12-19): the user's answer the same day: the first message's closing line
  names "the recruiter team", not "the admissions team" (Clarifications, FR-G08, srch-10). The
  line is added to a draft when it is queued and again when it is shown, so a draft waiting from
  before would end up with both lines; srch-11 requires the new line once and the old one gone. 20
  checkpoints, each defined once; every reference resolves, and the journey registry check passes.
- Iteration 3 (planning, 2026-12-19): the two open things are settled (the Waiting section says
  how), and planning added two edge cases. The list of saved searches reads one page that the
  platform cuts to thirty tasks, spent Run nows among them, so it now follows the platform's
  filters and pages; and a long sentence can't be the task's title, so the title is cut and the
  request holds the sentence whole. The Chief of Staff's proposed instructions measure 3,602
  characters and name no tool. 20 checkpoints, each defined once; every reference resolves.
- Iteration 4 (analysis, 2026-12-21): the analysis of spec, plan and tasks found one conflict
  with the constitution and seven high findings, and each is answered in the documents. The list
  past thirty tasks has a checkpoint that fails today (srch-12) and Delete confirms with a read
  by the task's title (srch-13); an old search still runs after Re-sync (prm-10); the review's
  Message field shows a waiting draft with the new closing line (srch-11); Recruit's proposed
  instructions are printed whole; the two search rules of the Chief of Staff's no longer read
  against each other; and "Changes to feature 001" now tells scenarios that change from tests
  that change and from tests that stand because the texts keep the words they quote.
- Iteration 5 (the same day): a second reader, given the revised documents and the code and none
  of the reasoning, found four more that block, each read again in the code before it was
  answered. A list that asks only for enabled tasks hides the searches feature 001's `sched`
  journey saves switched off, so its fixture saves them on with a far start, and a search that
  is off has its own checkpoint (srch-14). find-01 reads a field the form loses. Ten of feature
  001's checkpoints wait for an agent's own reply, not eight: lang-07 and tst-10 write the wait
  out. And Recruit's text had lost "bring in a counselor when someone asks for a person". It
  also corrected the scheduler's name, which the platform builds from the title whatever recruit
  sends, so the title's cut stands for the reason planning gave. 25 checkpoints, each defined
  once (srch-15 saves a sentence of 300 characters); the journey registry check passes with the
  spec in place. The proposed instructions measure 3,942 characters for the Chief of Staff and
  3,001 for Recruit, and name no tool. Its second read closed every finding and found one in the
  answers: confirming a delete by reading the deleted task would wait half a minute on the SDK's
  retries, so Delete reads by the task's title instead.
- Seven readings in those two iterations are the author's, for the maintainer at T002. The
  `conversation` argument of Recruit's tools says "Always pass this", in place of the sentence
  the instructions lose. A saved search
  turned off on the platform isn't listed under Saved searches, since nothing a person can reach
  turns one off and the platform's own list still shows it. srch-11 is kept whole, so the
  review's Message field is changed, rather than narrowed to what is copied and saved. "Without
  such a tool, say so" stays in the Chief of Staff's instructions as a rule that names no tool,
  rather than moving into the finding tool's description. A shortlist's task is filed as "People
  found: <criteria>". This feature owns the instructions' text over feature 005's planned web
  search sentence. And asked in the chat to enrich someone, the agent has the tool's rule but not
  the recipe, which travels with the Enrich press.
- The lengths in Context and FR-I07 were measured from this checkout (`main` at e87690b) by
  building both agents' instructions with their tools: 11,110 characters for the Chief of Staff,
  of which 8,542 are on lines that name a tool; 3,047 for Recruit with its tools.
- Four readings are the author's and worth the maintainer's eye at `/speckit-clarify`: one field
  in the admin's words replaces Program, Area and Class year, with no students-or-customers
  choice; "People found" replaces "Students found" on Needs you; a scheduled run's own request may
  still say what to do, since it isn't the system prompt; and searches saved before are kept as
  they are, not converted.
- "Standing instructions" is used for the system prompt, and "tool information" for what the
  request calls MCP tool info, so the text reads without the protocol's name. No file or function
  is named.
