# LaunchLatam — architecture and operations (as of 2026-11-30)

This is a factual map of what exists today. It is not a roadmap. Verified live on 2026-11-30 (America/La_Paz).

## What LaunchLatam is today

A static marketing + content site, a free scanner (browser-side repo scan + a serverless URL scan),
and hosted checkout links. The paid service (Fix Pack, Launch, maintenance) is delivered by people/agents
working on the customer's repository via GitHub pull requests. There is no own backend, database or user accounts.

```
visitor ──HTTPS──> GitHub Pages (gh-pages branch, static HTML/CSS/JS, ES / PT / EN)
   │                 └─ site/assets/scan.js
   │                       ├─ repo mode ──> api.github.com + raw.githubusercontent.com (public repos only, runs in the browser)
   │                       └─ URL mode ───> Cloudflare Worker /scan (passive, consent=1, Origin-locked, rate-limited)
   ├─ analytics ──> GoatCounter (cookieless page views + custom events)
   └─ "Comprar" ──> whop.com/checkout/plan_* (payment, receipt, customer record, newsletter opt-in)
```

## Components

| Component | Where | Notes |
|---|---|---|
| Site generator | `build.py`, `content.py` | Python 3.12+, writes everything into `site/` (31 sitemap URLs on 2026-11-30). |
| Hosting | GitHub Pages, branch `gh-pages` | Served at `https://rodrix91.github.io/launchlatam/`, HTTPS enforced. Published by `./deploy.sh` (force-push of `site/`). |
| Repo scanner | `site/assets/scan.js` | Client-side only; no secrets; GitHub unauthenticated API (60 requests/hour per visitor IP). |
| URL scanner | `worker/` (Cloudflare Worker `launchlatam-urlscan`) | Free plan. SSRF guard, DoH private-IP check, 10 scans/IP and 6/domain per 10 min (in-memory Durable Object), no storage, no logs. |
| Checkout | Whop (7 plans, IDs in `W` in build.py) | Fix Pack USD 29, Launch 149/299/499, maintenance 29/79 per month, free newsletter. Checkout asks for the app/repo URL. |
| Post-purchase page | `site/gracias/` | Tells the buyer the team writes within 24 business hours from the contact mailbox to request read access to the repo. |
| Analytics | GoatCounter (`GOATCOUNTER` in build.py) | No cookies. CSP allows only `gc.zgo.at` and `*.goatcounter.com`. |
| CI | `.github/workflows/quality.yml` | Offline gates on push/PR to `main` (see `docs/QUALITY.md`). Does not deploy. |

## Data: what is stored where

- This repo / the site: no customer data, no database.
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

- Site: `./deploy.sh` (needs push rights to this repo). Rollback: `git revert` on `main`, then `./deploy.sh`.
- Worker: `cd worker && npx wrangler deploy` with `CLOUDFLARE_ACCOUNT_ID` set (no account ID is committed).

## Known gaps (2026-11-30)

- Root `robots.txt` at `https://rodrix91.github.io/robots.txt` is 404, so Lighthouse SEO is 92. Fixed only by a custom domain or a user-site repo.
- No custom domain; the Worker lives on `workers.dev`.
- No automatic sale notification (no Whop webhook endpoint); order intake depends on someone checking Whop.
- `main` has no branch protection; CI runs but does not block direct pushes.
- `worker/test/worker.test.mjs` expects `https://xn--tienda-n3a.com/` to be rejected. It passes on Node 22 (CI) but fails on Node 24, whose URL parser accepts that label. Pin Node 22 locally or adjust the test after review.
