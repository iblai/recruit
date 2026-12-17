/**
 * The agents' tool endpoints (research R5; contracts/tool-endpoints.md): MCP over Streamable HTTP
 * in JSON mode, POST only, at most ten messages a request. A request that calls a tool opens the
 * tools' context once, with the key the platform presented; nothing outlives the request. Pure:
 * plain `Request` and `Response`, no MCP SDK.
 */
import { isSampleOrg } from "@/lib/iblai/house-journeys";

export const PROTOCOL_VERSIONS = ["2025-06-18", "2025-03-26", "2024-11-05"];

export type JsonSchema = Record<string, unknown>;

export interface ToolResult {
  content: { type: "text"; text: string }[];
  /** The text's twin, for an object result. */
  structuredContent?: Record<string, unknown>;
  isError?: boolean;
}

export interface ToolDefinition<Ctx> {
  name: string;
  /** What the model reads to decide when to call it; Settings lists its first sentence. */
  description: string;
  inputSchema: JsonSchema;
  /** `readOnlyHint` marks a read; a write leaves it out (FR-153). */
  annotations: { title: string; readOnlyHint?: boolean; idempotentHint?: boolean };
  handler: (args: Record<string, unknown>, ctx: Ctx) => Promise<unknown>;
}

export interface Endpoint<Ctx> {
  info: { name: string; title: string; version: string; instructions: string };
  tools: ToolDefinition<Ctx>[];
  /** The tools' context for one request, opened with the presented key. */
  open: (org: string, key: string) => Promise<Ctx>;
  /** What the model reads when a tool fails; the platform's words unless an endpoint says less. */
  failure?: (e: unknown) => string;
}

type JsonRpcId = string | number | null;

interface JsonRpcRequest {
  jsonrpc: "2.0";
  id?: JsonRpcId;
  method: string;
  params?: Record<string, unknown>;
}

interface JsonRpcResponse {
  jsonrpc: "2.0";
  id: JsonRpcId;
  result?: unknown;
  error?: { code: number; message: string };
}

const PARSE_ERROR = -32700;
const INVALID_REQUEST = -32600;
const METHOD_NOT_FOUND = -32601;
const INVALID_PARAMS = -32602;
const INTERNAL_ERROR = -32603;
const MAX_MESSAGES = 10;

export class RpcError extends Error {
  constructor(
    readonly code: number,
    message: string,
  ) {
    super(message);
  }
}

/** A result for the model: JSON, compact enough to quote back, never a secret. */
export function textResult(value: unknown): ToolResult {
  const text = typeof value === "string" ? value : JSON.stringify(value, null, 2);
  const structured =
    value && typeof value === "object" && !Array.isArray(value)
      ? (value as Record<string, unknown>)
      : undefined;
  return {
    content: [{ type: "text", text }],
    ...(structured && { structuredContent: structured }),
  };
}

export function errorResult(message: string): ToolResult {
  return { content: [{ type: "text", text: message }], isError: true };
}

/** The first argument the schema refuses: required keys, types, enums, `maxLength` and `pattern`. */
export function validateArgs(schema: JsonSchema, args: unknown): string | null {
  const a = args ?? {};
  if (typeof a !== "object" || Array.isArray(a)) return "arguments must be an object";
  const given = a as Record<string, unknown>;
  for (const key of (schema.required as string[] | undefined) ?? [])
    if (given[key] === undefined || given[key] === null || given[key] === "")
      return `"${key}" is required`;
  const props = (schema.properties as Record<string, JsonSchema> | undefined) ?? {};
  for (const [key, def] of Object.entries(props)) {
    const v = given[key];
    if (v === undefined || v === null) continue;
    const t = def.type as string | string[] | undefined;
    const types = Array.isArray(t) ? t : t ? [t] : [];
    const ok =
      !types.length ||
      types.some((type) => {
        if (type === "string") return typeof v === "string";
        if (type === "integer") return Number.isInteger(v);
        if (type === "number") return typeof v === "number" && Number.isFinite(v);
        if (type === "boolean") return typeof v === "boolean";
        if (type === "array") return Array.isArray(v);
        if (type === "object") return typeof v === "object" && !Array.isArray(v);
        return type !== "null";
      });
    if (!ok) return `"${key}" must be ${types.join(" or ")}`;
    const allowed = def.enum as unknown[] | undefined;
    if (allowed && !allowed.includes(v)) return `"${key}" must be one of ${allowed.join(", ")}`;
    if (typeof v === "string") {
      const max = def.maxLength as number | undefined;
      if (max !== undefined && v.length > max) return `"${key}" is at most ${max} characters`;
      const pattern = def.pattern as string | undefined;
      if (pattern && !new RegExp(pattern, "u").test(v))
        return `"${key}" is not in the expected format`;
    }
  }
  return null;
}

/** What the model reads of a failure: the platform's status and words, never a stack or a token. */
export function describeError(e: unknown): string {
  if (e && typeof e === "object" && "status" in e && "body" in e) {
    const { status, body } = e as { status: number; body: unknown };
    const detail = typeof body === "string" ? body : (JSON.stringify(body) ?? "");
    return `Platform request failed${status ? ` (${status})` : ""}: ${detail.slice(0, 600)}`;
  }
  return e instanceof Error ? e.message : String(e);
}

