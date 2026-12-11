-- 2026-12-10 plans quiz: store the plan the quiz recommended (/planes/, /pt/planos/, /en/plans/).
-- Additive and nullable: no existing row is rewritten or removed (old leads keep NULL). The Worker only writes
-- values from the fixed allow-list PLAN_IDS in api/src/engine.js (the same ids as services.id and the quiz keys); anything else is stored as NULL.
-- Rollback: nothing to undo in D1. An unused nullable column is harmless; the previous Worker version simply ignores it.
ALTER TABLE leads ADD COLUMN recommended_plan TEXT;
