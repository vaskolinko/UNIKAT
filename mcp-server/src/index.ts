#!/usr/bin/env node
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { UnikatApiClient } from "./apiClient.js";
import { loadConfig, type Config } from "./config.js";
import { logError, logInfo } from "./logger.js";
import { registerFlowerOrderModelResource } from "./resources/flowerOrderModel.js";
import { registerCurrentUserTool } from "./tools/currentUser.js";
import { registerFlowerOrderTools } from "./tools/flowerOrders.js";

async function main(): Promise<void> {
  let config: Config;

  try {
    config = loadConfig();
  } catch (error) {
    logError("Strežnika ni mogoče zagnati", error);
    process.exit(1);
  }

  const api = new UnikatApiClient(config);

  const server = new McpServer({
    name: "unikat",
    version: "1.0.0",
  });

  registerCurrentUserTool(server, api);
  registerFlowerOrderTools(server, api);
  registerFlowerOrderModelResource(server);

  await server.connect(new StdioServerTransport());
  logInfo(`Strežnik teče prek stdio, backend: ${config.apiUrl}`);
}

main().catch((error: unknown) => {
  logError("Nepričakovana napaka strežnika", error);
  process.exit(1);
});
