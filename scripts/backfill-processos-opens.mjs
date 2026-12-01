#!/usr/bin/env node
// Rebuilds the /processos?nome= opens that reached nginx but not the receiver (before the beacon existed, or
// with JavaScript off) from nginx's access log, into leads.db.
//
//   <access log lines> | node scripts/backfill-processos-opens.mjs [--db <leads.db>]
//   <access log lines> | node scripts/backfill-processos-opens.mjs --db /data/leads.db --write
//
// Without --write it only reports counts: nothing is written and no name is printed (this repository is
// public, and so is its CI output). With --write each hit becomes an `opened` event with origin `access_log`
// and its class: a person's browser is `human`; WhatsApp or Facebook building the link's card is `preview`;
// a crawler is `bot`. Only `human` counts as an open anywhere. The ids come from the log line, so running it
// twice adds nothing the second time. Host recipe (the host has no node; the api's image has): CLAUDE.md,
// "Reading who opened the link".

import { createHash, randomBytes } from "node:crypto";
import { createReadStream, existsSync } from "node:fs";
import { createInterface } from "node:readline";
import { pathToFileURL } from "node:url";
import { openLeadDb } from "../api/db.ts";
import { cleanChannel, cleanLinkCode, hitClass, leadKey, uaFamily } from "../api/events.ts";
import { cleanRef } from "../src/site/referral.ts";

const MONTHS = { Jan: 0, Feb: 1, Mar: 2, Apr: 3, May: 4, Jun: 5, Jul: 6, Aug: 7, Sep: 8, Oct: 9, Nov: 10, Dec: 11 };
// nginx's "main" format: addr - user [time] "request" status bytes "referer" "agent" "x-forwarded-for"
const ACCESS = /^\S+ - \S+ \[([^\]]+)\] "(\S+) (\S+) [^"]*" (\d{3}) \S+ "[^"]*" "([^"]*)" "([^"]*)"/;
const TIME = /^(\d{2})\/([A-Za-z]{3})\/(\d{4}):(\d{2}):(\d{2}):(\d{2}) ([+-])(\d{2})(\d{2})$/;
const MAX_PREFILL = 80;

/** One access-log line as data, or null when the line is anything else. */
export function parseAccessLine(line) {
  const m = ACCESS.exec(line);
  if (!m) return null;
  const t = TIME.exec(m[1]);
  if (!t || !(t[2] in MONTHS)) return null;
  const local = Date.UTC(+t[3], MONTHS[t[2]], +t[1], +t[4], +t[5], +t[6]);
  const offsetMs = (t[7] === "-" ? -1 : 1) * (+t[8] * 60 + +t[9]) * 60_000;
  return {
    at: new Date(local - offsetMs).toISOString(),
    method: m[2],
    path: m[3],
    status: Number(m[4]),
    ua: m[5],
    ip: (m[6].split(",").pop() ?? "").trim(),
  };
}

/** `?nome=` and `?empresa=` read exactly as the page pre-fills them (src/site/processos.ts, prefillFromSearch). */
function personOf(params) {
  const read = (key) => (params.get(key) ?? "").replace(/\p{Cc}/gu, " ").trim().slice(0, MAX_PREFILL).trim();
  return { nome: read("nome"), empresa: read("empresa") };
}

/**
 * Every GET /processos?nome= answered 200 in a list of log lines, as events. `seen` holds the ids already in
 * leads.db. `aberturas` and `leads` count people's browsers only; previews and robots are counted apart.
 */
export function eventsFromLog(lines, { salt, seen }) {
  const counts = { linhas: 0, aberturas: 0, previews: 0, robos: 0, jaGravadas: 0, leads: 0, de: null, ate: null };
  const events = [];
  const leads = new Set();
  const days = [];
  for (const line of lines) {
    if (!line.trim()) continue;
    counts.linhas += 1;
    const hit = parseAccessLine(line);
    if (!hit || hit.method !== "GET" || hit.status !== 200) continue;
    const url = new URL(hit.path, "http://site.invalid");
    if (url.pathname.replace(/\/$/, "") !== "/processos") continue;
    const { nome, empresa } = personOf(url.searchParams);
    if (!nome) continue;
    const kind = hitClass(hit.ua, hit.method);
    if (kind === "preview") counts.previews += 1;
    else if (kind === "bot") counts.robos += 1;
    else {
      counts.aberturas += 1;
      leads.add(leadKey(nome, empresa));
      days.push(hit.at.slice(0, 10));
    }
    const id = `log-${createHash("sha256").update(line).digest("hex").slice(0, 16)}`;
    if (seen.has(id)) {
      counts.jaGravadas += 1;
      continue;
    }
    const linkCode = cleanLinkCode(url.searchParams.get("wh"));
    events.push({
      id,
      at: hit.at,
      type: "opened",
      nome,
      empresa,
      ref: cleanRef(url.searchParams.get("ref")),
      channel: cleanChannel(url.searchParams.get("utm_medium")),
      linkCode: linkCode || null,
      ip: createHash("sha256").update(salt).update(hit.ip).digest("hex").slice(0, 12),
      ua: uaFamily(hit.ua),
      class: kind,
      origin: "access_log",
    });
  }
  counts.leads = leads.size;
  days.sort();
  counts.de = days[0] ?? null;
  counts.ate = days.at(-1) ?? null;
  return { events, counts };
}

async function* linesOf(files) {
  const streams = files.length ? files.map((f) => createReadStream(f)) : [process.stdin];
  for (const stream of streams) yield* createInterface({ input: stream, crlfDelay: Infinity });
}

/** The event ids already in the database; none when it does not exist yet (a report never creates it). */
function idsIn(file) {
  if (!file || !existsSync(file)) return new Set();
  const db = openLeadDb(file, { readOnly: true });
  try {
    return new Set(db.exportEvents().map((e) => e.id));
  } finally {
    db.close();
  }
}

export async function run({ argv, lines, out = console.log }) {
  const files = [];
  let dbFile = null;
  let write = false;
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === "--write") write = true;
    else if (argv[i] === "--db") dbFile = argv[++i] ?? null;
    else files.push(argv[i]);
  }
  if (write && !dbFile) throw new Error("--write needs --db <leads.db>: it never picks a place by itself");

  const seen = idsIn(dbFile);
  const input = lines ?? linesOf(files);
  const all = [];
  for await (const l of input) all.push(l);
  const { events, counts } = eventsFromLog(all, { salt: randomBytes(16), seen });

  out(
    [
      `linhas lidas: ${counts.linhas}`,
      `aberturas de link pessoal (GET /processos?nome=, 200, navegador): ${counts.aberturas}`,
      `leads distintos: ${counts.leads}`,
      `de ${counts.de ?? "-"} ate ${counts.ate ?? "-"}`,
      `previews de link (WhatsApp, Facebook): ${counts.previews}`,
      `robos: ${counts.robos}`,
      `ja gravadas antes: ${counts.jaGravadas}`,
      `a gravar: ${events.length}`,
    ].join("\n"),
  );
  if (!write) {
    out("Nada foi gravado. Para gravar: acrescente --write --db <leads.db>.");
    return counts;
  }
  const db = openLeadDb(dbFile);
  let written = 0;
  try {
    for (const e of events) if (db.recordEvent(e)) written += 1;
  } finally {
    db.close();
  }
  out(`Gravados ${written} eventos em ${dbFile}.`);
  return counts;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  run({ argv: process.argv.slice(2) }).catch((e) => {
    console.error(e.message);
    process.exit(1);
  });
}
