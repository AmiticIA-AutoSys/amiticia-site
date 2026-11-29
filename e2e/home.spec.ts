import { expect, test, type Page } from "@playwright/test";
import { BR_HOST, IT_HOST, brUrl, getAs, itUrl } from "./fixtures";

/** Section headings of the /br copy, in page order, written out by hand (as nginx serves them). */
const sectionHeadings = [
  "Onde a sua operação perde tempo e dinheiro?",
  "Você decide a cada passo",
  "O que já construímos",
  "Quem cuida do seu projeto",
  "É para a sua empresa?",
  "Vamos conversar?",
];

test.describe("/br home", () => {
  test("the prerendered HTML carries every section heading, in order", async ({ request, isMobile }) => {
    test.skip(!isMobile, "HTML is viewport-independent: run once");
    const html = await (await getAs(request, BR_HOST, "/")).text();
    const found = [...html.matchAll(/<h2[^>]*>([^<]*)<\/h2>/g)].map((m) => m[1]);
    expect(found).toEqual(sectionHeadings);
  });

  test("the prerendered HTML has no stack list, no Power BI, no price and no CNPJ", async ({ request, isMobile }) => {
    test.skip(!isMobile, "HTML is viewport-independent: run once");
    const html = await (await getAs(request, BR_HOST, "/")).text();
    for (const gone of ["Power BI", "Stack &amp;", "Projetos sob medida", "O que você ganha", "R$", "CNPJ"]) {
      expect(html).not.toContain(gone);
    }
  });

  test("how it works shows three steps, each with its duration and what the client receives", async ({ page }) => {
    await page.goto(brUrl("/"), { waitUntil: "networkidle" });
    const steps = page.locator("#como-trabalhamos ol > li");
    await expect(steps).toHaveCount(3);
    await expect(steps.nth(0)).toContainText("30 minutos, por vídeo");
    await expect(steps.nth(0)).toContainText("Grátis");
    await expect(steps.nth(1)).toContainText("Escopo e preço fechados antes de começar");
    await expect(steps.nth(2)).toContainText("Em etapas");
    for (let i = 0; i < 3; i++) await expect(steps.nth(i)).toContainText("Você recebe");
    await expect(page.locator("#como-trabalhamos")).not.toContainText("duas semanas");
    await expect(page.locator("#como-trabalhamos")).toContainText("Acompanhamento mensal");
  });

  test("on desktop the three steps sit side by side, their 'você recebe' boxes level", async ({ page, isMobile }) => {
    test.skip(isMobile, "three columns from lg up");
    for (const width of [1280, 1440]) {
      await page.setViewportSize({ width, height: 900 });
      await page.goto(brUrl("/"), { waitUntil: "networkidle" });
      const boxes = page.locator("#como-trabalhamos ol > li").getByText("Você recebe");
      await page.locator("#como-trabalhamos ol").scrollIntoViewIfNeeded();
      // Wait for the reveal to settle: a step mid-reveal is still shifted down.
      let last = "";
      await expect
        .poll(async () => {
          const now = JSON.stringify(await Promise.all([0, 1, 2].map((i) => boxes.nth(i).boundingBox())));
          const stable = now === last;
          last = now;
          return stable;
        })
        .toBe(true);
      const [a, b, c] = JSON.parse(last) as Array<{ x: number; y: number }>;
      expect(a.x).toBeLessThan(b.x);
      expect(b.x).toBeLessThan(c.x);
      expect(Math.abs(a.y - b.y)).toBeLessThanOrEqual(1);
      expect(Math.abs(b.y - c.y)).toBeLessThanOrEqual(1);
    }
  });

  test("every header link lands on a section of the home", async ({ page }) => {
    await page.goto(brUrl("/"), { waitUntil: "networkidle" });
    for (const id of ["como-trabalhamos", "quem-somos", "para-quem-e"]) {
      await expect(page.locator(`#${id}`)).toHaveCount(1);
    }
    await expect(page.locator("#sob-medida")).toHaveCount(0);
  });

  test("with reduced motion the hero shows the whole process map, and no chat", async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.goto(brUrl("/"), { waitUntil: "networkidle" });
    const art = page.locator("[data-hero-illustration]");
    await expect(art.getByText("Mapa do processo · exemplo")).toBeVisible();
    await expect(art.getByText("Hoje")).toBeVisible();
    await expect(art.getByText("trava aqui")).toBeVisible();
    await expect(art.getByText("retrabalho")).toBeVisible();
    await expect(art.getByText("espera")).toHaveCount(2);
    await expect(art.getByText("Depois")).toBeVisible();
    await expect(art.getByText("IA lê o pedido")).toBeVisible();
    await expect(art.getByText("Painel")).toBeVisible();
    await expect(art.getByText("Lead qualificado")).toHaveCount(0);
    await expect(art.getByText("Ricardo")).toHaveCount(0);
  });

  // The map is a value stream map: on a desktop it sits beside the h1 with the two flows side by side,
  // on a phone the flows stack, and neither makes the page scroll sideways.
  test("the process map sits beside the hero on a desktop and stacks on a phone, with no sideways scroll", async ({
    page,
    isMobile,
  }) => {
    test.skip(isMobile, "sizes set below; run once");
    await page.emulateMedia({ reducedMotion: "reduce" });
    const boxes = async () => {
      const [h1, map, hoje, depois] = await Promise.all([
        page.getByRole("heading", { level: 1 }).boundingBox(),
        page.locator("[data-process-map]").boundingBox(),
        page.locator("[data-process-map]").getByText("Hoje", { exact: true }).boundingBox(),
        page.locator("[data-process-map]").getByText("Depois", { exact: true }).boundingBox(),
      ]);
      return { h1: h1!, map: map!, hoje: hoje!, depois: depois! };
    };

    await page.setViewportSize({ width: 1280, height: 900 });
    await page.goto(brUrl("/"), { waitUntil: "networkidle" });
    let b = await boxes();
    expect(b.map.x).toBeGreaterThanOrEqual(b.h1.x + b.h1.width - 1);
    expect(b.depois.x).toBeGreaterThan(b.hoje.x + 100);
    expect(Math.abs(b.depois.y - b.hoje.y)).toBeLessThanOrEqual(2);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(1280);

    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto(brUrl("/"), { waitUntil: "networkidle" });
    b = await boxes();
    expect(b.depois.y).toBeGreaterThan(b.hoje.y + 300);
    expect(Math.abs(b.depois.x - b.hoje.x)).toBeLessThanOrEqual(2);
    expect(b.map.x).toBeGreaterThanOrEqual(0);
    expect(b.map.x + b.map.width).toBeLessThanOrEqual(390);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
  });

  test("at 360 px nothing overflows and the first screen shows h1, lead and the green button", async ({
    page,
    isMobile,
  }) => {
    test.skip(!isMobile, "360 px first screen");
    await page.goto(brUrl("/"), { waitUntil: "networkidle" });
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(360);
    await expect(page.getByRole("heading", { level: 1 })).toBeInViewport({ ratio: 1 });
    await expect(page.locator("section p.v2-lead").first()).toBeInViewport();
    await expect(page.locator('a[data-placement="hero"]')).toBeInViewport({ ratio: 1 });
  });

  test("the sticky bar steps aside while the closing button is fully on screen", async ({ page, isMobile }) => {
    test.skip(!isMobile, "the sticky bar is mobile only");
    await page.goto(brUrl("/"), { waitUntil: "networkidle" });
    const cta = page.locator('a[data-placement="cta"]');
    await cta.scrollIntoViewIfNeeded();
    await page.evaluate(() => window.scrollBy(0, -120));
    await expect(cta).toBeInViewport({ ratio: 1 });
    await expect(page.locator('a[data-placement="sticky"]')).toBeHidden();
  });
});

