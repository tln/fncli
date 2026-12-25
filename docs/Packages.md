# Packages

The repo root is the `fncli` package, and also the npm-workspaces root for four more (branch `typed`).

## Layout

- `packages/run` → **`@fncli/run`** `1.0.0-pre.0`
  - runner: `core.js`, decodeArgs, usage, completions, `signature.js`
  - entry = typed runtime; `{signature}` required
  - deps: picocolors, shell-complete. **No acorn, no typescript**, test-pinned in `test/isolation.spec.js`
- `packages/js` → **`@fncli/js`** `1.0.0-pre.0`
  - classic mode: the 0.9.x API, unchanged (a drop-in for `fncli` 0.9.x)
  - deps: `@fncli/run`, acorn
  - refuses `{signature}`, with a pointer to `@fncli/run`
- `packages/ts` → **`@fncli/ts`** `0.1.0-pre.0`
  - `build.js`, plus `command.js` (the build command, shared with `@fncli/cli`) and the `fncli-build` bin
  - deps: `@fncli/js` (for `parseSignature`, and its own command); peer: typescript ^7.1
  - users install it as a **devDependency**
- `packages/cli` → **`@fncli/cli`** `0.1.0-pre.0`
  - the `fncli` command: `fncli build` (same as `fncli-build`), `fncli run <target> -- <args>`
  - `fncli run` resolves `<target>` with `require.resolve()` (a directory uses `package.json` `main`, then `index.js`), builds the signature if it's `.ts`, then runs it with node
    - `.ts` runs through Node's type stripping, so the CLI must be ESM-compatible (examples/typed is).
    - A possibility, if CommonJS TS users show up: run tsc's output instead (find the tsconfig, `tsc -p`, map `rootDir` → `outDir`).
  - deps: `@fncli/js`, `@fncli/ts`
- repo root → **`fncli`** `1.0.0-pre.0`
  - a thin wrapper: `require('fncli')` is `@fncli/js`; the `fncli` bin is `@fncli/cli`'s
  - deps: `@fncli/cli`, `@fncli/js`

## Who installs what

- Plain JS CLI: `@fncli/js` (or `fncli`, which re-exports it)
- Typed CLI: `@fncli/run` (dependency) + `@fncli/ts` (devDependency)
  - production installs get neither acorn nor tsc
- Developer command: `npx fncli`, or `npm i -g fncli`

## Versions

- No lockstep: each package has its own semver, covering its own contract.
- Internal references are `^` ranges.
- `fncli` 0.9.4 stays `latest` on npm until 1.x is tested.
- Tag releases with `npm version` at the repo root: it bumps `fncli` and tags `vX.Y.Z`. Other packages bump with `npm version … -w packages/<name>`, untagged.

## Repo root

- The root is the published `fncli` package: `files` limits the tarball to `index.js`, `index.d.ts`, `parseSignature.js` and `bin/` (plus README).
- `npm publish` at the root publishes `fncli`. There's no `"private"` guard any more.
- Its `exports` map (`.`, `./parseSignature`, `./package.json`) also lets files in the repo `require('fncli')` by name (self-reference), which the examples rely on.
- `npm install` at the root is needed for the `@fncli/*` packages to resolve.

## Linked tools

npm 7+ `npm link fncli` writes a direct symlink to the real path. It does not go through the global link, so repointing the global link moves nothing.

Linked to the repo root today:
- global `npm link` → `~/tln/src/fncli`
- `~/tln/src/cap`, `~/tln/src/handoff`
- `~/brandly/src/gumwagon/cli`, `~/brandly/src/screen-url-compare`

Everything else uses npm-installed copies (about 60 projects, 0.5.0 to 0.9.3).

Rules:
- Risky branches go in a `git worktree`. Linked tools run whatever this checkout has checked out.
- To find links, search all of `~`, not just `~/tln`.

## Planned layout (decided 2026-12-25; built, not published)

