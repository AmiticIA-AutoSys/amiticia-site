#!/usr/bin/env node
// Who opened the link, who began, who sent: one line per lead, read from leads.db.
//
//   npm run leads -- --ssh [host]     # asks the receiver on the host (default oracle) for its export, read-only
//   npm run leads -- --db <file>      # a copy of leads.db
//
// The rows are the receiver's events (api/db.ts exportEvents, through api/cli.ts): `opened`, `started` and
// `submitted`, each with its class. Only a person's browser (`human`) counts as an open; a messenger building
// the link's card (`preview`) is counted apart, as a sign the link arrived; a crawler (`bot`) is left out.
// Nothing is written anywhere.

import { execFileSync } from "node:child_process";
import { pathToFileURL } from "node:url";
import { openLeadDb } from "../api/db.ts";
import { leadKey } from "../api/events.ts";

const API_CONTAINER = "amiticia-site-api-1";
const EXPORT = ["node", "--disable-warning=ExperimentalWarning", "cli.ts", "export", "events"];

const norm = (s) => String(s ?? "").trim().replace(/\s+/g, " ").toLowerCase();
const firstName = (nome) => norm(nome).split(" ")[0];

/**
 * One row per named lead. A lead "sent" when a submission has its name and company, or its company and its
 * first name (the form lets the visitor correct a name the link pre-filled). Failing toward "not sent" means a
 * call that was not needed, never a lead left alone.
 */
export function summarise(events) {
  const sent = new Set();
  for (const e of events) {
    if (e.type !== "submitted" || !e.nome || !e.empresa) continue;
    sent.add(leadKey(e.nome, e.empresa));
    sent.add(`${norm(e.empresa)}\n${firstName(e.nome)}`);
  }

  const byLead = new Map();
  let anonimas = 0;
  for (const e of [...events].sort((a, b) => String(a.occurredAt).localeCompare(String(b.occurredAt)))) {
    if (e.class === "bot") continue;
    const human = e.class === "human";
    if (!e.nome) {
      if (human && e.type === "opened") anonimas += 1;
      continue;
    }
    const key = leadKey(e.nome, e.empresa);
    const row = byLead.get(key) ?? {
      nome: e.nome,
      empresa: e.empresa ?? "",
      primeira: null,
      ultima: null,
      aberturas: 0,
      previews: 0,
      comecou: false,
      enviou: sent.has(key) || sent.has(`${norm(e.empresa)}\n${firstName(e.nome)}`),
      doLog: false,
    };
    if (e.type === "opened" && human) {
      row.aberturas += 1;
      row.primeira ??= e.occurredAt;
      row.ultima = e.occurredAt;
      if (e.origin === "access_log") row.doLog = true;
    } else if (e.type === "opened") {
      row.previews += 1;
    } else if (e.type === "started") {
      row.comecou = true;
    }
    byLead.set(key, row);
  }

  // Who opened and did not send comes first (the people to call), the latest open first within each group;
  // a link only previewed (it arrived, nobody opened it) comes last.
  const rows = [...byLead.values()]
    .filter((r) => r.aberturas > 0 || r.previews > 0)
    .sort(
      (a, b) =>
        Number(a.aberturas === 0) - Number(b.aberturas === 0) ||
        Number(a.enviou) - Number(b.enviou) ||
        String(b.ultima).localeCompare(String(a.ultima)),
    );
  return { rows, anonimas };
}

const when = (iso) =>
  iso
    ? new Intl.DateTimeFormat("pt-BR", { timeZone: "America/Sao_Paulo", day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit", hour12: false })
        .format(new Date(iso))
        .replace(",", "")
    : "-";

export function render({ rows, anonimas }) {
  const out = [];
  if (!rows.length) out.push("Nenhum lead abriu o link ainda.");
  else {
    const head = ["Lead", "Primeira", "Última", "Aberturas", "Previews", "Começou", "Enviou"];
    const body = rows.map((r) => [
      `${r.nome}${r.empresa ? ` (${r.empresa})` : ""}${r.doLog ? " *" : ""}`,
      when(r.primeira),
      when(r.ultima),
      String(r.aberturas),
      String(r.previews),
      r.comecou ? "sim" : "não",
      r.enviou ? "sim" : "não",
    ]);
    const widths = head.map((h, i) => Math.max(h.length, ...body.map((b) => [...b[i]].length)));
    const fmt = (cells) => cells.map((c, i) => c + " ".repeat(widths[i] - [...c].length)).join("  ").trimEnd();
    out.push(fmt(head), ...body.map(fmt));
    out.push("", "Previews: o WhatsApp ou o Facebook montou o cartão do link (chegou); não é abertura.");
    if (rows.some((r) => r.doLog)) out.push("* inclui aberturas recuperadas do log do nginx (scripts/backfill-processos-opens.mjs).");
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
      // A torn line (a broken connection mid-export) is skipped; the rest is still true.
    }
  }
  return rows;
}

const runViaSsh = async (host, command) =>
  execFileSync("ssh", [host, ...command], { encoding: "utf8", maxBuffer: 256 * 1024 * 1024 });

export async function run({ argv, out = console.log, runRemote = runViaSsh }) {
  let host = null;
  let file = null;
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === "--ssh") host = argv[i + 1] && !argv[i + 1].startsWith("-") ? argv[++i] : "oracle";
    else if (argv[i] === "--db") file = argv[++i] ?? null;
  }
  if (!host && !file) throw new Error("usage: npm run leads -- --ssh [host]   or   npm run leads -- --db <leads.db>");

  let events;
  if (host) events = parseJsonl(await runRemote(host, ["sudo", "docker", "exec", API_CONTAINER, ...EXPORT]));
  else {
    const db = openLeadDb(file, { readOnly: true });
    try {
      events = db.exportEvents();
    } finally {
      db.close();
    }
  }
  const text = render(summarise(events));
  out(text);
  return text;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  run({ argv: process.argv.slice(2) }).catch((e) => {
    console.error(e.message);
    process.exit(1);
  });
}
