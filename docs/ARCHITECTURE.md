# LaunchLatam — architecture and operations (as of 2026-11-30, platform v1)

This is a factual map of what exists today. It is not a roadmap. Verified live on 2026-11-30 (America/La_Paz).

## What LaunchLatam is today

A static marketing + content site, a free scanner (browser-side repo scan + a serverless URL scan),
hosted checkout links, and (since 2026-11-30) an own API + database (`api/`, Cloudflare Worker + D1) for the
service catalog, post-purchase order intake, post-scan lead capture and agent order management. The paid service
is delivered by agents working on the customer's repository via GitHub pull requests. There are no user accounts.

```
visitor ──HTTPS──> Cloudflare Pages `launchlatam` (https://launchlatam.pages.dev, static HTML/CSS/JS, ES / PT / EN)
   (old https://rodrix91.github.io/launchlatam/* = GitHub Pages redirect stubs → same path on pages.dev)
   │                 └─ site/assets/scan.js
   │                       ├─ repo mode ──> api.github.com + raw.githubusercontent.com (public repos only, runs in the browser)
   │                       └─ URL mode ───> Cloudflare Worker /scan (passive, consent=1, Origin-locked, rate-limited)
   ├─ analytics ──> GoatCounter (cookieless page views + custom events)
   ├─ "Comprar" ──> whop.com/checkout/plan_* (payment, receipt, customer record, newsletter opt-in)
   └─ forms.js ──> Cloudflare Worker launchlatam-api (/config, /catalog, /order-intake, /lead) ──> D1 launchlatam-db
                         ▲
agents ── ops/admin.py ──┘ (/admin/*, bearer token)
```

## Components

| Component | Where | Notes |
|---|---|---|
| Site generator | `build.py`, `content.py` | Python 3.12+, writes everything into `site/` (31 sitemap URLs on 2026-11-30). |
| Hosting | Cloudflare Pages project `launchlatam` (free plan, account 1355203c…), direct upload | Served at `https://launchlatam.pages.dev/` from the root, HTTPS + HSTS (`max-age=31536000; includeSubDomains`, no preload) and the other security / cache headers in `site/_headers` (CSP is Report-Only; see `docs/SECURITY-HEADERS.md`). Published by `./deploy.sh` (`wrangler pages deploy site` via `tools/wr.sh`). Base URL lives only in `siteconf.py` (`BASE`, env-overridable). |
| Old URL (since 2026-11-30) | GitHub Pages, branch `gh-pages` | `https://rodrix91.github.io/launchlatam/*` now serves redirect stubs from `tools/make_redirects.py`: meta refresh 0 + `rel=canonical` to the same path on the new base, JS keeps `?query#hash` (so `?ref=` and Whop's `/pedido/?payment_id=…` survive); badges/OG/llms.txt still served there; robots points to the new sitemap; sitemap lists old URLs so crawlers see the redirects. Pushed by `./deploy.sh` (skip with `SKIP_GH=1`). |
| Repo scanner | `site/assets/scan.js` | Client-side only; no secrets; GitHub unauthenticated API (60 requests/hour per visitor IP). |
| URL scanner | `worker/` (Cloudflare Worker `launchlatam-urlscan`) | Free plan. SSRF guard, DoH private-IP check, 10 scans/IP and 6/domain per 10 min (in-memory Durable Object), no storage, no logs. |
| API + database | `api/` (Worker `launchlatam-api`, D1 `launchlatam-db`) | Free plan. Tables services, orders, leads, events. Public forms live since 2026-11-30 (flag-gated kill switches). See `api/README.md`. |
| Ops CLI | `ops/admin.py`, `docs/OPERATIONS.md` | Agents list/update orders and leads; stdlib only. |
| Order intake page | `/pedido/`, `/pt/pedido/`, `/en/order/` | Next steps + intake form (live since 2026-11-30). Linked from `/gracias/`; ready to be Whop's post-checkout redirect. noindex. |
| Checkout | Whop (IDs in `W` in build.py): 6 paid plans in the business «LaunchLatam» biz_YSCoOO900PaK57 since 2026-11-30 (redirect to /pedido/, required app/repo field); newsletter still on its original plan. `tools/qa_whop.js` checks them. | Fix Pack USD 29, Launch 149/299/499, maintenance 29/79 per month, free newsletter. Checkout asks for the app/repo URL. |
| Post-purchase page | `site/gracias/` | Tells the buyer the team writes within 24 business hours from the contact mailbox to request read access to the repo. |
| Analytics | GoatCounter (`GOATCOUNTER` in build.py) | No cookies. CSP allows only `gc.zgo.at` and `*.goatcounter.com`. |
| CI | `.github/workflows/quality.yml` | Offline gates on push/PR to `main` (see `docs/QUALITY.md`). Does not deploy. |

## Data: what is stored where

- This repo / the site: no customer data.
- D1 (`launchlatam-db`, Cloudflare ENAM): catalog, orders (intake form or agents), leads (post-scan opt-in), events with ids only. Covered by the privacy policy of 2026-11-30.
- Repo scan: runs in the visitor's browser; nothing is sent to LaunchLatam.
- URL scan: the target URL and fetched public files exist only in Worker memory during the request.
- Whop: buyer name, email, payment, the app/repo URL entered at checkout, newsletter sign-ups.
- GoatCounter: aggregated page views and event names (no cookies, no personal identifiers sent by the site).
- Order handling notes live in the operating team's workspace, outside this repo.

## Order flow (current, manual)

1. Buyer pays on Whop and receives Whop's receipt email.
2. The team learns of the sale by checking Whop (dashboard or API); there is no webhook into this repo.
3. The team emails the buyer to request read access to the repo as a GitHub collaborator (never passwords or `service_role` keys).
4. Fix is delivered as a pull request on the customer's repo; the customer reviews and merges.

## Deploy

- Site: `./deploy.sh` (needs the LaunchLatam Cloudflare session via `/workspace/quiposa/tools/wr.sh`, override with `WRANGLER=`, and push rights to this repo for the gh-pages stubs). Rollback: `git revert` on `main`, then `./deploy.sh`; or roll back the Pages deployment in the Cloudflare dashboard / `wrangler pages deployment list`.
- Worker: `cd worker && npx wrangler deploy` with `CLOUDFLARE_ACCOUNT_ID` set (no account ID is committed).
- API: `cd api && /workspace/quiposa/tools/wr.sh deploy` (pins the LaunchLatam account; see `api/README.md`).

## Known gaps (2026-11-30)

- Fixed 2026-11-30: SEO 92 was the robots.txt audit (root robots 404 on github.io + CSP `connect-src` without `'self'` blocked the fetch). On pages.dev robots is at the root and `connect-src` has `'self'`: Lighthouse mobile home 98/100/100/100.
- Search Console: the new property `https://launchlatam.pages.dev/` must be verified by Rodrigo (HTML tag; the current `google-site-verification` meta is on every page) and the sitemap submitted. The Change of Address tool does not apply (old site is a sub-path on github.io and uses meta refresh, not 301).
- No custom domain; the Worker lives on `workers.dev`.
- No automatic sale notification (no Whop webhook endpoint yet); the API is ready to add `/webhooks/whop` once the seller decision is made. New orders are detected with `ops/admin.py inbox` in the daily/inbox routine.
- `main` protection blocks force-pushes and deletion only; CI runs but does not block direct pushes.
- `worker/test/worker.test.mjs` expects `https://xn--tienda-n3a.com/` to be rejected. It passes on Node 22 (CI) but fails on Node 24, whose URL parser accepts that label. Pin Node 22 locally or adjust the test after review.
