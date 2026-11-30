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

## Until the privacy update is approved
- Public forms are off at two levels: the API (`FEATURE_ORDER_INTAKE=0`, `FEATURE_LEADS=0` in `api/wrangler.toml`) and the site build
  (same names in `build.py`). With the build flags off no page contacts the API; `/pedido/` shows the next steps and the email fallback.
- Do **not** store real buyer data in D1: `add-order` without `--test` returns `customer_data_disabled` (`STORE_CUSTOMER_DATA=0`).
  Real orders keep being handled from Whop + email, as before.
- QA rows: `--test` and an `@example.com` email; delete them afterwards (`delete ord_xxx --yes`).

## Data-subject requests
Access/deletion: `show` the row, then `delete <id> --yes`. The `events` table holds no personal data.

## QA before deploys
`python3 tools/check_site.py`, `python3 -m unittest discover -s tests`, `(cd api && npm test)`, `(cd worker && npm test)` on Node 22,
`node tools/qa_platform.js local` (and `live` after deploying).
