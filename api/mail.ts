// Delivery through Resend's REST API (AmiticIA's shared account; amiticia.cc is a verified sending
// domain, the same one WaHub's invites use). No SDK: one POST, so the image has no dependencies.

export interface MailMessage {
  subject: string;
  text: string;
  replyTo?: string;
  /** Resend de-duplicates by this key for 24 h, so the retry below can never double-send. */
  idempotencyKey: string;
}

export type SendMail = (message: MailMessage) => Promise<void>;

export interface ResendConfig {
  apiKey: string;
  apiUrl: string;
  from: string;
  to: string;
  timeoutMs?: number;
  /** Pause before the single retry (a network error or a 5xx). */
  retryDelayMs?: number;
  fetchImpl?: typeof fetch;
}

/** Carries what is safe to log: a status or a network reason, never the key or the body we sent. */
export class MailError extends Error {
  readonly retryable: boolean;
  constructor(message: string, retryable: boolean) {
    super(message);
    this.name = "MailError";
    this.retryable = retryable;
  }
}

export function createResendMailer(cfg: ResendConfig): SendMail {
  const doFetch = cfg.fetchImpl ?? fetch;
  const timeoutMs = cfg.timeoutMs ?? 6000;

  async function attempt(message: MailMessage): Promise<void> {
    let res: Response;
    try {
      res = await doFetch(cfg.apiUrl, {
        method: "POST",
        headers: {
          authorization: `Bearer ${cfg.apiKey}`,
          "content-type": "application/json",
          "idempotency-key": message.idempotencyKey,
        },
        body: JSON.stringify({
          from: cfg.from,
          to: [cfg.to],
          subject: message.subject,
          text: message.text,
          ...(message.replyTo ? { reply_to: message.replyTo } : {}),
        }),
        signal: AbortSignal.timeout(timeoutMs),
      });
    } catch (e) {
      const timedOut = e instanceof Error && (e.name === "TimeoutError" || e.name === "AbortError");
      throw new MailError(timedOut ? "timeout" : "network", true);
    }
    if (res.ok) return;
    let name = "";
    try {
      const body = (await res.json()) as { name?: unknown };
      if (typeof body.name === "string") name = `:${body.name.slice(0, 60)}`;
    } catch {
      /* the status is enough */
    }
    throw new MailError(`resend ${res.status}${name}`, res.status >= 500);
  }

  return async (message) => {
    try {
      await attempt(message);
    } catch (e) {
      if (!(e instanceof MailError) || !e.retryable) throw e;
      await new Promise((r) => setTimeout(r, cfg.retryDelayMs ?? 400));
      await attempt(message);
    }
  };
}
