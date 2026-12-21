import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  realpathSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { SyteCheckClient } from "./client.js";
import type { Config } from "./config.js";
import { registerTools } from "./tools.js";

const API = "https://api.example.test";
const KEY = "sck_super_secret_value";
const SIGNED = "https://storage.example.test/scans/7";

let base: string;
let outputDir: string;
let outside: string;

beforeEach(() => {
  // realpath because macOS's temp directory is itself behind a symlink, and the
  // tools report resolved paths.
  base = realpathSync(mkdtempSync(join(tmpdir(), "sytecheck-mcp-")));
  outputDir = join(base, "out");
  outside = join(base, "outside");
  mkdirSync(outputDir);
  mkdirSync(outside);
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  rmSync(base, { recursive: true, force: true });
});

type Route = (init: RequestInit | undefined) => Response | Promise<Response>;

/** Serve `routes`, keyed by "METHOD url" without the query. Anything else is a 404. */
function stubApi(routes: Record<string, Route>) {
  const fn = vi.fn(async (input: string | URL, init?: RequestInit) => {
    const url = String(input).split("?")[0]!;
    const route = routes[`${init?.method ?? "GET"} ${url}`];
    return route ? route(init) : json({ detail: "Not found." }, 404);
  });
  vi.stubGlobal("fetch", fn);
  return fn;
}

const json = (body: unknown, status = 200) => Response.json(body, { status });

async function connect(overrides: Partial<Config> = {}) {
  const config: Config = {
    apiKey: KEY,
    apiUrl: API,
    waitTimeoutMs: 1000,
    pollIntervalMs: 10,
    outputDir,
    ...overrides,
  };
  const server = new McpServer({ name: "test", version: "0.0.0" });
  registerTools(server, new SyteCheckClient(config), config);
  const client = new Client({ name: "test", version: "0.0.0" });
  const [a, b] = InMemoryTransport.createLinkedPair();
  await Promise.all([server.connect(a), client.connect(b)]);
  return client;
}

async function call(
  name: string,
  args: Record<string, unknown>,
  overrides?: Partial<Config>,
) {
  const client = await connect(overrides);
  const result = await client.callTool({ name, arguments: args }, undefined, {
    timeout: 3_600_000,
  });
  const content = result.content as { text: string }[];
  return { text: content[0]!.text, isError: result.isError === true };
}

function scan(id: number, overrides: Record<string, unknown> = {}) {
  return {
    id,
    url: "https://example.com",
    label: null,
    status: "complete",
    categories_requested: ["seo"],
    overall_score: 88,
    error_message: null,
    quota_refunded_at: null,
    created_at: "2026-12-01T10:00:00Z",
    completed_at: "2026-12-02T10:05:00Z",
    ...overrides,
  };
}

const running = { status: "scanning", overall_score: null, completed_at: null };

function reportBody(screenshots: unknown[] = []) {
  const findings = Array.from({ length: 10 }, (_, i) => ({
    id: `f${i}`,
    severity: "warning",
    title: `Finding ${i}`,
    detail: "Détail",
    recommendation: "Fix it.",
    snippet: null,
  }));
  return {
    ...scan(7),
    score_breakdown: [],
    screenshots,
    categories: [
      { category: "seo", status: "warn", score: 71.5, summary: "", findings },
      { category: "visual", status: "blocked", score: null, summary: "", findings: [] },
    ],
    a_field_this_client_does_not_know: { kept: true },
  };
}

const REPORT = `GET ${API}/api/v1/scans/7/report`;

