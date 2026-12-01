import { spawn, type ChildProcess } from "node:child_process";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { createServer } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { expect, test as base } from "@playwright/test";
import { brUrl } from "./fixtures";

/**
 * Who opened the link, who began: the page against the real receiver (api/main.ts, the same code the
 * production container runs) writing the real eventos.jsonl in a temp folder. The container under test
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
  /** The lines of eventos.jsonl so far, parsed. */
  events: () => Promise<Record<string, unknown>[]>;
}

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

    await provide({
      events: async () => {
        const text = await readFile(join(dir, "eventos.jsonl"), "utf8").catch(() => "");
        return text.trim() ? text.trim().split("\n").map((l) => JSON.parse(l)) : [];
      },
    });

    child.removeAllListeners("exit");
    child.kill();
    await rm(dir, { recursive: true, force: true });
  },
});

const PATH = "/processos";
const tipos = (events: Record<string, unknown>[]) => events.map((e) => e.tipo);

test.describe("amiticia.com.br/processos: who opened the link", () => {
  test("opening a personal link writes one abriu line with the name, the company and the origin", async ({ page, receiver }) => {
    await page.goto(brUrl(`${PATH}?nome=Teste&empresa=Exemplo&ref=bni`), { waitUntil: "networkidle" });
    await expect.poll(async () => tipos(await receiver.events())).toEqual(["abriu"]);
    const [line] = await receiver.events();
    expect(line).toMatchObject({ tipo: "abriu", nome: "Teste", empresa: "Exemplo", ref: "bni" });
    expect(line.id).toEqual(expect.any(String));
    expect(line.ip).toMatch(/^[0-9a-f]{12}$/);
    expect(Date.parse(line.at as string)).toBeGreaterThan(Date.now() - 60_000);
    // nothing but the agreed fields: no cookie, no full user-agent, no address
    expect(Object.keys(line).sort()).toEqual(["at", "empresa", "id", "ip", "nome", "ref", "tipo", "ua"]);
  });

  test("typing writes one comecou line, however much is typed, and nothing typed is in it", async ({ page, receiver }) => {
    await page.goto(brUrl(`${PATH}?nome=Teste&empresa=Exemplo`), { waitUntil: "networkidle" });
    await expect.poll(async () => tipos(await receiver.events())).toEqual(["abriu"]);

    await page.locator("#p1-nome").fill("orçamento de obra");
    await page.locator("#p1-casos").fill("120");
    await page.locator("#observacao").fill("segredo digitado");
    await expect.poll(async () => tipos(await receiver.events())).toEqual(["abriu", "comecou"]);
    await page.waitForTimeout(300);
    const events = await receiver.events();
    expect(tipos(events)).toEqual(["abriu", "comecou"]);
    expect(events[1]).toMatchObject({ nome: "Teste", empresa: "Exemplo" });
    expect(JSON.stringify(events)).not.toMatch(/orçamento|segredo|120/);
  });

  test("a reload is a new page load: one more abriu, and the pre-fill alone is not a start", async ({ page, receiver }) => {
    await page.goto(brUrl(`${PATH}?nome=Teste&empresa=Exemplo`), { waitUntil: "networkidle" });
    await expect(page.locator("#nome")).toHaveValue("Teste");
    await page.reload({ waitUntil: "networkidle" });
    await expect.poll(async () => tipos(await receiver.events())).toEqual(["abriu", "abriu"]);
  });

  test("a visit without a personal link is recorded without a name", async ({ page, receiver }) => {
    await page.goto(brUrl(PATH), { waitUntil: "networkidle" });
    await expect.poll(async () => receiver.events()).toMatchObject([{ tipo: "abriu", nome: "", empresa: "", ref: "" }]);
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
