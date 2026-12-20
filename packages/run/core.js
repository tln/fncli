// The shared runner behind both entry points:
//   - @fncli/run (index.js here): descriptors come from fncli-build's signature;
//   - fncli: descriptors come from parseSignature (fn.toString() + acorn).
// This package never parses functions — `describe` is supplied by the caller.

const DEFAULT_OPTS = {
  help: true
};

const decodeArgs = require('./decodeArgs');
const usage = require('./usage');
const completions = require('./completions');
const {StaleSignatureError} = require('./signature');

/**
 * Decode argv against the descriptor `describe` builds, then call the handler.
 *
 * @param commands  a function, or an object of commands
 * @param options   fncli's config ({argv, help, version, completions, ...})
 * @param describe  (runnable, commands, config) => descriptor; `runnable` is
 *                  `commands` plus the injected `completions` group
 */
function run(commands, {argv=process.argv, ...config}={}, describe) {
  config = Object.assign({}, DEFAULT_OPTS, config);
  try {
    return parseAndRun(argv, commands, config, describe);
  } catch(e) {
    if (e instanceof StaleSignatureError) {
      // A build problem, not a bug: say what to do, no stack trace.
      process.exitCode = 1;
      console.error(e.message);
      return;
    }
    console.error(e);
  }
}

function parseAndRun(argv, commands, config, describe) {
  const [, arg0, ...args] = argv;

  // Shell completion is built in and on by default: the `completions` command
  // group is injected as an ordinary sibling command (dispatched by name, no
  // special casing) — it prints/installs the shell stub and answers the per-TAB
  // runtime (`completions v1 -- …`). A bare function becomes the '' default
  // command, so `fncli(fn)` runs fn while `completions` sits beside it. Opt out
  // (freeing the name) with {completions: false}.
  const cctx = { config: config.completions || {} };
  const runnable = buildRunnable(commands, config, cctx);

  const opts = describe(runnable, commands, config);
  opts.arg0 = arg0;
  if (config.help) {
    addHelpOption(opts);
  }
  // `version` is explicit: fncli never guesses it. Pass the string (eg
  // `{version: require('./package.json').version}`) and `--version` is
  // registered and full help gains a `version:` section.
  if (config.version) {
    opts.version = String(config.version);
    addVersionOption(opts);
  }
  cctx.opts = opts;
  // The `completions` group and its `v1` runtime hide themselves via a `HIDE`
  // synopsis (see completions.js / parseSignature), so nothing to poke here.

  const decoded = decodeArgs(opts, args);
  // --version wins over --help and over any decode error: it answers a question
  // about the program, not about this invocation. Only fncli's own option
  // triggers it — a user-defined `version` option is theirs to handle.
  const active = decoded.command ? decoded.command.optDesc : opts;
  const versionOpt = active.options.version;
  if (versionOpt && versionOpt.builtin && decoded.optionValues.version) {
    console.log(usage.versionText(opts));
    return;
  }
  const isHelpRequested = config.help && decoded.optionValues.help;
  if (isHelpRequested) {
    decoded.error = true;
  }
  if (decoded.error) {
    const text = usage({...decoded, isHelp: isHelpRequested});
    if (isHelpRequested) {
      // Requested help is not an error: print to stdout (pipeable), exit 0.
      console.log(text);
    } else {
      process.exitCode = 2;
      console.error(text);
    }
  } else {
    const func = getHandler(runnable, decoded.commandPath);
    applyFunc(decoded, func);
  }
}

// Assemble the runnable command map: the user's commands plus the built-in
// `completions` group. A bare function becomes the '' default command, so
// `fncli(fn)` === `fncli({ '': fn })` with `completions` as a sibling.
function buildRunnable(commands, config, cctx) {
  if (config.completions === false) return commands;
  const group = completions.commands(cctx);
  if (typeof commands === 'function') {
    return { '': commands, completions: group };
  }
  return Object.assign({}, commands, { completions: group });
}

// Register --help on the top-level descriptor and every (nested) command, so
// `cmd sub --help` decodes after the option context switches to the
// sub-command. User-defined help/h options are left alone.
function addHelpOption(optDesc) {
  if (optDesc.commands) {
    for (let name in optDesc.commands) {
      addHelpOption(optDesc.commands[name].optDesc);
    }
  }
  if (optDesc.options.help) return;
  const help = {name: 'help', hasArg: false, builtin: true, synopsis: 'Prints this message'};
  if (!optDesc.options.h) {
    help.alias = 'h';
    optDesc.options.h = help;
  }
  optDesc.options.help = help;
}

// Register --version everywhere --help goes, and for the same reason: a bare
// function is wrapped as the '' default command, so decoding never consults the
// top-level options. No short alias — `-V` is left to the user. A user-defined
// `version` option is left alone.
function addVersionOption(optDesc) {
  if (optDesc.commands) {
    for (let name in optDesc.commands) {
      addVersionOption(optDesc.commands[name].optDesc);
    }
  }
  if (optDesc.options.version) return;
  optDesc.options.version = {name: 'version', hasArg: false, builtin: true, synopsis: 'Prints the version'};
}

function getHandler(commands, commandPath) {
  // Walk the decoded command path down to the handler function.
  let handler = commands;
  for (let name of commandPath) {
    handler = handler[name];
  }
  if (typeof handler !== 'function') {
    throw new Error('invalid type: ' + typeof handler);
  }
  return handler;
}

/**
 * Apply the decoded argument result, including printing out usage errors.
 *
 * @param {*} args
 * @param {*} func
 */
function applyFunc(decoded, func) {
  let result;
  try {
    result = func.apply(null, decoded.apply);
  } catch(e) {
    handleHandlerError(decoded, e);
    return;
  }
  if (result && typeof result.then === 'function') {
    // Async handler — await the promise but keep error handling consistent.
    return result.then(
      r => handleReturn(decoded, r),
      e => handleHandlerError(decoded, e)
    );
  }
  handleReturn(decoded, result);
}

function handleReturn(decoded, result) {
  if (typeof result === 'string' && result.startsWith('error:')) {
    process.exitCode = 1;
    console.error(usage({...decoded, error: result}));
  }
}

function handleHandlerError(decoded, e) {
  if (e && typeof e.toString === 'function' && e.toString().startsWith('error:')) {
    process.exitCode = 1;
    console.error(usage({...decoded, error: e.toString()}));
  } else {
    throw e;
  }
}

module.exports = { run, getHandler };
