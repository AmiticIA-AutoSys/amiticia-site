import { access, mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { openLeadDb } from "../api/db.ts";
// @ts-expect-error a plain .mjs script, no types
import { eventsFromLog, parseAccessLine, run } from "./backfill-processos-opens.mjs";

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

describe("eventsFromLog", () => {
  const read = (lines: string[]) => {
    const { events, counts } = eventsFromLog(lines, { salt: "s", seen: new Set() });
    return { all: events, opens: events.filter((e: { class: string }) => e.class === "human"), counts };
  };

  it("turns a GET /processos?nome= answered 200 into one opened event with origin access_log", () => {
    const { opens, counts } = read([line("/processos?nome=Teste&empresa=Exemplo&ref=Magno!&utm_medium=whatsapp&wh=aB3dE6gH")]);
    expect(opens).toHaveLength(1);
    expect(opens[0]).toEqual({
      id: expect.stringMatching(/^log-[0-9a-f]{16}$/),
      at: "2026-12-01T13:27:48.000Z",
      type: "opened",
      nome: "Teste",
      empresa: "Exemplo",
      ref: "magno",
      channel: "whatsapp",
      linkCode: "aB3dE6gH",
      ip: expect.stringMatching(/^[0-9a-f]{12}$/),
      ua: "Chrome",
      class: "human",
      origin: "access_log",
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

  it("keeps a link preview and a crawler as their own class, never as an open", () => {
    const { all, opens, counts } = read([
      line("/processos?nome=Teste", { ua: "WhatsApp/2.24.10.80 A" }),
      line("/processos?nome=Teste", { ua: "facebookexternalhit/1.1 (+http://www.facebook.com/externalhit_uatext.php)" }),
      line("/processos?nome=Teste", { ua: "Mozilla/5.0 (compatible; Googlebot/2.1)" }),
      line("/processos?nome=Ana", { ua: CHROME }),
    ]);
    expect(opens.map((o: { nome: string }) => o.nome)).toEqual(["Ana"]);
    expect(all.map((e: { class: string }) => e.class)).toEqual(["preview", "preview", "bot", "human"]);
    expect(counts).toMatchObject({ previews: 2, robos: 1, aberturas: 1, leads: 1 });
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
    expect(Object.keys(counts).sort()).toEqual(["aberturas", "ate", "de", "jaGravadas", "leads", "linhas", "previews", "robos"]);
  });

  it("gives the same line the same id every run, and skips the ids already in leads.db", () => {
    const first = read([line("/processos?nome=Teste")]);
    const again = read([line("/processos?nome=Teste")]);
    expect(again.opens[0].id).toBe(first.opens[0].id);
    const skipped = eventsFromLog([line("/processos?nome=Teste")], { salt: "s", seen: new Set([first.opens[0].id]) });
    expect(skipped.events).toEqual([]);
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

  it("without --write only reports: it prints counts and creates no database", async () => {
    const dir = await tmp();
    const out: string[] = [];
    await run({ argv: ["--db", join(dir, "leads.db")], lines, out: (s: string) => out.push(s) });
    await expect(access(join(dir, "leads.db"))).rejects.toThrow();
    const printed = out.join("\n");
    expect(printed).toMatch(/aberturas/);
    expect(printed).toMatch(/--write/);
    expect(printed).not.toMatch(/Teste|Exemplo|Ana|Beta/);
  });

  it("with --write records the events in leads.db, and a second run adds nothing", async () => {
    const dir = await tmp();
    const file = join(dir, "leads.db");
    const preview = line("/processos?nome=Teste&empresa=Exemplo", { ua: "WhatsApp/2.24.10.80 A", at: "01/Dec/2026:13:27:40 +0000" });
    await run({ argv: ["--db", file, "--write"], lines: [preview, ...lines], out: () => {} });
    const db = openLeadDb(file);
    try {
      expect(db.exportEvents().map((e) => [e.type, e.nome, e.class, e.origin])).toEqual([
        ["opened", "Teste", "preview", "access_log"],
        ["opened", "Teste", "human", "access_log"],
        ["opened", "Ana", "human", "access_log"],
      ]);
    } finally {
      db.close();
    }

    const out: string[] = [];
    await run({ argv: ["--db", file, "--write"], lines: [preview, ...lines], out: (s: string) => out.push(s) });
    expect(out.join("\n")).toMatch(/ja gravadas antes: 3/);
    const again = openLeadDb(file);
    expect(again.stats().events).toBe(3);
    again.close();
  });

  it("refuses --write without a database, so a run can never land somewhere by surprise", async () => {
    await expect(run({ argv: ["--write"], lines, out: () => {} })).rejects.toThrow(/--db/);
  });
});
