# Modes

Three modes today, and one planned. Pick by how you write the CLI and whether you want a build step.

## 1. JS, runtime

The function is parsed at runtime. No build step.

setup:
```sh
npm i fncli
```

preamble:
```js
import fncli from "fncli";
fncli(main);
```

- values: all strings
- caveats: no minifier, keep comments (fncli reads `fn.toString()`)

## 2. TS, runtime

Plain fncli on code compiled with tsc. Types are ignored.

setup:
```sh
npm i fncli
npm i -D typescript
```

preamble:
```ts
import fncli from "fncli";
fncli(main);
```

build:
```sh
tsc
```

- values: all strings, whatever the types say (`x: number` arrives as `"42"`)
- caveats: `target` ≥ ES2017, no `removeComments`
- example: [examples/ts](../examples/ts)

## 3. TS, typed

The build reads the types and the runtime never parses. → [Typed.md](Typed.md)

setup:
```sh
npm i @fncli/run
npm i -D @fncli/ts
```

preamble:
```ts
import fncli from "@fncli/run";
import signature from "./cli.fncli.json" with { type: "json" };
fncli(main, { signature });
```

build, or run directly:
```sh
fncli-build src/cli.ts && tsc
fncli run src/cli.ts -- <args>    # builds the signature, then node runs the .ts
```

- values: converted by type (`number`, choices, rest); an unsupported type fails the build
- caveats: ESM (`"type": "module"`, tsconfig `"module": "nodenext"`) and `resolveJsonModule`, so both tsc and Node's type stripping accept the JSON import; rerun `fncli-build` after changing the signature (`--check` in CI); engine caveats in [Engines.md](Engines.md)
- example: [examples/typed](../examples/typed)

## 4. JS, build (planned)

Plain JS with a build step, so the runtime never parses.

setup:
```sh
npm i @fncli/run
npm i -D @fncli/js
```

preamble:
```js
import fncli from "@fncli/run";
import signature from "./cli.fncli.json" with { type: "json" };
fncli(main, { signature });
```

build:
```sh
fncli-build src/cli.js
```

- values: strings; maybe numbers from literal defaults (`port = 8080`)
- why: minifier-safe, bundle-ready, faster start

## Later, for any build mode

- `fncli-build --bundle -o bin/mycli`: a single file with the preamble inside, so no `node_modules` at install

## At a glance

- parses at runtime: 1, 2
- build step: 2 (tsc), 3, 4
- typed values: 3 (4: defaults only)
- packages installed in production:
  - 1, 2: `fncli` (with acorn)
  - 3, 4: `@fncli/run` only
