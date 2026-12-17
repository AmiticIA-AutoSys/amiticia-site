import { routerFuture } from "./router-future";
import { describe, expect, it } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { alternateMarkets, extraPagePath, homePath, liveMarkets, markets, productPath } from "./markets";
import { productsFor } from "./products";
import { metaFor, prerenderFile, prerenderPaths, siteRoutes } from "./routes";
import { copyFor } from "./copy";
import { LanguageSwitcher } from "./layout/LanguageSwitcher";

describe("market and product registry", () => {
  it("has br and it live, en not yet", () => {
    expect(liveMarkets().map((m) => m.id)).toEqual(["br", "it"]);
    expect(markets.br.lang).toBe("pt-BR");
    expect(markets.it.lang).toBe("it-IT");
  });

  it("gives each market its own origin and path prefix: Brazil has none", () => {
    expect(markets.br).toMatchObject({ origin: "https://amiticia.com.br", basePath: "" });
    expect(markets.it).toMatchObject({ origin: "https://amiticia.cc", basePath: "/it" });
    expect(markets.en).toMatchObject({ origin: "https://amiticia.cc", basePath: "/en" });
  });

  it("builds route paths only from the registry helpers", () => {
    expect(homePath("br")).toBe("/");
    expect(homePath("it")).toBe("/it");
    expect(productPath("br", "wahub")).toBe("/wahub");
    expect(productPath("it", "wahub")).toBe("/it/wahub");
  });

  it("lists only WaHub under /br", () => {
    expect(productsFor("br").map((p) => p.name)).toEqual(["WaHub"]);
  });

  it("lists only WaHub under /it", () => {
    expect(productsFor("it").map((p) => p.name)).toEqual(["WaHub"]);
  });

  it("lists nothing for a market that is not live", () => {
    expect(productsFor("en")).toEqual([]);
  });

  it("prerenders each live market's home, its product pages and the extra pages it lists", () => {
    expect(prerenderPaths).toEqual(["/", "/wahub", "/processos", "/privacidade", "/it", "/it/wahub"]);
  });

  it("writes each page to dist/<market>/<path within the market>/index.html, never over the SPA shell", () => {
    expect(siteRoutes.map(prerenderFile)).toEqual([
      "br/index.html",
      "br/wahub/index.html",
      "br/processos/index.html",
      "br/privacidade/index.html",
      "it/index.html",
      "it/wahub/index.html",
    ]);
    expect(siteRoutes.map(prerenderFile)).not.toContain("index.html");
  });

  it("leaves the market pages indexable", () => {
    expect(metaFor("/it/wahub")?.noindex).toBeFalsy();
    expect(metaFor("/processos")?.noindex).toBeFalsy();
    expect(metaFor("/privacidade")?.noindex).toBeFalsy();
  });

  it("gives the form page to Brazil only: Italy has no route, no copy and no meta for it", () => {
    expect(markets.br.pages).toContain("processos");
    expect(markets.it.pages).toEqual([]);
    expect(extraPagePath("br", "processos")).toBe("/processos");
    expect(siteRoutes.filter((r) => r.page === "processos").map((r) => `${r.market} ${r.path}`)).toEqual(["br /processos"]);
    expect(metaFor("/it/processos")).toBeUndefined();
    expect(metaFor("/processos")).toMatchObject({
      title: "AmiticIA - Escolha dois processos para a conversa",
      origin: "https://amiticia.com.br",
      ogImage: "/og/br-processos.jpg",
    });
  });

  it("gives the privacy page to Brazil only, sharing the home's image, and links it from the Brazilian footer", () => {
    expect(markets.br.pages).toEqual(["processos", "privacidade"]);
    expect(siteRoutes.filter((r) => r.page === "privacidade").map((r) => `${r.market} ${r.path}`)).toEqual(["br /privacidade"]);
    expect(metaFor("/it/privacidade")).toBeUndefined();
    expect(metaFor("/privacidade")).toMatchObject({
      title: "AmiticIA - Privacidade",
      origin: "https://amiticia.com.br",
      ogImage: "/og/br-home.jpg",
    });
    expect(copyFor("br").common.footer.links).toContainEqual({ label: "Privacidade", to: "/privacidade" });
    expect(copyFor("it").privacidade).toBeUndefined();
  });
});

describe("LanguageSwitcher", () => {
  it("lists the other live markets", () => {
    expect(alternateMarkets("br").map((m) => m.id)).toEqual(["it"]);
    expect(alternateMarkets("it").map((m) => m.id)).toEqual(["br"]);
  });

  it("renders nothing when there is no other market", () => {
    const { container } = render(
      <MemoryRouter future={routerFuture}>
        <LanguageSwitcher market="br" alternates={[]} />
      </MemoryRouter>,
    );
    expect(container).toBeEmptyDOMElement();
  });

  const switcherHref = (market: "br" | "it", path: string | undefined, name: string) => {
    render(
      <MemoryRouter future={routerFuture}>
        <LanguageSwitcher market={market} path={path} label="Idioma" />
      </MemoryRouter>,
    );
    return screen.getByRole("link", { name });
  };

  it("links to the same page on the other market's domain (absolute URL)", () => {
    expect(switcherHref("br", "/wahub", "Italiano")).toHaveAttribute("href", "https://amiticia.cc/it/wahub");
  });

  it("maps the Brazilian home to the Italian one", () => {
    cleanup();
    expect(switcherHref("br", "/", "Italiano")).toHaveAttribute("href", "https://amiticia.cc/it");
  });

  it("maps Italian pages to clean Brazilian URLs", () => {
    expect(switcherHref("it", "/it/wahub", "Português")).toHaveAttribute("href", "https://amiticia.com.br/wahub");
    cleanup();
    expect(switcherHref("it", "/it", "Português")).toHaveAttribute("href", "https://amiticia.com.br/");
  });

  it("offers nothing on the form page: it is Brazilian only, so there is no counterpart to link to", () => {
    const { container } = render(
      <MemoryRouter future={routerFuture}>
        <LanguageSwitcher market="br" path="/processos" label="Idioma" />
      </MemoryRouter>,
    );
    expect(container).toBeEmptyDOMElement();
  });

  it("still offers Italiano, to its home, when an explicit list names it for the form page", () => {
    render(
      <MemoryRouter future={routerFuture}>
        <LanguageSwitcher market="br" path="/processos" alternates={alternateMarkets("br")} label="Idioma" />
      </MemoryRouter>,
    );
    expect(screen.getByRole("link", { name: "Italiano" })).toHaveAttribute("href", "https://amiticia.cc/it");
  });

  it("keeps hreflang on the switcher link", () => {
    expect(switcherHref("br", "/wahub", "Italiano")).toHaveAttribute("hreflang", "it-IT");
  });

  it("links to the other market's home when the page is unknown", () => {
    render(
      <MemoryRouter future={routerFuture}>
        <LanguageSwitcher market="it" label="Lingua" />
      </MemoryRouter>,
    );
    expect(screen.getByRole("link", { name: "Português" })).toHaveAttribute("href", "https://amiticia.com.br/");
  });
});
