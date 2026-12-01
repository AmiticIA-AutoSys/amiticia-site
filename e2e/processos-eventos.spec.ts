import { execFileSync, spawn, type ChildProcess } from "node:child_process";
import { mkdtemp, rm } from "node:fs/promises";
import { createServer } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { expect, test as base } from "@playwright/test";
import { brUrl } from "./fixtures";

/**
 * Who opened the link, who began, who sent: the page against the real receiver (api/main.ts, the same code
 * the production container runs) writing a real leads.db in a temp folder, read back through api/cli.ts
 * (the command production uses). The container under test
 * has only nginx, which production never asks about /api/ (Traefik does), so the browser's calls to
 * /api/ are forwarded to a receiver started here. It has no Resend key: nothing is ever mailed.
 */
const freePort = () =>
  new Promise<number>((resolve, reject) => {
    const probe = createServer();
    probe.once("error", reject);
    probe.listen(0, "127.0.0.1", () => {
      const { port } = probe.address() as { port: number };
      probe.close(() => resolve(port));
    });
  });

interface Receiver {
  /** `cli.ts export events|submissions` so far, parsed. */
  events: () => Promise<Record<string, unknown>[]>;
  submissions: () => Promise<Record<string, unknown>[]>;
}

const exported = (file: string, what: "events" | "submissions") => {
  const text = execFileSync("node", ["--disable-warning=ExperimentalWarning", "api/cli.ts", "export", what, "--db", file], { encoding: "utf8" });
  return text.trim() ? text.trim().split("\n").map((l) => JSON.parse(l)) : [];
};

const test = base.extend<{ receiver: Receiver }>({
  receiver: async ({ page }, provide) => {
    const dir = await mkdtemp(join(tmpdir(), "processos-e2e-"));
    const port = await freePort();
    const child: ChildProcess = spawn("node", ["--disable-warning=ExperimentalWarning", "api/main.ts"], {
      env: { ...process.env, PORT: String(port), PROCESSOS_DATA_DIR: dir, RESEND_API_KEY: "" },
      stdio: ["ignore", "pipe", "inherit"],
    });
    await new Promise<void>((resolve, reject) => {
      child.once("error", reject);
      child.once("exit", (code) => reject(new Error(`receiver exited with ${code}`)));
      child.stdout!.on("data", (chunk: Buffer) => {
        if (chunk.toString().includes('"listening"')) resolve();
      });
    });

    await page.route("**/api/**", async (route) => {
      const { pathname, search } = new URL(route.request().url());
      const response = await route.fetch({ url: `http://127.0.0.1:${port}${pathname}${search}` });
      await route.fulfill({ response });
    });

    const file = join(dir, "leads.db");
    await provide({
      events: async () => exported(file, "events"),
      submissions: async () => exported(file, "submissions"),
    });

    child.removeAllListeners("exit");
    child.kill();
    await rm(dir, { recursive: true, force: true });
  },
});

const PATH = "/processos";
const types = (events: Record<string, unknown>[]) => events.map((e) => e.type);

// Playwright's headless Chromium says "HeadlessChrome", which the receiver rightly takes for a bot: these
// tests browse as a person's phone does. The last test keeps the headless agent to prove that.
const PHONE_CHROME = "Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Mobile Safari/537.36";

