# Content mapper (TS 7.1): notes and spike plan

Status: **idea, not started**. Goal: catch a stale signature at compile time, as an editor error rather than at runtime.

## What a content mapper is (from the TS 7.1 docs)

- A Node package, run by tsc as a child process (JSON-RPC over stdio)
- **Triggered by file extension only**; a compound extension is ok (`.module.css` precedent)
- `transform({fileName, content})` → virtual TS text + span mappings + diagnostics
- **Sees only its own file.** It can't query the checker, but it may read other files (`dynamicConfig`, `watchedFiles`).
- Mapped files are **not emitted as JS**; only `.d.ts` comes out
- Needs `tsc --runExternalCode`; in the editor it needs workspace trust and mapper permission
- Docs: typescriptlang.org/docs/handbook/content-mappers/implementation.html

## Idea: the mapper checks, the build writes

- The mapper claims `.fncli.json`
- Virtual TS ≈ `export default {...} satisfies Signature<typeof main>`
- tsc checks it against the current `main`: a stale signature shows as a red squiggle
- At runtime Node still `require`s the plain JSON, so the missing JS emit doesn't matter
- Limit: types can't see positional names, so it checks arity and the type at each position only
- Keep the runtime check as a backstop

## Rejected (for now): the mapper regenerates the signature

- Possible: a mapper can read files and could run the build
- Fragile: side effects inside a cached, sandboxed transform
- Regenerating stays with `fncli-build` (`--watch`, prebuild)

## Spike questions

- Do the `.fncli.json` extension claim and `resolveJsonModule` coexist?
- How does the virtual TS point at `main`? It needs the source path (in the JSON: `source`).
- How does a `Signature<F>` type map a descriptor onto a parameter tuple?
- Do VS Code trust and permission prompts make this too much friction?
