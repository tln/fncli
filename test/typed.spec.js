const assert = require('assert');
const decodeArgs = require('../decodeArgs');
const parseSignature = require('../parseSignature');
const completions = require('../completions');
const usage = require('../usage');
const {fromSignature, StaleSignatureError} = require('../signature');
const fncli = require('../index');

// Typed mode runtime (docs/Typed.md): signatures as fncli-build writes them.
const deployDesc = () => ({
  synopsis: 'Deploy it',
  optionParamIndex: 1,
  options: {
    port: {name: 'port', hasArg: true, synopsis: 'Port', type: 'number', default: '8080'},
    env: {name: 'env', hasArg: true, synopsis: null, type: 'string', choices: ['dev', 'prod']},
    n: {name: 'n', hasArg: false, synopsis: null, alias: 'dryRun', type: 'boolean'},
    size: {name: 'size', hasArg: true, synopsis: null, type: 'number', choices: [1, 2]},
  },
  positional: [
    {name: 'target', required: true, rest: false, synopsis: null, type: 'string'},
    {name: 'counts', required: false, rest: true, synopsis: null, type: 'number'},
  ],
  length: 2,
});
const sig = (root) => ({fncli: 1, source: 'cli.ts', root});
const groupSig = () => sig({
  synopsis: null, optionParamIndex: null, options: {},
  positional: [{name: 'command', required: true}],
  commands: {deploy: {name: 'deploy', optDesc: deployDesc()}},
});
// A handler whose source must never be read in typed mode.
function untouchable(fn) {
  fn.toString = () => { throw new Error('typed mode read fn.toString()'); };
  return fn;
}

describe('typed mode: decodeArgs conversion', function () {
  const decode = (args) => {
    const d = fromSignature(untouchable(function (target, opts, ...counts) {}), sig(deployDesc()));
    return decodeArgs(d, args);
  };

  it('converts number options, long and short forms', function () {
    const r = decode(['--port=9000', 'x']);
    assert.strictEqual(r.error, undefined);
    assert.strictEqual(r.optionValues.port, 9000);
  });
  it('rejects a non-number', function () {
    assert.strictEqual(decode(['--port=abc', 'x']).error, 'Invalid number for --port: "abc"');
  });
  it('rejects an empty number (Number("") would be 0)', function () {
    assert.strictEqual(decode(['--port=', 'x']).error, 'Invalid number for --port: ""');
  });
  it('accepts a listed choice and rejects others', function () {
    assert.strictEqual(decode(['--env=prod', 'x']).optionValues.env, 'prod');
    assert.strictEqual(decode(['--env=qa', 'x']).error, 'Invalid value for --env: "qa" (expected dev|prod)');
  });
  it('number choices compare as numbers', function () {
    assert.strictEqual(decode(['--size', '2', 'x']).optionValues.size, 2);
    assert.strictEqual(decode(['--size=3', 'x']).error, 'Invalid value for --size: "3" (expected 1|2)');
  });
  it('boolean options are flags', function () {
    const r = decode(['-n', 'x']);
    assert.strictEqual(r.error, undefined);
    assert.strictEqual(r.optionValues.n, true);
    assert.strictEqual(decode(['--dry-run', 'x']).error, undefined);
  });
  it('converts each rest element', function () {
    const r = decode(['x', '1', '2', '3']);
    assert.deepStrictEqual(r.apply, ['x', {}, 1, 2, 3]);
    assert.strictEqual(decode(['x', '1', 'two']).error, 'Invalid number for counts: "two"');
  });
  it('untyped descriptors pass strings through', function () {
    const d = parseSignature((a, {port}) => {});
    const r = decodeArgs(d, ['--port=abc', '1']);
    assert.strictEqual(r.error, undefined);
    assert.deepStrictEqual(r.apply, ['1', {port: 'abc'}]);
  });
});

