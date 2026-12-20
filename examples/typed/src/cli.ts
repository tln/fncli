import fncli from "fncli";
import signature from "./cli.fncli.json";

type Env = "dev" | "staging" | "prod";
type Level = "info" | "warn" | "error";

fncli(
  {
    synopsis: "shipit: deploy services and poke at them",

    deploy(// Deploy services to an environment
      env: Env, // Target environment
      {
        port = 8080, // Port the services listen on
        replicas = 1, // Instances per service
        tag = "latest", // Image tag to deploy
        n: dryRun = false, // Print the plan, change nothing
      }: { port?: number; replicas?: number; tag?: string; n?: boolean },
      ...services: string[] // Services to deploy (default: all)
    ) {
      if (env === "prod" && replicas < 2) throw "error: prod needs --replicas=2 or more";
      const list = services.length ? services : ["api", "web"];
      const verb = dryRun ? "would deploy" : "deploying";
      for (const [i, svc] of list.entries()) {
        // Real numbers: arithmetic, not string concatenation.
        const ports = Array.from({ length: replicas }, (_, r) => port + i * 100 + r);
        console.log(`${verb} ${svc}:${tag} to ${env} on ports ${ports.join(", ")}`);
      }
    },

    logs(// Show recent log lines for a service
      service: string, // Service name
      {
        lines = 5, // How many lines to show
        level, // Only show this level and above
      }: { lines?: number; level?: Level }
    ) {
      const levels: Level[] = ["info", "warn", "error"];
      const min = levels.indexOf(level ?? "info");
      for (let i = 0; i < lines; i++) {
        const lvl = levels[i % 3];
        if (levels.indexOf(lvl) >= min) console.log(`${service} [${lvl}] line ${i + 1}`);
      }
    },

    db: {
      synopsis: "Database chores",
      migrate(// Apply pending migrations
        steps?: number // How many to apply (default: all)
      ) {
        console.log(steps === undefined ? "migrating to latest" : `applying ${steps} migration(s)`);
      },
    },
  },
  { signature, version: "1.0.0" }
);
