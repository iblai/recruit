import { configureStore } from "@reduxjs/toolkit";
import { renderToString } from "react-dom/server";
import { Provider } from "react-redux";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { MEMBER_PAGE, useMembers, type Me } from "@/hooks/use-members";
import { crmApi } from "@/lib/crm/api";
import type { CrmMember } from "@/lib/crm/types";
import messages from "@/messages/en.json";

// The catalog's words, as next-intl would put them.
vi.mock("next-intl", () => ({
  useTranslations:
    (namespace: "counselor") =>
    (key: keyof typeof messages.counselor, values: Record<string, string> = {}) =>
      messages[namespace][key].replace(/\{(\w+)\}/g, (_, name: string) => values[name]),
}));

const MEMBERS: CrmMember[] = [
  { id: 7, username: "kim.lee", name: "Kim Lee", email: null, is_admin: false },
  { id: 8, username: "kimball", name: "", email: null, is_admin: false },
  { id: 9, username: null, name: "", email: null, is_admin: false },
  { id: 42, username: "jane", name: "Jane Doe", email: null, is_admin: true },
];
const ME: Me = { id: 42, label: "Jane Doe (me)" };

let asked: string[] = [];

beforeEach(() => {
  asked = [];
  const localStorage = { getItem: (k: string) => (k === "dm_token" ? "t0k3n" : null) };
  vi.stubGlobal("window", { localStorage, location: { pathname: "/platform/p1/prospects" } });
  vi.stubGlobal("fetch", async (request: Request) => {
    const url = new URL(request.url);
    url.searchParams.delete("app");
    asked.push(`${url.pathname.replace(/^.*\/api\/crm/, "")}${url.search}`);
    const query = url.searchParams.get("query") ?? "";
    const body = url.pathname.endsWith("/overview/")
      ? { app: "recruit" }
      : {
          count: 4,
          next_page: null,
          previous_page: null,
          results: MEMBERS.filter((m) => !query || m.username?.includes(query)),
        };
    return new Response(JSON.stringify(body), { headers: { "content-type": "application/json" } });
  });
});

afterEach(() => vi.unstubAllGlobals());

/** What the hook gives a picker, rendered once with the platform's page already in the cache. */
async function optionsFor(query: string, open: boolean, me = ME, cached = [query]) {
  const store = configureStore({
    reducer: { [crmApi.reducerPath]: crmApi.reducer },
    middleware: (defaults) => defaults({ serializableCheck: false }).concat(crmApi.middleware),
  });
  for (const q of cached)
    await store.dispatch(
      crmApi.endpoints.listMembers.initiate({ query: q || undefined, page_size: MEMBER_PAGE }),
    );
  function Probe() {
    return <pre>{JSON.stringify(useMembers(query, open, me).options)}</pre>;
  }
  const html = renderToString(
    <Provider store={store}>
      <Probe />
    </Provider>,
  );
  const text = html.replace(/^<pre>|<\/pre>$/g, "").replaceAll("&quot;", '"');
  return (JSON.parse(text) as { value: string; label: string }[]).map((o) => o.label);
}

describe("useMembers", () => {
  it("asks the platform for one page of the members matching the text, never more", async () => {
    expect(await optionsFor("kim", true)).toEqual(["Kim Lee", "kimball"]);
    expect(asked).toEqual(["/overview/", `/members/?query=kim&page_size=${MEMBER_PAGE}`]);
  });

  it("puts the signed-in counselor first as “(me)” when nothing is typed", async () => {
    expect(await optionsFor("", true)).toEqual(["Jane Doe (me)", "Kim Lee", "kimball", "User #9"]);
    expect(await optionsFor("", true, { id: 5, label: "Sam (me)" })).toEqual([
      "Sam (me)",
      "Kim Lee",
      "kimball",
      "User #9",
      "Jane Doe",
    ]);
    expect(await optionsFor("", true, { id: null, label: "" })).toHaveLength(4);
  });

  it("reads nothing while the picker is closed", async () => {
    expect(await optionsFor("kim", false, ME, [])).toEqual([]);
    expect(await optionsFor("", false, ME, [])).toEqual(["Jane Doe (me)"]);
    expect(asked).toEqual([]);
  });
});
