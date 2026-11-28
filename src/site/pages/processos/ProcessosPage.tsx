import { Fragment, type ReactNode } from "react";
import { CalendarClock, CircleDollarSign, FileSpreadsheet, Users, X, type LucideIcon } from "lucide-react";
import type { ProcessosCopy } from "../../copy/types";
import { Container, Eyebrow, Reveal, Section } from "../../layout/primitives";
import { useSitePage } from "../../layout/page-context";
import { CONTACT_EMAIL } from "../../processos";
import { IconTile } from "../home/sections/IconTile";
import { brandBorder, cardClass } from "../home/sections/recipes";
import { ProcessosForm } from "./ProcessosForm";

/** One icon per sign, in the order of the copy: repeats, several people, a costly error, improvised. */
const signIcons: LucideIcon[] = [CalendarClock, Users, CircleDollarSign, FileSpreadsheet];
const tones = ["cyan", "violet"] as const;

const linkClass = "font-semibold text-foreground underline underline-offset-4 hover:text-brand-cyan";

/** Puts links where a `{name}` stands in a line of copy. */
const withLinks = (text: string, links: Record<string, ReactNode>): ReactNode[] =>
  text.split(/(\{\w+\})/).map((part, i) => {
    const name = /^\{(\w+)\}$/.exec(part)?.[1];
    return <Fragment key={i}>{name && name in links ? links[name] : part}</Fragment>;
  });

// Above the fold: never animated from opacity 0 (DESIGN.md rule 3).
const Hero = ({ copy }: { copy: ProcessosCopy["hero"] }) => (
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
    </Container>
  </section>
);

const SignsSection = ({ copy }: { copy: ProcessosCopy["signs"] }) => (
  <Section className="border-t border-border/60">
    <Reveal className="max-w-3xl">
      <Eyebrow>{copy.eyebrow}</Eyebrow>
      <h2 className="v2-h2 mt-4">{copy.title}</h2>
    </Reveal>
    <ul className="mt-10 grid gap-4 sm:grid-cols-2 md:mt-14 md:gap-5">
      {copy.items.map((item, i) => (
        <Reveal as="li" key={item.title} delay={i * 60} className={`flex items-start gap-4 p-5 md:p-6 ${cardClass}`}>
          <IconTile icon={signIcons[i % signIcons.length]} tone={tones[i % tones.length]} />
          <div className="min-w-0">
            <h3 className="text-lg font-bold md:text-xl">{item.title}</h3>
            <p className="mt-2 text-[17px] leading-relaxed text-muted-foreground">{item.text}</p>
          </div>
        </Reveal>
      ))}
    </ul>
    <Reveal className={`mt-4 flex items-start gap-4 p-5 md:mt-5 md:p-6 ${cardClass}`}>
      <IconTile icon={X} tone="violet" />
      <p className="pt-1 text-[17px] leading-relaxed text-foreground/90">{copy.rule}</p>
    </Reveal>
  </Section>
);

const PlacesSection = ({ copy }: { copy: ProcessosCopy["places"] }) => (
  <Section className="border-t border-border/60">
    <Reveal className="max-w-3xl">
      <Eyebrow>{copy.eyebrow}</Eyebrow>
      <h2 className="v2-h2 mt-4">{copy.title}</h2>
    </Reveal>
    <ul className="mt-10 border-t border-border md:mt-14">
      {copy.items.map((item, i) => (
        <Reveal
          as="li"
          key={item.title}
          delay={i * 60}
          className="grid gap-2 border-b border-border py-6 md:grid-cols-[240px_1fr] md:gap-8"
        >
          <h3 className="text-lg font-bold md:text-xl">{item.title}</h3>
          <p className="min-w-0 text-[17px] leading-relaxed text-muted-foreground">{item.text}</p>
        </Reveal>
      ))}
    </ul>
    <Reveal>
      <p className="mt-6 max-w-3xl text-muted-foreground md:mt-8">{copy.hint}</p>
    </Reveal>
  </Section>
);

/**
 * The four numbers, drawn as the data box that hangs under a process box in a value stream map: one
 * row per number, its key in the left cell and, on the right, the blank the visitor fills in the form
 * below (hidden on a phone, where the row needs the whole width for its question).
 */
const NumbersSection = ({ copy }: { copy: ProcessosCopy["numbers"] }) => (
  <Section className="border-t border-border/60">
    <Reveal className="max-w-3xl">
      <Eyebrow>{copy.eyebrow}</Eyebrow>
      <h2 className="v2-h2 mt-4">{copy.title}</h2>
    </Reveal>
    <Reveal
      as="ol"
      className={`mt-10 max-w-3xl overflow-hidden rounded-[20px] shadow-[var(--hairline)] md:mt-14 ${brandBorder}`}
    >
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
          <p className="self-center px-4 py-4 text-[17px] leading-relaxed text-foreground/90 md:px-5 md:py-5">{item}</p>
          <span aria-hidden="true" className="hidden items-end border-l border-border px-4 pb-5 sm:flex">
            <span className="block w-full border-b border-dashed border-subtle-foreground/60" />
          </span>
        </li>
      ))}
    </Reveal>
    <Reveal>
      <p className="mt-6 max-w-3xl text-muted-foreground md:mt-8">{copy.hint}</p>
    </Reveal>
  </Section>
);

const ReceivesSection = ({ copy }: { copy: ProcessosCopy["receives"] }) => (
  <Section className="border-t border-border/60">
    <Reveal className={`rounded-[20px] p-6 shadow-[var(--hairline)] md:p-10 ${brandBorder}`}>
      <Eyebrow>{copy.eyebrow}</Eyebrow>
      <h2 className="v2-h2 mt-4 max-w-3xl">{copy.title}</h2>
      <p className="v2-lead mt-5 max-w-3xl">{copy.body}</p>
    </Reveal>
  </Section>
);

/** The "choose two processes" page: the pre-meeting form, on the site (Brazil only). */
export const ProcessosPage = () => {
  const { copy, whatsappHref } = useSitePage();
  const c = copy.processos;
  if (!c) throw new Error("ProcessosPage needs the market's processos copy");
  return (
    <>
      <Hero copy={c.hero} />
      <SignsSection copy={c.signs} />
      <PlacesSection copy={c.places} />
      <NumbersSection copy={c.numbers} />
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
