'use strict';
// `fncli run`: resolve a CLI the way require() does, build its typed-mode
// signature if it's TypeScript, then run it with node.
const path = require('path');
const { spawnSync } = require('child_process');

module.exports = function run( // Run a CLI; TypeScript gets its signature built first
  target, // A file or directory, resolved like require(): a directory uses package.json "main", then index.js
  ...args // Arguments for the CLI; put them after --
) {
  let file;
  try {
    file = require.resolve(path.resolve(target));
  } catch (e) {
    throw `error: can't resolve ${target} (resolved like require(): a file, or a directory with package.json "main" or index.js)`;
  }
  if (/\.[cm]?ts$/.test(file)) {
    // Running TS relies on Node's type stripping.
    const { build, BuildError } = require('@fncli/ts');
    try {
      build([file]);
    } catch (e) {
      if (!(e instanceof BuildError)) throw e;
      console.error('fncli run: ' + e.message);
      process.exitCode = 1;
      return;
    }
  }
  const r = spawnSync(process.execPath, [file, ...args], { stdio: 'inherit' });
  if (r.error) throw r.error;
  process.exitCode = r.status === null ? 1 : r.status;
};
