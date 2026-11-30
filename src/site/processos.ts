/**
 * The "choose two processes" form: what the visitor typed becomes the JSON we post to /api/processos
 * and, only when the post fails, the text of a WhatsApp message. Pure functions (the one network call
 * takes its `fetch`), so a test holds every field of what we receive.
 */
import type { PersonFieldKey, ProcessFieldKey, ProcessosCopy } from "./copy/types";
import { whatsappHref } from "./whatsapp";

/** The address in the page's last line ("Dúvidas?"). */
export const CONTACT_EMAIL = "contato@amiticia.com.br";

/** Where the form's answers are kept in the visitor's browser until they are sent. */
export const STORAGE_KEY = "amiticia-processos";

/** Where the form posts, on the site's own domain. */
export const ENDPOINT = "/api/processos";

export const PROCESS_COUNT = 2;
/** The receiver refuses any single text longer than this (UTF-16 units, as an input's maxLength counts). */
export const MAX_FIELD = 500;
export const FIELD_KEYS: ProcessFieldKey[] = ["nome", "casos", "pessoas", "volta", "erro"];
export const PERSON_KEYS: PersonFieldKey[] = ["nome", "empresa", "contato"];

/** The value of each field, keyed as the inputs are: "nome", "empresa", "contato", "observacao", "p1-nome", "p2-erro". */
export type FormValues = Record<string, string>;

export const fieldId = (process: number, key: ProcessFieldKey): string => `p${process}-${key}`;

export const emptyValues = (): FormValues => {
  const values: FormValues = { nome: "", empresa: "", contato: "", observacao: "" };
  for (let n = 1; n <= PROCESS_COUNT; n++) for (const key of FIELD_KEYS) values[fieldId(n, key)] = "";
  return values;
};

/** Keeps only known fields holding text, so a stale or edited store never breaks the form. */
export const sanitizeValues = (raw: unknown): FormValues => {
  const values = emptyValues();
  if (raw && typeof raw === "object") {
    for (const id of Object.keys(values)) {
      const v = Object.prototype.hasOwnProperty.call(raw, id) ? (raw as Record<string, unknown>)[id] : undefined;
      if (typeof v === "string") values[id] = v.slice(0, MAX_FIELD);
    }
  }
  return values;
};

type FormCopy = ProcessosCopy["form"];

const text = (values: FormValues, id: string): string => values[id]?.trim() ?? "";

/* ---------- What we post ---------- */

export interface ProcessPayload {
  nome: string;
  vezes: string;
  pessoas: string;
  retrabalho: string;
  erro: string;
}

export interface ProcessosPayload {
  nome: string;
  empresa: string;
  contato: string;
  processos: ProcessPayload[];
  observacao: string;
  /** The partner of `?ref=`, as the address bar had it (a-z, 0-9, hyphen); "" without one. */
  ref: string;
  /** The honeypot: people never see it, so it is "" unless a robot filled it. */
  website: string;
}

/** The form's keys are the names it saved under; the receiver's are these. */
const payloadKey: Record<ProcessFieldKey, keyof ProcessPayload> = {
  nome: "nome",
  casos: "vezes",
  pessoas: "pessoas",
  volta: "retrabalho",
  erro: "erro",
};

/** A process nobody wrote anything in is left out; the second one is optional. */
const hasAnswers = (values: FormValues, n: number): boolean => FIELD_KEYS.some((key) => text(values, fieldId(n, key)));

/** The JSON body: every text trimmed, the processes the visitor touched in order. */
export const buildPayload = (values: FormValues, ref = "", website = ""): ProcessosPayload => {
  const processos: ProcessPayload[] = [];
  for (let n = 1; n <= PROCESS_COUNT; n++) {
    if (!hasAnswers(values, n)) continue;
    const process = { nome: "", vezes: "", pessoas: "", retrabalho: "", erro: "" };
    for (const key of FIELD_KEYS) process[payloadKey[key]] = text(values, fieldId(n, key));
    processos.push(process);
  }
  return {
    nome: text(values, "nome"),
    empresa: text(values, "empresa"),
    contato: text(values, "contato"),
    processos,
    observacao: text(values, "observacao"),
    ref,
    website,
  };
};

/* ---------- What is checked before it is sent ---------- */

/** Which message of `copy.errors` stands under a field. */
export type ErrorKey = "nome" | "empresa" | "contato" | "process" | "observacao" | "field";
/** The inputs marked wrong: the input's id, and the message it gets. */
export type FieldErrors = Record<string, ErrorKey>;

// The same two shapes the receiver accepts, so a contact it would refuse is caught here, kindly.
const EMAIL = /^[^\s@<>,;"']+@[^\s@<>,;"']+\.[^\s@<>,;"']{2,}$/;
const PHONE = /^\+?[\d\s().-]+$/;

/** An e-mail, or a phone number (digits, spaces, "+", brackets, dots, hyphens) with 8 to 15 digits. */
export const looksLikeContact = (contact: string): boolean => {
  if (EMAIL.test(contact)) return true;
  if (!PHONE.test(contact)) return false;
  const digits = contact.replace(/\D/g, "").length;
  return digits >= 8 && digits <= 15;
};

/**
 * What stops a send, by input id: the visitor's name, company and contact, the first process's name,
 * and the second process's name once anything else of it is filled. Empty when the form can go.
 */
export const validate = (values: FormValues): FieldErrors => {
  const errors: FieldErrors = {};
  if (!text(values, "nome")) errors["nome"] = "nome";
  if (!text(values, "empresa")) errors["empresa"] = "empresa";
  if (!looksLikeContact(text(values, "contato"))) errors["contato"] = "contato";
  if (!text(values, fieldId(1, "nome"))) errors[fieldId(1, "nome")] = "process";
  if (!text(values, fieldId(2, "nome")) && hasAnswers(values, 2)) errors[fieldId(2, "nome")] = "process";
  return errors;
};

