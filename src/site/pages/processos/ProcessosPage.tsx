import { ArrowDown, BookOpen } from "lucide-react";
import type { ProcessosCopy } from "../../copy/types";
import { Container, Eyebrow, Reveal, Section } from "../../layout/primitives";
import { secondaryButtonClass } from "../../layout/blocks";
import { useSitePage } from "../../layout/page-context";
import { CONTACT_EMAIL } from "../../processos";
import { brandBorder, cardClass, labelClass } from "../home/sections/recipes";
import { ProcessosForm } from "./ProcessosForm";
import { linkClass, withLinks } from "./links";

// Above the fold: never animated from opacity 0 (DESIGN.md rule 3).
const Hero = ({ copy, steps }: { copy: ProcessosCopy["hero"]; steps: ProcessosCopy["steps"] }) => (
  <section className="relative -mt-16 overflow-hidden pb-14 pt-[104px] md:-mt-[72px] md:pb-20 md:pt-[148px]">
    <div
      aria-hidden="true"
      className="pointer-events-none absolute left-[30%] top-[-30%] h-[560px] w-[900px] max-w-[170vw] -translate-x-1/2 rounded-full opacity-60 blur-3xl"
      style={{
        background:
          "radial-gradient(closest-side, hsl(var(--brand-cyan) / 0.16), hsl(var(--brand-violet) / 0.08) 55%, transparent)",
      }}
    />
    <Container className="relative">
      <div className="flex max-w-3xl flex-col items-start">
        <Eyebrow>{copy.eyebrow}</Eyebrow>
        <h1 className="v2-h1 mt-5">{copy.title}</h1>
        <p className="v2-lead mt-6">{copy.lead}</p>
      </div>
      <ol className="mt-8 grid max-w-3xl gap-3 sm:grid-cols-2 md:mt-10">
        {steps.items.map((step, i) => (
          <li key={step.title} className={`flex items-center gap-4 p-4 ${cardClass}`}>
            <span
              aria-hidden="true"
              className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full border border-brand-cyan/50 bg-background text-[15px] font-bold tabular-nums text-brand-cyan"
            >
              {i + 1}
            </span>
            <p className="min-w-0 leading-snug">
              <strong className="block text-[17px] font-semibold text-foreground">{step.title}</strong>
              <span className="mt-0.5 block text-[15px] text-muted-foreground">{step.hint}</span>
            </p>
          </li>
        ))}
      </ol>
      <a href="#anote" className={`${secondaryButtonClass} mt-6 w-full sm:w-auto`}>
        {steps.jump}
        <ArrowDown className="h-4 w-4" aria-hidden="true" />
      </a>
    </Container>
  </section>
);

/** A titled list of short entries, each with a thin coloured rule on its left: the guide's compact rows. */
const Entries = ({ items, rule }: { items: { title: string; text: string }[]; rule: string }) => (
  <ul className="mt-4 grid gap-x-8 gap-y-4 sm:grid-cols-2">
    {items.map((item) => (
      <li key={item.title} className={`border-l-2 pl-4 ${rule}`}>
        <h4 className="text-base font-bold">{item.title}</h4>
        <p className="mt-0.5 text-[15px] leading-relaxed text-muted-foreground">{item.text}</p>
      </li>
    ))}
  </ul>
);

/**
 * The four numbers, drawn as the data box that hangs under a process box in a value stream map: one
 * row per number, its key in the left cell and, on the right, the blank the visitor fills in the form
 * below (hidden on a phone, where the row needs the whole width for its question). The form's process
 * cards use the same box, so what is read here is what is filled there.
 */
