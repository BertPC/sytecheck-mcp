import { readFileSync } from "node:fs";
import { describe, it, expect } from "vitest";

/**
 * `server.json` is the MCP Registry's copy of facts that also live in
 * `package.json`, and the registry validates every one of them at publish time:
 * it fetches the named version from npm and checks that *that tarball's*
 * `package.json` carries an `mcpName` equal to the manifest's `name`.
 *
 * Every way those two files can disagree is therefore a failed publish — and a
 * failed publish is expensive, because the npm version has already gone out by
 * then and npm versions cannot be reused. Cheaper to fail here.
 */

const repoRoot = new URL("..", import.meta.url);

function readJson(name: string): Record<string, unknown> {
  return JSON.parse(readFileSync(new URL(name, repoRoot), "utf8"));
}

interface ServerPackage {
  registryType?: string;
  identifier?: string;
  version?: string;
}

describe("server.json", () => {
  const pkg = readJson("package.json");
  const manifest = readJson("server.json");
  const npmPackage = (manifest.packages as ServerPackage[] | undefined)?.find(
    (entry) => entry.registryType === "npm",
  );

  it("declares the mcpName the registry validates ownership against", () => {
    // Without this field in the *published* package, `mcp-publisher publish`
    // fails with "Registry validation failed for package".
    expect(pkg.mcpName).toBe(manifest.name);
  });

  it("names a namespace we can prove we own", () => {
    // com.sytecheck is the reverse-DNS form of sytecheck.com, which is what the
    // publisher's DNS TXT record authenticates. An io.github.* name would work
    // too but reads as a third-party fork of someone else's product.
    expect(manifest.name).toMatch(/^com\.sytecheck\//);
  });

  it("points at the package this repo actually publishes", () => {
    expect(npmPackage).toBeDefined();
    expect(npmPackage?.identifier).toBe(pkg.name);
  });

  it("tracks the version being published", () => {
    // The registry resolves this exact version on npm. A manifest left behind
    // at the previous release republishes stale metadata; one running ahead
    // fails outright because the version does not exist yet.
    expect(manifest.version).toBe(pkg.version);
    expect(npmPackage?.version).toBe(pkg.version);
  });

  it("agrees with the version the running server reports over stdio", () => {
    // Read as text rather than imported: index.ts calls main() at module scope,
    // so importing it would start a server inside the test run. This is the
    // version a client shows in its server list, and nothing else would catch
    // it lagging a release behind.
    const source = readFileSync(new URL("index.ts", import.meta.url), "utf8");
    expect(source).toContain(`const VERSION = "${pkg.version as string}"`);
  });

  it("keeps the description inside the registry's limit", () => {
    // The schema caps `description` at 100 characters, and npm's own
    // description is longer than that — so the two cannot simply be shared.
    expect((manifest.description as string).length).toBeLessThanOrEqual(100);
  });
});

/**
 * `mcpb/manifest.json` is the third copy of the same facts — the one Claude
 * Desktop reads out of the installed bundle. It is the easiest of the three to
 * forget, because nothing rejects a stale one: the bundle installs happily and
 * simply misreports its version, or advertises a tool list that no longer
 * matches what the server registers.
 */
describe("mcpb/manifest.json", () => {
  const pkg = readJson("package.json");
  const bundle = readJson("mcpb/manifest.json");

  it("tracks the version being released", () => {
    expect(bundle.version).toBe(pkg.version);
  });

  it("advertises exactly the tools the server registers", () => {
    // Read as source text for the same reason index.ts is: importing tools.ts
    // is harmless, but calling registerTools needs a live server and client.
    const source = readFileSync(new URL("tools.ts", import.meta.url), "utf8");
    const registered = [...source.matchAll(/registerTool\(\s*"([^"]+)"/g)].map(
      (m) => m[1],
    );
    const advertised = (bundle.tools as { name: string }[]).map((tool) => tool.name);

    expect(registered.length).toBeGreaterThan(0);
    expect(advertised).toEqual(registered);
  });
});

/**
 * The Claude plugin is the fourth copy. Its `npx` pin is the one that matters
 * most: the directory refuses an unpinned launcher, and a pin left at the last
 * release keeps every installer on the old server. The skill is checked against
 * the registered tools because a renamed tool would leave it calling one that no
 * longer exists, and nothing else would notice.
 */
describe("plugin", () => {
  const pkg = readJson("package.json");
  const plugin = readJson("plugin/.claude-plugin/plugin.json");
  const servers = plugin.mcpServers as Record<string, { args: string[] }>;
  const source = readFileSync(new URL("tools.ts", import.meta.url), "utf8");
  const registered = [...source.matchAll(/registerTool\(\s*"([^"]+)"/g)].map((m) => m[1]);
  const skill = readFileSync(
    new URL("plugin/skills/website-scan/SKILL.md", repoRoot),
    "utf8",
  );

  it("tracks the version being released", () => {
    expect(plugin.version).toBe(pkg.version);
  });

  it("pins npx to the version being released", () => {
    expect(servers.sytecheck.args).toContain(
      `${pkg.name as string}@${pkg.version as string}`,
    );
  });

  it("names only tools the server registers in its skill", () => {
    // Tool names in the skill are always written as `code`, so any snake_case
    // identifier in backticks is either a registered tool or a mistake.
    const named = [...skill.matchAll(/`([a-z]+(?:_[a-z]+)+)`/g)].map((m) => m[1]);
    expect(named.length).toBeGreaterThan(0);
    for (const name of named) expect(registered).toContain(name);
  });
});

/**
 * With no default, an unset `${user_config.output_dir}` can reach the server
 * unexpanded, as a bundle's does. The server would take that text as a folder name
 * and turn file writing on for someone who never opted in.
 */
describe("report folder setting", () => {
  const bundle = readJson("mcpb/manifest.json") as {
    server: { mcp_config: { env: Record<string, string> } };
    user_config: Record<string, unknown>;
  };
  const plugin = readJson("plugin/.claude-plugin/plugin.json") as {
    mcpServers: { sytecheck: { env: Record<string, string> } };
    userConfig: Record<string, unknown>;
  };

  it.each([
    ["bundle", bundle.server.mcp_config.env, bundle.user_config],
    ["plugin", plugin.mcpServers.sytecheck.env, plugin.userConfig],
  ])("is optional and blank by default in the %s", (_name, env, settings) => {
    expect(env.SYTECHECK_OUTPUT_DIR).toBe("${user_config.output_dir}");
    expect(settings.output_dir).toMatchObject({
      type: "directory",
      required: false,
      default: "",
    });
  });
});