Goal: `npx fncli` gives you the CLI.

| package       | where users put it                    | its dependencies                  | its peerDependencies | version |
|---------------|---------------------------------------|-----------------------------------|----------------------|---------|
| `@fncli/run`  | `dependencies` (typed CLIs)           | picocolors, shell-complete        | —                    | `1.0.0-pre.N` |
| `@fncli/js`   | `dependencies` (classic CLIs)         | `@fncli/run`, acorn               | —                    | `1.0.0-pre.N` |
| `@fncli/ts`   | `devDependencies`                     | `@fncli/js` (parseSignature)      | typescript           | `0.1.0-pre.0` |
| `@fncli/cli`  | global / `npx`, or `devDependencies`  | `@fncli/js`, `@fncli/ts`          | —                    | `0.1.0-pre.0` |
| `fncli` 1.x   | global / `npx`, or `devDependencies`  | `@fncli/cli`, `@fncli/js`         | —                    | `1.0.0-pre.N` |
| `fncli` 0.9.x | `dependencies` (as today)             | acorn                             | —                    | frozen |

### Is typescript installed for us?

typescript is a peer of `@fncli/ts` (npm 7+):

| install mode | is ts installed for us? |
|---|---|
| `npm i -g fncli` | Yes, into the global tree |
| `npx fncli …` | Yes, into npx's cache |
| `npm i -D @fncli/ts`, project has no typescript | Yes, at the project's top level |
| `npm i -D @fncli/ts`, project has TS 7.x | No, it uses the project's copy |
| `npm i -D @fncli/ts`, project has TS 5.x | No, the install fails (ERESOLVE) |
| `npm i --legacy-peer-deps` | No, so the build fails until you add typescript |

As a regular dependency, every row would be "yes":
- On TS 5.x, you'd get a nested TS 7 instead of an install failure.
- On TS 7.x, npm would usually share the project's copy anyway.

A global or `npx` `@fncli/ts` resolves typescript from its own folder, never the project's. To use the project's build, `@fncli/cli` would look for the project's own `@fncli/ts` first, then fall back to its own (eslint and jest do this).

Decided:
- `@fncli/cli` is its own package. `fncli` 1.x (the repo root) is a thin wrapper that depends on it.
- `require('fncli')` in 1.x re-exports `@fncli/js`.
- The typed package keeps the name `@fncli/ts`.
- No lockstep: each package has its own semver, covering its own contract (like `@fncli/run`).
- `@fncli/run` starts at `1.0.0-pre.N` on `next`. `@fncli/ts` and `@fncli/cli` start at `0.1.0-pre.N`.
- typescript is a peer of `@fncli/ts`.
- `exports` maps are very limited: `@fncli/run` has `.`, `./core`, `./package.json`; `@fncli/js` has `.`, `./parseSignature`, `./package.json`. In-repo tests reach other files by relative path.
- `@fncli/js` is a drop-in for `fncli` 0.9.x and starts at `1.0.0-pre.N` (its contract is already stable).
- No migration note for 0.9.x users.

Done in the restructure:
- `packages/fncli` → `packages/js`; the repo root is the 1.x wrapper.
- `@fncli/ts` gets `parseSignature` from `@fncli/js`, avoiding a `fncli` → `cli` → `ts` → `fncli` cycle.
- `fncli-build` also rejects a `fncli(...)` imported from `@fncli/js`.

## Todo

- Claim the `@fncli` npm org. The registry says "Scope not found", so it's probably free.
- Relink the tools after merge: to the repo root (stable) or to `packages/js`.
- Completion types are duplicated in two `index.d.ts` files. Dedupe once `fncli`'s no longer has to match 0.9.4 byte for byte.
- Rename hot spots, if the scope changes: listed in the split commit's report. Mainly the `package.json` names and deps, `RUNTIME`/`PLAIN` in `packages/ts/build.js`, the `require('@fncli/run/…')` calls, and the error strings and their test regexes.
