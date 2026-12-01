import { access, constants, mkdir } from "node:fs/promises";
import { loadConfig } from "./config.ts";
import { openLeadDb, storesFor } from "./db.ts";
import type { LeadDb } from "./db.ts";
import { createResendMailer } from "./mail.ts";
import { createLimiter } from "./ratelimit.ts";
import { createApp } from "./server.ts";
import { createEventStore, createFileStore } from "./store.ts";

const log = (entry: Record<string, unknown>) =>
  console.log(JSON.stringify({ t: new Date().toISOString(), ...entry }));

const cfg = loadConfig();

if (!cfg.resendApiKey) {
  log({ evt: "boot", warn: "RESEND_API_KEY is empty: submissions are stored but answered 502, so the page shows its WhatsApp fallback" });
}
try {
  await mkdir(cfg.dataDir, { recursive: true });
  await access(cfg.dataDir, constants.W_OK);
} catch {
  log({ evt: "boot", warn: `${cfg.dataDir} is not writable: nothing can be stored locally (the mail still goes)` });
}

// leads.db first: migrate, then bring in whatever was spilled while it could not be written. A database that
// will not open never stops the service: every record then goes to the spill files and /api/health says so.
let db: LeadDb | null = null;
try {
  db = openLeadDb(cfg.dbFile);
  const imported = await db.importSpill(cfg.dataDir);
  log({ evt: "boot", db: "ok", schema: db.stats().schema, imported });
} catch (e) {
  db?.close();
  db = null;
  log({ evt: "boot", db: "error", error: e instanceof Error ? e.message : "unexpected" });
}

const stores = db
  ? storesFor(db, cfg.dataDir, log)
  : { store: createFileStore(cfg.dataDir), eventStore: createEventStore(cfg.dataDir), dbHealthy: () => false };

const server = createApp({
  sendMail: cfg.resendApiKey
    ? createResendMailer({ apiKey: cfg.resendApiKey, apiUrl: cfg.resendApiUrl, from: cfg.mailFrom, to: cfg.mailTo })
    : null,
  ...stores,
  perIp: createLimiter({ max: cfg.perIpMax, windowMs: 60 * 60 * 1000 }),
  global: createLimiter({ max: cfg.globalMax, windowMs: 60 * 60 * 1000 }),
  eventPerIp: createLimiter({ max: cfg.eventPerIpMax, windowMs: 60 * 60 * 1000 }),
  eventGlobal: createLimiter({ max: cfg.eventGlobalMax, windowMs: 60 * 60 * 1000 }),
  log,
});

server.listen(cfg.port, "0.0.0.0", () => log({ evt: "boot", listening: cfg.port }));

// PID 1 in a container ignores SIGTERM unless it handles it; without this `docker stop` waits 10 s.
for (const signal of ["SIGTERM", "SIGINT"] as const) {
  process.on(signal, () =>
    server.close(() => {
      db?.close();
      process.exit(0);
    }),
  );
}
