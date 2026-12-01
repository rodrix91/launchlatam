"""The API catalog seed must match the public prices and Whop plans in build.py (no silent price drift)."""
import re, unittest, pathlib
ROOT = pathlib.Path(__file__).resolve().parents[1]

class CatalogMatchesSite(unittest.TestCase):
    def test_seed_matches_build(self):
        build = (ROOT / "build.py").read_text(encoding="utf-8")
        w = dict(re.findall(r'^ "(\w+)": "(https://whop\.com/checkout/plan_\w+)"', build, re.M))
        seed = (ROOT / "api/migrations/0002_services_seed.sql").read_text(encoding="utf-8")
        rows = re.findall(r"\('(\w+)','[^']*','[^']*','[^']*','(\w+)',(\d+),'(plan_\w+)','([^']+)'", seed)
        # later migrations may move plans (e.g. 0003: LaunchLatam Whop business); apply their UPDATEs
        for m in sorted((ROOT / "api/migrations").glob("*.sql")):
            for plan, url, sid in re.findall(r"UPDATE services SET whop_plan='(plan_\w+)', checkout_url='([^']+)'[^;]*WHERE id='(\w+)'", m.read_text(encoding="utf-8")):
                rows = [(r[0], r[1], r[2], plan, url) if r[0] == sid else r for r in rows]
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
