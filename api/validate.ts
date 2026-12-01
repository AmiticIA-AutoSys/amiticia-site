// Strict validation and normalisation of one /processos submission.
//
// The contract (what the page sends) is in CLAUDE.md, "API". Everything here is about not trusting
// the body: every string is length-checked, stripped of control and bidi characters, and nothing is
// ever interpreted as HTML (the e-mail is plain text).

export const MAX_FIELD = 500;
export const MAX_BODY_BYTES = 16 * 1024;
const MAX_PROCESSOS_RAW = 10;

export interface Processo {
  nome: string;
  vezes: string;
  pessoas: string;
  retrabalho: string;
  erro: string;
}

export interface Submission {
  nome: string;
  empresa: string;
  contato: string;
  processos: Processo[];
  observacao: string;
  ref: string;
}

export type Parsed =
  | { kind: "ok"; submission: Submission }
  | { kind: "honeypot" }
  | { kind: "invalid"; field: string };

// Bidi overrides and zero-width characters: invisible in a mail client, useful only to spoof.
const INVISIBLE = /[\u200B-\u200F\u202A-\u202E\u2060-\u2064\u2066-\u2069\uFEFF]/g;
const CONTROL = /\p{Cc}/gu;

/** One line: control characters and runs of whitespace become a single space. */
export function oneLine(s: string): string {
  return s.replace(INVISIBLE, "").replace(CONTROL, " ").replace(/\s+/g, " ").trim();
}

/** Free text: keeps line breaks (at most one blank line in a row), drops everything else unprintable. */
function multiLine(s: string): string {
  return s
    .replace(INVISIBLE, "")
    .replace(/\r\n?/g, "\n")
    .replace(/[^\S\n]+/g, " ")
    .replace(/(?!\n)\p{Cc}/gu, "")
    .replace(/ *\n */g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

type Read = { ok: true; value: string } | { ok: false };

function read(raw: unknown, normalise: (s: string) => string): Read {
  if (raw === undefined || raw === null) return { ok: true, value: "" };
  if (typeof raw !== "string" || raw.length > MAX_FIELD) return { ok: false };
  return { ok: true, value: normalise(raw) };
}

const EMAIL = /^[^\s@<>,;"']+@[^\s@<>,;"']+\.[^\s@<>,;"']{2,}$/;
const PHONE = /^\+?[\d\s().-]+$/;

export function isEmail(contato: string): boolean {
  return EMAIL.test(contato);
}

/** A WhatsApp number or an e-mail address; anything else is a typo the page should show. */
function isContato(contato: string): boolean {
  if (isEmail(contato)) return true;
  if (!PHONE.test(contato)) return false;
  const digits = contato.replace(/\D/g, "").length;
  return digits >= 8 && digits <= 15;
}

function isObject(v: unknown): v is Record<string, unknown> {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}

const PROCESSO_FIELDS = ["vezes", "pessoas", "retrabalho", "erro"] as const;

export function validate(body: unknown): Parsed {
  if (!isObject(body)) return { kind: "invalid", field: "body" };

  // The honeypot is a field a person never sees. A bot that fills it (or sends anything that is not
  // an empty string) is answered as if it had worked and nothing is sent.
  if (body.website !== undefined && body.website !== null && body.website !== "") {
    return { kind: "honeypot" };
  }

  const text = (key: "nome" | "empresa" | "contato" | "ref"): string | null => {
    const r = read(body[key], oneLine);
    return r.ok ? r.value : null;
  };

  const nome = text("nome");
  if (!nome) return { kind: "invalid", field: "nome" };
  const empresa = text("empresa");
  if (!empresa) return { kind: "invalid", field: "empresa" };
  const contato = text("contato");
  if (!contato || !isContato(contato)) return { kind: "invalid", field: "contato" };

  if (!Array.isArray(body.processos) || body.processos.length > MAX_PROCESSOS_RAW) {
    return { kind: "invalid", field: "processos" };
  }
  const processos: Processo[] = [];
  for (let i = 0; i < body.processos.length; i++) {
    const item: unknown = body.processos[i];
    if (!isObject(item)) return { kind: "invalid", field: `processos.${i}` };
    const n = read(item.nome, oneLine);
    if (!n.ok) return { kind: "invalid", field: `processos.${i}.nome` };
    const p: Processo = { nome: n.value, vezes: "", pessoas: "", retrabalho: "", erro: "" };
    for (const key of PROCESSO_FIELDS) {
      const r = read(item[key], oneLine);
      if (!r.ok) return { kind: "invalid", field: `processos.${i}.${key}` };
      p[key] = r.value;
    }
    const blank = !p.nome && PROCESSO_FIELDS.every((k) => !p[k]);
    if (blank) continue; // an untouched second block is not an error
    if (!p.nome) return { kind: "invalid", field: `processos.${i}.nome` };
    processos.push(p);
  }
  if (processos.length < 1 || processos.length > 2) return { kind: "invalid", field: "processos" };

  const obs = read(body.observacao, multiLine);
  if (!obs.ok) return { kind: "invalid", field: "observacao" };
  const ref = text("ref");
  if (ref === null) return { kind: "invalid", field: "ref" };

  return { kind: "ok", submission: { nome, empresa, contato, processos, observacao: obs.value, ref } };
}
