# Data model: the app and its public agent are named Finder

No record gains or loses a field. What changes is the name things are filed under.

## The names a platform holds

`<earlier>` is the earlier name in lower case, `<Earlier>` capitalised.

| What | Was | Is | Who changes it on an existing platform |
| --- | --- | --- | --- |
| The scope of the app's CRM records | `<earlier>` | `finder` | nobody: records stay behind (R1) |
| The settings key in the platform's metadata | `apps.<earlier>` | `apps.finder` | the move, in one write; the earlier key stays, empty (R2) |
| The mark on a found person's copy in the CRM app | `<earlier>_found` | `finder_found` | the move |
| The public agent | `<Earlier>` | `Finder` | the move, when it still has its first name |
| Its greeting | “Hi, I’m `<Earlier>`, an AI agent for …” | “Hi, I’m Finder, an AI agent for …” | the move, when still the default |
| The mail relay | `<Earlier> Outbox` | `Finder Outbox` | the move |
| The Chief of Staff's tool server | `ibl.ai/<earlier> tools` | `ibl.ai/finder tools` | the move |
| The public agent's tool server | `ibl.ai/<earlier> public tools`, at `/api/mcp/<p>/<earlier>` | `ibl.ai/finder public tools`, at `/api/mcp/<p>/finder` | the move |
| A channel's connector | `ibl.ai/<earlier> · <channel>` | `ibl.ai/finder · <channel>` | the move |
| The agents' keys | `<earlier>-tools`, `<earlier>-student-tools` | `finder-tools`, `finder-student-tools` | Re-sync makes the new ones; the move's second run deletes the earlier |
| A chat sign-up's source; the `utm_source` fallback | `<earlier>-chat`; `<earlier>` | `finder-chat`; `finder` | nobody: text on records left behind |

## A platform's settings

One object under `apps.finder`, as `lib/finder/org-settings.ts` types it. It holds ids of agents
(`agentId`, `studentAgentId`, `outboxAgentId`), of tool servers (`mcpServerId`,
`studentMcpServerId`, `channelServerIds`) and of members (`counselors`, `handoffCounselorId`),
and plain values. It holds no id of a CRM record, so it is whole without the records.

## The move's states

| State | `apps.<earlier>` | `apps.finder` | Keys of the earlier name | What a run does |
| --- | --- | --- | --- | --- |
| Nothing to move | absent or empty | absent | none | says so, writes nothing (mov-09) |
| Not moved | settings | absent or empty | present | checks, then moves (mov-02) |
| Both hold settings | settings | settings | any | refuses (mov-06); with `--replace`, empties Finder's key, moves, and names what it displaced (mov-10) |
| Moved, keys left | empty | settings | present, Finder's absent | finishes any rename cut short; names the keys as left (mov-07) |
| Moved, re-synced | empty | settings | present, Finder's present | deletes the earlier keys (mov-05) |
| Finished | empty | settings | none | names what only the platform can remove |

## The closing line

| | Text |
| --- | --- |
| now | `This is the outreach team at <institution>. We saw your public post on <channel>. If you would rather not hear from us, say so and we will not message you again.` |
| an earlier one | the same text with any one word where `outreach` stands |

`withLine(body, line)` removes every earlier one and every copy of the current one, then puts
the current one at the foot.
