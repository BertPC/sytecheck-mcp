#!/usr/bin/env bash
#
# Assemble the MCP Bundle that Claude Desktop installs in one click.
# Run via `npm run build:mcpb`; see docs/PUBLISHING.md for where it goes.
#
# The bundle is self-contained — it carries its own node_modules, so installing
# it does not need npx or a network round trip the way the README recipes do.
#
#   build/mcpb/manifest.json
#   build/mcpb/server/           compiled dist/
#   build/mcpb/node_modules/     runtime dependencies only
#   build/sytecheck-mcp.mcpb     the packed result
#
set -euo pipefail

root="$(cd "$(dirname "$0")/.." && pwd)"
stage="$root/build/mcpb"

if [ ! -f "$root/dist/index.js" ]; then
  echo "dist/ is missing — run 'npm run build' first." >&2
  exit 1
fi

rm -rf "$stage"
mkdir -p "$stage/server"

cp "$root/mcpb/manifest.json" "$root/mcpb/icon.png" "$stage/"
cp "$root/LICENSE" "$stage/"
# The README's relative links name files the bundle doesn't carry, so point them
# at GitHub. Absolute URLs and #anchors are left alone.
repo="https://github.com/BertPC/sytecheck-mcp/blob/main"
sed -E "s~\]\(([^):#]+)(#[^)]*)?\)~](${repo}/\1\2)~g" "$root/README.md" > "$stage/README.md"
cp -R "$root/dist/." "$stage/server/"

# package.json travels with the bundle because dist/ is ESM and Node needs the
# "type": "module" declaration to load it. The lockfile is only here so that
# `npm ci` installs the exact versions this repo tests against; it is dropped
# again afterwards rather than shipped.
cp "$root/package.json" "$root/package-lock.json" "$stage/"
npm ci --omit=dev --ignore-scripts --prefix "$stage"
rm "$stage/package-lock.json"
# The bundle holds the code in server/, not dist/. `files` and `scripts` only
# describe the repo, so they go too.
(
  cd "$stage"
  npm pkg set main=server/index.js "bin.sytecheck-mcp=server/index.js"
  npm pkg delete files scripts
)

npx mcpb validate "$stage/manifest.json"
npx mcpb pack "$stage" "$root/build/sytecheck-mcp.mcpb"
