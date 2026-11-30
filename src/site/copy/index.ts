import type { MarketId } from "../markets";
import type { MarketCopy, MetaCopy, PageId } from "./types";
import { brCopy } from "./br";
import { itCopy } from "./it";

const copies: Partial<Record<MarketId, MarketCopy>> = { br: brCopy, it: itCopy };

/** The copy of a market. Throws for a market without copy, so a missing translation fails the build. */
export const copyFor = (market: MarketId): MarketCopy => {
  const copy = copies[market];
  if (!copy) throw new Error(`No copy for market "${market}"`);
  return copy;
};

/** What every page's copy carries: its head tags, the WhatsApp message and the sticky bar label. */
export interface PageCopy {
  meta: MetaCopy;
  whatsappMessage: string;
  /** null: the page has no mobile sticky bar. */
  stickyCta: string | null;
}

/** The copy of `page` in a market's copy. Throws when the market has no such page, so a route cannot outlive its copy. */
export const pageCopyOf = (copy: MarketCopy, page: PageId): PageCopy => {
  const found = copy[page];
  if (!found) throw new Error(`No copy for page "${page}"`);
  return found;
};

/** Fills a pending claim's template, or returns null while its value is unconfirmed. */
export const fillClaim = (claim: { value: string | null; template: string }): string | null =>
  claim.value === null ? null : claim.template.replace("{value}", claim.value);

/** Puts a product's name into a not-available page string ("{product} non è disponibile…"). */
export const fillProduct = (text: string, product: string): string => text.split("{product}").join(product);
