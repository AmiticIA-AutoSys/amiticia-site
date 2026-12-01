import { access, constants, mkdir } from "node:fs/promises";
import { loadConfig } from "./config.ts";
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
  log({ evt: "boot", warn: `${cfg.dataDir} is not writable: submissions will not be stored locally (the mail still goes)` });
}

const server = createApp({
  sendMail: cfg.resendApiKey
    ? createResendMailer({ apiKey: cfg.resendApiKey, apiUrl: cfg.resendApiUrl, from: cfg.mailFrom, to: cfg.mailTo })
    : null,
  store: createFileStore(cfg.dataDir),
  eventStore: createEventStore(cfg.dataDir),
  perIp: createLimiter({ max: cfg.perIpMax, windowMs: 60 * 60 * 1000 }),
  global: createLimiter({ max: cfg.globalMax, windowMs: 60 * 60 * 1000 }),
  eventPerIp: createLimiter({ max: cfg.eventPerIpMax, windowMs: 60 * 60 * 1000 }),
  eventGlobal: createLimiter({ max: cfg.eventGlobalMax, windowMs: 60 * 60 * 1000 }),
  log,
});

server.listen(cfg.port, "0.0.0.0", () => log({ evt: "boot", listening: cfg.port }));

// PID 1 in a container ignores SIGTERM unless it handles it; without this `docker stop` waits 10 s.
for (const signal of ["SIGTERM", "SIGINT"] as const) {
  process.on(signal, () => server.close(() => process.exit(0)));
}
