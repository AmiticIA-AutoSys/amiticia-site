import { expect, test, type Page, type Route } from "@playwright/test";
import { BR_HOST, BR_NUMBER, IT_HOST, brUrl, getAs, itUrl, waHref } from "./fixtures";

const PATH = "/processos";

/** What the visitor types: the form's own examples. */
const answers: Record<string, string> = {
  nome: "Maria Souza",
  empresa: "Construtora Alfa",
  contato: "(31) 98888-7777",
  "p1-nome": "orçamento de obra",
  "p1-casos": "120",
  "p1-pessoas": "3 pessoas, 40 min",
  "p1-volta": "1 em cada 10",
  "p1-erro": "R$ 4 mil",
  "p2-nome": "programação de entregas",
  observacao: "O orçamento é o que mais pesa.",
};

/** What the receiver gets, written out by hand, not built by the code under test. */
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

// What the WhatsApp fallback carries when the post fails.
const MESSAGE = [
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
].join("\n");

const API = "**/api/processos";
const fill = async (page: Page) => {
  for (const [id, value] of Object.entries(answers)) await page.locator(`#${id}`).fill(value);
};
const send = (page: Page) => page.getByRole("button", { name: "Enviar para a AmiticIA" });
const fallback = (page: Page) => page.getByRole("link", { name: /Enviar pelo WhatsApp/ });
const ok = (route: Route) => route.fulfill({ status: 200, contentType: "application/json", body: '{"ok":true}' });

