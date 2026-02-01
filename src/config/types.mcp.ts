export type McpServerConfig = {
  /** Command to spawn the MCP server process. */
  command: string;
  /** Arguments passed to the command. */
  args?: string[];
  /** Environment variables passed to the server process only. */
  env?: Record<string, string>;
  /** Whether this server is enabled. Default: true. */
  enabled?: boolean;
  /** Tool allowlist — if set, only these tool names are exposed. Empty array = all tools. */
  toolFilter?: string[];
};

export type McpServersConfig = Record<string, McpServerConfig>;
