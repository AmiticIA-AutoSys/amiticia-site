import { useEffect, useRef, useState, type ChangeEvent, type FormEvent } from "react";
import { CircleCheck, LoaderCircle } from "lucide-react";
import { trackEvent } from "../../analytics";
import type { ProcessosCopy } from "../../copy/types";
import { markets } from "../../markets";
import { Section } from "../../layout/primitives";
import { primaryButtonClass } from "../../layout/blocks";
import { useSitePage } from "../../layout/page-context";
import { WhatsAppButton } from "../../layout/WhatsAppButton";
import { brandBorder, labelClass } from "../home/sections/recipes";
import { IconTile } from "../home/sections/IconTile";
import {
  MAX_FIELD,
  PROCESS_COUNT,
  STORAGE_KEY,
  buildPayload,
  channelOf,
  emptyValues,
  errorKeyFor,
  firstInvalid,
  initialValues,
  maskWhatsapp,
  processesMessage,
  processesWhatsappHref,
  buildEvent,
  sendEvent,
  sendProcessos,
  validate,
  type Channel,
  type FormValues,
} from "../../processos";
import { ContactField, FieldGroup, Honeypot, ProcessBox, TextField } from "./FormFields";
import { linkClass, withLinks } from "./links";

type Phase = "editing" | "sending" | "sent";
/** What the alert above the send button says: a field to fix, or why nothing was sent. */
type Notice = "summary" | "unavailable" | "tooMany" | "generic";

const save = (values: FormValues) => {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(values));
  } catch {
    // No storage (private window, blocked site data): the form still works, it just forgets.
  }
};

const forget = () => {
  try {
    localStorage.removeItem(STORAGE_KEY);
  } catch {
    // Nothing was kept, or nothing can be removed: either way there is no draft to clear.
  }
};

/** The card's skin: the brand border of the page's other highlighted blocks, on the feature-card radius. */
const cardShell = `relative overflow-hidden rounded-[28px] p-4 shadow-[var(--hairline)] sm:p-8 md:p-10 ${brandBorder}`;

const Glow = () => (
  <div
    aria-hidden="true"
    className="pointer-events-none absolute -top-24 left-1/2 h-72 w-[130%] max-w-3xl -translate-x-1/2 rounded-full blur-3xl"
    style={{ background: "radial-gradient(closest-side, hsl(var(--brand-cyan) / 0.10), transparent)" }}
  />
);

/**
 * The form: one card, one send button. Everything typed is kept in localStorage as the visitor types
 * and posted to /api/processos on send; the card is replaced by a confirmation once the receiver says
 * ok, and by a calm notice with a WhatsApp button when it cannot be reached. The prerendered page is
 * the empty form; after mount it takes what the link pre-fills (`?nome=`, `?empresa=`) and what was
 * saved (which wins), so the server HTML and the first client render match.
 */
