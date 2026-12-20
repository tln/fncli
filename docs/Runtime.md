# Runtime (`@fncli/run`)

Status: **draft** (a starting point). `@fncli/run` gets its own version, starting at 1.0.0 and separate from `fncli`.

Other packages: [Packages](Packages.md). How typed mode works: [Typed](Typed.md).

## What the runtime is

- It's what runs when you call `fncli(main, {signature})`. Everything else is input to it.
- It takes three inputs:
  - the **signature**: the `.fncli.json` file that `fncli-build` writes
  - the **code**: the user's functions (`main`)
  - the **argv**: what the user types
- What it produces:
  - calls to the user's functions, with values converted by type
  - help, usage and completions output
  - error messages and exit codes
- It's used by:
  - user CLIs, which call `fncli()` directly
  - `fncli` (plain), which uses `@fncli/run/core` and adds parsing on top
  - `@fncli/ts`, which writes the signatures it reads

## Semver

### The core rule

- **Same `.json` + same `.js` + same argv → same behavior, for all of 1.x.**
- "Same behavior" means:
  - the same values in the same parameters
  - the same exit code
  - the same handler called
- An existing signature file never starts meaning something new.
  - Example (**not allowed in 1.x**): a signature with `port` untyped and a default of `8080` currently passes `"9000"` as a string. Starting to pass it as the number `9000` would break this rule.
  - That kind of inference belongs in the build: a new signature that says `type: "number"`. The runtime only follows what the file says.

### Patch (1.0.x)

- Only fixes behavior that contradicts the docs: crashes, wrong exit codes, completions that are wrong.
- **Help output does not change at all**, byte for byte:
  - `--help`, the short usage shown on errors, `--version` and completions output
  - including spacing, colors and line wrapping
- No new config options, signature features or exports.
- Users can upgrade to any patch without looking.

### Minor (1.x.0)

What a minor can add:
- **New signature features** that older signatures never contain:
  - new types (eg `number[]`, `Date`), new descriptor fields, new completion kinds
  - an older runtime must refuse a signature that uses them (see [§ Signature format](#signature-format))
  - a signature written for 1.0 means exactly the same thing to 1.x
- **New `fncli()` config options**, which are opt-in.
  - Leaving an option out behaves exactly like the version before it existed.
- **New exports**: subpaths or named exports.
- **Help output changes**: layout, wording, colors.
  - It's for people to read, not for scripts to parse.
  - Each change gets a changelog entry, so tools that snapshot help know about it.

What a minor cannot do:
- **remove or rename** a config option, export, signature field or type
- change what an existing option or field means
- add a **built-in CLI flag or command that's on by default**
  - for example a new `-v` or `--debug`, or a second injected command
  - it could clash with a user's own option or command name
  - a new built-in arrives behind an opt-in config option
- change exit codes, how argv is parsed, or the order handlers run in
- raise the minimum Node version

### Major (2.0.0)

- Anything that breaks the rules above.
- A major bumps the signature format number (`"fncli": 2`) whenever old files would be read differently.
- The changelog lists the breaks, and each comes with a migration step.

## Signature format

- Every file carries `"fncli": 1`, the format version. Today the runtime refuses any other number.
- The number tracks the runtime's **major** version: format 1 belongs to 1.x.
- **Gap to close before 1.0.0:** a 1.0 runtime ignores fields it doesn't know.
  - So a 1.3 signature that uses a new type could run on 1.0 with the wrong values, and no error.
  - Fix: a `needs` field (eg `"needs": "1.3"`), which `fncli-build` writes only when a newer feature is used.
  - The runtime refuses a signature that needs a newer runtime than itself, with a clear message: "upgrade @fncli/run to ≥1.3".
  - An alternative is to refuse unknown fields outright. It's simpler, but every minor that adds a field then needs the build to know which runtime it's targeting.
- Which file to use (the stale check) isn't covered here: the signature describes the code, and the runtime errors if they disagree ([Typed § Goals](Typed.md#goals)).

## Public API (what semver covers)

- The default export `fncli(commands, config)` and `getHandler`
- Config: `argv`, `signature`, `help`, `version`, `completions` (`name`, `handlers`)
- The types in `index.d.ts`
- Signature format 1
- CLI behavior: how argv is parsed, `--help`, `--version`, the `completions` command, and exit codes
- **Subpaths in the `exports` map.** Every listed path is public, so keep the list short.
  - `fncli` (plain) needs `./core`.
  - The tests reach into `./decodeArgs`, `./signature` and `./completions`.
  - Option: list only `./core`, and have the tests use relative paths inside the workspace.
- Not covered: error message wording (but whether there's an error, and its exit code, is covered).

## How the other packages depend on it

- `fncli`, `@fncli/ts` and `@fncli/cli` depend on `@fncli/run` with `^1.x`, set by the newest feature they use.
- `@fncli/ts` writes `needs` for the features it uses, so a user's own `@fncli/run` decides whether a signature can run.
- These packages stay on 0.x together (0.10.0 first) until they're stable.
- Build-side changes (like inferring types from defaults) are versioned in `@fncli/ts`.
  - The same source producing a different signature is a breaking change for the build.

## Open questions

- 1.0.0 now, or 0.x until typed mode has users? Prerelease either way: `1.0.0-pre.N` on `next`.
- Is a bug fix that changes values (like 0.9.4's explicit empty value `""`) a patch?
  - It breaks "same inputs → same behavior". Maybe a minor, with a changelog note?
- Do color changes count as "help output"? This draft says yes.
- Does the `needs` field go in before 1.0.0? This draft says yes, since adding it later can't protect the 1.0 runtime.
