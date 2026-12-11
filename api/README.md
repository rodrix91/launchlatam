# LaunchLatam API (platform v1)

Cloudflare Worker + D1 (SQLite), free plan. Live: `https://launchlatam-api.rodrixlabs-launchlatam-cloudflare.workers.dev`

| Endpoint | Auth | What |
|---|---|---|
| `GET /health` | public | liveness + D1 check |
| `GET /config` | public (CORS: site) | feature flags for the front end (`lead_form`, `order_intake`, `turnstile_sitekey`) |
| `GET /catalog` | public (CORS: site) | active services, USD prices, Whop checkout links (seeded from `build.py`) |
| `POST /lead` | site Origin only | post-scan email report request. **On** since 2026-11-30 (`FEATURE_LEADS`) |
| `POST /order-intake` | site Origin only | post-purchase intake. **On** since 2026-11-30 (`FEATURE_ORDER_INTAKE`) |
| `/admin/*` | `Authorization: Bearer $ADMIN_TOKEN` | orders, leads, services, events, stats (use `ops/admin.py`) |
| `GET /dashboard` (+ `/dashboard.js`) | public shell, **no data** | private executive dashboard UI (noindex, strict CSP). Paste the admin token; it stays in that tab's sessionStorage |
| `GET /admin/dashboard?days=7\|30\|90\|365` | bearer | all dashboard data: overview, revenue (D1 orders + scoreboard; Whop live = not connected), leads by score, orders, GoatCounter traffic (if `GC_TOKEN`), KPI snapshots, health, D1 usage vs free limits, automations, audit log, rule-based next actions |
| `GET /admin/export?kind=leads\|orders\|health\|events\|kpis` | bearer | CSV export (formula-injection safe) |
| `POST /admin/kpis` | bearer | upsert KPI snapshots `{items:[{day,kpi,value_7d,goal_7d,total}]}` (`ops/push_kpis.py` pushes `scoreboard.csv`) |
| `POST /admin/health-run` | bearer | run the health check now (same as the cron) |
| cron `0 */6 * * *` | — | health check: 7 site URLs (incl. /planes/, /confianza/, sitemap), 6 Whop checkouts, the Whop store and D1; rows in `health_checks` (pruned after 30 days) + `health.run` event |

## Lead score (0–100, deterministic, `src/engine.js` `leadScore`)
need = (100 − scan score) × 0.35 (5 if no scan) · stack fit lovable/bolt/supabase 20, cursor/replit/v0 15, other 5 ·
intent launch 25, fix 20, maintenance 15, unsure 5 · source `lp-`/`sample-`/`plan-` 15, `scan` 10, `blog-`/`dir-` 8 · app/repo given 5.
Stack is taken from the form (plan quiz) or inferred from the target host (lovable.app, bolt.new, replit.app, v0). Stored in `leads.lead_score`.

## Degradation and backups
- A D1 failure/quota on `POST /lead` answers `503 temporarily_unavailable` (the form shows the mail fallback); the cron swallows D1 errors; each dashboard query fails independently (listed in `errors`).
- Backups: D1 Time Travel (included on the free plan, point-in-time restore of the last 7 days): `wr.sh d1 time-travel info launchlatam-db` / `restore`. Manual snapshot: `wr.sh d1 export launchlatam-db --remote --output backup.sql` (keep it out of the repo: it holds personal data).

Abuse controls on public POSTs: exact-Origin check + CORS allow-list, JSON only, 8 KB body cap, honeypot field `website`,
consent required, Workers Rate Limiting (5/min per IP; key never stored), optional Turnstile (`TURNSTILE_SECRET`).
Admin: 60/min, SHA-256 constant-time token compare, no CORS. Responses carry `nosniff`, `X-Frame-Options: DENY`, HSTS, `Cache-Control: no-store`.

Privacy: observability/logs are **off**; the `events` table stores only types and internal ids. Storage of customer
data is covered by the privacy policy published 2026-11-30 (Cloudflare D1 listed as provider). Flags stay as kill switches.

## Schema
`migrations/0001_init.sql` (services, orders, leads, events), `0005_growth_engine.sql` (lead_score/stack/intent, health_checks, kpi_snapshots), `0006_lead_recommended_plan.sql` (nullable `leads.recommended_plan`, written only from the `PLAN_IDS` allow-list: fix, l149, l299, l499, m29, m79; anything else is NULL) and `0002_services_seed.sql` (current catalog; `tests/test_api_catalog.py` fails if it drifts from `build.py`).
Order statuses: `new → contacted → access_granted → in_progress → delivered → closed` (+ `refunded`, `cancelled`).

## Develop / test
```bash
cd api && npm test                       # offline, Node >= 22.13 (node:sqlite stands in for D1)
npx wrangler dev --local --var FEATURE_ORDER_INTAKE:1 --var FEATURE_LEADS:1 --var ADMIN_TOKEN:<40+ chars>
API_PROXY=http://127.0.0.1:8787 node ../tools/qa_platform.js local-on   # browser E2E against local workerd + local D1
```

## Deploy (from the ops box)
The LaunchLatam Cloudflare session lives outside the repo. Use the wrapper that pins the right account:
```bash
/workspace/quiposa/tools/wr.sh d1 migrations apply launchlatam-db --remote   # schema changes
cd api && /workspace/quiposa/tools/wr.sh deploy
printf %s "$TOKEN" | /workspace/quiposa/tools/wr.sh secret put ADMIN_TOKEN    # rotate admin token
```
Never deploy with the `CLOUDFLARE_API_TOKEN` from the box environment: it belongs to a different Cloudflare account.
Rollback: `/workspace/quiposa/tools/wr.sh rollback` (previous version) or `git revert` + deploy.
