// leads.db: the store of record for who opened a lead's /processos link, who began, who sent.
//
// SQLite through node:sqlite (built into Node 24): no dependency, no build step, one file on the host's
// bind mount (/storage/amiticia-site/processos/leads.db), so a rebuild or a redeploy never touches it.
// WAL mode, so infra's backup-sqlite.sh can snapshot it live. The schema lives in migrations/NNNN_*.sql,
// applied in order at every open, each once (schema_migrations). Field names follow WaHub's link-tracking
// epic (wahub#1133, #1143): exportEvents() is the path into WaHub. Contract: CLAUDE.md, "API".

import { createHash, randomUUID } from "node:crypto";
import { readdirSync, readFileSync } from "node:fs";
import { readFile, rename } from "node:fs/promises";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { fileURLToPath } from "node:url";
import { leadKey } from "./events.ts";
import type { Notices } from "./server.ts";
import { createEventStore, createFileStore, EVENTS_FILE_NAME, FILE_NAME, withSpill } from "./store.ts";
import type { EventOrigin, EventRecord, EventStore, EventType, HitClass, MailOutcome, Store, StoredRecord } from "./store.ts";

export const MIGRATIONS_DIR = fileURLToPath(new URL("./migrations/", import.meta.url));
export const DB_FILE_NAME = "leads.db";

const MIGRATION_FILE = /^(\d{4})_[a-z0-9_-]+\.sql$/;
const BUSY_TIMEOUT_MS = 5000;
export const NOTICE_WINDOW_MS = 24 * 60 * 60 * 1000;

type Row = Record<string, unknown>;

/** Applies every migration not yet recorded, in order, each in its own transaction. */
export function migrate(db: DatabaseSync, dir: string = MIGRATIONS_DIR): { applied: string[] } {
  db.exec(`CREATE TABLE IF NOT EXISTS schema_migrations (
    version INTEGER PRIMARY KEY, name TEXT NOT NULL, checksum TEXT NOT NULL, applied_at TEXT NOT NULL) STRICT`);
  const done = new Map<number, Row>();
  for (const row of db.prepare("SELECT version, name, checksum FROM schema_migrations").all()) done.set(Number(row.version), row);

  const files = readdirSync(dir).filter((f) => MIGRATION_FILE.test(f)).sort();
  const applied: string[] = [];
  for (const name of files) {
    const version = Number(MIGRATION_FILE.exec(name)![1]);
    const sql = readFileSync(join(dir, name), "utf8");
    const checksum = createHash("sha256").update(sql).digest("hex");
    const seen = done.get(version);
    if (seen) {
      // A shipped migration is history: editing it would leave old and new databases with different schemas.
      if (seen.checksum !== checksum) throw new Error(`migration ${name} changed since it was applied: add a new migration instead`);
      continue;
    }
    db.exec("BEGIN IMMEDIATE");
    try {
      db.exec(sql);
      db.prepare("INSERT INTO schema_migrations (version, name, checksum, applied_at) VALUES (?, ?, ?, ?)").run(
        version,
        name,
        checksum,
        new Date().toISOString(),
      );
      db.exec("COMMIT");
    } catch (e) {
      db.exec("ROLLBACK");
      throw e;
    }
    applied.push(name);
  }
  return { applied };
}

/** One row of exportEvents(): WaHub's LinkPageEvent plus who the link was for. */
export interface ExportedEvent {
  id: string;
  leadId: string | null;
  linkCode: string | null;
  nome: string;
  empresa: string;
  type: EventType;
  occurredAt: string;
  receivedAt: string;
  channel: string;
  ref: string;
  uaFamily: string;
  class: HitClass;
  origin: EventOrigin;
}

export interface ExportedSubmission {
  id: string;
  leadId: string | null;
  receivedAt: string;
  mail: MailOutcome;
  mailError: string | null;
  nome: string;
  empresa: string;
  contato: string;
  processos: unknown[];
  observacao: string;
  ref: string;
}

export interface Counts {
  leads: number;
  events: number;
  submissions: number;
  notifications: number;
}

