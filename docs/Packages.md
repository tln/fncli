# Packages

The repo is an npm-workspaces root with three packages (branch `typed`).

## Layout

- `packages/run` → **`@fncli/run`**
  - runner: `core.js`, decodeArgs, usage, completions, `signature.js`
  - entry = typed runtime; `{signature}` required
  - deps: picocolors, shell-complete. **No acorn, no typescript**, test-pinned in `test/isolation.spec.js`
- `packages/fncli` → **`fncli`**
  - 0.9.x API, unchanged: `parseSignature` + `@fncli/run`'s runner
  - deps: `@fncli/run`, acorn
  - refuses `{signature}`, with a pointer to `@fncli/run`
- `packages/ts` → **`@fncli/ts`**
  - `fncli-build` (`build.js`)
  - deps: typescript ^7.1, fncli (it reuses `parseSignature`)
  - users install it as a **devDependency**

## Who installs what

- Plain JS CLI: `fncli`
- Typed CLI: `@fncli/run` (dependency) + `@fncli/ts` (devDependency)
  - production installs get neither acorn nor tsc

## Versions

- Lockstep: all three bump together.
- `fncli` stays at 0.9.4 until the next release.
- `@fncli/run` and `@fncli/ts` are at 0.10.0-pre.0.
- Internal references are exact versions.

## Repo root

- `"private": true`, name `fncli-workspace`
- `main`/`types` point at `packages/fncli`, so anything linked to the repo root loads plain fncli
  - a **permanent contract**; test-pinned in `root.spec.js`
- `npm install` at the root is needed for `@fncli/run` to resolve
- Don't run `npm link` at the root: it would register `fncli-workspace`, not `fncli`.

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

## Todo

- `exports` map for `@fncli/run`. Today `fncli` and the tests deep-require `@fncli/run/core`, `/signature`, `/completions`, `/decodeArgs`.
- Claim the `@fncli` npm org. The registry says "Scope not found", so it's probably free.
- Relink the tools after merge: to the repo root (stable) or to `packages/fncli`.
- Completion types are duplicated in two `index.d.ts` files. Dedupe once `fncli`'s no longer has to match 0.9.4 byte for byte.
- Rename hot spots, if the scope changes: listed in the split commit's report. Mainly the `package.json` names and deps, `RUNTIME`/`PLAIN` in `packages/ts/build.js`, the `require('@fncli/run/…')` calls, and the error strings and their test regexes.
