const assert = require('assert');
const path = require('path');
const {execFileSync} = require('child_process');

describe('fncli 1.x', function () {
  it('require("fncli") is @fncli/js', function () {
    assert.strictEqual(require('..'), require('@fncli/js'));
    assert.strictEqual(require('../parseSignature'), require('@fncli/js/parseSignature'));
  });
  it('the fncli command is @fncli/cli', function () {
    const out = execFileSync(process.execPath, [path.join(__dirname, '..', 'bin', 'fncli.js'), '--help'], {encoding: 'utf8'});
    assert.match(out, /build/);
  });
});
