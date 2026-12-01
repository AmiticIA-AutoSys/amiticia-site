import { describe, expect, it } from "vitest";
import { EVENT_MAX_FIELD, eventMailSubject, eventMailText, hitClass, leadKey, uaFamily, validateEvent } from "./events.ts";
import type { ParsedEvent } from "./events.ts";

const invalid = (body: unknown): string => {
  const r: ParsedEvent = validateEvent(body);
  if (r.kind !== "invalid") throw new Error(`expected invalid, got ${r.kind}`);
  return r.field;
};

describe("validateEvent", () => {
  it("accepts the two kinds, with or without the lead's name", () => {
    expect(validateEvent({ tipo: "abriu", nome: "Teste", empresa: "Exemplo", ref: "bni" })).toEqual({
      kind: "ok",
      event: { tipo: "abriu", nome: "Teste", empresa: "Exemplo", ref: "bni", canal: "", wh: "" },
    });
    expect(validateEvent({ tipo: "comecou" })).toEqual({
      kind: "ok",
      event: { tipo: "comecou", nome: "", empresa: "", ref: "", canal: "", wh: "" },
    });
  });

  it("carries the link's channel (utm_medium) and WaHub code, cleaned", () => {
    expect(validateEvent({ tipo: "abriu", canal: " WhatsApp ", wh: "aB3dE6gH" })).toMatchObject({
      kind: "ok",
      event: { canal: "whatsapp", wh: "aB3dE6gH" },
    });
    expect(validateEvent({ tipo: "abriu", canal: "e-mail<script>", wh: "short" })).toMatchObject({
      kind: "ok",
      event: { canal: "e-mailscript", wh: "" },
    });
    expect(invalid({ tipo: "abriu", canal: 3 })).toBe("canal");
    expect(invalid({ tipo: "abriu", wh: "x".repeat(EVENT_MAX_FIELD + 1) })).toBe("wh");
  });

  it("rejects a missing or unknown tipo, naming the field", () => {
    for (const tipo of [undefined, null, "", "enviou", "ABRIU", 1, ["abriu"]]) expect(invalid({ tipo })).toBe("tipo");
    expect(invalid({})).toBe("tipo");
  });

  it("rejects bodies that are not an object", () => {
    for (const body of [null, "abriu", 42, [], [{ tipo: "abriu" }]]) expect(invalid(body)).toBe("body");
  });

  it.each(["nome", "empresa", "ref"] as const)("allows %s up to 200 characters and rejects 201", (field) => {
    expect(validateEvent({ tipo: "abriu", [field]: "x".repeat(EVENT_MAX_FIELD) }).kind).toBe("ok");
    expect(invalid({ tipo: "abriu", [field]: "x".repeat(EVENT_MAX_FIELD + 1) })).toBe(field);
  });

  it.each(["nome", "empresa", "ref"] as const)("rejects a %s that is not text", (field) => {
    for (const value of [1, true, {}, ["a"]]) expect(invalid({ tipo: "abriu", [field]: value })).toBe(field);
  });

  it("keeps each text on one line, without control or invisible characters", () => {
    const r = validateEvent({ tipo: "abriu", nome: "  Maria\n\tSouza‮ ", empresa: "A​l\nfa", ref: "" });
    expect(r).toMatchObject({ kind: "ok", event: { nome: "Maria Souza", empresa: "Al fa" } });
  });

  it("treats null like absent", () => {
    expect(validateEvent({ tipo: "abriu", nome: null, empresa: null, ref: null })).toMatchObject({
      kind: "ok",
      event: { nome: "", empresa: "", ref: "" },
    });
  });
});

