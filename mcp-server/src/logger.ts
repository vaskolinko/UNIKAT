// Logiranje gre samo na stderr: stdout uporablja MCP protokol (stdio transport)
// in vsak dodaten izpis tja bi pokvaril komunikacijo s klientom.

export function logInfo(message: string): void {
  process.stderr.write(`[unikat-mcp] ${message}\n`);
}

export function logError(message: string, error?: unknown): void {
  const detail = error instanceof Error ? `: ${error.message}` : "";
  process.stderr.write(`[unikat-mcp] NAPAKA ${message}${detail}\n`);
}
