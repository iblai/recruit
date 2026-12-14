import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import config from "@/lib/iblai/config";
import { CREDITS_EVENT } from "@/lib/iblai/credits";
import { NotStarted, TurnLost, agentTurn, type TurnInput } from "@/lib/recruit/agent-turn";
import { isBusy } from "@/lib/iblai/work-in-progress";

const fetchMock = vi.fn<typeof fetch>();

/** The `creditsexhausted` events the page receives from now on. */
function caught() {
  const page = new EventTarget();
  const details: unknown[] = [];
  page.addEventListener(CREDITS_EVENT, (e) => details.push((e as CustomEvent).detail));
  vi.stubGlobal("document", page);
  return details;
}

/** A socket the test drives: what was sent, and frames to answer with. */
class FakeSocket {
  readyState = WebSocket.CONNECTING as number;
  sent: unknown[] = [];
  closed = false;
  onopen: (() => void) | null = null;
  onmessage: ((e: MessageEvent) => void) | null = null;
  onerror: (() => void) | null = null;
  onclose: (() => void) | null = null;
  constructor(readonly url: string) {}
  send(data: string) {
    this.sent.push(JSON.parse(data));
  }
  close() {
    this.closed = true;
    this.readyState = WebSocket.CLOSED;
  }
  open() {
    this.readyState = WebSocket.OPEN;
    this.onopen?.();
  }
  frame(data: unknown) {
    this.onmessage?.({
      data: typeof data === "string" ? data : JSON.stringify(data),
    } as MessageEvent);
  }
}

let socket: FakeSocket;
const turn = (extra: Partial<TurnInput> = {}) =>
  agentTurn({
    platform: "acme",
    username: "ada",
    agentId: "agent-1",
    prompt: "Send it.",
    token: "axd-1",
    open: (url) => (socket = new FakeSocket(url)) as unknown as WebSocket,
    ...extra,
  });
const session = () =>
  fetchMock.mockResolvedValueOnce(new Response(JSON.stringify({ session_id: "s-1" })));
/** Lets the session's fetch settle so the socket exists. */
const settled = () => new Promise((r) => setTimeout(r, 0));

