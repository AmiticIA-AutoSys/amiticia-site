import { mkdtemp, readFile, rm } from "node:fs/promises";
import type { Server } from "node:http";
import type { AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { MailError } from "./mail.ts";
import type { MailMessage } from "./mail.ts";
import { openLeadDb, storesFor } from "./db.ts";
import type { LeadDb } from "./db.ts";
import { createLimiter } from "./ratelimit.ts";
import { createApp } from "./server.ts";
import type { Deps } from "./server.ts";
import { createEventStore, createFileStore, EVENTS_FILE_NAME, FILE_NAME } from "./store.ts";
import type { EventRecord, StoredRecord } from "./store.ts";
import { MAX_BODY_BYTES } from "./validate.ts";

const body = (over: Record<string, unknown> = {}) => ({
  nome: "Maria Souza",
  empresa: "Construtora Alfa",
  contato: "maria@alfa.com.br",
  processos: [{ nome: "orçamento", vezes: "120", pessoas: "3 pessoas", retrabalho: "1 em 10", erro: "R$ 4 mil" }],
  observacao: "",
  ref: "",
  website: "",
  ...over,
});

let server: Server;
let base: string;
let sent: MailMessage[];
let stored: StoredRecord[];
let events: EventRecord[];
let logs: Record<string, unknown>[];
let sendMail: Deps["sendMail"];
let storeImpl: Deps["store"];
let eventStoreImpl: Deps["eventStore"];
let ticks: number;

function start(over: Partial<Deps> = {}): Promise<void> {
  server = createApp({
    sendMail: (m) => (sendMail as NonNullable<Deps["sendMail"]>)(m),
    store: (r) => storeImpl(r),
    eventStore: (r) => eventStoreImpl(r),
    eventPerIp: createLimiter({ max: 30, windowMs: 3600_000 }),
    eventGlobal: createLimiter({ max: 600, windowMs: 3600_000 }),
    perIp: createLimiter({ max: 5, windowMs: 3600_000 }),
    global: createLimiter({ max: 100, windowMs: 3600_000 }),
    log: (e) => logs.push(e),
    now: () => new Date(1_795_000_000_000 + ticks),
    newId: () => `id-${sent.length + 1}`,
    ...over,
  });
  return new Promise((resolve) =>
    server.listen(0, "127.0.0.1", () => {
      base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
      resolve();
    }),
  );
}

beforeEach(async () => {
  sent = [];
  stored = [];
  events = [];
  logs = [];
  ticks = 0;
  sendMail = async (m) => {
    sent.push(m);
  };
  storeImpl = async (r) => {
    stored.push(r);
  };
  eventStoreImpl = async (r) => {
    events.push(r);
  };
  await start();
});

afterEach(async () => {
  server.closeAllConnections();
  await new Promise((r) => server.close(r));
});

async function post(payload: unknown, headers: Record<string, string> = {}) {
  const res = await fetch(`${base}/api/processos`, {
    method: "POST",
    headers: { "content-type": "application/json", ...headers },
    body: typeof payload === "string" ? payload : JSON.stringify(payload),
  });
  return { status: res.status, json: await res.json(), headers: res.headers };
}

describe("POST /api/processos", () => {
  it("mails and stores a valid submission, answering 200 {ok:true}", async () => {
    const r = await post(body());
    expect(r.status).toBe(200);
    expect(r.json).toEqual({ ok: true });
    expect(r.headers.get("cache-control")).toBe("no-store");

    expect(sent).toHaveLength(1);
    expect(sent[0].subject).toBe("Processos: Construtora Alfa");
    expect(sent[0].replyTo).toBe("maria@alfa.com.br");
    expect(sent[0].idempotencyKey).toBe("id-1");
    expect(sent[0].text).toContain("Processo 1: orçamento");

    expect(stored).toHaveLength(1);
    expect(stored[0]).toMatchObject({ id: "id-1", mail: "sent" });
    expect(stored[0].submission.empresa).toBe("Construtora Alfa");
    expect(stored[0].ip).toMatch(/^[0-9a-f]{12}$/);
  });

  it("does not log what the visitor typed", async () => {
    await post(body());
    expect(JSON.stringify(logs)).not.toContain("Alfa");
    expect(JSON.stringify(logs)).not.toContain("maria");
  });

  it("answers 400 with the field, sending nothing", async () => {
    const r = await post(body({ empresa: "" }));
    expect(r.status).toBe(400);
    expect(r.json).toEqual({ ok: false, error: "empresa" });
    expect((await post(body({ processos: [] }))).json).toEqual({ ok: false, error: "processos" });
    expect((await post(body({ contato: "oi" }))).json).toEqual({ ok: false, error: "contato" });
    expect(sent).toHaveLength(0);
    expect(stored).toHaveLength(0);
  });

  it("answers 400 body for broken JSON, a wrong content type and an oversized body", async () => {
    expect(await post("{nope")).toMatchObject({ status: 400, json: { ok: false, error: "body" } });
    expect(await post(body(), { "content-type": "text/plain" })).toMatchObject({ status: 400, json: { error: "body" } });
    const big = await post(body({ observacao: "x".repeat(MAX_BODY_BYTES) }));
    expect(big).toMatchObject({ status: 400, json: { ok: false, error: "body" } });
    expect(sent).toHaveLength(0);
  });

  it("swallows a bot: 200, but no mail and no record", async () => {
    const r = await post(body({ website: "http://spam.example" }));
    expect(r.status).toBe(200);
    expect(r.json).toEqual({ ok: true });
    expect(sent).toHaveLength(0);
    expect(stored).toHaveLength(0);
    expect(logs.some((l) => l.evt === "honeypot")).toBe(true);
  });

  it("limits each IP to 5 submissions an hour", async () => {
    for (let i = 0; i < 5; i++) expect((await post(body({ empresa: `Empresa ${i}` }))).status).toBe(200);
    const sixth = await post(body({ empresa: "Empresa 6" }));
    expect(sixth.status).toBe(429);
    expect(sixth.json).toEqual({ ok: false, error: "rate" });
    expect(Number(sixth.headers.get("retry-after"))).toBeGreaterThan(0);
    expect(sent).toHaveLength(5);
  });

  it("counts bots against the same limit", async () => {
    for (let i = 0; i < 5; i++) await post(body({ website: "x" }));
    expect((await post(body({ website: "x" }))).status).toBe(429);
    expect((await post(body())).status).toBe(429);
  });

  it("does not count invalid submissions, so a typo never locks a visitor out", async () => {
    for (let i = 0; i < 10; i++) expect((await post(body({ nome: "" }))).status).toBe(400);
    expect((await post(body())).status).toBe(200);
  });

  it("limits per client address taken from the proxy's entry, not from what the client claims", async () => {
    const as = (ip: string, forged = "9.9.9.9") => ({ "x-forwarded-for": `${forged}, ${ip}` });
    for (let i = 0; i < 5; i++) await post(body({ empresa: `E${i}` }), as("10.0.0.1", `1.1.1.${i}`));
    expect((await post(body({ empresa: "E6" }), as("10.0.0.1", "2.2.2.2"))).status).toBe(429);
    expect((await post(body({ empresa: "E6" }), as("10.0.0.2"))).status).toBe(200);
  });

  it("has a ceiling across everybody", async () => {
    await new Promise((r) => server.close(r));
    await start({ global: createLimiter({ max: 2, windowMs: 3600_000 }) });
    const as = (ip: string) => ({ "x-forwarded-for": ip });
    expect((await post(body({ empresa: "A" }), as("10.0.0.1"))).status).toBe(200);
    expect((await post(body({ empresa: "B" }), as("10.0.0.2"))).status).toBe(200);
    expect((await post(body({ empresa: "C" }), as("10.0.0.3"))).status).toBe(429);
  });

  describe("when the mail does not go", () => {
    it("answers 502 and still keeps the record, marked as failed", async () => {
      sendMail = async () => {
        throw new MailError("resend 403:validation_error", false);
      };
      const r = await post(body());
      expect(r.status).toBe(502);
      expect(r.json).toEqual({ ok: false, error: "delivery" });
      expect(stored).toHaveLength(1);
      expect(stored[0]).toMatchObject({ mail: "failed", mailError: "resend 403:validation_error" });
    });

    it("lets the visitor try again, and a later success is mailed", async () => {
      let fail = true;
      sendMail = async (m) => {
        if (fail) throw new MailError("timeout", true);
        sent.push(m);
      };
      expect((await post(body())).status).toBe(502);
      fail = false;
      expect((await post(body())).status).toBe(200);
      expect(sent).toHaveLength(1);
    });

    it("answers 502 without a Resend key, keeping the record", async () => {
      await new Promise((r) => server.close(r));
      await start({ sendMail: null });
      const r = await post(body());
      expect(r.status).toBe(502);
      expect(stored[0].mail).toBe("disabled");
    });

    it("still answers 200 when only the local file fails: the mail is the delivery", async () => {
      storeImpl = async () => {
        throw new Error("EACCES");
      };
      expect((await post(body())).status).toBe(200);
      expect(sent).toHaveLength(1);
      expect(logs.find((l) => l.evt === "processos")).toMatchObject({ mail: "sent", stored: false });
    });

    it("answers 502 when both fail", async () => {
      sendMail = async () => {
        throw new MailError("network", true);
      };
      storeImpl = async () => {
        throw new Error("EACCES");
      };
      expect((await post(body())).status).toBe(502);
    });
  });

  describe("pressing Enviar twice", () => {
    it("mails once when the same submission arrives while the first is in flight", async () => {
      let release!: () => void;
      sendMail = (m) =>
        new Promise<void>((resolve) => {
          sent.push(m);
          release = resolve;
        });
      const first = post(body());
      await vi.waitFor(() => expect(sent).toHaveLength(1));
      const second = post(body());
      await new Promise((r) => setTimeout(r, 30));
      release();
      const [a, b] = await Promise.all([first, second]);
      expect([a.status, b.status]).toEqual([200, 200]);
      expect(sent).toHaveLength(1);
      expect(stored).toHaveLength(1);
    });

    it("mails once when it arrives again a minute later, and answers 200 without spending a slot", async () => {
      expect((await post(body())).status).toBe(200);
      ticks = 60_000;
      for (let i = 0; i < 8; i++) expect((await post(body())).status).toBe(200);
      expect(sent).toHaveLength(1);
    });

    it("treats a changed answer as a new submission", async () => {
      await post(body());
      await post(body({ observacao: "corrigi o telefone" }));
      expect(sent).toHaveLength(2);
    });

    it("forgets after ten minutes", async () => {
      await post(body());
      ticks = 11 * 60_000;
      await post(body());
      expect(sent).toHaveLength(2);
    });
  });
});


async function postEvent(payload: unknown, headers: Record<string, string> = {}) {
  const res = await fetch(`${base}/api/processos/evento`, {
    method: "POST",
    headers: { "content-type": "application/json", ...headers },
    body: typeof payload === "string" ? payload : JSON.stringify(payload),
  });
  return { status: res.status, json: await res.json(), headers: res.headers };
}

const CHROME = "Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36 Chrome/126.0 Mobile Safari/537.36";
const abriu = (over: Record<string, unknown> = {}) => ({ tipo: "abriu", nome: "Teste", empresa: "Exemplo", ref: "", ...over });

describe("POST /api/processos/evento", () => {
  it("stores one line per event and answers 200 {ok:true}", async () => {
    const r = await postEvent(abriu({ ref: "bni" }), { "user-agent": CHROME });
    expect(r.status).toBe(200);
    expect(r.json).toEqual({ ok: true });
    expect(r.headers.get("cache-control")).toBe("no-store");
    expect(events).toEqual([
      {
        id: "id-1",
        at: new Date(1_795_000_000_000).toISOString(),
        type: "opened",
        nome: "Teste",
        empresa: "Exemplo",
        ref: "bni",
        channel: "",
        linkCode: null,
        ip: expect.stringMatching(/^[0-9a-f]{12}$/),
        ua: "Chrome",
        class: "human",
        origin: "beacon",
      },
    ]);
  });

  it("carries the link's channel and WaHub code", async () => {
    await postEvent(abriu({ canal: "whatsapp", wh: "aB3dE6gH" }), { "user-agent": CHROME });
    expect(events[0]).toMatchObject({ channel: "whatsapp", linkCode: "aB3dE6gH" });
  });

  it("stores the user-agent family only, never the whole header", async () => {
    await postEvent(abriu(), { "user-agent": CHROME });
    expect(JSON.stringify(events)).not.toContain("Android");
    expect(JSON.stringify(events)).not.toContain("126.0");
  });

  it("hashes the address like a submission does: same client, same hash, and not the address itself", async () => {
    await postEvent(abriu(), { "x-forwarded-for": "9.9.9.9, 10.0.0.1" });
    await postEvent(abriu({ tipo: "comecou" }), { "x-forwarded-for": "1.1.1.1, 10.0.0.1" });
    await postEvent(abriu(), { "x-forwarded-for": "10.0.0.2" });
    expect(events[0].ip).toBe(events[1].ip);
    expect(events[2].ip).not.toBe(events[0].ip);
    expect(JSON.stringify(events)).not.toContain("10.0.0.1");
  });

  it("records an anonymous open and a started form without a name", async () => {
    expect((await postEvent({ tipo: "abriu" })).status).toBe(200);
    expect((await postEvent({ tipo: "comecou" })).status).toBe(200);
    expect(events.map((e) => [e.type, e.nome, e.empresa])).toEqual([
      ["opened", "", ""],
      ["started", "", ""],
    ]);
  });

  it("answers 400 with the field and stores nothing", async () => {
    expect(await postEvent({ tipo: "enviou" })).toMatchObject({ status: 400, json: { ok: false, error: "tipo" } });
    expect((await postEvent(abriu({ nome: "x".repeat(201) }))).json).toEqual({ ok: false, error: "nome" });
    expect((await postEvent(abriu({ empresa: "x".repeat(201) }))).json).toEqual({ ok: false, error: "empresa" });
    expect(events).toHaveLength(0);
    expect(sent).toHaveLength(0);
  });

  it("answers 400 body for broken JSON, a wrong content type and an oversized body", async () => {
    expect(await postEvent("{nope")).toMatchObject({ status: 400, json: { ok: false, error: "body" } });
    expect(await postEvent(abriu(), { "content-type": "text/plain" })).toMatchObject({ status: 400, json: { error: "body" } });
    expect(await postEvent(abriu({ nome: "x".repeat(8 * 1024) }))).toMatchObject({ status: 400, json: { error: "body" } });
    expect(events).toHaveLength(0);
  });

  it("answers 405 to anything but POST", async () => {
    for (const method of ["GET", "PUT", "DELETE"]) {
      const res = await fetch(`${base}/api/processos/evento`, { method });
      expect(res.status).toBe(405);
      expect(res.headers.get("allow")).toBe("POST");
    }
  });

  it("accepts a trailing slash and a query string", async () => {
    const res = await fetch(`${base}/api/processos/evento/?x=1`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(abriu()),
    });
    expect(res.status).toBe(200);
  });

  it("does not log what the visitor's link carried", async () => {
    await postEvent(abriu({ nome: "Maria Souza", empresa: "Construtora Alfa" }));
    await vi.waitFor(() => expect(sent).toHaveLength(1));
    expect(JSON.stringify(logs)).not.toContain("Maria");
    expect(JSON.stringify(logs)).not.toContain("Alfa");
    expect(logs.find((l) => l.evt === "evento")).toMatchObject({ id: "id-1", tipo: "abriu", stored: true });
  });

  describe("rate limit", () => {
    it("limits each IP to 30 events an hour, and counts neither invalid ones nor the form's own slots", async () => {
      for (let i = 0; i < 30; i++) expect((await postEvent(abriu({ nome: `L${i}` }))).status).toBe(200);
      const over = await postEvent(abriu({ nome: "L31" }));
      expect(over.status).toBe(429);
      expect(over.json).toEqual({ ok: false, error: "rate" });
      expect(Number(over.headers.get("retry-after"))).toBeGreaterThan(0);
      expect(events).toHaveLength(30);
      // a typo'd body never spends a slot, and the form keeps its own allowance
      expect((await postEvent({ tipo: "x" })).status).toBe(400);
      expect((await post(body())).status).toBe(200);
    });

    it("takes the address from the proxy's entry, not from what the client claims", async () => {
      await new Promise((r) => server.close(r));
      await start({ eventPerIp: createLimiter({ max: 2, windowMs: 3600_000 }) });
      const as = (ip: string, forged = "9.9.9.9") => ({ "x-forwarded-for": `${forged}, ${ip}` });
      await postEvent(abriu(), as("10.0.0.1", "1.1.1.1"));
      await postEvent(abriu(), as("10.0.0.1", "1.1.1.2"));
      expect((await postEvent(abriu(), as("10.0.0.1", "1.1.1.3"))).status).toBe(429);
      expect((await postEvent(abriu(), as("10.0.0.2"))).status).toBe(200);
    });

    it("has a ceiling across everybody", async () => {
      await new Promise((r) => server.close(r));
      await start({ eventGlobal: createLimiter({ max: 2, windowMs: 3600_000 }) });
      const as = (ip: string) => ({ "x-forwarded-for": ip });
      expect((await postEvent(abriu(), as("10.0.0.1"))).status).toBe(200);
      expect((await postEvent(abriu(), as("10.0.0.2"))).status).toBe(200);
      expect((await postEvent(abriu(), as("10.0.0.3"))).status).toBe(429);
    });
  });

  describe("the notification", () => {
    it("mails contato@ once on the first abriu of a lead, with the agreed subject and the time", async () => {
      expect((await postEvent(abriu({ nome: "Maria Souza", empresa: "Construtora Alfa" }))).status).toBe(200);
      await vi.waitFor(() => expect(sent).toHaveLength(1));
      expect(sent[0].subject).toBe("Abriu o formulário: Maria Souza (Construtora Alfa)");
      expect(sent[0].text).toContain("Nome: Maria Souza");
      expect(sent[0].text).toContain("Brasília");
      expect(sent[0].replyTo).toBeUndefined();
      expect(sent[0].idempotencyKey).toBe("id-1");
    });

    it("does not mail again for the same lead within 24 hours, however it is written, but keeps every line", async () => {
      await postEvent(abriu({ nome: "Maria Souza", empresa: "Construtora Alfa" }));
      await vi.waitFor(() => expect(sent).toHaveLength(1));
      ticks = 23 * 3600_000;
      await postEvent(abriu({ nome: " maria  souza ", empresa: "CONSTRUTORA ALFA" }));
      await new Promise((r) => setTimeout(r, 30));
      expect(sent).toHaveLength(1);
      expect(events).toHaveLength(2);
    });

    it("mails again once 24 hours have passed", async () => {
      await postEvent(abriu());
      await vi.waitFor(() => expect(sent).toHaveLength(1));
      ticks = 24 * 3600_000 + 1;
      await postEvent(abriu());
      await vi.waitFor(() => expect(sent).toHaveLength(2));
    });

    it("mails once for a burst of simultaneous opens of the same lead", async () => {
      await Promise.all(Array.from({ length: 5 }, () => postEvent(abriu())));
      await vi.waitFor(() => expect(sent).toHaveLength(1));
      await new Promise((r) => setTimeout(r, 30));
      expect(sent).toHaveLength(1);
      expect(events).toHaveLength(5);
    });

    it("mails a different lead separately", async () => {
      await postEvent(abriu({ nome: "Ana", empresa: "Beta" }));
      await postEvent(abriu({ nome: "Bia", empresa: "Beta" }));
      await vi.waitFor(() => expect(sent).toHaveLength(2));
    });

    it("does not mail an open without a name, nor a started form", async () => {
      await postEvent({ tipo: "abriu" });
      await postEvent({ tipo: "abriu", empresa: "Exemplo" });
      await postEvent(abriu({ tipo: "comecou" }));
      await new Promise((r) => setTimeout(r, 30));
      expect(sent).toHaveLength(0);
      expect(events).toHaveLength(3);
    });

    it("does not mail for a crawler that runs scripts, but still writes its line", async () => {
      await postEvent(abriu(), { "user-agent": "Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)" });
      await new Promise((r) => setTimeout(r, 30));
      expect(sent).toHaveLength(0);
      expect(events).toMatchObject([{ ua: "bot", class: "bot" }]);
    });

    it("does not mail for a link preview, and marks it as one", async () => {
      await postEvent(abriu(), { "user-agent": "WhatsApp/2.24.10.80 A" });
      await postEvent(abriu(), { "user-agent": "facebookexternalhit/1.1 (+http://www.facebook.com/externalhit_uatext.php)" });
      await new Promise((r) => setTimeout(r, 30));
      expect(sent).toHaveLength(0);
      expect(events.map((e) => e.class)).toEqual(["preview", "preview"]);
    });

    it("still mails once per lead while the claims cannot be stored", async () => {
      await new Promise((r) => server.close(r));
      await start({
        notices: {
          claim: () => {
            throw new Error("SQLITE_BUSY");
          },
          settle: () => {},
        },
      });
      await postEvent(abriu());
      await postEvent(abriu());
      await vi.waitFor(() => expect(sent).toHaveLength(1));
      await new Promise((r) => setTimeout(r, 30));
      expect(sent).toHaveLength(1);
    });

    it("writes the line and answers 200 when the mail fails, and does not retry for the same lead", async () => {
      sendMail = async () => {
        throw new MailError("resend 403:validation_error", false);
      };
      expect((await postEvent(abriu())).status).toBe(200);
      await vi.waitFor(() => expect(logs.find((l) => l.evt === "evento")).toMatchObject({ notify: "failed" }));
      expect(events).toHaveLength(1);
      sendMail = async (m) => {
        sent.push(m);
      };
      await postEvent(abriu());
      await new Promise((r) => setTimeout(r, 30));
      expect(sent).toHaveLength(0);
    });

    it("answers 200 and writes the line when there is no Resend key", async () => {
      await new Promise((r) => server.close(r));
      await start({ sendMail: null });
      expect((await postEvent(abriu())).status).toBe(200);
      expect(events).toHaveLength(1);
      expect(logs.find((l) => l.evt === "evento")).toMatchObject({ notify: "disabled" });
    });

    it("never waits for the mail: the answer comes while the mail is still in flight", async () => {
      let release!: () => void;
      sendMail = (m) =>
        new Promise<void>((resolve) => {
          sent.push(m);
          release = resolve;
        });
      const r = await postEvent(abriu());
      expect(r.status).toBe(200);
      await vi.waitFor(() => expect(sent).toHaveLength(1));
      release();
    });
  });

  describe("when the local file fails", () => {
    it("answers 502 so nothing pretends it was recorded, but still mails: the mail is the second record", async () => {
      eventStoreImpl = async () => {
        throw new Error("EACCES");
      };
      const r = await postEvent(abriu());
      expect(r.status).toBe(502);
      expect(r.json).toEqual({ ok: false, error: "store" });
      await vi.waitFor(() => expect(sent).toHaveLength(1));
      expect(logs.find((l) => l.evt === "evento")).toMatchObject({ stored: false });
    });
  });
});

