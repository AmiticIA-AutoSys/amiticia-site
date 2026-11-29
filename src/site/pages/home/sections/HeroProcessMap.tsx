import { useEffect, useState } from "react";
import { useReducedMotion } from "motion/react";
import { Cable, LayoutDashboard, ScanText, Undo2, UserCheck, type LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils";
import type { ProcessMapCopy, ProcessMapToolKind } from "../../../copy/types";
import { heroCardClass, heroStageCss } from "./heroStage";
import { labelClass } from "./recipes";
import { ladderLength, ladderSegments } from "./ladder";
import { BoxFooter, Connector, Kaizen, Ladder, ProcessBox, STALL, VsmDefs } from "./vsm";

const STEP_MS = 700;

const toolIcon: Record<ProcessMapToolKind, LucideIcon> = {
  read: ScanText,
  integration: Cable,
  person: UserCheck,
  dashboard: LayoutDashboard,
};

/** How long work waits in a queue, against one unit for working a step: the picture of a wait, never a measure. */
const QUEUE_BEFORE_STALL = 8;
const QUEUE = 5;
const QUEUE_REDESIGNED = 2;

/**
 * Layout and staging of the map, scoped to it. The two flows sit side by side when the card is wide
 * enough (the desktop hero) and stack when it is not (a phone). `vsm-fade` is the staged fade for what
 * has its own place on the page (the loop arrow, the burst), so it cannot take `data-at`'s shift.
 */
const mapCss = `
.vsm-flows{container-type:inline-size;container-name:vsm}
.vsm-grid{display:grid;grid-template-columns:minmax(0,1fr)}
.vsm-after{margin-top:20px;padding-top:20px;border-top:1px solid hsl(var(--border)/.7)}
@container vsm (min-width:420px){
.vsm-grid{grid-template-columns:minmax(0,1fr) minmax(0,1fr)}
.vsm-before{padding-right:14px}
.vsm-after{margin-top:0;padding-top:0;border-top:0;padding-left:14px;border-left:1px solid hsl(var(--border)/.7)}
}
html.js [data-process-map] .vsm-fade{opacity:0;transition:opacity 600ms var(--ease)}
html.js:not(.v2-ready) [data-process-map] .vsm-fade{animation:v2-reveal-fallback 1ms linear 2.5s forwards}
html [data-process-map].s1 .vsm-fade{opacity:1;animation:none}
@media (prefers-reduced-motion: reduce){html.js [data-process-map] .vsm-fade{opacity:1;animation:none;transition:none}}
`;

/** The rework loop is drawn in the left gutter of the steps it crosses, one stretch per step, so no position is measured. */
const loopStretch = (index: number, from: number, to: number): "to" | "through" | "from" | null =>
  index === to ? "to" : index === from ? "from" : index > to && index < from ? "through" : null;

const LoopStretch = ({ kind }: { kind: "to" | "through" | "from" }) => {
  const line = { borderColor: STALL };
  return (
    <>
      <span
        aria-hidden="true"
        className={cn(
          "vsm-fade absolute left-[6px] w-[22px] border-l-2",
          kind === "to" && "bottom-0 top-[26px] rounded-tl-[10px] border-t-2",
          kind === "through" && "bottom-0 top-0",
          kind === "from" && "top-0 h-[28px] rounded-bl-[10px] border-b-2",
        )}
        style={line}
      />
      {kind === "to" && (
        <svg
          aria-hidden="true"
          width="8"
          height="10"
          viewBox="0 0 8 10"
          className="vsm-fade absolute left-[20px] top-[22px]"
        >
          <path d="M0 1 8 5 0 9z" style={{ fill: STALL }} />
        </svg>
      )}
    </>
  );
};

/**
 * The one-page map we deliver after the free conversation, as an example, drawn as a value stream map:
 * the process of today with the queues where work waits, the step that stalls (a kaizen burst) and the
 * rework loop, then the same flow redesigned with the tool that does each step, and under each flow
 * its timeline ladder (waiting against working). It replaces the WaHub chat under the Brazilian hero,
 * so the company reads as a consultancy with a range of tools, not a chatbot vendor. Built in code, no
 * client, no money, no result (DESIGN.md rule 8). The drawing is decorative and hidden from assistive
 * technology; what is left for it to read is each flow as a list of its steps, with the words of the
 * burst, the loop, the queues and the tools. Staging as the chat's: the stalls and the waits appear
 * first (data-at="1"), then the redesigned flow (2), then its tools (3); reduced motion shows the final
 * state at once.
 */
export const HeroProcessMap = ({ copy, className }: { copy: ProcessMapCopy; className?: string }) => {
  const reduce = useReducedMotion();
  const [step, setStep] = useState(0);

  useEffect(() => {
    if (reduce) {
      setStep(3);
      return;
    }
    const timers = [1, 2, 3].map((n) => setTimeout(() => setStep(n), STEP_MS * n));
    return () => timers.forEach(clearTimeout);
  }, [reduce]);

  const { before, after } = copy;
  const beforeLadder = ladderSegments(before.steps, (i) => (before.steps[i + 1]?.stall ? QUEUE_BEFORE_STALL : QUEUE));
  const afterLadder = ladderSegments(after.steps, () => QUEUE_REDESIGNED);
  // One scale under both flows: the redesigned wave is shorter because it waits less.
  const scale = Math.max(ladderLength(beforeLadder), ladderLength(afterLadder));
  const rework = before.steps.findIndex((s) => s.rework);
  const reworkTo = rework >= 0 ? before.steps[rework].rework!.to : -1;

  return (
    <div
      role="group"
      aria-labelledby="process-map-title"
      data-hero-illustration=""
      data-process-map=""
      className={cn(
        "relative mx-auto w-full max-w-[480px]",
        step >= 1 && "s1",
        step >= 2 && "s2",
        step >= 3 && "s3",
        className,
      )}
    >
      <style dangerouslySetInnerHTML={{ __html: heroStageCss + mapCss }} />
      <VsmDefs />

      <div className={cn(heroCardClass, "p-4 sm:p-5")}>
        <p aria-hidden="true" className={cn("text-[11px] text-subtle-foreground", labelClass)}>
          {copy.label}
        </p>
        <p id="process-map-title" className="mt-1.5 text-[15px] font-bold leading-snug">
          {copy.title}
        </p>

        <div className="vsm-flows mt-4">
          <div className="vsm-grid">
            <div className="vsm-before min-w-0">
              <p className={cn("text-[11px] text-muted-foreground", labelClass)}>{before.label}</p>
              <ol className="mt-3">
                {before.steps.map((s, i) => {
                  const stretch = rework >= 0 ? loopStretch(i, rework, reworkTo) : null;
                  return (
                    <li key={s.text} className="relative pl-7">
                      {stretch && <LoopStretch kind={stretch} />}
                      <div className="relative">
                        <ProcessBox
                          n={i + 1}
                          tone="plain"
                          stalled={Boolean(s.stall)}
                          textClassName={s.stall ? "pr-[38px] font-semibold text-foreground" : undefined}
                          footer={
                            s.rework && (
                              <BoxFooter tone="stall" className="vsm-fade">
                                <Undo2 aria-hidden="true" className="h-3 w-3" />
                                {s.rework.label}
                              </BoxFooter>
                            )
                          }
                        >
                          {s.text}
                        </ProcessBox>
                        {s.stall && <Kaizen className="vsm-fade -right-3 -top-5">{s.stall}</Kaizen>}
                      </div>
                      {i < before.steps.length - 1 && <Connector flow="push" queue={s.queue} label={copy.queue} />}
                    </li>
                  );
                })}
              </ol>
              <div data-at="1" className="mt-2">
                <Ladder segments={beforeLadder} scale={scale} tone="grey" labels={copy.ladder} />
              </div>
            </div>

            <div data-at="2" className="vsm-after min-w-0">
              <p className={cn("text-[11px] text-brand-cyan", labelClass)}>{after.label}</p>
              <ol className="mt-3">
                {after.steps.map((s, i) => {
                  const Icon = toolIcon[s.kind];
                  return (
                    <li key={s.tool}>
                      <ProcessBox
                        n={i + 1}
                        tone="brand"
                        footer={
                          <span data-at="3" className="block">
                            <BoxFooter tone="brand">
                              <Icon aria-hidden="true" className="h-3 w-3" />
                              {s.tool}
                            </BoxFooter>
                          </span>
                        }
                      >
                        {s.text}
                      </ProcessBox>
                      {i < after.steps.length - 1 && <Connector flow="flow" queue={s.queue} label={copy.queue} />}
                    </li>
                  );
                })}
              </ol>
              <div className="mt-2">
                <Ladder segments={afterLadder} scale={scale} tone="brand" labels={copy.ladder} />
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
