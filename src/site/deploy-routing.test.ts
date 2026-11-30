import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const compose = readFileSync("deploy/docker-compose.yaml", "utf8");
const rule = (router: string): string => {
  const m = compose.match(new RegExp(`traefik\\.http\\.routers\\.${router}\\.rule=(.*)"`));
  if (!m) throw new Error(`no rule for router ${router}`);
  return m[1];
};

describe("Traefik routing for the two domains", () => {
  it("sends amiticia.com.br and www to the site, over https and on the http redirect", () => {
    for (const router of ["amiticia", "amiticia-redirect"]) {
      expect(rule(router)).toContain("Host(`amiticia.com.br`)");
      expect(rule(router)).toContain("Host(`www.amiticia.com.br`)");
      expect(rule(router)).toContain("Host(`amiticia.cc`)");
    }
  });

  it("keeps the BasicAuth knowledge router on amiticia.cc only", () => {
    expect(rule("amiticia-k")).not.toContain("com.br");
    expect(rule("amiticia-k")).toContain("PathPrefix(`/k`)");
  });

  it("sends /api/ on the same hosts to the form receiver, ahead of the site router", () => {
    for (const host of ["amiticia.com.br", "www.amiticia.com.br", "amiticia.cc", "www.amiticia.cc"]) {
      expect(rule("amiticia-api")).toContain(`Host(\`${host}\`)`);
    }
    expect(rule("amiticia-api")).toContain("PathPrefix(`/api/`)");
    const priority = Number(compose.match(/routers\.amiticia-api\.priority=(\d+)/)?.[1] ?? 0);
    // The site router has no explicit priority, so Traefik ranks it by its rule length: stay clear above that.
    expect(priority).toBeGreaterThan(rule("amiticia").length * 1.5);
    expect(compose).toContain("traefik.http.services.amiticia-api.loadbalancer.server.port=3001");
  });

  it("keeps the receiver's secrets out of the compose file: names only, from deploy/.env", () => {
    expect(compose).toContain("RESEND_API_KEY: ${RESEND_API_KEY:-}");
    expect(compose).not.toMatch(/re_[A-Za-z0-9]{10,}/);
    const example = readFileSync("deploy/.env.example", "utf8");
    for (const name of ["RESEND_API_KEY", "PROCESSOS_MAIL_TO", "PROCESSOS_MAIL_FROM"]) {
      expect(example).toMatch(new RegExp(`^${name}=$`, "m"));
    }
  });
});