describe("save_scan_report", () => {
  it("saves the API's response byte for byte, and returns only scores", async () => {
    // Odd spacing and an escape: parsing and re-serializing would lose both.
    const raw = JSON.stringify(reportBody(), null, 3).replace("Détail", "D\\u00e9tail");
    stubApi({ [REPORT]: () => new Response(raw) });

    const result = await call("save_scan_report", { scan_id: 7, path: "a/b/r.json" });

    const file = join(outputDir, "a", "b", "r.json");
    expect(readFileSync(file, "utf8")).toBe(raw);
    expect(result).toEqual({
      text: `Saved: ${file}\nOverall score: 88\nseo=71.5\nvisual=blocked`,
      isError: false,
    });
  });

  it("overwrites an existing file, and says it is destructive", async () => {
    stubApi({ [REPORT]: () => json(reportBody()) });
    writeFileSync(join(outputDir, "r.json"), "old");
    await call("save_scan_report", { scan_id: 7, path: "r.json" });
    expect(readFileSync(join(outputDir, "r.json"), "utf8")).not.toBe("old");

    const { tools } = await (await connect()).listTools();
    const tool = tools.find((t) => t.name === "save_scan_report")!;
    expect(tool.annotations).toMatchObject({
      readOnlyHint: false,
      destructiveHint: true,
    });
  });

  it("is off, naming the variable, when no output directory is set", async () => {
    const fetchMock = stubApi({});
    const result = await call(
      "save_scan_report",
      { scan_id: 7, path: "r.json" },
      { outputDir: undefined },
    );
    expect(result.isError).toBe(true);
    expect(result.text).toContain("SYTECHECK_OUTPUT_DIR");
    expect(fetchMock).not.toHaveBeenCalled();
  });

  describe("refuses to leave the output directory", () => {
    async function expectRefused(args: Record<string, unknown>) {
      const fetchMock = stubApi({ [REPORT]: () => json(reportBody()) });
      const result = await call("save_scan_report", { scan_id: 7, ...args });
      expect(result.isError).toBe(true);
      expect(result.text).toContain("Refused");
      expect(fetchMock).not.toHaveBeenCalled();
      expect(readdirSync(outside)).toEqual([]);
    }

    it("through ..", async () => {
      await expectRefused({ path: "../outside/r.json" });
      await expectRefused({ path: "new/../../outside/r.json" });
      await expectRefused({ path: "r.json", screenshots_dir: "../outside" });
      expect(readdirSync(outputDir)).toEqual([]);
    });

    it("through an absolute path", async () => {
      await expectRefused({ path: join(outside, "r.json") });
      await expectRefused({ path: "r.json", screenshots_dir: outside });
    });

    it("into a sibling whose name starts the same", async () => {
      await expectRefused({ path: "../out-other/r.json" });
      expect(existsSync(join(base, "out-other"))).toBe(false);
    });

    it("through a symlinked folder", async () => {
      symlinkSync(outside, join(outputDir, "link"));
      await expectRefused({ path: "link/r.json" });
      await expectRefused({ path: "link/new/r.json" });
      await expectRefused({ path: "r.json", screenshots_dir: "link" });
    });

    it("through a symlinked file, including a dangling one", async () => {
      symlinkSync(join(outside, "not-there.json"), join(outputDir, "dangling.json"));
      await expectRefused({ path: "dangling.json" });

      const victim = join(base, "victim.json");
      writeFileSync(victim, "untouched");
      symlinkSync(victim, join(outputDir, "r.json"));
      await expectRefused({ path: "r.json" });
      expect(readFileSync(victim, "utf8")).toBe("untouched");
    });
  });

  it("requires .json, on a symlink's target too", async () => {
    stubApi({ [REPORT]: () => json(reportBody()) });
    writeFileSync(join(outputDir, "notes.txt"), "untouched");
    symlinkSync(join(outputDir, "notes.txt"), join(outputDir, "r.json"));
    for (const path of ["r.sh", "r", ".json", "r.json"]) {
      const result = await call("save_scan_report", { scan_id: 7, path });
      expect(result.isError).toBe(true);
      expect(result.text).toContain(".json file");
    }
    expect(readFileSync(join(outputDir, "notes.txt"), "utf8")).toBe("untouched");
  });

  it("works when the output directory is itself behind a symlink", async () => {
    stubApi({ [REPORT]: () => json(reportBody()) });
    const link = join(base, "alias");
    symlinkSync(outputDir, link);
    const result = await call(
      "save_scan_report",
      { scan_id: 7, path: "r.json" },
      { outputDir: link },
    );
    expect(result.isError).toBe(false);
    expect(existsSync(join(outputDir, "r.json"))).toBe(true);
  });

  it("downloads screenshots without the API key, and never prints a URL", async () => {
    const fetchMock = stubApi({
      [REPORT]: () =>
        json(
          reportBody([
            { breakpoint: "mobile", storage_key: "k", signed_url: `${SIGNED}/m?sig=abc` },
            { breakpoint: "tablet", storage_key: "k", signed_url: null },
            {
              breakpoint: "desktop",
              storage_key: "k",
              signed_url: `${SIGNED}/d?sig=abc`,
            },
          ]),
        ),
      [`GET ${SIGNED}/m`]: () => new Response("png bytes"),
      [`GET ${SIGNED}/d`]: () => new Response("expired", { status: 403 }),
    });

    const result = await call("save_scan_report", {
      scan_id: 7,
      path: "r.json",
      screenshots_dir: "shots",
    });

    expect(readFileSync(join(outputDir, "shots", "mobile.png"), "utf8")).toBe(
      "png bytes",
    );
    expect(readdirSync(join(outputDir, "shots"))).toEqual(["mobile.png"]);
    // One failed image doesn't lose the report or the other images.
    expect(result.isError).toBe(false);
    expect(result.text).toContain("Screenshot tablet not saved: none available");
    expect(result.text).toContain("Screenshot desktop not saved");
    expect(result.text).toContain("HTTP 403");
    expect(result.text).not.toContain("storage.example.test");

    const downloads = fetchMock.mock.calls.filter(([url]) =>
      String(url).startsWith(SIGNED),
    );
    expect(downloads).toHaveLength(2);
    for (const sent of downloads) expect(JSON.stringify(sent)).not.toContain(KEY);
    for (const [, init] of downloads) expect(init?.headers).toBeUndefined();
  });

  it("does not repeat a signed URL that fetch quotes in its own error", async () => {
    stubApi({
      [REPORT]: () =>
        json(reportBody([{ breakpoint: "mobile", signed_url: `${SIGNED}/m?sig=abc` }])),
      [`GET ${SIGNED}/m`]: () => {
        throw new TypeError(`Failed to parse URL from ${SIGNED}/m?sig=abc`);
      },
    });
    const result = await call("save_scan_report", {
      scan_id: 7,
      path: "r.json",
      screenshots_dir: ".",
    });
    expect(result.text).toContain("Screenshot mobile not saved");
    expect(result.text).not.toContain("sig=abc");
  });

  it("does not write a screenshot through a symlink", async () => {
    stubApi({
      [REPORT]: () =>
        json(reportBody([{ breakpoint: "mobile", signed_url: `${SIGNED}/m` }])),
      [`GET ${SIGNED}/m`]: () => new Response("png bytes"),
    });
    symlinkSync(join(outside, "mobile.png"), join(outputDir, "mobile.png"));
    const result = await call("save_scan_report", {
      scan_id: 7,
      path: "r.json",
      screenshots_dir: ".",
    });
    expect(result.text).toContain("Screenshot mobile not saved: Refused");
    expect(readdirSync(outside)).toEqual([]);
  });

  it("answers a 409 exactly as get_scan_report does, and writes nothing", async () => {
    stubApi({
      [REPORT]: () => json({ detail: "Not finished." }, 409),
      [`GET ${API}/api/v1/scans/7`]: () => json(scan(7, running)),
    });
    const saved = await call("save_scan_report", { scan_id: 7, path: "r.json" });
    expect(saved).toEqual(await call("get_scan_report", { scan_id: 7 }));
    expect(saved.text).toContain("has not finished yet (status: scanning)");
    expect(saved.isError).toBe(false);
    expect(readdirSync(outputDir)).toEqual([]);
  });
});

