import type { Client } from "@modelcontextprotocol/sdk/client";
import { Type } from "@sinclair/typebox";
import type { AnyAgentTool } from "../agents/tools/common.js";
import { jsonResult } from "../agents/tools/common.js";

/** Minimal MCP tool shape from listTools(). */
export type McpToolDef = {
  name: string;
  description?: string;
  inputSchema: {
    type: "object";
    properties?: Record<string, object>;
    required?: string[];
    [key: string]: unknown;
  };
};

/**
 * Convert an MCP tool definition into an OpenClaw AgentTool.
 *
 * Tool names are prefixed with `mcp_<serverId>_` to avoid collisions
 * with core or plugin tools.
 */
export function mcpToolToAgentTool(params: {
  serverId: string;
  tool: McpToolDef;
  client: Client;
}): AnyAgentTool {
  const { serverId, tool, client } = params;
  const prefixedName = `mcp_${serverId}_${tool.name}`;

  return {
    label: `MCP (${serverId})`,
    name: prefixedName,
    description: tool.description ?? "",
    // Use Type.Unsafe to pass the raw JSON Schema through to the LLM
    // while satisfying the TypeBox typing required by AgentTool.
    parameters: Type.Unsafe(tool.inputSchema),
    execute: async (_toolCallId, args) => {
      const result = await client.callTool({
        name: tool.name,
        arguments: args as Record<string, unknown>,
      });

      // Extract text content from result content blocks.
      const content = "content" in result && Array.isArray(result.content) ? result.content : [];
      const text = content
        .filter(
          (block: { type: string; text?: string }) =>
            block.type === "text" && typeof block.text === "string",
        )
        .map((block: { text: string }) => block.text)
        .join("\n");

      if ("isError" in result && result.isError) {
        return jsonResult({ error: text || "MCP tool error" });
      }
      return jsonResult({ output: text || "(no output)" });
    },
  };
}

/**
 * Filter MCP tools against an optional allowlist.
 * If `toolFilter` is undefined or empty, all tools pass.
 */
export function filterMcpTools(tools: McpToolDef[], toolFilter?: string[]): McpToolDef[] {
  if (!toolFilter || toolFilter.length === 0) {
    return tools;
  }
  const allowed = new Set(toolFilter);
  return tools.filter((tool) => allowed.has(tool.name));
}
