# SyteCheck plugin for Claude

This plugin connects Claude to [SyteCheck](https://sytecheck.app), which scans a web page across ten categories, including SEO, accessibility, performance, and security headers, and returns a scored report. It contains two parts:

- **The SyteCheck MCP server**, which gives Claude eight tools for running scans, checking their status, reading reports, saving reports to files, listing past scans, viewing score trends, listing categories, and checking account usage.
- **The `website-scan` skill**, which teaches Claude to reuse an existing report before spending quota, to run one scan per page, to report blocked or failed categories honestly, and to turn findings into a fix plan ordered by impact against effort.

## Requirements

- A SyteCheck account and an API key, created at Account → API keys on sytecheck.app. A `scans:read` key lets Claude read existing reports but never start a scan.
- Node.js 20 or later, because the server runs through `npx`.

## Install

In Claude Code, run:

```text
/plugin marketplace add BertPC/sytecheck-mcp
/plugin install sytecheck@sytecheck
```

Claude Code asks for your API key when you enable the plugin. If you install with `claude plugin install` from a shell, it doesn't ask, so run `/plugin configure sytecheck` afterwards.

## Where it works

The server starts in Claude Code: the terminal, the IDE extensions, and the desktop app's Code tab. In Claude chat and Cowork, the skill loads but this plugin's server doesn't, because those apps can't ask for the API key. To use SyteCheck in the Claude desktop app, also install the `.mcpb` desktop extension from the [latest release](https://github.com/BertPC/sytecheck-mcp/releases/latest).

## What it runs and sends

- **Runs:** `npx -y @ascentws/sytecheck-mcp@0.2.0`, which downloads that exact version of the server from npm and runs it on your computer. The source is in this repository.
- **Sends:** your API key, the URLs you ask Claude to scan, and the tool arguments Claude fills in, such as a scan label, a search filter, or a report language, to the SyteCheck API at `api.sytecheck.app`. The server doesn't send anything else from your conversation.
- **Stores:** Claude Code keeps the API key in your system's secure credential store, not in a settings file.
- **Writes:** no files, unless you choose a report folder in the plugin's settings (`/plugin configure sytecheck`). Then Claude can save reports and screenshots inside that folder, overwriting files of the same name.
- **Spends:** each `run_scan` call uses one scan from your account's monthly allowance, or one purchased scan credit if you approve that. Reading reports doesn't. See [pricing](https://sytecheck.app/pricing) for plan details.

## Example prompts

- "Scan https://example.com and tell me what to fix first."
- "Explain my latest SyteCheck report for example.com in plain language."
- "Has example.com's score improved since my last scan?"

## Support and policies

- Support: https://sytecheck.app/contact
- Privacy policy: https://sytecheck.app/privacy
- Terms of service: https://sytecheck.app/terms

Licensed under the MIT License. See [LICENSE](LICENSE).
