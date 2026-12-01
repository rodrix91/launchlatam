-- 2026-11-30: paid plans moved to the separate Whop business "LaunchLatam" (biz_YSCoOO900PaK57, prod_vYs3wMOhT194E).
-- Same prices. The newsletter keeps its original plan (Whop does not allow a free plan on a paid product).
UPDATE services SET whop_plan='plan_piOLtMVL76dAx', checkout_url='https://whop.com/checkout/plan_piOLtMVL76dAx', updated_at=strftime('%Y-%m-%dT%H:%M:%SZ','now') WHERE id='fix';
UPDATE services SET whop_plan='plan_UGMauz38tKkaT', checkout_url='https://whop.com/checkout/plan_UGMauz38tKkaT', updated_at=strftime('%Y-%m-%dT%H:%M:%SZ','now') WHERE id='l149';
UPDATE services SET whop_plan='plan_t6dbTisrUWPgl', checkout_url='https://whop.com/checkout/plan_t6dbTisrUWPgl', updated_at=strftime('%Y-%m-%dT%H:%M:%SZ','now') WHERE id='l299';
UPDATE services SET whop_plan='plan_K1J2c5WGRJ8Yc', checkout_url='https://whop.com/checkout/plan_K1J2c5WGRJ8Yc', updated_at=strftime('%Y-%m-%dT%H:%M:%SZ','now') WHERE id='l499';
UPDATE services SET whop_plan='plan_n0Z3I4XdzCcu2', checkout_url='https://whop.com/checkout/plan_n0Z3I4XdzCcu2', updated_at=strftime('%Y-%m-%dT%H:%M:%SZ','now') WHERE id='m29';
UPDATE services SET whop_plan='plan_7wGfi5iJUIHOB', checkout_url='https://whop.com/checkout/plan_7wGfi5iJUIHOB', updated_at=strftime('%Y-%m-%dT%H:%M:%SZ','now') WHERE id='m79';

-- Parameters Whop appends to the post-purchase redirect to /pedido/ (all optional, ids only).
ALTER TABLE orders ADD COLUMN whop_payment_id TEXT;    -- receipt_id / payment_id / payment (pay_...)
ALTER TABLE orders ADD COLUMN whop_membership_id TEXT; -- membership_id (mem_...)
ALTER TABLE orders ADD COLUMN whop_checkout_id TEXT;   -- state_id / checkout session (chs_...)
ALTER TABLE orders ADD COLUMN whop_plan_id TEXT;       -- plan_id (plan_...)
ALTER TABLE orders ADD COLUMN whop_status TEXT;        -- status / checkout_status as reported by Whop's redirect
