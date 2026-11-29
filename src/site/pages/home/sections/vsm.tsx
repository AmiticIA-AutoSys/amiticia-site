import type { ReactNode } from "react";
import { cn } from "@/lib/utils";
import { ladderLength, type LadderSegment } from "./ladder";

/**
 * The drawing vocabulary of a value stream map (Lean / Toyota), in the site's palette: process boxes,
 * push arrows, inventory triangles, kaizen bursts and the timeline ladder. Built in code (inline SVG and
 * CSS borders), decorative except for the words they carry, which stay real text.
 */

/** Where a step stalls: the warm hue of the palette (22 85% 70%), the one non-brand colour of the map. */
export const STALL = "hsl(22 85% 70%)";
const GREY = "hsl(var(--subtle-foreground))";
const CYAN = "hsl(var(--brand-cyan))";

/** The hatch of the push arrow. One map per page, so the id is static (a pattern is not found through `useId`'s colons). */
export const VsmDefs = () => (
  <svg width="0" height="0" aria-hidden="true" focusable="false" className="absolute">
    <defs>
      <pattern id="vsm-hatch" width="3.5" height="3.5" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
        <rect width="1.4" height="3.5" style={{ fill: GREY }} />
      </pattern>
    </defs>
  </svg>
);

const arrowPath = "M4 1h6v9h3.5L7 21 .5 10H4z";

/** The striped push arrow: work pushed to the next step whether it is ready or not (the "Hoje" flow). */
const PushArrow = () => (
  <svg width="14" height="22" viewBox="0 0 14 22" aria-hidden="true" className="block shrink-0">
    <path d={arrowPath} fill="url(#vsm-hatch)" strokeWidth="1" strokeLinejoin="round" style={{ stroke: GREY }} />
  </svg>
);

/** The solid arrow of a continuous flow (the "Depois" flow): each step hands over as soon as it is done. */
const FlowArrow = () => (
  <svg width="14" height="22" viewBox="0 0 14 22" aria-hidden="true" className="block shrink-0">
    <path
      d={arrowPath}
      strokeWidth="1"
      strokeLinejoin="round"
      style={{ stroke: CYAN, fill: "hsl(var(--brand-cyan) / 0.35)" }}
    />
  </svg>
);

/** The inventory triangle, with its "I": work waiting between two steps. */
const Triangle = () => (
  <svg width="20" height="18" viewBox="0 0 20 18" aria-hidden="true" className="block shrink-0">
    <path d="M10 1.5 19 16.5H1z" strokeWidth="1.5" strokeLinejoin="round" style={{ stroke: GREY, fill: "hsl(var(--surface))" }} />
    <text x="10" y="14" textAnchor="middle" fontSize="8.5" fontWeight="800" style={{ fill: GREY }}>
      I
    </text>
  </svg>
);

/**
 * What joins a step to the next one, under the step's box, aligned with the numbers' column: a push
 * arrow or a flow arrow, and where work waits an inventory triangle on the line, with its label.
 */
export const Connector = ({ flow, queue, label }: { flow: "push" | "flow"; queue?: boolean; label: string }) => {
  const Arrow = flow === "push" ? PushArrow : FlowArrow;
  return (
    <div className="relative pl-[4px]">
      <span aria-hidden="true" className="flex w-5 flex-col items-center">
        {queue && (
          <>
            <span className="h-1.5 w-px" style={{ background: GREY }} />
            <Triangle />
          </>
        )}
        <Arrow />
      </span>
      {queue && (
        <span className="absolute left-[30px] top-[8px] text-[11px] font-semibold leading-4 text-subtle-foreground">{label}</span>
      )}
    </div>
  );
};

const tones = {
  plain: { box: "border-border bg-surface/80", cell: "border-border text-subtle-foreground" },
  brand: { box: "border-brand-cyan/30 bg-brand-cyan/[0.04]", cell: "border-brand-cyan/25 text-brand-cyan" },
} as const;

/**
 * A process box: the step's number in the title cell, its words, and under them an optional row, the
 * way a data box hangs under the process box of a value stream map. The row holds what is known of
 * the step: the tool in "Depois", the rework in "Hoje".
 */
