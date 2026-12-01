// Read and tend leads.db from inside the api container (the host has no node):
//
//   sudo docker exec amiticia-site-api-1 node --disable-warning=ExperimentalWarning cli.ts stats
//   sudo docker exec amiticia-site-api-1 node --disable-warning=ExperimentalWarning cli.ts export events > events.jsonl
//   sudo docker exec amiticia-site-api-1 node --disable-warning=ExperimentalWarning cli.ts export submissions
//   sudo docker exec amiticia-site-api-1 node --disable-warning=ExperimentalWarning cli.ts forget "<nome>" "<empresa>"
//
// `stats` and `forget` print counts only, so their output can be pasted anywhere. `export` prints names: it is
// the path into WaHub (one JSON object per line, WaHub's field names) and into `npm run leads`.
// `--db <file>` reads another copy; the default is the receiver's own (PROCESSOS_DB_FILE or /data/leads.db).

import { pathToFileURL } from "node:url";
import { loadConfig } from "./config.ts";
import { openLeadDb } from "./db.ts";

const USAGE = "usage: cli.ts stats | export events|submissions | forget <nome> <empresa>   [--db <file>]";

export function run({ argv, out = console.log, err = console.error }: { argv: string[]; out?: (line: string) => void; err?: (line: string) => void }): number {
  const args: string[] = [];
  let file = loadConfig().dbFile;
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === "--db") file = argv[++i] ?? file;
    else args.push(argv[i]);
  }
  const [command, ...rest] = args;

  const usage = () => {
    err(USAGE);
    return 2;
  };
  if (command === "export" && rest[0] !== "events" && rest[0] !== "submissions") return usage();
  if (command === "forget" && !rest[0]?.trim()) return usage();
  if (!["stats", "export", "forget"].includes(command ?? "")) return usage();

  // Reading never writes: no migration, no lock beyond SQLite's own.
  const db = openLeadDb(file, { readOnly: command !== "forget" });
  try {
    if (command === "stats") out(JSON.stringify(db.stats(), null, 2));
    else if (command === "export") {
      const rows = rest[0] === "events" ? db.exportEvents() : db.exportSubmissions();
      for (const row of rows) out(JSON.stringify(row));
    } else out(JSON.stringify(db.forget(rest[0], rest[1] ?? "")));
    return 0;
  } finally {
    db.close();
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    process.exitCode = run({ argv: process.argv.slice(2) });
  } catch (e) {
    console.error(e instanceof Error ? e.message : String(e));
    process.exitCode = 1;
  }
}