// The retired product is gone from what a crawler or a link preview reads, and Saiu no DOU stays Brazilian.
test.describe("raw HTML of the market pages", () => {
  test.skip(({ isMobile }) => !isMobile, "HTML is viewport-independent: run once");

  const pages: Array<[string, string]> = [
    [BR_HOST, "/"],
    [BR_HOST, "/wahub"],
    [IT_HOST, "/it"],
    [IT_HOST, "/it/wahub"],
  ];
  for (const [host, path] of pages) {
    test(`${host}${path} never names the retired product`, async ({ request }) => {
      const res = await getAs(request, host, path, { maxRedirects: 0 });
      expect(res.status()).toBe(200);
      expect(await res.text()).not.toMatch(/patr[ií]cia/i);
    });
  }

  for (const path of ["/it", "/it/wahub"]) {
    test(`${IT_HOST}${path} does not mention Saiu no DOU`, async ({ request }) => {
      const html = await (await getAs(request, IT_HOST, path)).text();
      expect(html).not.toContain("Saiu no DOU");
      expect(html).not.toContain("saiunodou.com.br");
    });
  }
});

test.describe("the hero lead on the Brazilian home", () => {
  const HIGHLIGHT = "Usamos IA para reduzir custos na sua empresa.";
  const REST = " Mapeamos onde a operação perde tempo e dinheiro e redesenhamos o processo com a ferramenta certa para cada passo.";
  const TAGLINE =
    "A primeira conversa é grátis: 30 minutos, por vídeo, sobre o processo que mais pesa, e você recebe o mapa dele no mesmo dia. Depois, a análise dos processos diz o que fazer e quanto custa.";
  const DESCRIPTION =
    "Usamos IA para reduzir custos na sua empresa: mapeamos onde a operação perde tempo e dinheiro e redesenhamos o processo. A primeira conversa é grátis.";
  const literal = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

  test("says what the company does in the lead and in every description tag of the raw HTML", async ({ request, isMobile }) => {
    test.skip(!isMobile, "HTML is viewport-independent: run once");
    const html = await (await getAs(request, BR_HOST, "/")).text();
    // The highlight is a <span> inside the paragraph: the sentence crosses its closing tag.
    expect(html).toMatch(
      new RegExp(`<p class="v2-lead[^"]*"><span[^>]*>${literal(HIGHLIGHT)}</span>(?:<!-- -->)?${literal(REST)}</p>`),
    );
    expect(html).toContain(`>${TAGLINE}</p>`);
    for (const tag of ['name="description"', 'property="og:description"', 'name="twitter:description"']) {
      expect(html).toContain(`<meta ${tag} content="${DESCRIPTION}" />`);
    }
  });

  test("leaves nothing of the old first screen in the raw HTML", async ({ request, isMobile }) => {
    test.skip(!isMobile, "HTML is viewport-independent: run once");
    const html = await (await getAs(request, BR_HOST, "/")).text();
    for (const gone of ["que Escala", "Temos um produto pronto", "produtos prontos", "para sua dor", "Colocamos a inteligência"]) {
      expect(html).not.toContain(gone);
    }
    // "&" is served escaped in text and attributes: look for both spellings.
    expect(html).not.toMatch(/Data (&|&amp;) AI Ops/);
  });

  test("shows the lead, the line under it and the footer phrase once the page runs", async ({ page }) => {
    await page.goto(brUrl("/"), { waitUntil: "networkidle" });
    const lead = page.locator("section p.v2-lead").first();
    await expect(lead).toHaveText(HIGHLIGHT + REST);
    await expect(lead.locator("xpath=following-sibling::*[1]")).toHaveText(TAGLINE);
    await expect(page.locator("footer").getByText("IA funcionando no seu negócio.", { exact: true })).toBeVisible();
  });
});

