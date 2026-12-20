# Typed mode

Status: **working** (branch `typed`, unpushed). Planned work at the top, reality below. Map of all docs: [docs/README.md](README.md).

## Planned / todo

- **Before merge**
  - `exports` map for `@fncli/run` (today `fncli` deep-requires `core`, `signature`, …) → [Packages](Packages.md#todo)
  - claim the `@fncli` npm org (Tony: `npm login`, npmjs.com/org/create)
  - `.DS_Store` → `.gitignore`
- **After merge**
  - relink local tools (4 links: [Packages § Linked tools](Packages.md#linked-tools))
  - `fncli/build`: acorn engine, plain JS → `.fncli.json` → `@fncli/run`; `fncli-build` sends `.js` to it
    - optional: literal default → type (`port = 8080` → number)
  - `fncli-build --bundle -o bin/mycli`: one file, shebang, esbuild; names `usage:` from `-o`
    - later: Node SEA → native binary
  - content mapper spike: stale = compile-time error → [ContentMapper](ContentMapper.md)
  - engine caveats map (big) → [Engines](Engines.md)
  - `--watch` / prebuild recipe
- **Rough edges** (detail in [§ Rough edges](#rough-edges--later))
  - comments inside type literal dropped
  - `--no-x` for boolean options defaulting to `true`
  - integer-only numbers; `Number("0x10")`
  - scan the whole tsconfig; >1 fncli call per file
  - JSDoc as synopsis
- **Release:** `fncli` 0.10 + `@fncli/run`/`@fncli/ts` 0.10.0 lockstep → [Roadmap](Roadmap.md)

---

# Reality

## Goals

1. **Build replaces runtime parsing.** In typed mode the runtime reads only build output. It never calls `fn.toString()`, so `removeComments`, minifiers and bundlers are safe. Enforced by packaging: the typed runtime (`@fncli/run`) has no parser installed — no acorn, no typescript.
2. **Exact values.** Every value fncli passes to a typed function has the declared type of its parameter. The build decides how to produce it, at compile time.
3. **Unsupported types fail the build.** If argv can't produce a parameter's type, the build fails. There are no runtime surprises.
4. **Stale output is detected.** If the build output doesn't match the compiled code, the run errors out. It never guesses.
5. **Opt in, no regressions.** Plain `fncli` behaves exactly as in 0.9.x; typed mode is a different package.

## Use it

```sh
npm i @fncli/run                  # runtime: picocolors + shell-complete, no parser
npm i -D @fncli/ts                # fncli-build; brings typescript ^7.1 and fncli
npx fncli-build src/cli.ts        # writes src/cli.fncli.json
tsc                               # needs "resolveJsonModule": true
```

```ts
import fncli from "@fncli/run";   // not "fncli": fncli-build rejects that
import signature from "./cli.fncli.json";

fncli({ deploy(env: "dev" | "prod", { port = 8080 }: { port?: number }) {} }, { signature });
```

- `signature` is required: without it `@fncli/run` exits 1 with a message saying so.
- CI: `fncli-build --check src/cli.ts` exits 1 if any signature is missing or out of date.
- Full example: [examples/typed](../examples/typed) (`./run.sh --help`).

## Packages

- `@fncli/run`: runtime, no parser. `fncli`: plain, acorn. `@fncli/ts`: build, tsc.
- Layout, dependencies, versions, linked tools: [Packages.md](Packages.md).

## When things happen

- **Build** (`fncli-build` → `build.js`, TS 7.1 `typescript/sync` API):
  - Open each given file in its TS project (`api.createSnapshot({openFiles})`).
  - Find `fncli(...)` calls: callee is an `import` of `"@fncli/run"` (default import or `import x = require`). A call imported from plain `"fncli"` is a build error: that runtime parses and would ignore the signature.
  - Walk the first argument: inline functions/methods/arrows, object groups, `synopsis: "..."`, identifiers and shorthand props (followed to their declaration, across files).
  - Per function: blank the TS types out of the parameter text, run `parseSignature` on it (so comments attach exactly as in untyped mode), then overlay types from the checker.
  - Write `<source>.fncli.json` beside the source.
- **Runtime:** `@fncli/run`'s `fncli(main, {signature})` → `signature.js` `fromSignature()` builds the descriptor, after a stale check. `core.js` then runs exactly as plain fncli does (plain fncli passes `parseSignature` as the describe step instead). decodeArgs converts and validates by type; usage and completions read the same types.

## Supported types (v1)

- `string`, `String` → passed as is
- `number`, `Number` → `Number(x)`; NaN or empty is a usage error
- `boolean` (option) → flag
- `"a" | "b"` → choice: validated, listed in help (as written) and completed
- `1 | 2 | 4` → numeric choice (added during build-out: cheap, same path)
- `x?: T` / `x = …` → optional
- `...xs: T[]` → rest, each element converted as `T`
- anything else → build error naming the parameter, with `file:line:col`
  - eg `bad.ts:2:21: parameter 'when' has unsupported type 'Date' (supported: …)`
  - also errors: boolean positionals, `any` (incl. un-annotated), array/nested destructuring, `this` params, generics, spreads/computed keys in command objects, >1 fncli call per file

## Signature format (v1)

- `{fncli: 1, source: "cli.ts", root: <descriptor>}`
- `<descriptor>` = exactly what `parseSignature` returns, plus:
  - per positional/option: `type` (`string` | `number` | `boolean`), `choices?`, `default?` (source text)
  - per function: `length` (expected `fn.length`, for the stale check)
  - option aliases stored once (under the canonical name); runtime relinks
- usage/completions/decodeArgs consume it unchanged; new fields only add behavior.

## Stale check (decided)

- Runtime can't see source (that's the point), so it checks what's free to observe:
  - command tree: same names; function vs group at every level
  - each function's `fn.length` (params before the first default/rest)
- Mismatch → `fncli: signature (cli.ts) is stale at 'logs': function takes 3 leading params, signature says 2; re-run fncli-build`, exit 1, no stack.
- Not caught at runtime: changes that keep names and arity (a type, a comment, an option added to the options object). Use `fncli-build --check` in CI / a prebuild script.

## Decisions (were open questions)

- **Finding the signature:** passed explicitly (`{signature}`), imported from the JSON. No magic lookup — works under bundlers, and tsc copies the JSON to `outDir`.
- **Stale check:** see above — tree shape + arity at runtime; exact match via `--check`. Hashing source text was rejected: the runtime has no source to hash.
- **Number options without a default** (`{port}: {port?: number}`): absent → `undefined`, which the type already allows. Present → number or usage error.
- **Where typescript lives:** a real dependency of `@fncli/ts`, which users install as a devDependency. Only `build.js` requires it, lazily.
- **Typed mode is a package, not an option:** `@fncli/run` can't parse — acorn isn't in its dependency tree (test-pinned: `packages/run/test/isolation.spec.js` checks both `require.cache` after a run and the declared tree). Plain `fncli` refuses `{signature}` with a pointer to `@fncli/run` instead of silently parsing.
- **Build checks the import:** typed call sites must import `@fncli/run`; `fncli-build` errors on a `fncli(...)` from plain `"fncli"`.
- **Built-in `completions` group:** gets a prebuilt descriptor (`completions.descriptor()`), test-pinned to equal `parseSignature`'s reading — so typed mode reads no `toString()` at all, fncli's own included.
- **Help:** typed placeholders (`--port=<number>`, `--env=<dev|prod>`), positional choices `(dev|prod)`, and `(default: …)` from the recorded default text (`false` flag defaults hidden). Untyped help is unchanged.

## Rough edges / later

- Comments *inside* a type literal (`{ port?: number /* Port */ }`) are dropped — write them on the destructuring pattern, as in untyped mode. Shown on purpose by `since` in examples/typed (`--since` has no description).
- A comment trailing a one-line options pattern attaches to its last option (same rule as untyped mode).
- `Number()` accepts `0x10`, `1e3`, `Infinity`. Integers-only would need a branded type; not in v1.
- `fncli-build` takes files explicitly; no "scan the whole tsconfig" mode yet.
- One `fncli(...)` call per file.
- Boolean option with default `true` can't be turned off (no `--no-x`).
- JSDoc above a function isn't used as its synopsis (inline `// ...` only, like untyped mode).

## Reality log

- TS 7.1 API: `new API({cwd})` spawns the native tsc; `createSnapshot({openFiles})` picks up the right tsconfig. Nodes are remote/lazy; `n.forEachChild` (method, not the old free function); unions via `type.getTypes()`; `checker.isArrayType` / `getTypeArguments` for rest params. Fast: ~80ms for the fixture.
- Union member order from the checker isn't declaration order (`dev|prod|staging`); choices are re-ordered from the written type annotation, following aliases and interface members.
- Reusing `parseSignature` at build time (on type-blanked text, defaults replaced by `0` of equal span so line structure is kept) gave identical comment attribution for free; types come from the checker, never from text.
- decodeArgs: one `convert()` at the 4 value sites; descriptors without `type` pass through, so untyped behavior is byte-identical (all 172 pre-existing tests pass).
- `fncli-build` is itself an fncli CLI (untyped).
- Package split (npm workspaces): `index.js`'s runner moved verbatim to `@fncli/run/core.js`, with the descriptor step passed in. Plain fncli's `index.d.ts` is byte-identical to 0.9.4's again (`signature` removed). 198 pre-existing tests pass after path-only moves (two parser-dependent typed tests moved to `packages/fncli`); 7 new (isolation ×3, plain refuses `{signature}`, build rejects plain import, root resolves as fncli ×2).
