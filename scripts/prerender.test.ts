import { execFileSync } from "node:child_process";
import { copyFileSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const prerenderScript = fileURLToPath(new URL("./prerender.mjs", import.meta.url));

const prerender = (config?: { scriptUrl: string; websiteId: string }, overrides: NodeJS.ProcessEnv = {}) => {
  const cwd = mkdtempSync(join(tmpdir(), "site-prerender-"));
  try {
    mkdirSync(join(cwd, "dist/assets"), { recursive: true });
    mkdirSync(join(cwd, "dist-ssr"));
    writeFileSync(join(cwd, "dist/index.html"), '<html lang="en"><head><!--app-head-start--><!--app-head-end--></head><div id="root"></div></html>');
    writeFileSync(join(cwd, "dist/assets/plus-jakarta-sans-latin-wght-normal-test.woff2"), "");
    writeFileSync(join(cwd, "dist-ssr/entry-server.mjs"), `
      export const siteRoutes = [{ path: "/" }];
      export const render = () => "<h1>Home</h1>";
      export const metaFor = () => ({ lang: "pt-BR" });
      export const headHtml = () => "<title>Home</title>";
      export const prerenderFile = () => "br/index.html";
    `);

    let script = prerenderScript;
    if (config) {
      script = join(cwd, "prerender.mjs");
      copyFileSync(prerenderScript, script);
      writeFileSync(join(cwd, "analytics-config.mjs"), `export default ${JSON.stringify(config)};`);
    }
    const env = { ...process.env };
    delete env.UMAMI_SCRIPT_URL;
    delete env.UMAMI_WEBSITE_ID;
    execFileSync(process.execPath, [script], { cwd, env: { ...env, ...overrides } });
    return readFileSync(join(cwd, "dist/br/index.html"), "utf8");
  } finally {
    rmSync(cwd, { recursive: true, force: true });
  }
};

describe("prerendered Umami script", () => {
  it("renders our Umami server and this site's id from the committed config", () => {
    const tag = prerender().match(/<script id="umami-script"[^>]*>/)?.[0] ?? "";
    expect(tag).toContain('src="https://visitas.amiticia.cc/v.js"');
    expect(tag).toContain('data-website-id="493f826f-ac21-4056-8f02-e43e02ae5d43"');
  });

  it("omits the tag when either value is empty", () => {
    expect(prerender({ scriptUrl: "", websiteId: "" })).not.toContain('id="umami-script"');
    expect(prerender({ scriptUrl: "https://analytics.example/test.js", websiteId: "" })).not.toContain('id="umami-script"');
    expect(prerender({ scriptUrl: "", websiteId: "test-site" })).not.toContain('id="umami-script"');
  });

  it("uses the committed values with domain and privacy settings when both are filled", () => {
    const html = prerender({ scriptUrl: "https://analytics.example/test.js", websiteId: "test-site" });
    const tag = html.match(/<script id="umami-script"[^>]*>/)?.[0] ?? "";
    expect(tag).toContain('src="https://analytics.example/test.js"');
    expect(tag).toContain('data-website-id="test-site"');
    expect(tag).toContain('data-auto-track="false"');
    expect(tag).toContain('data-domains="amiticia.com.br,www.amiticia.com.br,amiticia.cc,www.amiticia.cc"');
    expect(tag).toContain('data-exclude-search="true"');
    expect(tag).toContain('data-exclude-hash="true"');
  });

  it("allows environment values to override the committed config", () => {
    const html = prerender(
      { scriptUrl: "https://analytics.example/test.js", websiteId: "test-site" },
      { UMAMI_SCRIPT_URL: "https://override.example/test.js", UMAMI_WEBSITE_ID: "override-site" },
    );
    expect(html).toContain('src="https://override.example/test.js"');
    expect(html).toContain('data-website-id="override-site"');
  });
});
