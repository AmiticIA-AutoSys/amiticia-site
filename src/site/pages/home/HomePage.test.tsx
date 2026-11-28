import { readFileSync } from "node:fs";
import { routerFuture } from "../../router-future";
import { describe, expect, it } from "vitest";
import { fireEvent, render, screen, within } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { brCopy } from "../../copy/br";
import { itCopy } from "../../copy/it";
import { SitePageProvider } from "../../layout/page-context";
import { SiteRoutes } from "../../routes";
import { HomePage } from "./HomePage";
import { HowItWorksSection } from "./sections/HowItWorksSection";

const renderHome = () =>
  render(
    <MemoryRouter initialEntries={["/"]} future={routerFuture}>
      <SitePageProvider market="br" page="home">
        <HomePage copy={brCopy.home} />
      </SitePageProvider>
    </MemoryRouter>,
  );

const renderSite = (path = "/") =>
  render(
    <MemoryRouter initialEntries={[path]} future={routerFuture}>
      <SiteRoutes />
    </MemoryRouter>,
  );

const h2s = () => screen.getAllByRole("heading", { level: 2 }).map((h) => h.textContent);

// 14/11: the company's main work is consulting. The Brazilian home leads with the method and moves
// the products down, in the order the product owner agreed.
describe("Brazilian home, consulting first", () => {
  it("shows the sections in the agreed order", () => {
    renderHome();
    expect(h2s()).toEqual([
      "Onde a sua operação perde tempo e dinheiro?",
      "Você decide a cada passo",
      "O que já construímos",
      "Quem cuida do seu projeto",
      "É para a sua empresa?",
      "Vamos conversar?",
    ]);
  });

  it("has no technology list, no Power BI and no product-first sections", () => {
    const { container } = renderHome();
    for (const gone of [
      "Power BI",
      "Stack",
      "CI/CD",
      "RAG",
      "Self-hosted",
      "AI Engineering",
      "Projetos sob medida",
      "O que você ganha",
      "Nossos produtos",
      "Blueprint",
      "E-commerce",
      "SaaS",
    ]) {
      expect(container.textContent).not.toContain(gone);
    }
    expect(document.getElementById("sob-medida")).toBeNull();
  });
});

describe("home hero lead", () => {
  const TITLE = "IA funcionando no seu negócio.";
  const HIGHLIGHT = "Usamos IA para reduzir custos na sua empresa.";
  const LEAD = `${HIGHLIGHT} Mapeamos onde a operação perde tempo e dinheiro e redesenhamos o processo com a ferramenta certa para cada passo.`;
  const TAGLINE =
    "A primeira conversa é grátis: 30 minutos, por vídeo, sobre o processo que mais pesa, e você recebe o mapa dele no mesmo dia. Depois, a análise dos processos diz o que fazer e quanto custa.";
  const DESCRIPTION =
    "Usamos IA para reduzir custos na sua empresa: mapeamos onde a operação perde tempo e dinheiro e redesenhamos o processo. A primeira conversa é grátis.";

  const hero = () => screen.getByRole("heading", { level: 1 }).closest("section")!;

  it("keeps the card's phrase as its h1, full stop included", () => {
    renderHome();
    expect(screen.getByRole("heading", { level: 1 }).textContent).toBe(TITLE);
  });

  it("says in one sentence what the consulting does, its opening words highlighted", () => {
    renderHome();
    const lead = hero().querySelector("p.v2-lead")!;
    expect(lead.textContent).toBe(LEAD);
    expect(lead.querySelector("span")!.textContent).toBe(HIGHLIGHT);
  });

  it("names the free first conversation right under the lead", () => {
    renderHome();
    expect(hero().querySelector("p.v2-lead")!.nextElementSibling!.textContent).toBe(TAGLINE);
  });

  it("offers the WhatsApp button and a link to the form that picks two processes", () => {
    renderHome();
    expect(within(hero()).getByRole("link", { name: /Marcar a conversa/ })).toHaveAttribute(
      "href",
      expect.stringContaining("https://wa.me/"),
    );
    expect(within(hero()).getByRole("link", { name: "Escolher os processos" })).toHaveAttribute("href", "/processos");
    expect(within(hero()).queryByRole("link", { name: "Ver como funciona" })).toBeNull();
  });

  it("drops the old lead, the old title and the jargon", () => {
    renderHome();
    for (const gone of ["Colocamos a inteligência", "que Escala", "Temos um produto", "Data & AI Ops", "para sua dor", "self-hosted"]) {
      expect(hero().textContent).not.toContain(gone);
    }
  });

  it("repeats the phrase in the footer, under the brand", () => {
    renderSite();
    const footer = screen.getByRole("contentinfo");
    expect(within(footer).getByText(TITLE).tagName).toBe("P");
    expect(footer.textContent).not.toContain("Data & AI Ops");
  });

  it("carries the phrase in the page title and the offer in the description", () => {
    expect(brCopy.home.meta.title).toBe("AmiticIA - IA funcionando no seu negócio");
    expect(brCopy.home.meta.description).toBe(DESCRIPTION);
  });

  it("gives the fallback head of index.html the same title and description", () => {
    const html = readFileSync("index.html", "utf8");
    expect(html).toContain("<title>AmiticIA - IA funcionando no seu negócio</title>");
    expect(html).toContain('<meta property="og:title" content="AmiticIA - IA funcionando no seu negócio" />');
    expect(html).toContain(`<meta name="description" content="${DESCRIPTION}" />`);
    expect(html).toContain(`<meta property="og:description" content="${DESCRIPTION}" />`);
  });
});

