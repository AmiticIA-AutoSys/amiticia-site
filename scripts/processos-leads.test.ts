import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { openLeadDb } from "../api/db.ts";
// @ts-expect-error a plain .mjs script, no types
import { render, run, summarise } from "./processos-leads.mjs";

/** One line of `cli.ts export events` (db.ts ExportedEvent). */
const ev = (type: string, at: string, nome = "Teste", empresa = "Exemplo", over: Record<string, unknown> = {}) => ({
  id: `${type}-${at}-${nome}`,
  leadId: nome ? `lead-${nome}` : null,
  linkCode: null,
  nome,
  empresa,
  type,
  occurredAt: at,
  receivedAt: at,
  channel: "",
  ref: "",
  uaFamily: "Chrome",
  class: "human",
  origin: type === "submitted" ? "form" : "beacon",
  ...over,
});
const sub = (at: string, nome = "Teste", empresa = "Exemplo") => ev("submitted", at, nome, empresa);
const preview = (at: string, nome = "Teste", empresa = "Exemplo") => ev("opened", at, nome, empresa, { class: "preview", uaFamily: "WhatsApp" });

describe("summarise", () => {
  it("gives each lead its first open, last open, number of opens, whether it began and whether it sent", () => {
    const { rows } = summarise(
    [
      ev("opened", "2026-12-01T13:00:00.000Z"),
      ev("opened", "2026-12-02T09:30:00.000Z"),
      ev("started", "2026-12-02T09:35:00.000Z"),
      ev("opened", "2026-12-01T15:00:00.000Z", "Ana", "Beta"),
      sub("2026-12-02T10:00:00.000Z"),
    ]);
    expect(rows).toEqual([
      expect.objectContaining({ nome: "Ana", empresa: "Beta", aberturas: 1, comecou: false, enviou: false }),
      expect.objectContaining({
        nome: "Teste",
        empresa: "Exemplo",
        primeira: "2026-12-01T13:00:00.000Z",
        ultima: "2026-12-02T09:30:00.000Z",
        aberturas: 2,
        comecou: true,
        enviou: true,
      }),
    ]);
  });

  it("puts who opened and did not send first: the people to call", () => {
    const { rows } = summarise(
    [ev("opened", "2026-12-03T10:00:00.000Z", "Ana", "Beta"), ev("opened", "2026-12-01T10:00:00.000Z", "Teste", "Exemplo"), sub("2026-12-03T11:00:00.000Z", "Ana", "Beta")],
    );
    expect(rows.map((r: { nome: string }) => r.nome)).toEqual(["Teste", "Ana"]);
  });

  it("is the same lead however the name is written, and the line order in the file does not matter", () => {
    const { rows } = summarise(
    [ev("opened", "2026-12-02T10:00:00.000Z", " maria  SOUZA", "alfa"), ev("opened", "2026-12-01T10:00:00.000Z", "Maria Souza", "Alfa")],
    );
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ aberturas: 2, primeira: "2026-12-01T10:00:00.000Z", ultima: "2026-12-02T10:00:00.000Z" });
  });

  it("counts a submission by the same company and first name as the lead's, even when the full name was edited", () => {
    const { rows } = summarise([ev("opened", "2026-12-01T10:00:00.000Z", "Maria", "Alfa"), sub("2026-12-01T11:00:00.000Z", "Maria Souza", "Alfa")]);
    expect(rows[0].enviou).toBe(true);
  });

  it("does not take another person of the same company, or the same name at another company, as having sent", () => {
    const { rows } = summarise(
    [ev("opened", "2026-12-01T10:00:00.000Z", "Ana", "Alfa"), ev("opened", "2026-12-01T10:00:00.000Z", "Maria", "Beta"), sub("2026-12-01T11:00:00.000Z", "Maria Souza", "Alfa")],
    );
    expect(rows.map((r: { enviou: boolean }) => r.enviou)).toEqual([false, false]);
  });

  it("keeps visits without a name out of the rows and counts them apart", () => {
    const { rows, anonimas } = summarise([ev("opened", "2026-12-01T10:00:00.000Z", "", ""), ev("opened", "2026-12-01T11:00:00.000Z", "", ""), ev("started", "2026-12-01T11:01:00.000Z", "", "")]);
    expect(rows).toEqual([]);
    expect(anonimas).toBe(2); // opens only: a start is not a second visit
  });

  it("counts lines rebuilt from the log like any other", () => {
    const { rows } = summarise([ev("opened", "2026-11-30T10:00:00.000Z", "Teste", "Exemplo", { origin: "access_log" })]);
    expect(rows[0]).toMatchObject({ aberturas: 1, doLog: true });
  });

  it("counts a link preview apart, never as an open, and shows a lead whose link was only previewed", () => {
    const { rows, anonimas } = summarise([
      preview("2026-12-01T09:00:00.000Z"),
      ev("opened", "2026-12-01T10:00:00.000Z"),
      preview("2026-12-01T09:00:00.000Z", "Ana", "Beta"),
      ev("opened", "2026-12-01T11:00:00.000Z", "", "", { class: "preview" }),
      ev("opened", "2026-12-01T12:00:00.000Z", "Robo", "Gamma", { class: "bot", uaFamily: "bot" }),
    ]);
    expect(rows.map((r: { nome: string; aberturas: number; previews: number }) => [r.nome, r.aberturas, r.previews])).toEqual([
      ["Teste", 1, 1],
      ["Ana", 0, 1],
    ]);
    expect(anonimas).toBe(0);
  });
});

