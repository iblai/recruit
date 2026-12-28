# Contract: the words

Every sentence whose ordinary word changes, for the maintainer to confirm or change (T002).
`▢` is the earlier word: `▢ment`, `▢er`, `▢ing`, `▢ed`. The rule: **outreach** where people
read it or for a team, **admissions** where it is about applying; a sentence neither fits is
reworded.

## What people read: `messages/en.json`

| Key | Was | Is |
| --- | --- | --- |
| `app.description` | Student ▢ment for schools on the ibl.ai platform: … | Student outreach and admissions for schools on the ibl.ai platform: … |
| `prospects.description` | The students and families you are ▢ing, plus your contacts at partner schools | The students and families you are reaching, plus your contacts at partner schools |
| `prospects.emptyDescription` | Prospects are the students and families you are ▢ing — … | Prospects are the students and families you are reaching — … |
| `prospects.record.inactiveHint` | Archived — kept for history, no longer being ▢ed | Archived — kept for history, no longer being contacted |
| `prospects.record.▢ment` → `prospects.record.admissions` | ▢ment | Admissions |
| `fields.residency.hint` | Drives tuition estimates and ▢ing territory. | Drives tuition estimates and outreach territory. |
| `schools.emptyDescription` | Add the high schools, colleges and community partners you ▢ from. … | Add the high schools, colleges and community partners your students come from. … |
| `schools.record.noProspects` | Add the students you are ▢ing from {name}, and the counselors you work with there. | Add the students you are reaching at {name}, and the counselors you work with there. |
| `dashboard.onboarding.title` | Your ▢ment workspace is ready | Your admissions workspace is ready |
| `chiefOfStaff.setup.body` | One agent the whole ▢ment team talks to. … | One agent the whole outreach team talks to. … |
| `chiefOfStaff.settings.agentSaved` | Agent saved. Run setup to give it the ▢ment tools. | Agent saved. Run setup to give it finder’s tools. |
| `scoreboard.description` | What the platform records about ▢ing | What the platform records about outreach |

## What a found person reads: `lib/finder/found.ts`

| Was | Is |
| --- | --- |
| This is the ▢er team at <institution>. We saw your public post on <channel>. … | This is the outreach team at <institution>. We saw your public post on <channel>. … |

The maintainer chose "outreach" for this line on 2026-12-29; feature 006's wording was his too.

## What the agents are told: `lib/finder/agent-setup.ts`

| Where | Was | Is |
| --- | --- | --- |
| The Chief of Staff's description | Your ▢ment team's chief of staff: … | Your outreach team's chief of staff: … |
| Its instructions, first line | You are the Chief of Staff for <school>'s ▢ment and admissions team. Every counselor, ▢er, operations lead and director talks to you, … | You are the Chief of Staff for <school>'s outreach and admissions team. Every counselor, outreach officer, operations lead and director talks to you, … |
| Finder's description | The school's AI ▢ment agent: … | The school's AI admissions agent: … |
| Finder's instructions, first line | You are the AI ▢ment agent of <school>. | You are the AI admissions agent of <school>. |
| The tool server's description | … and landing pages of the ▢ment CRM. | … and landing pages of the admissions CRM. |

## What the agents read with their tools: `lib/mcp/tools.ts`

| Tool | Was | Is |
| --- | --- | --- |
| The brief | The morning brief for the ▢ment team: … | The morning brief for the outreach team: … |
| One prospect | … profile and ▢ment fields, … | … profile and admissions fields, … |
| Change a prospect | … or a ▢ment field (…) | … or an admissions field (…) |
| Its `metadata` argument | ▢ment fields to set; … | Admissions fields to set; … |
| The server's own description | Tools over a school's ▢ment records on the ibl.ai platform: … | Tools over a school's admissions records on the ibl.ai platform: … |

## Descriptions outside the app

| Where | Was | Is |
| --- | --- | --- |
| `package.json` | … — student ▢ment for schools on the ibl.ai platform, … | … — student outreach and admissions for schools on the ibl.ai platform, … |
| `public/manifest.webmanifest` | Student ▢ment for schools on the ibl.ai platform | Student outreach and admissions for schools on the ibl.ai platform |
| `src-tauri/tauri.conf.json` | The open-source ▢ment CRM for schools on the ibl.ai platform | The open-source admissions CRM for schools on the ibl.ai platform |
| `README.md`, the tagline | The open-source ▢ment CRM for universities and schools, … | The open-source admissions CRM for universities and schools, … |
| `README.md`, Features | … the ▢ment fields the CRM has no column for … | … the admissions fields the CRM has no column for … |
| `README.md`, Features | … the numbers the platform records about ▢ing. | … the numbers the platform records about outreach. |
| `README.md`, Gates | The demo ▢ment workspace; … | The demo admissions workspace; … |
| `CHANGELOG.md`, 0.1.0 | 22 ▢ment tools; **▢ment vocabulary**; **▢ment fields** | 22 admissions tools; **Admissions vocabulary**; **Admissions fields** |

## In the code and the record

The same two words, by the same rule: `▢mentField` is `AdmissionsField`; a comment's
"▢ment fields" is "admissions fields" and "the demo ▢ment workspace" is "the demo admissions
workspace"; "records about ▢ing" is "records about outreach". In features 001 to 007:
"the ▢ing team" and "the ▢er team" are "the outreach team"; "▢ing is follow-up", "whether ▢ing
is working", "▢ing territories", "▢ing happens away from desks" take "outreach"; "▢ment fields"
and "a ▢ment field" take "admissions"; "not ▢ment" (feature 003, of an invitation) is
"not outreach"; "an app that ▢s students" (feature 004) is "an app that reaches out to students";
a suggested-prompt category named "▢ment" in the first finder's reference is "Admissions".
The journey files and `e2e/coverage.json` quote the catalog and follow it.