// 17/11: many owners do not know what can be automated. Concrete examples come before the method.
describe("examples of where the work starts", () => {
  const section = () => document.getElementById("onde-ajuda") as HTMLElement;

  it("comes between the hero and how it works, with the form's four places", () => {
    renderHome();
    const hero = screen.getByRole("heading", { level: 1 }).closest("section")!;
    const how = document.getElementById("como-trabalhamos")!;
    expect(hero.compareDocumentPosition(section()) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(section().compareDocumentPosition(how) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(within(section()).getByRole("heading", { level: 2 })).toHaveTextContent("Onde a sua operação perde tempo e dinheiro?");
    expect(within(section()).getAllByRole("listitem")).toHaveLength(4);
  });

  it("tells the reader the work goes beyond office tasks, from repeating to operating", () => {
    renderHome();
    expect(section()).toHaveTextContent("Não é só serviço de escritório.");
    const places = within(section()).getAllByRole("listitem");
    expect(places.map((li) => within(li).getByRole("heading", { level: 3 }).textContent)).toEqual([
      "Repetir",
      "Ler e responder",
      "Decidir e planejar",
      "Operar",
    ]);
    expect(places[0]).toHaveTextContent("Copiar de um sistema para outro, conferir pedido ou nota, juntar planilhas, cobrar retorno.");
    expect(places[3]).toHaveTextContent("Máquina parada, sobra e refugo, contar o que há no pátio, carga ou entrega errada, medir o que foi feito na obra.");
  });

  // 28/11: the home and the form are one story; the places are written once and the page shows the same four.
  it("shows the same four places, word for word, as the form page", () => {
    expect(brCopy.home.layout === "consulting" && brCopy.home.examples.items).toEqual(brCopy.processos!.places.items);
  });

  it("ends in a button to the form that picks two processes", () => {
    renderHome();
    expect(within(section()).getByRole("link", { name: "Escolher os dois processos" })).toHaveAttribute("href", "/processos");
  });

  it("says the work starts with one and the others come one at a time", () => {
    renderHome();
    expect(section().textContent).toContain("Começamos pelo que mais pesa. Os outros ficam para depois, um de cada vez, se você quiser.");
    expect(section().textContent).not.toContain("Não se viu na lista");
  });
});

// 17/11: no sentence promises a finished job in a fixed time. "Duas semanas" only appears as the
// size of a stage, and the first screen and the description carry no duration for the build.
describe("no promise a client could throw back", () => {
  it("keeps 'duas semanas' out of the first screen and the description", () => {
    renderHome();
    const hero = screen.getByRole("heading", { level: 1 }).closest("section")!;
    expect(hero.textContent).not.toContain("duas semanas");
    expect(brCopy.home.meta.description).not.toContain("duas semanas");
  });

  // 28/11: the stages of the construction are described as stages, with no length. The card "Nem tudo
  // cabe em duas semanas" is gone from the Brazilian page, and no other line says two weeks either.
  it("does not say 'duas semanas' anywhere on the Brazilian home, in the copy or on the page", () => {
    const { container } = renderHome();
    expect(container.textContent).not.toMatch(/duas semanas/i);
    expect(JSON.stringify(brCopy.home)).not.toMatch(/duas semanas/i);
  });

  it("never says a routine is working in two weeks", () => {
    expect(JSON.stringify(brCopy.home)).not.toMatch(/funcionando em duas semanas|fim da segunda semana|Semana 2/);
  });
});

describe("how it works", () => {
  const section = () => document.getElementById("como-trabalhamos") as HTMLElement;
  const steps = () => within(section()).getAllByRole("listitem").filter((li) => li.parentElement?.tagName === "OL");

  it("has three numbered steps: the diagnosis, the process analysis, the construction", () => {
    renderHome();
    expect(within(section()).getByRole("heading", { level: 2 })).toHaveTextContent("Você decide a cada passo");
    expect(steps()).toHaveLength(3);
    expect(steps().map((li) => within(li).getByRole("heading", { level: 3 }).textContent)).toEqual([
      "Diagnóstico",
      "Análise dos processos",
      "Construção",
    ]);
  });

  it("says how long each step takes, and that only the diagnosis is free and by video", () => {
    renderHome();
    const [diagnosis, analysis, build] = steps();
    expect(diagnosis).toHaveTextContent("30 minutos, por vídeo");
    expect(diagnosis).toHaveTextContent("Grátis");
    expect(analysis).toHaveTextContent("Escopo e preço fechados antes de começar");
    expect(build).toHaveTextContent("Em etapas");
    expect(analysis).not.toHaveTextContent("Grátis");
    expect(build).not.toHaveTextContent("Grátis");
  });

  it("says what the client receives at each step", () => {
    renderHome();
    for (const li of steps()) {
      expect(li).toHaveTextContent("Você recebe");
    }
    expect(steps()[0]).toHaveTextContent("No mesmo dia, o mapa desse processo em uma página");
    expect(steps()[1]).toHaveTextContent("um parecer: implantar, testar, aprofundar ou não seguir. Com o prazo e o preço de cada etapa.");
    expect(steps()[2]).toHaveTextContent("No fim de cada etapa: o que foi combinado por escrito, funcionando na sua empresa.");
  });

  // 28/11: the fear is a client saying "you promised two weeks". The construction step itself says the
  // project comes in stages, each with its delivery, deadline and price in writing, and that the client
  // decides at each one whether it goes on: so no separate card for the bigger job.
  it("says in the construction step that the project comes in stages the client decides one by one", () => {
    renderHome();
    expect(steps()[2]).toHaveTextContent(
      "O projeto vem dividido em etapas, cada uma com entrega, prazo e preço por escrito, e você decide a cada uma se segue.",
    );
    expect(section()).not.toHaveTextContent("Quando o trabalho é maior");
    expect(section()).not.toHaveTextContent("Nem tudo cabe");
    expect(within(section()).getAllByRole("heading", { level: 3 }).map((h) => h.textContent)).toEqual([
      "Diagnóstico",
      "Análise dos processos",
      "Construção",
      "Acompanhamento mensal",
    ]);
  });

  // The note is optional in the type, not deleted: a copy that sets it still gets its card, right after the steps.
  it("still renders the bigger-job card for a copy that sets it", () => {
    if (brCopy.home.layout !== "consulting") throw new Error("the Brazilian home is the consulting layout");
    const larger = { when: "Quando é maior", title: "Um trabalho maior", body: "Vem dividido em etapas." };
    render(
      <MemoryRouter initialEntries={["/"]} future={routerFuture}>
        <SitePageProvider market="br" page="home">
          <HowItWorksSection copy={{ ...brCopy.home.howItWorks, larger }} />
        </SitePageProvider>
      </MemoryRouter>,
    );
    const card = screen.getByRole("heading", { level: 3, name: "Um trabalho maior" });
    expect(card.closest("section")!.querySelector("ol")!.compareDocumentPosition(card) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(card.closest("div")).toHaveTextContent("Vem dividido em etapas.");
  });

  it("uses 'passo' for the three steps and 'etapa' only for the slices of the construction", () => {
    renderHome();
    const [diagnosis, analysis] = steps();
    expect(within(section()).getByRole("heading", { level: 2 }).textContent).toContain("passo");
    expect(diagnosis).not.toHaveTextContent(/etapa/i);
    expect(analysis).not.toHaveTextContent(/passo/i);
  });

  // 17/11, the product owner: the site stays clean. Contract terms for edge cases (a change of
  // scope, a client's delay, the monthly fee, training) belong in the written proposal, not here.
  it("keeps the contract terms for edge cases off the page", () => {
    expect(JSON.stringify(brCopy.home)).not.toMatch(/mensalidade|vira outra etapa|acessos, documentos|chega a tempo|treinad|hospedagem/i);
  });

  it("offers the monthly follow-up right after the steps", () => {
    renderHome();
    const followUp = within(section()).getByRole("heading", { level: 3, name: "Acompanhamento mensal" }).closest("div")!;
    expect(section().querySelector("ol")!.compareDocumentPosition(followUp) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(section()).toHaveTextContent("Depois da entrega");
    expect(followUp).toHaveTextContent("Acompanhamos o que ficou funcionando, ajustamos o que for preciso e, quando você quiser, partimos para o próximo serviço.");
  });

  // Whether a price appears on the site is Andre's call, not decided: no number until he says so.
  it("says when each price is known, with no number", () => {
    renderHome();
    expect(brCopy.home.layout === "consulting" && brCopy.home.howItWorks.price.claim.value).toBeNull();
    expect(section()).toHaveTextContent(
      "O preço da análise dos processos você fica sabendo na conversa, com o escopo fechado. O de cada etapa vem na análise, antes de você contratar.",
    );
  });
});

describe("what we have already built", () => {
  const productsSection = () => screen.getByRole("region", { name: "O que já construímos" });

  const saiuCard = () =>
    within(productsSection()).getByRole("link", { name: "Conhecer o Saiu no DOU (abre em nova aba)" });

  it("comes after how it works, with a one-line lead", () => {
    renderHome();
    const how = document.getElementById("como-trabalhamos")!;
    expect(how.compareDocumentPosition(productsSection()) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(productsSection()).toHaveTextContent(
      "Duas ferramentas nossas, já no ar. Quando o WaHub resolve o seu caso, começamos por ele, sem construir do zero.",
    );
  });

  it("has exactly two cards, WaHub first, each one a single link", () => {
    renderHome();
    const links = within(productsSection()).getAllByRole("link");
    expect(links.map((l) => l.getAttribute("href"))).toEqual(["/wahub", "https://saiunodou.com.br"]);
    expect(within(productsSection()).getAllByRole("heading", { level: 3 })).toHaveLength(2);
  });

  it("keeps the WaHub card inside the site, in the same tab, with its own text", () => {
    renderHome();
    const wahub = within(productsSection()).getByRole("link", { name: "Conhecer o WaHub" });
    expect(wahub).toHaveAttribute("href", "/wahub");
    expect(wahub).not.toHaveAttribute("target");
    expect(wahub).toHaveAccessibleDescription(
      "Seu time inteiro atendendo no mesmo número do WhatsApp Um assistente de IA atende cada contato na hora, descobre o que a pessoa quer e entrega o lead organizado para o seu time vender.",
    );
  });

  it("makes the whole Saiu no DOU card open its own site in a new tab", () => {
    renderHome();
    const card = saiuCard();
    expect(card).toHaveAttribute("href", "https://saiunodou.com.br");
    expect(card).toHaveAttribute("target", "_blank");
    expect(card).toHaveAttribute("rel", "noopener noreferrer");
  });

  it("gives Saiu no DOU the same anatomy as WaHub: name, title, description and call to action", () => {
    renderHome();
    const card = saiuCard();
    expect(within(card).getByText("Saiu no DOU")).toBeInTheDocument();
    expect(
      within(card).getByRole("heading", { level: 3, name: "Busca pública e gratuita no Diário Oficial da União" }),
    ).toBeInTheDocument();
    expect(card).toHaveAccessibleDescription(
      "Busca pública e gratuita no Diário Oficial da União Portarias, editais, nomeações, aposentadorias e concursos: cada resultado leva à publicação oficial no DOU.",
    );
    expect(card).toHaveTextContent("Conhecer o Saiu no DOU");
  });

  it("draws the Saiu no DOU search as a decorative illustration with fictional labels", () => {
    renderHome();
    const illustration = saiuCard().querySelector('[aria-hidden="true"]');
    expect(illustration).not.toBeNull();
    for (const label of ["concurso público", "Seção 3", "Seção 2", "Portaria de nomeação", "Órgão Exemplo"]) {
      expect(illustration).toHaveTextContent(label);
    }
    expect(illustration).toHaveTextContent("Edital de concurso público");
    // Hidden from assistive technology: only the call to action names the card.
    expect(within(saiuCard()).queryByText("Portaria de nomeação")).toBeInTheDocument();
    expect(saiuCard()).not.toHaveAccessibleName(expect.stringContaining("Portaria"));
  });

  it("offers no WhatsApp link inside the section", () => {
    renderHome();
    const hrefs = within(productsSection()).getAllByRole("link").map((l) => l.getAttribute("href") ?? "");
    expect(hrefs.filter((h) => h.includes("wa.me"))).toEqual([]);
  });
});

describe("Saiu no DOU in the site navigation", () => {
  const expectNewTabLink = (link: HTMLElement) => {
    expect(link).toHaveAttribute("href", "https://saiunodou.com.br");
    expect(link).toHaveAttribute("target", "_blank");
    expect(link).toHaveAttribute("rel", "noopener noreferrer");
  };

  it("is in the footer, and says it opens in a new tab", () => {
    renderSite();
    const footer = screen.getByRole("contentinfo");
    expectNewTabLink(within(footer).getByRole("link", { name: "Saiu no DOU (abre em nova aba)" }));
    expect(within(footer).getByRole("link", { name: "WaHub" })).toHaveAttribute("href", "/wahub");
  });

  it("follows WaHub in the mobile menu, and says it opens in a new tab", () => {
    renderSite();
    fireEvent.click(screen.getByRole("button", { name: brCopy.common.menu.open }));
    const links = within(screen.getByRole("dialog")).getAllByRole("link");
    const names = links.map((a) => a.textContent ?? "");
    expect(names.indexOf("Saiu no DOU (abre em nova aba)")).toBe(names.indexOf("WaHub") + 1);
    expectNewTabLink(links[names.indexOf("Saiu no DOU (abre em nova aba)")]);
  });

  it("follows WaHub in the header's product list, as an external entry", () => {
    expect(brCopy.common.nav.products.items).toEqual([
      { label: "WaHub", to: "/wahub" },
      { label: "Saiu no DOU", to: "https://saiunodou.com.br", external: true },
    ]);
  });
});

describe("the Brazilian menu", () => {
  it("points every anchor at a section the home really has, in page order", () => {
    renderHome();
    const anchors = brCopy.common.nav.links.map((l) => l.to);
    expect(anchors).toEqual(["/#como-trabalhamos", "/#quem-somos", "/#para-quem-e"]);
    for (const to of anchors) {
      expect(document.getElementById(to.slice(2))).not.toBeNull();
    }
  });
});

describe("the proof: who comes to your company", () => {
  const about = () => document.getElementById("quem-somos") as HTMLElement;
  const BODY =
    "A nossa base é a computação científica, onde o programa precisa dar a resposta certa. É com esse cuidado que a solução é construída: para funcionar no dia a dia da sua empresa e não virar dor de cabeça lá na frente.";

  // 17/11: "um cliente pagante" told the reader how many clients there are. The tile says the
  // product is in use and counts nothing.
  it("says WaHub is in daily use, counting no clients and naming no client or amount", () => {
    renderHome();
    const tile = within(about()).getByText("o WaHub, atendendo pelo WhatsApp no dia a dia").closest("li")!;
    expect(tile).toHaveTextContent("Em uso");
    expect(JSON.stringify(brCopy.home)).not.toMatch(/pagante|um cliente|\bclientes\b/i);
    expect(about().textContent).not.toMatch(/R\$|\bPRV\b|por mês/i);
  });

  it("says who takes care of the project, speaking as the company, and repeats no date from the tiles", () => {
    renderHome();
    expect(within(about()).getByRole("heading", { level: 2 })).toHaveTextContent("Quem cuida do seu projeto");
    expect(about()).toHaveTextContent(
      "A mesma equipe conversa com você, entende como a sua empresa funciona e constrói a solução. Do começo ao fim.",
    );
    const paragraphs = Array.from(about().querySelectorAll("p")).map((p) => p.textContent);
    expect(paragraphs).toContain(BODY);
    expect(about().textContent).not.toContain("desde 2020");
    expect(BODY).not.toMatch(/2006|trabalhamos/);
  });

  it("keeps the experience tiles, told as the team's, without the HPC jargon", () => {
    renderHome();
    expect(about()).toHaveTextContent("redes neurais na equipe, bem antes do ChatGPT");
    expect(about()).toHaveTextContent("de experiência da equipe em desenvolvimento de software");
    expect(about().textContent).not.toContain("HPC");
  });

  it("lays the three tiles out as the Italian home does: the first spans both columns", () => {
    renderHome();
    const tiles = within(about()).getAllByRole("listitem");
    expect(tiles).toHaveLength(3);
    expect(tiles[0]).toHaveClass("sm:col-span-2");
    expect(tiles[1]).not.toHaveClass("sm:col-span-2");
    expect(tiles[2]).not.toHaveClass("sm:col-span-2");
  });
});

describe("the Brazilian home names and shows no person", () => {
  it("has no image of a person, no figure and no André in the page", () => {
    const { container } = renderHome();
    expect(container.querySelector("#quem-somos img, #quem-somos figure, #quem-somos figcaption")).toBeNull();
    expect(container.innerHTML).not.toMatch(/\bandr[eé](?![\p{L}])/iu);
    expect(container.querySelectorAll("img[alt*='Foto' i], img[src*='andre']")).toHaveLength(0);
  });

  it("carries no person in the copy", () => {
    expect(JSON.stringify(brCopy.home)).not.toMatch(/\bandr[eé](?![\p{L}])/iu);
    expect("photo" in brCopy.home.about).toBe(false);
  });
});

describe("who it is for, and who it is not for", () => {
  const section = () => document.getElementById("para-quem-e") as HTMLElement;
  const list = (title: string) =>
    within(within(section()).getByRole("heading", { level: 3, name: title }).closest("div")!).getAllByRole("listitem");

  it("comes after the proof and lists the form's four signs, then three who it is not for", () => {
    renderHome();
    const about = document.getElementById("quem-somos")!;
    expect(about.compareDocumentPosition(section()) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(list("Para quem é")).toHaveLength(4);
    expect(list("Para quem não é")).toHaveLength(3);
  });

  // 28/11: the signs are the form's, one line each, in the form's order and words.
  it("says who it is for with the form's four signs, one line each", () => {
    renderHome();
    expect(list("Para quem é").map((li) => li.textContent)).toEqual([
      "Repete toda semana, ou todo dia: quanto mais vezes, mais pesa.",
      "Ocupa várias pessoas: horas de mais de uma pessoa, ou de alguém caro.",
      "Erro custa dinheiro: retrabalho, atraso, multa, cliente perdido.",
      "Vive no improviso: papel, WhatsApp, e-mail, planilha, ou digitado duas vezes.",
    ]);
    const titles = brCopy.processos!.signs.items.map((s) => s.title);
    list("Para quem é").forEach((li, i) => expect(li.textContent!.startsWith(titles[i])).toBe(true));
  });

  it("turns away a plain site, what the form says does not fit, and the hope that AI replaces the team", () => {
    renderHome();
    expect(list("Para quem não é").map((li) => li.textContent)).toEqual([
      "Quem procura só um site ou uma loja virtual.",
      "Quem só tem processos que acontecem menos de uma vez por semana, ou que tomam poucas horas de uma pessoa só.",
      "Quem espera que a IA substitua a equipe inteira.",
    ]);
  });
});

describe("home closing", () => {
  it("asks for the free conversation on WhatsApp, and points to the two processes to bring", () => {
    renderHome();
    const closing = screen.getByRole("heading", { level: 2, name: "Vamos conversar?" }).parentElement!;
    expect(closing).toHaveTextContent(
      "Você marca pelo WhatsApp e a conversa é por vídeo: 30 minutos, sem custo. No mesmo dia você recebe o mapa do processo em uma página. Se quiser adiantar, escolha antes os dois processos que mais pesam.",
    );
    expect(within(closing).getByRole("link", { name: /Marcar a conversa/ })).toHaveAttribute(
      "href",
      expect.stringContaining("https://wa.me/"),
    );
  });
});

// Three decisions are Andre's and not taken (16/11): price on the site, which CNPJ, whether the city
// appears. Until he decides, the Brazilian home carries none of them, and none of what a client pays.
describe("what the Brazilian home must not say yet", () => {
  const copyText = JSON.stringify(brCopy.home) + JSON.stringify(brCopy.common);

  it("has no price: no R$ and no amount in the copy or the rendered page", () => {
    const { container } = renderSite();
    expect(copyText).not.toMatch(/R\$|reais|\bmil\b/i);
    expect(container.textContent).not.toMatch(/R\$|reais/i);
  });

  it("has no CNPJ", () => {
    const { container } = renderSite();
    expect(container.textContent).not.toMatch(/CNPJ|\d{2}\.\d{3}\.\d{3}\/\d{4}-\d{2}/);
  });

  it("names no city or region", () => {
    const { container } = renderSite();
    expect(container.textContent).not.toMatch(/Lagoa Santa|Belo Horizonte|\bBH\b|Vetor Norte|Confins|Vespasiano|Minas/);
  });

  it("writes plain Portuguese: no em dash or en dash in the home copy", () => {
    expect(JSON.stringify(brCopy.home)).not.toMatch(/[—–]/);
  });
});

describe("home hero illustration", () => {
  const brHero = () => screen.getByRole("heading", { level: 1 }).closest("section")!;

  // The drawing is decoration; the words in it are real text. What a screen reader gets is the map as a
  // named group with each flow as a list of its steps, and none of the arrows, triangles or ladders.
  it("is a named group whose steps a screen reader can read, with the drawing hidden from it", () => {
    renderHome();
    const hero = brHero();
    const illustration = hero.querySelector("[data-hero-illustration]") as HTMLElement;
    expect(illustration).not.toBeNull();
    expect(illustration).not.toHaveAttribute("aria-hidden");
    expect(within(hero).getByRole("group", { name: "Pedido de cliente, do e-mail ao faturamento" })).toBe(illustration);
    const [today, redesigned] = within(illustration).getAllByRole("list");
    expect(within(today).getAllByRole("listitem")).toHaveLength(5);
    expect(within(redesigned).getAllByRole("listitem")).toHaveLength(4);
    expect(today).toHaveTextContent("Conferido à mão com a planilha");
    expect(today).toHaveTextContent("trava aqui");
    expect(today).toHaveTextContent("retrabalho");
    expect(redesigned).toHaveTextContent("Pessoa aprova");
    // Every drawn shape is hidden from assistive technology.
    for (const svg of illustration.querySelectorAll("svg")) expect(svg.closest('[aria-hidden="true"]') ?? svg).toHaveAttribute("aria-hidden", "true");
    // The ladders are drawing only: their labels are not announced.
    for (const label of within(illustration).getAllByText(/^(espera|trabalho)$/)) expect(label.closest('[aria-hidden="true"]')).not.toBeNull();
    // The only heading in the hero is the h1: the card's title is not a heading.
    expect(within(hero).getAllByRole("heading").map((h) => h.tagName)).toEqual(["H1"]);
  });

  it("draws the process map: labelled as an example, with Hoje and Depois", () => {
    renderHome();
    const map = brHero().querySelector("[data-process-map]") as HTMLElement;
    expect(map).not.toBeNull();
    const home = brCopy.home;
    if (home.layout !== "consulting") throw new Error("the Brazilian home is the consulting layout");
    const { processMap } = home.hero;
    expect(within(map).getByText("Mapa do processo · exemplo")).toBeInTheDocument();
    expect(within(map).getByText("Pedido de cliente, do e-mail ao faturamento")).toBeInTheDocument();
    expect(within(map).getByText("Hoje")).toBeInTheDocument();
    expect(within(map).getByText("Depois")).toBeInTheDocument();
    for (const s of processMap.before.steps) expect(within(map).getByText(s.text)).toBeInTheDocument();
    for (const s of processMap.after.steps) {
      expect(within(map).getByText(s.text)).toBeInTheDocument();
      expect(within(map).getByText(s.tool)).toBeInTheDocument();
    }
    // The redesigned flow names tools beyond a chatbot.
    for (const tool of ["IA lê o pedido", "Integração", "Pessoa aprova", "Painel"]) {
      expect(within(map).getByText(tool)).toBeInTheDocument();
    }
  });

  // The vocabulary of a value stream map: where it stalls is a kaizen burst on that step, the rework
  // is a loop back to the step it returns to, work waits in inventory triangles, and under each flow
  // runs the timeline ladder, labelled with two words.
  it("draws it as a value stream map: kaizen burst, rework loop, queues and the ladders", () => {
    renderHome();
    const map = brHero().querySelector("[data-process-map]") as HTMLElement;
    const [today, redesigned] = within(map).getAllByRole("list");
    // The step that stalls carries the burst, and only it.
    expect(within(map).getAllByText("trava aqui")).toHaveLength(1);
    const stalled = within(map).getByText("trava aqui").closest("li")!;
    expect(stalled).toHaveTextContent("Conferido à mão com a planilha");
    expect(stalled.querySelector("polygon")).not.toBeNull();
    // The rework sits on the step that sends work back, and the loop runs from it back to step 2.
    expect(within(map).getAllByText("retrabalho")).toHaveLength(1);
    const reworking = within(map).getByText("retrabalho").closest("li")!;
    expect(reworking).toHaveTextContent("Volta para o cliente com erro");
    const items = within(today).getAllByRole("listitem");
    const loops = items.map((li) => li.querySelectorAll(".vsm-fade.border-l-2").length);
    expect(loops).toEqual([0, 1, 1, 1, 0]);
    expect(items[1].querySelector("svg path[d^='M0 1']")).not.toBeNull(); // the arrowhead, into step 2
    // Hoje has its queues, Depois at most one.
    expect(within(today).getAllByText("fila").length).toBeGreaterThanOrEqual(2);
    expect(within(redesigned).queryAllByText("fila").length).toBeLessThanOrEqual(1);
    // Two flows, two ladders, each labelled with the same two words and no number.
    expect(within(map).getAllByText("espera")).toHaveLength(2);
    expect(within(map).getAllByText("trabalho")).toHaveLength(2);
  });

  it("promises nothing: no money, no hours, no percentage and no client in the map", () => {
    renderHome();
    // The card, not the <style> beside it.
    const text = (brHero().querySelector("[data-process-map] > div") as HTMLElement).textContent!;
    expect(text).not.toMatch(/R\$|reais|\d+\s*%|\bhoras?\b|\bmin(utos?)?\b|\d{2,}/i);
  });

  it("does not show the WaHub chat or its lead card", () => {
    renderHome();
    const hero = brHero();
    for (const gone of ["Ricardo", "Lead qualificado", "óculos", "online", "Caso organizado"]) {
      expect(hero.textContent).not.toContain(gone);
    }
  });
});

describe("the retired product", () => {
  it("appears nowhere on the rendered home, header and footer included", () => {
    const { container } = renderSite();
    expect(container.textContent).not.toMatch(/patr[ií]cia/i);
    expect(container.innerHTML).not.toMatch(/patr[ií]cia/i);
  });
});

// The consulting home is Brazilian only: the Italian home keeps its product-first sections untouched.
describe("the Italian home", () => {
  it("keeps every section it had, in the same order", () => {
    renderSite("/it");
    expect(screen.getAllByRole("heading").map((h) => `${h.tagName} ${h.textContent}`)).toEqual([
      "H1 Intelligenza e Automazione che Scalano",
      "H2 Il nostro prodotto",
      "H3 Tutto il tuo team risponde sullo stesso numero WhatsApp",
      "H2 Cosa ottieni",
      "H2 Soluzioni su misura",
      "H3 Stack e infrastruttura che non ti lasciano a piedi",
      "H3 Come lavoriamo",
      "H4 Diagnosi rapida",
      "H4 Blueprint & MVP",
      "H4 Scala & BI",
      "H2 Vera ingegneria dietro l'IA",
      "H2 Per chi è",
      "H2 Iniziamo?",
    ]);
    expect(itCopy.home.layout).toBeUndefined();
  });

  it("keeps the WaHub chat under its hero, and no process map", () => {
    renderSite("/it");
    const hero = screen.getByRole("heading", { level: 1 }).closest("section")!;
    const illustration = hero.querySelector("[data-hero-illustration]")!;
    expect(illustration).toHaveAttribute("aria-hidden", "true");
    expect(illustration).not.toHaveAttribute("data-process-map");
    expect(within(hero).getByText("Riccardo")).toBeInTheDocument();
    expect(within(hero).getByText("Lead qualificato")).toBeInTheDocument();
    expect(within(hero).getByText("Riccardo Esposito")).toBeInTheDocument();
    for (const gone of ["Mapa do processo", "Hoje", "Depois", "Pedido de cliente"]) {
      expect(hero.textContent).not.toContain(gone);
    }
  });

  it("keeps its hero button pointing at its product", () => {
    renderSite("/it");
    expect(screen.getByRole("link", { name: /Scopri il prodotto/ })).toHaveAttribute("href", "#produtos");
  });

  it("has no form page and never links to one", () => {
    expect(itCopy.processos).toBeUndefined();
    const { container } = renderSite("/it");
    expect(container.querySelector('a[href*="processos"]')).toBeNull();
  });
});
