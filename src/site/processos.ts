/**
 * The "choose two processes" form: what the visitor typed becomes the JSON we post to /api/processos
 * and, only when the post fails, the text of a WhatsApp message. Pure functions (the one network call
 * takes its `fetch`), so a test holds every field of what we receive.
 */
import type { PersonFieldKey, ProcessFieldKey, ProcessosCopy } from "./copy/types";
import { cleanRef } from "./referral";
import { whatsappHref } from "./whatsapp";
import { WH_CODE } from "./wahub-link";

/** The address in the page's last line ("Dúvidas?"). */
export const CONTACT_EMAIL = "contato@amiticia.com.br";

/** Where the form's answers are kept in the visitor's browser until they are sent. */
export const STORAGE_KEY = "amiticia-processos";

/** Where the form posts, on the site's own domain. */
export const ENDPOINT = "/api/processos";

export const PROCESS_COUNT = 2;
/** The receiver refuses any single text longer than this (UTF-16 units, as an input's maxLength counts). */
export const MAX_FIELD = 500;
/** What `?nome=` and `?empresa=` may pre-fill: a name, not a paragraph. */
export const MAX_PREFILL = 80;
export const FIELD_KEYS: ProcessFieldKey[] = ["nome", "casos", "pessoas", "volta", "erro"];
export const PERSON_KEYS: PersonFieldKey[] = ["nome", "empresa"];

/** How the visitor wants to be answered. */
export type Channel = "whatsapp" | "email";
export const CHANNELS: Channel[] = ["whatsapp", "email"];

/**
 * The value of each field, keyed as the inputs are: "nome", "empresa", "observacao", "p1-nome", "p2-erro";
 * the contact is three keys: "canal" (the channel), "whatsapp" (as masked) and "email", so switching
 * channel loses nothing. The one contact input has the id "contato".
 */
export type FormValues = Record<string, string>;

export const fieldId = (process: number, key: ProcessFieldKey): string => `p${process}-${key}`;

export const emptyValues = (): FormValues => {
  const values: FormValues = { nome: "", empresa: "", canal: "whatsapp", whatsapp: "", email: "", observacao: "" };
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
  if (!CHANNELS.includes(values["canal"] as Channel)) values["canal"] = "whatsapp";
  return values;
};

/**
 * What a link may pre-fill: `?nome=` and `?empresa=`, each trimmed, stripped of control characters and cut to
 * 80 characters. Plain text only (the form shows it in an input; nothing reads it as markup).
 */
export const prefillFromSearch = (search: string): Partial<Record<"nome" | "empresa", string>> => {
  const params = new URLSearchParams(search);
  const found: Partial<Record<"nome" | "empresa", string>> = {};
  for (const key of PERSON_KEYS) {
    const value = (params.get(key) ?? "").replace(/\p{Cc}/gu, " ").trim().slice(0, MAX_PREFILL).trim();
    if (value) found[key] = value;
  }
  return found;
};

/**
 * What the form starts with: empty, plus what the link pre-fills, plus what the visitor had typed: a saved
 * text wins over the link's, field by field, and the saved channel wins.
 */
export const initialValues = (search: string, stored: unknown): FormValues => {
  const values = { ...emptyValues(), ...prefillFromSearch(search) };
  if (stored === null || stored === undefined) return values;
  const draft = sanitizeValues(stored);
  for (const id of Object.keys(values)) {
    if (draft[id] !== "" || id === "canal") values[id] = draft[id];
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
    contato: contactToSend(values),
    processos,
    observacao: text(values, "observacao"),
    ref,
    website,
  };
};

/* ---------- The contact: WhatsApp or e-mail ---------- */

/** The channel the visitor picked. */
export const channelOf = (values: FormValues): Channel => (values["canal"] === "email" ? "email" : "whatsapp");

/**
 * The digits of a Brazilian number as typed: whatever the visitor or the browser's autofill wrote, with a
 * leading country code 55 dropped when the number is too long to be without it.
 */
