/** The lengths of the timeline ladder drawn under each flow of the process map: pure, so a test holds them. */

export interface LadderSegment {
  kind: "wait" | "work";
  weight: number;
}

/**
 * The segments of a flow's timeline: each step works for one unit, each queue waits for its own
 * weight. Pure, so a test holds it.
 */
export const ladderSegments = (steps: Array<{ queue?: boolean }>, queueWeight: (index: number) => number): LadderSegment[] =>
  steps.flatMap((s, i): LadderSegment[] => [
    { kind: "work", weight: 1 },
    ...(s.queue && i < steps.length - 1 ? ([{ kind: "wait", weight: queueWeight(i) }] as LadderSegment[]) : []),
  ]);

export const ladderLength = (segments: LadderSegment[]) => segments.reduce((sum, s) => sum + s.weight, 0);
