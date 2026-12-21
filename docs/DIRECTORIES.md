# Directory listings

Where this server is listed, how it got there, and what a release has to redo.
[PUBLISHING.md](PUBLISHING.md) covers the two channels that are part of cutting a
release; this file covers the one-time submissions around them.

Most directories crawl rather than accept submissions, and nearly all of them
crawl _the official MCP Registry_. Publishing there is the step that feeds the
long tail, so it is the one that matters.

## State

| Where                                                                  | Status                                | Per release                                 |
| ---------------------------------------------------------------------- | ------------------------------------- | ------------------------------------------- |
| [npm](https://www.npmjs.com/package/@ascentws/sytecheck-mcp)           | published                             | `npm publish`                               |
| [MCP Registry](https://registry.modelcontextprotocol.io)               | `com.sytecheck/sytecheck-mcp`, active | `mcp-publisher publish`                     |
| [Glama](https://glama.ai/mcp/servers/@BertPC/sytecheck-mcp)            | claimed; tools rated A, maintenance B | nothing — it rebuilds on its own            |
| GitHub Release `.mcpb`                                                 | —                                     | `npm run build:mcpb`, attach to the release |
| [Claude directory](https://claude.ai/directory), plugin `plugin/`      | not submitted                         | the tracked branch picks up the bump        |
| [mcp.so](https://mcp.so)                                               | —                                     | nothing once listed                         |
| [awesome-mcp-servers](https://github.com/punkpeye/awesome-mcp-servers) | —                                     | nothing once merged                         |
| Smithery                                                               | blocked, see below                    | —                                           |
| PulseMCP                                                               | submissions paused upstream           | —                                           |
| GitHub MCP Registry                                                    | not open to submissions               | —                                           |

Checking the registry took a release:

```bash
curl "https://registry.modelcontextprotocol.io/v0.1/servers?search=com.sytecheck/sytecheck-mcp"
```

## Glama

Indexed automatically — Glama found this repo without being told. It clones the
repo, builds it in a sandbox, introspects the protocol, and grades the tool
definitions; a low grade is a real signal, and the first one it gave us was an F
on the licence because `LICENSE` was not machine-detectable as MIT.

The listing is claimed under the maintainer's Glama account, which is what moves
it out of the anonymous-crawl tier. No `glama.json` is needed: that file exists to
name maintainers when the repo belongs to a GitHub **organization**, and `BertPC`
is a personal account, so the GitHub OAuth check on the repo is the whole proof.

The README score badge is served per-repo and updates itself, so it needs no
maintenance.

## mcp.so

Submissions are plain GitHub issues on
[chatmcp/mcpso](https://github.com/chatmcp/mcpso/issues) — no template. Include
the repo URL, homepage, the `npx -y @ascentws/sytecheck-mcp` snippet with
`SYTECHECK_API_KEY`, stdio transport, the tool count, the licence, and the icon
URL from `server.json`.

## awesome-mcp-servers

Fork and PR against `README.md` on
[punkpeye/awesome-mcp-servers](https://github.com/punkpeye/awesome-mcp-servers),
per its `CONTRIBUTING.md`. Worth the effort out of proportion to its size because
a long tail of smaller directories scrapes that file rather than the registry.

Two things their guide asks for that are easy to miss: entries are alphabetical
within their category, and an agent-authored PR should append `🤖🤖🤖` to the title
to opt into their fast-track review. Our entry sits under **📊 Monitoring**.

## Smithery — blocked

Smithery lists either a hosted URL or an `.mcpb` bundle
(`smithery mcp publish <bundle>.mcpb -n ascentws/sytecheck`). We have the bundle,
but [smithery-ai/cli#787](https://github.com/smithery-ai/cli/issues/787) rejects
any bundle whose manifest declares tools — ours declares eight, and dropping them
to get past the check would make the bundle describe itself less accurately for
the sake of one listing. Recheck the issue; it was still open as of 2026-09-11.

## Assistant directories

Checked 2026-12-04 against the sources linked in each part.

### Claude

Sources: [Publish to the directory](https://claude.com/docs/directory/publish.md),
[plugin pre-submission checklist](https://claude.com/docs/plugins/pre-submission-checklist.md),
[connector pre-submission checklist](https://claude.com/docs/connectors/building/review-criteria.md),
and [plugin support by app](https://claude.com/docs/plugins/platform-support.md).

- **Who can submit:** anyone on a paid plan (Pro, Max, Ultra, Team, or Enterprise),
  from the developer portal at
  [claude.ai/directory/manage](https://claude.ai/directory/manage). On Team and
  Enterprise an Owner submits, or on Enterprise a member with a custom role that
  grants the Directory permission. Free accounts can't submit.
- **What can be submitted:** a plugin bundle or an MCP connector. Skills aren't a
  submission type on their own, so ours ship in the plugin in `plugin/`.
- **`.mcpb`:** the directory no longer accepts standalone desktop extensions. This
  doesn't affect the bundle on our GitHub Releases, which still installs by hand in
  the Claude desktop app, or the Smithery notes above.
- **Connectors:** a standalone connector must be a remote server. A plugin bundle
  can include a local one, which is how this server is eligible today. If we host a
  server later, submit it as a connector too, even though the plugin references it.
- **Tools:** each needs a `title` and the applicable `readOnlyHint` or
  `destructiveHint`. Descriptions can't promote products or services. Ours meet
  this: the six read-only tools set `readOnlyHint: true`, and `run_scan` and
  `save_scan_report` set every hint.
- **Plugin review:** the directory refuses an unpinned `npx` launcher, and holds a
  pinned one for a person to review. The plugin pins the exact npm version, and
  `src/manifest.test.ts` keeps the pin in step with `package.json`. The repository,
  the plugin folder, and the plugin name can't change after submission.
- **Where the plugin works:** its server starts in Claude Code only. Chat ignores a
  plugin's local servers, and Cowork ignores one that needs a value it can't prompt
  for, such as our API key. The skill loads everywhere.

### ChatGPT

Sources: [plugin guidelines](https://developers.openai.com/plugins/plugin-guidelines.md)
and [remote MCP server review](https://developers.openai.com/plugins/deploy/app-review.md).

- **Format:** a plugin can contain skills, an MCP server, or both. Skills-only
  plugins may face extra eligibility rules. An MCP server must be hosted on a
  publicly accessible domain, so this stdio package isn't eligible.
- **Review:** it needs a verified individual or business, a privacy policy, support
  contact details, and a fully featured demo login with sample data and no
  verification step reviewers can't complete, such as SMS or email codes. Plugins
  must work in ChatGPT on desktop and mobile.
- **Annotations:** `readOnlyHint`, `destructiveHint`, and `openWorldHint` must all
  be explicit booleans on every tool. Ours don't meet this yet: the six read-only
  tools don't set `destructiveHint`.
- **Naming:** don't append "MCP," "MCP Server," or "Plugin" to the product name.
- **Commerce:** plugins can't sell subscriptions or credits, display subscription
  plans, or promote upgrades. They may say a feature isn't on the user's plan and
  link to an informational plans page, but not to checkout. Listing text can't
  advertise pricing, subscriptions, free trials, discounts, or promotions.
- **Scraping:** guideline 3.5a bars scraping external websites without proper
  authorization. Get OpenAI's answer on scanning user-submitted URLs before
  investing in a submission.

### Gemini

- **Gemini CLI:** there's no submission form. A public repo with the
  `gemini-cli-extension` topic and a root `gemini-extension.json` is crawled daily
  and listed if it passes validation
  ([releasing extensions](https://geminicli.com/docs/extensions/releasing/)). We
  don't ship an extension: Antigravity CLI replaced Gemini CLI for free and Google
  One users on 2026-06-18, and Antigravity uses its own plugin format.
- **Gemini app:** eligible users can add a hosted MCP server by URL. They must be
  18 or older, in the US, on a personal Google Account, and using English
  ([Google](https://support.google.com/gemini/answer/17209137)). We found no public
  directory.

Hosted (remote) server work is on hold at this point, but planned for the nearish future, once the main product gets more serious traffic. If anyone out there is interested in leveraging this feature, please [reach out to Erik](https://sytecheck.app/contact) at Ascent Web Solutions.
