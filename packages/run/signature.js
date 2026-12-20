'use strict';

// Typed mode runtime: turn a signature written by fncli-build into the same
// descriptor parseSignature builds, without ever reading fn.toString().
//
// Staleness: a signature describes code as it was at build time. Without the
// source we can't compare it exactly, so we check what is observable for free
// and fail loudly on any mismatch:
//   - the command tree: same names, same function-vs-group at every level;
//   - each function's arity (fn.length: params before the first default/rest).
// Changes that keep both (eg a param's type or comment) are caught by
// `fncli-build --check` in CI, not here.

const FORMAT = 1;

class StaleSignatureError extends Error {}

// `commands` is the user's value; `extra` maps injected sibling commands (the
// built-in `completions` group) to their prebuilt descriptors.
function fromSignature(commands, signature, extra) {
  if (!signature || signature.fncli !== FORMAT || !signature.root) {
    throw new StaleSignatureError('fncli: not a fncli signature (format ' + FORMAT + '); re-run fncli-build');
  }
  const where = signature.source ? ' (' + signature.source + ')' : '';
  const stale = (path, why) => {
    throw new StaleSignatureError(`fncli: signature${where} is stale at '${path.join(' ') || '<root>'}': ${why}; re-run fncli-build`);
  };
  let root = describe(commands, signature.root, []);
  if (extra) {
    // Mirror buildRunnable: a bare function becomes the '' default command.
    if (typeof commands === 'function') {
      root = group(null, { '': { name: '', optDesc: root } });
    }
    for (const name in extra) root.commands[name] = { name, optDesc: clone(extra[name]) };
  }
  return root;

  function describe(handler, node, path) {
    const isGroup = !!node.commands;
    if (typeof handler === 'function') {
      if (isGroup) stale(path, 'code has a function, signature has a command group');
      if (handler.length !== node.length) stale(path, `function takes ${handler.length} leading params, signature says ${node.length}`);
      return relink(clone(node));
    }
    if (!handler || typeof handler !== 'object') stale(path, 'not a function or command object');
    if (!isGroup) stale(path, 'code has a command group, signature has a function');
    const commands = {};
    for (const name in handler) {
      if (name === 'synopsis' && typeof handler[name] === 'string') continue;
      if (!node.commands[name]) stale(path.concat(name), 'command missing from signature');
      commands[name] = { name, optDesc: describe(handler[name], node.commands[name].optDesc, path.concat(name)) };
    }
    for (const name in node.commands) {
      if (!commands[name]) stale(path.concat(name), 'command missing from code');
    }
    return group(node, commands);
  }
}

function group(node, commands) {
  const d = {
    synopsis: node ? node.synopsis : null,
    optionParamIndex: null,
    options: {},
    positional: [{ name: 'command', required: true }],
    commands,
  };
  if (node && node.hidden) d.hidden = true;
  return d;
}

// Aliases are stored once in the signature; point the alias key at the same
// option object, as parseSignature does.
function relink(d) {
  for (const key of Object.keys(d.options)) {
    const opt = d.options[key];
    if (opt.alias) d.options[opt.alias] = opt;
  }
  return d;
}

function clone(x) {
  return JSON.parse(JSON.stringify(x));
}

module.exports = { fromSignature, StaleSignatureError, FORMAT };
