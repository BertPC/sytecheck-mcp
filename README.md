# SyteCheck MCP Server

[![SyteCheck MCP server](https://glama.ai/mcp/servers/@BertPC/sytecheck-mcp/badges/score.svg)](https://glama.ai/mcp/servers/@BertPC/sytecheck-mcp)

Run website audits from Claude, Cursor, or any other MCP client, and get
the findings back as text you can act on.

[SyteCheck](https://sytecheck.app) scans a page across ten dimensions — HTML
validity, SEO, broken links, accessibility (WCAG 2.2 AA via axe-core), performance
(a real Lighthouse run), security headers, responsive layout, AI visibility,
content freshness, and an AI critique of the visual design — and returns a scored,
plain-language report.

**A free account works.** No card, no trial clock: the free tier includes three
scans a month across three categories, which is enough to wire this up and see a
real report before deciding whether to pay for more.

## Quickstart

1. **Create an account** at [sytecheck.app](https://sytecheck.app) and verify your
   email.
2. **Mint a key** at Account → API keys. Choose **`scans:read` only** if you want
   the model to read existing scans but never spend quota. The secret is shown
   once.
3. **Add the server** to your client, using one of the recipes below.

### Claude Code plugin

The plugin adds the server and a skill that teaches Claude to reuse existing
reports, spend one scan per page, and turn findings into a fix plan. In a
Claude Code session:

```text
/plugin marketplace add BertPC/sytecheck-mcp
/plugin install sytecheck@sytecheck
```

Claude Code asks for your API key and keeps it in your system's credential store.
The plugin's server runs in Claude Code only; see [plugin/README.md](plugin/README.md)
for what it runs and sends, and for the Claude desktop app.

### Claude Code

```bash
claude mcp add sytecheck --env SYTECHECK_API_KEY=sck_your_key_here \
  -- npx -y @ascentws/sytecheck-mcp
```

### Claude Desktop

**The easy way: install the extension.** There's no file to edit.

1. Download `sytecheck-mcp.mcpb` from the
   [latest release](https://github.com/BertPC/sytecheck-mcp/releases/latest).
2. In Claude Desktop, open Settings, go to **Extensions**, and drag the file into the
   window. If you don't see Extensions, search the settings for it.
3. Paste in your API key when asked, and choose a report folder if you want Claude to
   save reports as files.
4. If the extension shows as disabled, switch it on.

**The manual way: edit the config file.** This needs [Node.js](https://nodejs.org) 20
or later.

1. In Claude Desktop, open Settings and search for "Developer". Click **Edit Config** to
   show the file `claude_desktop_config.json`.
2. Open that file in a plain text editor, such as Notepad on Windows or TextEdit on a
   Mac, and make a copy of it as a backup.
3. Add the `mcpServers` entry, as shown below, with your own API key.
4. Save the file, then quit Claude Desktop completely and reopen it.

If the file is empty or contains only `{}`, replace its contents with this:

```json
{
  "mcpServers": {
    "sytecheck": {
      "command": "npx",
      "args": ["-y", "@ascentws/sytecheck-mcp"],
      "env": { "SYTECHECK_API_KEY": "sck_your_key_here" }
    }
  }
}
```

If the file already has settings, keep them. Add `mcpServers` right after the file's
first `{`, with a comma after its closing `}`. Here, `preferences` stands for whatever
your file already contains:

```json
{
  "mcpServers": {
    "sytecheck": {
      "command": "npx",
      "args": ["-y", "@ascentws/sytecheck-mcp"],
      "env": { "SYTECHECK_API_KEY": "sck_your_key_here" }
    }
  },
  "preferences": {}
}
```

If the file already has an `mcpServers` entry, add only the `"sytecheck": { … }` part
inside it, with a comma between it and any other server.

### Cursor

Add to `.cursor/mcp.json` in your project, or the global equivalent:

```json
{
  "mcpServers": {
    "sytecheck": {
      "command": "npx",
      "args": ["-y", "@ascentws/sytecheck-mcp"],
      "env": { "SYTECHECK_API_KEY": "sck_your_key_here" }
    }
  }
}
```

### Gemini CLI / Antigravity CLI

Add to `~/.gemini/settings.json` (or the Antigravity equivalent):

```json
{
  "mcpServers": {
    "sytecheck": {
      "command": "npx",
      "args": ["-y", "@ascentws/sytecheck-mcp"],
      "env": { "SYTECHECK_API_KEY": "sck_your_key_here" }
    }
  }
}
```

### OpenAI Agents SDK

```python
from agents import Agent
from agents.mcp import MCPServerStdio

sytecheck = MCPServerStdio(
    params={
        "command": "npx",
        "args": ["-y", "@ascentws/sytecheck-mcp"],
        "env": {"SYTECHECK_API_KEY": "sck_your_key_here"},
    }
)

agent = Agent(
    name="Site auditor",
    instructions="Audit sites with SyteCheck and explain what to fix.",
    mcp_servers=[sytecheck],
)
```

## Using it

Once the server is connected, ask for what you want in plain language. This works the
same way in every client above:

- _"Scan https://example.com with SyteCheck and create a prioritized plan for the fixes. Group the fixes by type of work, and order them by impact against effort."_
- _"Explain my latest SyteCheck report for example.com."_
- _"How many scans do I have left this month?"_

Saying "SyteCheck" matters if you have other scanning tools installed. Without it, the
model may pick a different one.

In Claude Desktop, if Claude doesn't use SyteCheck, click **+** in the message box and
check that SyteCheck is turned on under Connectors for that chat.

With the OpenAI Agents SDK, pass the request as the input when you run the agent.

## Tools

You don't type these names or use them as slash commands. The model picks the right
tool for your request, and your client may ask you to approve it first. The list shows
what the model can do.

| Tool                | What it does                                                                                                                   |
| ------------------- | ------------------------------------------------------------------------------------------------------------------------------ |
| `run_scan`          | Submit a URL and wait for the report, or pass `wait: false` to only start the scan. **Spends quota.**                          |
| `get_scan_status`   | Status and score of up to 20 scans at once, optionally waiting for them to finish                                              |
| `get_scan_report`   | Full findings for a scan id — the way to collect a scan `run_scan` left running                                                |
| `save_scan_report`  | Save the complete report JSON, and optionally the screenshots, to a file. Off until you [turn it on](#saving-reports-to-files) |
| `list_scans`        | Scan history with dates, newest first, with filters                                                                            |
| `get_scan_trends`   | Score history per URL across repeat scans                                                                                      |
| `list_categories`   | What SyteCheck can check, and what your plan includes                                                                          |
| `get_account_usage` | Scans remaining this month, how many may run at once, and when the quota resets                                                |

There is also a **`scan-and-remediate` prompt** that scans a URL and turns the
findings into a prioritized fix plan. It's an optional shortcut for clients that support
MCP prompts. In Claude Code, with the server added as shown above, type
`/mcp__sytecheck__scan-and-remediate https://example.com`. That command doesn't work in
Claude Desktop, so use the first example under [Using it](#using-it) instead.

### A note on cost

`run_scan` is the only tool that spends anything, and it spends real money: a scan
opens a browser, runs Lighthouse, and calls a vision model. It is marked
non-read-only so your client asks before running it, and its description tells the
model to check remaining quota first and not to re-scan an unchanged page. **On a
free account you have three scans a month** — an agent looping over `run_scan`
would exhaust that in one turn.

A purchased scan credit is spent only when `run_scan` is called with
`use_scan_credit: true`, and the tool tells the model to get your explicit approval
first.

If you are handing a key to something unattended, mint a `scans:read` key. It
cannot create scans at all.

## Configuration

| Variable                     | Default                     | Purpose                                              |
| ---------------------------- | --------------------------- | ---------------------------------------------------- |
| `SYTECHECK_API_KEY`          | _(required)_                | Your `sck_` API key                                  |
| `SYTECHECK_API_URL`          | `https://api.sytecheck.app` | API base URL                                         |
| `SYTECHECK_WAIT_TIMEOUT_MS`  | `60000`                     | How long `run_scan` waits before returning a scan id |
| `SYTECHECK_POLL_INTERVAL_MS` | `3000`                      | Gap between status checks while `run_scan` waits     |
| `SYTECHECK_OUTPUT_DIR`       | _(unset)_                   | Directory `save_scan_report` may write to            |

Note the API host is **`api.sytecheck.app`**, not `sytecheck.app` — the latter
serves the web app and answers API paths with its "page not found" screen.

### Saving reports to files

`get_scan_report` shortens long reports to fit a conversation. `save_scan_report`
writes the API's complete JSON to disk instead, for scripts and agent workflows.

The server writes no files until you set `SYTECHECK_OUTPUT_DIR`. Use an absolute path;
`~` isn't expanded. Every path the model gives is resolved against that directory, and
anything outside it is refused. **Existing files are overwritten**, so point it at a
folder kept for reports.

In the Claude Code plugin and the Claude desktop extension, choose a **Report folder**
in the settings instead of setting the variable. Leaving it blank keeps saving off.

The saved JSON includes the report's signed screenshot links, which open without a
login until they expire. To keep the images, pass `screenshots_dir` when saving.

### Scanning several pages

1. Call `run_scan` with `wait: false` for each page. `get_account_usage` shows how many
   scans your plan runs at once; the API refuses any beyond that.
2. Call `get_scan_status` with all the ids. `wait_seconds` (up to 600) polls every 15
   seconds until they finish. Some clients time out a tool call at about 60 seconds, so
   use a shorter wait there and call again.
3. Call `get_scan_report` or `save_scan_report` for each finished scan.

## Using the API directly

The MCP server is a thin client over a plain HTTP API you can call yourself.

- **[docs/API.md](docs/API.md)** — the full developer guide: authentication,
  submitting scans, polling, webhooks and their signature verification, rate
  limits, and versioning.
- **[public-openapi.json](public-openapi.json)** — the OpenAPI 3.1 spec, for
  generating a client.
- **[examples/](examples/)** — runnable clients in curl, Python, Node, Java, and
  C#, plus a webhook receiver that verifies the delivery signature.
- Interactive docs: [Swagger UI](https://api.sytecheck.app/api/docs) ·
  [ReDoc](https://api.sytecheck.app/api/redoc)

## Development

```bash
npm install
npm run build
npm test
npm run lint
```

To run against a local SyteCheck instance:

```bash
SYTECHECK_API_KEY=sck_… SYTECHECK_API_URL=http://localhost:8000 node dist/index.js
```

The server speaks JSON-RPC over stdin and stdout, so **nothing may be written to
stdout except protocol messages** — a stray `console.log` corrupts the stream and
the client disconnects with an unhelpful parse error. Diagnostics go to stderr.

## Security

See [SECURITY.md](SECURITY.md) for how the key is handled, what a leaked key can
and cannot do, and how to report a vulnerability.

## License

MIT — see [LICENSE](LICENSE). The licence covers this code; the SyteCheck name and
mark are trademarks of Ascent Web Solutions, and use of the service is governed by
its [Terms of Service](https://sytecheck.app/terms). See [TRADEMARK.md](TRADEMARK.md)
for the full terms.
