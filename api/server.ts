// POST /api/processos: the receiver behind the form on amiticia.com.br/processos.
//
// Request and response contract: CLAUDE.md, "API". Traefik routes PathPrefix(/api/) here; everything
// else on the site stays with nginx.

import { createHash, randomBytes, randomUUID } from "node:crypto";
import { createServer } from "node:http";
import type { IncomingMessage, Server, ServerResponse } from "node:http";
import { eventMailSubject, eventMailText, leadKey, MAX_EVENT_BODY_BYTES, uaFamily, validateEvent } from "./events.ts";
import { mailSubject, mailText, replyTo } from "./format.ts";
import { MailError } from "./mail.ts";
import type { SendMail } from "./mail.ts";
import type { EventInput } from "./events.ts";
import type { Limiter } from "./ratelimit.ts";
import type { EventStore, MailOutcome, Store } from "./store.ts";
import { MAX_BODY_BYTES, validate } from "./validate.ts";
import type { Submission } from "./validate.ts";

export interface Deps {
  /** Null when no Resend key is configured: every submission is stored and answered 502. */
  sendMail: SendMail | null;
  store: Store;
  /** Where page events (opened, started) are appended: eventos.jsonl. */
  eventStore: EventStore;
  perIp: Limiter;
  global: Limiter;
  /** The page events' own allowance, apart from the form's `perIp` and `global`. */
  eventPerIp: Limiter;
  eventGlobal: Limiter;
  log: (entry: Record<string, unknown>) => void;
  now?: () => Date;
  newId?: () => string;
}

type Outcome = 200 | 502;
type NotifyOutcome = "sent" | "failed" | "skipped" | "disabled";

/** A lead who opens the link five times in a morning is one e-mail, not five. */
const NOTIFY_WINDOW_MS = 24 * 60 * 60 * 1000;

/** A visitor who presses Enviar twice, or retries after a slow answer, gets one e-mail. */
const DUPLICATE_WINDOW_MS = 10 * 60 * 1000;

export function clientIp(req: IncomingMessage): string {
  // One trusted proxy (Traefik): the last entry is the address it saw. Earlier entries are whatever
  // the client claimed, so they never count.
  const xff = req.headers["x-forwarded-for"];
  const last = (Array.isArray(xff) ? xff.join(",") : (xff ?? "")).split(",").pop()?.trim();
  return last || req.socket.remoteAddress || "unknown";
}

function send(res: ServerResponse, status: number, body: unknown, extra: Record<string, string> = {}): void {
  const payload = JSON.stringify(body);
  res.writeHead(status, {
    "content-type": "application/json; charset=utf-8",
    "content-length": Buffer.byteLength(payload),
    "cache-control": "no-store",
    "x-content-type-options": "nosniff",
    ...extra,
  });
  res.end(payload);
}

type Body = { kind: "ok"; json: unknown } | { kind: "bad" } | { kind: "too-large" };

function readBody(req: IncomingMessage, limit = MAX_BODY_BYTES): Promise<Body> {
  return new Promise((resolve) => {
    const declared = Number(req.headers["content-length"] ?? 0);
    if (declared > limit) return resolve({ kind: "too-large" });
    const chunks: Buffer[] = [];
    let size = 0;
    let over = false;
    req.on("data", (chunk: Buffer) => {
      size += chunk.length;
      if (over) return;
      if (size > limit) {
        over = true;
        chunks.length = 0;
        return resolve({ kind: "too-large" });
      }
      chunks.push(chunk);
    });
    req.on("end", () => {
      if (over) return;
      try {
        resolve({ kind: "ok", json: JSON.parse(Buffer.concat(chunks).toString("utf8")) });
      } catch {
        resolve({ kind: "bad" });
      }
    });
    req.on("error", () => resolve({ kind: "bad" }));
  });
}

