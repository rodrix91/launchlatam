-- Catalog = current public prices and Whop plans (source: W/tiers/subs in build.py, 2026-11-30).
-- Prices are NOT changed here; tests/test_api_catalog.py fails if this drifts from build.py.
INSERT OR REPLACE INTO services (id,name_es,name_pt,name_en,kind,price_usd,whop_plan,checkout_url,active,sort) VALUES
 ('fix','Fix Pack','Fix Pack','Fix Pack','one_time',29,'plan_zaTKde6gNjQM2','https://whop.com/checkout/plan_zaTKde6gNjQM2',1,10),
 ('l149','Lanzamiento Esencial','Lançamento Essencial','Essential Launch','one_time',149,'plan_klbC3rVIhgyog','https://whop.com/checkout/plan_klbC3rVIhgyog',1,20),
 ('l299','Lanzamiento Pro','Lançamento Pro','Launch Pro','one_time',299,'plan_CcT1YHEXdjCOq','https://whop.com/checkout/plan_CcT1YHEXdjCOq',1,30),
 ('l499','Lanzamiento Regional','Lançamento Regional','Regional Launch','one_time',499,'plan_2WjdjdlCxW2uV','https://whop.com/checkout/plan_2WjdjdlCxW2uV',1,40),
 ('m29','Mantenimiento Base','Manutenção Base','Maintenance Base','monthly',29,'plan_GV6POEXZk97P9','https://whop.com/checkout/plan_GV6POEXZk97P9',1,50),
 ('m79','Mantenimiento Pro','Manutenção Pro','Maintenance Pro','monthly',79,'plan_aZyftwaVpIhup','https://whop.com/checkout/plan_aZyftwaVpIhup',1,60),
 ('news','Boletín semanal','Boletim semanal','Weekly newsletter','free',0,'plan_rO1ouDQJcQy2D','https://whop.com/checkout/plan_rO1ouDQJcQy2D',1,70);
