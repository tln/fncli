const assert = require('assert');
const path = require('path');
const fs = require('fs');
const os = require('os');
const {spawnSync} = require('child_process');

const BIN = path.join(__dirname, '..', 'bin', 'fncli.js');
const FIXTURE = path.join(__dirname, '..', '..', 'ts', 'test', 'fixtures', 'typed');
const fncliIn = (cwd, ...args) => spawnSync(process.execPath, [BIN, ...args], {cwd, encoding: 'utf8'});
const fncli = (...args) => fncliIn(FIXTURE, ...args);

describe('fncli (the command)', function () {
  this.timeout(10000);
  it('lists build in --help', function () {
    const r = fncli('--help');
    assert.strictEqual(r.status, 0, r.stderr);
    assert.match(r.stdout, /build/);
  });
  it('build --check fails on a source without a signature file', function () {
    const r = fncli('build', '--check', 'cli.ts');
    assert.strictEqual(r.status, 1, r.stdout + r.stderr);
    assert.match(r.stderr, /out of date/);
  });

  describe('run', function () {
    let dir;
    before(function () {
      dir = fs.mkdtempSync(path.join(os.tmpdir(), 'fncli-run-'));
      const hello = `require(${JSON.stringify(require.resolve('@fncli/js'))})(function main(name, {shout = false}) {
        console.log(shout ? name.toUpperCase() : name);
      });`;
      fs.writeFileSync(path.join(dir, 'hello.js'), hello);
      fs.mkdirSync(path.join(dir, 'pkg'));
      fs.writeFileSync(path.join(dir, 'pkg', 'package.json'), '{"main": "cli.js"}');
      fs.writeFileSync(path.join(dir, 'pkg', 'cli.js'), hello);
      fs.mkdirSync(path.join(dir, 'idx'));
      fs.writeFileSync(path.join(dir, 'idx', 'index.js'), 'process.exit(3)');
    });
    after(function () { fs.rmSync(dir, {recursive: true, force: true}); });

    it('runs a file, passing the args after --', function () {
      const r = fncliIn(dir, 'run', 'hello.js', '--', 'hi', '--shout');
      assert.strictEqual(r.status, 0, r.stderr);
      assert.strictEqual(r.stdout, 'HI\n');
    });
    it('resolves like require(): extension, package.json main, index.js', function () {
      assert.strictEqual(fncliIn(dir, 'run', 'hello', '--', 'x').stdout, 'x\n');
      assert.strictEqual(fncliIn(dir, 'run', 'pkg', '--', 'y').stdout, 'y\n');
      assert.strictEqual(fncliIn(dir, 'run', 'idx').status, 3);
    });
    it("fails on something require() can't resolve", function () {
      const r = fncliIn(dir, 'run', 'nope');
      assert.strictEqual(r.status, 1);
      assert.match(r.stderr, /can't resolve nope/);
    });
    it('builds the signature of a .ts first', function () {
      fs.copyFileSync(path.join(FIXTURE, 'cli.ts'), path.join(FIXTURE, '_run.ts'));
      try {
        fncli('run', '_run.ts', '--', '--help');
        assert(fs.existsSync(path.join(FIXTURE, '_run.fncli.json')));
      } finally {
        for (const f of ['_run.ts', '_run.fncli.json']) fs.rmSync(path.join(FIXTURE, f), {force: true});
      }
    });
  });
});
