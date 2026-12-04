# LaunchLatam security and cache headers

Headers are declared in `site/_headers` (Cloudflare Pages `_headers` format) and
are extended, not replaced, when this file changes. The generator does not
overwrite that file. Verified against the live site with `curl -I` after each
deploy that touches them.

The HTML `<meta http-equiv="Content-Security-Policy">` emitted by `build.py`
stays in place (T-117) and is the policy the browser *enforces* today. The
header below is Report-Only only: it never blocks, it only reports.

## Site-wide (`/*`)

| Header | Value | Notes |
|---|---|---|
| `X-Content-Type-Options` | `nosniff` | pre-existing |
| `Referrer-Policy` | `strict-origin-when-cross-origin` | pre-existing; also a matching `<meta name="referrer">` |
| `X-Frame-Options` | `DENY` | pre-existing |
| `Permissions-Policy` | `camera=(), microphone=(), geolocation=(), payment=()` | pre-existing |
| `Strict-Transport-Security` | `max-age=31536000; includeSubDomains` | added 2026-12-04. No `preload`. |
| `Content-Security-Policy-Report-Only` | see below | added 2026-12-04. Not enforcing. |
| `Cache-Control` | *(not set on `/*`)* | Do not set Cache-Control on `/*`: Pages concatenates matching rules, so a site-wide `max-age=0` would be prepended to the font/hashed-asset rules. HTML therefore keeps the Pages default (no long cache). |

## Cache overrides

| Path | `Cache-Control` |
|---|---|
| `/fonts/*` (`.woff2`) | `public, max-age=31536000, immutable` |
| `/assets/site-*.css` | `public, max-age=31536000, immutable` (content-hashed in `build.py`) |
| `/assets/scan-*.js` | `public, max-age=31536000, immutable` (covers `scan-<hash>.js` and `scan-lazy-<hash>.js`) |

`build.py` copies `site.css`, `scan.js` and `scan-lazy.js` to
`<name>-<sha256-10>.{css,js}` and points every page at the hashed file. The
unhashed originals stay in `site/assets/` for `node --check` and local tools;
they are not linked from HTML.

## Content-Security-Policy-Report-Only (final)

```
default-src 'self';
script-src 'self' https://gc.zgo.at;
style-src 'self' 'unsafe-inline';
img-src 'self' data: https://*.goatcounter.com;
font-src 'self' data:;
connect-src 'self' https://api.github.com https://raw.githubusercontent.com https://*.goatcounter.com https://launchlatam-urlscan.rodrixlabs-launchlatam-cloudflare.workers.dev https://launchlatam-api.rodrixlabs-launchlatam-cloudflare.workers.dev;
frame-ancestors 'none';
base-uri 'self';
form-action 'self' https://launchlatam-urlscan.rodrixlabs-launchlatam-cloudflare.workers.dev https://launchlatam-api.rodrixlabs-launchlatam-cloudflare.workers.dev;
object-src 'none'
```

Why each addition over the strict starter policy (`script-src 'self'`,
`connect-src 'self'`, `form-action 'self'`, no `object-src`):

- **GoatCounter:** `count.js` is loaded from `https://gc.zgo.at`; the `/count`
  endpoint (and the image-beacon fallback) is `https://launchlatam.goatcounter.com`.
- **Repo scan:** `scan.js` uses `fetch` against `api.github.com` and
  `raw.githubusercontent.com` in the visitor's browser.
- **URL scan Worker** (`launchlatam-urlscan`) and **API Worker**
  (`launchlatam-api`): listed in both `connect-src` (XHR/fetch) and
  `form-action` (in case a form ever posts there). The URL scanner itself uses
  `fetch`, not a native form POST.
- **JSON-LD** (`script type="application/ld+json"`): not executed as
  JavaScript, so it does not need `'unsafe-inline'` or a hash in `script-src`.
  Confirmed with Playwright on the live pages (`securitypolicyviolation` and
  the console). There are no other inline scripts; the `'sha256-PLACEHOLDER'`
  token is stripped at build time.
- **Whop checkout links:** top-level navigations. They do not need
  `connect-src`.
- **Search Console** `google-site-verification` metas: not a network request;
  CSP does not apply.
- **`font-src data:`:** allowed so a future data-URI font would not report;
  today's fonts are same-origin `.woff2`.
- **`object-src 'none'`:** already required by the enforcing meta CSP
  (`tools/check_site.py`). Kept in the Report-Only header so the two policies
  do not diverge on that point.

The enforcing meta CSP already includes `connect-src 'self'` plus GitHub,
GoatCounter and, on pages that need them, the Worker origins. The header
policy is a single site-wide list (always includes both Workers) so Report-Only
does not fire on `/escaneo/` or on form pages. It does not loosen the
enforcing meta: when both apply, the browser intersects them, and the meta
remains the tighter of the two on pages that do not call a Worker.

## What is still needed before switching the header to enforce

Do **not** turn on an enforcing `Content-Security-Policy` header until all of
this is done:

1. A stretch of live Report-Only with **zero** `securitypolicyviolation` events
   on the real traffic mix (home ES/PT/EN, `/escaneo/`, landings, articles,
   repo scan, URL scan, sample-report events, lead/intake forms if they are
   turned on). The Playwright pass after this change covers those routes once;
   it is not a substitute for watching production reports.
2. Decide what to do with the **duplicate meta CSP**. Leaving both as enforce
   would AND the two policies. Either remove the meta once the header is
   trusted, or keep a single source of truth (preferably the header, which can
   also set `frame-ancestors`).
3. Add a `report-uri` / `report-to` endpoint if you want violations after
   enforce (Report-Only without a report endpoint only shows in the browser).
4. Re-check `form-action`: the meta still has only `'self'`. If a form ever
   POSTs to a Worker, the meta would already block it; align the two before
   enforce, or keep using `fetch`.
5. Re-run the live Playwright pass and Lighthouse after the switch.

`upgrade-insecure-requests` is already in the enforcing meta and is not
repeated in the Report-Only header (it has no reporting value).
