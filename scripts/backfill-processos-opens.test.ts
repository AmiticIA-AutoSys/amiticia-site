import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
// @ts-expect-error a plain .mjs script, no types
import { opensFromLog, parseAccessLine, run } from "./backfill-processos-opens.mjs";

const CHROME = "Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36 Chrome/126.0 Mobile Safari/537.36";
const line = (path: string, over: { status?: number; ua?: string; at?: string; method?: string; xff?: string } = {}) =>
  `172.18.0.2 - - [${over.at ?? "01/Dec/2026:13:27:48 +0000"}] "${over.method ?? "GET"} ${path} HTTP/1.1" ${over.status ?? 200} 16000 "-" "${over.ua ?? CHROME}" "${over.xff ?? "203.0.113.7"}"`;

describe("parseAccessLine", () => {
  it("reads the combined format nginx logs", () => {
    expect(parseAccessLine(line("/processos?nome=Teste&empresa=Exemplo"))).toEqual({
      at: "2026-12-01T13:27:48.000Z",
      method: "GET",
      path: "/processos?nome=Teste&empresa=Exemplo",
      status: 200,
      ua: CHROME,
      ip: "203.0.113.7",
    });
  });

  it("converts the log's own offset to UTC", () => {
    expect(parseAccessLine(line("/", { at: "30/Nov/2026:18:08:17 -0300" }))?.at).toBe("2026-11-30T21:08:17.000Z");
  });

  it("takes the client address from the last X-Forwarded-For entry, the way the receiver does", () => {
    expect(parseAccessLine(line("/", { xff: "9.9.9.9, 198.51.100.4" }))?.ip).toBe("198.51.100.4");
  });

  it("returns null for anything that is not an access line (docker's startup chatter, nginx's error log)", () => {
    expect(parseAccessLine("/docker-entrypoint.sh: Configuration complete; ready for start up")).toBeNull();
    expect(parseAccessLine('2026/11/30 23:26:46 [error] 30#30: *1911 open() "/x" failed')).toBeNull();
    expect(parseAccessLine("")).toBeNull();
  });
});

