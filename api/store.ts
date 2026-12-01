// What the receiver keeps, as records. The store of record is leads.db (db.ts); these JSONL files are its
// spill: when a database write throws, the record is appended here instead and the next boot imports it
// (db.ts importSpill), so an acknowledged open or submission is never lost.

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
  /** The browser family of the submitting browser (events.ts uaFamily). */
  ua?: string;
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

/** The page's two reports. A submission is the third kind of event, written by db.ts from its StoredRecord. */
export type PageEventType = "opened" | "started";
export type EventType = PageEventType | "submitted";

/** human: a person's browser. preview: a messenger building the link's card (WhatsApp). bot: anything else automated. */
export type HitClass = "human" | "preview" | "bot";

/** How the event reached us: the page's beacon, the form, or a line of nginx's access log (the backfill). */
export type EventOrigin = "beacon" | "form" | "access_log";

/** One time a visitor opened /processos or began to fill it. Field names follow WaHub (#1143). */
export interface EventRecord {
  id: string;
  /** When it happened (ISO 8601 UTC). */
  at: string;
  type: PageEventType;
  /** What the link carried (`?nome=`, `?empresa=`); "" for a visitor who came without a personal link. */
  nome: string;
  empresa: string;
  ref: string;
  /** `?utm_medium=` of the link (whatsapp, email, manual); "" when it had none. */
  channel: string;
  /** WaHub's tracked-link code (`?wh=`), or null. */
  linkCode: string | null;
  ip: string;
  /** The browser family only (Chrome, Safari, WhatsApp, bot...): no version, no device. */
  ua: string;
  class: HitClass;
  origin: EventOrigin;
}

export type EventStore = (record: EventRecord) => Promise<void>;

export const EVENTS_FILE_NAME = "eventos.jsonl";

export function createEventStore(dir: string): EventStore {
  return async (record) => {
    await mkdir(dir, { recursive: true });
    await appendFile(join(dir, EVENTS_FILE_NAME), `${JSON.stringify(record)}\n`, { mode: 0o640 });
  };
}

/** The database first; the file when the database throws. Rejects only when both fail. */
export function withSpill<T>(primary: (r: T) => Promise<void> | void, spill: (r: T) => Promise<void>, onSpill: () => void): (r: T) => Promise<void> {
  return async (record) => {
    try {
      await primary(record);
    } catch {
      onSpill();
      await spill(record);
    }
  };
}
