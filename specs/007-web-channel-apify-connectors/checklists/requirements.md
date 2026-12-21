# Specification Quality Checklist: A Web channel for finding people, and a connector for each channel made by recruit

**Purpose**: Validate specification completeness and quality before proceeding to planning
**Created**: 2026-12-22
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

- Iteration 1 (2026-12-22): written from the maintainer's request and his answers to two rounds of
  questions, with Web found through Apify's search and page reader. No marker: the forks were
  asked before the spec was written, and what he didn't answer is listed as the author's reading.
- Iteration 2 (the same day): his message while the spec was being written, "apify is a bit
  expensive. can we prefer a firecrawl connector?". Web moved to Firecrawl's connector, which
  needs no key, so Web is switched on without Apify (chan-06) and a refusal for the day's limit
  has its own checkpoint (web-13). 34 checkpoints, 18 `chan-NN` and 16 `web-NN`, each defined
  once; every checkpoint, earlier checkpoint and `FR-` reference resolves, and the journey
  registry check passes with the spec in place ("0 of 34 registered · not started").
- Iteration 3 (the same day, during planning): "not JUST keyless but with an api key
  OPTIONALLY". Web still works with no key, and an admin may add, replace and remove the school's
  Firecrawl key (chan-19, chan-20, FR-C14). FR-W12 no longer says the connector never carries a
  key: with one, the rule against looking a person up rests on the instructions and on what
  recruit's own tools take. 36 checkpoints, 20 `chan-NN` and 16 `web-NN`, each defined once.
- Iteration 4 (the same day, after `/speckit-analyze`, which asked for changes): one conflict
  with the constitution and ten high findings, each re-read in the code before it was fixed.
  - His decision on the one that was his: "Refuse it in the tool". Feature 001's tool for
    contacts with a published address refuses the people it can recognise as found on the Web
    (web-17), and never giving it an address read on such a page is an instruction (web-18,
    FR-W14). FR-W12 no longer says recruit's own tools hold the rule: one of them takes an email
    from any source.
  - "On" has one meaning outside the card (FR-C11), a tenth reading of the author's.
  - A switch and the Chief of Staff that disagree are said on the row (FR-C09).
  - SC-007 no longer claims the connector without a key can't search for a name: it can, and the
    pass reads what the stand-in's search was asked.
  - "Changes to earlier features" is complete: fourteen rows of feature 001, five things of
    feature 006, and the tests that change with no scenario's words changing.
  - 38 checkpoints, 20 `chan-NN` and 18 `web-NN`, each defined once; 31 functional
    requirements and 8 success criteria.
- Iteration 5 (the same day): a fresh read-only review of iteration 4 found every earlier finding
  closed and asked for changes on what the revision itself had added.
  - The rows for a switch and a Chief of Staff that disagree, and a deleted connector made
    again, have checkpoints (chan-21 to chan-23), and the way out of each no longer waits on
    the platform's check.
  - The finding tool refuses a person on a channel that is switched off (FR-C15, chan-24): Web's
    page reader can open a social channel's public page, so taking a channel's tools away was
    not enough.
  - The Chief of Staff's instructions gain one sentence, which is what FR-W12's "its
    instructions say so" rests on.
  - 42 checkpoints, 24 `chan-NN` and 18 `web-NN`, each defined once; 32 functional
    requirements and 8 success criteria.
  - The same reviewer read that result and approved it, with nine notes that block nothing.
    They were applied afterwards and not read again by anyone but the author: the switches put
    back after each journey, where the switch refusal sits among a person's checks, "on the
    open web" in the new sentence, the key written before the Web connector's type changes, a
    worked example of the id.
- Apify and Firecrawl are named because an admin deals with both: one asks for a key and bills
  the school, the other asks for none and takes one. "Bearer token" and "the platform's scope" are the
  maintainer's own words for the Apify connection, kept from feature 005. No file, function or
  tool of recruit's is named.
- Two requirements have no checkpoint of their own, on purpose. FR-C07, the check of a
  connector's address, can't be driven: no channel's address comes near the limit, so a unit test
  holds it, and the plan records that as a deviation from Principle VI. FR-X03, the probes, is
  planning's first task.
- Twelve readings are the author's and worth the maintainer's eye at `/speckit-clarify`; they
  are listed first under Assumptions. The ones that change the most if he reads them otherwise:
  that channels are switched on for the platform in Settings → Connectors, what "on" means
  outside the card, that the finding tool refuses a channel that is switched off, that a
  Firecrawl key's extra tools are held back by instruction alone, that Web is off until an admin
  turns it on, and that Web's switch doesn't wait for the Chief of Staff's setup to be run again.
- Two things are read and not yet seen on a platform, both under "Waiting on the Platform and the
  SDK": that several connectors on one agent need no change to the platform, and that Firecrawl's
  connector without a key lists only its search and its two readers.
- `.specify/feature.json` names this feature now. Feature 006 is built on its branch; its Chrome
  pass, and any Spec Kit command for it, needs the file pointed back at
  `specs/006-generic-searches-lean-prompts`.
