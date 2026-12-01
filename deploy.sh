#!/usr/bin/env bash
# Build the site and publish it:
#   1. site/ -> Cloudflare Pages project $PAGES_PROJECT (served at $BASE, root path), via wrangler.
#   2. redirect stubs -> gh-pages branch (old GitHub Pages URL), so published links keep working.
# BASE / OLD_BASE / PAGES_PROJECT come from siteconf.py (override via env).
# WRANGLER must run against the LaunchLatam Cloudflare account (default: the ops wrapper).
# SKIP_GH=1 skips step 2.
set -euo pipefail
cd "$(dirname "$0")"
WRANGLER=${WRANGLER:-/workspace/quiposa/tools/wr.sh}
PROJECT=$(python3 -c 'from siteconf import PAGES_PROJECT; print(PAGES_PROJECT)')
python3 build.py
python3 tools/check_site.py
"$WRANGLER" pages deploy site --project-name "$PROJECT" --branch main --commit-dirty=true \
  --commit-message "deploy $(git rev-parse --short HEAD 2>/dev/null || echo local) $(date -u +%FT%TZ)"
if [ "${SKIP_GH:-0}" != "1" ]; then
  tmp=$(mktemp -d)
  python3 tools/make_redirects.py site "$tmp"
  (cd "$tmp" && git init -q -b gh-pages && git add -A && git -c user.name=rodrix91 -c user.email=rodrix91@users.noreply.github.com commit -qm "redirect stubs -> $(python3 -c 'import sys; sys.path.insert(0, sys.argv[1]); from siteconf import BASE; print(BASE)' "$OLDPWD") $(date -u +%FT%TZ)" \
    && git push -qf https://github.com/rodrix91/launchlatam.git gh-pages)
fi
echo deployed
