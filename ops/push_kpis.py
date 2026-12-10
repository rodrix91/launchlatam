#!/usr/bin/env python3
"""Push /workspace/quiposa/ops/scoreboard.csv (weekly KPIs: visits, scans, sales, revenue...) to the API (D1 kpi_snapshots)
so the private dashboard (/dashboard) shows them. Idempotent (upsert by day+kpi). Stdlib only; token handling as ops/admin.py.
  python3 ops/push_kpis.py [--csv /workspace/quiposa/ops/scoreboard.csv]
"""
import argparse, csv, os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from admin import call  # noqa: E402

ap = argparse.ArgumentParser(); ap.add_argument("--csv", default="/workspace/quiposa/ops/scoreboard.csv"); a = ap.parse_args()
items = []
with open(a.csv, encoding="utf-8") as f:
    for r in csv.DictReader(f):
        items.append({"day": r["fecha"], "kpi": r["kpi"], "value_7d": r.get("valor_7d") or None, "goal_7d": r.get("meta_7d") or None, "total": r.get("acumulado") or None, "source": "scoreboard.csv"})
out = {"upserted": 0}
for i in range(0, len(items), 200):
    out["upserted"] += call("POST", "/admin/kpis", {"items": items[i:i + 200]}).get("upserted", 0)
print(f"kpis: {out['upserted']}/{len(items)} upserted")
