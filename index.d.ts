declare module 'fncli' {
    export = fncli;

    // Shell-completion handler shapes (mirrors shell-complete's Reply):
    type CompletionItem = string | { value: string; description?: string; noSpace?: boolean };
    type CompletionReply =
        | CompletionItem[]                              // candidates only
        | { items?: CompletionItem[]; default?: boolean } // candidates; default: files as fallback
        | { ext: string[] }                             // shell file completion, filtered
        | { dirs: true; in?: string }                   // directories only
        | null | undefined | void;                      // no opinion — shell does files
    type CompletionHandler =
        | CompletionReply                               // static
        | ((toComplete: string, state: any) => CompletionReply | Promise<CompletionReply>);

    // Typed mode: the <source>.fncli.json that `fncli-build` writes. See
    // docs/Typed.md. Typed loosely so a JSON import is accepted as-is.
    interface Signature {
        fncli: number;                                  // format version
        source: string;
        root: object;
    }

    function fncli(commands: any, config?: {
        argv?: string[];
        // Run from this signature instead of parsing the function source;
        // values are converted and validated by their declared types.
        signature?: Signature;
        help?: boolean;
        // Adds --version and a `version:` section to full help.
        // Explicit: pass it, eg { version } from your package.json.
        version?: string;
        // Built-in `completions` command; on by default. false disables it.
        completions?: false | {
            name?: string;                              // stub name (default: arg0 basename)
            handlers?: Record<string, CompletionHandler>; // by parameter name
        };
    }): void | Promise<void>;
}