export interface Stats {
  schema: number;
  leads: number;
  events: number;
  submissions: number;
  byType: Record<EventType, number>;
  byClass: Record<HitClass, number>;
  notifications: Record<"pending" | "sent" | "failed", number>;
  firstAt: string | null;
  lastAt: string | null;
}

export interface ImportResult {
  events: number;
  submissions: number;
  /** Lines that were not JSON (a torn write): they can never be imported. */
  skipped: number;
  /** Files imported whole and renamed <name>.imported-<UTC stamp>. */
  files: number;
}

export interface LeadDb {
  db: DatabaseSync;
  /** True when it was written; false when that id was already there. */
  recordEvent(record: EventRecord): boolean;
  recordSubmission(record: StoredRecord): boolean;
  /** Claims a lead's "opened" mail: the claim id, or null when one was claimed in the last 24 h. */
  claimNotice(input: { nome: string; empresa: string; eventId: string | null; at: Date }): string | null;
  settleNotice(id: string, outcome: "sent" | "failed"): void;
  /** Imports the spill files in `dir` (store.ts) and renames each one imported whole. */
  importSpill(dir: string, now?: () => Date): Promise<ImportResult>;
  exportEvents(): ExportedEvent[];
  exportSubmissions(): ExportedSubmission[];
  /** Deletes a lead and everything recorded about them (an LGPD request, or a test row). */
  forget(nome: string, empresa: string): Counts;
  stats(): Stats;
  /** False after a write failed (until one succeeds) or once closed. */
  healthy(): boolean;
  close(): void;
}

export interface OpenOptions {
  readOnly?: boolean;
  migrationsDir?: string;
  now?: () => Date;
}

