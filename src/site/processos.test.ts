import { describe, expect, it, vi } from "vitest";
import { brCopy } from "./copy/br";
import {
  ENDPOINT,
  EVENT_ENDPOINT,
  buildEvent,
  buildPayload,
  channelOf,
  contactShown,
  contactToSend,
  emptyValues,
  errorKeyFor,
  fieldId,
  firstInvalid,
  initialValues,
  invalidFieldFor,
  isEmail,
  isWhatsapp,
  maskWhatsapp,
  prefillFromSearch,
  processesMessage,
  processesText,
  processesWhatsappHref,
  sanitizeValues,
  sendEvent,
  sendProcessos,
  validate,
  whatsappDigits,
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

const person = (): FormValues => ({
  ...filled(),
  nome: "Maria Souza",
  empresa: "Construtora Alfa",
  whatsapp: "(31) 98888-7777",
  observacao: "O orçamento é o que mais pesa.",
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

describe("what is posted", () => {
  it("names the visitor, the company and the contact, and renames the numbers as the receiver has them", () => {
    expect(buildPayload(person(), "magno")).toEqual({
      nome: "Maria Souza",
      empresa: "Construtora Alfa",
      contato: "5531988887777",
      processos: [
        { nome: "orçamento de obra", vezes: "120", pessoas: "3 pessoas, 40 min", retrabalho: "1 em cada 10", erro: "R$ 4 mil" },
        { nome: "programação de entregas", vezes: "300", pessoas: "", retrabalho: "", erro: "" },
      ],
      observacao: "O orçamento é o que mais pesa.",
      ref: "magno",
      website: "",
    });
  });

  it("trims every text, and leaves out the second process when nobody wrote in it", () => {
    const values = { ...emptyValues(), nome: "  Ana ", "p1-nome": " estoque ", "p1-erro": "  ", "p2-nome": " \t" };
    const payload = buildPayload(values);
    expect(payload.nome).toBe("Ana");
    expect(payload.processos).toEqual([{ nome: "estoque", vezes: "", pessoas: "", retrabalho: "", erro: "" }]);
  });

  it("keeps a second process that has numbers but no name, so the receiver (and validate) can see it", () => {
    const values = { ...emptyValues(), "p1-nome": "a", "p2-casos": "5" };
    expect(buildPayload(values).processos).toHaveLength(2);
  });

  it("sends the WhatsApp as digits only with 55 in front, whatever the mask or a pasted +55 had", () => {
    for (const typed of ["(31) 98888-7777", "31988887777", "+55 31 98888-7777", "55 (31) 98888-7777"]) {
      expect(buildPayload({ ...person(), whatsapp: typed }).contato, typed).toBe("5531988887777");
    }
    expect(buildPayload({ ...person(), whatsapp: "(31) 3333-4444" }).contato).toBe("553133334444");
  });

  it("sends the e-mail as it was written, trimmed, when that is the channel; the other channel's text stays out", () => {
    const values = { ...person(), canal: "email", email: "  maria@alfa.com.br ", whatsapp: "(31) 98888-7777" };
    expect(buildPayload(values).contato).toBe("maria@alfa.com.br");
    expect(contactToSend({ ...values, canal: "whatsapp" })).toBe("5531988887777");
  });

  it("carries the honeypot's value as it is, and an empty ref by default", () => {
    const payload = buildPayload(emptyValues(), undefined, "http://spam");
    expect(payload.website).toBe("http://spam");
    expect(payload.ref).toBe("");
  });
});

describe("what stops a send", () => {
  it("asks for the first process's name, the visitor's name and company and a way to answer", () => {
    expect(validate(emptyValues())).toEqual({ nome: "nome", empresa: "empresa", contato: "whatsapp", "p1-nome": "process" });
  });

  it("lets a complete form go, the second process being optional", () => {
    expect(validate({ ...person(), "p2-nome": "", "p2-casos": "" })).toEqual({});
    expect(validate(person())).toEqual({});
  });

  it("asks for the second process's name once anything else of it is filled", () => {
    expect(validate({ ...person(), "p2-nome": "  ", "p2-erro": "R$ 1 mil" })).toEqual({ "p2-nome": "process" });
  });

  it("treats blanks as empty", () => {
    expect(Object.keys(validate({ ...person(), nome: "   ", empresa: "\t" }))).toEqual(["nome", "empresa"]);
  });

  it("asks for a WhatsApp with 10 or 11 digits when that is the channel, and names the WhatsApp in the error", () => {
    for (const ok of ["(31) 98888-7777", "31988887777", "(31) 3333-4444", "+55 31 98888-7777"]) {
      expect(isWhatsapp(ok), ok).toBe(true);
      expect(validate({ ...person(), whatsapp: ok }), ok).toEqual({});
    }
    for (const bad of ["", "(31) 9888", "988887777", "meu whatsapp"]) {
      expect(isWhatsapp(bad), bad).toBe(false);
      expect(validate({ ...person(), whatsapp: bad })).toEqual({ contato: "whatsapp" });
    }
  });

  it("asks for an e-mail when that is the channel, and names the e-mail in the error", () => {
    const email = { ...person(), canal: "email" };
    expect(validate({ ...email, email: "ana@empresa.com.br" })).toEqual({});
    for (const bad of ["", "ana", "ana@", "ana@empresa", "ana maria@empresa.com"]) {
      expect(validate({ ...email, email: bad }), bad).toEqual({ contato: "email" });
    }
  });

  it("checks only the chosen channel: a good e-mail does not pay for a bad number", () => {
    expect(validate({ ...person(), whatsapp: "12", email: "ana@empresa.com.br" })).toEqual({ contato: "whatsapp" });
    expect(validate({ ...person(), canal: "email", whatsapp: "12", email: "ana@empresa.com.br" })).toEqual({});
  });

  // The receiver's own rule for an e-mail: one @, a dot and two letters after it, no spaces or separators.
  it("holds the receiver's rule for an e-mail", () => {
    expect(isEmail("ana@empresa.com")).toBe(true);
    expect(isEmail("ana@empresa.c")).toBe(false);
    expect(isEmail("ana@empresa")).toBe(false);
    expect(isEmail("ana maria@empresa.com")).toBe(false);
    expect(isEmail("ana@empresa.com, bia@empresa.com")).toBe(false);
    expect(isEmail("<ana@empresa.com>")).toBe(false);
  });

  it("names the first wrong input in the order the page shows them: processes, then you", () => {
    expect(firstInvalid({ contato: "x", empresa: "x", nome: "x", "p2-nome": "x", "p1-nome": "x" })).toBe("p1-nome");
    expect(firstInvalid({ contato: "x", empresa: "x", nome: "x", "p2-nome": "x" })).toBe("p2-nome");
    expect(firstInvalid({ contato: "x", empresa: "x", nome: "x" })).toBe("nome");
    expect(firstInvalid({ contato: "x", empresa: "x" })).toBe("empresa");
    expect(firstInvalid({ contato: "x" })).toBe("contato");
    expect(firstInvalid({})).toBeUndefined();
  });
});

describe("the WhatsApp number and its mask", () => {
  it("shapes a mobile as (31) 99999-9999 and a landline as (31) 9999-9999, as it is typed", () => {
    expect(maskWhatsapp("")).toBe("");
    expect(maskWhatsapp("3")).toBe("(3");
    expect(maskWhatsapp("31")).toBe("(31");
    expect(maskWhatsapp("319")).toBe("(31) 9");
    expect(maskWhatsapp("31988")).toBe("(31) 988");
    expect(maskWhatsapp("3198888")).toBe("(31) 9888-8");
    expect(maskWhatsapp("3133334444")).toBe("(31) 3333-4444");
    expect(maskWhatsapp("31988887777")).toBe("(31) 98888-7777");
  });

  it("is stable: masking a masked text changes nothing, so a backspace over a symbol still moves on", () => {
    for (const typed of ["(3", "(31", "(31) 9", "(31) 9888-8", "(31) 98888-7777"]) expect(maskWhatsapp(typed), typed).toBe(typed);
    // Backspace over the "-" of "(31) 98888-7777" leaves "(31) 988887777" (11 digits); the mask puts it back.
    expect(maskWhatsapp("(31) 988887777")).toBe("(31) 98888-7777");
    // Backspace over the last digit of an 11-digit number leaves 10 digits, which a landline shapes as 4+4.
    expect(maskWhatsapp("(31) 98888-777")).toBe("(31) 9888-8777");
    // Backspace over the last digit of "(31) 9888-8" leaves "(31) 9888-": the dangling hyphen goes.
    expect(maskWhatsapp("(31) 9888-")).toBe("(31) 9888");
    // Backspace over the last digit of "(31) 9" leaves "(31) ": the mask drops the dangling symbols.
    expect(maskWhatsapp("(31) ")).toBe("(31");
  });

  it("never holds more than 11 digits", () => {
    expect(maskWhatsapp("319888877779999")).toBe("(31) 98888-7777");
    expect(whatsappDigits("31 98888-7777 ramal 12").length).toBe(11);
  });

  it("drops a leading country code 55 from a number pasted or filled in by the browser, and only then", () => {
    expect(maskWhatsapp("+55 31 98888-7777")).toBe("(31) 98888-7777");
    expect(maskWhatsapp("5531988887777")).toBe("(31) 98888-7777");
    expect(maskWhatsapp("553133334444")).toBe("(31) 3333-4444");
    // 55 is a valid area code (Santa Maria, RS): 10 or 11 digits starting with it are kept.
    expect(whatsappDigits("55 98888-7777")).toBe("55988887777");
    expect(maskWhatsapp("5533334444")).toBe("(55) 3333-4444");
  });
});

describe("the channel", () => {
  it("is the WhatsApp unless the visitor chose the e-mail", () => {
    expect(channelOf(emptyValues())).toBe("whatsapp");
    expect(channelOf({ ...emptyValues(), canal: "email" })).toBe("email");
    expect(channelOf({ ...emptyValues(), canal: "fax" })).toBe("whatsapp");
  });

  it("shows the contact as the visitor typed it: the masked number, or the address", () => {
    expect(contactShown(person())).toBe("(31) 98888-7777");
    expect(contactShown({ ...person(), canal: "email", email: " a@b.co " })).toBe("a@b.co");
    expect(contactShown(emptyValues())).toBe("");
  });
});

describe("what a link pre-fills", () => {
  it("takes ?nome= and ?empresa=, trimmed, as text", () => {
    expect(prefillFromSearch("?nome=%20Maria%20Souza%20&empresa=Construtora+Alfa")).toEqual({ nome: "Maria Souza", empresa: "Construtora Alfa" });
  });

  it("limits each to 80 characters, and keeps markup as plain text", () => {
    const long = prefillFromSearch(`?nome=${"a".repeat(120)}&empresa=${encodeURIComponent("<img src=x onerror=alert(1)>")}`);
    expect(long.nome).toHaveLength(80);
    expect(long.empresa).toBe("<img src=x onerror=alert(1)>");
  });

  it("drops control characters, ignores blanks and every other key", () => {
    expect(prefillFromSearch("?nome=Ana%0A%00Maria&empresa=%20%20&contato=x&ref=magno")).toEqual({ nome: "Ana  Maria" });
    expect(prefillFromSearch("")).toEqual({});
  });

  it("starts from the link's text, and a saved draft wins field by field", () => {
    const link = "?nome=Maria&empresa=Alfa&ref=magno";
    expect(initialValues(link, null)).toEqual({ ...emptyValues(), nome: "Maria", empresa: "Alfa" });
    const draft = { ...emptyValues(), nome: "Maria Souza", "p1-nome": "estoque", canal: "email", email: "m@alfa.com.br" };
    expect(initialValues(link, draft)).toEqual({ ...draft, empresa: "Alfa" });
  });

  it("starts empty without a link text or a draft", () => {
    expect(initialValues("", null)).toEqual(emptyValues());
    expect(initialValues("?x=1", "texto")).toEqual(emptyValues());
  });
});

describe("which input a 400 names", () => {
  it("reads the top-level fields", () => {
    for (const f of ["nome", "empresa", "contato", "observacao"]) expect(invalidFieldFor(f)).toBe(f);
    expect(invalidFieldFor(" Contato ")).toBe("contato");
  });

  it("reads a process's field loosely: brackets, dots, a bare list", () => {
    expect(invalidFieldFor("processos[0].nome")).toBe("p1-nome");
    expect(invalidFieldFor("processos[1].erro")).toBe("p2-erro");
    expect(invalidFieldFor("processos.0.vezes")).toBe("p1-casos");
    expect(invalidFieldFor("processos.1.retrabalho")).toBe("p2-volta");
    expect(invalidFieldFor("processos")).toBe("p1-nome");
    expect(invalidFieldFor("processos[7].pessoas")).toBe("p2-pessoas");
  });

  it("reads what the receiver sends: the process's position, then its field", () => {
    expect(invalidFieldFor("processos.0.nome")).toBe("p1-nome");
    expect(invalidFieldFor("processos.1.nome")).toBe("p2-nome");
    expect(invalidFieldFor("processos.1.erro")).toBe("p2-erro");
    expect(invalidFieldFor("processos.0.pessoas")).toBe("p1-pessoas");
    expect(invalidFieldFor("processos.1")).toBe("p2-nome");
  });

  it("names nothing for a field the form does not have", () => {
    expect(invalidFieldFor("website")).toBeNull();
    expect(invalidFieldFor("ref")).toBeNull();
    expect(invalidFieldFor(undefined)).toBeNull();
    expect(invalidFieldFor(42)).toBeNull();
  });

  it("gives a name its own message and a number the plain one", () => {
    expect(errorKeyFor("contato")).toBe("whatsapp");
    expect(errorKeyFor("contato", "email")).toBe("email");
    expect(errorKeyFor("nome")).toBe("nome");
    expect(errorKeyFor("p2-nome")).toBe("process");
    expect(errorKeyFor("p1-casos")).toBe("field");
  });
});

describe("sending", () => {
  const payload = buildPayload(person(), "magno");
  const reply = (status: number, body: unknown) => vi.fn().mockResolvedValue(new Response(typeof body === "string" ? body : JSON.stringify(body), { status }));

  it("posts the JSON to /api/processos and is sent only on 200 with ok:true", async () => {
    const fetchMock = reply(200, { ok: true });
    expect(await sendProcessos(payload, fetchMock)).toEqual({ kind: "ok" });
    expect(ENDPOINT).toBe("/api/processos");
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe("/api/processos");
    expect(init.method).toBe("POST");
    expect(init.headers).toEqual({ "Content-Type": "application/json" });
    expect(JSON.parse(init.body)).toEqual(payload);
  });

  it("answers 400 with the field the receiver named", async () => {
    expect(await sendProcessos(payload, reply(400, { ok: false, error: "contato" }))).toEqual({ kind: "invalid", field: "contato", reason: "400" });
    expect(await sendProcessos(payload, reply(400, { ok: false, error: "website" }))).toEqual({ kind: "invalid", field: null, reason: "400" });
    expect(await sendProcessos(payload, reply(400, "<html>"))).toEqual({ kind: "invalid", field: null, reason: "400" });
  });

  it("answers a 400 for the body or the ref as unavailable: nothing the visitor typed is to blame", async () => {
    expect(await sendProcessos(payload, reply(400, { ok: false, error: "body" }))).toEqual({ kind: "unavailable", reason: "400" });
    expect(await sendProcessos(payload, reply(400, { ok: false, error: "ref" }))).toEqual({ kind: "unavailable", reason: "400" });
  });

  it("answers a 400 for a process by position with that process's input", async () => {
    expect(await sendProcessos(payload, reply(400, { ok: false, error: "processos.1.nome" }))).toEqual({ kind: "invalid", field: "p2-nome", reason: "400" });
  });

  it("answers 429 as too many", async () => {
    expect(await sendProcessos(payload, reply(429, { ok: false }))).toEqual({ kind: "tooMany", reason: "429" });
  });

  it("answers 502, any other status and a refused connection as unavailable", async () => {
    expect(await sendProcessos(payload, reply(502, { ok: false }))).toEqual({ kind: "unavailable", reason: "502" });
    expect(await sendProcessos(payload, reply(500, ""))).toEqual({ kind: "unavailable", reason: "500" });
    expect(await sendProcessos(payload, vi.fn().mockRejectedValue(new TypeError("Failed to fetch")))).toEqual({ kind: "unavailable", reason: "network" });
  });

  it("never takes a 200 that is not the receiver's ok for a send", async () => {
    expect(await sendProcessos(payload, reply(200, "<!doctype html><title>site</title>"))).toEqual({ kind: "unavailable", reason: "200" });
    expect(await sendProcessos(payload, reply(200, { ok: false }))).toEqual({ kind: "unavailable", reason: "200" });
    expect(await sendProcessos(payload, reply(200, { ok: "true" }))).toEqual({ kind: "unavailable", reason: "200" });
  });

  it("gives up when nothing answers in time", async () => {
    const hang = vi.fn((_url: string, init: RequestInit) => new Promise<Response>((_, reject) => init.signal!.addEventListener("abort", () => reject(new DOMException("aborted", "AbortError")))));
    expect(await sendProcessos(payload, hang as unknown as typeof fetch, 10)).toEqual({ kind: "unavailable", reason: "network" });
  });
});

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
});

describe("the WhatsApp message, when the post failed", () => {
  it("opens with the greeting, a blank line, then the text", () => {
    expect(processesMessage(filled(), form)).toBe(`Olá! Os processos para a nossa conversa:\n\n${TEXT}`);
  });

  it("adds 'Algo mais' and then who wrote, so nothing the post would have carried is lost", () => {
    expect(processesMessage(person(), form)).toBe(
      `Olá! Os processos para a nossa conversa:\n\n${TEXT}\n\nAlgo mais: O orçamento é o que mais pesa.\n\nNome: Maria Souza\nEmpresa: Construtora Alfa\nContato: (31) 98888-7777`,
    );
  });

  it("writes the e-mail as the contact when that is the channel", () => {
    const values = { ...person(), canal: "email", email: "maria@alfa.com.br" };
    expect(processesMessage(values, form).endsWith("Contato: maria@alfa.com.br")).toBe(true);
  });

  it("leaves out the lines of what is empty", () => {
    const values = { ...filled(), empresa: "Alfa" };
    expect(processesMessage(values, form)).toBe(`Olá! Os processos para a nossa conversa:\n\n${TEXT}\n\nEmpresa: Alfa`);
  });

  it("names the partner who sent the visitor on a last line of its own, and only with something typed", () => {
    expect(processesMessage(person(), form, "(indicação de Magno)").endsWith("Contato: (31) 98888-7777\n\n(indicação de Magno)")).toBe(true);
    expect(processesMessage(emptyValues(), form, "(indicação de Magno)")).toBe("");
  });

  it("is a wa.me link to the company's number, percent-encoded, and the bare chat while empty", () => {
    const message = "Olá! Os processos para a nossa conversa:\n\nProcesso 1: Estoque & compras";
    expect(processesWhatsappHref("553198121645", message)).toBe(
      "https://wa.me/553198121645?text=Ol%C3%A1!%20Os%20processos%20para%20a%20nossa%20conversa%3A%0A%0AProcesso%201%3A%20Estoque%20%26%20compras",
    );
    expect(processesWhatsappHref("553198121645", "")).toBe("https://wa.me/553198121645");
  });
});

describe("what comes back from the browser's storage", () => {
  it("keeps the saved text of all sixteen fields", () => {
    const saved = person();
    expect(sanitizeValues(JSON.parse(JSON.stringify(saved)))).toEqual(saved);
  });

  it("reads a draft saved before the visitor's own fields existed", () => {
    const old = { "p1-nome": "orçamento", "p2-casos": "300" };
    expect(sanitizeValues(old)).toEqual({ ...emptyValues(), "p1-nome": "orçamento", "p2-casos": "300" });
  });

  it("keeps the saved channel, and falls back to the WhatsApp for one it does not know", () => {
    expect(sanitizeValues({ canal: "email" }).canal).toBe("email");
    expect(sanitizeValues({ canal: "fax" }).canal).toBe("whatsapp");
  });

  it("drops unknown keys and anything that is not text, so a stale or edited store cannot break the form", () => {
    const values = sanitizeValues({ "p1-nome": "ok", "p1-casos": 120, "p3-nome": "x", website: "spam", __proto__: { "p2-nome": "y" } });
    expect(values).toEqual({ ...emptyValues(), "p1-nome": "ok" });
    expect(sanitizeValues(null)).toEqual(emptyValues());
    expect(sanitizeValues("texto")).toEqual(emptyValues());
  });

  it("cuts a saved text to what the receiver takes, 500 characters", () => {
    const values = sanitizeValues({ observacao: "x".repeat(900), "p1-nome": "y".repeat(500) });
    expect(values.observacao).toHaveLength(500);
    expect(values["p1-nome"]).toHaveLength(500);
  });

  it("names the inputs after the process and the field", () => {
    expect(fieldId(2, "erro")).toBe("p2-erro");
    expect(Object.keys(emptyValues())).toHaveLength(16);
  });
});

describe("the open and start events", () => {
  it("posts to /api/processos/evento, beside the form's own endpoint", () => {
    expect(EVENT_ENDPOINT).toBe("/api/processos/evento");
  });

  describe("buildEvent", () => {
    it("carries the kind and what the personal link carries: nome, empresa and ref", () => {
      expect(buildEvent("abriu", "?nome=Teste&empresa=Exemplo&ref=magno")).toEqual({
        tipo: "abriu",
        nome: "Teste",
        empresa: "Exemplo",
        ref: "magno",
        canal: "",
        wh: "",
      });
      expect(buildEvent("comecou", "?nome=Teste")).toEqual({ tipo: "comecou", nome: "Teste", empresa: "", ref: "", canal: "", wh: "" });
    });

    it("is anonymous for a visit without a personal link", () => {
      expect(buildEvent("abriu", "")).toEqual({ tipo: "abriu", nome: "", empresa: "", ref: "", canal: "", wh: "" });
    });

    it("carries the link's channel (utm_medium) and WaHub's tracked-link code (wh), when well formed", () => {
      expect(buildEvent("abriu", "?nome=Teste&utm_medium=WhatsApp&wh=aB3dE6gH")).toMatchObject({ canal: "whatsapp", wh: "aB3dE6gH" });
      expect(buildEvent("abriu", "?utm_medium=e%20mail!&wh=short")).toMatchObject({ canal: "email", wh: "" });
    });

    it("reads the link as the form's pre-fill does: trimmed, 80 characters at most, no control characters; ref cleaned", () => {
      const e = buildEvent("abriu", `?nome=${encodeURIComponent("  Maria\nSouza ")}&empresa=${"a".repeat(200)}&ref=Magno!`);
      expect(e.nome).toBe("Maria Souza");
      expect(e.empresa).toHaveLength(80);
      expect(e.ref).toBe("magno");
    });
  });

  describe("sendEvent", () => {
    const event = buildEvent("abriu", "?nome=Teste&empresa=Exemplo");
    const bodyOf = (blob: Blob) =>
      new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result));
        reader.onerror = () => reject(reader.error);
        reader.readAsText(blob);
      });

    it("hands the JSON to the beacon as application/json, and uses nothing else when it takes it", async () => {
      const beacon = vi.fn().mockReturnValue(true);
      const fetchImpl = vi.fn();
      sendEvent(event, { beacon, fetchImpl });
      expect(beacon).toHaveBeenCalledTimes(1);
      const [url, blob] = beacon.mock.calls[0] as [string, Blob];
      expect(url).toBe("/api/processos/evento");
      expect(blob.type).toBe("application/json");
      expect(JSON.parse(await bodyOf(blob))).toEqual({ tipo: "abriu", nome: "Teste", empresa: "Exemplo", ref: "", canal: "", wh: "" });
      expect(fetchImpl).not.toHaveBeenCalled();
    });

    it.each([
      ["refuses the data", () => false],
      ["throws", () => {
        throw new Error("blocked");
      }],
    ])("falls back to a keepalive fetch when the beacon %s", (_, beacon) => {
      const fetchImpl = vi.fn().mockResolvedValue(new Response("{}"));
      sendEvent(event, { beacon, fetchImpl });
      expect(fetchImpl).toHaveBeenCalledTimes(1);
      const [url, init] = fetchImpl.mock.calls[0] as [string, RequestInit];
      expect(url).toBe("/api/processos/evento");
      expect(init).toMatchObject({ method: "POST", keepalive: true, headers: { "Content-Type": "application/json" } });
      expect(JSON.parse(init.body as string)).toEqual({ tipo: "abriu", nome: "Teste", empresa: "Exemplo", ref: "", canal: "", wh: "" });
    });

    it("falls back to fetch when the browser has no beacon at all", () => {
      const fetchImpl = vi.fn().mockResolvedValue(new Response("{}"));
      sendEvent(event, { beacon: null, fetchImpl });
      expect(fetchImpl).toHaveBeenCalledTimes(1);
    });

    it("is silent when everything fails: no throw, no unhandled rejection", async () => {
      const unhandled = vi.fn();
      process.on("unhandledRejection", unhandled);
      expect(() =>
        sendEvent(event, { beacon: () => { throw new Error("x"); }, fetchImpl: () => Promise.reject(new Error("offline")) }),
      ).not.toThrow();
      expect(() =>
        sendEvent(event, { beacon: null, fetchImpl: () => { throw new Error("sync"); } }),
      ).not.toThrow();
      await new Promise((r) => setTimeout(r, 10));
      process.off("unhandledRejection", unhandled);
      expect(unhandled).not.toHaveBeenCalled();
    });

    it("does not touch cookies or storage", () => {
      const cookie = vi.spyOn(document, "cookie", "set");
      sendEvent(event, { beacon: () => true });
      expect(cookie).not.toHaveBeenCalled();
      cookie.mockRestore();
    });
  });
});