export const ProcessBox = ({
  n,
  tone,
  stalled,
  children,
  footer,
  textClassName,
}: {
  n: number;
  tone: keyof typeof tones;
  stalled?: boolean;
  children: ReactNode;
  footer?: ReactNode;
  textClassName?: string;
}) => (
  <div
    className={cn("flex flex-col rounded-[12px] border", !stalled && tones[tone].box)}
    style={stalled ? { borderColor: "hsl(22 85% 70% / 0.55)", background: "hsl(22 85% 70% / 0.07)" } : undefined}
  >
    <div className="flex min-h-[52px]">
      <span
        aria-hidden="true"
        className={cn("flex w-7 shrink-0 items-center justify-center border-r text-[11px] font-bold tabular-nums", !stalled && tones[tone].cell)}
        style={stalled ? { borderColor: "hsl(22 85% 70% / 0.4)", color: STALL } : undefined}
      >
        {n}
      </span>
      <span className={cn("flex-1 self-center px-3 py-2 text-[13px] leading-[17px] text-foreground/90", textClassName)}>{children}</span>
    </div>
    {footer}
  </div>
);

/** The row under a process box: a hairline, then one line of small bold text with its icon. */
export const BoxFooter = ({ tone, children, className }: { tone: "brand" | "stall"; children: ReactNode; className?: string }) => (
  <span
    className={cn(
      "flex items-center gap-1.5 border-t px-3 py-1.5 text-[11px] font-bold leading-4",
      tone === "brand" && "border-brand-cyan/20 text-brand-cyan",
      className,
    )}
    style={tone === "stall" ? { borderColor: "hsl(22 85% 70% / 0.4)", color: STALL } : undefined}
  >
    {children}
  </span>
);

// A jagged ellipse: ten spikes of uneven height, so it reads as a kaizen burst and not as a gear.
const SPIKES = [1, 0.88, 1, 0.94, 1, 0.86, 1, 0.95, 1, 0.9];
const burstPoints = SPIKES.flatMap((k, i) => {
  const point = (turn: number, radius: number) => {
    const a = (Math.PI * turn) / SPIKES.length - Math.PI / 2;
    return `${(37 + Math.cos(a) * 36 * radius).toFixed(1)},${(28 + Math.sin(a) * 26 * radius).toFixed(1)}`;
  };
  return [point(2 * i, k), point(2 * i + 1, 0.7)];
}).join(" ");

/** The kaizen burst: the starburst a value stream map hangs on the step to improve, with its words. */
export const Kaizen = ({ children, className }: { children: ReactNode; className?: string }) => (
  <span className={cn("pointer-events-none absolute flex h-[56px] w-[74px] items-center justify-center", className)}>
    <svg viewBox="0 0 74 56" aria-hidden="true" className="absolute inset-0 h-full w-full">
      <polygon
        points={burstPoints}
        strokeWidth="1.25"
        strokeLinejoin="round"
        style={{ stroke: STALL, fill: "hsl(22 40% 14%)" }}
      />
    </svg>
    <span className="relative max-w-[44px] text-center text-[11px] font-bold leading-[13px]" style={{ color: STALL }}>
      {children}
    </span>
  </span>
);

/**
 * The timeline ladder under a flow: a square wave, high where the work waits and low where it is
 * worked. No numbers: lengths only, drawn to the same scale under both flows (`scale` is the length
 * of the longer one), so the shorter wave reads as the shorter wait. The first segment of each kind
 * carries its label, the wait above the line and the work below it.
 */
export const Ladder = ({
  segments,
  scale,
  tone,
  labels,
}: {
  segments: LadderSegment[];
  scale: number;
  tone: "grey" | "brand";
  labels: { wait: string; work: string };
}) => {
  const total = ladderLength(segments);
  const before = (index: number) => segments.slice(0, index).reduce((sum, s) => sum + s.weight, 0);
  const firstWait = segments.findIndex((s) => s.kind === "wait");
  const firstWork = segments.findIndex((s) => s.kind === "work");
  const work = tone === "brand" ? CYAN : GREY;
  return (
    <div aria-hidden="true" className="px-px pb-[18px] pt-[19px]">
      <div className="relative flex h-3" style={{ width: `${(total / scale) * 100}%` }}>
        {segments.map((s, i) => (
          <span
            key={i}
            className={cn("block h-full border-l-2", s.kind === "wait" ? "border-t-2" : "border-b-2", i === segments.length - 1 && "border-r-2")}
            style={{ width: `${(s.weight / total) * 100}%`, borderColor: s.kind === "wait" ? STALL : work }}
          />
        ))}
        {firstWait >= 0 && (
          <span
            className="absolute bottom-full mb-0.5 whitespace-nowrap pl-1 text-[11px] font-semibold leading-4"
            style={{ left: `${(before(firstWait) / total) * 100}%`, color: STALL }}
          >
            {labels.wait}
          </span>
        )}
        {firstWork >= 0 && (
          <span
            className="absolute top-full mt-0.5 whitespace-nowrap pl-1 text-[11px] font-semibold leading-4"
            style={{ left: `${(before(firstWork) / total) * 100}%`, color: work }}
          >
            {labels.work}
          </span>
        )}
      </div>
    </div>
  );
};