const NumbersBox = ({ copy }: { copy: ProcessosCopy["numbers"] }) => (
  <>
    <h3 className="text-lg font-bold md:text-xl">{copy.title}</h3>
    <ol className={`mt-4 max-w-3xl overflow-hidden rounded-[20px] shadow-[var(--hairline)] ${brandBorder}`}>
      {copy.items.map((item, i) => (
        <li
          key={item}
          className="grid grid-cols-[56px_minmax(0,1fr)] border-t border-border first:border-t-0 sm:grid-cols-[56px_minmax(0,1fr)_132px]"
        >
          <span
            aria-hidden="true"
            className="flex items-center justify-center border-r border-border bg-surface-raised text-base font-extrabold tabular-nums text-brand-cyan"
          >
            {i + 1}
          </span>
          <p className="self-center px-4 py-3 text-[16px] leading-relaxed text-foreground/90 md:px-5 md:py-4">{item}</p>
          <span aria-hidden="true" className="hidden items-end border-l border-border px-4 pb-4 sm:flex">
            <span className="block w-full border-b border-dashed border-subtle-foreground/60" />
          </span>
        </li>
      ))}
    </ol>
    <p className="mt-4 max-w-3xl text-[15px] text-muted-foreground">{copy.hint}</p>
  </>
);

/**
 * The reading material: signs, places and numbers, on a quiet band with a "Guia" tag, so a visitor
 * can tell it from the form below. Nothing in it is filled in or sent.
 */
const GuideSection = ({ guide, signs, places, numbers }: Pick<ProcessosCopy, "guide" | "signs" | "places" | "numbers">) => (
  <section aria-labelledby="guia-titulo" className="border-y border-border/60 bg-surface/40 py-12 md:py-16">
    <Container>
      <Reveal className="max-w-3xl">
        <span className="inline-flex items-center gap-2 rounded-full border border-border bg-surface px-3 py-1 text-muted-foreground">
          <BookOpen className="h-3.5 w-3.5" aria-hidden="true" />
          <span className={labelClass}>{guide.label}</span>
        </span>
        <h2 id="guia-titulo" className="v2-h3 mt-4">
          {guide.title}
        </h2>
        <p className="mt-1.5 text-[15px] text-muted-foreground">{guide.note}</p>
      </Reveal>
      <div className="mt-8 grid gap-10 lg:grid-cols-2 lg:gap-14">
        <Reveal>
          <h3 className="text-lg font-bold md:text-xl">{signs.title}</h3>
          <Entries items={signs.items} rule="border-brand-cyan/40" />
          <p className="mt-4 text-[15px] text-muted-foreground">{signs.rule}</p>
        </Reveal>
        <Reveal>
          <h3 className="text-lg font-bold md:text-xl">{places.title}</h3>
          <Entries items={places.items} rule="border-brand-violet/40" />
          <p className="mt-4 text-[15px] text-muted-foreground">{places.hint}</p>
        </Reveal>
        <Reveal className="lg:col-span-2">
          <NumbersBox copy={numbers} />
        </Reveal>
      </div>
    </Container>
  </section>
);

/** What comes back, after the form: plain text, so the form stays the one highlighted block. */
const ReceivesSection = ({ copy }: { copy: ProcessosCopy["receives"] }) => (
  <Section className="pb-10 pt-0 md:pb-14 md:pt-0">
    <Reveal className="max-w-3xl">
      <Eyebrow>{copy.eyebrow}</Eyebrow>
      <h2 className="v2-h3 mt-4">{copy.title}</h2>
      <p className="mt-3 text-[17px] leading-relaxed text-muted-foreground">{copy.body}</p>
    </Reveal>
  </Section>
);

/** The "choose two processes" page: what to do, a guide to read, one form (Brazil only). */
export const ProcessosPage = () => {
  const { copy, whatsappHref } = useSitePage();
  const c = copy.processos;
  if (!c) throw new Error("ProcessosPage needs the market's processos copy");
  return (
    <>
      <Hero copy={c.hero} steps={c.steps} />
      <GuideSection guide={c.guide} signs={c.signs} places={c.places} numbers={c.numbers} />
      <ProcessosForm copy={c.form} />
      <ReceivesSection copy={c.receives} />
      <Container className="pb-20 md:pb-28">
        <p className="max-w-3xl text-muted-foreground">
          {withLinks(c.questions.text, {
            whatsapp: (
              <a href={whatsappHref} target="_blank" rel="noopener noreferrer" className={linkClass}>
                {c.questions.whatsappLabel}
                <span className="sr-only"> {copy.common.opensInNewTab}</span>
              </a>
            ),
            email: (
              <a href={`mailto:${CONTACT_EMAIL}`} className={linkClass}>
                {CONTACT_EMAIL}
              </a>
            ),
          })}
        </p>
      </Container>
    </>
  );
};
