"""The plans-quiz keys, services.id, the Worker allow-list (PLAN_IDS) and the 0006 migration must stay in sync."""
import re, unittest, pathlib
ROOT = pathlib.Path(__file__).resolve().parents[1]

def worker_plan_ids():
    m = re.search(r"export const PLAN_IDS = \[([^\]]+)\]", (ROOT / "api/src/engine.js").read_text(encoding="utf-8"))
    return re.findall(r'"(\w+)"', m.group(1))

class RecommendedPlan(unittest.TestCase):
    def test_allowlist_matches_paid_services(self):
        seed = (ROOT / "api/migrations/0002_services_seed.sql").read_text(encoding="utf-8")
        paid = [r[0] for r in re.findall(r"\('(\w+)','[^']*','[^']*','[^']*','(\w+)',(\d+),", seed) if int(r[2]) > 0]
        self.assertEqual(sorted(worker_plan_ids()), sorted(paid))

    def test_quiz_keys_are_in_allowlist(self):
        js = (ROOT / "site/assets/plan.js").read_text(encoding="utf-8")
        keys = set(re.findall(r'"(fix|l149|l299|l499|m29|m79)"', js))
        self.assertEqual(keys, set(worker_plan_ids()))
        self.assertTrue(keys <= set(worker_plan_ids()))
        self.assertIn("recommended_plan", js)

    def test_migration_is_additive_nullable(self):
        sql = "\n".join(l for l in (ROOT / "api/migrations/0006_lead_recommended_plan.sql").read_text(encoding="utf-8").splitlines() if not l.startswith("--"))
        stmts = [s.strip() for s in sql.split(";") if s.strip()]
        self.assertEqual(stmts, ["ALTER TABLE leads ADD COLUMN recommended_plan TEXT"])  # nullable, no default, no drop/update/delete

    def test_worker_valid_invalid_empty(self):
        import subprocess, shutil
        node = shutil.which("node")
        if not node: self.skipTest("node not available")
        r = subprocess.run([node, "--test", "--test-name-pattern=recommended_plan", "test/engine.test.mjs"], cwd=ROOT / "api", capture_output=True, text=True)
        self.assertEqual(r.returncode, 0, r.stdout[-800:] + r.stderr[-400:])

if __name__ == "__main__":
    unittest.main()