export function openLeadDb(file: string, options: OpenOptions = {}): LeadDb {
  const { readOnly = false, migrationsDir = MIGRATIONS_DIR, now = () => new Date() } = options;
  const db = new DatabaseSync(file, { readOnly, enableForeignKeyConstraints: true });
  try {
    db.exec(`PRAGMA busy_timeout = ${BUSY_TIMEOUT_MS}`);
    db.exec("PRAGMA foreign_keys = ON");
    if (!readOnly) {
      db.exec("PRAGMA journal_mode = WAL");
      // An acknowledged open is on disk: the rate is a few rows an hour, so the fsync costs nothing.
      db.exec("PRAGMA synchronous = FULL");
      migrate(db, migrationsDir);
    }
  } catch (e) {
    db.close();
    throw e;
  }

  let open = true;
  let lastWriteOk = true;

  const tx = <T>(fn: () => T): T => {
    db.exec("BEGIN IMMEDIATE");
    try {
      const value = fn();
      db.exec("COMMIT");
      return value;
    } catch (e) {
      try {
        db.exec("ROLLBACK");
      } catch {
        // Nothing to roll back: the BEGIN itself failed.
      }
      throw e;
    }
  };
  const write = <T>(fn: () => T): T => {
    try {
      const value = tx(fn);
      lastWriteOk = true;
      return value;
    } catch (e) {
      lastWriteOk = false;
      throw e;
    }
  };

  const upsertLeadSql = `INSERT INTO lead (id, lead_key, nome, empresa, created_at) VALUES (?, ?, ?, ?, ?)
    ON CONFLICT (lead_key) DO UPDATE SET lead_key = excluded.lead_key RETURNING id`;
  /** The lead's id, created on first sight; null for a visit without a name. */
  const leadId = (nome: string, empresa: string): string | null => {
    const n = nome.trim();
    if (!n) return null;
    const row = db.prepare(upsertLeadSql).get(randomUUID(), leadKey(n, empresa), n, empresa.trim(), now().toISOString());
    return String(row!.id);
  };

  const insertEventSql = `INSERT INTO event
    (id, lead_id, link_code, type, occurred_at, received_at, channel, ref, ua_family, class, origin, ip_hash)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?) ON CONFLICT (id) DO NOTHING`;
  const insertEvent = (r: EventRecord): boolean =>
    db
      .prepare(insertEventSql)
      .run(r.id, leadId(r.nome, r.empresa), r.linkCode ?? null, r.type, r.at, now().toISOString(), r.channel ?? "", r.ref ?? "", r.ua || "other", r.class, r.origin, r.ip ?? "")
      .changes === 1;

  const insertSubmission = (r: StoredRecord): boolean => {
    const s = r.submission;
    const lead = leadId(s.nome, s.empresa);
    const fresh =
      db
        .prepare(
          `INSERT INTO submission (id, lead_id, received_at, mail, mail_error, ip_hash, payload)
           VALUES (?, ?, ?, ?, ?, ?, ?) ON CONFLICT (id) DO NOTHING`,
        )
        .run(r.id, lead, r.at, r.mail, r.mailError ?? null, r.ip ?? "", JSON.stringify(s)).changes === 1;
    if (fresh) {
      db.prepare(insertEventSql).run(r.id, lead, null, "submitted", r.at, now().toISOString(), "", s.ref ?? "", r.ua || "other", "human", "form", r.ip ?? "");
    }
    return fresh;
  };

  const count = (sql: string, ...params: string[]): number => Number(db.prepare(sql).get(...params)!.n);

  return {
    db,
    recordEvent: (r) => write(() => insertEvent(r)),
    recordSubmission: (r) => write(() => insertSubmission(r)),

    claimNotice: ({ nome, empresa, eventId, at }) =>
      write(() => {
        const lead = leadId(nome, empresa);
        if (!lead) return null;
        const id = randomUUID();
        const claimed = db
          .prepare(
            `INSERT INTO notification (id, lead_id, event_id, kind, claimed_at, outcome)
             SELECT ?, ?, (SELECT id FROM event WHERE id = ?), 'opened', ?, 'pending'
             WHERE NOT EXISTS (SELECT 1 FROM notification WHERE lead_id = ? AND kind = 'opened' AND claimed_at > ?)`,
          )
          .run(id, lead, eventId ?? "", at.toISOString(), lead, new Date(at.getTime() - NOTICE_WINDOW_MS).toISOString());
        return claimed.changes === 1 ? id : null;
      }),

    settleNotice: (id, outcome) => {
      write(() => db.prepare("UPDATE notification SET outcome = ? WHERE id = ?").run(outcome, id));
    },

    importSpill: async (dir, stampAt = now) => {
      const result: ImportResult = { events: 0, submissions: 0, skipped: 0, files: 0 };
      for (const name of [EVENTS_FILE_NAME, FILE_NAME]) {
        const path = join(dir, name);
        const text = await readFile(path, "utf8").catch(() => null);
        if (text === null) continue;
        const records: Row[] = [];
        let skipped = 0;
        for (const line of text.split("\n")) {
          if (!line.trim()) continue;
          try {
            records.push(JSON.parse(line));
          } catch {
            skipped += 1;
          }
        }
        let inserted = 0;
        try {
          tx(() => {
            for (const r of records) {
              const fresh = name === FILE_NAME ? insertSubmission(r as unknown as StoredRecord) : insertEvent(r as unknown as EventRecord);
              if (fresh) inserted += 1;
            }
          });
        } catch {
          // A line the schema refuses: the whole file stays where it is, for the next boot or a person.
          continue;
        }
        if (name === FILE_NAME) result.submissions += inserted;
        else result.events += inserted;
        result.skipped += skipped;
        // Renamed, so the next boot never reads it again and a forgotten lead stays forgotten.
        const stamp = stampAt().toISOString().replace(/\.\d{3}Z$/, "Z").replace(/[-:]/g, "");
        await rename(path, `${path}.imported-${stamp}`);
        result.files += 1;
      }
      return result;
    },

    exportEvents: () =>
      db
        .prepare(
          `SELECT e.id, e.lead_id, e.link_code, l.nome, l.empresa, e.type, e.occurred_at, e.received_at, e.channel, e.ref,
                  e.ua_family, e.class, e.origin
           FROM event e LEFT JOIN lead l ON l.id = e.lead_id ORDER BY e.occurred_at, e.rowid`,
        )
        .all()
        .map((r) => ({
          id: String(r.id),
          leadId: (r.lead_id as string | null) ?? null,
          linkCode: (r.link_code as string | null) ?? null,
          nome: String(r.nome ?? ""),
          empresa: String(r.empresa ?? ""),
          type: r.type as EventType,
          occurredAt: String(r.occurred_at),
          receivedAt: String(r.received_at),
          channel: String(r.channel),
          ref: String(r.ref),
          uaFamily: String(r.ua_family),
          class: r.class as HitClass,
          origin: r.origin as EventOrigin,
        })),

    exportSubmissions: () =>
      db
        .prepare("SELECT id, lead_id, received_at, mail, mail_error, payload FROM submission ORDER BY received_at, rowid")
        .all()
        .map((r) => {
          const p = JSON.parse(String(r.payload)) as Row;
          return {
            id: String(r.id),
            leadId: (r.lead_id as string | null) ?? null,
            receivedAt: String(r.received_at),
            mail: r.mail as MailOutcome,
            mailError: (r.mail_error as string | null) ?? null,
            nome: String(p.nome ?? ""),
            empresa: String(p.empresa ?? ""),
            contato: String(p.contato ?? ""),
            processos: Array.isArray(p.processos) ? p.processos : [],
            observacao: String(p.observacao ?? ""),
            ref: String(p.ref ?? ""),
          };
        }),

    forget: (nome, empresa) =>
      write(() => {
        const row = db.prepare("SELECT id FROM lead WHERE lead_key = ?").get(leadKey(nome.trim(), empresa.trim()));
        if (!row) return { leads: 0, events: 0, submissions: 0, notifications: 0 };
        const id = String(row.id);
        const counts = {
          leads: 1,
          events: count("SELECT count(*) AS n FROM event WHERE lead_id = ?", id),
          submissions: count("SELECT count(*) AS n FROM submission WHERE lead_id = ?", id),
          notifications: count("SELECT count(*) AS n FROM notification WHERE lead_id = ?", id),
        };
        db.prepare("DELETE FROM lead WHERE id = ?").run(id);
        return counts;
      }),

    stats: () => {
      const by = (sql: string, keys: readonly string[]) => {
        const out = Object.fromEntries(keys.map((k) => [k, 0]));
        for (const r of db.prepare(sql).all()) out[String(r.k)] = Number(r.n);
        return out;
      };
      const span = db.prepare("SELECT min(occurred_at) AS first, max(occurred_at) AS last FROM event").get()!;
      return {
        schema: count("SELECT coalesce(max(version), 0) AS n FROM schema_migrations"),
        leads: count("SELECT count(*) AS n FROM lead"),
        events: count("SELECT count(*) AS n FROM event"),
        submissions: count("SELECT count(*) AS n FROM submission"),
        byType: by("SELECT type AS k, count(*) AS n FROM event GROUP BY type", ["opened", "started", "submitted"]) as Stats["byType"],
        byClass: by("SELECT class AS k, count(*) AS n FROM event GROUP BY class", ["human", "preview", "bot"]) as Stats["byClass"],
        notifications: by("SELECT outcome AS k, count(*) AS n FROM notification GROUP BY outcome", ["pending", "sent", "failed"]) as Stats["notifications"],
        firstAt: (span.first as string | null) ?? null,
        lastAt: (span.last as string | null) ?? null,
      };
    },

    healthy: () => {
      if (!open) return false;
      try {
        db.prepare("SELECT 1").get();
        return lastWriteOk;
      } catch {
        return false;
      }
    },

    close: () => {
      if (!open) return;
      open = false;
      db.close();
    },
  };
}

/**
 * What createApp needs from leads.db: the two stores, each spilling to its JSONL file in `dir` when the
 * database throws (imported at the next boot), the durable mail claims, and the health flag.
 */
export function storesFor(
  db: LeadDb,
  dir: string,
  log: (entry: Record<string, unknown>) => void,
): { store: Store; eventStore: EventStore; notices: Notices; dbHealthy: () => boolean } {
  return {
    store: withSpill<StoredRecord>(
      (r) => {
        db.recordSubmission(r);
      },
      createFileStore(dir),
      () => log({ evt: "spill", kind: "submission" }),
    ),
    eventStore: withSpill<EventRecord>(
      (r) => {
        db.recordEvent(r);
      },
      createEventStore(dir),
      () => log({ evt: "spill", kind: "event" }),
    ),
    notices: { claim: (input) => db.claimNotice(input), settle: (id, outcome) => db.settleNotice(id, outcome) },
    dbHealthy: () => db.healthy(),
  };
}
