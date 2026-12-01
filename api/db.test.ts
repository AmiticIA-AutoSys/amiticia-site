import { cp, mkdir, mkdtemp, readdir, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { MIGRATIONS_DIR, migrate, openLeadDb } from "./db.ts";
import type { LeadDb } from "./db.ts";
import type { EventRecord, StoredRecord } from "./store.ts";

let dir: string;
let file: string;
const open: LeadDb[] = [];
const openDb = (path = file) => {
  const db = openLeadDb(path);
  open.push(db);
  return db;
};

beforeEach(async () => {
  dir = await mkdtemp(join(tmpdir(), "leads-db-"));
  file = join(dir, "leads.db");
});

afterEach(async () => {
  for (const db of open.splice(0)) db.close();
  await rm(dir, { recursive: true, force: true });
});

const event = (over: Partial<EventRecord> = {}): EventRecord => ({
  id: "e-1",
  at: "2026-12-01T12:00:00.000Z",
  type: "opened",
  nome: "Maria Souza",
  empresa: "Construtora Alfa",
  ref: "bni",
  channel: "whatsapp",
  linkCode: null,
  ip: "abcdef012345",
  ua: "Chrome",
  class: "human",
  origin: "beacon",
  ...over,
});

const submission = (over: Partial<StoredRecord> = {}): StoredRecord => ({
  id: "s-1",
  at: "2026-12-01T12:05:00.000Z",
  ip: "abcdef012345",
  mail: "sent",
  submission: {
    nome: "Maria Souza",
    empresa: "Construtora Alfa",
    contato: "maria@alfa.com.br",
    processos: [{ nome: "orçamento", vezes: "120", pessoas: "3", retrabalho: "", erro: "" }],
    observacao: "",
    ref: "bni",
  },
  ...over,
});

describe("migrations", () => {
  it("creates every table on a fresh file and records the version", () => {
    const db = openDb();
    const tables = db.db.prepare("SELECT name FROM sqlite_master WHERE type = 'table' ORDER BY name").all().map((r) => r.name);
    expect(tables).toEqual(["event", "lead", "notification", "schema_migrations", "submission"]);
    const rows = db.db.prepare("SELECT version, name FROM schema_migrations").all();
    expect(rows).toEqual([{ version: 1, name: "0001_init.sql" }]);
  });

  it("is idempotent: a second boot applies nothing and keeps the rows", () => {
    const first = openDb();
    first.recordEvent(event());
    first.close();
    open.length = 0;
    const second = openDb();
    expect(migrate(second.db).applied).toEqual([]);
    expect(second.stats().events).toBe(1);
  });

  it("uses WAL, full sync and foreign keys", () => {
    const db = openDb();
    expect(db.db.prepare("PRAGMA journal_mode").get()).toEqual({ journal_mode: "wal" });
    expect(db.db.prepare("PRAGMA synchronous").get()).toEqual({ synchronous: 2 });
    expect(db.db.prepare("PRAGMA foreign_keys").get()).toEqual({ foreign_keys: 1 });
    expect(db.db.prepare("PRAGMA busy_timeout").get()).toEqual({ timeout: 5000 });
  });

  it("refuses to boot when a shipped migration was edited", async () => {
    const migrations = join(dir, "migrations");
    await cp(MIGRATIONS_DIR, migrations, { recursive: true });
    openLeadDb(file, { migrationsDir: migrations }).close();
    const name = (await readdir(migrations))[0];
    await writeFile(join(migrations, name), `${await readFile(join(migrations, name), "utf8")}\n-- edited\n`);
    expect(() => openLeadDb(file, { migrationsDir: migrations })).toThrow(/0001_init\.sql.*changed/);
  });

  it("applies a new migration once, after the ones already there", async () => {
    const migrations = join(dir, "migrations");
    await cp(MIGRATIONS_DIR, migrations, { recursive: true });
    openLeadDb(file, { migrationsDir: migrations }).close();
    await writeFile(join(migrations, "0002_note.sql"), "ALTER TABLE lead ADD COLUMN note TEXT;");
    const db = openLeadDb(file, { migrationsDir: migrations });
    open.push(db);
    expect(db.db.prepare("SELECT max(version) AS v FROM schema_migrations").get()).toEqual({ v: 2 });
    expect(migrate(db.db, migrations).applied).toEqual([]);
  });
});

describe("events and leads", () => {
  it("stores an open against its lead, one lead however the name is typed", () => {
    const db = openDb();
    db.recordEvent(event());
    db.recordEvent(event({ id: "e-2", nome: "  maria   SOUZA ", empresa: "construtora alfa", type: "started" }));
    expect(db.stats()).toMatchObject({ leads: 1, events: 2 });
    const rows = db.exportEvents();
    expect(rows.map((r) => r.type)).toEqual(["opened", "started"]);
    expect(rows[0]).toMatchObject({
      id: "e-1",
      nome: "Maria Souza",
      empresa: "Construtora Alfa",
      occurredAt: "2026-12-01T12:00:00.000Z",
      channel: "whatsapp",
      ref: "bni",
      uaFamily: "Chrome",
      class: "human",
      origin: "beacon",
      linkCode: null,
    });
    expect(rows[0].leadId).toBe(rows[1].leadId);
    expect(rows[0].receivedAt).toMatch(/^\d{4}-\d{2}-\d{2}T/);
  });

  it("keeps a visit without a personal link, with no lead", () => {
    const db = openDb();
    db.recordEvent(event({ nome: "", empresa: "" }));
    expect(db.stats()).toMatchObject({ leads: 0, events: 1 });
    expect(db.exportEvents()[0].leadId).toBeNull();
  });

  it("writes an event id once, however often it arrives", () => {
    const db = openDb();
    expect(db.recordEvent(event())).toBe(true);
    expect(db.recordEvent(event())).toBe(false);
    expect(db.stats().events).toBe(1);
  });

  it("rejects what the schema does not allow", () => {
    const db = openDb();
    expect(() => db.recordEvent(event({ class: "robot" as never }))).toThrow();
    expect(db.stats().events).toBe(0);
  });

  it("stores a submission with its submitted event, under the lead", () => {
    const db = openDb();
    db.recordEvent(event());
    db.recordSubmission(submission());
    expect(db.stats()).toMatchObject({ leads: 1, events: 2, submissions: 1 });
    const sent = db.exportEvents().find((r) => r.type === "submitted");
    expect(sent).toMatchObject({ id: "s-1", origin: "form", class: "human", ref: "bni" });
    const [row] = db.exportSubmissions();
    expect(row).toMatchObject({ id: "s-1", mail: "sent", nome: "Maria Souza", contato: "maria@alfa.com.br" });
    expect(row.processos).toHaveLength(1);
  });
});

describe("the opened mail, claimed in the database", () => {
  const at = new Date("2026-12-01T12:00:00.000Z");
  const later = (h: number) => new Date(at.getTime() + h * 3600_000);

  it("is claimed once per lead per 24 h, and the claim survives a restart", () => {
    const db = openDb();
    db.recordEvent(event());
    const claim = db.claimNotice({ nome: "Maria Souza", empresa: "Construtora Alfa", eventId: "e-1", at });
    expect(claim).toEqual(expect.any(String));
    db.settleNotice(claim!, "sent");
    expect(db.claimNotice({ nome: "maria souza", empresa: "CONSTRUTORA ALFA", eventId: null, at: later(1) })).toBeNull();
    db.close();
    open.length = 0;

    const again = openDb();
    expect(again.claimNotice({ nome: "Maria Souza", empresa: "Construtora Alfa", eventId: null, at: later(23) })).toBeNull();
    expect(again.claimNotice({ nome: "Maria Souza", empresa: "Construtora Alfa", eventId: null, at: later(25) })).toEqual(expect.any(String));
    expect(again.stats().notifications).toEqual({ pending: 1, sent: 1, failed: 0 });
  });

  it("keeps a failed mail's claim", () => {
    const db = openDb();
    const claim = db.claimNotice({ nome: "Ana", empresa: "", eventId: null, at })!;
    db.settleNotice(claim, "failed");
    expect(db.claimNotice({ nome: "Ana", empresa: "", eventId: null, at: later(1) })).toBeNull();
  });
});

describe("the spill files", () => {
  it("imports both files once, renames them, and never brings back a forgotten lead", async () => {
    const spill = join(dir, "spill");
    await mkdir(spill, { recursive: true });
    await writeFile(join(spill, "eventos.jsonl"), `${JSON.stringify(event())}\n{torn\n${JSON.stringify(event({ id: "e-2", type: "started" }))}\n`);
    await writeFile(join(spill, "processos.jsonl"), `${JSON.stringify(submission())}\n`);

    const db = openDb();
    const first = await db.importSpill(spill, () => new Date("2026-12-01T15:00:00.000Z"));
    expect(first).toEqual({ events: 2, submissions: 1, skipped: 1, files: 2 });
    expect((await readdir(spill)).sort()).toEqual([
      "eventos.jsonl.imported-20261201T150000Z",
      "processos.jsonl.imported-20261201T150000Z",
    ]);

    expect(db.forget("Maria Souza", "Construtora Alfa")).toMatchObject({ leads: 1, events: 3, submissions: 1 });
    expect(await db.importSpill(spill)).toEqual({ events: 0, submissions: 0, skipped: 0, files: 0 });
    expect(db.stats()).toMatchObject({ leads: 0, events: 0, submissions: 0 });
  });

  it("leaves a file in place when the database refuses its lines", async () => {
    await writeFile(join(dir, "eventos.jsonl"), `${JSON.stringify(event({ class: "robot" as never }))}\n`);
    const db = openDb();
    const r = await db.importSpill(dir);
    expect(r.files).toBe(0);
    expect(await readdir(dir)).toContain("eventos.jsonl");
  });
});

describe("forget and stats", () => {
  it("removes a lead with everything that hangs from it, and nothing else", () => {
    const db = openDb();
    db.recordEvent(event());
    db.recordEvent(event({ id: "e-2", nome: "Outro", empresa: "Modelo" }));
    db.recordSubmission(submission());
    db.claimNotice({ nome: "Maria Souza", empresa: "Construtora Alfa", eventId: "e-1", at: new Date() });
    expect(db.forget("maria souza", "construtora alfa")).toEqual({ leads: 1, events: 2, submissions: 1, notifications: 1 });
    expect(db.forget("Nobody", "")).toEqual({ leads: 0, events: 0, submissions: 0, notifications: 0 });
    expect(db.stats()).toMatchObject({ leads: 1, events: 1, submissions: 0 });
  });

  it("counts without a single name", () => {
    const db = openDb();
    db.recordEvent(event());
    db.recordEvent(event({ id: "e-2", class: "preview", ua: "WhatsApp" }));
    db.recordEvent(event({ id: "e-3", type: "started" }));
    const s = db.stats();
    expect(s).toMatchObject({
      leads: 1,
      events: 3,
      byType: { opened: 2, started: 1, submitted: 0 },
      byClass: { human: 2, preview: 1, bot: 0 },
      schema: 1,
    });
    expect(JSON.stringify(s)).not.toContain("Maria");
  });

  it("reads a database read-only", () => {
    openDb().recordEvent(event());
    const ro = openLeadDb(file, { readOnly: true });
    open.push(ro);
    expect(ro.exportEvents()).toHaveLength(1);
    expect(() => ro.recordEvent(event({ id: "e-9" }))).toThrow();
  });

  it("answers healthy while it can write", () => {
    const db = openDb();
    expect(db.healthy()).toBe(true);
    db.close();
    open.length = 0;
    expect(db.healthy()).toBe(false);
  });
});
