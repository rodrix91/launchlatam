# Sample report source (T-132)

The collapsible «example report» on `/escaneo/`, the PT and EN home scan
entries, and the six Lovable / RLS landing pages is generated in `build.py`
(`sample_block`) from a **real** repo scan, not invented findings.

- **When:** 2026-12-04 (America/La_Paz).
- **How:** the same scanner and the same test repo as `tools/scantest.js`.
- **Repo (do not publish this name on the site):** `david210690/lovable-supabase-mvp-starter`.
- **Result:** launch score **82/100**, 13 files checked.
- **Findings used (all severity medium), with official `scan.js` copy:**
  1. `hdr` — no Content-Security-Policy headers configured in the repo.
  2. `pay0` — no payment system detected.
  3. `leg` — no privacy or terms page found.
- **Not used:** there were no critical/high findings and no evidence fields
  (keys, paths or URLs) on these three items. The published block therefore
  contains no repo name, no file paths, no URLs and no key material. The
  generic hosting filenames in the `hdr` fix text (`vercel.json`,
  `netlify.toml`, `_headers`) come from the official `FX.hdr` string in
  `scan.js`, not from the test repo.
- **Attribution:** Fix Pack CTA uses the existing plan
  `https://whop.com/checkout/plan_piOLtMVL76dAx?ref=sample-<page>`.
- **Events:** `sample_open`, `scan_form_focus` (once per page load),
  `cta_click/sample-<page>`. The `sample-` prefix is accepted by the REF
  regex in `scan.js` and treated like `blog-` / `lp-` / `dir-` in
  `gc_kpis.py` and `scoreboard.py`.
