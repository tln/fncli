/// <reference types="@fncli/js" />
// fncli 1.x re-exports @fncli/js.
declare module 'fncli' {
    import fncli = require('@fncli/js');
    export = fncli;
}
