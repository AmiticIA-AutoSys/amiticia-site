import { describe, expect, it, vi } from "vitest";
import { createResendMailer, MailError } from "./mail.ts";

const message = { subject: "Processos: Alfa", text: "corpo", idempotencyKey: "id-1" };
const reply = (status: number, body: unknown = {}) => new Response(JSON.stringify(body), { status });

function mailer(fetchImpl: typeof fetch) {
  return createResendMailer({
    apiKey: "re_secret",
    apiUrl: "https://api.resend.test/emails",
    from: "AmiticIA <nao-responda@amiticia.cc>",
    to: "contato@amiticia.com.br",
    retryDelayMs: 0,
    fetchImpl,
  });
}

describe("createResendMailer", () => {
  it("posts one plain-text message to the configured address", async () => {
    const fetchImpl = vi.fn().mockResolvedValue(reply(200, { id: "x" }));
    await mailer(fetchImpl)({ ...message, replyTo: "ana@empresa.com.br" });

    expect(fetchImpl).toHaveBeenCalledTimes(1);
    const [url, init] = fetchImpl.mock.calls[0];
    expect(url).toBe("https://api.resend.test/emails");
    expect(init.method).toBe("POST");
    expect(init.headers.authorization).toBe("Bearer re_secret");
    expect(init.headers["idempotency-key"]).toBe("id-1");
    expect(JSON.parse(init.body)).toEqual({
      from: "AmiticIA <nao-responda@amiticia.cc>",
      to: ["contato@amiticia.com.br"],
      subject: "Processos: Alfa",
      text: "corpo",
      reply_to: "ana@empresa.com.br",
    });
    expect(JSON.parse(init.body)).not.toHaveProperty("html");
  });

  it("sends no reply_to when the contact is a phone", async () => {
    const fetchImpl = vi.fn().mockResolvedValue(reply(200));
    await mailer(fetchImpl)(message);
    expect(JSON.parse(fetchImpl.mock.calls[0][1].body)).not.toHaveProperty("reply_to");
  });

  it("does not retry a refusal, and the error never carries the key", async () => {
    const fetchImpl = vi.fn().mockResolvedValue(reply(403, { name: "validation_error", message: "domain not verified re_secret" }));
    const err = await mailer(fetchImpl)(message).catch((e: unknown) => e);
    expect(fetchImpl).toHaveBeenCalledTimes(1);
    expect(err).toBeInstanceOf(MailError);
    expect((err as Error).message).toBe("resend 403:validation_error");
    expect((err as Error).message).not.toContain("re_secret");
  });

  it("retries once, with the same idempotency key, after a 5xx", async () => {
    const fetchImpl = vi.fn().mockResolvedValueOnce(reply(503)).mockResolvedValueOnce(reply(200));
    await mailer(fetchImpl)(message);
    expect(fetchImpl).toHaveBeenCalledTimes(2);
    expect(fetchImpl.mock.calls[1][1].headers["idempotency-key"]).toBe("id-1");
  });

  it("retries once after a network error and then gives up", async () => {
    const fetchImpl = vi.fn().mockRejectedValue(new TypeError("fetch failed"));
    await expect(mailer(fetchImpl)(message)).rejects.toThrow("network");
    expect(fetchImpl).toHaveBeenCalledTimes(2);
  });

  it("gives up after two 5xx answers", async () => {
    const fetchImpl = vi.fn().mockImplementation(async () => reply(500));
    await expect(mailer(fetchImpl)(message)).rejects.toThrow("resend 500");
    expect(fetchImpl).toHaveBeenCalledTimes(2);
  });

  it("times out instead of hanging", async () => {
    const fetchImpl: typeof fetch = (_url, init) =>
      new Promise((_resolve, reject) => {
        init?.signal?.addEventListener("abort", () => reject(init.signal?.reason));
      });
    const slow = createResendMailer({
      apiKey: "k",
      apiUrl: "https://api.resend.test/emails",
      from: "a@b.c",
      to: "d@e.f",
      timeoutMs: 20,
      retryDelayMs: 0,
      fetchImpl,
    });
    await expect(slow(message)).rejects.toThrow("timeout");
  });
});