describe("uaFamily", () => {
  it.each([
    ["Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36 Chrome/126.0 Mobile Safari/537.36", "Chrome"],
    ["Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 Version/17.5 Mobile/15E148 Safari/604.1", "Safari"],
    ["Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 CriOS/126.0 Mobile/15E148 Safari/604.1", "Chrome"],
    ["Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:128.0) Gecko/20100101 Firefox/128.0", "Firefox"],
    ["Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/126.0 Safari/537.36 Edg/126.0", "Edge"],
    ["WhatsApp/2.24.10.80 A", "WhatsApp"],
    ["facebookexternalhit/1.1 (+http://www.facebook.com/externalhit_uatext.php)", "Facebook"],
    ["Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)", "bot"],
    ["curl/8.18.0", "bot"],
    ["HeadlessChrome/126.0", "bot"],
    ["", "other"],
    [undefined, "other"],
  ])("%s -> %s", (ua, family) => {
    expect(uaFamily(ua)).toBe(family);
  });

  it("never returns more than the family: no version, no device", () => {
    expect(uaFamily("Mozilla/5.0 (Linux; Android 14; SM-S918B) Chrome/126.0.6478.71 Mobile Safari/537.36")).toBe("Chrome");
  });
});

describe("hitClass", () => {
  it.each([
    ["Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36 Chrome/126.0 Mobile Safari/537.36", "GET", "human"],
    ["Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 Version/17.5 Mobile/15E148 Safari/604.1", "POST", "human"],
    ["WhatsApp/2.24.10.80 A", "GET", "preview"],
    ["facebookexternalhit/1.1 (+http://www.facebook.com/externalhit_uatext.php)", "GET", "preview"],
    ["TelegramBot (like TwitterBot)", "GET", "preview"],
    ["Mozilla/5.0 (Windows NT 5.1; rv:11.0) Gecko Firefox/11.0 (via ggpht.com GoogleImageProxy)", "GET", "preview"],
    ["Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)", "GET", "bot"],
    ["Mozilla/5.0 AppleWebKit/537.36 (KHTML, like Gecko; compatible; ClaudeBot/1.0; +claudebot@anthropic.com)", "GET", "bot"],
    ["Microsoft Office/16.0 (Windows NT 10.0; Microsoft Outlook 16.0.17)", "GET", "bot"],
    ["curl/8.18.0", "GET", "bot"],
    ["Mozilla/5.0 HeadlessChrome/126.0 Safari/537.36", "POST", "bot"],
    ["Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36 Chrome/126.0 Mobile Safari/537.36", "HEAD", "bot"],
    ["", "GET", "bot"],
    [undefined, "GET", "bot"],
  ])("%s %s -> %s", (ua, method, cls) => {
    expect(hitClass(ua, method)).toBe(cls);
  });
});

describe("leadKey", () => {
  it("is the same for the same lead however it is written", () => {
    expect(leadKey("Maria Souza", "Construtora Alfa")).toBe(leadKey("  maria   SOUZA ", "construtora alfa"));
  });
  it("differs by company and by name", () => {
    expect(leadKey("Maria", "Alfa")).not.toBe(leadKey("Maria", "Beta"));
    expect(leadKey("Maria", "Alfa")).not.toBe(leadKey("Ana", "Alfa"));
  });
});

describe("the notification mail", () => {
  const event = { tipo: "abriu" as const, nome: "Maria Souza", empresa: "Construtora Alfa", ref: "bni" };
  const meta = { id: "ev-1", at: new Date("2026-12-01T13:05:00Z") };

  it("has the agreed subject", () => {
    expect(eventMailSubject(event)).toBe("Abriu o formulário: Maria Souza (Construtora Alfa)");
  });

  it("leaves the parentheses out when the link had no company", () => {
    expect(eventMailSubject({ ...event, empresa: "" })).toBe("Abriu o formulário: Maria Souza");
  });

  it("stays short for a very long name", () => {
    const s = eventMailSubject({ ...event, nome: "A".repeat(200), empresa: "B".repeat(200) });
    expect([...s]).toHaveLength(120);
    expect(s.endsWith("…")).toBe(true);
  });

  it("says who and when, in Brasília time, as plain text", () => {
    const text = eventMailText(event, meta);
    expect(text).toContain("Nome: Maria Souza");
    expect(text).toContain("Empresa: Construtora Alfa");
    expect(text).toContain("Origem: bni");
    expect(text).toContain("01/12/2026");
    expect(text).toContain("10:05");
    expect(text).toContain("Brasília");
    expect(text).toContain("ev-1");
    expect(text).not.toMatch(/<[a-z]/i);
  });
});
