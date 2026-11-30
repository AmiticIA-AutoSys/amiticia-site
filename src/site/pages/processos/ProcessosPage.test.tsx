import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { routerFuture } from "../../router-future";
import { brCopy } from "../../copy/br";
import { SiteRoutes } from "../../routes";
import { STORAGE_KEY } from "../../processos";

const renderPage = () =>
  render(
    <MemoryRouter initialEntries={["/processos"]} future={routerFuture}>
      <SiteRoutes />
    </MemoryRouter>,
  );

const copy = brCopy.processos!;
const input = (id: string) => document.getElementById(id) as HTMLInputElement;
const type = (id: string, value: string) => fireEvent.change(input(id), { target: { value } });
const sendButton = () => screen.getByRole("button", { name: "Enviar para a AmiticIA" });
const press = () => fireEvent.click(sendButton());
const fallback = () => screen.queryByRole("link", { name: /Enviar pelo WhatsApp/ });
const alertBox = () => screen.getByRole("alert");

/** Everything the form needs, as a visitor would type it. */
const fillAll = () => {
  type("nome", "Maria Souza");
  type("empresa", "Construtora Alfa");
  type("contato", "(31) 98888-7777");
  type("p1-nome", "orçamento de obra");
  type("p1-casos", "120");
  type("p1-pessoas", "3 pessoas, 40 min");
  type("p1-volta", "1 em cada 10");
  type("p1-erro", "R$ 4 mil");
  type("p2-nome", "programação de entregas");
  type("observacao", "O orçamento é o que mais pesa.");
};

const POSTED = {
  nome: "Maria Souza",
  empresa: "Construtora Alfa",
  contato: "(31) 98888-7777",
  processos: [
    { nome: "orçamento de obra", vezes: "120", pessoas: "3 pessoas, 40 min", retrabalho: "1 em cada 10", erro: "R$ 4 mil" },
    { nome: "programação de entregas", vezes: "", pessoas: "", retrabalho: "", erro: "" },
  ],
  observacao: "O orçamento é o que mais pesa.",
  ref: "",
  website: "",
};

const answer = (status: number, body: unknown) => new Response(typeof body === "string" ? body : JSON.stringify(body), { status });
const mockFetch = (...answers: (Response | Error)[]) => {
  const fn = vi.fn();
  for (const a of answers) {
    if (a instanceof Error) fn.mockRejectedValueOnce(a);
    else fn.mockResolvedValueOnce(a);
  }
  vi.stubGlobal("fetch", fn);
  return fn;
};
const posted = (fn: ReturnType<typeof vi.fn>, call = 0) => JSON.parse(fn.mock.calls[call][1].body);

beforeEach(() => localStorage.clear());
afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  window.history.replaceState(null, "", "/");
});

describe("the page: what to do first", () => {
  it("opens with the title and the lead, then two steps and a button to the form", () => {
    renderPage();
    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent("Antes da conversa: escolha dois processos");
    expect(document.querySelector("main")).toHaveTextContent(
      "A conversa é grátis, por vídeo. Traga dois candidatos: começamos pelo que mais pesa, e o mapa chega no mesmo dia.",
    );
    const steps = within(screen.getByRole("heading", { level: 1 }).closest("section")!).getAllByRole("listitem");
    expect(steps.map((s) => s.textContent)).toEqual(["1Escolha dois processoso guia abaixo ajuda", "2Preencha e toque em Enviaruns 10 minutos"]);
    expect(screen.getByRole("link", { name: /Ir para o formulário/ })).toHaveAttribute("href", "#anote");
    expect(document.getElementById("anote")).toContainElement(screen.getByRole("heading", { level: 2, name: "Seus dois processos" }));
  });

  it("shows three blocks in order: the steps, the guide to read, the form to fill", () => {
    renderPage();
    expect(screen.getAllByRole("heading", { level: 2 }).map((h) => h.textContent)).toEqual([
      "Como escolher os dois processos",
      "Seus dois processos",
      "O mapa do processo em uma página, no mesmo dia",
    ]);
  });
});

