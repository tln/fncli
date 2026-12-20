#!/usr/bin/env bash
# Typed mode, end to end: write the signature, compile (removeComments: true,
# so runtime parsing would have nothing to read), run. Args pass through.
#
# In your project: npm i @fncli/run && npm i -D @fncli/ts
# (here both resolve to ../../packages via the workspace root's node_modules).
set -eu
cd "$(dirname "$0")"

../../node_modules/.bin/fncli-build -q src/cli.ts   # in your project: npx fncli-build src/cli.ts
../../node_modules/.bin/tsc -p .                    # typescript >= 7.1 (comes with @fncli/ts)
node dist/cli.js "$@"