test.describe("amiticia.com.br/processos", () => {
  test("is a prerendered page with the guide, the empty form and no script needed to read it", async ({ request, isMobile }) => {
    test.skip(!isMobile, "HTML is viewport-independent: run once");
    const res = await getAs(request, BR_HOST, PATH, { maxRedirects: 0 });
    expect(res.status()).toBe(200);
    const html = await res.text();
    const h2s = [...html.matchAll(/<h2[^>]*>([^<]*)<\/h2>/g)].map((m) => m[1]);
    expect(h2s).toEqual(["Como escolher os dois processos", "Seus dois processos", "O mapa do processo em uma página, no mesmo dia"]);
    expect(html).toContain("Deixe de fora o que acontece menos de uma vez por semana ou toma só algumas horas por mês de uma pessoa.");
    expect(html).toContain("Custo do último erro");
    expect(html).toContain("Seu WhatsApp, com DDD");
    expect(html).toContain("Seus dados são tratados conforme a LGPD (Lei 13.709/2018)");
    expect(html).not.toMatch(/Pol[ií]tica de privacidade/);
    expect(html).toContain("uns 5 minutos; números de cabeça servem");
    expect(html).not.toMatch(/Só para ler|Quatro números|Quanto custou o último erro|Nome curto|Quantos voltam/);
    expect(html).not.toContain("Italiano");
    expect(html).toContain("Preencha e toque em Enviar");
    expect(html).toContain('href="#anote"');
    expect(html).toContain("Enviar para a AmiticIA");
    expect(html).toContain('name="website"');
    expect(html).not.toMatch(/Enviar por e-mail|Copiar o texto|Enviar pelo WhatsApp/);
    expect(html).toContain('<link rel="canonical" href="https://amiticia.com.br/processos" />');
    expect(html).toContain('<meta property="og:image" content="https://amiticia.com.br/og/br-processos.jpg" />');
    expect(html).not.toContain('name="robots"');
    expect(html).not.toContain("em que recebeu este link");
    expect(html).not.toMatch(/patr[ií]cia/i);
    expect(html).not.toMatch(/André/);
  });

  test("also answers with a trailing slash", async ({ request, isMobile }) => {
    test.skip(!isMobile, "HTML is viewport-independent: run once");
    expect((await getAs(request, BR_HOST, `${PATH}/`, { maxRedirects: 0 })).status()).toBe(200);
  });

  test("starts empty with one send button, and no way out but the form", async ({ page }) => {
    await page.goto(brUrl(PATH), { waitUntil: "networkidle" });
    await expect(send(page)).toBeVisible();
    await expect(page.getByText(/^Seus dados são tratados conforme a LGPD \(Lei 13\.709\/2018\)/)).toBeVisible();
    await expect(fallback(page)).toHaveCount(0);
    await expect(page.getByText(/Enviar por e-mail|Copiar o texto/)).toHaveCount(0);
    await expect(page.locator("#nome")).toHaveValue("");
  });

  test("the button under the steps jumps to the form", async ({ page }) => {
    await page.goto(brUrl(PATH), { waitUntil: "networkidle" });
    await page.getByRole("link", { name: /Ir para o formulário/ }).click();
    await expect(page).toHaveURL(brUrl(`${PATH}#anote`));
    await expect(page.getByRole("heading", { level: 2, name: "Seus dois processos" })).toBeInViewport();
  });

  test("posts the JSON on send, then replaces the card with the confirmation and forgets the draft", async ({ page }) => {
    let body: unknown;
    let method = "";
    await page.route(API, (route) => {
      body = route.request().postDataJSON();
      method = route.request().method();
      return ok(route);
    });
    await page.goto(brUrl(PATH), { waitUntil: "networkidle" });
    await fill(page);
    await send(page).click();
    await expect(page.getByRole("heading", { level: 2, name: "Recebido, Maria. Até a conversa." })).toBeVisible();
    await expect(page.locator("#anote")).toContainText("deixe aberto na tela um exemplo real do primeiro processo");
    expect(method).toBe("POST");
    expect(body).toEqual(POSTED);
    await expect(page.locator("form")).toHaveCount(0);
    await page.reload({ waitUntil: "networkidle" });
    await expect(page.locator("#nome")).toHaveValue("");
    await expect(send(page)).toBeVisible();
  });

  test("while it sends the button is disabled, and a second tap sends nothing more", async ({ page }) => {
    let calls = 0;
    await page.route(API, async (route) => {
      calls += 1;
      await new Promise((r) => setTimeout(r, 600));
      await ok(route);
    });
    await page.goto(brUrl(PATH), { waitUntil: "networkidle" });
    await fill(page);
    await send(page).click();
    const busy = page.getByRole("button", { name: "Enviando…" });
    await expect(busy).toBeDisabled();
    await page.getByRole("heading", { name: /Recebido/ }).waitFor();
    expect(calls).toBe(1);
  });

  test("on 502 shows a calm notice with one WhatsApp button carrying the same content, and keeps the draft", async ({ page }) => {
    await page.route(API, (route) => route.fulfill({ status: 502, contentType: "application/json", body: '{"ok":false}' }));
    await page.goto(brUrl(PATH), { waitUntil: "networkidle" });
    await fill(page);
    await send(page).click();
    const alert = page.getByRole("alert");
    await expect(alert).toContainText("Não conseguimos enviar agora. O que você escreveu continua aqui.");
    await expect(fallback(page)).toHaveAttribute("href", waHref(MESSAGE));
    await expect(fallback(page)).toHaveAttribute("target", "_blank");
    await expect(send(page)).toBeEnabled();
    await expect(page.locator("#empresa")).toHaveValue("Construtora Alfa");
    await page.reload({ waitUntil: "networkidle" });
    await expect(page.locator("#empresa")).toHaveValue("Construtora Alfa");
  });

  test("when the network is down shows the same notice", async ({ page }) => {
    await page.route(API, (route) => route.abort("connectionrefused"));
    await page.goto(brUrl(PATH), { waitUntil: "networkidle" });
    await fill(page);
    await send(page).click();
    await expect(page.getByRole("alert")).toContainText("Não conseguimos enviar agora.");
    await expect(fallback(page)).toBeVisible();
  });

  test("on 400 marks the field the receiver named", async ({ page }) => {
    await page.route(API, (route) => route.fulfill({ status: 400, contentType: "application/json", body: '{"ok":false,"error":"empresa"}' }));
    await page.goto(brUrl(PATH), { waitUntil: "networkidle" });
    await fill(page);
    await send(page).click();
    await expect(page.locator("#empresa")).toHaveAttribute("aria-invalid", "true");
    await expect(page.locator("#empresa")).toBeFocused();
    await expect(page.getByText("Falta o nome da empresa.")).toBeVisible();
    await expect(fallback(page)).toHaveCount(0);
  });

  test("with a required field empty it sends nothing and marks what is missing", async ({ page }) => {
    let calls = 0;
    await page.route(API, (route) => {
      calls += 1;
      return ok(route);
    });
    await page.goto(brUrl(PATH), { waitUntil: "networkidle" });
    await page.locator("#nome").fill("Maria");
    await send(page).click();
    await expect(page.locator("#empresa")).toHaveAttribute("aria-invalid", "true");
    // The first wrong input in the page's order: the processes come before who writes.
    await expect(page.locator("#p1-nome")).toBeFocused();
    await expect(page.locator("#contato")).toHaveAttribute("aria-invalid", "true");
    await expect(page.locator("#p1-nome")).toHaveAttribute("aria-invalid", "true");
    await expect(page.getByRole("alert")).toHaveText("Confira os campos marcados.");
    expect(calls).toBe(0);
  });

  test("?ref= goes in the post as ref, and in the fallback's last line", async ({ page }) => {
    let body: { ref?: string } = {};
    await page.route(API, (route) => {
      body = route.request().postDataJSON();
      return route.fulfill({ status: 502, contentType: "application/json", body: '{"ok":false}' });
    });
    await page.goto(brUrl(`${PATH}?ref=magno`), { waitUntil: "networkidle" });
    await fill(page);
    await send(page).click();
    await expect(fallback(page)).toHaveAttribute("href", waHref(`${MESSAGE}\n\n(indicação de Magno)`));
    expect(body.ref).toBe("magno");
  });

  test("the honeypot is out of sight and out of the keyboard's way", async ({ page }) => {
    await page.goto(brUrl(PATH), { waitUntil: "networkidle" });
    const trap = page.locator('input[name="website"]');
    await expect(trap).toHaveAttribute("tabindex", "-1");
    const box = (await trap.boundingBox())!;
    expect(box.x + box.width).toBeLessThan(0);
  });

  test("keeps the answers in the browser across a reload", async ({ page }) => {
    await page.goto(brUrl(PATH), { waitUntil: "networkidle" });
    await fill(page);
    await page.reload({ waitUntil: "networkidle" });
    for (const [id, value] of Object.entries(answers)) await expect(page.locator(`#${id}`)).toHaveValue(value);
  });

  test("works without storage: the form still sends", async ({ page }) => {
    await page.addInitScript(() => {
      Object.defineProperty(window, "localStorage", {
        get() {
          throw new DOMException("blocked", "SecurityError");
        },
      });
    });
    await page.route(API, ok);
    await page.goto(brUrl(PATH), { waitUntil: "networkidle" });
    await fill(page);
    await send(page).click();
    await expect(page.getByRole("heading", { name: /Recebido, Maria\./ })).toBeVisible();
  });

  test("on a phone there is no sticky green bar, and the header's WhatsApp button stays in reach", async ({ page, isMobile }) => {
    test.skip(!isMobile, "the sticky bar is mobile only elsewhere");
    await page.goto(brUrl(PATH), { waitUntil: "networkidle" });
    await expect(page.locator('a[data-placement="sticky"]')).toHaveCount(0);
    await expect(page.getByText("Marcar a conversa")).toHaveCount(0);
    const header = page.locator('a[data-placement="header"]:visible').first();
    await expect(header).toBeVisible();
    await page.locator("#p1-nome").scrollIntoViewIfNeeded();
    await expect(header).toBeInViewport();
  });

  test("at 390 px nothing overflows and the two cards stack", async ({ page, isMobile }) => {
    test.skip(!isMobile, "phone layout");
    await page.setViewportSize({ width: 390, height: 800 });
    await page.goto(brUrl(PATH), { waitUntil: "networkidle" });
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
    const one = (await page.getByRole("group", { name: "Processo 1" }).boundingBox())!;
    const two = (await page.getByRole("group", { name: /Processo 2/ }).boundingBox())!;
    expect(one.y + one.height).toBeLessThanOrEqual(two.y);
  });

  test("the confirmation fits 390 px too", async ({ page, isMobile }) => {
    test.skip(!isMobile, "phone layout");
    await page.setViewportSize({ width: 390, height: 800 });
    await page.route(API, ok);
    await page.goto(brUrl(PATH), { waitUntil: "networkidle" });
    await fill(page);
    await send(page).click();
    await expect(page.getByRole("heading", { name: /Recebido/ })).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
  });

  test("on desktop the two cards sit side by side", async ({ page, isMobile }) => {
    test.skip(isMobile, "two columns from md up");
    await page.goto(brUrl(PATH), { waitUntil: "networkidle" });
    await page.getByRole("group", { name: "Processo 1" }).scrollIntoViewIfNeeded();
    const one = (await page.getByRole("group", { name: "Processo 1" }).boundingBox())!;
    const two = (await page.getByRole("group", { name: /Processo 2/ }).boundingBox())!;
    expect(one.x + one.width).toBeLessThanOrEqual(two.x);
    expect(Math.abs(one.y - two.y)).toBeLessThanOrEqual(1);
  });

  test("offers no language switch: the page is Brazilian only", async ({ page }) => {
    await page.goto(brUrl(PATH), { waitUntil: "networkidle" });
    await expect(page.getByRole("link", { name: "Italiano", exact: true })).toHaveCount(0);
  });

  test("asks in this order: process 1, process 2, something more, then who writes", async ({ page }) => {
    await page.goto(brUrl(PATH), { waitUntil: "networkidle" });
    const tops = await Promise.all(
      ["#p1-nome", "#p2-nome", "#observacao", "#nome", "#contato"].map(async (id) => (await page.locator(id).boundingBox())!.y),
    );
    expect(tops).toEqual([...tops].sort((a, b) => a - b));
  });

  test("the WhatsApp number takes its mask as it is typed, and is posted as digits with 55", async ({ page }) => {
    let body: { contato?: string } = {};
    await page.route(API, (route) => {
      body = route.request().postDataJSON();
      return ok(route);
    });
    await page.goto(brUrl(PATH), { waitUntil: "networkidle" });
    await fill(page);
    const field = page.locator("#contato");
    await expect(field).toHaveAttribute("type", "tel");
    await field.fill("");
    await field.pressSequentially("31988887777");
    await expect(field).toHaveValue("(31) 98888-7777");
    await field.press("Backspace");
    await expect(field).toHaveValue("(31) 9888-8777");
    await field.pressSequentially("7");
    await send(page).click();
    await expect(page.getByRole("heading", { name: /Recebido/ })).toBeVisible();
    expect(body.contato).toBe("5531988887777");
  });

  test("the e-mail choice asks for an address and posts it as written", async ({ page }) => {
    let body: { contato?: string } = {};
    await page.route(API, (route) => {
      body = route.request().postDataJSON();
      return ok(route);
    });
    await page.goto(brUrl(PATH), { waitUntil: "networkidle" });
    await fill(page);
    await page.getByText("E-mail", { exact: true }).click();
    const field = page.getByLabel(/^Seu e-mail/);
    await expect(field).toHaveAttribute("type", "email");
    await expect(field).toHaveValue("");
    await send(page).click();
    await expect(field).toHaveAttribute("aria-invalid", "true");
    await expect(page.getByText("Confira o e-mail.")).toBeVisible();
    await field.fill("maria@alfa.com.br");
    await send(page).click();
    await expect(page.getByRole("heading", { name: /Recebido/ })).toBeVisible();
    expect(body.contato).toBe("maria@alfa.com.br");
  });

  test("?nome= and ?empresa= pre-fill the form, and a saved draft wins", async ({ page }) => {
    await page.goto(brUrl(`${PATH}?nome=Maria%20Souza&empresa=Construtora%20Alfa&ref=magno`), { waitUntil: "networkidle" });
    await expect(page.locator("#nome")).toHaveValue("Maria Souza");
    await expect(page.locator("#empresa")).toHaveValue("Construtora Alfa");
    await page.locator("#nome").fill("Ana Lima");
    await page.goto(brUrl(`${PATH}?nome=Maria%20Souza&empresa=Outra`), { waitUntil: "networkidle" });
    await expect(page.locator("#nome")).toHaveValue("Ana Lima");
    await expect(page.locator("#empresa")).toHaveValue("Construtora Alfa");
  });
});

