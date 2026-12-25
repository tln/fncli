'use strict';

// fncli-build — typed mode's build step (see docs/Typed.md).
//
// Reads TypeScript sources with the TS 7.1 compiler API, finds each
// `fncli(...)` call, and writes `<source>.fncli.json` beside the source: the
// same descriptor parseSignature builds at runtime, plus each parameter's type.
// `fncli(main, {signature})` from @fncli/run then runs from that file and
// never reads fn.toString().
//
// Comments and option shapes are read by parseSignature itself, run here at
// build time on the TS parameter text with the types blanked out — so typed
// and untyped mode attribute comments identically. The checker supplies the
// types; anything argv can't produce fails the build, naming the parameter.
//
// This package is a devDependency: typescript and @fncli/js (for parseSignature)
// are needed at build time only. typescript is loaded on demand.

const fs = require('fs');
const path = require('path');
const parseSignature = require('@fncli/js/parseSignature');

// Module specifiers fncli-build recognizes on the callee's import. Typed calls
// must come from the parser-free runtime; plain fncli parses at runtime and
// ignores signatures, so building for it is an error.
const RUNTIME = '@fncli/run';
const PLAIN = ['fncli', '@fncli/js'];

const FORMAT = 1;

class BuildError extends Error {}

function loadTs() {
  try {
    return { sync: require('typescript/sync'), ast: require('typescript/ast') };
  } catch (e) {
    throw new BuildError('fncli-build needs typescript >= 7.1 (a dependency of @fncli/ts; reinstall it): ' + e.message);
  }
}

