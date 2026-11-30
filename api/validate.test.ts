import { describe, expect, it } from "vitest";
import { MAX_FIELD, validate } from "./validate.ts";
import type { Parsed } from "./validate.ts";

const valid = () => ({
  nome: "Maria Souza",
  empresa: "Construtora Alfa",
  contato: "(31) 98765-4321",
  processos: [{ nome: "orçamento de obra", vezes: "120", pessoas: "3 pessoas, 40 min", retrabalho: "1 em 10", erro: "R$ 4 mil" }],
  observacao: "Prefiro de manhã.",
  ref: "bni",
  website: "",
});

const invalid = (body: unknown): string => {
  const r: Parsed = validate(body);
  if (r.kind !== "invalid") throw new Error(`expected invalid, got ${r.kind}`);
  return r.field;
};

describe("validate", () => {
  it("accepts a complete submission", () => {
    const r = validate(valid());
    expect(r.kind).toBe("ok");
    if (r.kind === "ok") {
      expect(r.submission.processos[0].erro).toBe("R$ 4 mil");
      expect(r.submission.ref).toBe("bni");
    }
  });

  it("accepts the minimum: names, a contact and one process name", () => {
    const r = validate({ nome: "A", empresa: "B", contato: "a@b.com", processos: [{ nome: "x" }] });
    expect(r.kind).toBe("ok");
    if (r.kind === "ok") {
      expect(r.submission.processos[0]).toEqual({ nome: "x", vezes: "", pessoas: "", retrabalho: "", erro: "" });
      expect(r.submission.observacao).toBe("");
    }
  });

  it.each(["nome", "empresa", "contato"] as const)("rejects a missing or blank %s", (field) => {
    const gone: Record<string, unknown> = valid();
    delete gone[field];
    expect(invalid(gone)).toBe(field);
    expect(invalid({ ...valid(), [field]: "   " })).toBe(field);
  });

  it("rejects non-object bodies", () => {
    for (const body of [null, "x", 42, [], [valid()]]) expect(invalid(body)).toBe("body");
  });

  it.each([
    ["31987654321", true],
    ["+55 31 98765-4321", true],
    ["(31) 3333-4444", true],
    ["+39 333 123 4567", true],
    ["ana@empresa.com.br", true],
    ["ana@empresa", false],
    ["ana@@empresa.com", false],
    ["ana@a.com, bob@b.com", false],
    ["<ana@empresa.com>", false],
    ["12345", false],
    ["1234567890123456789", false],
    ["ligue para mim", false],
  ])("contato %j is %s", (contato, ok) => {
    expect(validate({ ...valid(), contato }).kind).toBe(ok ? "ok" : "invalid");
  });

  describe("processos", () => {
    it("needs one or two", () => {
      expect(invalid({ ...valid(), processos: [] })).toBe("processos");
      expect(invalid({ ...valid(), processos: undefined })).toBe("processos");
      expect(invalid({ ...valid(), processos: "x" })).toBe("processos");
      const three = [{ nome: "a" }, { nome: "b" }, { nome: "c" }];
      expect(invalid({ ...valid(), processos: three })).toBe("processos");
    });

    it("names the offending item and field", () => {
      expect(invalid({ ...valid(), processos: [{ vezes: "3" }] })).toBe("processos.0.nome");
      expect(invalid({ ...valid(), processos: [{ nome: "a" }, { nome: "", erro: "caro" }] })).toBe("processos.1.nome");
      expect(invalid({ ...valid(), processos: [{ nome: "a", erro: 7 }] })).toBe("processos.0.erro");
      expect(invalid({ ...valid(), processos: ["texto"] })).toBe("processos.0");
    });

    it("ignores a second block the visitor left untouched", () => {
      const blank = { nome: "", vezes: "", pessoas: "", retrabalho: "", erro: "" };
      const r = validate({ ...valid(), processos: [valid().processos[0], blank] });
      expect(r.kind).toBe("ok");
      if (r.kind === "ok") expect(r.submission.processos).toHaveLength(1);
      expect(invalid({ ...valid(), processos: [blank] })).toBe("processos");
    });

    it("keeps two processes in order", () => {
      const r = validate({ ...valid(), processos: [{ nome: "um" }, { nome: "dois" }] });
      expect(r.kind === "ok" && r.submission.processos.map((p) => p.nome)).toEqual(["um", "dois"]);
    });
  });

  describe("limits", () => {
    const long = "x".repeat(MAX_FIELD);
    it(`accepts ${MAX_FIELD} characters and rejects one more, in every field`, () => {
      expect(validate({ ...valid(), nome: long }).kind).toBe("ok");
      expect(invalid({ ...valid(), nome: `${long}x` })).toBe("nome");
      expect(invalid({ ...valid(), empresa: `${long}x` })).toBe("empresa");
      expect(invalid({ ...valid(), observacao: `${long}x` })).toBe("observacao");
      expect(invalid({ ...valid(), ref: `${long}x` })).toBe("ref");
      expect(invalid({ ...valid(), processos: [{ nome: `${long}x` }] })).toBe("processos.0.nome");
      expect(invalid({ ...valid(), processos: [{ nome: "a", pessoas: `${long}x` }] })).toBe("processos.0.pessoas");
    });

    it("rejects strings that are not strings", () => {
      expect(invalid({ ...valid(), nome: 7 })).toBe("nome");
      expect(invalid({ ...valid(), observacao: { a: 1 } })).toBe("observacao");
      expect(invalid({ ...valid(), ref: ["a"] })).toBe("ref");
    });
  });

  describe("honeypot", () => {
    it("is a bot when the hidden field has anything in it", () => {
      expect(validate({ ...valid(), website: "http://spam.example" }).kind).toBe("honeypot");
      expect(validate({ ...valid(), website: 1 }).kind).toBe("honeypot");
      expect(validate({ ...valid(), website: " " }).kind).toBe("honeypot");
    });
    it("is a person when it is empty, null or absent", () => {
      expect(validate({ ...valid(), website: "" }).kind).toBe("ok");
      expect(validate({ ...valid(), website: null }).kind).toBe("ok");
      const { website: _w, ...rest } = valid();
      expect(validate(rest).kind).toBe("ok");
    });
    it("wins over an otherwise invalid body", () => {
      expect(validate({ website: "x" }).kind).toBe("honeypot");
    });
  });

  describe("normalisation", () => {
    it("flattens single-line fields and removes control and bidi characters", () => {
      const r = validate({ ...valid(), nome: "  Maria\r\nBcc: x@y.com\t Souza\u202E ", empresa: "Alfa\u0000\u200B  Ltda" });
      expect(r.kind).toBe("ok");
      if (r.kind === "ok") {
        expect(r.submission.nome).toBe("Maria Bcc: x@y.com Souza");
        expect(r.submission.empresa).toBe("Alfa Ltda");
      }
    });

    it("keeps the line breaks of the free-text field, but not many", () => {
      const r = validate({ ...valid(), observacao: "linha 1\r\n\r\n\r\n\r\nlinha 2\u0007  \n  linha 3" });
      expect(r.kind === "ok" && r.submission.observacao).toBe("linha 1\n\nlinha 2\nlinha 3");
    });

    it("leaves markup alone: it is text, and the mail is plain text", () => {
      const r = validate({ ...valid(), empresa: "<b>Alfa</b> & Filhos" });
      expect(r.kind === "ok" && r.submission.empresa).toBe("<b>Alfa</b> & Filhos");
    });
  });
});
