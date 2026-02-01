---
title: MCP Servers
description: Connect external tools to OpenClaw via the Model Context Protocol
---

# MCP Servers

OpenClaw supports the [Model Context Protocol (MCP)](https://modelcontextprotocol.io) for connecting external tool servers. MCP servers expose tools that your agent can use alongside built-in and plugin tools.

## How it works

1. You configure MCP servers in your OpenClaw config
2. On gateway startup, OpenClaw spawns each server as a child process (stdio transport)
3. OpenClaw discovers available tools via the MCP protocol
4. Discovered tools are exposed to the AI agent with a `mcp_<server>_` prefix

## Configuration

Add an `mcpServers` section to your OpenClaw config (`~/.openclaw/config.json`):

```json
{
  "mcpServers": {
    "slack": {
      "command": "npx",
      "args": ["-y", "slack-mcp-server@latest", "--transport", "stdio"],
      "env": {
        "SLACK_MCP_XOXP_TOKEN": "xoxp-your-token-here"
      }
    }
  }
}
```

### Server config fields

| Field        | Type     | Required | Description                                                                 |
| ------------ | -------- | -------- | --------------------------------------------------------------------------- |
| `command`    | string   | Yes      | Command to spawn the MCP server process                                     |
| `args`       | string[] | No       | Arguments passed to the command                                             |
| `env`        | object   | No       | Environment variables passed to the server process                          |
| `enabled`    | boolean  | No       | Whether this server is enabled (default: `true`)                            |
| `toolFilter` | string[] | No       | Tool allowlist — only these tools are exposed. Empty or omitted = all tools |

### Tool naming

MCP tools are prefixed with `mcp_<serverId>_` to avoid collisions with built-in or plugin tools. For example, a Slack MCP server configured with the key `"slack"` that exposes a `channels_list` tool becomes `mcp_slack_channels_list`.

### Tool filtering

Use `toolFilter` to restrict which tools from an MCP server are exposed to the agent. This is useful for enforcing read-only access:

```json
{
  "mcpServers": {
    "slack": {
      "command": "npx",
      "args": ["-y", "slack-mcp-server@latest", "--transport", "stdio"],
      "env": {
        "SLACK_MCP_XOXP_TOKEN": "xoxp-your-token-here"
      },
      "toolFilter": [
        "channels_list",
        "conversations_history",
        "conversations_replies",
        "conversations_search_messages"
      ]
    }
  }
}
```

## Example: Slack (read-only)

1. Create a Slack app at [api.slack.com/apps](https://api.slack.com/apps)
2. Add **User Token Scopes**: `channels:history`, `channels:read`, `groups:history`, `groups:read`, `search:read`, `users:read`
3. Install the app to your workspace and copy the User OAuth Token (`xoxp-...`)
4. Add to your config:

```json
{
  "mcpServers": {
    "slack": {
      "command": "npx",
      "args": ["-y", "slack-mcp-server@latest", "--transport", "stdio"],
      "env": {
        "SLACK_MCP_XOXP_TOKEN": "xoxp-your-token-here"
      },
      "toolFilter": [
        "channels_list",
        "conversations_history",
        "conversations_replies",
        "conversations_search_messages"
      ]
    }
  }
}
```

5. Restart the gateway
6. Ask your agent to list your Slack channels or search messages

## Security

- Environment variables in the `env` config are passed **only** to the MCP server child process — they are not exposed to the agent or other processes
- Use `toolFilter` to enforce least-privilege access (e.g., read-only Slack)
- MCP servers run as child processes of the gateway with the same OS user permissions
- The `enabled: false` flag lets you disable a server without removing its config

## Lifecycle

- MCP servers start automatically when the gateway starts
- If a server fails to start, it is logged and skipped — other servers and the gateway continue normally
- All MCP servers are stopped gracefully when the gateway shuts down

## Troubleshooting

- Check gateway logs for `[mcp]` entries to see server startup status and errors
- Server stderr output is logged at debug level — enable debug logging to see it
- Verify your MCP server works standalone: `npx slack-mcp-server@latest --transport stdio`