// 28/11: the home and the pre-meeting form are one story: where the operation loses money (the form's four
// places), then the button to the form, then the free conversation.
test.describe("from the Brazilian home to the form that picks two processes", () => {
  const PLACES = ["Repetir", "Ler e responder", "Decidir e planejar", "Operar"];

  test("the prerendered HTML lists the four places with their examples, and the links to /processos", async ({ request, isMobile }) => {
    test.skip(!isMobile, "HTML is viewport-independent: run once");
    const html = await (await getAs(request, BR_HOST, "/")).text();
    const section = html.match(/<section[^>]*id="onde-ajuda"[\s\S]*?<\/section>/)?.[0] ?? "";
    expect([...section.matchAll(/<h3[^>]*>([^<]*)<\/h3>/g)].map((m) => m[1])).toEqual(PLACES);
    expect(section).toContain("Copiar de um sistema para outro, conferir pedido ou nota, juntar planilhas, cobrar retorno.");
    expect(section).toContain("Máquina parada, sobra e refugo, contar o que há no pátio, carga ou entrega errada, medir o que foi feito na obra.");
    expect(section).toMatch(/<a[^>]*href="\/processos"[^>]*>Escolher os dois processos/);
    expect(html).toMatch(/<a[^>]*href="\/processos"[^>]*>Escolher os processos/);
    expect(html).not.toContain("Ver como funciona");
  });

  test("the hero button opens the form page without a full reload", async ({ page }) => {
    await page.goto(brUrl("/"), { waitUntil: "networkidle" });
    await page.evaluate(() => ((window as unknown as { __kept: boolean }).__kept = true));
    await page.getByRole("link", { name: "Escolher os processos" }).click();
    await expect(page).toHaveURL(brUrl("/processos"));
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Antes da conversa: escolha dois processos");
    expect(await page.evaluate(() => (window as unknown as { __kept?: boolean }).__kept)).toBe(true);
  });

  test("the button under the four places opens the same page", async ({ page }) => {
    await page.goto(brUrl("/"), { waitUntil: "networkidle" });
    const section = page.locator("#onde-ajuda");
    await section.scrollIntoViewIfNeeded();
    await section.getByRole("link", { name: "Escolher os dois processos" }).click();
    await expect(page).toHaveURL(brUrl("/processos"));
  });

  test("who it is for lists the four signs, and the way down to how it works stays in the menu", async ({ page, isMobile }) => {
    await page.goto(brUrl("/"), { waitUntil: "networkidle" });
    await expect(page.locator("#para-quem-e li")).toHaveCount(7);
    await expect(page.locator("#para-quem-e")).toContainText("Vive no improviso: papel, WhatsApp, e-mail, planilha, ou digitado duas vezes.");
    if (isMobile) {
      await page.getByRole("button", { name: "Abrir menu" }).click();
      await expect(page.getByRole("dialog").getByRole("link", { name: "Como trabalhamos" })).toHaveAttribute("href", "/#como-trabalhamos");
    } else {
      await expect(page.getByRole("banner").getByRole("link", { name: "Como trabalhamos" })).toHaveAttribute("href", "/#como-trabalhamos");
    }
  });
});

