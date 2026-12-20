#!/usr/bin/env node
'use strict';
// fncli-build: write <source>.fncli.json signatures for typed mode.
// Built with plain fncli itself (untyped mode — this file is plain JS).
const fncli = require('fncli');
const { build, BuildError } = require('../build');

fncli(function fncliBuild( // Write typed-mode signatures (<source>.fncli.json) for fncli(...) calls
  {
    check = false, // Don't write; exit 1 if any signature is missing or out of date (for CI)
    q: quiet = false, // Only print errors
  },
  ...sources // TypeScript files that call fncli(...) from @fncli/run
) {
  if (!sources.length) throw 'error: pass the .ts files that call fncli(...)';
  let results;
  try {
    results = build(sources, { check });
  } catch (e) {
    if (!(e instanceof BuildError)) throw e;
    console.error('fncli-build: ' + e.message);
    process.exitCode = 1;
    return;
  }
  if (!results.length) console.error('fncli-build: no fncli(...) call found');
  for (const r of results) {
    const rel = require('path').relative(process.cwd(), r.out);
    if (check && r.stale) {
      console.error(`fncli-build: ${rel} is out of date; run fncli-build`);
      process.exitCode = 1;
    } else if (!quiet) {
      console.log(`${rel}${r.stale ? '' : ' (unchanged)'}`);
    }
  }
}, { version: require('../package.json').version, completions: false });
