# CLAUDE.md

This file provides guidance to Claude Code when working with this repository.

## What This Is

Marketing website for **amiticia.com.br** (Brazil) and **amiticia.cc** (Italy): a Vite + React SPA served by nginx in Docker, behind
Traefik on the Hostinger VPS.

- **Two domains, one image.** Each market owns a domain (registry: `src/site/markets.ts`, `origin` and
  `basePath`). **Brazil = `amiticia.com.br`, no prefix**: `/`, `/wahub`, `/processos` (the pre-meeting
  "choose two processes" page: a guide and one form; Brazil only, `Market.pages`: Italy answers `/it/processos` as any missing page).
  The form (processes first, then "Você"; `?nome=` and `?empresa=` pre-fill it) posts `{nome, empresa, contato, processos[], observacao, ref, website}` as JSON to `/api/processos` on the same origin (`contato` is the WhatsApp as digits with 55 in front, or the e-mail) and
  accepts only `200 {"ok":true}` as sent; any other answer shows the WhatsApp fallback (`src/site/processos.ts`). **Italy =
  `amiticia.cc/it`**: `/it`, `/it/wahub` (later `/en`). `/k` stays on `.cc` only. A product not sold in
  a market would still get its path there, as a noindex "not available" page (no route needs it today), so
  the language switcher never leads to a 404. Pages are prerendered to static HTML at build time and
  hydrated in the browser. Canonical, `og:url` and `og:image` use the market's own origin; the language
  switcher is a plain `<a>` to the same page on the other domain. Design rules and tokens are in
  `DESIGN.md`, with tokens scoped to `.site-v2`. Copy lives in `src/site/copy/<market>/` and changes
  only with the product owner's approval (Brazilian links are clean paths: `/wahub`, `/processos`, `/#como-trabalhamos`).
- **nginx picks the market by `Host`** (`nginx.conf`, two `server` blocks). `amiticia.com.br` (and
  `www`) serves Brazil from the prerendered `dist/br/…` files through `try_files`, so `/br` never shows;
  `/br…` → 301 to the clean path, `/it…` and `/k…` → 301 to `https://amiticia.cc` (no `/k` proxy here:
  it injects the research token). Every other host (amiticia.cc, 127.0.0.1) serves Italy; `/br…`,
  `/wahub` and `/processos` → 301 to `amiticia.com.br`. The retired `/patricia` → 301 to the Brazilian home on both hosts,
  and `/it/patricia` → 301 to `/it`.
- **Bare `amiticia.cc/`**: 302, picked from the first Italian or Portuguese entry in `Accept-Language`:
  Portuguese → `https://amiticia.com.br/`; Italian, any other language or none → `/it` until `/en`
  exists (`e2e/root.spec.ts`).
- **Legacy `/k`**: knowledge area behind Traefik BasicAuth, served by the legacy SPA shell
  (`e2e/knowledge.spec.ts`).

## Tech Stack

