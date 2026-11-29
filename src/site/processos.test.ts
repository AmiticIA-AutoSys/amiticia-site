import { describe, expect, it } from "vitest";
import { brCopy } from "./copy/br";
import {
  CONTACT_EMAIL,
  emptyValues,
  fieldId,
  processesMailtoHref,
  processesMessage,
  processesText,
  processesWhatsappHref,
  sanitizeValues,
  type FormValues,
} from "./processos";

const form = brCopy.processos!.form;

const filled = (): FormValues => ({
  ...emptyValues(),
  "p1-nome": "orçamento de obra",
  "p1-casos": "120",
  "p1-pessoas": "3 pessoas, 40 min",
  "p1-volta": "1 em cada 10",
  "p1-erro": "R$ 4 mil",
  "p2-nome": "programação de entregas",
  "p2-casos": "300",
});

// Written out by hand: the text we receive is what the form page exists for.
const TEXT = [
  "Processo 1: orçamento de obra",
  "Vezes por mês: 120",
  "Pessoas e minutos: 3 pessoas, 40 min",
  "Voltam: 1 em cada 10",
  "Último erro: R$ 4 mil",
  "",
  "Processo 2: programação de entregas",
  "Vezes por mês: 300",
].join("\n");

describe("the text of the two processes", () => {
  it("writes one block per process, a line per answer, and a blank line between the blocks", () => {
    expect(processesText(filled(), form)).toBe(TEXT);
  });

  it("skips every empty field, and a process nobody filled in", () => {
    const values = { ...emptyValues(), "p2-nome": "programação de entregas", "p2-erro": "frete perdido" };
    expect(processesText(values, form)).toBe("Processo 2: programação de entregas\nÚltimo erro: frete perdido");
  });

  it("trims what was typed, and treats blanks as empty", () => {
    const values = { ...emptyValues(), "p1-nome": "  orçamento  ", "p1-casos": "   ", "p2-nome": " \t" };
    expect(processesText(values, form)).toBe("Processo 1: orçamento");
  });

  it("calls a process with numbers but no name '(sem nome)'", () => {
    const values = { ...emptyValues(), "p1-casos": "120" };
    expect(processesText(values, form)).toBe("Processo 1: (sem nome)\nVezes por mês: 120");
  });

  it("keeps a process that has only a name as a single line", () => {
    expect(processesText({ ...emptyValues(), "p1-nome": "orçamento" }, form)).toBe("Processo 1: orçamento");
  });

  it("is empty while nothing is typed", () => {
    expect(processesText(emptyValues(), form)).toBe("");
    expect(processesMessage(emptyValues(), form)).toBe("");
  });

  it("opens the message with the greeting, a blank line, then the text", () => {
    expect(processesMessage(filled(), form)).toBe(`Olá! Os processos para a nossa conversa:\n\n${TEXT}`);
  });

  it("names the partner who sent the visitor on a last line of its own, and only with something typed", () => {
    expect(processesMessage(filled(), form, "(indicação de Magno)")).toBe(
      `Olá! Os processos para a nossa conversa:\n\n${TEXT}\n\n(indicação de Magno)`,
    );
    expect(processesMessage(emptyValues(), form, "(indicação de Magno)")).toBe("");
  });
});

describe("the WhatsApp link", () => {
  const message = "Olá! Os processos para a nossa conversa:\n\nProcesso 1: Estoque & compras";

  it("pre-fills the message, percent-encoded, on the company's number", () => {
    expect(processesWhatsappHref("553198121645", message)).toBe(
      "https://wa.me/553198121645?text=Ol%C3%A1!%20Os%20processos%20para%20a%20nossa%20conversa%3A%0A%0AProcesso%201%3A%20Estoque%20%26%20compras",
    );
  });

  it("is the bare chat link while there is no message", () => {
    expect(processesWhatsappHref("553198121645", "")).toBe("https://wa.me/553198121645");
  });
});

describe("the e-mail link", () => {
  const message = "Olá! Os processos para a nossa conversa:\n\nProcesso 1: Estoque & compras";

  it("writes to the company's address, with the subject and the same body, percent-encoded", () => {
    expect(CONTACT_EMAIL).toBe("contato@amiticia.com.br");
    expect(processesMailtoHref(CONTACT_EMAIL, form.message.emailSubject, message)).toBe(
      "mailto:contato@amiticia.com.br?subject=Processos%20para%20a%20conversa&body=Ol%C3%A1!%20Os%20processos%20para%20a%20nossa%20conversa%3A%0D%0A%0D%0AProcesso%201%3A%20Estoque%20%26%20compras",
    );
  });

  it("decodes back to the WhatsApp text, line breaks being CRLF as RFC 6068 asks", () => {
    const body = new URL(processesMailtoHref(CONTACT_EMAIL, "x", processesMessage(filled(), form))).search
      .match(/body=(.*)$/)![1];
    expect(decodeURIComponent(body).replace(/\r\n/g, "\n")).toBe(processesMessage(filled(), form));
  });

  it("carries a '+' and an '&' as text, never as syntax", () => {
    const href = processesMailtoHref(CONTACT_EMAIL, "a & b", "1 + 1 & 2");
    expect(href).toBe("mailto:contato@amiticia.com.br?subject=a%20%26%20b&body=1%20%2B%201%20%26%202");
  });

  it("has a subject and no body while there is no message", () => {
    expect(processesMailtoHref(CONTACT_EMAIL, form.message.emailSubject, "")).toBe(
      "mailto:contato@amiticia.com.br?subject=Processos%20para%20a%20conversa",
    );
  });
});

describe("what comes back from the browser's storage", () => {
  it("keeps the saved text of the ten fields", () => {
    const saved = filled();
    expect(sanitizeValues(JSON.parse(JSON.stringify(saved)))).toEqual(saved);
  });

  it("drops unknown keys and anything that is not text, so a stale or edited store cannot break the form", () => {
    const values = sanitizeValues({ "p1-nome": "ok", "p1-casos": 120, "p3-nome": "x", __proto__: { "p2-nome": "y" } });
    expect(values).toEqual({ ...emptyValues(), "p1-nome": "ok" });
    expect(sanitizeValues(null)).toEqual(emptyValues());
    expect(sanitizeValues("texto")).toEqual(emptyValues());
  });

  it("names the inputs after the process and the field", () => {
    expect(fieldId(2, "erro")).toBe("p2-erro");
    expect(Object.keys(emptyValues())).toHaveLength(10);
  });
});
