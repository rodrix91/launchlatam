# LaunchLatam API (platform v1)

Cloudflare Worker + D1 (SQLite), free plan. Live: `https://launchlatam-api.rodrixlabs-launchlatam-cloudflare.workers.dev`

| Endpoint | Auth | What |
|---|---|---|
| `GET /health` | public | liveness + D1 check |
| `GET /config` | public (CORS: site) | feature flags for the front end (`lead_form`, `order_intake`, `turnstile_sitekey`) |
| `GET /catalog` | public (CORS: site) | active services, USD prices, Whop checkout links (seeded from `build.py`) |
| `POST /lead` | site Origin only | post-scan email report request. **Off** until `FEATURE_LEADS=1` (API and site build) |
| `POST /order-intake` | site Origin only | post-purchase intake. **Off** until `FEATURE_ORDER_INTAKE=1` (API and site build) |
| `/admin/*` | `Authorization: Bearer $ADMIN_TOKEN` | orders, leads, services, events, stats (use `ops/admin.py`) |

Abuse controls on public POSTs: exact-Origin check + CORS allow-list, JSON only, 8 KB body cap, honeypot field `website`,
consent required, Workers Rate Limiting (5/min per IP; key never stored), optional Turnstile (`TURNSTILE_SECRET`).
Admin: 60/min, SHA-256 constant-time token compare, no CORS. Responses carry `nosniff`, `X-Frame-Options: DENY`, HSTS, `Cache-Control: no-store`.

Privacy: observability/logs are **off**; the `events` table stores only types and internal ids. Real customer data
is blocked until the privacy update is approved: public forms are flag-gated and `POST /admin/orders` only accepts
`test: true` rows while `STORE_CUSTOMER_DATA="0"`.

## Schema
`migrations/0001_init.sql` (services, orders, leads, events) and `0002_services_seed.sql` (current catalog; `tests/test_api_catalog.py` fails if it drifts from `build.py`).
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