describe("other routes", () => {
  it("answers the health check", async () => {
    const res = await fetch(`${base}/api/health`);
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ ok: true, db: "ok" });
  });

  it("says when the database is failing, and still answers 200 so the page keeps its route", async () => {
    await new Promise((r) => server.close(r));
    await start({ dbHealthy: () => false });
    const res = await fetch(`${base}/api/health`);
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ ok: true, db: "error" });
  });

  it("answers 405 to anything but POST on the form route", async () => {
    for (const method of ["GET", "PUT", "DELETE"]) {
      const res = await fetch(`${base}/api/processos`, { method });
      expect(res.status).toBe(405);
      expect(res.headers.get("allow")).toBe("POST");
    }
  });

  it("answers 404 for anything else under /api/", async () => {
    const res = await fetch(`${base}/api/outra-coisa`);
    expect(res.status).toBe(404);
  });

  it("accepts a trailing slash and a query string", async () => {
    const res = await fetch(`${base}/api/processos/?x=1`, {
      method: "POST",
      headers: { "content-type": "application/json; charset=utf-8" },
      body: JSON.stringify(body()),
    });
    expect(res.status).toBe(200);
  });
});

describe("with the real file store", () => {
  let dir: string;
  beforeEach(async () => {
    dir = await mkdtemp(join(tmpdir(), "processos-api-"));
    await new Promise((r) => server.close(r));
    await start({ store: createFileStore(dir) });
  });
  afterEach(() => rm(dir, { recursive: true, force: true }));

  it("leaves one JSON line per submission, with the mail result", async () => {
    await post(body({ empresa: "Alfa" }));
    sendMail = async () => {
      throw new MailError("timeout", true);
    };
    await post(body({ empresa: "Beta" }));

    const lines = (await readFile(join(dir, FILE_NAME), "utf8")).trim().split("\n").map((l) => JSON.parse(l));
    expect(lines.map((l) => [l.submission.empresa, l.mail])).toEqual([
      ["Alfa", "sent"],
      ["Beta", "failed"],
    ]);
    expect(lines[0].at).toBe(new Date(1_795_000_000_000).toISOString());
  });
});

