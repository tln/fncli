const assert = require('assert');
const fs = require('fs');
const path = require('path');
const {execFileSync} = require('child_process');

// @fncli/run must be structurally unable to parse functions: no acorn (and
// no typescript) loaded, and none in the dependency tree it declares.
const PKG = path.join(__dirname, '..');
const FORBIDDEN = ['acorn', 'typescript'];

describe('@fncli/run isolation', function () {
  it('loading and running it leaves no acorn or typescript in require.cache', function () {
    // A fresh process: mocha's own cache would muddy the answer.
    const script = `
      const fncli = require(${JSON.stringify(PKG)});
      const signature = {fncli: 1, source: 'x.ts', root: {synopsis: null, optionParamIndex: null,
        options: {}, positional: [{name: 'who', required: true, rest: false, synopsis: null, type: 'string'}], length: 1}};
      fncli(function (who) {}, {signature, argv: ['node', 'x', 'me']});
      fncli(function (who) {}, {signature, argv: ['node', 'x', '--help']});
      process.stdout.write(JSON.stringify(Object.keys(require.cache)));
    `;
    const out = execFileSync(process.execPath, ['-e', script], {encoding: 'utf8', env: {...process.env, NO_COLOR: '1'}});
    const loaded = JSON.parse(out.slice(out.lastIndexOf('[')));
    assert(loaded.some(f => f.endsWith(path.join('run', 'decodeArgs.js'))), 'sanity: the runtime was loaded');
    const bad = loaded.filter(f => FORBIDDEN.some(m => f.includes(path.sep + 'node_modules' + path.sep + m + path.sep)));
    assert.deepStrictEqual(bad, []);
  });

  it('declares no path to acorn or typescript in its dependency tree', function () {
    const seen = new Set();
    (function walk(dir) {
      const pkg = JSON.parse(fs.readFileSync(path.join(dir, 'package.json'), 'utf8'));
      const deps = Object.assign({}, pkg.dependencies, pkg.optionalDependencies, pkg.peerDependencies);
      for (const name of Object.keys(deps)) {
        assert(!FORBIDDEN.includes(name), `${pkg.name} depends on ${name}`);
        if (seen.has(name)) continue;
        seen.add(name);
        const found = findPackage(name, dir);
        if (found) walk(found);
      }
    })(PKG);
    assert(seen.has('picocolors') && seen.has('shell-complete'), [...seen].join(', '));
  });

  it('fails cleanly without {signature}', function () {
    const fncli = require('..');
    const origError = console.error;
    let msg, called = false;
    console.error = (e) => { msg = e; };
    try {
      fncli(function (a) { called = true; }, {argv: ['node', 'cli.js', 'x']});
      assert.strictEqual(process.exitCode, 1);
    } finally {
      console.error = origError;
      process.exitCode = 0;
    }
    assert.strictEqual(called, false);
    assert(/@fncli\/run needs \{signature\}/.test(msg), msg);
  });
});

// Node's lookup: <dir>/node_modules/<name>, then each ancestor's.
function findPackage(name, from) {
  for (let dir = from; ; dir = path.dirname(dir)) {
    const candidate = path.join(dir, 'node_modules', name);
    if (fs.existsSync(path.join(candidate, 'package.json'))) return fs.realpathSync(candidate);
    if (path.dirname(dir) === dir) return null;
  }
}
