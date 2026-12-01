"""Single source of truth for the site's public base URL (no trailing slash).

BASE      where the site is served now (Cloudflare Pages project, root path).
OLD_BASE  previous GitHub Pages location; deploy.sh publishes redirect stubs there.
Override with env BASE / OLD_BASE (e.g. a custom domain later).
"""
import os
BASE = os.environ.get("BASE", "https://launchlatam.pages.dev").rstrip("/")
OLD_BASE = os.environ.get("OLD_BASE", "https://rodrix91.github.io/launchlatam").rstrip("/")
PAGES_PROJECT = os.environ.get("PAGES_PROJECT", "launchlatam")
