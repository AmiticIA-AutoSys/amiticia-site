import { useEffect, useRef, useState, type ChangeEvent, type MouseEvent } from "react";
import { Copy, Mail } from "lucide-react";
import type { ProcessosCopy } from "../../copy/types";
import { markets } from "../../markets";
import { Eyebrow, Reveal, Section } from "../../layout/primitives";
import { secondaryButtonClass } from "../../layout/blocks";
import { useSitePage } from "../../layout/page-context";
import { WhatsAppButton } from "../../layout/WhatsAppButton";
import { cardClass } from "../home/sections/recipes";
import {
  CONTACT_EMAIL,
  PROCESS_COUNT,
  STORAGE_KEY,
  emptyValues,
  fieldId,
  processesMailtoHref,
  processesMessage,
  processesText,
  processesWhatsappHref,
  sanitizeValues,
  type FormValues,
} from "../../processos";

const inputClass =
  "mt-1.5 block min-h-11 w-full rounded-[12px] border border-border bg-background px-3.5 text-base text-foreground placeholder:text-subtle-foreground";

const save = (values: FormValues) => {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(values));
  } catch {
    // No storage (private window, blocked site data): the form still works, it just forgets.
  }
};

/**
 * The two cards to fill in, and the three ways out: WhatsApp, e-mail, copy. Everything stays in the
 * browser: the answers are saved in localStorage as the visitor types, and the two send buttons are
 * links whose address carries the text. The prerendered page is the empty form; what was saved comes
 * back after mount, so the server HTML and the first client render match.
 */
export const ProcessosForm = ({ copy }: { copy: ProcessosCopy["form"] }) => {
  const { market, referral } = useSitePage();
  const [values, setValues] = useState<FormValues>(emptyValues);
  const [status, setStatus] = useState("");
  const [fallback, setFallback] = useState<string | null>(null);
  const fallbackRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    try {
      const stored = localStorage.getItem(STORAGE_KEY);
      if (stored) setValues(sanitizeValues(JSON.parse(stored)));
    } catch {
      // Unreadable or no storage: start empty.
    }
  }, []);

  useEffect(() => {
    if (fallback === null) return;
    fallbackRef.current?.focus();
    fallbackRef.current?.select();
  }, [fallback]);

  const message = processesMessage(values, copy, referral);
  const whatsappHref = processesWhatsappHref(markets[market].whatsappNumber, message);
  const mailtoHref = processesMailtoHref(CONTACT_EMAIL, copy.message.emailSubject, message);

  const change = (id: string) => (event: ChangeEvent<HTMLInputElement>) => {
    const next = { ...values, [id]: event.target.value };
    setValues(next);
    save(next);
  };

  /** A send link with nothing typed opens nothing: it says what is missing instead. */
  const send = (opening: string) => (event: MouseEvent<HTMLAnchorElement>) => {
    if (!message) {
      event.preventDefault();
      setStatus(copy.status.needName);
      return;
    }
    setStatus(opening);
  };

  const copyText = () => {
    const text = processesText(values, copy);
    if (!text) {
      setStatus(copy.status.needName);
      return;
    }
    const showFallback = () => {
      setFallback(text);
      setStatus(copy.status.selectAndCopy);
    };
    try {
      navigator.clipboard.writeText(text).then(() => {
        setStatus(copy.status.copied);
        setFallback(null);
      }, showFallback);
    } catch {
      // No clipboard API (an insecure page, an old browser): show the text to select.
      showFallback();
    }
  };

  return (
    <Section id="anote" className="border-t border-border/60">
      <Reveal className="max-w-3xl">
        <Eyebrow>{copy.eyebrow}</Eyebrow>
        <h2 className="v2-h2 mt-4">{copy.title}</h2>
        <p className="v2-lead mt-5">{copy.lead}</p>
      </Reveal>
      <Reveal className="mt-10 grid gap-4 md:mt-14 md:grid-cols-2 md:gap-5">
        {Array.from({ length: PROCESS_COUNT }, (_, i) => i + 1).map((n) => (
          <div
            key={n}
            role="group"
            aria-labelledby={`p${n}-titulo`}
            className={`flex min-w-0 flex-col gap-4 p-5 md:p-6 ${cardClass}`}
          >
            <h3 id={`p${n}-titulo`} className="text-lg font-bold md:text-xl">
              {copy.legend.replace("{n}", String(n))}
            </h3>
            {copy.fields.map((field) => (
              <label key={field.key} className="block text-sm font-medium text-muted-foreground">
                {field.label}
                <input
                  id={fieldId(n, field.key)}
                  name={fieldId(n, field.key)}
                  type="text"
                  inputMode={field.inputMode}
                  autoComplete="off"
                  placeholder={field.placeholders[n - 1]}
                  value={values[fieldId(n, field.key)]}
                  onChange={change(fieldId(n, field.key))}
                  className={inputClass}
                />
              </label>
            ))}
          </div>
        ))}
      </Reveal>
      <Reveal className="mt-6 flex flex-col gap-4 md:mt-8">
        <div className="flex flex-col items-stretch gap-3 sm:flex-row sm:flex-wrap sm:items-center">
          <WhatsAppButton
            placement="form"
            size="lg"
            href={whatsappHref}
            onClick={send(copy.status.openingWhatsapp)}
            className="sm:w-auto"
          >
            {copy.sendWhatsapp}
          </WhatsAppButton>
          <a href={mailtoHref} onClick={send(copy.status.openingEmail)} className={secondaryButtonClass}>
            <Mail className="h-4 w-4" aria-hidden="true" />
            {copy.sendEmail}
          </a>
          <button type="button" onClick={copyText} className={secondaryButtonClass}>
            <Copy className="h-4 w-4" aria-hidden="true" />
            {copy.copy}
          </button>
        </div>
        <p role="status" className="min-h-[1.5rem] text-[15px] text-foreground/90">
          {status}
        </p>
        <textarea
          ref={fallbackRef}
          readOnly
          hidden={fallback === null}
          value={fallback ?? ""}
          aria-label={copy.fallbackLabel}
          className="min-h-[160px] w-full rounded-[12px] border border-border bg-surface p-3.5 text-base text-foreground"
        />
      </Reveal>
    </Section>
  );
};