/** The bearer token on a request, or "". */
export function bearerToken(req: Request): string {
  const m = /^Bearer\s+(.+)$/i.exec(req.headers.get("authorization") ?? "");
  return m ? m[1].trim() : "";
}

/** One tool call: its arguments checked first, then the tool, its failure in the endpoint's words. */
export async function callTool<Ctx>(
  endpoint: Endpoint<Ctx>,
  name: string,
  args: unknown,
  ctx: Ctx | Promise<Ctx>,
): Promise<ToolResult> {
  const tool = endpoint.tools.find((t) => t.name === name);
  if (!tool) throw new RpcError(INVALID_PARAMS, `Unknown tool: ${name}`);
  const problem = validateArgs(tool.inputSchema, args);
  if (problem) return errorResult(`Invalid arguments: ${problem}`);
  try {
    const out = await tool.handler((args ?? {}) as Record<string, unknown>, await ctx);
    return isToolResult(out) ? out : textResult(out ?? { ok: true });
  } catch (e) {
    return errorResult((endpoint.failure ?? describeError)(e));
  }
}

/**
 * The endpoint over HTTP: a GET answers 405, a DELETE 204, a request without a key 401, the
 * community platform 403. A key the platform refuses while the context opens is a 401, and runs
 * nothing.
 */
export async function serve<Ctx>(
  req: Request,
  org: string,
  endpoint: Endpoint<Ctx>,
): Promise<Response> {
  if (req.method === "DELETE") return new Response(null, { status: 204 });
  if (req.method !== "POST")
    return json({ error: "Send JSON-RPC messages with POST." }, 405, { allow: "POST" });
  const key = bearerToken(req);
  if (!key || !org) return unauthorized();
  if (isSampleOrg(org)) return json({ error: "The community platform has no agent tools." }, 403);
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return json(rpcError(null, PARSE_ERROR, "Body is not valid JSON"), 400);
  }
  const messages = Array.isArray(body) ? body : [body];
  if (messages.length > MAX_MESSAGES)
    return json(rpcError(null, INVALID_REQUEST, `At most ${MAX_MESSAGES} messages a request`), 400);
  let ctx: Promise<Ctx> | undefined;
  if (messages.some((m) => (m as JsonRpcRequest | null)?.method === "tools/call")) {
    ctx = endpoint.open(org, key);
    try {
      await ctx;
    } catch (e) {
      const status = (e as { status?: unknown } | null)?.status;
      if (status === 401 || status === 403) return unauthorized();
    }
  }
  const responses = (
    await Promise.all(messages.map((m) => handleMessage(endpoint, m, ctx)))
  ).filter((r): r is JsonRpcResponse => r !== null);
  if (!responses.length) return new Response(null, { status: 202 });
  return json(Array.isArray(body) ? responses : responses[0], 200);
}

/** One JSON-RPC message; `null` for a notification. */
async function handleMessage<Ctx>(
  endpoint: Endpoint<Ctx>,
  msg: unknown,
  ctx: Promise<Ctx> | undefined,
): Promise<JsonRpcResponse | null> {
  const req = msg as JsonRpcRequest | null;
  if (!req || typeof req !== "object" || req.jsonrpc !== "2.0")
    return rpcError(null, INVALID_REQUEST, "Invalid JSON-RPC request");
  if (req.id === undefined) return null;
  const id = req.id;
  try {
    switch (req.method) {
      case "initialize": {
        const asked = String(req.params?.protocolVersion ?? "");
        const { name, title, version, instructions } = endpoint.info;
        return ok(id, {
          protocolVersion: PROTOCOL_VERSIONS.includes(asked) ? asked : PROTOCOL_VERSIONS[0],
          capabilities: { tools: { listChanged: false } },
          serverInfo: { name, title, version },
          instructions,
        });
      }
      case "ping":
        return ok(id, {});
      case "tools/list":
        return ok(id, {
          tools: endpoint.tools.map(({ name, description, inputSchema, annotations }) => ({
            name,
            description,
            inputSchema,
            annotations,
          })),
        });
      case "tools/call": {
        const name = req.params?.name;
        if (typeof name !== "string") throw new RpcError(INVALID_PARAMS, "params.name is required");
        return ok(id, await callTool(endpoint, name, req.params?.arguments, ctx!));
      }
      case "resources/list":
        return ok(id, { resources: [] });
      case "prompts/list":
        return ok(id, { prompts: [] });
      default:
        return rpcError(id, METHOD_NOT_FOUND, `Method not found: ${req.method}`);
    }
  } catch (e) {
    return e instanceof RpcError
      ? rpcError(id, e.code, e.message)
      : rpcError(id, INTERNAL_ERROR, describeError(e));
  }
}

const ok = (id: JsonRpcId, result: unknown): JsonRpcResponse => ({ jsonrpc: "2.0", id, result });

const rpcError = (id: JsonRpcId, code: number, message: string): JsonRpcResponse => ({
  jsonrpc: "2.0",
  id,
  error: { code, message },
});

const json = (payload: unknown, status: number, headers: Record<string, string> = {}) =>
  new Response(JSON.stringify(payload), {
    status,
    headers: { "content-type": "application/json", ...headers },
  });

const unauthorized = () => json({ error: "Unauthorized" }, 401, { "www-authenticate": "Bearer" });

const isToolResult = (x: unknown): x is ToolResult =>
  !!x && typeof x === "object" && Array.isArray((x as ToolResult).content);