const SAIU_URL = "https://saiunodou.com.br";

/** The name is scoped to one place: the card, the header menu and the footer all carry it. */
const saiuCard = (page: Page) => page.locator("#produtos").getByRole("link", { name: /Saiu no DOU/ });
const wahubCard = (page: Page) => page.locator("#produtos").getByRole("link", { name: "Conhecer o WaHub" });

const expectNewTab = async (link: ReturnType<Page["locator"]>) => {
  await expect(link).toHaveAttribute("href", SAIU_URL);
  await expect(link).toHaveAttribute("target", "_blank");
  await expect(link).toHaveAttribute("rel", "noopener noreferrer");
};

/** Both cards in view, reveal transition settled: a card mid-reveal is still shifted down. */
const settledBoxes = async (page: Page) => {
  await saiuCard(page).scrollIntoViewIfNeeded();
  let last = "";
  await expect
    .poll(async () => {
      const now = JSON.stringify([await wahubCard(page).boundingBox(), await saiuCard(page).boundingBox()]);
      const stable = now === last;
      last = now;
      return stable;
    })
    .toBe(true);
  const [wahub, saiu] = JSON.parse(last) as Array<{ x: number; y: number; width: number; height: number }>;
  return { wahub, saiu };
};

test.describe("Saiu no DOU on the Brazilian home", () => {
  test("is a full card with its approved text, opening its own site in a new tab", async ({ page }) => {
    await page.goto(brUrl("/"), { waitUntil: "networkidle" });
    const card = saiuCard(page);
    await card.scrollIntoViewIfNeeded();
    await expect(card).toBeVisible();
    await expect(card).toHaveAccessibleName("Conhecer o Saiu no DOU (abre em nova aba)");
    await expectNewTab(card);
    await expect(card.getByRole("heading", { level: 3 })).toHaveText("Busca pública e gratuita no Diário Oficial da União");
    await expect(card).toContainText("Portarias, editais, nomeações, aposentadorias e concursos");
    await expect(card.locator('a[href*="wa.me"]')).toHaveCount(0);
    expect(await page.locator("body").innerText()).not.toMatch(/patr[ií]cia/i);
  });

  test("its illustration is built in code, cyan, with fictional labels", async ({ page }) => {
    await page.goto(brUrl("/"), { waitUntil: "networkidle" });
    const art = saiuCard(page).locator('[aria-hidden="true"]').first();
    await art.scrollIntoViewIfNeeded();
    for (const label of ["concurso público", "Seção 3", "Seção 2", "Portaria de nomeação", "Órgão Exemplo"]) {
      await expect(art).toContainText(label);
    }
  });

  test("on desktop the two cards sit side by side, WaHub left, same top, width and height", async ({ page, isMobile }) => {
    test.skip(isMobile, "two columns from md up");
    for (const width of [1280, 1440]) {
      await page.setViewportSize({ width, height: 900 });
      await page.goto(brUrl("/"), { waitUntil: "networkidle" });
      const { wahub, saiu } = await settledBoxes(page);
      expect(wahub.x + wahub.width).toBeLessThanOrEqual(saiu.x);
      expect(Math.abs(wahub.y - saiu.y)).toBeLessThanOrEqual(1);
      expect(Math.abs(wahub.width - saiu.width)).toBeLessThanOrEqual(1);
      expect(Math.abs(wahub.height - saiu.height)).toBeLessThanOrEqual(1);
    }
  });

  test("on a phone the cards stack, WaHub first, with no horizontal scroll", async ({ page, isMobile }) => {
    test.skip(!isMobile, "one column below md");
    for (const width of [360, 390]) {
      await page.setViewportSize({ width, height: 800 });
      await page.goto(brUrl("/"), { waitUntil: "networkidle" });
      const { wahub, saiu } = await settledBoxes(page);
      expect(wahub.y + wahub.height).toBeLessThanOrEqual(saiu.y);
      expect(Math.abs(wahub.width - saiu.width)).toBeLessThanOrEqual(1);
      expect(saiu.height).toBeGreaterThanOrEqual(44);
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
    }
  });

  test("the Produtos menu lists WaHub, then Saiu no DOU in a new tab", async ({ page, isMobile }) => {
    test.skip(isMobile, "the header menu is desktop only");
    await page.goto(brUrl("/"), { waitUntil: "networkidle" });
    await page.getByRole("banner").getByRole("button", { name: "Produtos" }).click();
    const items = page.getByRole("menuitem");
    await expect(items).toHaveCount(2);
    await expect(items.nth(0)).toHaveAccessibleName("WaHub");
    await expect(items.nth(1)).toHaveAccessibleName("Saiu no DOU (abre em nova aba)");
    await expectNewTab(items.nth(1));
    // The menu opens with a zoom from 95 % (tailwindcss-animate `zoom-in-95`), and a box read during
    // it is scaled down (41.8 to 43.98 px) although the item's layout height is 44 (`min-h-11`).
    // Measure once the menu's open animation has finished (#6).
    await items
      .nth(1)
      .evaluate((el) => Promise.all(el.closest('[role="menu"]')!.getAnimations({ subtree: true }).map((a) => a.finished)));
    expect((await items.nth(1).boundingBox())!.height).toBeGreaterThanOrEqual(44);
  });

  test("the mobile menu lists WaHub, then Saiu no DOU in a new tab", async ({ page, isMobile }) => {
    test.skip(!isMobile, "the sheet menu is mobile only");
    await page.goto(brUrl("/"), { waitUntil: "networkidle" });
    await page.getByRole("button", { name: "Abrir menu" }).click();
    const dialog = page.getByRole("dialog");
    await expect(dialog.getByRole("link").nth(0)).toHaveAccessibleName("WaHub");
    const saiu = dialog.getByRole("link").nth(1);
    await expect(saiu).toHaveAccessibleName("Saiu no DOU (abre em nova aba)");
    await expectNewTab(saiu);
    expect((await saiu.boundingBox())!.height).toBeGreaterThanOrEqual(44);
  });

  test("the footer links to it in a new tab", async ({ page }) => {
    await page.goto(brUrl("/"), { waitUntil: "networkidle" });
    const link = page.locator("footer").getByRole("link", { name: /Saiu no DOU/ });
    await expect(link).toHaveAccessibleName("Saiu no DOU (abre em nova aba)");
    await expectNewTab(link);
    expect((await link.boundingBox())!.height).toBeGreaterThanOrEqual(44);
  });

  test("Italy shows none of it: card, menu or footer", async ({ page, isMobile }) => {
    for (const path of ["/it", "/it/wahub"]) {
      await page.goto(itUrl(path), { waitUntil: "networkidle" });
      await expect(page.getByRole("link", { name: /Saiu no DOU/ })).toHaveCount(0);
      await expect(page.locator(`a[href^="${SAIU_URL}"]`)).toHaveCount(0);
      if (isMobile) {
        await page.getByRole("button", { name: "Apri il menu" }).click();
        await expect(page.getByRole("dialog").getByRole("link", { name: "WaHub", exact: true })).toBeVisible();
        await expect(page.getByRole("dialog").getByText("Saiu no DOU")).toHaveCount(0);
      } else {
        await page.getByRole("banner").getByRole("button", { name: "Prodotti" }).click();
        await expect(page.getByRole("menuitem")).toHaveCount(1);
        await expect(page.getByRole("menuitem")).toHaveAccessibleName("WaHub");
      }
    }
  });

  test("Italy keeps its one full-width card", async ({ page, isMobile }) => {
    test.skip(isMobile, "two columns from md up");
    await page.goto(itUrl("/it"), { waitUntil: "networkidle" });
    const card = page.locator("#produtos").getByRole("link");
    await expect(card).toHaveCount(1);
    await card.scrollIntoViewIfNeeded();
    expect((await card.boundingBox())!.width).toBeGreaterThan(1000);
  });
});

