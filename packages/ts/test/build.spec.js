const assert = require('assert');
const path = require('path');
const {build, BuildError} = require('../build');
const {fromSignature} = require('@fncli/run/signature');
const decodeArgs = require('@fncli/run/decodeArgs');

// fncli-build over test/fixtures/typed (TS 7.1 compiler API). `check` mode:
// nothing is written.
describe('fncli-build', function () {
  this.timeout(30000);
  const cwd = path.join(__dirname, 'fixtures', 'typed');
  const run = (file) => build([file], {cwd, check: true});
  let root;
  before(function () {
    const [r] = run('cli.ts');
    assert.strictEqual(r.out, path.join(cwd, 'cli.fncli.json'));
    assert.strictEqual(r.signature.source, 'cli.ts');
    root = r.signature.root;
  });

  it('reads synopses and comments as parseSignature does', function () {
    assert.strictEqual(root.synopsis, 'fixture');
    const d = root.commands.deploy.optDesc;
    assert.strictEqual(d.synopsis, 'Deploy it');
    assert.strictEqual(d.positional[0].synopsis, 'Where');
    assert.strictEqual(d.options.port.synopsis, 'Port');
  });
  it('records types, choices (in written order) and defaults', function () {
    const d = root.commands.deploy.optDesc;
    assert.deepStrictEqual(d.positional[0], {name: 'env', required: true, rest: false, synopsis: 'Where', type: 'string', choices: ['dev', 'staging', 'prod']});
    assert.deepStrictEqual(d.positional[1], {name: 'files', required: false, rest: true, synopsis: 'Files', type: 'number'});
    assert.deepStrictEqual(d.options.port, {name: 'port', hasArg: true, synopsis: 'Port', type: 'number', default: '8080'});
    assert.strictEqual(d.options.tag.type, 'string', 'String is a string');
    assert.strictEqual(d.options.dryRun.hasArg, false);
    assert.deepStrictEqual(d.options.size.choices, [1, 2, 4]);
    assert.strictEqual(d.length, 2);
  });
  it('follows references to functions declared elsewhere', function () {
    const s = root.commands.status.optDesc;
    assert.strictEqual(s.synopsis, 'Show status');
    assert.deepStrictEqual(s.options.level.choices, ['low', 'high'], 'interface member type');
    assert.strictEqual(s.options.v.alias, 'verbose');
    const p = root.commands.ping.optDesc;
    assert.deepStrictEqual(p.positional.map(x => [x.name, x.type, x.required]), [['host', 'string', true], ['count', 'number', false]]);
    assert.strictEqual(p.length, 1);
  });
  it('optional params without a default are not required', function () {
    const m = root.commands.db.optDesc;
    assert.strictEqual(m.hidden, true);
    assert.strictEqual(m.commands.migrate.optDesc.positional[0].required, false);
  });
  it('round-trips through the runtime', function () {
    const commands = {deploy(env, opts, ...files) {}, status({level, v: verbose = false}) {}, ping(host, count = 3) {}, db: {synopsis: 'HIDE', migrate(steps) {}}};
    const d = fromSignature(commands, {fncli: 1, source: 'cli.ts', root});
    const r = decodeArgs(d, ['deploy', 'prod', '--port=1', '--size=4', '5']);
    assert.strictEqual(r.error, undefined);
    assert.deepStrictEqual(r.apply, ['prod', {port: 1, size: 4}, 5]);
  });

  const fails = (file, re) => assert.throws(() => run(file), e => e instanceof BuildError && re.test(e.message));
  it('fails on unsupported types, naming the parameter', function () {
    fails('bad.ts', /^bad\.ts:2:21: parameter 'when' has unsupported type 'Date'/);
    fails('badopt.ts', /^badopt\.ts:2:23: option 'tags' has unsupported type 'string\[\] \| undefined'/);
    fails('boolpos.ts', /parameter 'force': boolean positionals are not supported/);
  });
  it('rejects a fncli(...) imported from plain "fncli" or "@fncli/js"', function () {
    fails('plain.ts', /^plain\.ts:2:1: this fncli\(\.\.\.\) is imported from "fncli".*import fncli from "@fncli\/run"/);
    fails('plainjs.ts', /^plainjs\.ts:2:1: this fncli\(\.\.\.\) is imported from "@fncli\/js".*import fncli from "@fncli\/run"/);
  });
  it('skips files without a fncli call', function () {
    assert.deepStrictEqual(run('none.ts'), []);
  });
});