describe('typed mode: fromSignature', function () {
  it('relinks aliases to the same option object', function () {
    const d = fromSignature(function (a, b) {}, sig(deployDesc()));
    assert.strictEqual(d.options.dryRun, d.options.n);
  });
  it('wraps a bare function as the default command beside completions', function () {
    const d = fromSignature(function (a, b) {}, sig(deployDesc()), {completions: completions.descriptor()});
    assert.deepStrictEqual(Object.keys(d.commands), ['', 'completions']);
    assert.strictEqual(d.commands[''].optDesc.synopsis, 'Deploy it');
  });
  it('the prebuilt completions descriptor matches what parseSignature reads', function () {
    assert.deepStrictEqual(completions.descriptor(), parseSignature(completions.commands({})));
  });

  const stale = (commands, signature, re) =>
    assert.throws(() => fromSignature(commands, signature), e => e instanceof StaleSignatureError && re.test(e.message));
  it('rejects a non-signature', function () {
    stale(() => {}, {}, /not a fncli signature/);
    stale(() => {}, {fncli: 99, root: {}}, /not a fncli signature/);
  });
  it('detects an arity change', function () {
    stale(function (a, b, c) {}, sig(deployDesc()), /stale at '<root>': function takes 3 leading params, signature says 2/);
  });
  it('detects added and removed commands', function () {
    stale({deploy(a, b) {}, extra() {}}, groupSig(), /stale at 'extra': command missing from signature/);
    stale({}, groupSig(), /stale at 'deploy': command missing from code/);
  });
  it('detects function vs group swaps', function () {
    stale({deploy: {sub() {}}}, groupSig(), /code has a command group, signature has a function/);
    stale(function () {}, groupSig(), /code has a function, signature has a command group/);
  });
});

describe('typed mode: fncli(main, {signature})', function () {
  let errs, outs;
  function run(commands, args, config) {
    const origError = console.error, origLog = console.log;
    errs = []; outs = [];
    console.error = (e) => errs.push(e);
    console.log = (e) => outs.push(e);
    try {
      return fncli(commands, {...config, argv: ['node', 'cli.js'].concat(args)});
    } finally {
      console.error = origError;
      console.log = origLog;
      process.exitCode = 0;
    }
  }

  it('calls the handler with typed values, never reading its source', function () {
    let got;
    const commands = {deploy: untouchable(function (target, opts, ...counts) { got = {target, opts, counts}; })};
    run(commands, ['deploy', 'web', '--port=81', '--env=dev', '7'], {signature: groupSig()});
    assert.deepStrictEqual(errs, []);
    assert.deepStrictEqual(got, {target: 'web', opts: {port: 81, env: 'dev'}, counts: [7]});
  });
  it('help shows types, choices and defaults', function () {
    run({deploy: untouchable(function (a, b) {})}, ['deploy', '--help'], {signature: groupSig()});
    const text = outs.join('\n');
    assert(/--port=<number>\s+Port \(default: 8080\)/.test(text), text);
    assert(/--env=<dev\|prod>/.test(text), text);
  });
  it('a stale signature is a clean error with exit code 1', function () {
    const origError = console.error;
    let msg;
    console.error = (e) => { msg = e; };
    try {
      fncli({deploy(a, b, c) {}}, {signature: groupSig(), argv: ['node', 'cli.js', 'deploy']});
      assert.strictEqual(process.exitCode, 1);
    } finally {
      console.error = origError;
      process.exitCode = 0;
    }
    assert(/is stale at 'deploy'.*re-run fncli-build/.test(msg), msg);
  });
  it('choices complete without a handler', async function () {
    const d = fromSignature({deploy(a, b) {}}, groupSig());
    const reply = await completions.reply(completions.decode(['deploy', 'x'], '--env=', d), {});
    const values = (reply.items || reply).map(i => i.value || i);
    assert.deepStrictEqual(values, ['--env=dev', '--env=prod']);
  });
});
