/**
 * The "choose two processes" form, without a server: what the visitor typed becomes the text of a
 * WhatsApp message or of an e-mail, and the buttons are plain links. Pure functions, so a test holds
 * every character of what we receive.
 */
import type { ProcessFieldKey, ProcessosCopy } from "./copy/types";
import { whatsappHref } from "./whatsapp";

/** Where the e-mail button writes to. */
export const CONTACT_EMAIL = "contato@amiticia.com.br";

/** Where the form's answers are kept in the visitor's browser. */
export const STORAGE_KEY = "amiticia-processos";

export const PROCESS_COUNT = 2;
export const FIELD_KEYS: ProcessFieldKey[] = ["nome", "casos", "pessoas", "volta", "erro"];

/** The value of each field of each process, keyed as the inputs are: "p1-nome", "p2-erro". */
export type FormValues = Record<string, string>;

export const fieldId = (process: number, key: ProcessFieldKey): string => `p${process}-${key}`;

export const emptyValues = (): FormValues => {
  const values: FormValues = {};
  for (let n = 1; n <= PROCESS_COUNT; n++) for (const key of FIELD_KEYS) values[fieldId(n, key)] = "";
  return values;
};

/** Keeps only known fields holding text, so a stale or edited store never breaks the form. */
export const sanitizeValues = (raw: unknown): FormValues => {
  const values = emptyValues();
  if (raw && typeof raw === "object") {
    for (const id of Object.keys(values)) {
      const v = Object.prototype.hasOwnProperty.call(raw, id) ? (raw as Record<string, unknown>)[id] : undefined;
      if (typeof v === "string") values[id] = v;
    }
  }
  return values;
};

type FormCopy = ProcessosCopy["form"];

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
    const name = values[fieldId(n, "nome")]?.trim() ?? "";
    const lines: string[] = [];
    for (const field of copy.fields) {
      if (!field.messageLabel) continue;
      const value = values[fieldId(n, field.key)]?.trim() ?? "";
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
 * The message we receive: the greeting, then the text, then, for a visitor who came through a partner's
 * link (?ref=), the partner on a line of its own. Empty when nothing was typed.
 */
export const processesMessage = (values: FormValues, copy: FormCopy, referral: string | null = null): string => {
  const text = processesText(values, copy);
  if (!text) return "";
  const message = `${copy.message.greeting}\n\n${text}`;
  return referral ? `${message}\n\n${referral}` : message;
};

/** wa.me link to the market's number, the message pre-filled; no text while the form is empty. */
export const processesWhatsappHref = (number: string, message: string): string =>
  message ? whatsappHref(number, message) : `https://wa.me/${number}`;

/**
 * mailto: link with subject and body. Percent-encoded with %20 for spaces (a "+" would reach the mail
 * program as a plus sign) and CRLF line breaks, as RFC 6068 asks of a mailto body. No body while the form is empty.
 */
export const processesMailtoHref = (email: string, subject: string, message: string): string => {
  const query = [`subject=${encodeURIComponent(subject)}`];
  if (message) query.push(`body=${encodeURIComponent(message.replace(/\r?\n/g, "\r\n"))}`);
  return `mailto:${email}?${query.join("&")}`;
};
