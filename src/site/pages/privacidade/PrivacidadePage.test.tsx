import { afterEach, describe, expect, it } from "vitest";
import { cleanup, render, screen, within } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { routerFuture } from "../../router-future";
import { SiteRoutes } from "../../routes";

const renderPage = () =>
  render(
    <MemoryRouter initialEntries={["/privacidade"]} future={routerFuture}>
      <SiteRoutes />
    </MemoryRouter>,
  );

afterEach(cleanup);

describe("/privacidade", () => {
  it("says, in order, how to leave, what we keep, why, links, sharing, retention, rights and who answers", () => {
    renderPage();
    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent("Seus dados com a AmiticIA");
    expect(screen.getAllByRole("heading", { level: 2 }).map((h) => h.textContent)).toEqual([
      "1Para não receber mais",
      "2O que guardamos e de onde vem",
      "3Para que usamos",
      "4Links e visitas ao site",
      "5Quem mais tem acesso",
      "6Por quanto tempo",
      "7Seus direitos",
      "8Quem responde e como falar conosco",
    ]);
  });

  it("gives both ways out and the e-mail as a mailto link", () => {
    renderPage();
    const sair = screen.getByRole("region", { name: /Para não receber mais/ });
    expect(sair).toHaveTextContent('No e-mail: responda "sair".');
    expect(sair).toHaveTextContent('No WhatsApp: toque em "Agora não" ou escreva "sair".');
    expect(within(sair).getByRole("link", { name: "contato@amiticia.com.br" })).toHaveAttribute("href", "mailto:contato@amiticia.com.br");
  });

  it("names the legal basis, the sources and the rights the law gives", () => {
    renderPage();
    const main = document.body;
    expect(main).toHaveTextContent("legítimo interesse (LGPD, art. 7º, IX, e art. 10)");
    expect(main).toHaveTextContent("Apollo, Snov.io, Hunter, Prospeo e Empresaqui");
    expect(main).toHaveTextContent("respondemos em até 15 dias");
    expect(screen.getByRole("link", { name: /gov\.br\/anpd/ })).toHaveAttribute("href", "https://www.gov.br/anpd");
    expect(within(screen.getByRole("region", { name: /Seus direitos/ })).getAllByRole("listitem")).toHaveLength(6);
    expect(screen.getByRole("link", { name: "formulário de processos" })).toHaveAttribute("href", "/processos");
  });

  it("shows a FALTA notice while the controller's legal identification is undecided", () => {
    renderPage();
    const note = within(screen.getByRole("region", { name: /Quem responde/ })).getByRole("note");
    expect(note).toHaveTextContent(/^FALTA: identificação legal do controlador/);
  });

  it("never shows a CNPJ (business rule for the site's public text)", () => {
    renderPage();
    expect(document.body.textContent).not.toMatch(/\d{2}\.?\d{3}\.?\d{3}\/?\d{4}-?\d{2}/);
  });
});
