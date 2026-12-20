'use strict';

const parseSignature = require('./parseSignature');
const {run, getHandler} = require('@fncli/run/core');

/**
 * fncli - function-based cli scaffold.
 * Parses argv based on the given function signature, and
 * then calls the function.
 *
 * The runner (decoding, usage, completions) is @fncli/run's; this package
 * adds the parser. Typed mode (descriptors from fncli-build, no parsing) is
 * @fncli/run itself — see docs/Typed.md.
 */
module.exports = function (commands, config) {
  if (config && config.signature) {
    // Not silently ignored: parsing anyway would break exactly the builds
    // (removeComments, minifiers) typed mode exists for.
    process.exitCode = 1;
    console.error('fncli: {signature} is typed mode, which lives in @fncli/run: ' +
      'import fncli from "@fncli/run" (plain fncli always parses the function)');
    return;
  }
  return run(commands, config, runnable => parseSignature(runnable));
};
module.exports.getHandler = getHandler;
