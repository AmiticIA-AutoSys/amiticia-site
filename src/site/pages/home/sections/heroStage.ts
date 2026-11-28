/** What the two hero illustrations (the Italian chat, the Brazilian process map) share. */

/*
 * Staging: items marked data-at="1|2|3" appear when the root carries the class s1/s2/s3.
 * They are hidden only under html.js; before the app mounts a CSS fallback (site.css
 * v2-reveal-fallback) shows them after 2.5 s, and reduced motion shows them at once.
 */
export const heroStageCss = `
html.js [data-hero-illustration] [data-at]{opacity:0;transform:translateY(10px);transition:opacity 600ms var(--ease),transform 600ms var(--ease)}
html.js:not(.v2-ready) [data-hero-illustration] [data-at]{animation:v2-reveal-fallback 1ms linear 2.5s forwards}
html [data-hero-illustration].s1 [data-at="1"],html [data-hero-illustration].s2 [data-at="2"],html [data-hero-illustration].s3 [data-at="3"]{opacity:1;transform:none;animation:none}
@media (prefers-reduced-motion: reduce){html.js [data-hero-illustration] [data-at]{opacity:1;transform:none;animation:none;transition:none}}
`;

/** The raised card both illustrations draw on. */
export const heroCardClass =
  "relative rounded-[20px] border border-border bg-surface-raised/95 shadow-[var(--hairline),0_24px_60px_-28px_rgba(0,0,0,0.8)] backdrop-blur";
