# LaunchLatam

Static site for LaunchLatam — security, local payments and compliance for AI-built apps in LatAm.

- `build.py` + `content.py` generate everything in `site/` (ES at `/`, PT at `/pt/`, EN at `/en/`, blog, legal, sitemap, robots, llms.txt).
- `site/assets/scan.js` is the free scanner: runs in the browser against public GitHub repos (api.github.com + raw.githubusercontent.com). No backend, no secrets.
- `worker/`: passive "URL de la app" scan as a Cloudflare Worker (T-108), **live since 2026-11-16** at `https://launchlatam-urlscan.rodrixlabs-launchlatam-cloudflare.workers.dev` (free plan, logs off). The scanner UI uses it when `URLSCAN_WORKER` is set in build.py (default: that URL). Deployed manually with `wrangler deploy` from `worker/`; see worker/README.md.
- `api/`: LaunchLatam API v1 (Cloudflare Worker `launchlatam-api` + D1 `launchlatam-db`, free plan), **live since 2026-11-30** at `https://launchlatam-api.rodrixlabs-launchlatam-cloudflare.workers.dev`: catalog, order intake (`/pedido/`), post-scan leads and `/admin/*` for agents. Public forms stay off until the privacy update is approved. See api/README.md, docs/OPERATIONS.md and `ops/admin.py`.
- Checkout links point to Whop plans (see `W` in build.py).
- Live at **https://launchlatam.pages.dev** (Cloudflare Pages, free). Base URL: `siteconf.py` (`BASE`).
- Deploy: `./deploy.sh` (builds, checks, `wrangler pages deploy site` through `/workspace/quiposa/tools/wr.sh`, then force-pushes redirect stubs to gh-pages so old `rodrix91.github.io/launchlatam/*` links land on the same path, query and hash kept).
- Local preview: `BASE=http://localhost:8099/launchlatam OUT=/tmp/srv/launchlatam python3 build.py` then serve `/tmp/srv`.
- Tests: `tools/shots.js` (screenshots + overflow check), `tools/scantest.js` (scanner e2e), `tools/qa_share.js local|live` (T-111 shareable report + README badge; GoatCounter stubbed).
- Python 3.12+ required (f-string syntax).
- Architecture, data flows, order flow and known gaps: see `docs/ARCHITECTURE.md`. CI quality gates: see `docs/QUALITY.md`.

## Blog (ES/PT/EN)
- Posts live in `POSTS` (build.py): `lang` (es|pt|en), `slug`, `tkey`, `date`, `title`, `desc`; body HTML goes in `POST_BODIES[slug]` (content.py).
- Paths: ES `/blog/<slug>/`, PT `/pt/blog/<slug>/`, EN `/en/blog/<slug>/`. Same `tkey` = translations → hreflang (page + sitemap) is generated automatically.
- PT/EN blog indexes list native posts first, then Spanish originals without a translation (marked ES).