describe("with the real event store", () => {
  let dir: string;
  beforeEach(async () => {
    dir = await mkdtemp(join(tmpdir(), "eventos-api-"));
    await new Promise((r) => server.close(r));
    await start({ eventStore: createEventStore(dir) });
  });
  afterEach(() => rm(dir, { recursive: true, force: true }));

  it("leaves one abriu line and one comecou line in eventos.jsonl, beside the submissions", async () => {
    await postEvent(abriu(), { "user-agent": CHROME });
    await postEvent(abriu({ tipo: "comecou" }), { "user-agent": CHROME });
    await vi.waitFor(() => expect(sent).toHaveLength(1));

    const lines = (await readFile(join(dir, EVENTS_FILE_NAME), "utf8")).trim().split("\n").map((l) => JSON.parse(l));
    expect(lines.map((l) => [l.type, l.nome, l.empresa, l.ua])).toEqual([
      ["opened", "Teste", "Exemplo", "Chrome"],
      ["started", "Teste", "Exemplo", "Chrome"],
    ]);
    expect(lines[0].at).toBe(new Date(1_795_000_000_000).toISOString());
  });
});

describe("with leads.db, wired as main.ts wires it", () => {
  let dir: string;
  let db: LeadDb;
  let ids = 0;
  const wire = async () => {
    db = openLeadDb(join(dir, "leads.db"));
    await new Promise((r) => server.close(r));
    // Unique ids, as randomUUID gives in production: the default test ids repeat on purpose elsewhere.
    await start({ ...storesFor(db, dir, (e) => logs.push(e)), newId: () => `w-${++ids}` });
  };
  beforeEach(async () => {
    dir = await mkdtemp(join(tmpdir(), "leads-api-"));
    await wire();
  });
  afterEach(async () => {
    db.close();
    await rm(dir, { recursive: true, force: true });
  });

  it("records an open, a start and a submission of the same lead", async () => {
    await postEvent(abriu({ nome: "Maria Souza", empresa: "Construtora Alfa", canal: "whatsapp" }), { "user-agent": CHROME });
    await postEvent(abriu({ tipo: "comecou", nome: "Maria Souza", empresa: "Construtora Alfa" }), { "user-agent": CHROME });
    await vi.waitFor(() => expect(sent).toHaveLength(1));
    expect((await post(body())).status).toBe(200);
    expect(db.stats()).toMatchObject({ leads: 1, events: 3, submissions: 1, byClass: { human: 3 } });
    expect(db.exportEvents().map((e) => [e.type, e.channel, e.origin])).toEqual([
      ["opened", "whatsapp", "beacon"],
      ["started", "", "beacon"],
      ["submitted", "", "form"],
    ]);
    expect(db.exportSubmissions()[0]).toMatchObject({ mail: "sent", contato: "maria@alfa.com.br" });
  });

  it("keeps the 24-hour mail claim across a restart", async () => {
    await postEvent(abriu());
    await vi.waitFor(() => expect(sent).toHaveLength(1));
    await vi.waitFor(() => expect(db.stats().notifications.sent).toBe(1));
    db.close();
    await wire();
    ticks = 3600_000;
    await postEvent(abriu());
    await new Promise((r) => setTimeout(r, 30));
    expect(sent).toHaveLength(1);
    expect(db.stats().byType.opened).toBe(2);
  });

  it("spills to eventos.jsonl when the database fails, answers 200, and the next boot imports the line", async () => {
    db.close();
    expect((await postEvent(abriu(), { "user-agent": CHROME })).status).toBe(200);
    expect(logs).toContainEqual({ evt: "spill", kind: "event" });
    const health = await (await fetch(`${base}/api/health`)).json();
    expect(health).toEqual({ ok: true, db: "error" });

    await wire();
    expect(await db.importSpill(dir)).toMatchObject({ events: 1, files: 1 });
    expect(db.exportEvents()).toMatchObject([{ type: "opened", class: "human", nome: "Teste" }]);
  });
});
