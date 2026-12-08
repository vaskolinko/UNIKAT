import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import type { UnikatApiClient } from "../apiClient.js";
import { apiResultToTool } from "../toolResult.js";

export function registerCurrentUserTool(server: McpServer, api: UnikatApiClient): void {
  server.registerTool(
    "get_current_user",
    {
      title: "Trenutni uporabnik",
      description:
        "Vrne podatke uporabnika, s katerim je agent prijavljen v UNIKAT " +
        "(id, ime, priimek, e-pošta, vloga). Samo branje.",
      annotations: { readOnlyHint: true, openWorldHint: false },
    },
    async () => apiResultToTool(await api.get("/api/auth/me"))
  );
}
