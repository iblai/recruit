import config from "@/lib/iblai/config";
import { openPlatform } from "@/lib/mcp/platform";
import { serve } from "@/lib/mcp/protocol";
import { RECRUIT_MCP_INFO, RECRUIT_TOOLS } from "@/lib/mcp/tools";

/** The Chief of Staff's tool endpoint (contracts/tool-endpoints.md): every call made with the key the platform presents. */
export const dynamic = "force-dynamic";

async function handle(req: Request, { params }: { params: Promise<{ tenantKey: string }> }) {
  return serve(req, (await params).tenantKey, {
    info: RECRUIT_MCP_INFO,
    tools: RECRUIT_TOOLS,
    open: async (org, key) => ({ ...(await openPlatform(org, key)), appUrl: config.appUrl() }),
  });
}

export { handle as DELETE, handle as GET, handle as POST };
