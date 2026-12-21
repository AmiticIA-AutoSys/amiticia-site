import { expect, test } from "@playwright/test";
import type { Umami } from "../src/site/analytics";
import { BR_HOST, brUrl, getAs, sitePages } from "./fixtures";

type Pageview = { url: string; referrer: string; title: string };
type Entry = { identify: string } | { pageview: Pageview } | { event: string; data: unknown };

declare global {
  interface Window {
    analyticsCalls: Entry[];
  }
}

test("the Docker image serves every market page with our Umami tag", async ({ request, isMobile }) => {
  test.skip(!isMobile, "HTML is viewport-independent");
  for (const { host, path } of sitePages) {
    const response = await getAs(request, host, path, { maxRedirects: 0 });
    expect(response.status()).toBe(200);
    const html = await response.text();
    expect(html).toContain('id="umami-script"');
    expect(html).toContain('src="https://visitas.amiticia.cc/v.js"');
    expect(html).toContain('data-website-id="493f826f-ac21-4056-8f02-e43e02ae5d43"');
  }
});

test("identifies a WaHub visit, removes lead details from the pageview and tracks WhatsApp", async ({ context, page }) => {
  // The site host resolves to the Docker container. Keep the WhatsApp popup and any other external calls offline.
  await context.route((url) => url.hostname !== BR_HOST, (route) => route.abort());
  await page.route("**/api/processos/evento", (route) => route.fulfill({ json: { ok: true } }));
  await page.addInitScript(() => {
    window.analyticsCalls = [];
    const umami: Umami = {
      identify: (code) => { window.analyticsCalls.push({ identify: code }); },
      track: (event, data) => {
        if (typeof event === "string") window.analyticsCalls.push({ event, data });
        if (typeof event === "function") {
          const defaults = { url: location.href, referrer: document.referrer, title: document.title };
          const { url, referrer, title } = event(defaults) as Pageview;
          window.analyticsCalls.push({ pageview: { url, referrer, title } });
        }
      },
    };
    window.umami = umami;
  });

  await page.goto(brUrl("/processos?nome=Ana&empresa=Acme&wh=AB12CD34"), {
    referer: brUrl("/?nome=Ana&empresa=Acme"),
  });
  await expect(page.locator("#umami-script")).toHaveCount(1);
  const calls = () => page.evaluate(() => window.analyticsCalls);
  await expect.poll(calls).toEqual([
    { identify: "AB12CD34" },
    { pageview: { url: "/processos", referrer: brUrl("/"), title: "AmiticIA - Escolha dois processos para a conversa" } },
  ]);

  await page.locator('a[data-placement="header"][href^="https://wa.me/"]:visible').click();
  await expect.poll(calls).toContainEqual({
    event: "whatsapp-click",
    data: { market: "br", page: "processos", placement: "header" },
  });
});
