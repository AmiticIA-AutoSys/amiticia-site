import { describe, expect, it } from "vitest";
import { mailSubject, mailText, replyTo, whatsappLink } from "./format.ts";
import type { Submission } from "./validate.ts";

const sub = (over: Partial<Submission> = {}): Submission => ({
  nome: "Maria Souza",
  empresa: "Construtora Alfa",
  contato: "(31) 98765-4321",
  processos: [
    { nome: "orçamento de obra", vezes: "120", pessoas: "3 pessoas, 40 min", retrabalho: "1 em 10", erro: "R$ 4 mil" },
    { nome: "entregas", vezes: "", pessoas: "", retrabalho: "", erro: "" },
  ],
  observacao: "Prefiro de manhã.",
  ref: "bni",
  ...over,
});
const meta = { id: "abc-123", at: new Date("2026-11-30T17:05:00Z") };

describe("mailSubject", () => {
  it("is Processos: <empresa>", () => {
    expect(mailSubject(sub())).toBe("Processos: Construtora Alfa");
  });
  it("stays short for a very long company name", () => {
    const s = mailSubject(sub({ empresa: "A".repeat(500) }));
    expect([...s]).toHaveLength(120);
    expect(s.endsWith("…")).toBe(true);
  });
});

describe("mailText", () => {
  const text = mailText(sub(), meta);

  it("carries every field", () => {
    for (const piece of [
      "Nome: Maria Souza",
      "Empresa: Construtora Alfa",
      "Contato: (31) 98765-4321",
      "Origem: bni",
      "Processo 1: orçamento de obra",
      "Vezes por mês: 120",
      "Pessoas e minutos por vez: 3 pessoas, 40 min",
      "Quantos voltam (retrabalho): 1 em 10",
      "Custo do último erro: R$ 4 mil",
      "Processo 2: entregas",
      "Observação:\nPrefiro de manhã.",
      "Código abc-123",
    ]) {
      expect(text).toContain(piece);
    }
  });

  it("marks empty answers and skips empty optional parts", () => {
    expect(text).toContain("Vezes por mês: (em branco)");
    const bare = mailText(sub({ observacao: "", ref: "" }), meta);
    expect(bare).not.toContain("Observação");
    expect(bare).not.toContain("Origem");
  });

  it("gives the Brasília time", () => {
    expect(text).toMatch(/Recebido em 30\/11\/2026,? 14:05/);
  });

  it("puts a WhatsApp link for a phone contact", () => {
    expect(text).toContain("Abrir no WhatsApp: https://wa.me/5531987654321");
  });

  it("does not turn anything into HTML", () => {
    const t = mailText(sub({ empresa: "<img src=x onerror=alert(1)>" }), meta);
    expect(t).toContain("Empresa: <img src=x onerror=alert(1)>");
    expect(t).not.toMatch(/<html|<body|<br/i);
  });
});

describe("contact helpers", () => {
  it.each([
    ["31987654321", "https://wa.me/5531987654321"],
    ["(31) 3333-4444", "https://wa.me/553133334444"],
    ["+55 31 98765-4321", "https://wa.me/5531987654321"],
    ["+39 333 123 4567", "https://wa.me/393331234567"],
    ["5531987654321", "https://wa.me/5531987654321"],
    ["12345678", null],
    ["ana@empresa.com.br", null],
  ])("whatsappLink(%j)", (contato, expected) => {
    expect(whatsappLink(contato)).toBe(expected);
  });

  it("replies to an e-mail contact only", () => {
    expect(replyTo(sub({ contato: "ana@empresa.com.br" }))).toBe("ana@empresa.com.br");
    expect(replyTo(sub())).toBeUndefined();
  });
});
