// Sliding-window limiter, in memory. It resets when the container restarts, which is acceptable for
// a form that gets a handful of submissions a day.

export interface Limiter {
  /** Consumes one slot for the key when there is one left. */
  take(key: string): { ok: true } | { ok: false; retryAfterSec: number };
}

const SWEEP_ABOVE = 10_000;

export function createLimiter(opts: { max: number; windowMs: number; now?: () => number }): Limiter {
  const now = opts.now ?? Date.now;
  const hits = new Map<string, number[]>();

  function live(key: string, t: number): number[] {
    const kept = (hits.get(key) ?? []).filter((h) => t - h < opts.windowMs);
    if (kept.length) hits.set(key, kept);
    else hits.delete(key);
    return kept;
  }

  return {
    take(key) {
      const t = now();
      if (hits.size > SWEEP_ABOVE) for (const k of [...hits.keys()]) live(k, t);
      const kept = live(key, t);
      if (kept.length >= opts.max) {
        return { ok: false, retryAfterSec: Math.max(1, Math.ceil((kept[0] + opts.windowMs - t) / 1000)) };
      }
      kept.push(t);
      hits.set(key, kept);
      return { ok: true };
    },
  };
}
