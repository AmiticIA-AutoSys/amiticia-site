import "@testing-library/jest-dom/vitest";
import { cleanup } from "@testing-library/react";
import { afterEach, beforeEach } from "vitest";

afterEach(() => {
  cleanup();
});

// jsdom does not implement scrolling; SiteLayout scrolls on navigation.
window.scrollTo = (() => {}) as typeof window.scrollTo;
Element.prototype.scrollIntoView = () => {};

// jsdom has no navigator.sendBeacon, and the /processos page reports its visits with one: without a stand-in
// every test that renders the page would fall back to a fetch no test expects. A test that asserts on the
// beacon replaces it (see ProcessosPage.test.tsx); this puts the quiet one back before each test.
beforeEach(() => {
  Object.defineProperty(navigator, "sendBeacon", { configurable: true, writable: true, value: () => true });
});
