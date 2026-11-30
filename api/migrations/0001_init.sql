-- LaunchLatam API v1 schema (Cloudflare D1 / SQLite).
CREATE TABLE IF NOT EXISTS services (
  id           TEXT PRIMARY KEY,               -- stable slug, e.g. 'fix', 'l149'
  name_es      TEXT NOT NULL,
  name_pt      TEXT NOT NULL,
  name_en      TEXT NOT NULL,
  kind         TEXT NOT NULL CHECK (kind IN ('one_time','monthly','free')),
  price_usd    REAL NOT NULL CHECK (price_usd >= 0),
  whop_plan    TEXT NOT NULL UNIQUE,
  checkout_url TEXT NOT NULL,
  active       INTEGER NOT NULL DEFAULT 1 CHECK (active IN (0,1)),
  sort         INTEGER NOT NULL DEFAULT 0,
  updated_at   TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ','now'))
);

CREATE TABLE IF NOT EXISTS orders (
  id            TEXT PRIMARY KEY,              -- 'ord_' + random
  whop_order_id TEXT,                          -- Whop receipt/membership id given by the buyer or copied by the team
  email         TEXT NOT NULL,
  target        TEXT NOT NULL,                 -- repo (github.com/owner/repo) or app URL
  plan          TEXT NOT NULL REFERENCES services(id),
  status        TEXT NOT NULL DEFAULT 'new' CHECK (status IN ('new','contacted','access_granted','in_progress','delivered','closed','refunded','cancelled')),
  notes         TEXT NOT NULL DEFAULT '',
  lang          TEXT NOT NULL DEFAULT 'es' CHECK (lang IN ('es','pt','en')),
  source        TEXT NOT NULL CHECK (source IN ('intake_form','admin')),
  consent_version TEXT,
  is_test       INTEGER NOT NULL DEFAULT 0 CHECK (is_test IN (0,1)),
  created_at    TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ','now')),
  updated_at    TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ','now'))
);
CREATE INDEX IF NOT EXISTS orders_status ON orders(status, created_at);
CREATE UNIQUE INDEX IF NOT EXISTS orders_whop ON orders(whop_order_id) WHERE whop_order_id IS NOT NULL;

CREATE TABLE IF NOT EXISTS leads (
  id         TEXT PRIMARY KEY,                 -- 'lead_' + random
  email      TEXT NOT NULL,
  target     TEXT,                             -- scanned repo/URL (optional)
  score      INTEGER CHECK (score BETWEEN 0 AND 100),
  lang       TEXT NOT NULL DEFAULT 'es' CHECK (lang IN ('es','pt','en')),
  ref        TEXT NOT NULL DEFAULT '',         -- attribution, e.g. 'scan', 'blog-<slug>'
  status     TEXT NOT NULL DEFAULT 'new' CHECK (status IN ('new','contacted','converted','closed')),
  notes      TEXT NOT NULL DEFAULT '',
  consent_version TEXT,
  is_test    INTEGER NOT NULL DEFAULT 0 CHECK (is_test IN (0,1)),
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ','now')),
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ','now'))
);
CREATE INDEX IF NOT EXISTS leads_status ON leads(status, created_at);

-- Audit trail for agents. Never holds personal data: only types and internal ids.
CREATE TABLE IF NOT EXISTS events (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  type       TEXT NOT NULL,                    -- e.g. 'order.created', 'order.status', 'lead.created'
  entity_id  TEXT,
  detail     TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ','now'))
);
CREATE INDEX IF NOT EXISTS events_created ON events(created_at);
