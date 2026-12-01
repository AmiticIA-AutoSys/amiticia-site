// What the page tells us about a visit to /processos besides a submission: it was opened (`abriu`) or
// someone began to fill it (`comecou`). The link André sends carries ?nome= and ?empresa=, so an open
// says who is warm. Contract: CLAUDE.md, "API".

import { oneLine } from "./validate.ts";
import type { HitClass } from "./store.ts";

/** What the page sends: `abriu` (opened) or `comecou` (started). Stored as WaHub's `opened` / `started`. */
export type EventTipo = "abriu" | "comecou";

export const EVENT_MAX_FIELD = 200;
export const MAX_EVENT_BODY_BYTES = 4 * 1024;

export interface EventInput {
  tipo: EventTipo;
  nome: string;
  empresa: string;
  ref: string;
  /** The link's `?utm_medium=` (whatsapp, email, manual), lowercased to [a-z0-9_-]; "" when none. */
  canal: string;
  /** WaHub's tracked-link code (`?wh=`, 8 base62 characters); "" when absent or malformed. */
  wh: string;
}

export type ParsedEvent = { kind: "ok"; event: EventInput } | { kind: "invalid"; field: string };

const TIPOS: readonly string[] = ["abriu", "comecou"];
const CANAL_MAX = 24;
const WH_CODE = /^[0-9A-Za-z]{8}$/;

function isObject(v: unknown): v is Record<string, unknown> {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}

export function validateEvent(body: unknown): ParsedEvent {
  if (!isObject(body)) return { kind: "invalid", field: "body" };
  if (typeof body.tipo !== "string" || !TIPOS.includes(body.tipo)) return { kind: "invalid", field: "tipo" };

  const out = { nome: "", empresa: "", ref: "", canal: "", wh: "" };
  for (const key of ["nome", "empresa", "ref", "canal", "wh"] as const) {
    const raw = body[key];
    if (raw === undefined || raw === null) continue;
    if (typeof raw !== "string" || raw.length > EVENT_MAX_FIELD) return { kind: "invalid", field: key };
    out[key] = oneLine(raw);
  }
  out.canal = cleanChannel(out.canal);
  out.wh = cleanLinkCode(out.wh);
  return { kind: "ok", event: { tipo: body.tipo as EventTipo, ...out } };
}

// Both come from the address bar: a bad one is dropped, never a reason to lose the open.
/** `?utm_medium=` as stored: lowercased, [a-z0-9_-] only, 24 characters at most. */
export function cleanChannel(raw: string | null | undefined): string {
  return (raw ?? "").toLowerCase().replace(/[^a-z0-9_-]/g, "").slice(0, CANAL_MAX);
}

/** `?wh=` as stored: WaHub's 8-character code, or "" for anything else. */
export function cleanLinkCode(raw: string | null | undefined): string {
  return WH_CODE.test(raw ?? "") ? (raw as string) : "";
}

/**
 * The browser's family and nothing finer: a version plus a device model would help to single a person out.
 * "bot" covers crawlers and scripted browsers, which the notification skips.
 */
export function uaFamily(ua: string | undefined): string {
  if (!ua) return "other";
  if (/whatsapp/i.test(ua)) return "WhatsApp";
  if (/facebookexternalhit|facebot/i.test(ua)) return "Facebook";
  if (BOT.test(ua)) return "bot";
  if (/edg(e|a|ios)?\//i.test(ua)) return "Edge";
  if (/firefox|fxios/i.test(ua)) return "Firefox";
  if (/chrome|chromium|crios/i.test(ua)) return "Chrome";
  if (/safari/i.test(ua)) return "Safari";
  return "other";
}

/** Messengers and mail readers building a link's card: the link was delivered, nobody opened it yet. */
const PREVIEW =
  /whatsapp|facebookexternalhit|facebot|telegrambot|slackbot|twitterbot|linkedinbot|discordbot|skypeuripreview|googleimageproxy|google-pagerenderer|google-safety|iframely|embedly|redditbot|pinterest/i;
/** Crawlers, mail scanners, scripts and headless browsers. */
const BOT =
  /bot|crawl|spider|slurp|headless|curl|wget|python|node-fetch|go-http|axios|okhttp|java\/|libwww|scrapy|httpclient|preview|microsoft office|ms-office|barracuda|proofpoint|mimecast|semrush|ahrefs/i;

/**
 * Whether a hit is a person (`human`), a link preview (`preview`) or anything else automated (`bot`), as
 * WaHub classifies its tracked-link hits (#1133). Only a person's open earns the notification.
 */
export function hitClass(ua: string | undefined, method = "GET"): HitClass {
  if (method.toUpperCase() === "HEAD" || !ua) return "bot";
  if (PREVIEW.test(ua)) return "preview";
  if (BOT.test(ua)) return "bot";
  return "human";
}

/** The same lead however it is typed: case, accents kept, runs of spaces collapsed. */
export function leadKey(nome: string, empresa: string): string {
  const norm = (s: string) => s.trim().replace(/\s+/g, " ").toLowerCase();
  return `${norm(nome)}\n${norm(empresa)}`;
}

const SUBJECT_MAX = 120;

export function eventMailSubject(e: Pick<EventInput, "nome" | "empresa">): string {
  const subject = `Abriu o formulário: ${e.nome}${e.empresa ? ` (${e.empresa})` : ""}`;
  const chars = [...subject];
  return chars.length > SUBJECT_MAX ? `${chars.slice(0, SUBJECT_MAX - 1).join("")}…` : subject;
}

/** Plain text, like the submission mail: nothing the link carried is ever rendered as HTML. */
export function eventMailText(e: Pick<EventInput, "nome" | "empresa" | "ref">, meta: { id: string; at: Date }): string {
  const when = meta.at.toLocaleString("pt-BR", { timeZone: "America/Sao_Paulo" });
  const out = ["Alguém abriu o link pessoal da página /processos (amiticia.com.br).", "", `Nome: ${e.nome}`];
  if (e.empresa) out.push(`Empresa: ${e.empresa}`);
  if (e.ref) out.push(`Origem: ${e.ref}`);
  out.push("", `Abriu em ${when} (Brasília). Código ${meta.id}.`, "Este aviso sai uma vez por pessoa a cada 24 horas.");
  return out.join("\n");
}
