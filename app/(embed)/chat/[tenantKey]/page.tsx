import type { Metadata } from "next";
import { headers } from "next/headers";
import { NextIntlClientProvider } from "next-intl";
import { getTranslations } from "next-intl/server";
import { cache } from "react";
import { PublicChat } from "@/components/chat/public-chat";
import { chatMetadata, readPublicChat } from "@/lib/recruit/public-chat";
import { forwardedSettings } from "@/lib/security/policy";
import messages from "@/messages/en.json";

type Params = Promise<{ tenantKey: string }>;
type Search = Promise<{ page?: string | string[]; frame?: string | string[] }>;

function decoded(segment: string): string {
  try {
    return decodeURIComponent(segment);
  } catch {
    return "";
  }
}

// One read per request, shared by the tab and the page; nothing outlives the request.
const load = cache(async (tenantKey: string, page: string, framed: boolean) => {
  const settings = forwardedSettings(await headers());
  return { settings, chat: await readPublicChat(decoded(tenantKey), settings, page, framed) };
});

const one = (v: string | string[] | undefined) => (typeof v === "string" ? v : "");

export async function generateMetadata({
  params,
  searchParams,
}: {
  params: Params;
  searchParams: Search;
}): Promise<Metadata> {
  const { tenantKey } = await params;
  const { page, frame } = await searchParams;
  const t = await getTranslations("chat");
  const { chat } = await load(tenantKey, one(page), one(frame) === "page");
  return chatMetadata(chat, t("title"), t("unavailableTitle"));
}

/**
 * `/chat/<platform>` (FR-131): Recruit for a visitor, no sign-in. `?page=<slug>` tells it which
 * published page the visitor came from, `&frame=page` that the chat sits inside that page.
 */
export default async function PublicChatPage({
  params,
  searchParams,
}: {
  params: Params;
  searchParams: Search;
}) {
  const { tenantKey } = await params;
  const { page, frame } = await searchParams;
  const framed = one(frame) === "page";
  const t = await getTranslations("chat");
  const { settings, chat } = await load(tenantKey, one(page), framed);

  if (chat.state !== "chat")
    return (
      <main className="flex min-h-dvh items-center justify-center bg-[#f7f8fa] px-6">
        <div className="max-w-md rounded-2xl border border-gray-200 bg-white p-8 text-center shadow-sm">
          <h1 className="text-lg font-semibold text-gray-900">
            {chat.state === "failed" ? t("failed") : t("unavailableTitle")}
          </h1>
          {chat.state === "unavailable" ? (
            <p className="mt-2 text-sm text-gray-600">{t("unavailableBody")}</p>
          ) : null}
        </div>
      </main>
    );

  return (
    <NextIntlClientProvider
      messages={{ chat: messages.chat, landing: messages.landing, shell: messages.shell }}
    >
      <h1 className="sr-only">{t("title")}</h1>
      <PublicChat
        platform={decoded(tenantKey)}
        agentId={chat.agentId}
        branding={chat.branding}
        metadata={settings?.metadata ?? {}}
        tools={chat.tools}
        pageContent={chat.pageContent}
        page={chat.page}
        websiteOrigins={chat.websiteOrigins}
        framed={framed}
      />
    </NextIntlClientProvider>
  );
}
