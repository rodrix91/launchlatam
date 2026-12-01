#!/usr/bin/env python3
"""Build the GitHub Pages redirect artifact for the move to Cloudflare Pages.

For every HTML page in site/ it writes a stub at the same old path that sends the
visitor to the same path under the new BASE: meta refresh + rel=canonical to the new
URL, plus JS that keeps ?query and #hash (so ?ref= links and Whop's /pedido/?... params
survive). Non-HTML files (badges, OG images, CSS/JS, llms.txt, manifest) are copied
as-is so embedded README badges keep loading. robots.txt points at the new sitemap and
sitemap.xml lists the OLD URLs so crawlers revisit them and see the redirects.

Usage: python3 tools/make_redirects.py <site_dir> <out_dir>   (BASE / OLD_BASE via env)
"""
import html, json, re, shutil, sys
from pathlib import Path
from datetime import date
from urllib.parse import urlsplit
sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from siteconf import BASE, OLD_BASE  # noqa: E402

OLD_PATH = urlsplit(OLD_BASE).path.rstrip("/")
GSV = re.compile(r'<meta name="google-site-verification"[^>]*>')
LANG = re.compile(r'<html lang="([a-zA-Z-]+)"')
MSG = {"es": ("LaunchLatam se mudó", "Esta página ahora está en"),
       "pt": ("A LaunchLatam mudou de endereço", "Esta página agora está em"),
       "en": ("LaunchLatam has moved", "This page now lives at")}


def stub(new_url: str, lang: str, gsv: str, is404: bool = False) -> str:
    t, lead = MSG.get(lang[:2], MSG["es"])
    u = html.escape(new_url, quote=True)
    if is404:  # unknown old path: map it 1:1 onto the new base
        js = f"var p=location.pathname;if(p.indexOf({json.dumps(OLD_PATH + '/')})===0)p=p.slice({len(OLD_PATH)});location.replace({json.dumps(BASE)}+p+location.search+location.hash);"
        refresh, canon = "", ""
    else:
        js = f"location.replace({json.dumps(new_url)}+location.search+location.hash);"
        refresh = f'<meta http-equiv="refresh" content="0; url={u}">'
        canon = f'<link rel="canonical" href="{u}">'
    return (f'<!doctype html><html lang="{lang}"><head><meta charset="utf-8">'
            f'<meta name="viewport" content="width=device-width,initial-scale=1">{gsv}'
            f'<title>{t}</title>{canon}<script>{js}</script>{refresh}</head>'
            f'<body style="font-family:system-ui,sans-serif;padding:2rem"><p>{lead} '
            f'<a href="{u}">{u}</a></p></body></html>\n')


def main(site: Path, out: Path) -> int:
    if out.exists():
        shutil.rmtree(out)
    out.mkdir(parents=True)
    pages = 0
    for f in sorted(site.rglob("*")):
        rel = f.relative_to(site)
        dst = out / rel
        if f.is_dir():
            continue
        dst.parent.mkdir(parents=True, exist_ok=True)
        if f.suffix == ".html" and not re.fullmatch(r"google[0-9a-f]+\.html", f.name):  # GSC verification files: copy as-is
            src = f.read_text(encoding="utf-8")
            lang = (LANG.search(src) or [None, "es"])[1]
            gsv = (GSV.search(src) or [""])[0]
            url_path = "/" + str(rel.as_posix())
            url_path = url_path[: -len("index.html")] if url_path.endswith("index.html") else url_path
            dst.write_text(stub(BASE + url_path, lang, gsv, is404=rel.as_posix() == "404.html"), encoding="utf-8")
            pages += 1
        elif rel.as_posix() in ("robots.txt", "sitemap.xml", "_headers", "_redirects"):
            continue
        else:
            shutil.copy2(f, dst)
    (out / "robots.txt").write_text(f"User-agent: *\nAllow: /\n\nSitemap: {BASE}/sitemap.xml\n", encoding="utf-8")
    sm = (site / "sitemap.xml").read_text(encoding="utf-8")
    locs = re.findall(r"<loc>([^<]+)</loc>", sm)
    today = date.today().isoformat()
    body = "".join(f"<url><loc>{html.escape(OLD_BASE + l[len(BASE):])}</loc><lastmod>{today}</lastmod></url>" for l in locs if l.startswith(BASE))
    (out / "sitemap.xml").write_text('<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">' + body + "</urlset>\n", encoding="utf-8")
    (out / ".nojekyll").write_text("", encoding="utf-8")
    print(f"redirect stubs: {pages} pages -> {BASE} (old {OLD_BASE}); sitemap {len(locs)} old URLs")
    return 0


if __name__ == "__main__":
    sys.exit(main(Path(sys.argv[1]), Path(sys.argv[2])))
