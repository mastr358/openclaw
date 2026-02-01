import { describe, expect, it, vi } from "vitest";
import { filterMcpTools, mcpToolToAgentTool, type McpToolDef } from "./tool-adapter.js";

function makeMcpTool(overrides: Partial<McpToolDef> = {}): McpToolDef {
  return {
    name: "test_tool",
    description: "A test tool",
    inputSchema: {
      type: "object",
      properties: {
        query: { type: "string", description: "Search query" },
      },
      required: ["query"],
    },
    ...overrides,
  };
}

function makeMockClient(
  response: { content: { type: string; text: string }[]; isError?: boolean } = {
    content: [{ type: "text", text: "result text" }],
  },
) {
  return {
    callTool: vi.fn().mockResolvedValue(response),
  } as unknown as import("@modelcontextprotocol/sdk/client").Client;
}

describe("mcpToolToAgentTool", () => {
  it("prefixes tool name with mcp_<serverId>_", () => {
    const tool = mcpToolToAgentTool({
      serverId: "slack",
      tool: makeMcpTool({ name: "channels_list" }),
      client: makeMockClient(),
    });
    expect(tool.name).toBe("mcp_slack_channels_list");
  });

  it("sets label to MCP (<serverId>)", () => {
    const tool = mcpToolToAgentTool({
      serverId: "slack",
      tool: makeMcpTool(),
      client: makeMockClient(),
    });
    expect(tool.label).toBe("MCP (slack)");
  });

  it("preserves tool description", () => {
    const tool = mcpToolToAgentTool({
      serverId: "slack",
      tool: makeMcpTool({ description: "List channels" }),
      client: makeMockClient(),
    });
    expect(tool.description).toBe("List channels");
  });

  it("defaults to empty description when none provided", () => {
    const tool = mcpToolToAgentTool({
      serverId: "slack",
      tool: makeMcpTool({ description: undefined }),
      client: makeMockClient(),
    });
    expect(tool.description).toBe("");
  });

  it("passes the input schema as parameters", () => {
    const inputSchema = {
      type: "object" as const,
      properties: { limit: { type: "number" } },
    };
    const tool = mcpToolToAgentTool({
      serverId: "s",
      tool: makeMcpTool({ inputSchema }),
      client: makeMockClient(),
    });
    expect(tool.parameters.type).toBe("object");
    expect(tool.parameters.properties).toEqual(inputSchema.properties);
  });

  it("execute calls client.callTool with original (unprefixed) tool name", async () => {
    const callToolSpy = vi.fn().mockResolvedValue({
      content: [{ type: "text", text: "ok" }],
    });
    const client = {
      callTool: callToolSpy,
    } as unknown as import("@modelcontextprotocol/sdk/client").Client;
    const tool = mcpToolToAgentTool({
      serverId: "slack",
      tool: makeMcpTool({ name: "channels_list" }),
      client,
    });

    await tool.execute("call-1", { query: "test" });
    expect(callToolSpy).toHaveBeenCalledWith({
      name: "channels_list",
      arguments: { query: "test" },
    });
  });

  it("execute returns text content from result as jsonResult", async () => {
    const client = makeMockClient({
      content: [
        { type: "text", text: "line 1" },
        { type: "text", text: "line 2" },
      ],
    });
    const tool = mcpToolToAgentTool({
      serverId: "s",
      tool: makeMcpTool(),
      client,
    });
    const result = await tool.execute("call-1", {});
    expect(result.details).toEqual({ output: "line 1\nline 2" });
  });

  it("execute returns error details when isError is true", async () => {
    const client = makeMockClient({
      content: [{ type: "text", text: "something went wrong" }],
      isError: true,
    });
    const tool = mcpToolToAgentTool({
      serverId: "s",
      tool: makeMcpTool(),
      client,
    });
    const result = await tool.execute("call-1", {});
    expect(result.details).toEqual({ error: "something went wrong" });
  });

  it("execute returns fallback error when isError with no text", async () => {
    const client = makeMockClient({
      content: [],
      isError: true,
    });
    const tool = mcpToolToAgentTool({
      serverId: "s",
      tool: makeMcpTool(),
      client,
    });
    const result = await tool.execute("call-1", {});
    expect(result.details).toEqual({ error: "MCP tool error" });
  });

  it("execute returns '(no output)' when result has no text blocks", async () => {
    const client = makeMockClient({ content: [] });
    const tool = mcpToolToAgentTool({
      serverId: "s",
      tool: makeMcpTool(),
      client,
    });
    const result = await tool.execute("call-1", {});
    expect(result.details).toEqual({ output: "(no output)" });
  });

  it("execute ignores non-text content blocks", async () => {
    const client = makeMockClient({
      content: [
        { type: "image", text: "should be ignored" },
        { type: "text", text: "actual text" },
      ],
    });
    const tool = mcpToolToAgentTool({
      serverId: "s",
      tool: makeMcpTool(),
      client,
    });
    const result = await tool.execute("call-1", {});
    expect(result.details).toEqual({ output: "actual text" });
  });
});

describe("filterMcpTools", () => {
  const tools: McpToolDef[] = [
    makeMcpTool({ name: "channels_list" }),
    makeMcpTool({ name: "conversations_history" }),
    makeMcpTool({ name: "conversations_add_message" }),
  ];

  it("returns all tools when filter is undefined", () => {
    expect(filterMcpTools(tools, undefined)).toEqual(tools);
  });

  it("returns all tools when filter is empty array", () => {
    expect(filterMcpTools(tools, [])).toEqual(tools);
  });

  it("filters to only allowed tools", () => {
    const filtered = filterMcpTools(tools, ["channels_list", "conversations_history"]);
    expect(filtered).toHaveLength(2);
    expect(filtered.map((t) => t.name)).toEqual(["channels_list", "conversations_history"]);
  });

  it("excludes tools not in the filter", () => {
    const filtered = filterMcpTools(tools, ["channels_list"]);
    expect(filtered).toHaveLength(1);
    expect(filtered[0].name).toBe("channels_list");
  });
});