describe("opensFromLog", () => {
  const read = (lines: string[]) => opensFromLog(lines, { salt: "s", seen: new Set() });

  it("turns a GET /processos?nome= answered 200 into one abriu line marked origem log", () => {
    const { opens, counts } = read([line("/processos?nome=Teste&empresa=Exemplo&ref=Magno!")]);
    expect(opens).toHaveLength(1);
    expect(opens[0]).toEqual({
      id: expect.stringMatching(/^log-[0-9a-f]{16}$/),
      at: "2026-12-01T13:27:48.000Z",
      tipo: "abriu",
      nome: "Teste",
      empresa: "Exemplo",
      ref: "magno",
      ip: expect.stringMatching(/^[0-9a-f]{12}$/),
      ua: "Chrome",
      origem: "log",
    });
    expect(counts).toMatchObject({ linhas: 1, aberturas: 1, leads: 1 });
  });

  it("reads the lead as the page does: trimmed, 80 characters, no control characters", () => {
    const { opens } = read([line(`/processos?nome=${encodeURIComponent("  Maria\nSouza ")}&empresa=${"a".repeat(200)}`)]);
    expect(opens[0].nome).toBe("Maria Souza");
    expect(opens[0].empresa).toHaveLength(80);
  });

  it("accepts a trailing slash", () => {
    expect(read([line("/processos/?nome=Teste")]).opens).toHaveLength(1);
  });

  it("leaves out what is not an open of a personal link", () => {
    const { opens, counts } = read([
      line("/processos"), // no personal link
      line("/processos?ref=magno"), // a ref, no name
      line("/processos?nome=Teste", { status: 301 }), // the redirect from .cc: the page request that follows is the open
      line("/processos?nome=Teste", { status: 404 }),
      line("/processos?nome=Teste", { method: "HEAD" }),
      line("/wahub?nome=Teste"),
      line("/api/processos?nome=Teste"),
      line("/assets/processos.js?nome=Teste"),
    ]);
    expect(opens).toEqual([]);
    expect(counts.aberturas).toBe(0);
  });

  it("does not count a link preview or a crawler as an open, and says how many it left out", () => {
    const { opens, counts } = read([
      line("/processos?nome=Teste", { ua: "WhatsApp/2.24.10.80 A" }),
      line("/processos?nome=Teste", { ua: "Mozilla/5.0 (compatible; Googlebot/2.1)" }),
      line("/processos?nome=Ana", { ua: CHROME }),
    ]);
    expect(opens.map((o: { nome: string }) => o.nome)).toEqual(["Ana"]);
    expect(counts).toMatchObject({ previews: 2, aberturas: 1 });
  });

  it("counts distinct leads, however the name is written", () => {
    const { counts } = read([
      line("/processos?nome=Maria&empresa=Alfa"),
      line("/processos?nome=maria&empresa=ALFA", { at: "01/Dec/2026:14:00:00 +0000" }),
      line("/processos?nome=Ana&empresa=Alfa"),
    ]);
    expect(counts).toMatchObject({ aberturas: 3, leads: 2 });
  });

  it("reports the first and last day only", () => {
    const { counts } = read([
      line("/processos?nome=A", { at: "30/Nov/2026:19:03:29 +0000" }),
      line("/processos?nome=B", { at: "01/Dec/2026:13:27:48 +0000" }),
    ]);
    expect(counts).toMatchObject({ de: "2026-11-30", ate: "2026-12-01" });
    expect(Object.keys(counts).sort()).toEqual(["aberturas", "ate", "de", "jaGravadas", "leads", "linhas", "previews"]);
  });

  it("gives the same line the same id every run, and skips the ids already in eventos.jsonl", () => {
    const first = read([line("/processos?nome=Teste")]);
    const again = read([line("/processos?nome=Teste")]);
    expect(again.opens[0].id).toBe(first.opens[0].id);
    const skipped = opensFromLog([line("/processos?nome=Teste")], { salt: "s", seen: new Set([first.opens[0].id]) });
    expect(skipped.opens).toEqual([]);
    expect(skipped.counts.jaGravadas).toBe(1);
  });

  it("hashes the address with the run's salt: same client, same hash, never the address", () => {
    const { opens } = read([
      line("/processos?nome=A", { xff: "203.0.113.7" }),
      line("/processos?nome=B", { xff: "203.0.113.7" }),
      line("/processos?nome=C", { xff: "203.0.113.8" }),
    ]);
    expect(opens[0].ip).toBe(opens[1].ip);
    expect(opens[2].ip).not.toBe(opens[0].ip);
    expect(JSON.stringify(opens)).not.toContain("203.0.113");
  });
});

describe("run", () => {
  const dirs: string[] = [];
  afterEach(async () => {
    await Promise.all(dirs.splice(0).map((d) => rm(d, { recursive: true, force: true })));
  });
  const tmp = async () => {
    const d = await mkdtemp(join(tmpdir(), "backfill-"));
    dirs.push(d);
    return d;
  };
  const lines = [line("/processos?nome=Teste&empresa=Exemplo"), line("/processos?nome=Ana&empresa=Beta"), line("/")];

  it("without --write only reports: it prints counts and writes no file", async () => {
    const dir = await tmp();
    const out: string[] = [];
    await run({ argv: ["--dir", dir], lines, out: (s: string) => out.push(s) });
    expect(await readFile(join(dir, "eventos.jsonl"), "utf8").catch(() => null)).toBeNull();
    const printed = out.join("\n");
    expect(printed).toMatch(/aberturas/);
    expect(printed).toMatch(/--write/);
    expect(printed).not.toMatch(/Teste|Exemplo|Ana|Beta/);
  });

  it("with --write appends the lines to <dir>/eventos.jsonl, and a second run adds nothing", async () => {
    const dir = await tmp();
    await run({ argv: ["--dir", dir, "--write"], lines, out: () => {} });
    const text = await readFile(join(dir, "eventos.jsonl"), "utf8");
    const written = text.trim().split("\n").map((l) => JSON.parse(l));
    expect(written.map((w) => [w.tipo, w.nome, w.origem])).toEqual([
      ["abriu", "Teste", "log"],
      ["abriu", "Ana", "log"],
    ]);

    await run({ argv: ["--dir", dir, "--write"], lines, out: () => {} });
    expect((await readFile(join(dir, "eventos.jsonl"), "utf8")).trim().split("\n")).toHaveLength(2);
  });

  it("refuses --write without a folder, so a run can never land somewhere by surprise", async () => {
    await expect(run({ argv: ["--write"], lines, out: () => {} })).rejects.toThrow(/--dir/);
  });
});