test.describe("the diagnosis step of how it works", () => {
  test.skip(({ isMobile }) => !isMobile, "HTML is viewport-independent: run once");

  test('reads "Diagnóstico" on the Brazilian pages, never "Diagnóstico Rápido"', async ({ request }) => {
    const home = await (await getAs(request, BR_HOST, "/")).text();
    expect(home).toMatch(/<h3[^>]*>Diagnóstico<\/h3>/);
    expect(home).toMatch(/<h3[^>]*>Análise dos processos<\/h3>/);
    for (const path of ["/", "/wahub"]) {
      expect(await (await getAs(request, BR_HOST, path)).text()).not.toContain("Diagnóstico Rápido");
    }
  });
});

test.describe("the Quem somos section on the Brazilian home", () => {
  test("carries one date, 2006, in the prerendered HTML, in the tile and not in the text", async ({ request, isMobile }) => {
    test.skip(!isMobile, "HTML is viewport-independent: run once");
    const html = await (await getAs(request, BR_HOST, "/")).text();
    expect(html).toContain("A nossa base é a computação científica, onde o programa precisa dar a resposta certa.");
    expect(html.match(/2006/g)).toHaveLength(1);
    expect(html).not.toContain("desde 2020");
  });

  test("names and shows no person: no André, no image and no figure in the prerendered HTML", async ({ request, isMobile }) => {
    test.skip(!isMobile, "HTML is viewport-independent: run once");
    const html = await (await getAs(request, BR_HOST, "/")).text();
    const section = html.match(/<section[^>]*id="quem-somos"[\s\S]*?<\/section>/)?.[0] ?? "";
    expect(section).toContain("Quem cuida do seu projeto");
    expect(section).toContain("A mesma equipe conversa com você");
    expect(section).not.toMatch(/<img|<figure|<figcaption/);
    expect(html).not.toMatch(/\bandr[eé](?![\p{L}])/iu);
  });

  test("lays the three tiles out like Italy: the first spans both columns, the other two sit side by side", async ({ page, isMobile }) => {
    test.skip(isMobile, "two columns from sm up");
    const tile = (text: string) => page.locator("#quem-somos li").filter({ hasText: text }).boundingBox();
    const boxes = () => Promise.all(["atendendo pelo WhatsApp no dia a dia", "bem antes do ChatGPT", "de experiência da equipe"].map(tile));
    for (const width of [1280, 1440]) {
      await page.setViewportSize({ width, height: 900 });
      await page.goto(brUrl("/"), { waitUntil: "networkidle" });
      await page.locator("#quem-somos").scrollIntoViewIfNeeded();
      // Wait for the reveal to settle: a tile mid-reveal is still shifted down.
      let last = "";
      await expect
        .poll(async () => {
          const now = JSON.stringify(await boxes());
          const stable = now === last;
          last = now;
          return stable;
        })
        .toBe(true);
      const [first, second, third] = JSON.parse(last) as Array<{ x: number; y: number; width: number; height: number }>;
      expect(second.y).toBeGreaterThanOrEqual(first.y + first.height);
      expect(second.x + second.width).toBeLessThanOrEqual(third.x);
      expect(Math.abs(second.y - third.y)).toBeLessThanOrEqual(1);
      expect(second.x).toBeLessThanOrEqual(first.x + 1);
      expect(Math.abs(first.x + first.width - (third.x + third.width))).toBeLessThanOrEqual(1);
    }
  });

  test("on a phone stacks the tiles inside the viewport, with no horizontal scroll", async ({ page, isMobile }) => {
    test.skip(!isMobile, "one column below sm");
    for (const width of [360, 390]) {
      await page.setViewportSize({ width, height: 800 });
      await page.goto(brUrl("/"), { waitUntil: "networkidle" });
      const tiles = page.locator("#quem-somos li");
      await expect(tiles).toHaveCount(3);
      await expect(page.locator("#quem-somos img")).toHaveCount(0);
      await tiles.first().scrollIntoViewIfNeeded();
      for (let i = 0; i < 3; i++) {
        const box = await tiles.nth(i).boundingBox();
        expect(box!.x).toBeGreaterThanOrEqual(0);
        expect(box!.x + box!.width).toBeLessThanOrEqual(width);
      }
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
    }
  });

  test("Italy has no photo and no André either", async ({ page }) => {
    for (const path of ["/it", "/it/wahub"]) {
      await page.goto(itUrl(path), { waitUntil: "networkidle" });
      await expect(page.locator("#quem-somos img, #quem-somos figure")).toHaveCount(0);
      expect(await page.content()).not.toMatch(/\bandr[eé](?![\p{L}])/iu);
    }
  });
});