export const whatsappDigits = (input: string): string => {
  const digits = input.replace(/\D/g, "");
  return digits.length > 11 && digits.startsWith("55") ? digits.slice(2, 13) : digits.slice(0, 11);
};

/** The live mask: "(31) 99999-9999" for 11 digits, "(31) 9999-9999" for 10, shorter while typing, "" when empty. */
export const maskWhatsapp = (input: string): string => {
  const digits = whatsappDigits(input);
  if (!digits) return "";
  const area = digits.slice(0, 2);
  const rest = digits.slice(2);
  if (digits.length <= 2) return `(${area}`;
  const cut = digits.length === 11 ? 5 : 4;
  return `(${area}) ${rest.slice(0, cut)}${rest.length > cut ? `-${rest.slice(cut)}` : ""}`;
};

/** Ten digits (a landline) or eleven (a mobile), area code included. */
export const isWhatsapp = (input: string): boolean => {
  const length = whatsappDigits(input).length;
  return length === 10 || length === 11;
};

// The shape the receiver accepts, so an address it would turn down is caught here, kindly.
const EMAIL = /^[^\s@<>,;"']+@[^\s@<>,;"']+\.[^\s@<>,;"']{2,}$/;
export const isEmail = (input: string): boolean => EMAIL.test(input.trim());

/** What we post as `contato`: the digits with 55 in front, or the e-mail address. */
export const contactToSend = (values: FormValues): string => {
  if (channelOf(values) === "email") return text(values, "email");
  const digits = whatsappDigits(values["whatsapp"] ?? "");
  return digits ? `55${digits}` : "";
};

/** The contact as the visitor sees it (the number masked), for the WhatsApp fallback's text. */
export const contactShown = (values: FormValues): string =>
  channelOf(values) === "email" ? text(values, "email") : maskWhatsapp(values["whatsapp"] ?? "");

/* ---------- What is checked before it is sent ---------- */

/** Which message of `copy.errors` stands under a field. */
export type ErrorKey = "nome" | "empresa" | "whatsapp" | "email" | "process" | "observacao" | "field";
/** The inputs marked wrong: the input's id, and the message it gets. */
export type FieldErrors = Record<string, ErrorKey>;

/**
 * What stops a send, by input id: the first process's name (and the second's once anything else of it is
 * filled), the visitor's name, company and contact. Empty when the form can go.
 */
export const validate = (values: FormValues): FieldErrors => {
  const errors: FieldErrors = {};
  if (!text(values, fieldId(1, "nome"))) errors[fieldId(1, "nome")] = "process";
  if (!text(values, fieldId(2, "nome")) && hasAnswers(values, 2)) errors[fieldId(2, "nome")] = "process";
  if (!text(values, "nome")) errors["nome"] = "nome";
  if (!text(values, "empresa")) errors["empresa"] = "empresa";
  if (channelOf(values) === "email" ? !isEmail(values["email"] ?? "") : !isWhatsapp(values["whatsapp"] ?? "")) {
    errors["contato"] = channelOf(values);
  }
  return errors;
};

/** The first input with an error, in the order the page shows them. */
export const firstInvalid = (errors: Record<string, unknown>): string | undefined =>
  [fieldId(1, "nome"), fieldId(2, "nome"), "nome", "empresa", "contato"].find((id) => id in errors);

/* ---------- Sending ---------- */

export type SendResult =
  | { kind: "ok" }
  /** 400: `field` is the input the receiver named, or null when it named none we have. */
  | { kind: "invalid"; field: string | null; reason: "400" }
  | { kind: "tooMany"; reason: "429" }
  /** 502, any other status, no network, a page that is not the receiver, or no answer in time. */
  | { kind: "unavailable"; reason: string };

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
export const errorKeyFor = (id: string, channel: Channel = "whatsapp"): ErrorKey =>
  id === "contato"
    ? channel
    : id === "nome" || id === "empresa" || id === "observacao"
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
    if (res.status === 429) return { kind: "tooMany", reason: "429" };
    const body: unknown = await res.json().catch(() => null);
    if (res.status === 400) {
      const error = (body as { error?: unknown } | null)?.error;
      // "body" (unreadable JSON, wrong content type, too big) and "ref" are not something the visitor typed.
      if (error === "body" || error === "ref") return { kind: "unavailable", reason: "400" };
      return { kind: "invalid", field: invalidFieldFor(error), reason: "400" };
    }
    if (res.status === 200 && (body as { ok?: unknown } | null)?.ok === true) return { kind: "ok" };
    return { kind: "unavailable", reason: String(res.status) };
  } catch {
    return { kind: "unavailable", reason: "network" };
  } finally {
    clearTimeout(timer);
  }
};

