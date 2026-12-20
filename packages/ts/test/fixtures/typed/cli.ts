import fncli from "@fncli/run";

type Env = "dev" | "staging" | "prod";
interface Opts { level?: "low" | "high"; v?: boolean }

// Declared elsewhere and referenced: followed through the checker.
function status(// Show status
  {level, v: verbose = false}: Opts,
) {}

const ping = (host: string, count = 3) => {};

fncli({
  synopsis: "fixture",
  deploy(// Deploy it
    env: Env, // Where
    {
      port = 8080, // Port
      tag, // Tag
      dryRun = false, // Dry run
      size, // Size
    }: { port?: number; tag?: String; dryRun?: boolean; size?: 1 | 2 | 4 },
    ...files: number[] // Files
  ) {},
  status,
  ping,
  db: {
    synopsis: "HIDE",
    migrate(steps?: number) {},
  },
});
