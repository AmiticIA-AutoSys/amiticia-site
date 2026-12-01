#!/usr/bin/env node
// One-off: rebuilds `abriu` lines for /processos?nome= opens that happened before the receiver recorded
// them, from nginx's access log (the site container's stdout).
//
//   docker logs amiticia-site-amiticia-1 2>&1 | node scripts/backfill-processos-opens.mjs [--dir <folder>]
//   ... | node scripts/backfill-processos-opens.mjs --dir /storage/amiticia-site/processos --write
//
// Without --write it only reports counts: nothing is written and no name is printed (this repository is
// public, and so is its CI output). With --write it appends to <folder>/eventos.jsonl, marked
// "origem":"log". The ids come from the log line, so running it twice adds nothing the second time.
// Host recipe (the host has no node; the receiver's image has): CLAUDE.md, "Reading who opened the link".

import { createHash, randomBytes } from "node:crypto";
import { createReadStream } from "node:fs";
import { appendFile, mkdir, readFile } from "node:fs/promises";
import { join } from "node:path";
import { createInterface } from "node:readline";
import { pathToFileURL } from "node:url";
import { leadKey, uaFamily } from "../api/events.ts";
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
 * The opens in a list of log lines. `seen` holds the ids already in eventos.jsonl. A link preview (WhatsApp
 * fetching the page when the link is sent) or a crawler is not an open: it never runs the page.
 */
export function opensFromLog(lines, { salt, seen }) {
  const counts = { linhas: 0, aberturas: 0, previews: 0, jaGravadas: 0, leads: 0, de: null, ate: null };
  const opens = [];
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
    const ua = uaFamily(hit.ua);
    if (ua === "bot" || ua === "WhatsApp") {
      counts.previews += 1;
      continue;
    }
    counts.aberturas += 1;
    leads.add(leadKey(nome, empresa));
    days.push(hit.at.slice(0, 10));
    const id = `log-${createHash("sha256").update(line).digest("hex").slice(0, 16)}`;
    if (seen.has(id)) {
      counts.jaGravadas += 1;
      continue;
    }
    opens.push({
      id,
      at: hit.at,
      tipo: "abriu",
      nome,
      empresa,
      ref: cleanRef(url.searchParams.get("ref")),
      ip: createHash("sha256").update(salt).update(hit.ip).digest("hex").slice(0, 12),
      ua,
      origem: "log",
    });
  }
  counts.leads = leads.size;
  days.sort();
  counts.de = days[0] ?? null;
  counts.ate = days.at(-1) ?? null;
  return { opens, counts };
}

async function* linesOf(files) {
  const streams = files.length ? files.map((f) => createReadStream(f)) : [process.stdin];
  for (const stream of streams) yield* createInterface({ input: stream, crlfDelay: Infinity });
}

async function idsIn(file) {
  const text = await readFile(file, "utf8").catch(() => "");
  const ids = new Set();
  for (const l of text.split("\n")) {
    try {
      const id = JSON.parse(l).id;
      if (typeof id === "string") ids.add(id);
    } catch {
      // a torn or empty line holds no id
    }
  }
  return ids;
}

export async function run({ argv, lines, out = console.log }) {
  const files = [];
  let dir = null;
  let write = false;
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === "--write") write = true;
    else if (argv[i] === "--dir") dir = argv[++i] ?? null;
    else files.push(argv[i]);
  }
  if (write && !dir) throw new Error("--write needs --dir <folder>: it never picks a place by itself");

  const target = dir ? join(dir, "eventos.jsonl") : null;
  const seen = target ? await idsIn(target) : new Set();
  const input = lines ?? linesOf(files);
  const all = [];
  for await (const l of input) all.push(l);
  const { opens, counts } = opensFromLog(all, { salt: randomBytes(16), seen });

  out(
    [
      `linhas lidas: ${counts.linhas}`,
      `aberturas de link pessoal (GET /processos?nome=, 200, navegador): ${counts.aberturas}`,
      `leads distintos: ${counts.leads}`,
      `de ${counts.de ?? "-"} ate ${counts.ate ?? "-"}`,
      `previews e robos deixados de fora: ${counts.previews}`,
      `ja gravadas antes: ${counts.jaGravadas}`,
      `a gravar: ${opens.length}`,
    ].join("\n"),
  );
  if (!write) {
    out("Nada foi gravado. Para gravar: acrescente --write --dir <pasta do eventos.jsonl>.");
    return counts;
  }
  if (opens.length) {
    await mkdir(dir, { recursive: true });
    await appendFile(target, opens.map((o) => `${JSON.stringify(o)}\n`).join(""), { mode: 0o640 });
  }
  out(`Gravadas ${opens.length} linhas em ${target}.`);
  return counts;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  run({ argv: process.argv.slice(2) }).catch((e) => {
    console.error(e.message);
    process.exit(1);
  });
}