// Italy does not get the page: its path answers as any other missing page does.
test.describe("Italy has no /processos", () => {
  const MISSING = "/it/pagina-que-nao-existe";

  test("/it/processos answers exactly like a page that does not exist", async ({ request, isMobile }) => {
    test.skip(!isMobile, "HTML is viewport-independent: run once");
    const [processos, missing] = await Promise.all([
      getAs(request, IT_HOST, "/it/processos", { maxRedirects: 0 }),
      getAs(request, IT_HOST, MISSING, { maxRedirects: 0 }),
    ]);
    expect(processos.status()).toBe(missing.status());
    expect(await processos.text()).toBe(await missing.text());
  });

  test("/it/processos shows the site's not-found page, not the form", async ({ page }) => {
    await page.goto(itUrl("/it/processos"), { waitUntil: "networkidle" });
    const missing = await (async () => {
      await page.goto(itUrl(MISSING), { waitUntil: "networkidle" });
      return page.locator("body").innerText();
    })();
    await page.goto(itUrl("/it/processos"), { waitUntil: "networkidle" });
    expect(await page.locator("body").innerText()).toBe(missing);
    await expect(page.getByRole("heading", { name: /Antes da conversa/ })).toHaveCount(0);
    await expect(page.locator("#p1-nome")).toHaveCount(0);
  });

  test("the Italian pages never link to it", async ({ request, isMobile }) => {
    test.skip(!isMobile, "HTML is viewport-independent: run once");
    for (const path of ["/it", "/it/wahub"]) {
      expect(await (await getAs(request, IT_HOST, path)).text()).not.toContain("processos");
    }
  });

  test("a Brazilian clean path typed on amiticia.cc is sent to amiticia.com.br, like /wahub", async ({ request, isMobile }) => {
    test.skip(!isMobile, "headers are viewport-independent: run once");
    const res = await getAs(request, IT_HOST, "/processos?ref=ana", { maxRedirects: 0 });
    expect(res.status()).toBe(301);
    expect(res.headers()["location"]).toBe("https://amiticia.com.br/processos?ref=ana");
  });

  test("the Brazilian domain sends /it/processos to the Italian one", async ({ request, isMobile }) => {
    test.skip(!isMobile, "headers are viewport-independent: run once");
    const res = await getAs(request, BR_HOST, "/it/processos", { maxRedirects: 0 });
    expect(res.status()).toBe(301);
    expect(res.headers()["location"]).toBe("https://amiticia.cc/it/processos");
  });
});
