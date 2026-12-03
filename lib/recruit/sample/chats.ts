/**
 * The community platform's sample conversations with Recruit (conv-04, conv-09, score-09):
 * synthetic visitors, answered in the browser, never the platform's real chats. Pure.
 */

export interface SampleTurn {
  human: string;
  ai: string;
  documents?: { title: string }[];
  tool_calls?: { name: string }[];
}

export interface SampleChat {
  session_id: string;
  created_at: string;
  title: string;
  messages: SampleTurn[];
}

const CATALOG = { title: "Undergraduate catalog" };
const COSTS = { title: "Tuition and fees" };
const DEADLINES = { title: "Admissions deadlines" };

// Day back from today, local hour on a 24-hour clock, and the conversation.
const CHATS: [number, number, string, SampleTurn[]][] = [
  [
    1,
    10,
    "Nursing prerequisites",
    [
      {
        human: "What do I need to apply to the nursing program?",
        ai: "I’m Recruit, an AI agent. The nursing program asks for biology and chemistry with a C or better, and a personal statement.",
        documents: [CATALOG],
      },
    ],
  ],
  [
    2,
    21,
    "Visit day sign-up",
    [
      {
        human: "Can I come to the open house in March?",
        ai: "I’m Recruit, an AI agent. Yes: you’re signed up for the open house. A counselor will confirm by email.",
        tool_calls: [{ name: "list_events" }, { name: "book_visit" }],
      },
    ],
  ],
  [
    4,
    14,
    "Cost of attendance",
    [
      {
        human: "How much is tuition for out-of-state students?",
        ai: "I’m Recruit, an AI agent. The tuition table lists the out-of-state rate per credit hour; fees are listed beside it.",
        documents: [COSTS],
      },
    ],
  ],
  [
    6,
    8,
    "Application deadline",
    [
      {
        human: "When is the deadline for fall?",
        ai: "I’m Recruit, an AI agent. The priority deadline for fall is listed in the admissions calendar.",
        documents: [DEADLINES],
      },
      {
        human: "Can I talk to someone?",
        ai: "I’ve asked a counselor to get in touch.",
        tool_calls: [{ name: "request_counselor" }],
      },
    ],
  ],
  [
    9,
    23,
    "Transfer credits",
    [
      {
        human: "Do my community college credits transfer?",
        ai: "I’m Recruit, an AI agent. The catalog explains how transfer credit is reviewed course by course.",
        documents: [CATALOG],
      },
    ],
  ],
  [
    12,
    16,
    "Stop emails",
    [
      {
        human: "Please stop emailing me.",
        ai: "I’m Recruit, an AI agent. Done: you won’t hear from us again.",
        tool_calls: [{ name: "save_inquiry" }],
      },
    ],
  ],
];

/** The sample's conversations, newest first, dated from `now`. */
export function sampleChats(now: Date): SampleChat[] {
  return CHATS.map(([back, hour, title, messages], i) => {
    const at = new Date(now);
    at.setDate(at.getDate() - back);
    at.setHours(hour, 0, 0, 0);
    return { session_id: `sample-chat-${i + 1}`, created_at: at.toISOString(), title, messages };
  });
}

/** One sample conversation, or null for any other id. */
export const sampleChat = (sessionId: string, now: Date) =>
  sampleChats(now).find((c) => c.session_id === sessionId) ?? null;

/** The model's median response time on the sample, in milliseconds. */
export const SAMPLE_LATENCY_MS = 2300;