beforeEach(() => {
  vi.stubGlobal("fetch", fetchMock);
  vi.stubGlobal("localStorage", { getItem: () => "dm-1" });
});
afterEach(() => {
  fetchMock.mockReset();
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

describe("agentTurn (research R4)", () => {
  it("opens a fresh conversation, sends the prompt over the chat socket and reads the whole reply", async () => {
    session();
    const reply = turn({ metadata: { purpose: "draft" } });
    await settled();
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe(`${config.dmUrl()}/api/ai-mentor/orgs/acme/users/ada/sessions/`);
    expect(init).toMatchObject({ method: "POST", body: '{"mentor":"agent-1"}' });
    expect(socket.url).toBe(`${config.baseWsUrl()}/ws/langflow/`);
    socket.open();
    expect(socket.sent).toEqual([
      {
        flow: { name: "agent-1", tenant: "acme", username: "ada", pathway: "agent-1" },
        session_id: "s-1",
        token: "axd-1",
        prompt: "Send it.",
        metadata: { purpose: "draft" },
      },
    ]);
    socket.frame({ detail: "Connected." });
    socket.frame({ type: "typing" });
    socket.frame({ type: "chat_messages", data: "an old message" });
    socket.frame({
      data: "Done. ",
      session_id: "s-1",
      annotations: [{ type: "reasoning", text: "x" }],
    });
    socket.frame({ data: "ignored", session_id: "another" });
    socket.frame("not json");
    socket.frame({ data: '{"sent": true}' });
    socket.frame({ data: "", eos: true });
    await expect(reply).resolves.toBe('Done. {"sent": true}');
    expect(socket.closed).toBe(true);
  });

  it("uses the chat token the sign-in stored", async () => {
    session();
    void turn({ token: undefined }).catch(() => undefined);
    await settled();
    socket.open();
    expect(socket.sent[0]).toMatchObject({ token: "dm-1" });
    socket.onclose?.();
  });

  it("is not started when the platform refuses the conversation", async () => {
    fetchMock.mockResolvedValueOnce(
      new Response(JSON.stringify({ detail: "No permission." }), { status: 403 }),
    );
    const failure = await turn().catch((e: unknown) => e);
    expect(failure).toBeInstanceOf(NotStarted);
    expect(failure).toMatchObject({ status: 403, message: "No permission." });
    fetchMock.mockResolvedValueOnce(new Response("{}"));
    await expect(turn()).rejects.toBeInstanceOf(NotStarted);
  });

  it("is not started when the socket refuses before anything came back", async () => {
    session();
    const reply = turn();
    await settled();
    socket.open();
    socket.frame({ error: ["Payment required"], status_code: 402 });
    const failure = await reply.catch((e: unknown) => e);
    expect(failure).toBeInstanceOf(NotStarted);
    expect(failure).toMatchObject({ status: 402, message: "Payment required" });
  });

  it("hands a credits refusal to the page's handler, from the conversation or the socket, and keeps its own error (FR-C05)", async () => {
    const details = caught();
    const table = { pricing_table_id: "prctbl_x", publishable_key: "pk_x" };
    fetchMock.mockResolvedValueOnce(
      new Response(JSON.stringify({ error: "Out of credits." }), { status: 402 }),
    );
    const refused = await turn().catch((e: unknown) => e);
    expect(refused).toBeInstanceOf(NotStarted);
    expect(refused).toMatchObject({ status: 402 });

    session();
    let reply = turn();
    await settled();
    socket.open();
    socket.frame({ error: ["Payment", "required"], status_code: 402, pricing_table: table });
    await expect(reply).rejects.toBeInstanceOf(NotStarted);

    session();
    reply = turn();
    await settled();
    socket.open();
    socket.frame({ type: "tool_call" });
    socket.frame({ error: "Credits ran out.", status_code: 402 });
    await expect(reply).rejects.toEqual(new TurnLost("Credits ran out."));

    // Any other refusal hands nothing on.
    session();
    reply = turn();
    await settled();
    socket.open();
    socket.frame({ error: "No.", status_code: 403 });
    await expect(reply).rejects.toBeInstanceOf(NotStarted);

    expect(details).toEqual([
      { type: "credits.exhausted", error: "Out of credits." },
      { type: "credits.exhausted", error: "Payment required", pricing_table: table },
      { type: "credits.exhausted", error: "Credits ran out." },
    ]);
  });

  it("is lost when the turn breaks off after it began, or the socket fails or closes", async () => {
    session();
    let reply = turn();
    await settled();
    socket.open();
    socket.frame({ type: "tool_call" });
    socket.frame({ error: "Tool failed", status_code: 403 });
    await expect(reply).rejects.toEqual(new TurnLost("Tool failed"));

    session();
    reply = turn();
    await settled();
    socket.onerror?.();
    await expect(reply).rejects.toEqual(new TurnLost("connection"));

    session();
    reply = turn();
    await settled();
    socket.open();
    socket.frame({ data: "half" });
    socket.onclose?.();
    await expect(reply).rejects.toEqual(new TurnLost("closed"));
  });

  it("is lost when it runs out of time", async () => {
    session();
    vi.useFakeTimers();
    const reply = turn({ timeoutMs: 1000 });
    await vi.advanceTimersByTimeAsync(0);
    socket.open();
    vi.advanceTimersByTime(1000);
    await expect(reply).rejects.toEqual(new TurnLost("timeout"));
    expect(socket.closed).toBe(true);
  });

  it("holds the tab as work in progress from the conversation's request to the turn's end, refused or not (R12)", async () => {
    expect(isBusy()).toBe(false);
    session();
    const reply = turn();
    await settled();
    expect(isBusy()).toBe(true);
    socket.open();
    socket.frame({ data: "Done.", eos: true });
    await expect(reply).resolves.toBe("Done.");
    expect(isBusy()).toBe(false);
    fetchMock.mockResolvedValueOnce(new Response("{}", { status: 403 }));
    await expect(turn()).rejects.toBeInstanceOf(NotStarted);
    expect(isBusy()).toBe(false);
  });
});
