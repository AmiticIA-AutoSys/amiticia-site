#!/usr/bin/env node
// Who opened the link, who began, who sent: one line per lead, read from the receiver's two files.
//
//   npm run leads -- --ssh            # reads both files from oracle over ssh (sudo cat), read-only
//   npm run leads -- <folder>         # a folder holding eventos.jsonl and, optionally, processos.jsonl
//
// The files are the receiver's (api/store.ts): eventos.jsonl, one line per open or start of a form;
// processos.jsonl, one line per submission. Nothing is written anywhere.

import { execFileSync } from "node:child_process";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { leadKey } from "../api/events.ts";

const REMOTE_DIR = "/storage/amiticia-site/processos";

const norm = (s) => String(s ?? "").trim().replace(/\s+/g, " ").toLowerCase();
const firstName = (nome) => norm(nome).split(" ")[0];

/**
 * One row per named lead. A lead "sent" when a submission has its name and company, or its company and its
 * first name (the form lets the visitor correct a name the link pre-filled). Failing toward "not sent" means a
 * call that was not needed, never a lead left alone.
 */
export function summarise(events, submissions) {
  const sent = new Set();
  for (const s of submissions) {
    const { nome, empresa } = s.submission ?? {};
    if (!nome || !empresa) continue;
    sent.add(leadKey(nome, empresa));
    sent.add(`${norm(empresa)}\n${firstName(nome)}`);
  }

  const byLead = new Map();
  let anonimas = 0;
  for (const e of [...events].sort((a, b) => String(a.at).localeCompare(String(b.at)))) {
    if (!e.nome) {
      if (e.tipo === "abriu") anonimas += 1;
      continue;
    }
    const key = leadKey(e.nome, e.empresa);
    const row = byLead.get(key) ?? {
      nome: e.nome,
      empresa: e.empresa ?? "",
      primeira: null,
      ultima: null,
      aberturas: 0,
      comecou: false,
      enviou: sent.has(key) || sent.has(`${norm(e.empresa)}\n${firstName(e.nome)}`),
      doLog: false,
    };
    if (e.tipo === "abriu") {
      row.aberturas += 1;
      row.primeira ??= e.at;
      row.ultima = e.at;
    } else if (e.tipo === "comecou") {
      row.comecou = true;
    }
    if (e.origem === "log") row.doLog = true;
    byLead.set(key, row);
  }

  // Who opened and did not send comes first (the people to call), the latest open first within each group.
  const rows = [...byLead.values()]
    .filter((r) => r.aberturas > 0)
    .sort((a, b) => Number(a.enviou) - Number(b.enviou) || String(b.ultima).localeCompare(String(a.ultima)));
  return { rows, anonimas };
}

const when = (iso) =>
  new Intl.DateTimeFormat("pt-BR", { timeZone: "America/Sao_Paulo", day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit", hour12: false })
    .format(new Date(iso))
    .replace(",", "");

export function render({ rows, anonimas }) {
  const out = [];
  if (!rows.length) out.push("Nenhum lead abriu o link ainda.");
  else {
    const head = ["Lead", "Primeira", "Última", "Aberturas", "Começou", "Enviou"];
    const body = rows.map((r) => [
      `${r.nome}${r.empresa ? ` (${r.empresa})` : ""}${r.doLog ? " *" : ""}`,
      when(r.primeira),
      when(r.ultima),
      String(r.aberturas),
      r.comecou ? "sim" : "não",
      r.enviou ? "sim" : "não",
    ]);
    const widths = head.map((h, i) => Math.max(h.length, ...body.map((b) => [...b[i]].length)));
    const fmt = (cells) => cells.map((c, i) => c + " ".repeat(widths[i] - [...c].length)).join("  ").trimEnd();
    out.push(fmt(head), ...body.map(fmt));
    if (rows.some((r) => r.doLog)) out.push("", "* inclui aberturas recuperadas do log do nginx (scripts/backfill-processos-opens.mjs).");
  }
  if (anonimas) out.push("", `${anonimas} ${anonimas === 1 ? "abertura sem nome" : "aberturas sem nome"} (visita sem link pessoal).`);
  return out.join("\n");
}

function parseJsonl(text) {
  const rows = [];
  for (const line of text.split("\n")) {
    if (!line.trim()) continue;
    try {
      rows.push(JSON.parse(line));
    } catch {
      // A torn line (a full disk, a copy taken mid-write) is skipped; the rest is still true.
    }
  }
  return rows;
}

const readViaSsh = async (host, path) =>
  execFileSync("ssh", [host, "sudo", "cat", path], { encoding: "utf8", maxBuffer: 256 * 1024 * 1024 });

export async function run({ argv, out = console.log, readRemote = readViaSsh }) {
  let host = null;
  let dir = null;
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === "--ssh") host = argv[i + 1] && !argv[i + 1].startsWith("-") ? argv[++i] : "oracle";
    else dir = argv[i];
  }
  if (!host && !dir) throw new Error("usage: npm run leads -- --ssh [host]   or   npm run leads -- <folder with eventos.jsonl>");

  let eventosText;
  let processosText = "";
  if (host) {
    eventosText = await readRemote(host, `${REMOTE_DIR}/eventos.jsonl`);
    processosText = await readRemote(host, `${REMOTE_DIR}/processos.jsonl`).catch(() => "");
  } else {
    eventosText = await readFile(join(dir, "eventos.jsonl"), "utf8").catch(() => {
      throw new Error(`no eventos.jsonl in ${dir}`);
    });
    processosText = await readFile(join(dir, "processos.jsonl"), "utf8").catch(() => "");
  }
  const text = render(summarise(parseJsonl(eventosText), parseJsonl(processosText)));
  out(text);
  return text;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  run({ argv: process.argv.slice(2) }).catch((e) => {
    console.error(e.message);
    process.exit(1);
  });
}
