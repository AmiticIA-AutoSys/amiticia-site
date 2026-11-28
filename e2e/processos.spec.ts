import { expect, test, type Page } from "@playwright/test";
import { BR_HOST, BR_NUMBER, IT_HOST, brUrl, getAs, itUrl, waHref } from "./fixtures";

const PATH = "/processos";

/** What the visitor types: the form's own examples. */
const answers: Record<string, string> = {
  "p1-nome": "orçamento de obra",
  "p1-casos": "120",
  "p1-pessoas": "3 pessoas, 40 min",
  "p1-volta": "1 em cada 10",
  "p1-erro": "R$ 4 mil",
  "p2-nome": "programação de entregas",
};

// Written out by hand, not built by the code under test.
const MESSAGE = [
  "Olá! Os processos para a nossa conversa:",
  "",
  "Processo 1: orçamento de obra",
  "Casos por mês: 120",
  "Pessoas e minutos: 3 pessoas, 40 min",
  "Voltam: 1 em cada 10",
  "Último erro: R$ 4 mil",
  "",
  "Processo 2: programação de entregas",
].join("\n");

const MAILTO =
  "mailto:contato@amiticia.com.br?subject=Processos%20para%20a%20conversa&body=" +
  "Ol%C3%A1!%20Os%20processos%20para%20a%20nossa%20conversa%3A%0D%0A%0D%0A" +
  "Processo%201%3A%20or%C3%A7amento%20de%20obra%0D%0ACasos%20por%20m%C3%AAs%3A%20120%0D%0A" +
  "Pessoas%20e%20minutos%3A%203%20pessoas%2C%2040%20min%0D%0AVoltam%3A%201%20em%20cada%2010%0D%0A" +
  "%C3%9Altimo%20erro%3A%20R%24%204%20mil%0D%0A%0D%0A" +
  "Processo%202%3A%20programa%C3%A7%C3%A3o%20de%20entregas";

const fill = async (page: Page) => {
  for (const [id, value] of Object.entries(answers)) await page.locator(`#${id}`).fill(value);
};
const send = (page: Page) => page.locator('a[data-placement="form"]');
const mail = (page: Page) => page.getByRole("link", { name: "Enviar por e-mail" });

