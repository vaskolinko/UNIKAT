import type { CallToolResult } from "@modelcontextprotocol/sdk/types.js";
import type { ApiResult } from "./apiClient.js";

export function okResult(data: unknown): CallToolResult {
  return {
    content: [{ type: "text", text: JSON.stringify(data, null, 2) }],
  };
}

export function errorResult(message: string): CallToolResult {
  return {
    content: [{ type: "text", text: message }],
    isError: true,
  };
}

// Neuspešen klic API-ja vrne kot rezultat orodja z isError: true.
export function apiResultToTool(result: ApiResult): CallToolResult {
  return result.ok ? okResult(result.data) : errorResult(result.message);
}