describe("the page: the guide", () => {
  const guide = () => screen.getByRole("heading", { level: 2, name: "Como escolher os dois processos" }).closest("section")!;

  it("is marked as reading, comes before the form, and holds no field", () => {
    renderPage();
    expect(guide()).toHaveTextContent("Guia");
    expect(guide()).toHaveTextContent("Só para ler: nada para preencher aqui.");
    expect(guide().querySelector("input, textarea, button")).toBeNull();
    expect(guide().compareDocumentPosition(document.getElementById("anote")!) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it("lists the four signs and says what does not fit", () => {
    renderPage();
    for (const sign of ["Repete toda semana", "Ocupa várias pessoas", "Erro custa dinheiro", "Vive no improviso"]) {
      expect(within(guide()).getByRole("heading", { level: 4, name: sign })).toBeInTheDocument();
    }
    expect(screen.getByText("Não serve: o que acontece menos de uma vez por semana, ou toma poucas horas de uma pessoa só.")).toBeInTheDocument();
    expect(screen.getByText("Ou todo dia. Quanto mais vezes, mais pesa.")).toBeInTheDocument();
  });

  it("lists the four places with their examples, the same ones the home shows", () => {
    renderPage();
    const items = copy.places.items;
    expect(items.map((i) => i.title)).toEqual(["Repetir", "Ler e responder", "Decidir e planejar", "Operar"]);
    for (const item of items) {
      const heading = within(guide()).getByRole("heading", { level: 4, name: item.title });
      expect(heading.parentElement).toHaveTextContent(item.text);
    }
    expect(brCopy.home.layout === "consulting" && brCopy.home.examples.items).toEqual(items);
    expect(guide()).toHaveTextContent("Não sabe qual escolher? Pense no que mais toma tempo da equipe toda semana");
  });

  it("asks the four numbers in plain words, and says what to open on the day", () => {
    renderPage();
    const box = within(guide()).getByRole("heading", { level: 3, name: "Quatro números, mesmo que de cabeça" }).parentElement!;
    expect(within(box).getAllByRole("listitem").map((li) => li.querySelector("p")!.textContent)).toEqual([
      "Quantas vezes por mês, e no mês de pico.",
      "Quantas pessoas mexem nele, e quantos minutos cada vez toma.",
      "Quantos voltam ou dão retrabalho.",
      "Quanto custou o último erro.",
    ]);
    expect(box).toHaveTextContent("No dia, deixe aberto na tela o último exemplo real desse processo");
    expect(document.querySelector("main")!.textContent).not.toMatch(/\bcasos?\b/i);
  });

  // The value stream map's data box under a process box: one list, four rows, each row a key cell, the
  // question and (from a tablet up) the blank to fill. The key and the blank are drawing only.
  it("draws the four numbers as a data box: a numbered row each, the keys hidden from assistive technology", () => {
    renderPage();
    const box = guide().querySelector("ol")!;
    const rows = within(box).getAllByRole("listitem");
    expect(rows).toHaveLength(4);
    rows.forEach((row, i) => {
      const [key, , blank] = Array.from(row.children);
      expect(key).toHaveTextContent(String(i + 1));
      expect(key).toHaveAttribute("aria-hidden", "true");
      expect(blank).toHaveAttribute("aria-hidden", "true");
    });
    expect(rows[0].className).toContain("grid-cols-[56px_minmax(0,1fr)]");
    expect(rows[0].children[2].className).toContain("hidden");
    expect(rows[0].children[2].className).toContain("sm:flex");
  });
});

describe("the page: the form card", () => {
  it("has one send button, and none of the old ways out", () => {
    renderPage();
    expect(screen.getAllByRole("button").map((b) => b.textContent)).toContain("Enviar para a AmiticIA");
    expect(screen.queryByText(/Enviar por e-mail/)).toBeNull();
    expect(screen.queryByText(/Copiar o texto/)).toBeNull();
    expect(screen.queryByLabelText("Texto para copiar")).toBeNull();
    expect(fallback()).toBeNull();
    expect(document.querySelectorAll('a[data-placement="form"]')).toHaveLength(0);
    expect(document.querySelector("main")).toHaveTextContent("Chega para a nossa equipe; respondemos pelo WhatsApp.");
  });

  it("asks for who writes: name, company, WhatsApp or e-mail, all marked required", () => {
    renderPage();
    for (const [label, id, autocomplete] of [
      ["Seu nome", "nome", "name"],
      ["Empresa", "empresa", "organization"],
      ["WhatsApp ou e-mail", "contato", "on"],
    ]) {
      const field = screen.getByLabelText(new RegExp(`^${label}`));
      expect(field).toBe(input(id));
      expect(field).toBeRequired();
      expect(field).toHaveAttribute("autocomplete", autocomplete);
    }
  });

  it("has five fields for each process, the first one's name required, with the form's examples as placeholders", () => {
    renderPage();
    expect(screen.getByRole("group", { name: "Processo 1" })).toBeInTheDocument();
    expect(screen.getByRole("group", { name: "Processo 2 (opcional)" })).toBeInTheDocument();
    expect(input("p1-nome")).toHaveAttribute("placeholder", "Ex.: orçamento de obra");
    expect(input("p2-nome")).toHaveAttribute("placeholder", "Ex.: programação de entregas");
    expect(input("p1-nome")).toBeRequired();
    expect(input("p2-nome")).not.toBeRequired();
    expect(input("p1-casos")).toHaveAttribute("inputmode", "numeric");
    expect(screen.getAllByLabelText("Vezes por mês")).toHaveLength(2);
    expect(screen.getAllByLabelText("Pessoas e minutos por vez")).toHaveLength(2);
    expect(screen.getAllByLabelText("Quantos voltam")).toHaveLength(2);
    expect(screen.getAllByLabelText("Custo do último erro")).toHaveLength(2);
    expect(screen.getByLabelText("Algo mais?")).toBe(input("observacao"));
    expect(input("observacao")).not.toBeRequired();
  });

  it("hides the honeypot from people, from the keyboard and from screen readers", () => {
    renderPage();
    const trap = document.querySelector<HTMLInputElement>('input[name="website"]')!;
    expect(trap).toHaveAttribute("tabindex", "-1");
    expect(trap).toHaveAttribute("autocomplete", "off");
    expect(trap.closest('[aria-hidden="true"]')).not.toBeNull();
    expect(screen.queryByRole("textbox", { name: "Website" })).toBeNull();
  });

  it("starts every field empty", () => {
    renderPage();
    expect(Array.from(document.querySelectorAll("input, textarea")).every((el) => (el as HTMLInputElement).value === "")).toBe(true);
  });

  it("says what comes back, and ends with a line for a visitor who has questions", () => {
    renderPage();
    expect(document.querySelector("main")).toHaveTextContent("até três pontos onde dá para cortar custo. Não custa nada.");
    const line = screen.getByText(/^Dúvidas\?/);
    expect(line).toHaveTextContent("Dúvidas? Fale com a gente pelo WhatsApp (abre em nova aba) ou escreva para contato@amiticia.com.br.");
    expect(within(line).getByRole("link", { name: /^WhatsApp/ })).toHaveAttribute("href", expect.stringContaining("https://wa.me/553198121645"));
    expect(within(line).getByRole("link", { name: "contato@amiticia.com.br" })).toHaveAttribute("href", "mailto:contato@amiticia.com.br");
  });

  it("carries the site's own header, with the WhatsApp button of its page", () => {
    renderPage();
    expect(within(screen.getByRole("banner")).getAllByRole("link", { name: /Fale conosco/ })[0]).toHaveAttribute(
      "href",
      "https://wa.me/553198121645?text=" + encodeURIComponent(copy.whatsappMessage),
    );
  });

  // Most visitors have booked already: a green "Marcar a conversa" bar would be a second, conflicting action.
  it("has no mobile sticky WhatsApp bar, only the header's button, and no spacer left for one", () => {
    renderPage();
    expect(document.querySelector('a[data-placement="sticky"]')).toBeNull();
    expect(screen.queryByRole("link", { name: "Marcar a conversa" })).toBeNull();
    expect(document.querySelector(".h-\\[var\\(--sticky-bar-h\\)\\]")).toBeNull();
    expect(document.querySelectorAll('a[data-placement="header"]').length).toBeGreaterThan(0);
  });

  it("does not promise a length or a split of the conversation: nothing about minutes or a second one", () => {
    renderPage();
    const text = document.querySelector("main")!.textContent!;
    expect(text).not.toMatch(/cinco minutos|30 minutos|segunda conversa/);
  });
});

describe("sending: what is checked first", () => {
  it("posts nothing while a required field is empty, marks each, and puts the cursor on the first", () => {
    const fetchMock = mockFetch();
    renderPage();
    type("nome", "Maria");
    press();
    expect(fetchMock).not.toHaveBeenCalled();
    expect(input("nome")).not.toHaveAttribute("aria-invalid");
    for (const id of ["empresa", "contato", "p1-nome"]) expect(input(id)).toHaveAttribute("aria-invalid", "true");
    expect(screen.getByText("Diga o nome da empresa.")).toBeInTheDocument();
    expect(screen.getByText("Informe um e-mail ou um WhatsApp com DDD, para respondermos.")).toBeInTheDocument();
    expect(screen.getByText("Dê um nome ao processo.")).toBeInTheDocument();
    expect(input("empresa")).toHaveAccessibleDescription("Diga o nome da empresa.");
    expect(document.activeElement).toBe(input("empresa"));
    expect(alertBox()).toHaveTextContent("Confira os campos marcados.");
    expect(fallback()).toBeNull();
  });

  it("clears a field's mark as it is fixed, and the alert with the last one", () => {
    mockFetch();
    renderPage();
    press();
    expect(alertBox()).toBeInTheDocument();
    for (const [id, value] of [["nome", "Maria"], ["empresa", "Alfa"], ["contato", "ana@alfa.com.br"]]) type(id, value);
    expect(input("nome")).not.toHaveAttribute("aria-invalid");
    expect(alertBox()).toBeInTheDocument();
    type("p1-nome", "orçamento");
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("asks for the second process's name once something else of it is written", () => {
    const fetchMock = mockFetch();
    renderPage();
    fillAll();
    type("p2-nome", "");
    type("p2-erro", "R$ 1 mil");
    press();
    expect(fetchMock).not.toHaveBeenCalled();
    expect(input("p2-nome")).toHaveAttribute("aria-invalid", "true");
    expect(document.activeElement).toBe(input("p2-nome"));
  });

  it("does not take a phone with too few or too many digits, or a number with a name after it", () => {
    const fetchMock = mockFetch();
    renderPage();
    fillAll();
    for (const bad of ["3333-444", "1234567890123456", "31 98888-7777 Maria"]) {
      type("contato", bad);
      press();
      expect(input("contato"), bad).toHaveAttribute("aria-invalid", "true");
    }
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("limits every field to what the receiver takes", () => {
    renderPage();
    for (const el of Array.from(document.querySelectorAll<HTMLInputElement>("input[type=text], textarea"))) {
      if (el.name === "website") continue;
      expect(el.maxLength, el.id).toBe(500);
    }
  });

  it("does not take a word for a way to answer", () => {
    const fetchMock = mockFetch();
    renderPage();
    fillAll();
    type("contato", "meu zap");
    press();
    expect(fetchMock).not.toHaveBeenCalled();
    expect(input("contato")).toHaveAttribute("aria-invalid", "true");
  });
});

describe("sending: success", () => {
  it("posts the JSON, disables the button with a spinner meanwhile, then replaces the card with the confirmation", async () => {
    let release!: (r: Response) => void;
    const fetchMock = vi.fn().mockReturnValue(new Promise<Response>((r) => (release = r)));
    vi.stubGlobal("fetch", fetchMock);
    renderPage();
    fillAll();
    press();

    expect(screen.queryByRole("button", { name: "Enviar para a AmiticIA" })).toBeNull(); // its name is "Enviando…" now
    const busy = screen.getByRole("button", { name: "Enviando…" });
    expect(busy).toBeDisabled();
    expect(busy.querySelector("svg.animate-spin")).not.toBeNull();
    expect(document.querySelector("form")).toHaveAttribute("aria-busy", "true");
    fireEvent.click(busy); // a second tap sends nothing more
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(fetchMock.mock.calls[0][0]).toBe("/api/processos");
    expect(fetchMock.mock.calls[0][1].method).toBe("POST");
    expect(posted(fetchMock)).toEqual(POSTED);

    release(answer(200, { ok: true }));
    const title = await screen.findByRole("heading", { level: 2, name: "Recebido, Maria Souza. Até a conversa." });
    expect(document.activeElement?.contains(title)).toBe(true);
    expect(document.querySelector("form")).toBeNull();
    expect(screen.queryByRole("button", { name: /Enviar/ })).toBeNull();
    expect(document.getElementById("anote")).toHaveTextContent(
      "O que você escreveu já está com a nossa equipe. Na conversa começamos pelo processo que mais pesa, e o mapa chega no mesmo dia.",
    );
    expect(document.getElementById("anote")).not.toHaveTextContent(/cinco minutos|segunda conversa/);
    expect(document.getElementById("anote")).toHaveTextContent("Processo 1: orçamento de obra");
    expect(document.getElementById("anote")).toHaveTextContent("Processo 2: programação de entregas");
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("forgets the draft once the receiver has it", async () => {
    mockFetch(answer(200, { ok: true }));
    renderPage();
    fillAll();
    expect(localStorage.getItem(STORAGE_KEY)).not.toBeNull();
    press();
    await screen.findByRole("heading", { name: /Recebido/ });
    expect(localStorage.getItem(STORAGE_KEY)).toBeNull();
  });

  it("sends only the first process when the second is empty, and the partner of ?ref=", async () => {
    window.history.replaceState(null, "", "/processos?ref=Magno!");
    const fetchMock = mockFetch(answer(200, { ok: true }));
    renderPage();
    fillAll();
    type("p2-nome", "");
    press();
    await screen.findByRole("heading", { name: /Recebido/ });
    expect(posted(fetchMock).processos).toHaveLength(1);
    expect(posted(fetchMock).ref).toBe("magno");
  });

  it("posts what the honeypot holds when a robot filled it", async () => {
    const fetchMock = mockFetch(answer(200, { ok: true }));
    renderPage();
    fillAll();
    document.querySelector<HTMLInputElement>('input[name="website"]')!.value = "http://spam.example";
    press();
    await screen.findByRole("heading", { name: /Recebido/ });
    expect(posted(fetchMock).website).toBe("http://spam.example");
  });
});

describe("sending: when it fails", () => {
  const WA = "https://wa.me/553198121645?text=";

  it("on 502 says so calmly, keeps everything typed and offers one WhatsApp button with the same content", async () => {
    mockFetch(answer(502, { ok: false }));
    renderPage();
    fillAll();
    press();
    const box = await screen.findByRole("alert");
    expect(box).toHaveTextContent("Não conseguimos enviar agora. O que você escreveu continua aqui. Tente de novo em instantes ou envie pelo WhatsApp.");
    const wa = within(box).getByRole("link", { name: /Enviar pelo WhatsApp/ });
    expect(wa).toHaveAttribute("target", "_blank");
    expect(wa).toHaveAttribute("data-placement", "form");
    const message = decodeURIComponent(wa.getAttribute("href")!.slice(WA.length));
    expect(message).toBe(
      [
        "Olá! Os processos para a nossa conversa:",
        "",
        "Processo 1: orçamento de obra",
        "Vezes por mês: 120",
        "Pessoas e minutos: 3 pessoas, 40 min",
        "Voltam: 1 em cada 10",
        "Último erro: R$ 4 mil",
        "",
        "Processo 2: programação de entregas",
        "",
        "Algo mais: O orçamento é o que mais pesa.",
        "",
        "Nome: Maria Souza",
        "Empresa: Construtora Alfa",
        "Contato: (31) 98888-7777",
      ].join("\n"),
    );
    // Nothing else to press but the form's own button, which can try again.
    expect(screen.queryByRole("button", { name: /Copiar|e-mail/ })).toBeNull();
    expect(screen.queryByRole("link", { name: /Copiar|por e-mail/ })).toBeNull();
    expect(sendButton()).toBeEnabled();
    expect(input("nome").value).toBe("Maria Souza");
    expect(localStorage.getItem(STORAGE_KEY)).not.toBeNull();
    expect(document.querySelector("form")).not.toHaveAttribute("aria-busy", "true");
  });

  it("puts the partner on the fallback's last line", async () => {
    window.history.replaceState(null, "", "/processos?ref=magno");
    mockFetch(answer(502, { ok: false }));
    renderPage();
    fillAll();
    press();
    const wa = await screen.findByRole("link", { name: /Enviar pelo WhatsApp/ });
    expect(decodeURIComponent(wa.getAttribute("href")!)).toMatch(/Contato: \(31\) 98888-7777\n\n\(indicação de Magno\)$/);
  });

  it("on a network failure says the same, and a second try that works ends in the confirmation", async () => {
    const fetchMock = mockFetch(new TypeError("Failed to fetch"), answer(200, { ok: true }));
    renderPage();
    fillAll();
    press();
    expect(await screen.findByRole("alert")).toHaveTextContent("Não conseguimos enviar agora.");
    expect(fallback()).not.toBeNull();
    press();
    await screen.findByRole("heading", { name: /Recebido, Maria Souza/ });
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("on a 200 that is not the receiver's ok (the site's own page in its place) does not confirm", async () => {
    mockFetch(answer(200, "<!doctype html><title>AmiticIA</title>"));
    renderPage();
    fillAll();
    press();
    expect(await screen.findByRole("alert")).toHaveTextContent("Não conseguimos enviar agora.");
    expect(screen.queryByRole("heading", { name: /Recebido/ })).toBeNull();
  });

  it("on 429 asks to wait a minute, with the same fallback", async () => {
    mockFetch(answer(429, { ok: false }));
    renderPage();
    fillAll();
    press();
    expect(await screen.findByRole("alert")).toHaveTextContent("Muitos envios seguidos. Espere um minuto e tente de novo, ou envie pelo WhatsApp.");
    expect(fallback()).not.toBeNull();
  });

  it("on 400 marks the field the receiver named, and offers no fallback for something to correct", async () => {
    mockFetch(answer(400, { ok: false, error: "contato" }));
    renderPage();
    fillAll();
    press();
    await waitFor(() => expect(input("contato")).toHaveAttribute("aria-invalid", "true"));
    expect(screen.getByText("Informe um e-mail ou um WhatsApp com DDD, para respondermos.")).toBeInTheDocument();
    expect(document.activeElement).toBe(input("contato"));
    expect(alertBox()).toHaveTextContent("Confira os campos marcados.");
    expect(fallback()).toBeNull();
    expect(sendButton()).toBeEnabled();
  });

  it("on 400 for the second process's name, as the receiver writes it, marks that input", async () => {
    mockFetch(answer(400, { ok: false, error: "processos.1.nome" }));
    renderPage();
    fillAll();
    press();
    await waitFor(() => expect(input("p2-nome")).toHaveAttribute("aria-invalid", "true"));
    expect(screen.getByText("Dê um nome ao processo.")).toBeInTheDocument();
    expect(document.activeElement).toBe(input("p2-nome"));
  });

  it("on 400 for the body (unreadable, too big) says it could not send, with the WhatsApp way out", async () => {
    mockFetch(answer(400, { ok: false, error: "body" }));
    renderPage();
    fillAll();
    press();
    expect(await screen.findByRole("alert")).toHaveTextContent("Não conseguimos enviar agora.");
    expect(fallback()).not.toBeNull();
  });

  it("on 400 for a number of a process marks that number", async () => {
    mockFetch(answer(400, { ok: false, error: "processos[0].erro" }));
    renderPage();
    fillAll();
    press();
    await waitFor(() => expect(input("p1-erro")).toHaveAttribute("aria-invalid", "true"));
    expect(screen.getByText("Confira este campo.")).toBeInTheDocument();
  });

  it("on 400 for a field it does not have, says to check and keeps the way out open", async () => {
    mockFetch(answer(400, { ok: false, error: "website" }));
    renderPage();
    fillAll();
    press();
    expect(await screen.findByRole("alert")).toHaveTextContent("Não conseguimos aceitar o que foi escrito. Confira os campos e tente de novo.");
    expect(fallback()).not.toBeNull();
  });
});

describe("the page: the browser's storage", () => {
  it("saves every field as it is typed, under one key", () => {
    renderPage();
    type("empresa", "Alfa");
    type("p2-erro", "frete perdido");
    expect(JSON.parse(localStorage.getItem(STORAGE_KEY)!)).toMatchObject({ empresa: "Alfa", "p2-erro": "frete perdido", "p1-nome": "" });
  });

  it("brings the saved answers back, including a draft from before the form asked who writes", () => {
    localStorage.setItem(STORAGE_KEY, JSON.stringify({ "p1-nome": "orçamento de obra", "p2-casos": "300", contato: "ana@alfa.com.br" }));
    renderPage();
    expect(input("p1-nome").value).toBe("orçamento de obra");
    expect(input("p2-casos").value).toBe("300");
    expect(input("contato").value).toBe("ana@alfa.com.br");
    expect(input("nome").value).toBe("");
  });

  it("works when the store is unreadable or refuses to write, and still sends", async () => {
    localStorage.setItem(STORAGE_KEY, "{not json");
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new Error("blocked");
    });
    vi.spyOn(Storage.prototype, "removeItem").mockImplementation(() => {
      throw new Error("blocked");
    });
    const fetchMock = mockFetch(answer(200, { ok: true }));
    renderPage();
    expect(input("p1-nome").value).toBe("");
    fillAll();
    expect(input("p1-nome").value).toBe("orçamento de obra");
    press();
    await screen.findByRole("heading", { name: /Recebido, Maria Souza/ });
    expect(posted(fetchMock)).toEqual(POSTED);
  });
});