describe("get_scan_status", () => {
  const url = (id: number) => `GET ${API}/api/v1/scans/${id}`;

  it("reports every scan even when looking one up fails", async () => {
    stubApi({
      [url(1)]: () => json(scan(1)),
      [url(3)]: () =>
        json(
          scan(3, { status: "failed", overall_score: null, error_message: "No\nDNS" }),
        ),
      [url(4)]: () => json(scan(4, running)),
    });
    const result = await call("get_scan_status", { scan_ids: [1, 2, 3, 4] });
    expect(result.isError).toBe(false);
    expect(result.text.split("\n")).toEqual([
      "#1: complete — score: 88",
      "#2: could not check — Not found.",
      "#3: failed — error: No DNS",
      "#4: scanning",
    ]);
  });

  it("polls every 15 seconds, only for scans that have not settled", async () => {
    vi.useFakeTimers();
    let polls = 0;
    const fetchMock = stubApi({
      [url(1)]: () => json(scan(1)),
      // Running, then a passing server error, then done.
      [url(2)]: () => {
        polls += 1;
        if (polls === 2) return json({ detail: "Oops." }, 500);
        return json(scan(2, polls < 3 ? running : {}));
      },
    });
    const pending = call("get_scan_status", { scan_ids: [1, 2, 9], wait_seconds: 600 });
    await vi.advanceTimersByTimeAsync(14_000);
    expect(polls).toBe(1);
    await vi.advanceTimersByTimeAsync(2_000);
    expect(polls).toBe(2);
    await vi.advanceTimersByTimeAsync(15_000);

    expect((await pending).text.split("\n")).toEqual([
      "#1: complete — score: 88",
      "#2: complete — score: 88",
      "#9: could not check — Not found.",
    ]);
    // Three for #2, and one each for the finished scan and the 404.
    expect(fetchMock).toHaveBeenCalledTimes(5);
  });

  it("reports all scans when time runs out", async () => {
    vi.useFakeTimers();
    const fetchMock = stubApi({
      [url(1)]: () => json(scan(1)),
      [url(2)]: () => json(scan(2, running)),
    });
    const pending = call("get_scan_status", { scan_ids: [1, 2], wait_seconds: 20 });
    await vi.advanceTimersByTimeAsync(20_000);
    expect((await pending).text).toBe("#1: complete — score: 88\n#2: scanning");
    // #2 at 0, 15 and 20 seconds.
    expect(fetchMock).toHaveBeenCalledTimes(4);
  });

  it("limits the batch size and the wait", async () => {
    const fetchMock = stubApi({});
    const tooMany = Array.from({ length: 21 }, (_, i) => i + 1);
    for (const args of [
      { scan_ids: [] },
      { scan_ids: tooMany },
      { scan_ids: [1], wait_seconds: 601 },
    ]) {
      expect((await call("get_scan_status", args)).isError).toBe(true);
    }
    expect(fetchMock).not.toHaveBeenCalled();
  });
});

