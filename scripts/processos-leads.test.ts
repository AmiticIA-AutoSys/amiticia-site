import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
// @ts-expect-error a plain .mjs script, no types
import { render, run, summarise } from "./processos-leads.mjs";

const ev = (tipo: string, at: string, nome = "Teste", empresa = "Exemplo", over: Record<string, unknown> = {}) => ({
  id: `${tipo}-${at}-${nome}`,
  at,
  tipo,
  nome,
  empresa,
  ref: "",
  ip: "abc",
  ua: "Chrome",
  ...over,
});
const sub = (at: string, nome = "Teste", empresa = "Exemplo", mail = "sent") => ({
  id: `s-${at}`,
  at,
  ip: "abc",
  mail,
  submission: { nome, empresa, contato: "x", processos: [], observacao: "", ref: "" },
});

describe("summarise", () => {
  it("gives each lead its first open, last open, number of opens, whether it began and whether it sent", () => {
    const { rows } = summarise(
      [
        ev("abriu", "2026-12-01T13:00:00.000Z"),
        ev("abriu", "2026-12-02T09:30:00.000Z"),
        ev("comecou", "2026-12-02T09:35:00.000Z"),
        ev("abriu", "2026-12-01T15:00:00.000Z", "Ana", "Beta"),
      ],
      [sub("2026-12-02T10:00:00.000Z")],
    );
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
      [ev("abriu", "2026-12-03T10:00:00.000Z", "Ana", "Beta"), ev("abriu", "2026-12-01T10:00:00.000Z", "Teste", "Exemplo")],
      [sub("2026-12-03T11:00:00.000Z", "Ana", "Beta")],
    );
    expect(rows.map((r: { nome: string }) => r.nome)).toEqual(["Teste", "Ana"]);
  });

  it("is the same lead however the name is written, and the line order in the file does not matter", () => {
    const { rows } = summarise(
      [ev("abriu", "2026-12-02T10:00:00.000Z", " maria  SOUZA", "alfa"), ev("abriu", "2026-12-01T10:00:00.000Z", "Maria Souza", "Alfa")],
      [],
    );
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ aberturas: 2, primeira: "2026-12-01T10:00:00.000Z", ultima: "2026-12-02T10:00:00.000Z" });
  });

  it("counts a submission by the same company and first name as the lead's, even when the full name was edited", () => {
    const { rows } = summarise([ev("abriu", "2026-12-01T10:00:00.000Z", "Maria", "Alfa")], [sub("2026-12-01T11:00:00.000Z", "Maria Souza", "Alfa")]);
    expect(rows[0].enviou).toBe(true);
  });

  it("does not take another person of the same company, or the same name at another company, as having sent", () => {
    const { rows } = summarise(
      [ev("abriu", "2026-12-01T10:00:00.000Z", "Ana", "Alfa"), ev("abriu", "2026-12-01T10:00:00.000Z", "Maria", "Beta")],
      [sub("2026-12-01T11:00:00.000Z", "Maria Souza", "Alfa")],
    );
    expect(rows.map((r: { enviou: boolean }) => r.enviou)).toEqual([false, false]);
  });

  it("keeps visits without a name out of the rows and counts them apart", () => {
    const { rows, anonimas } = summarise([ev("abriu", "2026-12-01T10:00:00.000Z", "", ""), ev("abriu", "2026-12-01T11:00:00.000Z", "", ""), ev("comecou", "2026-12-01T11:01:00.000Z", "", "")], []);
    expect(rows).toEqual([]);
    expect(anonimas).toBe(2); // opens only: a start is not a second visit
  });

  it("counts lines rebuilt from the log like any other", () => {
    const { rows } = summarise([ev("abriu", "2026-11-30T10:00:00.000Z", "Teste", "Exemplo", { origem: "log" })], []);
    expect(rows[0]).toMatchObject({ aberturas: 1, doLog: true });
  });
});

