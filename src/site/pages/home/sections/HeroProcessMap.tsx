import { useEffect, useState } from "react";
import { useReducedMotion } from "motion/react";
import { Cable, LayoutDashboard, ScanText, UserCheck, type LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils";
import type { ProcessMapCopy, ProcessMapToolKind } from "../../../copy/types";
import { heroCardClass, heroStageCss } from "./heroStage";
import { labelClass } from "./recipes";

const STEP_MS = 700;

/** Where a step stalls: the warm hue of the palette (22 85% 70%), the only non-brand colour in the card. */
const STALL = "hsl(22 85% 70%)";

const toolIcon: Record<ProcessMapToolKind, LucideIcon> = {
  read: ScanText,
  integration: Cable,
  person: UserCheck,
  dashboard: LayoutDashboard,
};

/** The small numbered disc on the rail; it covers the line so the line runs between discs. */
const Marker = ({ n, tone }: { n: number; tone: "plain" | "stall" | "brand" }) => (
  <span
    className={cn(
      "relative z-10 inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full border bg-surface-raised text-[11px] font-bold tabular-nums",
      tone === "plain" && "border-border text-subtle-foreground",
      tone === "brand" && "border-brand-cyan/40 text-brand-cyan",
    )}
    style={tone === "stall" ? { borderColor: STALL, color: STALL } : undefined}
  >
    {n}
  </span>
);

/** The rail: from under this step's disc to the top of the next one (the list's gap is 10 px). */
const Rail = ({ className }: { className: string }) => (
  <span aria-hidden="true" className={cn("absolute bottom-[-10px] left-[9.5px] top-5 w-px", className)} />
);

const rowClass = "flex min-w-0 flex-1 flex-wrap items-center gap-x-2 gap-y-1 text-[13px] leading-[18px]";

/**
 * The one-page map we deliver after the free conversation, as an example: the process of today with
 * where it stalls, then the same flow redesigned with the tool that does each step. It replaces the
 * WaHub chat under the Brazilian hero, so the company reads as a consultancy with a range of tools, not
 * a chatbot vendor. Decorative: aria-hidden, built in code, no client, no money, no result
 * (DESIGN.md rule 8). Staging as the chat's: the stalls appear first (data-at="1"), then the
 * redesigned flow (2), then its tools (3); reduced motion shows the final state at once.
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

  return (
    <div
      aria-hidden="true"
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
      <style dangerouslySetInnerHTML={{ __html: heroStageCss }} />

      <div className={cn(heroCardClass, "p-4 sm:p-5")}>
        <p className={cn("text-[11px] text-subtle-foreground", labelClass)}>{copy.label}</p>
        <p className="mt-1.5 text-[15px] font-bold leading-snug">{copy.title}</p>

        <div className="mt-4">
          <p className={cn("text-[11px] text-muted-foreground", labelClass)}>{copy.before.label}</p>
          <ol className="mt-2.5 space-y-2.5">
            {copy.before.steps.map((s, i) => (
              <li key={s.text} className="relative flex gap-3">
                {i < copy.before.steps.length - 1 && <Rail className="bg-border" />}
                <Marker n={i + 1} tone={s.mark ? "stall" : "plain"} />
                <span className={cn(rowClass, s.mark ? "font-semibold text-foreground" : "text-foreground/85")}>
                  <span>{s.text}</span>
                  {s.mark && (
                    <span
                      data-at="1"
                      className="rounded-full border px-2 py-0.5 text-[11px] font-bold leading-none"
                      style={{
                        color: STALL,
                        borderColor: `color-mix(in srgb, ${STALL} 45%, transparent)`,
                        background: `color-mix(in srgb, ${STALL} 10%, transparent)`,
                      }}
                    >
                      {s.mark}
                    </span>
                  )}
                </span>
              </li>
            ))}
          </ol>
        </div>

        <div data-at="2" className="mt-4 border-t border-border/70 pt-4">
          <p className={cn("text-[11px] text-brand-cyan", labelClass)}>{copy.after.label}</p>
          <ol className="mt-2.5 space-y-2.5">
            {copy.after.steps.map((s, i) => {
              const Icon = toolIcon[s.kind];
              return (
                <li key={s.tool} className="relative flex gap-3">
                  {i < copy.after.steps.length - 1 && <Rail className="bg-brand-cyan/40" />}
                  <Marker n={i + 1} tone="brand" />
                  {/* The tool sits under its step on a phone, so every row reads the same; beside it from sm. */}
                  <span className={cn(rowClass, "flex-col items-start gap-y-1 text-foreground/90 sm:flex-row sm:items-center")}>
                    <span>{s.text}</span>
                    <span
                      data-at="3"
                      className="inline-flex items-center gap-1 rounded-full border border-brand-cyan/30 bg-brand-cyan/10 px-2 py-0.5 text-[11px] font-bold leading-none text-brand-cyan"
                    >
                      <Icon className="h-3 w-3" />
                      {s.tool}
                    </span>
                  </span>
                </li>
              );
            })}
          </ol>
        </div>
      </div>
    </div>
  );
};
