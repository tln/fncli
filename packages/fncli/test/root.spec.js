const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const {execFileSync} = require('child_process');

// Local tools link to the repo root (npm link, node_modules/fncli -> repo), so
// the private workspace root must keep resolving as plain fncli.
const ROOT = path.join(__dirname, '..', '..', '..');

describe('repo root as plain fncli', function () {
  it('package.json main and types point at packages/fncli', function () {
    const pkg = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8'));
    assert.strictEqual(require.resolve(path.join(ROOT, pkg.main)), require.resolve('..'));
    assert(fs.existsSync(path.join(ROOT, pkg.types)), pkg.types);
    assert.strictEqual(path.resolve(ROOT, pkg.types), path.join(__dirname, '..', 'index.d.ts'));
  });
  it('require(<repo root>) from outside the repo runs a function', function () {
    const script = `require(${JSON.stringify(ROOT)})(function main(name, {shout = false}) {
      process.stdout.write('hi ' + name + ' ' + shout);
    }, {argv: ['node', 'x', 'you', '--shout']});`;
    const out = execFileSync(process.execPath, ['-e', script], {cwd: os.tmpdir(), encoding: 'utf8'});
    assert.strictEqual(out, 'hi you true');
  });
});
