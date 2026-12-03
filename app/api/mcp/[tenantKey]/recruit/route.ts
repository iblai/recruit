import { openPlatform } from "@/lib/mcp/platform";
import { serve } from "@/lib/mcp/protocol";
import { STUDENT_MCP_INFO, STUDENT_TOOLS, studentFailure } from "@/lib/mcp/student-tools";

/** Recruit's tool endpoint (contracts/tool-endpoints.md): a key the platform refuses runs nothing. */
export const dynamic = "force-dynamic";

async function handle(req: Request, { params }: { params: Promise<{ tenantKey: string }> }) {
  return serve(req, (await params).tenantKey, {
    info: STUDENT_MCP_INFO,
    tools: STUDENT_TOOLS,
    open: (org, key) => openPlatform(org, key),
    failure: studentFailure,
  });
}

export { handle as DELETE, handle as GET, handle as POST };