// Build signatures for `files` (TS sources). Returns one entry per source that
// calls fncli: {source, out, signature, json, stale}. `check` compares against
// the file on disk instead of writing it.
// TODO: with no files, scan the whole tsconfig for fncli(...) calls.
function build(files, { cwd = process.cwd(), check = false } = {}) {
  const ts = loadTs();
  const { API, TypeFlags } = ts.sync;
  const { SyntaxKind: K, skipTrivia } = ts.ast;
  const api = new API({ cwd });
  const results = [];
  try {
    const abs = files.map(f => path.resolve(cwd, f));
    const snap = api.createSnapshot({ openFiles: abs });
    snap.operation.openedFiles.forEach((opened, i) => {
      const project = opened.project;
      const sf = project.program.getSourceFile(abs[i]);
      if (!sf) throw new BuildError(`${files[i]}: not found in its TS project`);
      const r = buildFile(sf, project, abs[i]);
      if (r) results.push(r);
    });
  } finally {
    api.close();
  }
  for (const r of results) {
    const old = fs.existsSync(r.out) ? fs.readFileSync(r.out, 'utf8') : null;
    r.stale = old !== r.json;
    if (!check && r.stale) fs.writeFileSync(r.out, r.json);
  }
  return results;

  function buildFile(sf, project, file) {
    const checker = project.checker;
    const text = sf.text;
    const calls = [];
    (function visit(n) {
      if (n.kind === K.CallExpression) {
        const from = fncliImport(n.expression);
        if (PLAIN.includes(from)) {
          fail(n, `this fncli(...) is imported from "${from}", which parses functions at runtime; ` +
            `typed mode needs: import fncli from "${RUNTIME}"`);
        }
        if (from === RUNTIME) calls.push(n);
      }
      n.forEachChild(visit);
    })(sf);
    if (!calls.length) return null;
    if (calls.length > 1) fail(calls[1], 'only one fncli(...) call per file is supported');
    const call = calls[0];
    if (!call.arguments.length) fail(call, 'fncli() needs a function or command object');
    const root = describe(call.arguments[0]);
    const signature = { fncli: FORMAT, source: path.basename(file), root };
    const out = file.replace(/\.[cm]?tsx?$/, '') + '.fncli.json';
    return { source: file, out, signature, json: JSON.stringify(signature, null, 2) + '\n' };

    // If `expr` is the default/namespace import of RUNTIME or PLAIN, which one.
    function fncliImport(expr) {
      if (expr.kind !== K.Identifier) return null;
      const sym = checker.getSymbolAtLocation(expr);
      if (!sym) return null;
      for (const h of sym.declarations) {
        for (let d = h.resolve(); d; d = d.parent) {
          let spec = null;
          if (d.kind === K.ImportDeclaration) spec = d.moduleSpecifier.text;
          else if (d.kind === K.ImportEqualsDeclaration) {
            const ref = d.moduleReference;
            spec = ref.expression ? ref.expression.text : null;
          } else if (d.kind !== K.SourceFile) continue;
          if (spec === RUNTIME || PLAIN.includes(spec)) return spec;
          break;
        }
      }
      return null;
    }

    // Command value -> descriptor (function, or group of commands).
    function describe(node) {
      while (node.kind === K.ParenthesizedExpression || node.kind === K.AsExpression ||
             node.kind === K.SatisfiesExpression) node = node.expression;
      switch (node.kind) {
        case K.ObjectLiteralExpression: return describeGroup(node);
        case K.ArrowFunction:
        case K.FunctionExpression:
        case K.FunctionDeclaration:
        case K.MethodDeclaration: return describeFunction(node);
        case K.Identifier: return describe(declarationOf(checker.getSymbolAtLocation(node), node));
        case K.VariableDeclaration:
          if (node.initializer) return describe(node.initializer);
      }
      fail(node, `unsupported command value (${K[node.kind]}); use a function or an object of commands`);
    }

    function declarationOf(sym, at) {
      if (sym && (sym.flags & ts.sync.SymbolFlags.Alias)) sym = checker.getAliasedSymbol(sym);
      const h = sym && (sym.valueDeclaration || sym.declarations[0]);
      const d = h && h.resolve();
      if (!d) fail(at, `can't find the declaration of '${at.getText()}'`);
      return d;
    }

    function describeGroup(node) {
      const commands = {};
      let synopsis = null;
      for (const prop of node.properties) {
        if (prop.kind === K.SpreadAssignment) fail(prop, 'spread in a command object is not supported');
        const name = propName(prop);
        if (prop.kind === K.ShorthandPropertyAssignment) {
          commands[name] = { name, optDesc: describe(declarationOf(checker.getShorthandAssignmentValueSymbol(prop), prop.name)) };
        } else if (prop.kind === K.MethodDeclaration) {
          commands[name] = { name, optDesc: describe(prop) };
        } else if (prop.kind === K.PropertyAssignment) {
          const init = prop.initializer;
          if (name === 'synopsis' && (init.kind === K.StringLiteral || init.kind === K.NoSubstitutionTemplateLiteral)) {
            synopsis = init.text;
            continue;
          }
          commands[name] = { name, optDesc: describe(init) };
        } else {
          fail(prop, `unsupported member in a command object (${K[prop.kind]})`);
        }
      }
      const optDesc = {
        synopsis,
        optionParamIndex: null,
        options: {},
        positional: [{ name: 'command', required: true }],
        commands,
      };
      parseSignature.markHidden(optDesc);
      return optDesc;
    }

    function propName(prop) {
      const n = prop.name;
      if (n.kind === K.Identifier || n.kind === K.StringLiteral || n.kind === K.NumericLiteral) return n.text;
      fail(prop, 'command names must be plain (no computed keys)');
    }

    function describeFunction(fn) {
      const fsf = fn.getSourceFile();
      const ftext = fsf.text;
      if (fn.typeParameters && fn.typeParameters.length) fail(fn, 'generic command functions are not supported');
      const params = Array.from(fn.parameters);

      // JS text of just the parameter list, types blanked and defaults
      // replaced by `0` (same length, so line structure — which comment
      // attribution depends on — is untouched), then parsed by parseSignature.
      const open = openParen(fn, ftext);
      const close = closeParen(fn, params, open, ftext);
      const chars = ftext.slice(0, close).split('');
      const blank = (from, to) => { for (let i = from; i < to; i++) if (chars[i] !== '\n') chars[i] = ' '; };
      const zero = (init) => { const s = init.getStart(fsf); blank(s, init.end); chars[s] = '0'; };
      for (const p of params) {
        if (p.name.kind === K.Identifier && p.name.text === 'this') fail(p, "a 'this' parameter is not supported");
        if (p.type) blank(p.name.end, p.type.end);
        else if (p.questionToken) blank(p.name.end, p.questionToken.end);
        if (p.initializer) zero(p.initializer);
        if (p.name.kind === K.ObjectBindingPattern) {
          for (const el of p.name.elements) if (el.initializer) zero(el.initializer);
        }
      }
      const js = 'function(' + chars.slice(open + 1, close).join('') + '){}';
      const desc = parseSignature.parseFunction(js);

      // Overlay types, optionality and arity from the checker.
      let posIx = 0, length = null;
      params.forEach((p, i) => {
        if (length == null && (p.initializer || p.dotDotDotToken)) length = i;
        if (p.name.kind === K.ArrayBindingPattern) fail(p, 'array destructuring is not supported');
        if (p.name.kind === K.ObjectBindingPattern) {
          for (const el of p.name.elements) {
            const key = el.propertyName ? el.propertyName.text : el.name.text;
            if (el.dotDotDotToken) fail(el, `rest element '...${el.name.text}' in the options object is not supported`);
            if (el.name.kind !== K.Identifier) fail(el, `option '${key}': nested destructuring is not supported`);
            const t = classify(checker.getTypeAtLocation(el.name), el, `option '${key}'`, true,
              memberTypeNode(p.type, key));
            const opt = desc.options[key];
            Object.assign(opt, t, { hasArg: t.type !== 'boolean' });
            if (el.initializer) opt.default = el.initializer.getText(fsf);
          }
          return;
        }
        const name = p.name.text;
        const pos = desc.positional[posIx++];
        let type = checker.getTypeAtLocation(p.name);
        if (p.dotDotDotToken) {
          if (!checker.isArrayType(type)) fail(p, `rest parameter '${name}' must be an array type`);
          type = checker.getTypeArguments(type)[0];
        }
        const t = classify(type, p, `parameter '${name}'`, false,
          p.dotDotDotToken ? elementTypeNode(p.type) : p.type);
        if (t.type === 'boolean') fail(p, `parameter '${name}': boolean positionals are not supported (use an option flag)`);
        Object.assign(pos, t);
        pos.required = !p.questionToken && !p.initializer && !p.dotDotDotToken;
        if (p.initializer) pos.default = p.initializer.getText(fsf);
      });
      // fn.length, compared at runtime as a cheap staleness tripwire.
      desc.length = length == null ? params.length : length;
      // Aliases are stored once, under the canonical name; the runtime relinks.
      for (const key of Object.keys(desc.options)) {
        if (desc.options[key].name !== key) delete desc.options[key];
      }
      return desc;
    }

    // Type -> what fncli produces from argv for it, or a build error.
    // `undefined` is dropped: it's what a missing optional value becomes.
    function classify(type, node, label, isOption, typeNode) {
      let parts = type.isUnionType() ? Array.from(type.getTypes()) : [type];
      parts = parts.filter(t => !(t.flags & TypeFlags.Undefined));
      const all = flag => parts.length > 0 && parts.every(t => t.flags & flag);
      if (all(TypeFlags.BooleanLiteral) && parts.length === 2) return { type: 'boolean' };
      if (parts.length === 1) {
        const t = parts[0];
        if (t.flags & TypeFlags.String) return { type: 'string' };
        if (t.flags & TypeFlags.Number) return { type: 'number' };
        if (t.flags & TypeFlags.Boolean) return { type: 'boolean' };
        const name = boxedName(t);
        if (name === 'String') return { type: 'string' };
        if (name === 'Number') return { type: 'number' };
      }
      if (all(TypeFlags.StringLiteral)) return { type: 'string', choices: inDeclaredOrder(parts.map(t => t.value), typeNode) };
      if (all(TypeFlags.NumberLiteral)) return { type: 'number', choices: inDeclaredOrder(parts.map(t => t.value), typeNode) };
      fail(node, `${label} has unsupported type '${checker.typeToString(type)}' ` +
        `(supported: string, number, ${isOption ? 'boolean, ' : ''}string or number literal unions)`);
    }

    // The checker orders union members its own way; help and completions
    // should list choices as written. Read the order off the type annotation
    // (following type aliases); anything not found there keeps checker order.
    function inDeclaredOrder(values, typeNode) {
      const written = [];
      (function walk(n, depth) {
        n = resolveTypeNode(n, depth);
        if (!n) return;
        if (n.kind === K.UnionType) { for (const t of n.types) walk(t, depth + 1); return; }
        if (n.kind === K.LiteralType) {
          const lit = n.literal;
          if (lit.kind === K.StringLiteral || lit.kind === K.NoSubstitutionTemplateLiteral) written.push(lit.text);
          else if (lit.kind === K.NumericLiteral) written.push(Number(lit.text));
        }
      })(typeNode, 0);
      const ordered = written.filter((v, i) => values.includes(v) && written.indexOf(v) === i);
      return ordered.concat(values.filter(v => !ordered.includes(v)));
    }

    // Unwrap parens and follow a type reference to its alias or interface
    // declaration (bounded, in case of recursive aliases).
    function resolveTypeNode(n, depth = 0) {
      while (n && depth++ < 20) {
        if (n.kind === K.ParenthesizedType) { n = n.type; continue; }
        if (n.kind === K.TypeReference) {
          let sym = checker.getSymbolAtLocation(n.typeName);
          if (sym && (sym.flags & ts.sync.SymbolFlags.Alias)) sym = checker.getAliasedSymbol(sym);
          const h = sym && sym.declarations[0];
          const d = h && h.resolve();
          if (d && d.kind === K.TypeAliasDeclaration) { n = d.type; continue; }
          return d && d.kind === K.InterfaceDeclaration ? d : null;
        }
        return n;
      }
      return null;
    }

    // Type node of property `key` in an options param's annotation.
    function memberTypeNode(typeNode, key) {
      const n = resolveTypeNode(typeNode);
      if (!n || (n.kind !== K.TypeLiteral && n.kind !== K.InterfaceDeclaration)) return null;
      const m = Array.from(n.members).find(m => m.name && m.name.text === key);
      return m ? m.type : null;
    }

    // `T[]` / `Array<T>` -> T's node.
    function elementTypeNode(typeNode) {
      const n = resolveTypeNode(typeNode);
      if (n && n.kind === K.ArrayType) return n.elementType;
      if (typeNode && typeNode.kind === K.TypeReference && typeNode.typeArguments) return typeNode.typeArguments[0];
      return null;
    }

    // `String` / `Number` — the global lib interfaces, not a user type that
    // happens to share the name.
    function boxedName(t) {
      if (!(t.flags & TypeFlags.Object)) return null;
      const sym = t.getSymbol();
      if (!sym || (sym.name !== 'String' && sym.name !== 'Number')) return null;
      const d = sym.declarations[0] && sym.declarations[0].resolve();
      const dsf = d && d.getSourceFile();
      return dsf && project.program.isSourceFileDefaultLibrary(dsf) ? sym.name : null;
    }

    // Position of the parameter list's `(`: skip the name, `async`,
    // `function` and `*` that may precede it.
    function openParen(fn, t) {
      let pos = fn.name ? fn.name.end : fn.getStart(fn.getSourceFile());
      for (;;) {
        pos = skipTrivia(t, pos);
        if (t[pos] === '(') return pos;
        if (/[\w$*]/.test(t[pos])) { while (/[\w$*]/.test(t[pos])) pos++; continue; }
        fail(fn, 'command functions need a parenthesized parameter list');
      }
    }

    // Position of the closing `)`, past a trailing comma and the comments
    // that trail the last parameter (those describe it).
    function closeParen(fn, params, open, t) {
      let pos = params.length ? params[params.length - 1].end : open + 1;
      pos = skipTrivia(t, pos);
      if (t[pos] === ',') pos = skipTrivia(t, pos + 1);
      if (t[pos] !== ')') fail(fn, "can't find the end of the parameter list");
      return pos;
    }

    function fail(node, message) {
      const nsf = node.getSourceFile();
      const start = node.getStart(nsf);
      const before = nsf.text.slice(0, start).split('\n');
      const where = `${path.relative(cwd, nsf.fileName)}:${before.length}:${before[before.length - 1].length + 1}`;
      throw new BuildError(`${where}: ${message}`);
    }
  }
}

module.exports = { build, BuildError, FORMAT };
