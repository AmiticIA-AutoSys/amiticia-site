import { useEffect, useState } from "react";
import { cn } from "@/lib/utils";
import { useSitePage } from "./page-context";
import { WhatsAppButton } from "./WhatsAppButton";

/** In-page WhatsApp buttons that make the sticky bar redundant while fully on screen. */
const PAGE_CTAS =
  'a[data-placement="hero"], a[data-placement="cta"], a[data-placement="video"], a[data-placement="form"]';

/**
 * Anything marked `data-sticky-aside` (the form card) keeps the bar away while any part of it is on
 * screen: the visitor is filling it in, and a green button under the fingers is a second thing to press.
 */
const ASIDE = "[data-sticky-aside]";

/**
 * Mobile only (< md): a full-width WhatsApp button pinned to the bottom, safe-area aware.
 * SiteLayout reserves its height at the end of the page so it never covers content.
 * It steps aside while the hero, closing, video end-card or form send button is fully visible, or while a
 * `data-sticky-aside` block is on screen, so the two never stack; without JS (or IntersectionObserver) it simply stays.
 */
export const StickyWhatsAppBar = () => {
  const { stickyCta, page } = useSitePage();
  const [hidden, setHidden] = useState(false);

  useEffect(() => {
    if (typeof IntersectionObserver === "undefined") return;
    const onScreen = new Set<Element>();
    const io = new IntersectionObserver(
      (entries) => {
        for (const e of entries) {
          const needed = e.target.matches(ASIDE) ? Number.MIN_VALUE : 0.99;
          if (e.intersectionRatio >= needed) onScreen.add(e.target);
          else onScreen.delete(e.target);
        }
        setHidden(onScreen.size > 0);
      },
      { threshold: [0, 0.99, 1] },
    );
    // Buttons can mount later (the video's end card), and leave: watch the DOM for both.
    const sync = () => {
      document.querySelectorAll(`${PAGE_CTAS}, ${ASIDE}`).forEach((t) => io.observe(t));
      for (const t of onScreen) if (!t.isConnected) onScreen.delete(t);
      setHidden(onScreen.size > 0);
    };
    sync();
    const mo = new MutationObserver(sync);
    mo.observe(document.body, { childList: true, subtree: true });
    return () => {
      mo.disconnect();
      io.disconnect();
    };
  }, [page]);

  return (
    <div
      className={cn(
        "fixed inset-x-0 bottom-0 z-30 border-t border-border/70 bg-background/85 px-4 pb-[calc(12px+env(safe-area-inset-bottom,0px))] pt-3 backdrop-blur-xl md:hidden",
        "transition-[transform,opacity,visibility] duration-[280ms] ease-[cubic-bezier(.22,1,.36,1)]",
        hidden && "invisible translate-y-full opacity-0",
      )}
    >
      <WhatsAppButton placement="sticky" variant="bar">
        {stickyCta}
      </WhatsAppButton>
    </div>
  );
};
