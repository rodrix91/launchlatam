# LaunchLatam operations (agents)

## Daily order/lead routine
```bash
python3 ops/admin.py stats                 # counts by status + feature flags
python3 ops/admin.py orders --status new   # emails masked; add --full only when you are about to write to the buyer
python3 ops/admin.py show ord_xxx
python3 ops/admin.py set-status ord_xxx contacted --notes "Pedido de acceso enviado 30-nov"
python3 ops/admin.py leads --status new
python3 ops/admin.py events -n 30          # audit trail (ids only)
```
Token: `/workspace/quiposa/.secrets/launchlatam-api-admin-token.txt` (chmod 600) or `LAUNCHLATAM_ADMIN_TOKEN`. Never print or commit it.

Order lifecycle: `new` (intake received) → `contacted` (we asked for read access) → `access_granted` → `in_progress`
→ `delivered` (PR sent) → `closed` (merged/accepted). Use `refunded` / `cancelled` as needed. Promise on the site:
first contact within 24 business hours; Fix Pack delivered in 72 business hours.

## Forms are live (since 2026-11-30)
- Privacy update published 2026-11-30 (`CONSENT_VERSION=privacidad-2026-11-30`). Flags ON in `api/wrangler.toml`
  (`FEATURE_ORDER_INTAKE`, `FEATURE_LEADS`, `STORE_CUSTOMER_DATA`) and in `build.py` (`FEATURE_*`).
- Kill switch: set the API flags to "0" and `/workspace/quiposa/tools/wr.sh deploy` (forms then answer 503 and the pages
  keep the email fallback); rebuild the site with `FEATURE_LEADS=0 FEATURE_ORDER_INTAKE=0` to stop loading forms.js.
- Anti-abuse: Origin lock + CORS, honeypot, consent, 5 requests/min per IP. Turnstile is supported by the API but NOT enabled:
  its widget runs a Cloudflare challenge script in the visitor's browser, which the published privacy text does not cover.
- QA rows: `--test` / `qa+*@example.com` and `TEST-*` order ids; delete them afterwards (`delete <id> --yes`).

## New-order detection (no paid tools)
`python3 ops/admin.py inbox` prints new orders/leads (status `new`) or `NADA NUEVO`. Run it in the inbox/daily routine;
anything listed must get a first email within 24 business hours, then `set-status <id> contacted`.

## Data-subject requests
Access/deletion: `show` the row, then `delete <id> --yes`. The `events` table holds no personal data.

## QA before deploys
`python3 tools/check_site.py`, `python3 -m unittest discover -s tests`, `(cd api && npm test)`, `(cd worker && npm test)` on Node 22,
`node tools/qa_platform.js local` (and `live-on` after deploying; it writes TEST rows, delete them).
After deploying: `node tools/qa_launch.js live`, `qa_blog.js live`, `qa_share.js live`, `qa_whop.js`, `qa_redirects.js`.
All QA scripts take the base from `BASE` (default `https://launchlatam.pages.dev`); `qa_redirects.js` also reads `OLD_BASE`.

## Hosting and deploy (since 2026-11-30)
- Site: Cloudflare Pages project `launchlatam` → **https://launchlatam.pages.dev/** (free plan, LaunchLatam account).
  `./deploy.sh` = build + `tools/check_site.py` + `wrangler pages deploy site` (through `/workspace/quiposa/tools/wr.sh`)
  + redirect stubs to `gh-pages`. `SKIP_GH=1 ./deploy.sh` publishes only Pages.
- Base URL: only in `siteconf.py` (`BASE`, `OLD_BASE`, `PAGES_PROJECT`; all env-overridable). Article bodies in
  `content.py` use the `@BASE@` placeholder. A custom domain later = change `BASE`, add the origin to both Workers'
  `ALLOWED_ORIGINS`, redeploy.
- Old URL `https://rodrix91.github.io/launchlatam/*`: stubs (meta refresh + canonical + JS keeping ?query#hash). Keep them
  at least 12 months. Whop's post-purchase redirect must be moved to `https://launchlatam.pages.dev/pedido/`.
- Worker origins: API and URL-scan Worker accept `https://launchlatam.pages.dev` and, during the transition,
  `https://rodrix91.github.io`. Remove the old one once Whop and published links point to the new domain.
- GoatCounter has no host filter; `tools/gc_kpis.py` folds old `/launchlatam/...` paths into the new root paths.
- Pages rollback: Cloudflare dashboard → Pages → launchlatam → Deployments, or redeploy an older commit.


## Growth engine (2026-12-10)
- Private dashboard: https://launchlatam-api.rodrixlabs-launchlatam-cloudflare.workers.dev/dashboard — paste the admin token
  (file: `/workspace/quiposa/ops/secrets/launchlatam-admin-token.txt`, a link to `/workspace/quiposa/.secrets/launchlatam-api-admin-token.txt`, chmod 600; never print it).
- KPIs into the dashboard: `python3 ops/push_kpis.py` after each scoreboard update (idempotent).
- Health: cron every 6 h; manual run `ops/admin.py`-style `POST /admin/health-run`. Failures appear in "Próximas acciones".
- Live traffic needs the Worker secret `GC_TOKEN` (GoatCounter API token, set 2026-12-10). Rotate: `tr -d '\n' < token | wr.sh secret put GC_TOKEN` from `api/`.
- Rollback: site `wr.sh pages deployment list --project-name launchlatam` then re-promote the previous deployment in the dashboard, or `git revert` + `./deploy.sh`; API `cd api && wr.sh rollback`. D1: Time Travel restore (7 days).
