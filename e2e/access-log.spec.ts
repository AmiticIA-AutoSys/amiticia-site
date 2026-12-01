import { execFileSync } from "node:child_process";
import { expect, test } from "@playwright/test";
import { BR_HOST, getAs } from "./fixtures";

// A lead's personal link is /processos?nome=…&empresa=…. nginx's access log is the second record of who
// opened it (the receiver's leads.db is the first), so the query string must reach the log line, and the line
// must outlive the container: besides stdout, nginx writes a monthly file in /var/log/nginx/site/, which
// production bind-mounts from the host. Reading either needs the container's name, which `npm run e2e`
// exports as E2E_CONTAINER.
test("nginx logs a personal link with its query string, to stdout and to this month's file", async ({ request }, info) => {
  test.skip(info.project.name !== "mobile", "the log is viewport-independent: run once");
  const container = process.env.E2E_CONTAINER;
  test.skip(!container, "needs E2E_CONTAINER (npm run e2e sets it)");

  const marker = `Teste${Date.now()}`;
  const res = await getAs(request, BR_HOST, `/processos?nome=${marker}&empresa=Exemplo`, { maxRedirects: 0 });
  expect(res.status()).toBe(200);
  const line = `"GET /processos?nome=${marker}&empresa=Exemplo HTTP/1.1" 200`;

  // nginx writes its access log to the container's stdout and its error log to stderr.
  const log = execFileSync("docker", ["logs", "--since", "5m", container!], { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] });
  expect(log).toContain(line);

  // The container's clock is UTC, and so is the file's month.
  const month = new Date().toISOString().slice(0, 7);
  const file = `/var/log/nginx/site/access-${month}.log`;
  const owner = execFileSync("docker", ["exec", container!, "stat", "-c", "%U %a", "/var/log/nginx/site"], { encoding: "utf8" }).trim();
  expect(owner).toBe("nginx 750");
  await expect
    .poll(() => execFileSync("docker", ["exec", container!, "cat", file], { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] }))
    .toContain(line);
});
