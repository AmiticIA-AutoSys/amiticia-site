import { ArrowRight, Factory, FileText, Repeat, Route, type LucideIcon } from "lucide-react";
import { Link } from "react-router-dom";
import type { ConsultingHomeCopy } from "../../../copy/types";
import { Eyebrow, Reveal, Section } from "../../../layout/primitives";
import { secondaryButtonClass } from "../../../layout/blocks";
import { IconTile } from "./IconTile";
import { cardClass } from "./recipes";

/** One icon per place, in the order of the copy: repeat, read and answer, decide and plan, operate. */
const icons: LucideIcon[] = [Repeat, FileText, Route, Factory];
const tones = ["cyan", "violet"] as const;

/**
 * "Onde cortamos custo": the four places where a company loses time and money, with the examples a
 * small-business owner recognises, before the method. Many readers do not know what can be
 * automated; the cards let them point at one. The note under them says the work starts with the
 * heaviest, and the button opens the form that picks two processes (the same four places, in full).
 */
export const ExamplesSection = ({ copy }: { copy: ConsultingHomeCopy["examples"] }) => (
  <Section id="onde-ajuda" className="border-t border-border/60">
    <Reveal className="max-w-3xl">
      <Eyebrow>{copy.eyebrow}</Eyebrow>
      <h2 className="v2-h2 mt-4">{copy.title}</h2>
      <p className="v2-lead mt-5">{copy.lead}</p>
    </Reveal>
    <ul className="mt-10 grid gap-4 sm:grid-cols-2 md:mt-14 md:gap-5">
      {copy.items.map((item, i) => (
        <Reveal as="li" key={item.title} delay={i * 60} className={`flex items-start gap-4 p-5 md:p-6 ${cardClass}`}>
          <IconTile icon={icons[i % icons.length]} tone={tones[i % tones.length]} />
          <div className="min-w-0">
            <h3 className="text-lg font-bold md:text-xl">{item.title}</h3>
            <p className="mt-2 text-[17px] leading-relaxed text-muted-foreground">{item.text}</p>
          </div>
        </Reveal>
      ))}
    </ul>
    <Reveal className="mt-6 flex max-w-3xl flex-col items-start gap-5 md:mt-8">
      <p className="text-muted-foreground">{copy.note}</p>
      <Link to={copy.cta.to} className={secondaryButtonClass}>
        {copy.cta.label}
        <ArrowRight className="h-4 w-4" aria-hidden="true" />
      </Link>
    </Reveal>
  </Section>
);
