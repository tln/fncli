const assert = require('assert');
const decodeArgs = require('@fncli/run/decodeArgs');
const completions = require('@fncli/run/completions');
const parseSignature = require('../parseSignature');
const fncli = require('../index');

// Where typed mode (@fncli/run) meets the parser, which lives only here.
describe('typed mode: decodeArgs (with the parser)', function () {
  it('untyped descriptors pass strings through', function () {
    const d = parseSignature((a, {port}) => {});
    const r = decodeArgs(d, ['--port=abc', '1']);
    assert.strictEqual(r.error, undefined);
    assert.deepStrictEqual(r.apply, ['1', {port: 'abc'}]);
  });
});

describe('typed mode: fromSignature (with the parser)', function () {
  it('the prebuilt completions descriptor matches what parseSignature reads', function () {
    assert.deepStrictEqual(completions.descriptor(), parseSignature(completions.commands({})));
  });
});

describe('plain fncli and {signature}', function () {
  it('refuses {signature}, pointing at @fncli/run', function () {
    const origError = console.error;
    let msg, called = false;
    console.error = (e) => { msg = e; };
    try {
      fncli(function (a) { called = true; }, {signature: {fncli: 1, root: {}}, argv: ['node', 'cli.js', 'x']});
      assert.strictEqual(process.exitCode, 1);
    } finally {
      console.error = origError;
      process.exitCode = 0;
    }
    assert.strictEqual(called, false);
    assert(/typed mode, which lives in @fncli\/run/.test(msg), msg);
  });
});
