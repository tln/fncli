# fncli docs

- [Roadmap](Roadmap.md): post-0.9 ideas and the road to 1.0
- [Formatting](Formatting.md): how help and usage text is rendered
- [Modes](Modes.md): the three modes (JS runtime, TS runtime, TS typed) + planned JS build, setup and preamble for each
- [Typed](Typed.md): typed mode. **Planned work at the top**, reality below.
- [Runtime](Runtime.md): `@fncli/run` 1.x, its public API and semver rules
- [Packages](Packages.md): `fncli` / `@fncli/cli` / `@fncli/js` / `@fncli/ts` / `@fncli/run`, versions, linked local tools
- [ContentMapper](ContentMapper.md): TS 7.1 content mapper for compile-time stale checks (idea)
- [Engines](Engines.md): caveats per runtime and compiler (stub, big)

## The picture

- **Plain mode** (`@fncli/js`, re-exported by `fncli`): parses `fn.toString()` at runtime with acorn. No build step.
- **Typed mode** (`@fncli/run` + `@fncli/ts`):
  - `fncli-build` (or `fncli build`) reads the TS types and writes `.fncli.json`
  - the runtime only reads that file and converts values by type
- **Next:**
  - `fncli/build`: build mode for plain JS
  - `--bundle`: a single-file CLI
  - a content mapper for staleness errors in the editor
