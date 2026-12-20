# Typed mode

Status: **working** (branch `typed`). This doc tracks plan → reality; keep it current.

## Goals

1. **Build replaces runtime parsing.** In typed mode the runtime reads only build output. It never calls `fn.toString()`, so `removeComments`, minifiers and bundlers are safe.
2. **Exact values.** Every value fncli passes to a typed function has the declared type of its parameter. The build decides how to produce it, at compile time.
3. **Unsupported types fail the build.** If argv can't produce a parameter's type, the build fails. There are no runtime surprises.
4. **Stale output is detected.** If the build output doesn't match the compiled code, the run errors out. It never guesses.
5. **Opt in, no regressions.** Without build output, fncli behaves exactly as in 0.9.x.

## Use it

```sh
npm i -D typescript@^7.1          # fncli-build only; fncli's runtime never loads it
npx fncli-build src/cli.ts        # writes src/cli.fncli.json
tsc                               # needs "resolveJsonModule": true
```

```ts
import fncli from "fncli";
import signature from "./cli.fncli.json";

fncli({ deploy(env: "dev" | "prod", { port = 8080 }: { port?: number }) {} }, { signature });
```

- CI: `fncli-build --check src/cli.ts` exits 1 if any signature is missing or out of date.
- Full example: [examples/typed](../examples/typed) (`./run.sh --help`).

## When things happen

- **Build** (`fncli-build` → `build.js`, TS 7.1 `typescript/sync` API):
  - Open each given file in its TS project (`api.createSnapshot({openFiles})`).
  - Find `fncli(...)` calls: callee is an `import` of `"fncli"` (default import or `import x = require`).
  - Walk the first argument: inline functions/methods/arrows, object groups, `synopsis: "..."`, identifiers and shorthand props (followed to their declaration, across files).
  - Per function: blank the TS types out of the parameter text, run `parseSignature` on it (so comments attach exactly as in untyped mode), then overlay types from the checker.
  - Write `<source>.fncli.json` beside the source.
- **Runtime:** `fncli(main, {signature})` → `signature.js` `fromSignature()` builds the descriptor in place of `parseSignature`, after a stale check. decodeArgs converts and validates by type; usage and completions read the same types.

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
- **Where typescript lives:** `devDependency` here, optional `peerDependency` for users. Only `build.js` requires it, lazily, with a clear error if missing.
- **Built-in `completions` group:** gets a prebuilt descriptor (`completions.descriptor()`), test-pinned to equal `parseSignature`'s reading — so typed mode reads no `toString()` at all, fncli's own included.
- **Help:** typed placeholders (`--port=<number>`, `--env=<dev|prod>`), positional choices `(dev|prod)`, and `(default: …)` from the recorded default text (`false` flag defaults hidden). Untyped help is unchanged.

## Rough edges / later

- Comments *inside* a type literal (`{ port?: number /* Port */ }`) are dropped — write them on the destructuring pattern, as in untyped mode.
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
