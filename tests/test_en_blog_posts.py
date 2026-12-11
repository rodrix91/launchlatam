"""Offline checks for the two EN blog posts added 2026-12-10 (T: cross-post prerequisite).
Reads the committed site/ artifact only; no network."""
import json, pathlib, re, unittest

SITE = pathlib.Path(__file__).resolve().parent.parent / "site"
BASE = "https://launchlatam.pages.dev"
PAIRS = [  # (en slug, es slug)
    ("is-lovable-app-secure", "app-lovable-es-segura"),
    ("supabase-rls-lovable", "rls-supabase-lovable"),
]

def html(path):
    return (SITE / path.strip("/") / "index.html").read_text(encoding="utf-8")

def article(doc):
    return doc.split("<article", 1)[1].split("</article>", 1)[0]

def hreflangs(doc):
    return dict(re.findall(r'<link rel="alternate" hreflang="([^"]+)" href="([^"]+)"', doc))

def jsonld_types(doc):
    out = []
    for m in re.findall(r'<script type="application/ld\+json">(.*?)</script>', doc, re.S):
        out.append(json.loads(m)["@type"])
    return out

class EnBlogPosts(unittest.TestCase):
    def test_hreflang_is_reciprocal_with_x_default(self):
        for en, es in PAIRS:
            en_url, es_url = f"{BASE}/en/blog/{en}/", f"{BASE}/blog/{es}/"
            for page in (f"/en/blog/{en}/", f"/blog/{es}/"):
                h = hreflangs(html(page))
                self.assertEqual(h.get("en"), en_url, page)
                self.assertEqual(h.get("es-419"), es_url, page)
                self.assertEqual(h.get("x-default"), es_url, page)

    def test_canonical_is_self(self):
        for en, _ in PAIRS:
            self.assertIn(f'<link rel="canonical" href="{BASE}/en/blog/{en}/">', html(f"/en/blog/{en}/"))

    def test_jsonld_has_article_breadcrumb_faq(self):
        for en, es in PAIRS:
            t = jsonld_types(html(f"/en/blog/{en}/"))
            for need in ("Article", "BreadcrumbList", "FAQPage"):
                self.assertIn(need, t, en)
            self.assertEqual(sorted(set(jsonld_types(html(f"/blog/{es}/"))) & {"Article", "BreadcrumbList", "FAQPage"}),
                             ["Article", "BreadcrumbList", "FAQPage"])

    def test_cta_points_to_audit_landing_with_blog_ref(self):
        for en, _ in PAIRS:
            d = article(html(f"/en/blog/{en}/"))
            self.assertIn(f'{BASE}/en/lovable-security-audit/?ref=blog-{en}"', d)
            self.assertNotIn("whop.com", d)
            self.assertNotRegex(d, r"\$\s?\d")

    def test_in_sitemap_llms_and_en_indexes(self):
        sm = (SITE / "sitemap.xml").read_text(encoding="utf-8")
        llms = (SITE / "llms.txt").read_text(encoding="utf-8")
        idx = html("/en/blog/")
        for en, _ in PAIRS:
            self.assertIn(f"<loc>{BASE}/en/blog/{en}/</loc>", sm)
            self.assertIn(f"{BASE}/en/blog/{en}/", llms)
            self.assertIn(f"/en/blog/{en}/", idx)

    def test_content_rules(self):
        for en, _ in PAIRS:
            body = re.sub(r"<[^>]+>", " ", article(html(f"/en/blog/{en}/")))
            self.assertNotRegex(body, r"(?i)sentris|upguard")
            body = body.replace("How we discovered", "")  # title of the cited Escape.tech article
            m = re.search(r"\b(I|we|We|our|Our|us|my|My|I've|we've)\b", body)
            self.assertIsNone(m, f"first person in {en}: {m and body[max(0, m.start()-60):m.end()+60]}")

if __name__ == "__main__":
    unittest.main()
