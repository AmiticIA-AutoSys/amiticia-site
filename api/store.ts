// The local copy of every submission: one JSON line each, so nothing is lost when the mail is not
// delivered. Read it on the host:  sudo tail -n 20 /storage/amiticia-site/processos/processos.jsonl | jq .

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
