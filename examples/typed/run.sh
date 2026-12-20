#!/usr/bin/env bash
# Typed mode, end to end: write the signature, compile (removeComments: true,
# so runtime parsing would have nothing to read), run. Args pass through.
set -eu
cd "$(dirname "$0")"

../../bin/fncli-build.js -q src/cli.ts   # in your project: npx fncli-build src/cli.ts
../../node_modules/.bin/tsc -p .         # needs typescript >= 7.1
node dist/cli.js "$@"
