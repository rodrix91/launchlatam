"""The API catalog seed must match the public prices and Whop plans in build.py (no silent price drift)."""
import re, unittest, pathlib
ROOT = pathlib.Path(__file__).resolve().parents[1]

class CatalogMatchesSite(unittest.TestCase):
    def test_seed_matches_build(self):
        build = (ROOT / "build.py").read_text(encoding="utf-8")
        w = dict(re.findall(r'^ "(\w+)": "(https://whop\.com/checkout/plan_\w+)"', build, re.M))
        seed = (ROOT / "api/migrations/0002_services_seed.sql").read_text(encoding="utf-8")
        rows = re.findall(r"\('(\w+)','[^']*','[^']*','[^']*','(\w+)',(\d+),'(plan_\w+)','([^']+)'", seed)
        self.assertEqual(len(rows), 7)
        prices = {"fix": 29, "l149": 149, "l299": 299, "l499": 499, "m29": 29, "m79": 79, "news": 0}
        for sid, kind, price, plan, url in rows:
            self.assertEqual(w[sid], url, sid)
            self.assertTrue(url.endswith(plan), sid)
            self.assertEqual(int(price), prices[sid], sid)
        self.assertEqual({r[0] for r in rows}, set(w))
        for sid, price in prices.items():
            if sid != "news":
                self.assertRegex(build, rf'"{price}"[^\n]*"{sid}"', sid)

if __name__ == "__main__":
    unittest.main()
