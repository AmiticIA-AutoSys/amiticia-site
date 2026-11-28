import { describe, expect, it } from "vitest";
import { brCopy } from "../../../copy/br";
import { ladderLength, ladderSegments } from "./ladder";

describe("the timeline ladder of the process map", () => {
  it("works one unit per step and waits one weight per queue, never after the last step", () => {
    const segments = ladderSegments([{ queue: true }, {}, { queue: true }], () => 5);
    expect(segments).toEqual([
      { kind: "work", weight: 1 },
      { kind: "wait", weight: 5 },
      { kind: "work", weight: 1 },
      { kind: "work", weight: 1 },
    ]);
    expect(ladderLength(segments)).toBe(8);
  });

  it("is longer in the flow of today than in the redesigned one, and mostly waiting", () => {
    const home = brCopy.home;
    if (home.layout !== "consulting") throw new Error("the Brazilian home is the consulting layout");
    const { before, after } = home.hero.processMap;
    const today = ladderSegments(before.steps, () => 5);
    const redesigned = ladderSegments(after.steps, () => 2);
    expect(ladderLength(redesigned)).toBeLessThan(ladderLength(today) / 2);
    const waiting = (segs: typeof today) => segs.filter((s) => s.kind === "wait").reduce((n, s) => n + s.weight, 0);
    expect(waiting(today)).toBeGreaterThan(ladderLength(today) / 2);
    expect(waiting(redesigned)).toBeLessThan(ladderLength(redesigned) / 2);
  });
});
