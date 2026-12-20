# Engines: caveats map

Status: **stub, to be done later (big)**. How each way of running or compiling a fncli CLI interacts with signature parsing, typed mode and the preamble code.

## Known so far

- **tsc emit** (`tsc -p .`)
  - Typed: needs `resolveJsonModule`; tsc copies `.fncli.json` to `outDir`
  - Plain: target ≥ ES2017, and no `removeComments` (fncli reads `toString()`)
  - The typed example compiles with `removeComments: true` on purpose, to prove nothing is parsed at runtime
- **Node native type stripping** (Node 26, `node src/cli.ts`)
  - Fails as written: with no `"type"`, Node reparses as ESM, and a JSON import then needs `with { type: "json" }`
  - Fix: `"type": "module"` plus the import attribute. Not yet applied to the example.
  - Typed: fine, since `@fncli/run` never reads `toString()`
  - Plain: type annotations are replaced by whitespace in `toString()`. Probably parses; untested.

## To map

- Node: CJS vs ESM, `require(esm)`, JSON import attributes, strip-types limits (enums, namespaces)
- Bun, Deno: `toString()` fidelity, JSON imports, `bin` shebangs
- tsx / ts-node / swc / esbuild-register
- Bundlers (esbuild, rollup, webpack): minification breaks plain mode; does typed mode survive tree-shaking?
- Node SEA (single executable)
- Per engine: plain ok? typed ok? preamble needed? comments kept?

## Preamble

- Typed entry today is two lines: `import fncli from "@fncli/run"` and `import signature from "./cli.fncli.json"`
- The engine caveats above will add to that (import attributes, `"type"`)
- Accepted for now. Revisit with the bundle build, which can hide it.
