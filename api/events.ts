// What the page tells us about a visit to /processos besides a submission: it was opened (`abriu`) or
// someone began to fill it (`comecou`). The link André sends carries ?nome= and ?empresa=, so an open
// says who is warm. Contract: CLAUDE.md, "API".

import { oneLine } from "./validate.ts";
import type { EventTipo } from "./store.ts";

export const EVENT_MAX_FIELD = 200;
export const MAX_EVENT_BODY_BYTES = 4 * 1024;

export interface EventInput {
  tipo: EventTipo;
  nome: string;
  empresa: string;
  ref: string;
}

export type ParsedEvent = { kind: "ok"; event: EventInput } | { kind: "invalid"; field: string };

const TIPOS: readonly string[] = ["abriu", "comecou"];

function isObject(v: unknown): v is Record<string, unknown> {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}

export function validateEvent(body: unknown): ParsedEvent {
  if (!isObject(body)) return { kind: "invalid", field: "body" };
  if (typeof body.tipo !== "string" || !TIPOS.includes(body.tipo)) return { kind: "invalid", field: "tipo" };

  const out = { nome: "", empresa: "", ref: "" };
  for (const key of ["nome", "empresa", "ref"] as const) {
    const raw = body[key];
    if (raw === undefined || raw === null) continue;
    if (typeof raw !== "string" || raw.length > EVENT_MAX_FIELD) return { kind: "invalid", field: key };
    out[key] = oneLine(raw);
  }
  return { kind: "ok", event: { tipo: body.tipo as EventTipo, ...out } };
}

/**
 * The browser's family and nothing finer: a version plus a device model would help to single a person out.
 * "bot" covers crawlers and scripted browsers, which the notification skips.
 */
export function uaFamily(ua: string | undefined): string {
  if (!ua) return "other";
  if (/bot|crawl|spider|slurp|headless|curl|wget|python|node-fetch|go-http|preview/i.test(ua)) return "bot";
  if (/whatsapp/i.test(ua)) return "WhatsApp";
  if (/edg(e|a|ios)?\//i.test(ua)) return "Edge";
  if (/firefox|fxios/i.test(ua)) return "Firefox";
  if (/chrome|chromium|crios/i.test(ua)) return "Chrome";
  if (/safari/i.test(ua)) return "Safari";
  return "other";
}

/** The same lead however it is typed: case, accents kept, runs of spaces collapsed. */
export function leadKey(nome: string, empresa: string): string {
  const norm = (s: string) => s.trim().replace(/\s+/g, " ").toLowerCase();
  return `${norm(nome)}\n${norm(empresa)}`;
}

const SUBJECT_MAX = 120;

export function eventMailSubject(e: EventInput): string {
  const subject = `Abriu o formulário: ${e.nome}${e.empresa ? ` (${e.empresa})` : ""}`;
  const chars = [...subject];
  return chars.length > SUBJECT_MAX ? `${chars.slice(0, SUBJECT_MAX - 1).join("")}…` : subject;
}

/** Plain text, like the submission mail: nothing the link carried is ever rendered as HTML. */
export function eventMailText(e: EventInput, meta: { id: string; at: Date }): string {
  const when = meta.at.toLocaleString("pt-BR", { timeZone: "America/Sao_Paulo" });
  const out = ["Alguém abriu o link pessoal da página /processos (amiticia.com.br).", "", `Nome: ${e.nome}`];
  if (e.empresa) out.push(`Empresa: ${e.empresa}`);
  if (e.ref) out.push(`Origem: ${e.ref}`);
  out.push("", `Abriu em ${when} (Brasília). Código ${meta.id}.`, "Este aviso sai uma vez por pessoa a cada 24 horas.");
  return out.join("\n");
}
