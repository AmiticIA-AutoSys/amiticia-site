import { mkdtemp, readFile, rm } from "node:fs/promises";
import type { Server } from "node:http";
import type { AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { MailError } from "./mail.ts";
import type { MailMessage } from "./mail.ts";
import { createLimiter } from "./ratelimit.ts";
import { createApp } from "./server.ts";
import type { Deps } from "./server.ts";
import { createFileStore, FILE_NAME } from "./store.ts";
import type { StoredRecord } from "./store.ts";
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
let logs: Record<string, unknown>[];
let sendMail: Deps["sendMail"];
let storeImpl: Deps["store"];
let ticks: number;

function start(over: Partial<Deps> = {}): Promise<void> {
  server = createApp({
    sendMail: (m) => (sendMail as NonNullable<Deps["sendMail"]>)(m),
    store: (r) => storeImpl(r),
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
  logs = [];
  ticks = 0;
  sendMail = async (m) => {
    sent.push(m);
  };
  storeImpl = async (r) => {
    stored.push(r);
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

describe("other routes", () => {
  it("answers the health check", async () => {
    const res = await fetch(`${base}/api/health`);
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ ok: true });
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
