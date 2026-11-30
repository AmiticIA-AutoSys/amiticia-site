import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { createFileStore, FILE_NAME } from "./store.ts";
import type { StoredRecord } from "./store.ts";

const dirs: string[] = [];
afterEach(async () => {
  await Promise.all(dirs.splice(0).map((d) => rm(d, { recursive: true, force: true })));
});

const record = (id: string, observacao = "linha 1\nlinha 2"): StoredRecord => ({
  id,
  at: "2026-11-30T17:05:00.000Z",
  ip: "abc",
  mail: "failed",
  mailError: "network",
  submission: {
    nome: "Maria",
    empresa: "Alfa",
    contato: "a@b.com",
    processos: [{ nome: "x", vezes: "", pessoas: "", retrabalho: "", erro: "" }],
    observacao,
    ref: "",
  },
});

describe("createFileStore", () => {
  it("appends one JSON object per line, creating the directory", async () => {
    const dir = join(await mkdtemp(join(tmpdir(), "processos-")), "nested", "data");
    dirs.push(join(dir, "..", ".."));
    const store = createFileStore(dir);
    await store(record("1"));
    await store(record("2"));

    const lines = (await readFile(join(dir, FILE_NAME), "utf8")).split("\n");
    expect(lines).toHaveLength(3);
    expect(lines[2]).toBe("");
    expect(JSON.parse(lines[0]).id).toBe("1");
    expect(JSON.parse(lines[1]).submission.observacao).toBe("linha 1\nlinha 2");
  });

  it("keeps concurrent submissions as whole lines", async () => {
    const dir = await mkdtemp(join(tmpdir(), "processos-"));
    dirs.push(dir);
    const store = createFileStore(dir);
    await Promise.all(Array.from({ length: 40 }, (_, i) => store(record(String(i), "x".repeat(400)))));
    const lines = (await readFile(join(dir, FILE_NAME), "utf8")).trim().split("\n");
    expect(lines).toHaveLength(40);
    expect(new Set(lines.map((l) => JSON.parse(l).id)).size).toBe(40);
  });
});