test.describe("amiticia.com.br/processos: who opened the link", () => {
  test.use({ userAgent: PHONE_CHROME });

  test("opening a personal link records one human opened event with the name, the company, the origin and the channel", async ({ page, receiver }) => {
    await page.goto(brUrl(`${PATH}?nome=Teste&empresa=Exemplo&ref=bni&utm_medium=whatsapp&wh=aB3dE6gH`), { waitUntil: "networkidle" });
    await expect.poll(async () => types(await receiver.events())).toEqual(["opened"]);
    const [line] = await receiver.events();
    expect(line).toMatchObject({
      type: "opened",
      nome: "Teste",
      empresa: "Exemplo",
      ref: "bni",
      channel: "whatsapp",
      linkCode: "aB3dE6gH",
      uaFamily: "Chrome",
      class: "human",
      origin: "beacon",
    });
    expect(line.id).toEqual(expect.any(String));
    expect(Date.parse(line.occurredAt as string)).toBeGreaterThan(Date.now() - 60_000);
    // nothing but the agreed fields (WaHub's): no cookie, no full user-agent, no address
    expect(Object.keys(line).sort()).toEqual(
      ["channel", "class", "empresa", "id", "leadId", "linkCode", "nome", "occurredAt", "origin", "receivedAt", "ref", "type", "uaFamily"],
    );
  });

  test("typing records one started event, however much is typed, and nothing typed is in it", async ({ page, receiver }) => {
    await page.goto(brUrl(`${PATH}?nome=Teste&empresa=Exemplo`), { waitUntil: "networkidle" });
    await expect.poll(async () => types(await receiver.events())).toEqual(["opened"]);

    await page.locator("#p1-nome").fill("orçamento de obra");
    await page.locator("#p1-casos").fill("120");
    await page.locator("#observacao").fill("segredo digitado");
    await expect.poll(async () => types(await receiver.events())).toEqual(["opened", "started"]);
    await page.waitForTimeout(300);
    const events = await receiver.events();
    expect(types(events)).toEqual(["opened", "started"]);
    expect(events[1]).toMatchObject({ nome: "Teste", empresa: "Exemplo" });
    expect(JSON.stringify(events)).not.toMatch(/orçamento|segredo|120/);
  });

  test("a reload is a new page load: one more opened, and the pre-fill alone is not a start", async ({ page, receiver }) => {
    await page.goto(brUrl(`${PATH}?nome=Teste&empresa=Exemplo`), { waitUntil: "networkidle" });
    await expect(page.locator("#nome")).toHaveValue("Teste");
    await page.reload({ waitUntil: "networkidle" });
    await expect.poll(async () => types(await receiver.events())).toEqual(["opened", "opened"]);
  });

  test("a visit without a personal link is recorded without a name", async ({ page, receiver }) => {
    await page.goto(brUrl(PATH), { waitUntil: "networkidle" });
    await expect.poll(async () => receiver.events()).toMatchObject([{ type: "opened", leadId: null, nome: "", empresa: "", ref: "" }]);
  });

  test("a submission is one submission row and one submitted event of the same lead, kept even when no mail can go", async ({ page, receiver }) => {
    await page.goto(brUrl(`${PATH}?nome=Teste&empresa=Exemplo`), { waitUntil: "networkidle" });
    await page.locator("#contato").fill("(31) 98888-7777");
    await page.locator("#p1-nome").fill("orçamento de obra");
    await page.getByRole("button", { name: "Enviar para a AmiticIA" }).click();
    await expect.poll(async () => types(await receiver.events())).toEqual(["opened", "started", "submitted"]);
    const events = await receiver.events();
    expect(new Set(events.map((e) => e.leadId)).size).toBe(1);
    // No Resend key here: the receiver answers 502 (the page shows its WhatsApp fallback) and still keeps it.
    expect(await receiver.submissions()).toMatchObject([{ mail: "disabled", nome: "Teste", empresa: "Exemplo", contato: "5531988887777" }]);
  });

  test("the form still sends when the receiver of events is unreachable", async ({ page, receiver }) => {
    await page.route("**/api/processos/evento", (route) => route.abort("connectionrefused"));
    await page.route("**/api/processos", (route) =>
      route.fulfill({ status: 200, contentType: "application/json", body: '{"ok":true}' }),
    );
    await page.goto(brUrl(`${PATH}?nome=Maria%20Souza&empresa=Alfa`), { waitUntil: "networkidle" });
    await page.locator("#contato").fill("(31) 98888-7777");
    await page.locator("#p1-nome").fill("orçamento de obra");
    await page.getByRole("button", { name: "Enviar para a AmiticIA" }).click();
    await expect(page.getByRole("heading", { name: /Recebido, Maria\./ })).toBeVisible();
    expect(await receiver.events()).toEqual([]);
  });
});

test("a headless browser's open is recorded as a bot, never as a person's", async ({ page, receiver }) => {
  await page.goto(brUrl(`${PATH}?nome=Teste&empresa=Exemplo`), { waitUntil: "networkidle" });
  await expect.poll(async () => receiver.events()).toMatchObject([{ type: "opened", uaFamily: "bot", class: "bot" }]);
});