- **Build**: Vite 5. `npm run build` = client build → SSR build → `scripts/prerender.mjs`
- **Framework**: React 18 + TypeScript (`strict: false` in `tsconfig.app.json`) + react-router-dom 6
- **Styling**: Tailwind CSS 3.4 + shadcn-ui (Radix, `src/components/ui/`: don't hand-edit) + `motion`
- **Font**: Plus Jakarta Sans Variable, self-hosted (`@fontsource-variable`), v2 pages only
- **Tests**: vitest + Testing Library (jsdom); Playwright + axe against the real Docker image
- **Analytics**: our Umami (`visitas.amiticia.cc`), on by `scripts/analytics-config.mjs`; page views carry the path and `utm_*` only
- **Package manager**: npm (`package-lock.json` is the source of truth, matching the Docker build)

## Scripts

```bash
npm ci             # install deps (also installs the husky hooks)
npm run dev        # Vite dev server on :8080 (SPA only, no prerender)
npm run build      # client + SSR build, then prerender the market pages into dist/<market>/<path>/index.html
npm run typecheck  # tsc --noEmit on the site (tsconfig.app.json) and on api/ (api/tsconfig.json)
npm run lint       # ESLint
npm test           # vitest: project `site` (unit + component, jsdom) and project `api` (api/, node)
npm run e2e        # build the Docker image, run it on 127.0.0.1:${E2E_PORT:-4310}, run Playwright (both hostnames hit that one container; parallel worktrees need distinct E2E_PORT values)
npm run shots      # same image on E2E_PORT (default 4395): phone and desktop PNGs of each market page in shots/ (narrow with --market, --page, --device)
npm run leads -- --ssh   # who opened each /processos link, who began, who sent (oracle's leads.db through cli.ts, read-only); `-- --db <file>` for a local copy
npm run og         # regenerate the share images public/og/br-*.jpg (rerun and commit after an h1/eyebrow change)
bash scripts/e2e-preview-nginx.sh   # check the preview stack's nginx: noindex, no /k, robots.txt
```

`npm run build` reads one build-time variable (Docker build arg of the same name): `SITE_NOINDEX=1`,
which marks every prerendered page noindex. Canonical and og origins come from the market registry, not
from the build. `scripts/preview-tunnel.sh` and `scripts/preview-deploy.sh <url>` act on the VPS:
coordinator only (see Preview stack).

## Project Layout

```
src/
  site/              v2 market pages: everything new lives here
    markets.ts products.ts routes.tsx meta.ts whatsapp.ts analytics.ts
    copy/<market>/   approved page copy, one file per page (it: translated from br, reviewed by Flavio)
    layout/          header, footer, sticky WhatsApp bar, buttons, primitives
    pages/<page>/    page component + sections/
    styles/site.css  .site-v2 tokens and base styles
    assets/          v2 images (WaHub screenshots per market, wahub/ and wahub/it/: fictitious demo data)
  components/kit/    adapted third-party components (Cult UI, Skiper UI, OriginKit): keep attribution headers
  components/ui/     shadcn primitives
  pages/ components/ legacy pages and their components
  legacy/            LegacyLayout: providers only the legacy pages use (react-query, tooltips, toasters),
                     loaded on demand so the market pages never download them
  entry-server.tsx   SSR entry used by the prerender
public/og/           share images, 1200×630 JPEG ≤ 180 KB (WhatsApp drops bigger ones)
api/                 the /processos form receiver: a Node service with no dependencies (see API); api/migrations/ holds leads.db's schema
e2e/                 Playwright specs
scripts/             prerender, e2e-preview, shots/ + shots.sh (PR screenshots), og/ (share images), preview-* (VPS preview stack), processos-leads.mjs (`npm run leads`), backfill-processos-opens.mjs (one-off)
deploy/              production compose: the VPS checkout deploys from here
deploy/preview/      throwaway preview stack (quick tunnel, noindex): see Preview stack
.github/workflows/   deploy.yml: build → ghcr.io → SSH deploy (push to main only)
```

## API (`/api/`)

Two routes, `POST /api/processos` (the `/processos` form) and `POST /api/processos/evento` (a visit to it). It lives in `api/` (no dependencies, no
build step: Node 24 runs the TypeScript directly) and runs as the `api` service of `deploy/docker-compose.yaml`.
Traefik sends `PathPrefix(/api/)` on the four site hosts to it (router priority 200: the site's own router has
none and is ranked by rule length); nginx never sees `/api/`. Same origin as the page, so no CORS.

- **Request.** JSON `{nome, empresa, contato, processos[1-2]{nome, vezes, pessoas, retrabalho, erro}, observacao, ref, website}`.
  `contato` is a WhatsApp number or an e-mail; `nome`, `empresa`, `contato` and each process `nome` are required;
  an entirely empty second process is dropped; strings are at most 500 characters and the body 16 KB.
  `website` is the honeypot: anything in it gets `200` and nothing is sent or stored.
- **Answers.** `200 {ok:true}`. `400 {ok:false,error:"<field>"}`, with `processos.1.nome` style for a process field and
  `body` for bad JSON, a wrong content type or an oversized body. `429` with `Retry-After` (5 per IP per hour,
  100 in all). `502 {ok:false,error:"delivery"}` when the mail did not go: the page then shows its WhatsApp fallback.
  The same submission from the same IP within 10 minutes is mailed once and answered `200`.
- **Delivery.** Resend (AmiticIA's shared account; From `nao-responda@amiticia.cc`, a verified domain) to
  `contato@amiticia.com.br`, subject `Processos: <empresa>`, plain text only, reply-to the contact when it is an
  e-mail. Every valid submission is also kept in leads.db (below) with its `mail` outcome (`sent`, `failed` or `disabled`):
  `cli.ts export submissions` lists them.
- **Page events** (`POST /api/processos/evento`). JSON `{tipo: "abriu"|"comecou", nome?, empresa?, ref?, canal?, wh?}`, each text at most
  200 characters, body 4 KB; `400 {error:"<field>"}`, `429` at 30 per IP and 600 in all per hour (its own allowance, apart from the
  form's), `200 {ok:true}`. The page sends `abriu` once per page load, on mount, and `comecou` once, on the first field edit
  (`navigator.sendBeacon`, a keepalive `fetch` when it refuses; silent on failure; `nome`, `empresa` and `ref` are the link's, never what
  was typed; `canal` is the link's `?utm_medium=` and `wh` WaHub's 8-character `?wh=` code; no cookie). Each event is classed by its user
  agent: `preview` (WhatsApp, facebookexternalhit and other messengers building the link's card), `bot` (crawlers, mail scanners, scripts,
  headless browsers, `HEAD`, no agent) or `human`. The first `human` open of a lead (same nome + empresa, case and spacing ignored) in 24 h
  mails contato@ `Abriu o formulário: <nome> (<empresa>)`; the claim is a row in leads.db, so a restart never repeats it, and a failed mail
  keeps its claim. An open without `nome`, a `comecou`, a preview and a bot are recorded and mail nothing. The answer never waits for the mail.
- **leads.db**, the store of record: SQLite (`node:sqlite`, built into Node 24, WAL) at `/storage/amiticia-site/processos/leads.db` on
  the host (`/data/leads.db` in the container; `PROCESSOS_DB_FILE` overrides). Tables `lead`, `event` (`opened|started|submitted`,
  `class`, `origin` `beacon|form|access_log`, `channel`, `link_code`), `submission` and `notification`; field names follow WaHub's
  link tracking (wahub#1133, #1143), and `cli.ts export events` is the path into it. The schema is `api/migrations/NNNN_*.sql`, applied
  in order at every boot and recorded in `schema_migrations` with a checksum: **never edit a shipped migration** (the boot refuses it); add
  the next number. When a write throws, the record goes to `eventos.jsonl` or `processos.jsonl` beside it and the answer is still `200`;
  the next boot imports those files and renames them `<name>.imported-<UTC stamp>`. `GET /api/health` answers `200` with `"db":"ok"` or
  `"db":"error"`. Backed up daily and weekly by infra (`hosts/app/backups/cron.d/amiticia-site`, `backup-sqlite.sh`).
- **CLI** (in the image; the host has no node): `sudo docker exec amiticia-site-api-1 node --disable-warning=ExperimentalWarning cli.ts <cmd>`
  with `stats` (counts only, safe to paste anywhere), `export events|submissions` (JSON lines, names included) or
  `forget "<nome>" "<empresa>"` (deletes a lead and everything about them: an LGPD request or a test row; prints counts).
- **Reading who opened the link.** `npm run leads -- --ssh` prints one row per lead (first and last open, opens, previews, began, sent;
  the ones to call, who opened and did not send, come first; a link only previewed means it arrived and nobody opened it).
  nginx's access log carries the full request line, query string included, so `GET /processos?nome=` is a second record: on stdout
  (`docker logs`, lost when the container is recreated) and in monthly files `access-YYYY-MM.log` under `/storage/amiticia-site/access-log`
  on the host (kept 13 months by infra's cron). `scripts/backfill-processos-opens.mjs` turns log lines into `opened` events with
  `origin` `access_log` and their class: without `--write` it prints counts only (no names), with `--write --db <file>` it records them,
  never twice (the id is the line's hash). It runs in the api's image:
  ```bash
  sudo cat /storage/amiticia-site/access-log/access-*.log | sudo docker run --rm -i --pull never --user 1000 \
    -v /opt/amiticia/amiticia-site:/repo:ro -v /storage/amiticia-site/processos:/data --entrypoint node amiticia-site-api:local \
    --disable-warning=ExperimentalWarning /repo/scripts/backfill-processos-opens.mjs --db /data/leads.db   # counts only; add --write to record
  ```
- **Env** (`deploy/.env`, names in `deploy/.env.example`): `RESEND_API_KEY`, `PROCESSOS_MAIL_TO`, `PROCESSOS_MAIL_FROM`.
  Without the key the service still runs: it stores the submission and answers `502`.
- **Logs** (`docker logs amiticia-site-api-1`) carry ids and outcomes, never what the visitor typed or what the link carried.

## Testing discipline

Red → Green → Refactor. Which test proves which kind of change:

| Change | Test |
|---|---|
| Registries, WhatsApp links, analytics, meta/head builders, copy rules (pending claims), share-image size | vitest unit |
| The `/processos` receiver (`api/`): validation, honeypot, rate limit, duplicate guard, the mail call (mocked), the 200/400/429/502 answers over a real HTTP server; the event route, its classes and its once-per-24-h notification; leads.db (migrations, spill and import, export, forget) and the CLI; the Traefik rule for `/api/` | vitest `api/*.test.ts` (project `api`) and `src/site/deploy-routing.test.ts` |
| The scripts over what the receiver keeps (`npm run leads`, the backfill) | vitest `scripts/*.test.ts` (project `api`) |
| Component behaviour (clicks tracked, tabs, chat final frame, reduced motion) | vitest + Testing Library |
| Prerendered HTML, routing, nginx headers and redirects per domain, hydration, mobile overflow, CTA visibility, root redirect, axe | Playwright against the Docker image (`npm run e2e`): browsers reach `amiticia.com.br`/`amiticia.cc` through Chromium `--host-resolver-rules` (`playwright.config.ts`), `request` calls send an explicit `Host` header (`getAs` in `e2e/fixtures.ts`); `e2e/domains.spec.ts` proves both reach the right host; `e2e/processos-eventos.spec.ts` runs the real receiver (`api/main.ts`, no Resend key, temp folder) behind the page and reads its leads.db through `api/cli.ts`; `e2e/access-log.spec.ts` reads nginx's log (stdout and the monthly file) through `E2E_CONTAINER` |
| Visual quality | build → screenshot at 360/390/768/1280/1440 → critique loop (`standards/skills/frontend-design`) |

A PR that changes what a visitor sees carries `npm run shots` images of the changed screens, pushed to an orphan branch `evidence/pr-<N>` and embedded in the PR body or a comment through `raw.githubusercontent.com` links.

**Pre-commit stack** (husky): `pre-commit` runs `typecheck`, `lint`, `test`; `commit-msg` runs
commitlint (Conventional Commits); `pre-push` runs `npm run e2e`. Never `--no-verify`.

## Conformance and dispatch

> **Conformance:** `qgat` -- n/a (TODO-RATIFY): static marketing SPA with no business logic to ratchet; unit tests run in pre-commit and Playwright E2E against the real Docker image in pre-push.
>
> **Conformance:** `srev` -- n/a (TODO-RATIFY): no backend, no secrets and no customer data in the bundle; the public-repo leak risk (people and client names in the working docs) is handled by keeping `HANDOFF.md`, `brief.md` and `copy-br.md` in `.git/info/exclude`.
>
> **Conformance:** `disp` -- n/a (TODO-RATIFY): npm outlier without the pnpm dispatch script; the coordinator dispatches by hand (below).

**Manual dispatch** (same contract as `standards.md#worktree-dispatch`): write
`.claude/plans/<slug>.md`, then `git worktree add .claude/worktrees/<slug> -b agent/<slug> <base>`,
copy the plan to `<worktree>/.claude/PLAN.md`, run `npm ci` there, and give each parallel worker its
own `E2E_PORT`. There is no database to allocate.

## Behavioral probes

| Probe | Tool | Allowed target |
|---|---|---|
| Each Brazilian page (`amiticia.com.br`) renders from prerendered HTML, hydrates with no console errors, and every WhatsApp button carries its page's message | Playwright (`npm run e2e`, unattended) | the local Docker image |
| `amiticia.cc/` redirects by browser language, the cross-domain redirects hold and `/k` still renders | Playwright (`npm run e2e`, unattended) | the local Docker image |
| The pages look right on a real phone and the WhatsApp buttons open the pre-filled chat | a person on a phone (attended) | the preview tunnel URL |
| The WhatsApp link preview shows the page's image and title | attended: paste the link in a WhatsApp chat (third party) | the preview tunnel URL |

Run them at the merge/release boundary, not in the commit gate. ⚠️ Probe `amiticia.cc` and `amiticia.com.br` read-only
(GET the market pages): it also fronts co-hosted paths owned by other repos (see below).

## Deployment

- **Production.** Push to `main` → GitHub Actions builds `ghcr.io/amiticia-autosys/amiticia-site`
  (`:latest` and `:sha-<short>`) → SSH deploy: `git pull --ff-only` in
  `/opt/amiticia/amiticia-site`, then `docker compose pull && up -d` from its `deploy/`
  (`standards/deployment.md`). The compose has `pull_policy: always`: **any push to `main` ships.**
  The image name is written in both the workflow and the compose file: change them together.
  Builds from before the 2026-10-13 rename stay at `ghcr.io/eusoubrasileiro/amitic-ai-core`, for
  rollback only.
- **API container** (`ssh oracle`; images are built on the host, so every compose command takes `--pull never`):
  ```bash
  # once: where the receiver keeps leads.db, owned by the image's `node` user (uid 1000)
  sudo install -d -o 1000 -g 1000 -m 750 /storage/amiticia-site/processos
  # once: nginx's monthly access-log files, owned by the site image's `nginx` user (uid 101)
  sudo install -d -o 101 -g 101 -m 750 /storage/amiticia-site/access-log
  # once: the Resend key, copied from Saiu no DOU's env without printing it (a leading echo, because the file may lack a final newline)
  sudo sh -c "{ echo; grep '^RESEND_API_KEY=' /opt/amiticia/dou-busca/deploy/.env; } >> /opt/amiticia/amiticia-site/deploy/.env"
  # every deploy of api/: build it and start it; the site container is left alone
  cd /opt/amiticia/amiticia-site && sudo git pull --ff-only
  cd deploy && sudo docker compose up -d --build --pull never api
  # check: 200 with "db":"ok", then a 400 that mails nothing
  curl -s https://amiticia.com.br/api/health
  curl -s -X POST https://amiticia.com.br/api/processos -H 'content-type: application/json' -d '{"nome":"x"}'
  ```
  Rollback: `sudo docker compose stop api` (the page falls back to WhatsApp). A site image change still ships the old way
  (build on the host, tag `latest`, `up -d --pull never`).
- **Traefik** (`deploy/docker-compose.yaml`): the `amiticia` and `amiticia-redirect` routers carry both
  domains (and `www`); the BasicAuth `amiticia-k` router stays on `amiticia.cc` only. DNS and the
  Cloudflare rules for `.com.br` are switched by hand after a deploy.
- **Caching** (`nginx.conf`): HTML is never cached, because it names the hashed bundles. Other
  files from `public/` are cached for an hour, and `/assets/` is immutable for a year.
- **Manual deploy** (escape hatch):
  ```bash
  ssh hostinger
  cd /opt/amiticia/amiticia-site && git pull --ff-only
  cd deploy && docker compose pull && docker compose up -d
  ```
- **Rollback**: pin `image:` to `:sha-<short>` in `deploy/docker-compose.yaml`, then
  `docker compose up -d`. Commit the pin, or the next deploy undoes it.
- **`/k` BasicAuth** comes from `deploy/.env` on the VPS (`AMITICIA_K_BASICAUTH`, chmod 600), never
  from git: this repo is **public**. Regenerate with
  `htpasswd -nbB andre '<password>' | sed -e 's/\$/\$\$/g'`.
- Required GitHub secrets: `SSH_HOST` (Hostinger IP), `SSH_USER` (`root`), `SSH_KEY` (deploy key).
  `GITHUB_TOKEN` handles the ghcr.io push.

### Preview stack (phones see a branch before it merges)

The preview stack is a throwaway copy of the site for phones, started on demand. It runs on the
second app host (`ssh oracle`, arm64; set `PREVIEW_HOST` to use another), isolated from production:

- **Where:** compose project `amiticia-site-preview` in `/opt/amiticia/amiticia-site-preview`, a
  checkout of this repo at the branch being previewed. Its files are in `deploy/preview/`.
- **Isolation:** no Traefik labels, no `network_public`, no published ports, no DNS.
- **URL:** a Cloudflare quick tunnel gives a random `https://*.trycloudflare.com` address. Anyone
  holding it can open the site; it is unguessable but not a secret.
- **Indexing:** every page is noindex (meta tag and `X-Robots-Tag`), `robots.txt` disallows all,
  and `/k` answers 404.
- **One host, both markets:** `/` is the Brazilian home (no language redirect), `/wahub` is
  Brazilian, `/processos` is Brazilian (the form page), `/it…` is Italian and served locally (no cross-domain redirect), `/br/x` → 301 to the clean
  path on the same host, the retired `/patricia` → 301 `/` and `/it/patricia` → 301 `/it`.

To bring it up:

1. Commit on the branch to preview. No GitHub push is needed: both scripts call
   `scripts/preview-sync.sh`, which ships that branch to the host's checkout as a git bundle over ssh.
2. Run `scripts/preview-deploy.sh`. It builds the image on the host with noindex (arm64, so no
   local build and no emulation) and starts `web`. Rerun it after each commit.
3. Run `scripts/preview-tunnel.sh`. It starts the tunnel if needed and prints its current URL.

The URL changes whenever the tunnel container restarts, including after a host reboot: rerun
`scripts/preview-tunnel.sh` to read the new one. Nothing needs a rebuild, because
`nginx.preview.conf` rewrites both baked origins (`https://amiticia.cc` and `https://amiticia.com.br`)
in HTML to the requested host, so canonical, og URLs and the language-switcher links follow the
current tunnel.

Tear down with
`ssh oracle 'cd /opt/amiticia/amiticia-site-preview/deploy/preview && docker compose down'`.

### Gotchas

- **Renamed 2026-10-13** from `eusoubrasileiro/amitic-ai-core` to `AmiticIA-AutoSys/amiticia-site`.
  GitHub redirects the old URL; creating any repo at the old name would break that redirect.
- **Public repo, free CI.** Public repos run Actions for free; private ones draw on the org's
  limited minutes. Make this repo private and the deploy pipeline starts costing.
- **`vite.config.ts` `preview.allowedHosts`** only matters for `npm run preview`; production is nginx.
- **Never commit** `mcp-logs.txt`, `wa-logs.txt`, or the working docs listed in `.git/info/exclude`.

## Co-hospedagem em amiticia.cc (por path, via Traefik)

Este SPA responde à raiz de `amiticia.cc` (Itália) e a todo o `amiticia.com.br` (Brasil). Outros projetos podem co-hospedar em **paths** do mesmo
domínio usando **containers próprios** com label Traefik `PathPrefix(/<slug>)` de prioridade maior.
**NÃO incluir esses projetos neste repo**: eles têm compose/CI/CD próprios.

| Path | Projeto / container | Fonte |
|---|---|---|
| `/pibconfins` | Tesouraria PIB Confins (dashboard financeiro da igreja) | `side-projects/pibconfins-site/` |
| `/api/` | receptor do formulário `/processos` (container `api`, deste repo; prioridade 200) | `api/` |

Rotas deste SPA em `amiticia.cc`: `/` (redirect), `/k`, `/it/*` (no futuro `/en/*`), e `/br/*`, `/wahub`, `/processos`, `/patricia` (301 para `.com.br`), `/it/patricia` (301 para `/it`). Em `amiticia.com.br`: `/`, `/wahub`, `/processos`; `/patricia` é 301 para `/`. Ao adicionar uma nova rota,
confirmar antes que o path não conflita com nenhum co-hospedado.

## Parent Context

This repo is part of the AmiticIA monorepo at `~/Projects/amiticia/repositories/`. See the root
`CLAUDE.md` there for cross-project conventions. This site is an outlier: it uses npm and is not
part of any pnpm workspace.