describe("render", () => {
  const summary = summarise([ev("abriu", "2026-12-01T13:05:00.000Z"), ev("comecou", "2026-12-01T13:09:00.000Z")], []);

  it("prints one line per lead, in Brasília time, with sim and não", () => {
    const text = render({ ...summary, anonimas: 2 });
    expect(text).toMatch(/Teste \(Exemplo\)/);
    expect(text).toContain("01/12 10:05"); // 13:05 UTC is 10:05 in Brasília
    expect(text).toMatch(/sim/);
    expect(text).toMatch(/não/);
    expect(text).toMatch(/2 aberturas sem nome/);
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

  it("reads eventos.jsonl and processos.jsonl from a folder", async () => {
    const dir = await mkdtemp(join(tmpdir(), "leads-"));
    dirs.push(dir);
    await writeFile(
      join(dir, "eventos.jsonl"),
      [ev("abriu", "2026-12-01T13:05:00.000Z"), ev("comecou", "2026-12-01T13:09:00.000Z"), ev("abriu", "2026-12-01T14:00:00.000Z", "", "")]
        .map((e) => JSON.stringify(e))
        .join("\n") + "\n",
    );
    await writeFile(join(dir, "processos.jsonl"), `${JSON.stringify(sub("2026-12-01T13:20:00.000Z"))}\n`);
    const out: string[] = [];
    await run({ argv: [dir], out: (s: string) => out.push(s) });
    const printed = out.join("\n");
    expect(printed).toContain("Teste (Exemplo)");
    expect(printed).toMatch(/1 abertura sem nome/);
  });

  it("works with only eventos.jsonl, and says what is missing when there is none", async () => {
    const dir = await mkdtemp(join(tmpdir(), "leads-"));
    dirs.push(dir);
    await expect(run({ argv: [dir], out: () => {} })).rejects.toThrow(/eventos\.jsonl/);
    await writeFile(join(dir, "eventos.jsonl"), `${JSON.stringify(ev("abriu", "2026-12-01T13:05:00.000Z"))}\n`);
    const out: string[] = [];
    await run({ argv: [dir], out: (s: string) => out.push(s) });
    expect(out.join("\n")).toContain("Teste (Exemplo)");
  });

  it("skips a damaged line instead of stopping", async () => {
    const dir = await mkdtemp(join(tmpdir(), "leads-"));
    dirs.push(dir);
    await writeFile(join(dir, "eventos.jsonl"), `${JSON.stringify(ev("abriu", "2026-12-01T13:05:00.000Z"))}\n{torn\n`);
    const out: string[] = [];
    await run({ argv: [dir], out: (s: string) => out.push(s) });
    expect(out.join("\n")).toContain("Teste (Exemplo)");
  });

  it("with --ssh reads both files from the host and shows the lead", async () => {
    const asked: string[] = [];
    const files: Record<string, string> = {
      "eventos.jsonl": `${JSON.stringify(ev("abriu", "2026-12-01T13:05:00.000Z"))}\n`,
      "processos.jsonl": "",
    };
    const out: string[] = [];
    await run({
      argv: ["--ssh", "oracle"],
      out: (s: string) => out.push(s),
      readRemote: async (host: string, path: string) => {
        asked.push(`${host}:${path}`);
        return files[path.split("/").pop()!];
      },
    });
    expect(asked).toEqual([
      "oracle:/storage/amiticia-site/processos/eventos.jsonl",
      "oracle:/storage/amiticia-site/processos/processos.jsonl",
    ]);
    expect(out.join("\n")).toContain("Teste (Exemplo)");
  });

  it("with --ssh and no processos.jsonl yet, nobody has sent: still lists the leads", async () => {
    const out: string[] = [];
    await run({
      argv: ["--ssh"],
      out: (s: string) => out.push(s),
      readRemote: async (_host: string, path: string) => {
        if (path.endsWith("processos.jsonl")) throw new Error("No such file");
        return `${JSON.stringify(ev("abriu", "2026-12-01T13:05:00.000Z"))}\n`;
      },
    });
    expect(out.join("\n")).toMatch(/Teste \(Exemplo\).*não\s*$/m);
  });
});
