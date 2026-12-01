import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { run } from "./cli.ts";
import { openLeadDb } from "./db.ts";
import type { EventRecord } from "./store.ts";

let dir: string;
let file: string;
let out: string[];
const cli = (...argv: string[]) => run({ argv: [...argv, "--db", file], out: (l) => out.push(l) });

const event = (id: string, over: Partial<EventRecord> = {}): EventRecord => ({
  id,
  at: "2026-12-01T12:00:00.000Z",
  type: "opened",
  nome: "Maria Souza",
  empresa: "Construtora Alfa",
  ref: "",
  channel: "whatsapp",
  linkCode: null,
  ip: "",
  ua: "Chrome",
  class: "human",
  origin: "beacon",
  ...over,
});

beforeEach(async () => {
  dir = await mkdtemp(join(tmpdir(), "leads-cli-"));
  file = join(dir, "leads.db");
  out = [];
  const db = openLeadDb(file);
  db.recordEvent(event("e-1"));
  db.recordEvent(event("e-2", { class: "preview", ua: "WhatsApp" }));
  db.recordEvent(event("e-3", { nome: "Outro", empresa: "Modelo" }));
  db.close();
});

afterEach(() => rm(dir, { recursive: true, force: true }));

describe("cli", () => {
  it("stats prints counts as JSON and never a name", () => {
    expect(cli("stats")).toBe(0);
    const stats = JSON.parse(out.join("\n"));
    expect(stats).toMatchObject({ leads: 2, events: 3, byClass: { human: 2, preview: 1 } });
    expect(out.join("\n")).not.toContain("Maria");
  });

  it("export events prints one WaHub-shaped JSON object per line", () => {
    expect(cli("export", "events")).toBe(0);
    const rows = out.map((l) => JSON.parse(l));
    expect(rows).toHaveLength(3);
    expect(rows[0]).toMatchObject({ id: "e-1", type: "opened", nome: "Maria Souza", channel: "whatsapp", class: "human", origin: "beacon" });
  });

  it("export submissions prints nothing when there are none", () => {
    expect(cli("export", "submissions")).toBe(0);
    expect(out).toEqual([]);
  });

  it("forget deletes one lead and prints what went, counts only", () => {
    expect(cli("forget", "maria souza", "construtora alfa")).toBe(0);
    expect(JSON.parse(out[0])).toEqual({ leads: 1, events: 2, submissions: 0, notifications: 0 });
    out = [];
    cli("stats");
    expect(JSON.parse(out.join("\n"))).toMatchObject({ leads: 1, events: 1 });
  });

  it("refuses an unknown command or a forget without a name", () => {
    expect(cli("drop")).toBe(2);
    expect(cli("forget")).toBe(2);
    expect(cli("export", "everything")).toBe(2);
  });
});
