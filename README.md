# mcp-carbon-intensity-uk

UK Carbon Intensity MCP (National Grid ESO).

Part of [Pipeworx](https://pipeworx.io) — an MCP gateway connecting AI agents to 701+ live data sources.

## Tools

| Tool | Description |
|------|-------------|

## Quick Start

Add to your MCP client (Claude Desktop, Cursor, Windsurf, etc.):

```json
{
  "mcpServers": {
    "carbon-intensity-uk": {
      "url": "https://gateway.pipeworx.io/carbon-intensity-uk/mcp"
    }
  }
}
```

Or connect to the full Pipeworx gateway for access to all 701+ data sources:

```json
{
  "mcpServers": {
    "pipeworx": {
      "url": "https://gateway.pipeworx.io/mcp"
    }
  }
}
```

## Using with ask_pipeworx

Instead of calling tools directly, you can ask questions in plain English:

```
ask_pipeworx({ question: "your question about Carbon Intensity Uk data" })
```

The gateway picks the right tool and fills the arguments automatically.

## More

- [All tools and guides](https://github.com/pipeworx-io/examples)
- [pipeworx.io](https://pipeworx.io)

## License

MIT
