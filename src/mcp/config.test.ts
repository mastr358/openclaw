import { describe, expect, it } from "vitest";
import { OpenClawSchema } from "../config/zod-schema.js";

describe("mcpServers config schema", () => {
  it("accepts valid mcpServers config", () => {
    const result = OpenClawSchema.safeParse({
      mcpServers: {
        slack: {
          command: "npx",
          args: ["-y", "slack-mcp-server@latest", "--transport", "stdio"],
          env: { SLACK_MCP_XOXP_TOKEN: "xoxp-test" },
          enabled: true,
          toolFilter: ["channels_list", "conversations_history"],
        },
      },
    });
    expect(result.success).toBe(true);
  });

  it("accepts minimal config (command only)", () => {
    const result = OpenClawSchema.safeParse({
      mcpServers: {
        myserver: { command: "my-mcp-server" },
      },
    });
    expect(result.success).toBe(true);
  });

  it("accepts empty mcpServers", () => {
    const result = OpenClawSchema.safeParse({ mcpServers: {} });
    expect(result.success).toBe(true);
  });

  it("rejects unknown fields in server config", () => {
    const result = OpenClawSchema.safeParse({
      mcpServers: {
        slack: { command: "npx", unknownField: true },
      },
    });
    expect(result.success).toBe(false);
  });

  it("rejects missing command", () => {
    const result = OpenClawSchema.safeParse({
      mcpServers: {
        slack: { args: ["--transport", "stdio"] },
      },
    });
    expect(result.success).toBe(false);
  });
});
