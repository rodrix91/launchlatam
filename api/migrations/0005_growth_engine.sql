-- 2026-12-10 growth engine: deterministic lead score, stack/intent, health checks (cron) and KPI snapshots pushed by ops.
ALTER TABLE leads ADD COLUMN lead_score INTEGER CHECK (lead_score BETWEEN 0 AND 100);
ALTER TABLE leads ADD COLUMN stack TEXT NOT NULL DEFAULT '';
ALTER TABLE leads ADD COLUMN intent TEXT NOT NULL DEFAULT '';

-- One row per checked URL per cron run. No personal data. Pruned after 30 days by the cron itself.
CREATE TABLE IF NOT EXISTS health_checks (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  run_id     TEXT NOT NULL,
  name       TEXT NOT NULL,
  url        TEXT NOT NULL,
  status     INTEGER NOT NULL,
  ms         INTEGER NOT NULL,
  ok         INTEGER NOT NULL CHECK (ok IN (0,1)),
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ','now'))
);
CREATE INDEX IF NOT EXISTS health_created ON health_checks(created_at);

-- Aggregated KPIs (visits, scans, sales, revenue...) pushed from ops/scoreboard.csv by ops/push_kpis.py. Upsert by (day, kpi).
CREATE TABLE IF NOT EXISTS kpi_snapshots (
  day        TEXT NOT NULL,
  kpi        TEXT NOT NULL,
  value_7d   REAL,
  goal_7d    REAL,
  total      REAL,
  source     TEXT NOT NULL DEFAULT 'scoreboard.csv',
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ','now')),
  PRIMARY KEY (day, kpi)
);
