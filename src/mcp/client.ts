import { Client } from "@modelcontextprotocol/sdk/client";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";
import type { AnyAgentTool } from "../agents/tools/common.js";
import type { OpenClawConfig } from "../config/config.js";
import type { McpServerConfig } from "../config/types.mcp.js";
import { createSubsystemLogger } from "../logging/subsystem.js";
import { filterMcpTools, mcpToolToAgentTool } from "./tool-adapter.js";

const log = createSubsystemLogger("mcp");

type McpServerEntry = {
  serverId: string;
  client: Client;
  transport: StdioClientTransport;
  tools: AnyAgentTool[];
};

/** Active MCP server connections. */
const servers = new Map<string, McpServerEntry>();

/**
 * Start all enabled MCP servers from config, discover their tools, and
 * convert them to OpenClaw AgentTools.
 *
 * Servers that fail to start are logged and skipped — they don't block
 * the gateway.
 */
export async function startMcpServers(config: OpenClawConfig): Promise<void> {
  const mcpServers = config.mcpServers;
  if (!mcpServers) {
    return;
  }

  for (const [serverId, serverConfig] of Object.entries(mcpServers)) {
    if (serverConfig.enabled === false) {
      log.debug(`skipping disabled MCP server: ${serverId}`);
      continue;
    }
    try {
      await startMcpServer(serverId, serverConfig);
    } catch (err) {
      log.error(`MCP server failed to start (${serverId}): ${String(err)}`);
    }
  }
}

async function startMcpServer(serverId: string, config: McpServerConfig): Promise<void> {
  const transport = new StdioClientTransport({
    command: config.command,
    args: config.args,
    env: config.env ? ({ ...process.env, ...config.env } as Record<string, string>) : undefined,
    stderr: "pipe",
  });

  // Log stderr from the server process for diagnostics.
  if (transport.stderr) {
    const stream = transport.stderr as NodeJS.ReadableStream;
    stream.on("data", (chunk: Buffer) => {
      const text = chunk.toString().trim();
      if (text) {
        log.debug(`[${serverId}] ${text}`);
      }
    });
  }

  const client = new Client({ name: "openclaw", version: "1.0.0" }, { capabilities: {} });

  await client.connect(transport);

  const result = await client.listTools();
  const filteredTools = filterMcpTools(result.tools, config.toolFilter);
  const agentTools = filteredTools.map((tool) => mcpToolToAgentTool({ serverId, tool, client }));

  servers.set(serverId, { serverId, client, transport, tools: agentTools });

  const toolNames = agentTools.map((t) => t.name);
  log.info(
    `MCP server started: ${serverId} (${agentTools.length} tool${agentTools.length !== 1 ? "s" : ""}${toolNames.length > 0 ? `: ${toolNames.join(", ")}` : ""})`,
  );
}

/** Stop all running MCP servers gracefully. */
export async function stopMcpServers(): Promise<void> {
  for (const [serverId, entry] of servers) {
    try {
      await entry.transport.close();
      log.debug(`MCP server stopped: ${serverId}`);
    } catch (err) {
      log.error(`MCP server failed to stop (${serverId}): ${String(err)}`);
    }
  }
  servers.clear();
}

/** Return all discovered MCP tools as OpenClaw AgentTools. */
export function getMcpTools(): AnyAgentTool[] {
  const tools: AnyAgentTool[] = [];
  for (const entry of servers.values()) {
    tools.push(...entry.tools);
  }
  if (tools.length > 0) {
    log.debug(`getMcpTools: returning ${tools.length} tool(s)`);
  }
  return tools;
}

/** Check if any MCP servers are configured (for lifecycle gating). */
export function hasMcpServersConfigured(config: OpenClawConfig): boolean {
  const mcpServers = config.mcpServers;
  if (!mcpServers) {
    return false;
  }
  return Object.values(mcpServers).some((s) => s.enabled !== false);
}