describe("run_scan", () => {
  const submit = `POST ${API}/api/v1/scans`;

  async function run(args: Record<string, unknown>) {
    const fetchMock = stubApi({
      [submit]: () => json(scan(7, { ...running, status: "queued" }), 201),
      [`GET ${API}/api/v1/scans/7`]: () => json(scan(7)),
      [REPORT]: () => json(reportBody()),
    });
    const result = await call("run_scan", { url: "https://example.com", ...args });
    const requests = fetchMock.mock.calls.map(([url, init]) => ({
      route: `${init?.method ?? "GET"} ${String(url)}`,
      body: init?.body as string | undefined,
    }));
    const posts = requests.filter((r) => r.route === submit);
    expect(posts).toHaveLength(1);
    return { result, requests, body: JSON.parse(posts[0]!.body!) as unknown };
  }

  it("sends the same body as before, and waits, when the new inputs are omitted", async () => {
    const { result, body } = await run({ categories: ["seo"], label: "Home" });
    expect(body).toEqual({
      url: "https://example.com",
      categories: ["seo"],
      label: "Home",
    });
    expect(result.text).toContain("# SyteCheck report");
  });

  it("sends use_scan_credit only when it is true", async () => {
    expect((await run({ use_scan_credit: true })).body).toEqual({
      url: "https://example.com",
      use_scan_credit: true,
    });
    expect((await run({ use_scan_credit: false })).body).toEqual({
      url: "https://example.com",
    });
  });

  it("returns the id without polling when wait is false", async () => {
    const { result, requests, body } = await run({ wait: false });
    expect(body).toEqual({ url: "https://example.com" });
    expect(result.text).toContain("Scan #7");
    expect(result.text).toContain("get_scan_status");
    // The submission is the last request: no status check and no report.
    expect(requests.at(-1)!.route).toBe(submit);
  });
});

describe("list_scans", () => {
  it("dates each scan by completion, or by creation if it hasn't completed", async () => {
    stubApi({
      [`GET ${API}/api/v1/scans`]: () =>
        json({ scans: [scan(1), scan(2, running)], total: 2, page: 1, page_size: 20 }),
    });
    const { text } = await call("list_scans", {});
    const [first, second] = text.split("Scan #2");
    expect(first).toContain("Completed: 2026-12-02");
    expect(second).toContain("Created: 2026-12-01");
    expect(second).not.toContain("Completed:");
  });
});

describe("get_scan_report", () => {
  it("points to save_scan_report when findings are cut", async () => {
    stubApi({ [REPORT]: () => json(reportBody()) });
    const { text } = await call("get_scan_report", { scan_id: 7 });
    expect(text).toMatch(/…and 2 more\..*save_scan_report/);
  });
});

describe("get_account_usage", () => {
  it("prints the concurrent scan limit", async () => {
    stubApi({
      [`GET ${API}/users/me/usage`]: () =>
        json({
          tier: "pro",
          plan_name: "Pro",
          scans_used: 1,
          scans_limit: 50,
          scans_remaining: 49,
          period_end: "2027-01-01T00:00:00Z",
          categories: ["seo"],
          concurrent_scans: 3,
        }),
    });
    expect((await call("get_account_usage", {})).text).toContain(
      "Concurrent scans allowed: 3",
    );
  });
});
