import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, screen } from "@testing-library/react";
import { __resetAnalyticsForTests, trackPageview, trackWhatsAppClick } from "./analytics";

const installUmami = () => {
  const track = vi.fn();
  const identify = vi.fn();
  window.umami = { track, identify };
  return { track, identify };
};

beforeEach(() => {
  __resetAnalyticsForTests();
  delete window.umami;
  document.getElementById("umami-script")?.remove();
});

afterEach(() => {
  delete window.umami;
  window.history.replaceState(null, "", "/");
  vi.restoreAllMocks();
});

describe("analytics", () => {
  it("sends a whatsapp-click event with market, page and placement", () => {
    const { track } = installUmami();
    trackWhatsAppClick({ market: "br", page: "wahub", placement: "hero" });
    expect(track).toHaveBeenCalledWith("whatsapp-click", {
      market: "br",
      page: "wahub",
      placement: "hero",
    });
  });

  it("does not throw when umami is absent", () => {
    expect(() => trackWhatsAppClick({ market: "br", page: "home", placement: "header" })).not.toThrow();
    expect(() => trackPageview()).not.toThrow();
  });

  it("queues events made before the script loads and flushes them when it loads", () => {
    const script = document.createElement("script");
    script.id = "umami-script";
    document.head.appendChild(script);

    trackPageview();
    trackWhatsAppClick({ market: "br", page: "wahub", placement: "sticky" });

    const { track } = installUmami();
    expect(track).not.toHaveBeenCalled();
    script.dispatchEvent(new Event("load"));

    expect(track).toHaveBeenCalledTimes(2);
    expect(track.mock.calls[0][0]).toBeTypeOf("function");
    expect(track.mock.calls[1]).toEqual([
      "whatsapp-click",
      { market: "br", page: "wahub", placement: "sticky" },
    ]);
  });

  it("flushes the queue on the next call once umami is present", () => {
    trackWhatsAppClick({ market: "br", page: "home", placement: "hero" });
    const { track } = installUmami();
    trackWhatsAppClick({ market: "br", page: "home", placement: "cta" });
    expect(track.mock.calls.map((c) => c[1].placement)).toEqual(["hero", "cta"]);
  });

  it("records the pageview with the path at the time of the call", () => {
    window.history.pushState({}, "", "/wahub");
    trackPageview();
    window.history.pushState({}, "", "/");
    const { track } = installUmami();
    trackPageview();
    const first = track.mock.calls[0][0] as (p: Record<string, unknown>) => Record<string, unknown>;
    expect(first({ website: "x" })).toMatchObject({ website: "x", url: "/wahub" });
  });

  it("only sends allowlisted campaign parameters and strips the referrer's query and fragment", () => {
    window.history.replaceState(null, "", "/processos?nome=Ana&empresa=X&wh=AB12CD34&utm_medium=whatsapp");
    vi.spyOn(document, "referrer", "get").mockReturnValue("https://x.com/a?b=c#d");
    const { track } = installUmami();

    trackPageview();

    const defaults = { website: "x", referrer: "https://x.com/a?b=c#d" };
    expect(track.mock.calls[0][0](defaults)).toMatchObject({
      url: "/processos?utm_medium=whatsapp",
      referrer: "https://x.com/a",
      title: document.title,
    });
  });

  it("keeps campaign parameters in their original order, including repeated keys", () => {
    window.history.replaceState(
      null,
      "",
      "/processos?utm_content=link&utm_campaign=sales&ref=Ana&utm_source=email&utm_term=a%20b&utm_medium=test&utm_source=other&utm_custom=hidden#form",
    );
    const { track } = installUmami();
    trackPageview();
    expect(track.mock.calls[0][0]({}).url).toBe(
      "/processos?utm_content=link&utm_campaign=sales&utm_source=email&utm_term=a+b&utm_medium=test&utm_source=other",
    );
  });

  it("identifies the landing code once before flushing the first pageview", () => {
    window.history.replaceState(null, "", "/processos?wh=AB12CD34");
    const script = document.createElement("script");
    script.id = "umami-script";
    document.head.appendChild(script);

    trackPageview();
    trackPageview();
    const { identify, track } = installUmami();
    script.dispatchEvent(new Event("load"));
    trackPageview();

    expect(identify.mock.calls).toEqual([["AB12CD34"]]);
    expect(identify.mock.invocationCallOrder[0]).toBeLessThan(track.mock.invocationCallOrder[0]);
    expect(track).toHaveBeenCalledTimes(3);
  });

  it("ignores an invalid landing code and codes added by later navigation", () => {
    window.history.replaceState(null, "", "/processos?wh=bad!");
    const { identify } = installUmami();
    trackPageview();
    window.history.replaceState(null, "", "/wahub?wh=XY12ZW34");
    trackPageview();
    expect(identify).not.toHaveBeenCalled();
  });

  it("tracks external links once and ignores same-host links and WhatsApp links", () => {
    window.history.replaceState(null, "", "/processos?nome=Ana");
    const { track } = installUmami();
    trackPageview();
    trackPageview();
    track.mockClear();
    const container = document.createElement("div");
    container.innerHTML = `
      <a href="https://example.com/path?name=Ana" target="_blank"><span>External</span></a>
      <a href="/wahub" target="_blank">Internal</a>
      <a href="https://wa.me/123" target="_blank">WhatsApp short link</a>
      <a href="https://api.whatsapp.com/send" target="_blank">WhatsApp web link</a>
      <a href="whatsapp://send" target="_blank">WhatsApp app link</a>
    `;
    document.body.appendChild(container);
    try {
      fireEvent.click(screen.getByText("External"));
      for (const name of ["Internal", "WhatsApp short link", "WhatsApp web link", "WhatsApp app link"]) {
        fireEvent.click(screen.getByRole("link", { name }));
      }
      expect(track.mock.calls).toEqual([["outbound-click", { host: "example.com", page: "/processos" }]]);
    } finally {
      container.remove();
    }
  });
});
