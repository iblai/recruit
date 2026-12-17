/**
 * One agent turn from the browser (research R4): a fresh conversation, the prompt over the socket
 * the SDK's chat speaks (`<ws>/ws/langflow/`), and the agent's whole reply. Send, enrich and draft
 * run on it; each is one press by a signed-in person.
 */
import config from "@/lib/iblai/config";
import { dispatchCreditsExhausted } from "@/lib/iblai/credits";
import { failedWith, platformFetch } from "@/lib/iblai/platform";
import { whileRunning } from "@/lib/iblai/work-in-progress";

/** The platform refused before the agent ran: nothing it could have done happened. */
export class NotStarted extends Error {
  constructor(
    readonly status: number | undefined,
    message: string,
  ) {
    super(message);
  }
}

/** The turn broke off after it began, or ran out of time: what the agent did is not known. */
export class TurnLost extends Error {}

export interface TurnInput {
  platform: string;
  username: string;
  agentId: string;
  prompt: string;
  /** The turn's CONTEXT METADATA, e.g. `{ purpose: "draft" }`. */
  metadata?: Record<string, unknown>;
  timeoutMs?: number;
  /** For tests: the socket, and the chat token the sign-in stored. */
  open?: (url: string) => WebSocket;
  token?: string;
}

type Frame = {
  type?: string;
  data?: unknown;
  eos?: unknown;
  error?: unknown;
  status_code?: number;
  session_id?: string;
};

// Refused at the door: the agent never saw the prompt.
const REFUSED = new Set([401, 402, 403, 404, 429]);

/** Runs one turn with `agentId` as the signed-in person and answers its reply's text. */
export function agentTurn(input: TurnInput): Promise<string> {
  // The tab holds the turn as work in progress until it settles (research R12).
  return whileRunning(() => turn(input));
}

async function turn(input: TurnInput): Promise<string> {
  const enc = encodeURIComponent;
  // `platformFetch` hands a credits refusal of the conversation to the page's handler.
  const session = await platformFetch<{ session_id?: string }>(
    `/api/ai-mentor/orgs/${enc(input.platform)}/users/${enc(input.username)}/sessions/`,
    { method: "POST", body: { mentor: input.agentId } },
  ).catch((e: unknown) => {
    throw new NotStarted(failedWith(e), (e as { detail?: string }).detail ?? "");
  });
  const sessionId = session?.session_id;
  if (!sessionId) throw new NotStarted(undefined, "");

  const socket = (input.open ?? ((url) => new WebSocket(url)))(
    `${config.baseWsUrl()}/ws/langflow/`,
  );
  return new Promise<string>((resolve, reject) => {
    let reply = "";
    let started = false;
    const finish = (settle: () => void) => {
      clearTimeout(timer);
      socket.onmessage = socket.onerror = socket.onclose = null;
      if (socket.readyState === WebSocket.OPEN) socket.close(1000, "Normal closure");
      settle();
    };
    const timer = setTimeout(
      () => finish(() => reject(new TurnLost("timeout"))),
      input.timeoutMs ?? 90_000,
    );
    socket.onopen = () =>
      socket.send(
        JSON.stringify({
          flow: {
            name: input.agentId,
            tenant: input.platform,
            username: input.username,
            pathway: input.agentId,
          },
          session_id: sessionId,
          token: input.token ?? localStorage.getItem("axd_token") ?? "",
          prompt: input.prompt,
          ...(input.metadata && { metadata: input.metadata }),
        }),
      );
    socket.onmessage = (event: MessageEvent) => {
      let frame: Frame;
      try {
        frame = JSON.parse(String(event.data)) as Frame;
      } catch {
        return;
      }
      if (frame.session_id && frame.session_id !== sessionId) return;
      if (frame.error) {
        const message = Array.isArray(frame.error) ? frame.error.join(" ") : String(frame.error);
        if (frame.status_code === 402) dispatchCreditsExhausted({ ...frame, error: message });
        return finish(() =>
          reject(
            !started && REFUSED.has(frame.status_code ?? 0)
              ? new NotStarted(frame.status_code, message)
              : new TurnLost(message),
          ),
        );
      }
      if (frame.type === "chat_messages") return;
      if (typeof frame.data === "string" && frame.data) {
        started = true;
        reply += frame.data;
      }
      if (frame.type && frame.type !== "typing") started = true;
      if (frame.eos) finish(() => resolve(reply));
    };
    socket.onerror = () => finish(() => reject(new TurnLost("connection")));
    socket.onclose = () => finish(() => reject(new TurnLost("closed")));
  });
}
