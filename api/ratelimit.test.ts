import { describe, expect, it } from "vitest";
import { createLimiter } from "./ratelimit.ts";

describe("createLimiter", () => {
  it("lets max through per window and then says how long to wait", () => {
    let t = 0;
    const l = createLimiter({ max: 3, windowMs: 3600_000, now: () => t });
    expect(l.take("a")).toEqual({ ok: true });
    t = 1000;
    expect(l.take("a")).toEqual({ ok: true });
    t = 2000;
    expect(l.take("a")).toEqual({ ok: true });
    t = 3000;
    expect(l.take("a")).toEqual({ ok: false, retryAfterSec: 3597 });
  });

  it("keeps keys apart", () => {
    const l = createLimiter({ max: 1, windowMs: 1000, now: () => 0 });
    expect(l.take("a").ok).toBe(true);
    expect(l.take("a").ok).toBe(false);
    expect(l.take("b").ok).toBe(true);
  });

  it("frees a slot when the oldest hit leaves the window", () => {
    let t = 0;
    const l = createLimiter({ max: 2, windowMs: 1000, now: () => t });
    l.take("a");
    t = 500;
    l.take("a");
    t = 999;
    expect(l.take("a").ok).toBe(false);
    t = 1000;
    expect(l.take("a").ok).toBe(true);
    expect(l.take("a").ok).toBe(false);
  });

  it("does not spend a slot on a refused request", () => {
    let t = 0;
    const l = createLimiter({ max: 1, windowMs: 1000, now: () => t });
    l.take("a");
    for (let i = 0; i < 50; i++) l.take("a");
    t = 1000;
    expect(l.take("a").ok).toBe(true);
  });
});
