import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { __resetAnalyticsForTests } from "../../analytics";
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
const choose = (name: string) => fireEvent.click(screen.getByRole("radio", { name }));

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
  contato: "5531988887777",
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
      "Escolha dois processos da sua empresa e nos mande alguns números antes da conversa. Assim chegamos preparados e, no mesmo dia da conversa, você recebe o mapa de um deles em uma página: onde trava, quanto custa e onde cortar.",
    );
    const steps = within(screen.getByRole("heading", { level: 1 }).closest("section")!).getAllByRole("listitem");
    expect(steps.map((s) => s.textContent)).toEqual([
      "1Escolha dois processoso guia abaixo ajuda",
      "2Preencha e toque em Enviaruns 5 minutos; números de cabeça servem",
    ]);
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
    expect(guide()).not.toHaveTextContent(/Só para ler|nada para preencher/);
    expect(guide().querySelector("input, textarea, button")).toBeNull();
    expect(guide().compareDocumentPosition(document.getElementById("anote")!) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it("lists the four signs and says what does not fit", () => {
    renderPage();
    for (const sign of ["Repete toda semana", "Ocupa várias pessoas", "Erro custa dinheiro", "Vive no improviso"]) {
      expect(within(guide()).getByRole("heading", { level: 4, name: sign })).toBeInTheDocument();
    }
    expect(
      screen.getByText("Deixe de fora o que acontece menos de uma vez por semana ou toma só algumas horas por mês de uma pessoa."),
    ).toBeInTheDocument();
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

  // The form asks the four numbers itself, so the guide does not list them again.
  it("does not repeat the four numbers: they are asked in the form", () => {
    renderPage();
    expect(guide().querySelector("ol")).toBeNull();
    expect(guide()).not.toHaveTextContent(/Quatro números|Quantas vezes por mês|No dia, deixe aberto/);
    expect(document.querySelector("main")!.textContent).not.toMatch(/\bcasos?\b/i);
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
    expect(document.querySelector("main")).toHaveTextContent(
      "Seus dados são tratados conforme a LGPD (Lei 13.709/2018): usamos só para preparar a nossa conversa e responder pelo canal que você escolheu, e não compartilhamos com terceiros. Anotamos também quando o link que enviamos é aberto, para saber a hora de falar com você.",
    );
    expect(document.querySelector("main")).not.toHaveTextContent(/Chega para a nossa equipe|Só a nossa equipe lê/);
  });

  // The site has no privacy page, so the LGPD line under the button links nowhere: no page is invented.
  it("says under the button, in small text, how the data is treated, and links to no privacy page because the site has none", () => {
    renderPage();
    const line = screen.getByText(/^Seus dados são tratados conforme a LGPD/);
    expect(line.tagName).toBe("P");
    expect(line.className).toContain("text-[13px]");
    expect(line.querySelector("a")).toBeNull();
    expect(line.textContent).not.toMatch(/Política de privacidade/);
    expect(sendButton().compareDocumentPosition(line) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it("asks in this order: process 1, process 2 (optional), something more, then who writes", () => {
    renderPage();
    const form = document.querySelector("form")!;
    const order = ["Processo 1", "Processo 2 (opcional)", "Algo mais?", "Você"].map((name) => {
      const el = name === "Algo mais?" ? screen.getByLabelText(name) : screen.getByRole("group", { name });
      return el;
    });
    for (let i = 1; i < order.length; i++) {
      expect(order[i - 1].compareDocumentPosition(order[i]) & Node.DOCUMENT_POSITION_FOLLOWING, `${i}`).toBeTruthy();
    }
    expect(form.contains(order[3])).toBe(true);
    // The send button comes after the last block.
    expect(order[3].compareDocumentPosition(sendButton()) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it("asks for who writes: name, company and a way to answer, all marked required", () => {
    renderPage();
    for (const [label, id, autocomplete] of [
      ["Seu nome", "nome", "name"],
      ["Empresa", "empresa", "organization"],
      ["Seu WhatsApp, com DDD", "contato", "tel"],
    ]) {
      const field = screen.getByLabelText(new RegExp(`^${label}`));
      expect(field, label).toBe(input(id));
      expect(field, label).toBeRequired();
      expect(field, label).toHaveAttribute("autocomplete", autocomplete);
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
    expect(screen.getAllByLabelText(/^Nome do processo/)).toHaveLength(2);
    expect(screen.getAllByLabelText("Vezes por mês")).toHaveLength(2);
    expect(screen.getAllByLabelText("Pessoas e minutos por vez")).toHaveLength(2);
    expect(screen.getAllByLabelText("Quantos dão retrabalho")).toHaveLength(2);
    expect(screen.getAllByLabelText("Custo do último erro")).toHaveLength(2);
    expect(screen.queryByLabelText(/Nome curto|Quantos voltam/)).toBeNull();
    expect(screen.getByLabelText("Algo mais?")).toBe(input("observacao"));
    expect(input("observacao")).not.toBeRequired();
  });

  it("asks the times a month in words, with the peak in the example, and shows no numeric keyboard for it", () => {
    renderPage();
    expect(input("p1-casos")).toHaveAttribute("placeholder", "Ex.: 120 (pico: 200)");
    expect(input("p2-casos")).toHaveAttribute("placeholder", "Ex.: 300 (pico: 450)");
    expect(input("p1-casos")).not.toHaveAttribute("inputmode");
    expect(input("p2-casos")).not.toHaveAttribute("inputmode");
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
    expect(
      Array.from(document.querySelectorAll("input:not([type=radio]), textarea")).every((el) => (el as HTMLInputElement).value === ""),
    ).toBe(true);
    expect(screen.getByRole("radio", { name: "WhatsApp" })).toBeChecked();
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

describe("the contact: WhatsApp or e-mail", () => {
  const radios = () => within(screen.getByRole("radiogroup", { name: "Como podemos responder" })).getAllByRole("radio");

  it("is a two-option choice, WhatsApp first and chosen", () => {
    renderPage();
    expect(radios().map((r) => (r.closest("label") as HTMLElement).textContent)).toEqual(["WhatsApp", "E-mail"]);
    expect(screen.getByRole("radio", { name: "WhatsApp" })).toBeChecked();
    expect(screen.getByRole("radio", { name: "E-mail" })).not.toBeChecked();
  });

  it("asks for the WhatsApp with its keyboard, autofill hint and example", () => {
    renderPage();
    const field = screen.getByLabelText(/^Seu WhatsApp, com DDD/);
    expect(field).toBe(input("contato"));
    expect(field).toHaveAttribute("type", "tel");
    expect(field).toHaveAttribute("inputmode", "tel");
    expect(field).toHaveAttribute("autocomplete", "tel");
    expect(field).toHaveAttribute("placeholder", "Ex.: (31) 99999-9999");
    expect(field).toBeRequired();
  });

  it("asks for the e-mail, with its own keyboard, autofill hint and example, once chosen", () => {
    renderPage();
    choose("E-mail");
    const field = screen.getByLabelText(/^Seu e-mail/);
    expect(field).toBe(input("contato"));
    expect(field).toHaveAttribute("type", "email");
    expect(field).toHaveAttribute("inputmode", "email");
    expect(field).toHaveAttribute("autocomplete", "email");
    expect(field).toHaveAttribute("placeholder", "Ex.: nome@empresa.com.br");
    expect(field).toBeRequired();
    expect(screen.queryByLabelText(/WhatsApp, com DDD/)).toBeNull();
  });

  it("shapes the number as it is typed, and keeps the last digit when a key is held down", () => {
    renderPage();
    type("contato", "3");
    expect(input("contato").value).toBe("(3");
    type("contato", "31988");
    expect(input("contato").value).toBe("(31) 988");
    type("contato", "31988887777");
    expect(input("contato").value).toBe("(31) 98888-7777");
    type("contato", "(31) 98888-77778");
    expect(input("contato").value).toBe("(31) 98888-7777");
  });

  it("lets a backspace go through the mask's symbols", () => {
    renderPage();
    type("contato", "(31) 9");
    type("contato", "(31) ");
    expect(input("contato").value).toBe("(31");
    type("contato", "(3");
    type("contato", "(");
    expect(input("contato").value).toBe("");
  });

  it("takes a number pasted with +55 or filled by the browser, and shows it without the country code", () => {
    renderPage();
    type("contato", "+55 31 98888-7777");
    expect(input("contato").value).toBe("(31) 98888-7777");
  });

  it("keeps both texts when the visitor switches back and forth, and saves the channel", () => {
    renderPage();
    type("contato", "31988887777");
    choose("E-mail");
    expect(input("contato").value).toBe("");
    type("contato", "ana@alfa.com.br");
    expect(JSON.parse(localStorage.getItem(STORAGE_KEY)!)).toMatchObject({ canal: "email", email: "ana@alfa.com.br", whatsapp: "(31) 98888-7777" });
    choose("WhatsApp");
    expect(input("contato").value).toBe("(31) 98888-7777");
  });

  it("posts the e-mail, as it was written, when that is the channel", async () => {
    const fetchMock = mockFetch(answer(200, { ok: true }));
    renderPage();
    fillAll();
    choose("E-mail");
    type("contato", "ana@alfa.com.br");
    press();
    await screen.findByRole("heading", { name: /Recebido/ });
    expect(posted(fetchMock)).toEqual({ ...POSTED, contato: "ana@alfa.com.br" });
  });

  it("asks to check the WhatsApp, or the e-mail, in its own words", () => {
    const fetchMock = mockFetch();
    renderPage();
    fillAll();
    type("contato", "3198");
    press();
    expect(input("contato")).toHaveAttribute("aria-invalid", "true");
    expect(input("contato")).toHaveAccessibleDescription("Confira o WhatsApp: DDD e número.");
    choose("E-mail");
    expect(input("contato")).not.toHaveAttribute("aria-invalid");
    type("contato", "ana@");
    press();
    expect(input("contato")).toHaveAccessibleDescription("Confira o e-mail.");
    expect(fetchMock).not.toHaveBeenCalled();
  });
});

describe("the page: what a link pre-fills", () => {
  it("fills the name and the company from ?nome= and ?empresa=, as text, and keeps ?ref=", async () => {
    window.history.replaceState(null, "", "/processos?nome=%20Maria%20Souza&empresa=Construtora%20Alfa&ref=magno");
    const fetchMock = mockFetch(answer(200, { ok: true }));
    renderPage();
    await waitFor(() => expect(input("nome").value).toBe("Maria Souza"));
    expect(input("empresa").value).toBe("Construtora Alfa");
    type("contato", "31988887777");
    type("p1-nome", "estoque");
    press();
    await screen.findByRole("heading", { name: /Recebido, Maria/ });
    expect(posted(fetchMock)).toMatchObject({ nome: "Maria Souza", empresa: "Construtora Alfa", ref: "magno" });
  });

  it("limits each to 80 characters and never reads markup", async () => {
    window.history.replaceState(null, "", `/processos?nome=${"a".repeat(200)}&empresa=${encodeURIComponent("<b>Alfa</b>")}`);
    renderPage();
    await waitFor(() => expect(input("nome").value).toHaveLength(80));
    expect(input("empresa").value).toBe("<b>Alfa</b>");
    expect(document.querySelector("b")).toBeNull();
  });

  it("lets a saved draft win over the link", async () => {
    localStorage.setItem(STORAGE_KEY, JSON.stringify({ nome: "Maria Souza", "p1-nome": "estoque" }));
    window.history.replaceState(null, "", "/processos?nome=Outra&empresa=Alfa");
    renderPage();
    await waitFor(() => expect(input("p1-nome").value).toBe("estoque"));
    expect(input("nome").value).toBe("Maria Souza");
    expect(input("empresa").value).toBe("Alfa");
  });
});

describe("the page: WhatsApp and language", () => {
  const MESSAGE = "Olá! Estou na página dos dois processos e tenho uma dúvida.";

  it("pre-fills the same question in the header, the questions line and the confirmation's link", async () => {
    mockFetch(answer(200, { ok: true }));
    renderPage();
    const href = "https://wa.me/553198121645?text=" + encodeURIComponent(MESSAGE);
    expect(copy.whatsappMessage).toBe(MESSAGE);
    for (const link of within(screen.getByRole("banner")).getAllByRole("link", { name: /Fale conosco/ })) {
      expect(link).toHaveAttribute("href", href);
    }
    expect(within(screen.getByText(/^Dúvidas\?/)).getByRole("link", { name: /^WhatsApp/ })).toHaveAttribute("href", href);
    fillAll();
    press();
    await screen.findByRole("heading", { name: /Recebido/ });
    expect(within(document.getElementById("anote")!).getByRole("link", { name: "WhatsApp" })).toHaveAttribute("href", href);
  });

  it("offers no language switch: the page is Brazilian only", () => {
    renderPage();
    expect(screen.queryByRole("link", { name: "Italiano" })).toBeNull();
    expect(screen.queryByRole("navigation", { name: /Idioma|idioma/ })).toBeNull();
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
    expect(screen.queryByText("Falta o seu nome.")).toBeNull();
    for (const id of ["empresa", "contato", "p1-nome"]) expect(input(id)).toHaveAttribute("aria-invalid", "true");
    expect(screen.getByText("Falta o nome da empresa.")).toBeInTheDocument();
    expect(screen.getByText("Confira o WhatsApp: DDD e número.")).toBeInTheDocument();
    expect(screen.getByText("Falta o nome do processo.")).toBeInTheDocument();
    expect(input("empresa")).toHaveAccessibleDescription("Falta o nome da empresa.");
    // The first wrong input in page order: the first process comes before who writes.
    expect(document.activeElement).toBe(input("p1-nome"));
    expect(alertBox()).toHaveTextContent("Confira os campos marcados.");
    expect(fallback()).toBeNull();
  });

  it("clears a field's mark as it is fixed, and the alert with the last one", () => {
    mockFetch();
    renderPage();
    press();
    expect(alertBox()).toBeInTheDocument();
    for (const [id, value] of [["nome", "Maria"], ["empresa", "Alfa"], ["contato", "31988887777"]]) type(id, value);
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

  it("does not take a phone with too few digits, or letters for a number", () => {
    const fetchMock = mockFetch();
    renderPage();
    fillAll();
    for (const bad of ["3333-444", "988887777", "Maria"]) {
      type("contato", bad);
      press();
      expect(input("contato"), bad).toHaveAttribute("aria-invalid", "true");
    }
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("limits every field to what the receiver takes", () => {
    renderPage();
    for (const el of Array.from(document.querySelectorAll<HTMLInputElement>("input[type=text], input[type=tel], textarea"))) {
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
    choose("E-mail");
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
    const title = await screen.findByRole("heading", { level: 2, name: "Recebido, Maria. Até a conversa." });
    expect(document.activeElement?.contains(title)).toBe(true);
    expect(document.querySelector("form")).toBeNull();
    expect(screen.queryByRole("button", { name: /Enviar/ })).toBeNull();
    expect(document.getElementById("anote")).toHaveTextContent(
      "Para a conversa: deixe aberto na tela um exemplo real do primeiro processo (o pedido, a planilha ou a conversa) e, se possível, chame o responsável para a nossa conversa.",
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
    await screen.findByRole("heading", { name: /Recebido, Maria\./ });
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
    expect(screen.getByText("Confira o WhatsApp: DDD e número.")).toBeInTheDocument();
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
    expect(screen.getByText("Falta o nome do processo.")).toBeInTheDocument();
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

  it("brings the saved answers back, the channel included", async () => {
    localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify({ "p1-nome": "orçamento de obra", "p2-casos": "300", canal: "email", email: "ana@alfa.com.br", whatsapp: "(31) 98888-7777" }),
    );
    renderPage();
    await waitFor(() => expect(input("p1-nome").value).toBe("orçamento de obra"));
    expect(input("p2-casos").value).toBe("300");
    expect(screen.getByRole("radio", { name: "E-mail" })).toBeChecked();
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
    await screen.findByRole("heading", { name: /Recebido, Maria\./ });
    expect(posted(fetchMock)).toEqual(POSTED);
  });
});

describe("the page: the open and start events", () => {
  const beaconBodies = (beacon: ReturnType<typeof vi.fn>) =>
    Promise.all(
      beacon.mock.calls.map(
        ([url, blob]: [string, Blob]) =>
          new Promise<unknown>((resolve) => {
            const reader = new FileReader();
            reader.onload = () => resolve({ url, type: blob.type, ...JSON.parse(String(reader.result)) });
            reader.readAsText(blob);
          }),
      ),
    );
  const stubBeacon = (impl: (url: string, data: Blob) => boolean = () => true) => {
    const beacon = vi.fn(impl);
    Object.defineProperty(navigator, "sendBeacon", { configurable: true, writable: true, value: beacon });
    return beacon;
  };

  it("sends one abriu on mount with the name and the company from the link, and nothing typed", async () => {
    window.history.replaceState(null, "", "/processos?nome=Teste&empresa=Exemplo&ref=Magno!");
    const beacon = stubBeacon();
    const fetchMock = mockFetch();
    renderPage();
    await waitFor(() => expect(input("nome").value).toBe("Teste"));
    expect(await beaconBodies(beacon)).toEqual([
      { url: "/api/processos/evento", type: "application/json", tipo: "abriu", nome: "Teste", empresa: "Exemplo", ref: "magno", canal: "", wh: "" },
    ]);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("sends an abriu without a name for a visit without a personal link", async () => {
    const beacon = stubBeacon();
    renderPage();
    expect(await beaconBodies(beacon)).toEqual([
      { url: "/api/processos/evento", type: "application/json", tipo: "abriu", nome: "", empresa: "", ref: "", canal: "", wh: "" },
    ]);
  });

  it("sends it once per page load: a re-render does not repeat it", async () => {
    const beacon = stubBeacon();
    const { rerender } = renderPage();
    rerender(
      <MemoryRouter initialEntries={["/processos"]} future={routerFuture}>
        <SiteRoutes />
      </MemoryRouter>,
    );
    type("nome", "Maria");
    expect(beacon).toHaveBeenCalledTimes(2); // abriu + comecou, not abriu twice
    expect((await beaconBodies(beacon)).map((b) => (b as { tipo: string }).tipo)).toEqual(["abriu", "comecou"]);
  });

  it("sends comecou once, on the first edit, with the link's identity and not what was typed", async () => {
    window.history.replaceState(null, "", "/processos?nome=Teste&empresa=Exemplo");
    const beacon = stubBeacon();
    renderPage();
    await waitFor(() => expect(input("nome").value).toBe("Teste"));
    expect(beacon).toHaveBeenCalledTimes(1); // the pre-fill is not an edit

    type("p1-nome", "orçamento de obra");
    type("p1-casos", "120");
    type("observacao", "algo");
    const sent = (await beaconBodies(beacon)) as { tipo: string; nome: string; empresa: string }[];
    expect(sent.map((b) => b.tipo)).toEqual(["abriu", "comecou"]);
    expect(sent[1]).toMatchObject({ nome: "Teste", empresa: "Exemplo" });
    expect(JSON.stringify(sent)).not.toContain("orçamento");
    expect(JSON.stringify(sent)).not.toContain("120");
  });

  it("counts the contact field and the channel switch as starting too", async () => {
    const beacon = stubBeacon();
    renderPage();
    choose("E-mail");
    expect(beacon).toHaveBeenCalledTimes(2);
  });

  it("never blocks the form: the beacon and the fallback both failing, the send still goes", async () => {
    window.history.replaceState(null, "", "/processos?nome=Maria%20Souza&empresa=Construtora%20Alfa");
    stubBeacon(() => {
      throw new Error("blocked");
    });
    const fetchMock = vi.fn((url: string) =>
      url === "/api/processos/evento" ? Promise.reject(new Error("offline")) : Promise.resolve(answer(200, { ok: true })),
    );
    vi.stubGlobal("fetch", fetchMock);
    renderPage();
    await waitFor(() => expect(input("nome").value).toBe("Maria Souza"));
    type("contato", "(31) 98888-7777");
    type("p1-nome", "orçamento de obra");
    press();
    await screen.findByRole("heading", { name: /Recebido, Maria/ });
    const urls = fetchMock.mock.calls.map((c) => c[0]);
    expect(urls.filter((u) => u === "/api/processos")).toHaveLength(1);
    expect(urls.filter((u) => u === "/api/processos/evento").length).toBeGreaterThan(0);
  });

  it("does not add a field or a cookie to what the form posts", async () => {
    stubBeacon();
    const fetchMock = mockFetch(answer(200, { ok: true }));
    renderPage();
    fillAll();
    press();
    await screen.findByRole("heading", { name: /Recebido, Maria/ });
    expect(posted(fetchMock)).toEqual(POSTED);
    expect(document.cookie).toBe("");
  });
});

describe("the page: Umami events", () => {
  beforeEach(__resetAnalyticsForTests);

  const recordEvents = () => {
    const track = vi.fn();
    vi.stubGlobal("umami", { track, identify: vi.fn() });
    return () => track.mock.calls.filter(([event]) => typeof event === "string");
  };

  it.each([1, 2])("tracks the first edit once and reports only the process count (%i) on success", async (count) => {
    const events = recordEvents();
    mockFetch(answer(200, { ok: true }));
    renderPage();
    expect(events()).toEqual([]);

    type("nome", "Maria Souza");
    type("empresa", "Construtora Alfa");
    expect(events()).toEqual([["processos-start", {}]]);

    type("contato", "(31) 98888-7777");
    type("p1-nome", "orçamento de obra");
    if (count === 2) type("p2-nome", "programação de entregas");
    press();
    await screen.findByRole("heading", { name: /Recebido, Maria/ });
    expect(events()).toEqual([["processos-start", {}], ["processos-submit", { processos: count }]]);
    expect(JSON.stringify(events())).not.toContain("Maria");
  });

  it.each([
    ["502", answer(502, { ok: false, error: "delivery" })],
    ["network", new TypeError("Failed to fetch")],
  ] as const)("reports only the failure reason when offering WhatsApp (%s)", async (reason, response) => {
    const events = recordEvents();
    mockFetch(response);
    renderPage();
    fillAll();
    press();

    await screen.findByRole("link", { name: /Enviar pelo WhatsApp/ });
    expect(events()).toEqual([["processos-start", {}], ["processos-submit-failed", { reason }]]);
    expect(JSON.stringify(events())).not.toContain("Maria");
  });

  it("does not report a fallback when the receiver marks a field to correct", async () => {
    const events = recordEvents();
    mockFetch(answer(400, { ok: false, error: "contato" }));
    renderPage();
    fillAll();
    press();

    await waitFor(() => expect(input("contato")).toHaveAttribute("aria-invalid", "true"));
    expect(events()).toEqual([["processos-start", {}]]);
  });
});
