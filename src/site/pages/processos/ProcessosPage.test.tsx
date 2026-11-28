import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, within } from "@testing-library/react";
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
const type = (label: RegExp | string, value: string) => fireEvent.change(screen.getByLabelText(label, { selector: "input" }), { target: { value } });
const input = (id: string) => document.getElementById(id) as HTMLInputElement;
const send = () => screen.getByRole("link", { name: /Enviar pelo WhatsApp/ });
const mail = () => screen.getByRole("link", { name: "Enviar por e-mail" });
const status = () => screen.getByRole("status");

// A click on a link would make jsdom try to navigate: stop it after React has seen the click.
const noNavigation = (e: Event) => e.preventDefault();
beforeEach(() => {
  localStorage.clear();
  document.addEventListener("click", noNavigation);
});
afterEach(() => {
  document.removeEventListener("click", noNavigation);
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe("the form page: the content", () => {
  it("opens with the form's title and lead, and shows the sections in order", () => {
    renderPage();
    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent("Antes da conversa: escolha dois processos");
    expect(document.querySelector("main")).toHaveTextContent(
      "A conversa é de 30 minutos, por vídeo, sobre um processo. Traga dois candidatos. Nos primeiros cinco minutos escolhemos o mais pesado e mapeamos só ele; o outro fica para uma segunda conversa.",
    );
    expect(screen.getAllByRole("heading", { level: 2 }).map((h) => h.textContent)).toEqual([
      "Sinais de um processo que custa caro",
      "Quatro lugares para procurar",
      "Quatro números, mesmo que de cabeça",
      "Anote aqui e envie para nós",
      "O mapa do processo em uma página, no mesmo dia",
    ]);
  });

  it("lists the four signs and says what does not fit", () => {
    renderPage();
    for (const sign of ["Repete toda semana", "Ocupa várias pessoas", "Erro custa dinheiro", "Vive no improviso"]) {
      expect(screen.getByRole("heading", { level: 3, name: sign })).toBeInTheDocument();
    }
    expect(screen.getByText("Não serve: o que acontece menos de uma vez por semana, ou toma poucas horas de uma pessoa só.")).toBeInTheDocument();
  });

  it("lists the four places with their examples, the same ones the home shows", () => {
    renderPage();
    const items = copy.places.items;
    expect(items.map((i) => i.title)).toEqual(["Repetir", "Ler e responder", "Decidir e planejar", "Operar"]);
    for (const item of items) {
      const heading = screen.getByRole("heading", { level: 3, name: item.title });
      expect(heading.parentElement).toHaveTextContent(item.text);
    }
    expect(brCopy.home.layout === "consulting" && brCopy.home.examples.items).toEqual(items);
  });

  it("lists the four numbers to have at hand, and what to open on the day", () => {
    renderPage();
    const numbers = screen.getByRole("heading", { level: 2, name: "Quatro números, mesmo que de cabeça" }).closest("section")!;
    expect(within(numbers).getAllByRole("listitem")).toHaveLength(4);
    expect(numbers).toHaveTextContent("Quanto custou o último erro.");
    expect(numbers).toHaveTextContent("No dia, deixe aberto na tela o último exemplo real desse processo");
  });

  // 28/11: the process's occurrence is a "vez", not a "caso": the same four questions, in plain words.
  it("asks the four numbers in plain words: how many times, how many people and minutes each time", () => {
    renderPage();
    const numbers = screen.getByRole("heading", { level: 2, name: "Quatro números, mesmo que de cabeça" }).closest("section")!;
    expect(within(numbers).getAllByRole("listitem").map((li) => li.querySelector("p")!.textContent)).toEqual([
      "Quantas vezes por mês, e no mês de pico.",
      "Quantas pessoas mexem nele, e quantos minutos cada vez toma.",
      "Quantos voltam ou dão retrabalho.",
      "Quanto custou o último erro.",
    ]);
    expect(screen.getByText("Ou todo dia. Quanto mais vezes, mais pesa.")).toBeInTheDocument();
    expect(document.querySelector("main")!.textContent).not.toMatch(/\bcasos?\b/i);
  });

  // The value stream map's data box under a process box: one list, four rows, each row a key cell, the
  // question and (from a tablet up) the blank to fill. The key and the blank are drawing only.
  it("draws the four numbers as a data box: a numbered row each, the keys hidden from assistive technology", () => {
    renderPage();
    const numbers = screen.getByRole("heading", { level: 2, name: "Quatro números, mesmo que de cabeça" }).closest("section")!;
    const box = numbers.querySelector("ol")!;
    const rows = within(box).getAllByRole("listitem");
    expect(rows).toHaveLength(4);
    rows.forEach((row, i) => {
      const [key, , blank] = Array.from(row.children);
      expect(key).toHaveTextContent(String(i + 1));
      expect(key).toHaveAttribute("aria-hidden", "true");
      expect(blank).toHaveAttribute("aria-hidden", "true");
    });
    // Phone: the row is key and question only; the blank shows from sm.
    expect(rows[0].className).toContain("grid-cols-[56px_minmax(0,1fr)]");
    expect(rows[0].children[2].className).toContain("hidden");
    expect(rows[0].children[2].className).toContain("sm:flex");
  });

  it("labels the form's fields as times and minutes each time, keeping the saved keys", () => {
    renderPage();
    expect(screen.getAllByLabelText("Vezes por mês")).toHaveLength(2);
    expect(screen.getAllByLabelText("Pessoas e minutos por vez")).toHaveLength(2);
    expect(input("p1-casos")).toBeInTheDocument();
  });

  it("says what the visitor receives, and that it costs nothing", () => {
    renderPage();
    expect(document.querySelector("main")).toHaveTextContent("até três pontos onde dá para cortar custo. Não custa nada.");
  });

  it("ends with a line for a visitor who has not talked to us: WhatsApp or e-mail", () => {
    renderPage();
    const main = document.querySelector("main")!;
    expect(main).not.toHaveTextContent("Responda na conversa do WhatsApp em que recebeu este link");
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
});

describe("the form page: the two cards", () => {
  it("has five fields for each process, with the form's examples as placeholders", () => {
    renderPage();
    expect(screen.getByRole("group", { name: "Processo 1" })).toBeInTheDocument();
    expect(screen.getByRole("group", { name: "Processo 2" })).toBeInTheDocument();
    expect(input("p1-nome")).toHaveAttribute("placeholder", "Ex.: orçamento de obra");
    expect(input("p2-nome")).toHaveAttribute("placeholder", "Ex.: programação de entregas");
    expect(input("p1-casos")).toHaveAttribute("inputmode", "numeric");
    expect(document.querySelectorAll("input")).toHaveLength(10);
  });

  it("starts empty and sends nothing: the WhatsApp link is the bare chat and the e-mail has no body", () => {
    renderPage();
    expect(send()).toHaveAttribute("href", "https://wa.me/553198121645");
    expect(mail()).toHaveAttribute("href", "mailto:contato@amiticia.com.br?subject=Processos%20para%20a%20conversa");
  });

  it("puts what is typed in both links as it types", () => {
    renderPage();
    fireEvent.change(input("p1-nome"), { target: { value: "orçamento de obra" } });
    fireEvent.change(input("p1-casos"), { target: { value: "120" } });
    const text = "Olá! Os processos para a nossa conversa:\n\nProcesso 1: orçamento de obra\nVezes por mês: 120";
    expect(send()).toHaveAttribute("href", `https://wa.me/553198121645?text=${encodeURIComponent(text)}`);
    expect(mail()).toHaveAttribute(
      "href",
      `mailto:contato@amiticia.com.br?subject=Processos%20para%20a%20conversa&body=${encodeURIComponent(text.replace(/\n/g, "\r\n"))}`,
    );
  });

  it("opens the WhatsApp link in a new tab and the e-mail in the mail program", () => {
    renderPage();
    expect(send()).toHaveAttribute("target", "_blank");
    expect(send()).toHaveAttribute("rel", "noopener noreferrer");
    expect(mail()).not.toHaveAttribute("target");
  });
});

describe("the form page: a partner's link", () => {
  afterEach(() => window.history.replaceState(null, "", "/"));

  it("adds the partner to what we receive, as the site's other WhatsApp buttons do", async () => {
    window.history.replaceState(null, "", "/processos?ref=magno");
    renderPage();
    fireEvent.change(input("p1-nome"), { target: { value: "orçamento" } });
    const text = "Olá! Os processos para a nossa conversa:\n\nProcesso 1: orçamento\n\n(indicação de Magno)";
    expect(await screen.findByRole("link", { name: /Enviar pelo WhatsApp/ })).toHaveAttribute(
      "href",
      `https://wa.me/553198121645?text=${encodeURIComponent(text)}`,
    );
    expect(decodeURIComponent(mail().getAttribute("href")!)).toContain("(indicação de Magno)");
  });

  it("adds nothing without the link", () => {
    renderPage();
    fireEvent.change(input("p1-nome"), { target: { value: "orçamento" } });
    expect(decodeURIComponent(send().getAttribute("href")!)).not.toContain("indicação");
  });
});

describe("the form page: sending", () => {
  it("asks for a name instead of opening an empty chat or an empty e-mail", () => {
    renderPage();
    for (const link of [send(), mail()]) {
      const clicked = fireEvent.click(link);
      expect(clicked).toBe(false); // preventDefault was called: no navigation
      expect(status()).toHaveTextContent("Preencha pelo menos o nome de um processo.");
    }
  });

  it("says what is opening once there is something to send", () => {
    renderPage();
    fireEvent.change(input("p1-nome"), { target: { value: "orçamento" } });
    fireEvent.click(send());
    expect(status()).toHaveTextContent("Abrindo o WhatsApp. Se não abrir, use Copiar o texto.");
    fireEvent.click(mail());
    expect(status()).toHaveTextContent("Abrindo o seu e-mail. Se não abrir, use Copiar o texto.");
  });

  it("copies the text, without the greeting, and says so", async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    vi.stubGlobal("navigator", { ...navigator, clipboard: { writeText } });
    renderPage();
    fireEvent.change(input("p1-nome"), { target: { value: "orçamento" } });
    fireEvent.click(screen.getByRole("button", { name: "Copiar o texto" }));
    expect(writeText).toHaveBeenCalledWith("Processo 1: orçamento");
    expect(await screen.findByText("Copiado. Cole na conversa do WhatsApp.")).toBeInTheDocument();
    expect(screen.getByLabelText("Texto para copiar")).not.toBeVisible();
  });

  it("shows the text to select when the browser has no clipboard", () => {
    vi.stubGlobal("navigator", { ...navigator, clipboard: undefined });
    renderPage();
    fireEvent.change(input("p1-nome"), { target: { value: "orçamento" } });
    fireEvent.click(screen.getByRole("button", { name: "Copiar o texto" }));
    const box = screen.getByLabelText("Texto para copiar") as HTMLTextAreaElement;
    expect(box).toBeVisible();
    expect(box.value).toBe("Processo 1: orçamento");
    expect(status()).toHaveTextContent("Selecione o texto abaixo e copie.");
  });

  it("shows the text to select when the clipboard refuses", async () => {
    vi.stubGlobal("navigator", { ...navigator, clipboard: { writeText: vi.fn().mockRejectedValue(new Error("denied")) } });
    renderPage();
    fireEvent.change(input("p1-nome"), { target: { value: "orçamento" } });
    fireEvent.click(screen.getByRole("button", { name: "Copiar o texto" }));
    expect(await screen.findByText("Selecione o texto abaixo e copie.")).toBeInTheDocument();
    expect(screen.getByLabelText("Texto para copiar")).toBeVisible();
  });

  it("asks for a name before copying an empty form", () => {
    renderPage();
    fireEvent.click(screen.getByRole("button", { name: "Copiar o texto" }));
    expect(status()).toHaveTextContent("Preencha pelo menos o nome de um processo.");
    expect(screen.getByLabelText("Texto para copiar")).not.toBeVisible();
  });
});

describe("the form page: the browser's storage", () => {
  it("saves every field as it is typed, under one key", () => {
    renderPage();
    fireEvent.change(input("p2-erro"), { target: { value: "frete perdido" } });
    expect(JSON.parse(localStorage.getItem(STORAGE_KEY)!)).toMatchObject({ "p2-erro": "frete perdido", "p1-nome": "" });
  });

  it("brings the saved answers back, and the links follow them", () => {
    localStorage.setItem(STORAGE_KEY, JSON.stringify({ "p1-nome": "orçamento de obra", "p2-casos": "300" }));
    renderPage();
    expect(input("p1-nome").value).toBe("orçamento de obra");
    expect(input("p2-casos").value).toBe("300");
    expect(decodeURIComponent(send().getAttribute("href")!)).toContain("Processo 1: orçamento de obra");
  });

  it("works when the store is unreadable or refuses to write", () => {
    localStorage.setItem(STORAGE_KEY, "{not json");
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new Error("blocked");
    });
    renderPage();
    expect(input("p1-nome").value).toBe("");
    fireEvent.change(input("p1-nome"), { target: { value: "orçamento" } });
    expect(input("p1-nome").value).toBe("orçamento");
    expect(decodeURIComponent(send().getAttribute("href")!)).toContain("Processo 1: orçamento");
  });
});