export const ProcessosForm = ({ copy }: { copy: ProcessosCopy["form"] }) => {
  const { market, referral, ref, whatsappHref } = useSitePage();
  const [values, setValues] = useState<FormValues>(emptyValues);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [notice, setNotice] = useState<Notice | null>(null);
  const [phase, setPhase] = useState<Phase>("editing");
  const [sent, setSent] = useState<{ nome: string; processes: string[] } | null>(null);
  const honeypot = useRef<HTMLInputElement>(null);
  const sendButton = useRef<HTMLButtonElement>(null);
  const done = useRef<HTMLDivElement>(null);
  // One report of each kind per page load: a re-render, or the double effect of development, never repeats one.
  const opened = useRef(false);
  const started = useRef(false);

  useEffect(() => {
    if (opened.current) return;
    opened.current = true;
    sendEvent(buildEvent("abriu", window.location.search));
  }, []);

  useEffect(() => {
    let stored: unknown = null;
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) stored = JSON.parse(raw);
    } catch {
      // Unreadable or no storage: start from the link's pre-fill, or empty.
    }
    setValues(initialValues(window.location.search, stored));
  }, []);

  useEffect(() => {
    if (phase !== "sent") return;
    done.current?.scrollIntoView({ block: "center" });
    done.current?.focus({ preventScroll: true });
  }, [phase]);

  const update = (next: FormValues, fixed: string) => {
    if (!started.current) {
      started.current = true;
      sendEvent(buildEvent("comecou", window.location.search));
      trackEvent("processos-start", {});
    }
    setValues(next);
    save(next);
    if (fixed in errors) {
      const rest = { ...errors };
      delete rest[fixed];
      setErrors(rest);
      if (Object.keys(rest).length === 0 && notice === "summary") setNotice(null);
    }
  };

  const change = (id: string) => (event: ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) =>
    update({ ...values, [id]: event.target.value }, id);

  const channel = channelOf(values);
  /** The one contact input shows the number (masked as it is typed) or the address, by channel. */
  const changeContact = (event: ChangeEvent<HTMLInputElement>) =>
    update(
      channel === "email" ? { ...values, email: event.target.value } : { ...values, whatsapp: maskWhatsapp(event.target.value) },
      "contato",
    );
  const changeChannel = (next: Channel) => update({ ...values, canal: next }, "contato");

  const markInvalid = (found: Record<string, string>) => {
    setErrors(found);
    setNotice("summary");
    document.getElementById(firstInvalid(found) ?? Object.keys(found)[0])?.focus();
  };

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (phase === "sending") return;
    const found = validate(values);
    if (Object.keys(found).length) {
      markInvalid(Object.fromEntries(Object.entries(found).map(([id, key]) => [id, copy.errors[key]])));
      return;
    }
    setErrors({});
    setNotice(null);
    setPhase("sending");
    const payload = buildPayload(values, ref, honeypot.current?.value ?? "");
    const result = await sendProcessos(payload);
    if (result.kind === "ok") {
      trackEvent("processos-submit", { processos: payload.processos.length });
      forget();
      setSent({ nome: payload.nome.split(/\s+/)[0], processes: payload.processos.map((p) => p.nome || copy.message.noName) });
      setValues(emptyValues());
      setPhase("sent");
      return;
    }
    setPhase("editing");
    if (result.kind === "invalid" && result.field) {
      markInvalid({ [result.field]: copy.errors[errorKeyFor(result.field, channel)] });
    } else {
      trackEvent("processos-submit-failed", { reason: result.reason });
      setNotice(result.kind === "tooMany" ? "tooMany" : result.kind === "invalid" ? "generic" : "unavailable");
      // The button was disabled while sending, so the keyboard focus fell off the page: put it back.
      requestAnimationFrame(() => sendButton.current?.focus());
    }
  };

  if (phase === "sent" && sent) {
    return (
      <Section id="anote" className="border-t border-border/60">
        <div ref={done} tabIndex={-1} className={`${cardShell} outline-none`}>
          <Glow />
          <div className="relative max-w-3xl">
            <IconTile icon={CircleCheck} size="lg" />
            <h2 className="v2-h2 mt-6">{copy.done.title.replace("{nome}", sent.nome)}</h2>
            <p className="v2-lead mt-4">{copy.done.body}</p>
            <div className="mt-8">
              <p className={`${labelClass} text-muted-foreground`}>{copy.done.sent}</p>
              <ul className="mt-3 space-y-1.5">
                {sent.processes.map((name, i) => (
                  <li key={i} className="text-[17px] text-foreground/90">
                    {copy.message.process.replace("{n}", String(i + 1))}: {name}
                  </li>
                ))}
              </ul>
            </div>
            <p className="mt-8 text-muted-foreground">
              {withLinks(copy.done.change, {
                whatsapp: (
                  <a href={whatsappHref} target="_blank" rel="noopener noreferrer" className={linkClass}>
                    {copy.done.changeLink}
                  </a>
                ),
              })}
            </p>
          </div>
        </div>
      </Section>
    );
  }

  const sending = phase === "sending";
  const contactValue = channel === "email" ? values["email"] : values["whatsapp"];
  const fallbackHref = processesWhatsappHref(markets[market].whatsappNumber, processesMessage(values, copy, referral));
  const alert = notice && (notice === "summary" ? copy.errors.summary : notice === "generic" ? copy.errors.generic : copy.failure[notice]);

  return (
    <Section id="anote" className="border-t border-border/60">
      <form noValidate onSubmit={submit} aria-busy={sending} className={cardShell}>
        <Glow />
        <Honeypot inputRef={honeypot} />
        <div className="relative flex flex-col gap-8">
          <div className="max-w-3xl">
            <h2 className="v2-h2">{copy.title}</h2>
            <p className="v2-lead mt-4">{copy.lead}</p>
          </div>

          <div className="grid items-start gap-4 md:grid-cols-2 md:gap-5">
            {Array.from({ length: PROCESS_COUNT }, (_, i) => i + 1).map((n) => (
              <ProcessBox
                key={n}
                n={n}
                legend={copy.legend.replace("{n}", String(n))}
                note={n > 1 ? copy.optional : undefined}
                fields={copy.fields}
                values={values}
                errors={errors}
                onChange={change}
              />
            ))}
          </div>

          <TextField
            id="observacao"
            label={copy.more.label}
            value={values.observacao}
            onChange={change("observacao")}
            placeholder={copy.more.placeholder}
            error={errors.observacao}
            maxLength={MAX_FIELD}
            multiline
          />

          <FieldGroup id="voce-titulo" title={copy.personLegend}>
            <div className="mt-4 grid gap-4 md:grid-cols-2">
              {copy.people.map((field) => (
                <TextField
                  key={field.key}
                  id={field.key}
                  label={field.label}
                  value={values[field.key]}
                  onChange={change(field.key)}
                  placeholder={field.placeholder}
                  autoComplete={field.autoComplete}
                  required
                  error={errors[field.key]}
                  maxLength={MAX_FIELD}
                />
              ))}
              <ContactField
                copy={copy.contact}
                channel={channel}
                value={contactValue}
                onChannel={changeChannel}
                onChange={changeContact}
                error={errors["contato"]}
              />
            </div>
          </FieldGroup>

          <div className="flex flex-col gap-4">
            {alert && (
              <div role="alert" className="rounded-[16px] border border-patricia/40 bg-patricia/[0.07] p-4 md:p-5">
                <p className="text-[17px] leading-relaxed text-foreground">{alert}</p>
                {notice !== "summary" && (
                  <WhatsAppButton placement="form" size="lg" href={fallbackHref} className="mt-4 w-full sm:w-auto">
                    {copy.failure.sendWhatsapp}
                  </WhatsAppButton>
                )}
              </div>
            )}
            <div className="flex flex-col items-stretch gap-3 sm:items-start">
              <button ref={sendButton} type="submit" disabled={sending} className={`${primaryButtonClass} w-full sm:w-auto`}>
                {sending ? (
                  <>
                    <LoaderCircle className="h-5 w-5 animate-spin" aria-hidden="true" />
                    {copy.sending}
                  </>
                ) : (
                  copy.send
                )}
              </button>
              <p className="max-w-3xl text-[13px] leading-relaxed text-muted-foreground">{copy.after}</p>
            </div>
          </div>
        </div>
      </form>
    </Section>
  );
};
