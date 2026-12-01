// The local copy of every submission: one JSON line each, so nothing is lost when the mail is not
// delivered. Read it on the host:  sudo tail -n 20 /storage/amiticia-site/processos/processos.jsonl | jq .
// Beside it, eventos.jsonl: one line per time a lead's link was opened or its form started.

import { appendFile, mkdir } from "node:fs/promises";
import { join } from "node:path";
import type { Submission } from "./validate.ts";

export type MailOutcome = "sent" | "failed" | "disabled";

export interface StoredRecord {
  id: string;
  at: string;
  /** A salted hash, stable only within one process run: enough to see a burst, not to identify anyone. */
  ip: string;
  mail: MailOutcome;
  mailError?: string;
  submission: Submission;
}

export type Store = (record: StoredRecord) => Promise<void>;

export const FILE_NAME = "processos.jsonl";

export function createFileStore(dir: string): Store {
  return async (record) => {
    await mkdir(dir, { recursive: true });
    // One write call of one line: O_APPEND keeps concurrent lines whole.
    await appendFile(join(dir, FILE_NAME), `${JSON.stringify(record)}\n`, { mode: 0o640 });
  };
}

export type EventTipo = "abriu" | "comecou";

/** One time a visitor opened /processos or began to fill it. Same salted ip hash as StoredRecord. */
export interface EventRecord {
  id: string;
  at: string;
  tipo: EventTipo;
  /** What the link carried (`?nome=`, `?empresa=`); "" for a visitor who came without a personal link. */
  nome: string;
  empresa: string;
  ref: string;
  ip: string;
  /** The browser family only (Chrome, Safari, WhatsApp, bot...): no version, no device. */
  ua: string;
  /** "log" on a line rebuilt from the web server's access log (scripts/backfill-processos-opens.mjs). */
  origem?: "log";
}

export type EventStore = (record: EventRecord) => Promise<void>;

export const EVENTS_FILE_NAME = "eventos.jsonl";

export function createEventStore(dir: string): EventStore {
  return async (record) => {
    await mkdir(dir, { recursive: true });
    await appendFile(join(dir, EVENTS_FILE_NAME), `${JSON.stringify(record)}\n`, { mode: 0o640 });
  };
}
