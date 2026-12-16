import { Link } from "react-router-dom";
import { Container, Eyebrow } from "../../layout/primitives";
import { useSitePage } from "../../layout/page-context";
import { extraPagePath } from "../../markets";
import { CONTACT_EMAIL } from "../../processos";
import { linkClass, withLinks } from "../processos/links";

/**
 * The privacy page (Brazil): one column of plain text, numbered sections, no decoration below the
 * title, so it reads like a note and not like a pitch. A section with `pending` shows a FALTA notice.
 */
export const PrivacidadePage = () => {
  const { market, copy } = useSitePage();
  const c = copy.privacidade;
  if (!c) throw new Error("PrivacidadePage needs the market's privacidade copy");
  const links = {
    email: (
      <a href={`mailto:${CONTACT_EMAIL}`} className={linkClass}>
        {CONTACT_EMAIL}
      </a>
    ),
    processos: (
      <Link to={extraPagePath(market, "processos")} className={linkClass}>
        formulário de processos
      </Link>
    ),
    anpd: (
      <a href="https://www.gov.br/anpd" target="_blank" rel="noopener noreferrer" className={linkClass}>
        gov.br/anpd
        <span className="sr-only"> {copy.common.opensInNewTab}</span>
      </a>
    ),
  };
  return (
    <>
      <section className="relative -mt-16 overflow-hidden pb-10 pt-[104px] md:-mt-[72px] md:pb-14 md:pt-[148px]">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute left-[30%] top-[-30%] h-[480px] w-[900px] max-w-[170vw] -translate-x-1/2 rounded-full opacity-50 blur-3xl"
          style={{ background: "radial-gradient(closest-side, hsl(var(--brand-cyan) / 0.14), transparent)" }}
        />
        <Container className="relative">
          <div className="flex max-w-3xl flex-col items-start">
            <Eyebrow>{c.eyebrow}</Eyebrow>
            <h1 className="v2-h1 mt-5">{c.title}</h1>
            <p className="v2-lead mt-6">{c.lead}</p>
            <p className="mt-4 text-sm text-muted-foreground">{c.updated}</p>
          </div>
        </Container>
      </section>
      <Container className="pb-20 md:pb-28">
        <div className="max-w-3xl divide-y divide-border/60 border-t border-border/60">
          {c.sections.map((s, i) => (
            <section key={s.id} id={s.id} aria-labelledby={`${s.id}-titulo`} className="v2-anchor py-8 md:py-10">
              <h2 id={`${s.id}-titulo`} className="flex items-baseline gap-3 text-xl font-bold md:text-2xl">
                <span aria-hidden="true" className="text-base font-bold tabular-nums text-brand-cyan">
                  {i + 1}
                </span>
                {s.title}
              </h2>
              {s.paragraphs.map((p) => (
                <p key={p} className="mt-3 text-[17px] leading-relaxed text-muted-foreground">
                  {withLinks(p, links)}
                </p>
              ))}
              {s.items && (
                <ul className="mt-3 flex flex-col gap-2 pl-5 text-[17px] leading-relaxed text-muted-foreground marker:text-brand-cyan list-disc">
                  {s.items.map((item) => (
                    <li key={item}>{withLinks(item, links)}</li>
                  ))}
                </ul>
              )}
              {s.pending && (
                <p
                  role="note"
                  data-pending=""
                  className="mt-4 rounded-xl border border-red-500/70 bg-red-500/10 px-4 py-3 text-[15px] font-semibold text-red-300"
                >
                  FALTA: {s.pending}
                </p>
              )}
            </section>
          ))}
        </div>
      </Container>
    </>
  );
};