describe("render", () => {
  const summary = summarise([ev("opened", "2026-12-01T13:05:00.000Z"), ev("started", "2026-12-01T13:09:00.000Z")]);

  it("prints one line per lead, in Brasília time, with sim and não", () => {
    const text = render({ ...summary, anonimas: 2 });
    expect(text).toMatch(/Teste \(Exemplo\)/);
    expect(text).toContain("01/12 10:05"); // 13:05 UTC is 10:05 in Brasília
    expect(text).toMatch(/sim/);
    expect(text).toMatch(/não/);
    expect(text).toMatch(/2 aberturas sem nome/);
    expect(text).toMatch(/Previews/);
  });

  it("shows a dash for a lead whose link was only previewed", () => {
    const text = render(summarise([preview("2026-12-01T09:00:00.000Z", "Ana", "Beta")]));
    expect(text).toMatch(/Ana \(Beta\)\s+-\s+-\s+0\s+1/);
  });

  it("says plainly when there is nothing", () => {
    expect(render({ rows: [], anonimas: 0 })).toMatch(/Nenhum lead/);
  });
});

describe("run", () => {
  const dirs: string[] = [];
  afterEach(async () => {
    await Promise.all(dirs.splice(0).map((d) => rm(d, { recursive: true, force: true })));
  });
  const exported = [ev("opened", "2026-12-01T13:05:00.000Z"), ev("opened", "2026-12-01T14:00:00.000Z", "", "")].map((e) => JSON.stringify(e)).join("\n");

  it("--db reads a copy of leads.db", async () => {
    const dir = await mkdtemp(join(tmpdir(), "leads-"));
    dirs.push(dir);
    const file = join(dir, "leads.db");
    const db = openLeadDb(file);
    const base = { ref: "", channel: "", linkCode: null, ip: "", ua: "Chrome", class: "human" as const, origin: "beacon" as const };
    db.recordEvent({ ...base, id: "a", at: "2026-12-01T13:05:00.000Z", type: "opened", nome: "Teste", empresa: "Exemplo" });
    db.recordEvent({ ...base, id: "b", at: "2026-12-01T14:00:00.000Z", type: "opened", nome: "", empresa: "" });
    db.close();
    const out: string[] = [];
    await run({ argv: ["--db", file], out: (s: string) => out.push(s) });
    expect(out.join("\n")).toContain("Teste (Exemplo)");
    expect(out.join("\n")).toMatch(/1 abertura sem nome/);
  });

  it("--ssh asks the receiver on the host for its export, read-only, and shows the lead", async () => {
    const asked: string[][] = [];
    const out: string[] = [];
    await run({
      argv: ["--ssh", "oracle"],
      out: (s: string) => out.push(s),
      runRemote: async (host: string, command: string[]) => {
        asked.push([host, ...command]);
        return `${exported}\n{torn\n`;
      },
    });
    expect(asked).toEqual([
      ["oracle", "sudo", "docker", "exec", "amiticia-site-api-1", "node", "--disable-warning=ExperimentalWarning", "cli.ts", "export", "events"],
    ]);
    expect(out.join("\n")).toContain("Teste (Exemplo)");
  });

  it("says how to call it when given nothing", async () => {
    await expect(run({ argv: [], out: () => {} })).rejects.toThrow(/--ssh|--db/);
  });
});