/** The first input with an error, in the order the page shows them. */
export const firstInvalid = (errors: Record<string, unknown>): string | undefined =>
  ["nome", "empresa", "contato", fieldId(1, "nome"), fieldId(2, "nome")].find((id) => id in errors);

/* ---------- Sending ---------- */

export type SendResult =
  | { kind: "ok" }
  /** 400: `field` is the input the receiver named, or null when it named none we have. */
  | { kind: "invalid"; field: string | null }
  | { kind: "tooMany" }
  /** 502, any other status, no network, a page that is not the receiver, or no answer in time. */
  | { kind: "unavailable" };

const receiverField: Record<string, ProcessFieldKey> = {
  nome: "nome",
  vezes: "casos",
  pessoas: "pessoas",
  retrabalho: "volta",
  erro: "erro",
};

/**
 * The input a 400 names. The receiver answers `{ok:false, error:"<field>"}`; the field is a top-level
 * name ("contato") or a process's by position ("processos.1.nome", "processos.0.vezes") or the list itself
 * ("processos": the first process has no name). Anything else, "body" and "ref" included, names no input.
 */
export const invalidFieldFor = (error: unknown): string | null => {
  if (typeof error !== "string") return null;
  const name = error.trim().toLowerCase();
  if (name === "nome" || name === "empresa" || name === "contato" || name === "observacao") return name;
  if (!name.startsWith("processo")) return null;
  const index = Number(/\d+/.exec(name)?.[0] ?? 0);
  const n = Math.min(Math.max(Math.floor(index) + 1, 1), PROCESS_COUNT);
  const sub = /(nome|vezes|pessoas|retrabalho|erro)[^a-z]*$/.exec(name)?.[1] ?? "nome";
  return fieldId(n, receiverField[sub]);
};

/** The message a field the receiver rejected gets: its own where we have one, "Confira este campo." for a number. */
export const errorKeyFor = (id: string): ErrorKey =>
  id === "nome" || id === "empresa" || id === "contato" || id === "observacao"
    ? id
    : id.endsWith("-nome")
      ? "process"
      : "field";

const TIMEOUT_MS = 20_000;

/**
 * POST the payload. Only a 200 with `{"ok":true}` counts as sent: a 200 that is anything else (a page
 * served in the receiver's place) is a failure, never a false confirmation.
 */
export const sendProcessos = async (
  payload: ProcessosPayload,
  fetchImpl: typeof fetch = fetch,
  timeoutMs = TIMEOUT_MS,
): Promise<SendResult> => {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetchImpl(ENDPOINT, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
      signal: controller.signal,
    });
    if (res.status === 429) return { kind: "tooMany" };
    const body: unknown = await res.json().catch(() => null);
    if (res.status === 400) {
      const error = (body as { error?: unknown } | null)?.error;
      // "body" (unreadable JSON, wrong content type, too big) and "ref" are not something the visitor typed.
      if (error === "body" || error === "ref") return { kind: "unavailable" };
      return { kind: "invalid", field: invalidFieldFor(error) };
    }
    if (res.status === 200 && (body as { ok?: unknown } | null)?.ok === true) return { kind: "ok" };
    return { kind: "unavailable" };
  } catch {
    return { kind: "unavailable" };
  } finally {
    clearTimeout(timer);
  }
};

/* ---------- The WhatsApp fallback ---------- */

/**
 * One block per process the visitor named or described, a blank line between blocks:
 *   Processo 1: orçamento de obra
 *   Vezes por mês: 120
 * Empty fields are left out; a process with numbers but no name is called "(sem nome)". Empty when
 * nothing was typed.
 */
export const processesText = (values: FormValues, copy: FormCopy): string => {
  const blocks: string[] = [];
  for (let n = 1; n <= PROCESS_COUNT; n++) {
    const name = text(values, fieldId(n, "nome"));
    const lines: string[] = [];
    for (const field of copy.fields) {
      if (!field.messageLabel) continue;
      const value = text(values, fieldId(n, field.key));
      if (value) lines.push(`${field.messageLabel}: ${value}`);
    }
    if (name || lines.length) {
      const title = `${copy.message.process.replace("{n}", String(n))}: ${name || copy.message.noName}`;
      blocks.push(lines.length ? `${title}\n${lines.join("\n")}` : title);
    }
  }
  return blocks.join("\n\n");
};

/**
 * The message we receive when the post failed: the greeting, the processes, "Algo mais", who wrote
 * (name, company, contact) and, for a visitor who came through a partner's link (?ref=), the partner on
 * a line of its own. Every part but the greeting and the processes is left out while empty, and the whole
 * message is empty when no process was typed.
 */
export const processesMessage = (values: FormValues, copy: FormCopy, referral: string | null = null): string => {
  const processes = processesText(values, copy);
  if (!processes) return "";
  const blocks = [copy.message.greeting, processes];
  const more = text(values, "observacao");
  if (more) blocks.push(`${copy.message.more}: ${more}`);
  const who = copy.people
    .map((field) => ({ label: field.messageLabel, value: text(values, field.key) }))
    .filter((line) => line.value)
    .map((line) => `${line.label}: ${line.value}`);
  if (who.length) blocks.push(who.join("\n"));
  if (referral) blocks.push(referral);
  return blocks.join("\n\n");
};

/** wa.me link to the market's number, the message pre-filled; no text while the form is empty. */
export const processesWhatsappHref = (number: string, message: string): string =>
  message ? whatsappHref(number, message) : `https://wa.me/${number}`;
