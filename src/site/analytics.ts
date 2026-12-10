/**
 * Cookieless analytics through Umami (self-hosted). The script tag is injected by the
 * prerender only when the script URL and website ID are configured, with
 * data-auto-track="false", so every pageview and event goes through here.
 *
 * Calls made before the script has loaded are queued and flushed on its `load` event
 * (or on the next call that finds `window.umami`). Without Umami everything is a no-op.
 */
import type { MarketId } from "./markets";
import type { PageId } from "./copy/types";
import { WH_CODE } from "./wahub-link";

type UmamiPayload = Record<string, unknown>;

export interface Umami {
  track: (eventOrBuilder?: string | ((props: UmamiPayload) => UmamiPayload), data?: UmamiPayload) => void;
  identify: (id: string) => void;
}

declare global {
  interface Window {
    umami?: Umami;
  }
}

export type WhatsAppPlacement = "header" | "menu" | "hero" | "sticky" | "cta" | "card" | "video" | "form";

export interface WhatsAppClick {
  market: MarketId;
  page: PageId;
  placement: WhatsAppPlacement;
}

export const SCRIPT_ID = "umami-script";
const MAX_QUEUE = 50;
const CAMPAIGN_PARAMS = new Set(["utm_source", "utm_medium", "utm_campaign", "utm_term", "utm_content"]);
const WHATSAPP_HOSTS = new Set(["wa.me", "api.whatsapp.com"]);

type Call = (umami: Umami) => void;
let queue: Call[] = [];
let listening: HTMLElement | null = null;
let pageTrackingStarted = false;

const currentUmami = (): Umami | undefined =>
  typeof window !== "undefined" && typeof window.umami?.track === "function" ? window.umami : undefined;

const flush = () => {
  const umami = currentUmami();
  if (!umami) return;
  const pending = queue;
  queue = [];
  for (const call of pending) {
    try {
      call(umami);
    } catch {
      // Analytics must never break the page.
    }
  }
};

const listenForScript = () => {
  if (typeof document === "undefined") return;
  const script = document.getElementById(SCRIPT_ID);
  if (!script || script === listening) return;
  listening = script;
  script.addEventListener("load", flush, { once: true });
};

const send = (call: Call) => {
  if (typeof window === "undefined") return;
  if (queue.length < MAX_QUEUE) queue.push(call);
  if (currentUmami()) flush();
  else listenForScript();
};

export const trackEvent = (name: string, data: Record<string, string | number>): void => {
  send((umami) => umami.track(name, data));
};

const trackOutboundClick = ({ target }: MouseEvent): void => {
  if (!(target instanceof Element)) return;
  const link = target.closest<HTMLAnchorElement>("a[href]");
  if (!link || (link.protocol !== "https:" && link.protocol !== "http:")) return;
  if (link.host === window.location.host || WHATSAPP_HOSTS.has(link.hostname)) return;
  trackEvent("outbound-click", { host: link.host, page: window.location.pathname });
};

export const trackPageview = (): void => {
  if (typeof window === "undefined") return;
  const params = new URLSearchParams(window.location.search);
  if (!pageTrackingStarted) {
    pageTrackingStarted = true;
    document.addEventListener("click", trackOutboundClick);
    const code = params.get("wh") ?? "";
    if (WH_CODE.test(code)) send((umami) => umami.identify(code));
  }

  const campaign = new URLSearchParams();
  for (const [key, value] of params) {
    if (CAMPAIGN_PARAMS.has(key)) campaign.append(key, value);
  }
  const query = campaign.toString();
  const url = window.location.pathname + (query ? `?${query}` : "");
  const referrer = document.referrer.split(/[?#]/, 1)[0];
  const title = document.title;
  send((umami) => umami.track((props) => ({ ...props, url, referrer, title })));
};

export const trackWhatsAppClick = ({ market, page, placement }: WhatsAppClick): void => {
  trackEvent("whatsapp-click", { market, page, placement });
};

export const __resetAnalyticsForTests = (): void => {
  queue = [];
  listening = null;
  pageTrackingStarted = false;
  document.removeEventListener("click", trackOutboundClick);
};
