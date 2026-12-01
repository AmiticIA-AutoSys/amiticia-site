import { execFileSync } from "node:child_process";
import { expect, test } from "@playwright/test";
import { BR_HOST, getAs } from "./fixtures";

// A lead's personal link is /processos?nome=…&empresa=…. nginx's access log is the second record of who
// opened it (the receiver's eventos.jsonl is the first), so the query string must reach the log line.
// Reading the log needs the container's name, which `npm run e2e` exports as E2E_CONTAINER.
test("nginx logs a personal link with its query string", async ({ request }, info) => {
  test.skip(info.project.name !== "mobile", "the log is viewport-independent: run once");
  const container = process.env.E2E_CONTAINER;
  test.skip(!container, "needs E2E_CONTAINER (npm run e2e sets it)");

  const marker = `Teste${Date.now()}`;
  const res = await getAs(request, BR_HOST, `/processos?nome=${marker}&empresa=Exemplo`, { maxRedirects: 0 });
  expect(res.status()).toBe(200);

  // nginx writes its access log to the container's stdout and its error log to stderr.
  const log = execFileSync("docker", ["logs", "--since", "5m", container!], { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] });
  expect(log).toContain(`"GET /processos?nome=${marker}&empresa=Exemplo HTTP/1.1" 200`);
});
