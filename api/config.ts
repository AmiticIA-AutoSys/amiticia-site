export interface Config {
  port: number;
  dataDir: string;
  resendApiKey: string;
  resendApiUrl: string;
  mailFrom: string;
  mailTo: string;
  /** Submissions per IP per hour, and across everybody per hour. */
  perIpMax: number;
  globalMax: number;
  /** Page events (opened, started) per IP per hour, and across everybody per hour. Their own allowance: a lead who reloads never spends the form's. */
  eventPerIpMax: number;
  eventGlobalMax: number;
}

function int(raw: string | undefined, fallback: number): number {
  const n = Number.parseInt(raw ?? "", 10);
  return Number.isFinite(n) && n > 0 ? n : fallback;
}

/** Unset and empty are the same thing: compose passes `${VAR:-}` as an empty string. */
export function loadConfig(env: Record<string, string | undefined> = process.env): Config {
  return {
    port: int(env.PORT, 3001),
    dataDir: env.PROCESSOS_DATA_DIR || "/data",
    resendApiKey: env.RESEND_API_KEY || "",
    resendApiUrl: env.RESEND_API_URL || "https://api.resend.com/emails",
    mailFrom: env.PROCESSOS_MAIL_FROM || "AmiticIA <nao-responda@amiticia.cc>",
    mailTo: env.PROCESSOS_MAIL_TO || "contato@amiticia.com.br",
    perIpMax: int(env.PROCESSOS_RATE_PER_IP, 5),
    globalMax: int(env.PROCESSOS_RATE_GLOBAL, 100),
    eventPerIpMax: int(env.PROCESSOS_EVENT_RATE_PER_IP, 30),
    eventGlobalMax: int(env.PROCESSOS_EVENT_RATE_GLOBAL, 600),
  };
}
