'use strict';

// @fncli/run — fncli's runtime without a parser (see docs/Typed.md).
//
// Every descriptor comes from the signature fncli-build wrote; this package
// has no acorn and never calls fn.toString(). Values are converted and
// validated by their declared types. The injected `completions` group has a
// prebuilt descriptor for the same reason.

const {run, getHandler} = require('./core');
const completions = require('./completions');
const {fromSignature, StaleSignatureError} = require('./signature');

module.exports = function fncli(commands, config = {}) {
  return run(commands, config, (runnable, commands, config) => {
    if (!config.signature) {
      throw new StaleSignatureError(
        'fncli: @fncli/run needs {signature}, the <source>.fncli.json that fncli-build writes ' +
        '(import signature from "./cli.fncli.json"; fncli(commands, {signature}))');
    }
    return fromSignature(commands, config.signature,
      config.completions === false ? null : {completions: completions.descriptor()});
  });
};
module.exports.getHandler = getHandler;