test.describe("amiticia.com.br/processos", () => {
  test("is a prerendered page with the form's content and no script needed to read it", async ({ request, isMobile }) => {
    test.skip(!isMobile, "HTML is viewport-independent: run once");
    const res = await getAs(request, BR_HOST, PATH, { maxRedirects: 0 });
    expect(res.status()).toBe(200);
    const html = await res.text();
    const h2s = [...html.matchAll(/<h2[^>]*>([^<]*)<\/h2>/g)].map((m) => m[1]);
    expect(h2s).toEqual([
      "Sinais de um processo que custa caro",
      "Quatro lugares para procurar",
      "Quatro números, mesmo que de cabeça",
      "Anote aqui e envie para nós",
      "O mapa do processo em uma página, no mesmo dia",
    ]);
    expect(html).toContain("Não serve: o que acontece menos de uma vez por semana, ou toma poucas horas de uma pessoa só.");
    expect(html).toContain("Quanto custou o último erro.");
    expect(html).toContain('<link rel="canonical" href="https://amiticia.com.br/processos" />');
    expect(html).toContain('<meta property="og:image" content="https://amiticia.com.br/og/br-processos.jpg" />');
    expect(html).not.toContain('name="robots"');
    expect(html).not.toContain("em que recebeu este link");
    expect(html).not.toMatch(/patr[ií]cia/i);
  });

  test("also answers with a trailing slash", async ({ request, isMobile }) => {
    test.skip(!isMobile, "HTML is viewport-independent: run once");
    expect((await getAs(request, BR_HOST, `${PATH}/`, { maxRedirects: 0 })).status()).toBe(200);
  });

  test("starts empty: the WhatsApp link is the bare chat and the e-mail has a subject and no body", async ({ page }) => {
    await page.goto(brUrl(PATH), { waitUntil: "networkidle" });
    await expect(send(page)).toHaveAttribute("href", `https://wa.me/${BR_NUMBER}`);
    await expect(mail(page)).toHaveAttribute("href", "mailto:contato@amiticia.com.br?subject=Processos%20para%20a%20conversa");
  });

  test("puts what the visitor typed in the WhatsApp link and in the e-mail link", async ({ page }) => {
    await page.goto(brUrl(PATH), { waitUntil: "networkidle" });
    await fill(page);
    await expect(send(page)).toHaveAttribute("href", waHref(MESSAGE));
    await expect(send(page)).toHaveAttribute("target", "_blank");
    await expect(mail(page)).toHaveAttribute("href", MAILTO);
  });

  test("?ref= names the partner on the last line of what we receive, and nothing without it", async ({ page }) => {
    await page.goto(brUrl(`${PATH}?ref=magno`), { waitUntil: "networkidle" });
    await page.locator("#p1-nome").fill("orçamento de obra");
    await expect(send(page)).toHaveAttribute(
      "href",
      waHref("Olá! Os processos para a nossa conversa:\n\nProcesso 1: orçamento de obra\n\n(indicação de Magno)"),
    );
    await page.goto(brUrl(PATH), { waitUntil: "networkidle" });
    await page.locator("#p1-nome").fill("orçamento de obra");
    await expect(send(page)).toHaveAttribute("href", waHref("Olá! Os processos para a nossa conversa:\n\nProcesso 1: orçamento de obra"));
  });

  test("with nothing typed, a send button opens nothing and says what is missing", async ({ page }) => {
    await page.goto(brUrl(PATH), { waitUntil: "networkidle" });
    // A listener on window runs after React's: it sees whether the click was cancelled.
    await page.evaluate(() =>
      window.addEventListener("click", (e) => ((window as unknown as { __defaultPrevented: boolean }).__defaultPrevented = e.defaultPrevented)),
    );
    for (const link of [send(page), mail(page)]) {
      await link.click({ noWaitAfter: true });
      await expect(page.getByRole("status")).toHaveText("Preencha pelo menos o nome de um processo.");
      expect(await page.evaluate(() => (window as unknown as { __defaultPrevented: boolean }).__defaultPrevented)).toBe(true);
      expect(page.url()).toBe(brUrl(PATH));
    }
  });

  test("keeps the answers in the browser across a reload", async ({ page }) => {
    await page.goto(brUrl(PATH), { waitUntil: "networkidle" });
    await fill(page);
    await page.reload({ waitUntil: "networkidle" });
    for (const [id, value] of Object.entries(answers)) await expect(page.locator(`#${id}`)).toHaveValue(value);
    await expect(send(page)).toHaveAttribute("href", waHref(MESSAGE));
  });

  test("works without storage: the form still builds its links", async ({ page }) => {
    await page.addInitScript(() => {
      Object.defineProperty(window, "localStorage", {
        get() {
          throw new DOMException("blocked", "SecurityError");
        },
      });
    });
    await page.goto(brUrl(PATH), { waitUntil: "networkidle" });
    await page.locator("#p1-nome").fill("orçamento de obra");
    await expect(send(page)).toHaveAttribute("href", waHref("Olá! Os processos para a nossa conversa:\n\nProcesso 1: orçamento de obra"));
  });

  test("copy: with no clipboard on a plain http page, shows the text to select", async ({ page }) => {
    await page.goto(brUrl(PATH), { waitUntil: "networkidle" });
    await page.locator("#p1-nome").fill("orçamento de obra");
    await page.getByRole("button", { name: "Copiar o texto" }).click();
    await expect(page.getByLabel("Texto para copiar")).toBeVisible();
    await expect(page.getByLabel("Texto para copiar")).toHaveValue("Processo 1: orçamento de obra");
    await expect(page.getByRole("status")).toHaveText("Selecione o texto abaixo e copie.");
  });

  test("the sticky bar steps aside while the form's WhatsApp button is fully on screen", async ({ page, isMobile }) => {
    test.skip(!isMobile, "the sticky bar is mobile only");
    await page.goto(brUrl(PATH), { waitUntil: "networkidle" });
    await send(page).scrollIntoViewIfNeeded();
    await page.evaluate(() => window.scrollBy(0, -120));
    await expect(send(page)).toBeInViewport({ ratio: 1 });
    await expect(page.locator('a[data-placement="sticky"]')).toBeHidden();
  });

  test("at 390 px nothing overflows and the two cards stack", async ({ page, isMobile }) => {
    test.skip(!isMobile, "phone layout");
    await page.setViewportSize({ width: 390, height: 800 });
    await page.goto(brUrl(PATH), { waitUntil: "networkidle" });
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
    const one = (await page.getByRole("group", { name: "Processo 1" }).boundingBox())!;
    const two = (await page.getByRole("group", { name: "Processo 2" }).boundingBox())!;
    expect(one.y + one.height).toBeLessThanOrEqual(two.y);
  });

  test("on desktop the two cards sit side by side", async ({ page, isMobile }) => {
    test.skip(isMobile, "two columns from md up");
    await page.goto(brUrl(PATH), { waitUntil: "networkidle" });
    await page.getByRole("group", { name: "Processo 1" }).scrollIntoViewIfNeeded();
    const one = (await page.getByRole("group", { name: "Processo 1" }).boundingBox())!;
    const two = (await page.getByRole("group", { name: "Processo 2" }).boundingBox())!;
    expect(one.x + one.width).toBeLessThanOrEqual(two.x);
    expect(Math.abs(one.y - two.y)).toBeLessThanOrEqual(1);
  });

  test("the language switcher leads to the Italian home, which has no such page", async ({ page }) => {
    await page.goto(brUrl(PATH), { waitUntil: "networkidle" });
    await expect(page.getByRole("link", { name: "Italiano", exact: true }).first()).toHaveAttribute("href", "https://amiticia.cc/it");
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