export function createApp(deps: Deps): Server {
  const salt = randomBytes(16);
  const now = deps.now ?? (() => new Date());
  const newId = deps.newId ?? randomUUID;
  const inflight = new Map<string, Promise<Outcome>>();
  const recent = new Map<string, number>();
  /** lead -> when its e-mail may go out again. In memory: a restart forgets, which costs at most one extra mail. */
  const notified = new Map<string, number>();

  const hash = (value: string) => createHash("sha256").update(salt).update(value).digest("hex");

  async function deliver(submission: Submission, ip: string): Promise<Outcome> {
    const id = newId();
    const at = now();
    let mail: MailOutcome = "disabled";
    let mailError: string | undefined;
    if (deps.sendMail) {
      try {
        await deps.sendMail({
          subject: mailSubject(submission),
          text: mailText(submission, { id, at }),
          replyTo: replyTo(submission),
          idempotencyKey: id,
        });
        mail = "sent";
      } catch (e) {
        mail = "failed";
        mailError = e instanceof MailError ? e.message : "unexpected";
      }
    }
    let stored = true;
    try {
      await deps.store({
        id,
        at: at.toISOString(),
        ip: hash(ip).slice(0, 12),
        mail,
        ...(mailError ? { mailError } : {}),
        submission,
      });
    } catch {
      stored = false;
    }
    // No submitted text in the log, only what an operator needs to find the record.
    deps.log({ evt: "processos", id, mail, ...(mailError ? { mailError } : {}), stored });
    return mail === "sent" ? 200 : 502;
  }

  async function submit(req: IncomingMessage, res: ServerResponse): Promise<void> {
    if (!/^application\/json\b/i.test(req.headers["content-type"] ?? "")) {
      return send(res, 400, { ok: false, error: "body" });
    }
    const body = await readBody(req);
    if (body.kind !== "ok") {
      res.setHeader("connection", "close");
      send(res, 400, { ok: false, error: "body" });
      if (body.kind === "too-large") res.once("finish", () => req.destroy());
      return;
    }

    const parsed = validate(body.json);
    if (parsed.kind === "invalid") return send(res, 400, { ok: false, error: parsed.field });

    const ip = clientIp(req);
    const limited = (): boolean => {
      const own = deps.perIp.take(ip);
      const verdict = own.ok ? deps.global.take("all") : own;
      if (verdict.ok) return false;
      send(res, 429, { ok: false, error: "rate" }, { "retry-after": String(verdict.retryAfterSec) });
      return true;
    };

    if (parsed.kind === "honeypot") {
      if (limited()) return;
      deps.log({ evt: "honeypot", ip: hash(ip).slice(0, 12) });
      return send(res, 200, { ok: true });
    }

    const { ref: _ref, ...content } = parsed.submission;
    const fingerprint = hash(`${ip}\n${JSON.stringify(content)}`);
    const t = now().getTime();
    if ((recent.get(fingerprint) ?? 0) > t) return send(res, 200, { ok: true });

    let pending = inflight.get(fingerprint);
    if (!pending) {
      if (limited()) return;
      pending = deliver(parsed.submission, ip).finally(() => inflight.delete(fingerprint));
      inflight.set(fingerprint, pending);
    }
    const outcome = await pending;
    if (outcome === 200) {
      if (recent.size > 1000) for (const [k, until] of recent) if (until <= t) recent.delete(k);
      recent.set(fingerprint, t + DUPLICATE_WINDOW_MS);
      return send(res, 200, { ok: true });
    }
    return send(res, 502, { ok: false, error: "delivery" });
  }


  /** The one e-mail a lead's first open earns. Never throws: the line is already written (or its failure logged). */
  async function notify(event: EventInput, id: string, at: Date, ua: string): Promise<NotifyOutcome> {
    if (event.tipo !== "abriu" || !event.nome || ua === "bot") return "skipped";
    if (!deps.sendMail) return "disabled";
    const key = leadKey(event.nome, event.empresa);
    const t = at.getTime();
    if ((notified.get(key) ?? 0) > t) return "skipped";
    // Claimed before the await: five opens at the same instant are one mail. A failed mail keeps the claim,
    // so a broken key never turns into a mail per reload; the line in eventos.jsonl is the record.
    if (notified.size > 1000) for (const [k, until] of notified) if (until <= t) notified.delete(k);
    notified.set(key, t + NOTIFY_WINDOW_MS);
    try {
      await deps.sendMail({
        subject: eventMailSubject(event),
        text: eventMailText(event, { id, at }),
        idempotencyKey: id,
      });
      return "sent";
    } catch {
      return "failed";
    }
  }

  async function evento(req: IncomingMessage, res: ServerResponse): Promise<void> {
    if (!/^application\/json\b/i.test(req.headers["content-type"] ?? "")) {
      return send(res, 400, { ok: false, error: "body" });
    }
    const body = await readBody(req, MAX_EVENT_BODY_BYTES);
    if (body.kind !== "ok") {
      res.setHeader("connection", "close");
      send(res, 400, { ok: false, error: "body" });
      if (body.kind === "too-large") res.once("finish", () => req.destroy());
      return;
    }
    const parsed = validateEvent(body.json);
    if (parsed.kind === "invalid") return send(res, 400, { ok: false, error: parsed.field });

    const ip = clientIp(req);
    const own = deps.eventPerIp.take(ip);
    const verdict = own.ok ? deps.eventGlobal.take("all") : own;
    if (!verdict.ok) return send(res, 429, { ok: false, error: "rate" }, { "retry-after": String(verdict.retryAfterSec) });

    const { event } = parsed;
    const id = newId();
    const at = now();
    const ua = uaFamily(req.headers["user-agent"]);
    let stored = true;
    try {
      await deps.eventStore({ id, at: at.toISOString(), ...event, ip: hash(ip).slice(0, 12), ua });
    } catch {
      stored = false;
    }
    // The answer does not wait for the mail: a beacon never reads it, and a slow Resend must not hold a socket.
    send(res, stored ? 200 : 502, stored ? { ok: true } : { ok: false, error: "store" });
    const mail = await notify(event, id, at, ua);
    // No name or company in the log, only what an operator needs to find the line.
    deps.log({ evt: "evento", id, tipo: event.tipo, stored, notify: mail });
  }

  const server = createServer((req, res) => {
    const path = (req.url ?? "/").split("?")[0].replace(/(.)\/$/, "$1");
    const run = async () => {
      if (path === "/api/health") {
        if (req.method !== "GET" && req.method !== "HEAD") return send(res, 405, { ok: false }, { allow: "GET, HEAD" });
        return send(res, 200, { ok: true });
      }
      if (path !== "/api/processos" && path !== "/api/processos/evento") {
        return send(res, 404, { ok: false, error: "not-found" });
      }
      if (req.method !== "POST") return send(res, 405, { ok: false, error: "method" }, { allow: "POST" });
      return path === "/api/processos" ? submit(req, res) : evento(req, res);
    };
    run().catch(() => {
      deps.log({ evt: "error" });
      if (!res.headersSent) send(res, 500, { ok: false, error: "server" });
      else res.end();
    });
  });
  // A slow client must not hold a socket: the whole request (headers and the 16 KB body) in 10 s.
  server.headersTimeout = 10_000;
  server.requestTimeout = 10_000;
  server.keepAliveTimeout = 5_000;
  return server;
}
