import type { ChangeEvent, ReactNode, Ref } from "react";
import { cn } from "@/lib/utils";
import type { ContactCopy, ProcessField } from "../../copy/types";
import { CHANNELS, MAX_FIELD, fieldId, type Channel, type FormValues } from "../../processos";

const inputClass =
  "mt-1.5 block min-h-11 w-full rounded-[12px] border bg-background px-3.5 text-base text-foreground placeholder:text-subtle-foreground";

/** Inputs wear the card's hairline; a wrong one wears the warm hue of the palette (the map's stall colour). */
const stateClass = (error?: string) => (error ? "border-patricia/70" : "border-border");

interface FieldProps {
  id: string;
  label: string;
  value: string;
  onChange: (event: ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => void;
  placeholder?: string;
  required?: boolean;
  /** The message under the field; its presence also marks the input invalid. */
  error?: string;
  autoComplete?: string;
  type?: "text" | "tel" | "email";
  inputMode?: "text" | "tel" | "email";
  maxLength?: number;
  /** A text area instead of a line. */
  multiline?: boolean;
  className?: string;
}

/** A labelled text field: label above, input, and the error (if any) under it, tied by aria-describedby. */
export const TextField = ({
  id,
  label,
  value,
  onChange,
  placeholder,
  required,
  error,
  autoComplete = "off",
  type = "text",
  inputMode,
  maxLength,
  multiline,
  className,
}: FieldProps) => {
  const shared = {
    id,
    name: id,
    value,
    onChange,
    placeholder,
    required,
    autoComplete,
    maxLength,
    "aria-invalid": error ? true : undefined,
    "aria-describedby": error ? `${id}-erro` : undefined,
  };
  return (
    <div className={className}>
      <label htmlFor={id} className="block text-sm font-medium text-muted-foreground">
        {label}
        {required && (
          <span aria-hidden="true" className="text-brand-cyan">
            {" "}
            *
          </span>
        )}
      </label>
      {multiline ? (
        <textarea {...shared} rows={4} className={cn(inputClass, "min-h-[112px] resize-y py-3", stateClass(error))} />
      ) : (
        <input {...shared} type={type} inputMode={inputMode} className={cn(inputClass, stateClass(error))} />
      )}
      {error && (
        <p id={`${id}-erro`} className="mt-1.5 text-sm font-medium text-patricia">
          {error}
        </p>
      )}
    </div>
  );
};

interface ProcessBoxProps {
  n: number;
  /** "Processo 1", the legend. */
  legend: string;
  /** "(opcional)" for the second process. */
  note?: string;
  fields: ProcessField[];
  values: FormValues;
  errors: Record<string, string>;
  onChange: (id: string) => (event: ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => void;
}

/**
 * One process, drawn as the data box that hangs under a process box in a value stream map (the one the
 * guide shows above): a title row with the name, then one row per number with its key in the left cell.
 * The name of the first process is the only required field in it.
 */
export const ProcessBox = ({ n, legend, note, fields, values, errors, onChange }: ProcessBoxProps) => {
  const [name, ...numbers] = fields;
  const nameId = fieldId(n, name.key);
  return (
    <div
      role="group"
      aria-labelledby={`p${n}-titulo`}
      className="min-w-0 overflow-hidden rounded-[20px] border border-border bg-background/50 shadow-[var(--hairline)]"
    >
      <div className="flex flex-wrap items-baseline justify-between gap-x-3 border-b border-border bg-surface-raised px-4 py-3 md:px-5">
        <h3 id={`p${n}-titulo`} className="text-lg font-bold md:text-xl">
          {legend}
          {note && (
            <>
              {" "}
              <span className="ml-1 text-sm font-medium text-subtle-foreground">{note}</span>
            </>
          )}
        </h3>
      </div>
      <TextField
        id={nameId}
        label={name.label}
        value={values[nameId]}
        onChange={onChange(nameId)}
        placeholder={name.placeholders[n - 1]}
        required={n === 1}
        error={errors[nameId]}
        maxLength={MAX_FIELD}
        className="px-4 py-4 md:px-5"
      />
      {numbers.map((field, i) => {
        const id = fieldId(n, field.key);
        return (
          <div key={field.key} className="grid grid-cols-[44px_minmax(0,1fr)] border-t border-border">
            <span
              aria-hidden="true"
              className="flex items-center justify-center border-r border-border bg-surface-raised text-base font-extrabold tabular-nums text-brand-cyan"
            >
              {i + 1}
            </span>
            <TextField
              id={id}
              label={field.label}
              value={values[id]}
              onChange={onChange(id)}
              placeholder={field.placeholders[n - 1]}
              error={errors[id]}
              maxLength={MAX_FIELD}
              className="px-4 py-3 md:px-5"
            />
          </div>
        );
      })}
    </div>
  );
};

/** The trap for robots: a field people never see or reach. The value is read from the DOM when sending. */
export const Honeypot = ({ inputRef }: { inputRef: Ref<HTMLInputElement> }) => (
  <div aria-hidden="true" className="pointer-events-none absolute -left-[10000px] top-0 h-px w-px overflow-hidden opacity-0">
    <label>
      Website
      <input ref={inputRef} type="text" name="website" tabIndex={-1} autoComplete="off" defaultValue="" />
    </label>
  </div>
);

/** A titled group of fields inside the card. */
export const FieldGroup = ({ id, title, children }: { id: string; title: string; children: ReactNode }) => (
  <div role="group" aria-labelledby={id}>
    <h3 id={id} className="text-lg font-bold md:text-xl">
      {title}
    </h3>
    {children}
  </div>
);

interface ContactFieldProps {
  copy: ContactCopy;
  channel: Channel;
  /** The text in the input: the masked number or the address, whichever the channel is. */
  value: string;
  onChannel: (channel: Channel) => void;
  onChange: (event: ChangeEvent<HTMLInputElement>) => void;
  error?: string;
  className?: string;
}

/**
 * How to answer, required: a two-option choice (WhatsApp, the default, or e-mail) and the one input it
 * stands for. Each channel has its own label, keyboard, autofill hint and example; the choice is a real
 * radio group, so the arrow keys move it.
 */
export const ContactField = ({ copy, channel, value, onChannel, onChange, error, className }: ContactFieldProps) => {
  const mine = copy[channel];
  return (
    <div className={className}>
      <div role="radiogroup" aria-label={copy.groupLabel} className="inline-flex rounded-full border border-border bg-background p-1">
        {CHANNELS.map((option) => (
          <label key={option} className="relative">
            <input
              type="radio"
              name="canal"
              value={option}
              checked={channel === option}
              onChange={() => onChannel(option)}
              className="peer sr-only"
            />
            <span className="inline-flex min-h-10 cursor-pointer items-center rounded-full px-4 text-[15px] font-medium text-muted-foreground transition-colors duration-[160ms] peer-checked:bg-surface-raised peer-checked:text-foreground peer-checked:shadow-[inset_0_0_0_1px_hsl(var(--brand-cyan)/0.7)] peer-focus-visible:outline peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-brand-cyan">
              {copy[option].option}
            </span>
          </label>
        ))}
      </div>
      <TextField
        key={channel}
        id="contato"
        label={mine.label}
        value={value}
        onChange={onChange}
        placeholder={mine.placeholder}
        required
        error={error}
        type={channel === "email" ? "email" : "tel"}
        inputMode={channel === "email" ? "email" : "tel"}
        autoComplete={channel === "email" ? "email" : "tel"}
        maxLength={MAX_FIELD}
        className="mt-3"
      />
    </div>
  );
};