/* ---------- Who opened the link, who began ---------- */

/** Where the page reports a visit, beside the form's own endpoint. */
export const EVENT_ENDPOINT = "/api/processos/evento";

/** `abriu`: the page was opened. `comecou`: the first field was edited. */
export type EventTipo = "abriu" | "comecou";

/** What the receiver gets: the kind and what the personal link carries, never what was typed in the form. */
export interface EventPayload {
  tipo: EventTipo;
  nome: string;
  empresa: string;
  ref: string;
  /** The link's `?utm_medium=` (whatsapp, email, manual): how it was sent. */
  canal: string;
  /** WaHub's tracked-link code (`?wh=`, 8 letters and digits): who it was sent to. */
  wh: string;
}

/** The link's `?nome=` and `?empresa=` as the form pre-fills them, its `?ref=` as the form posts it, and how it was sent. */
export const buildEvent = (tipo: EventTipo, search: string): EventPayload => {
  const { nome = "", empresa = "" } = prefillFromSearch(search);
  const params = new URLSearchParams(search);
  const wh = params.get("wh") ?? "";
  return {
    tipo,
    nome,
    empresa,
    ref: cleanRef(params.get("ref")),
    canal: (params.get("utm_medium") ?? "").toLowerCase().replace(/[^a-z0-9_-]/g, "").slice(0, 24),
    wh: WH_CODE.test(wh) ? wh : "",
  };
};

export interface EventTransport {
  /** `navigator.sendBeacon`; null for a browser without one. Unset: the browser's own. */
  beacon?: ((url: string, data: Blob) => boolean) | null;
  fetchImpl?: typeof fetch;
}

/**
 * Reports a visit without ever getting in the way: `sendBeacon` first (it survives the page closing), a
 * keepalive `fetch` when the browser has none or refuses the data. No cookie, no storage, no answer
 * read, and any failure is swallowed: the form never knows whether the report arrived.
 */
export const sendEvent = (payload: EventPayload, transport: EventTransport = {}): void => {
  try {
    const json = JSON.stringify(payload);
    const beacon =
      transport.beacon === undefined
        ? typeof navigator !== "undefined" && typeof navigator.sendBeacon === "function"
          ? navigator.sendBeacon.bind(navigator)
          : null
        : transport.beacon;
    if (beacon) {
      try {
        if (beacon(EVENT_ENDPOINT, new Blob([json], { type: "application/json" }))) return;
      } catch {
        // Blocked or refused: the fetch below is the second try.
      }
    }
    const doFetch = transport.fetchImpl ?? fetch;
    void Promise.resolve(
      doFetch(EVENT_ENDPOINT, { method: "POST", headers: { "Content-Type": "application/json" }, body: json, keepalive: true }),
    ).catch(() => {});
  } catch {
    // Nothing to do: reporting a visit is never worth a visible error.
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
  const who = [
    { label: copy.message.name, value: text(values, "nome") },
    { label: copy.message.company, value: text(values, "empresa") },
    { label: copy.message.contact, value: contactShown(values) },
  ]
    .filter((line) => line.value)
    .map((line) => `${line.label}: ${line.value}`);
  if (who.length) blocks.push(who.join("\n"));
  if (referral) blocks.push(referral);
  return blocks.join("\n\n");
};

/** wa.me link to the market's number, the message pre-filled; no text while the form is empty. */
export const processesWhatsappHref = (number: string, message: string): string =>
  message ? whatsappHref(number, message) : `https://wa.me/${number}`;
