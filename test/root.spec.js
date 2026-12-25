const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const {execFileSync} = require('child_process');

// The repo root is the fncli 1.x package; require(root) is @fncli/js.
const ROOT = path.join(__dirname, '..');

describe('repo root is fncli', function () {
  it('require(<repo root>) from outside the repo runs a function', function () {
    const script = `require(${JSON.stringify(ROOT)})(function main(name, {shout = false}) {
      process.stdout.write('hi ' + name + ' ' + shout);
    }, {argv: ['node', 'x', 'you', '--shout']});`;
    const out = execFileSync(process.execPath, ['-e', script], {cwd: os.tmpdir(), encoding: 'utf8'});
    assert.strictEqual(out, 'hi you true');
  });
});
