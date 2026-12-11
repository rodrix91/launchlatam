// Offline tests for the growth engine: lead score, lead storage, dashboard auth/data, CSV export, KPI upsert, cron health.
import test from "node:test";
import assert from "node:assert/strict";
import worker from "../src/index.js";
import { leadScore, inferStack, runHealth, HEALTH_TARGETS, PLAN_IDS } from "../src/engine.js";
import { makeDB } from "./d1shim.mjs";

const SITE = "https://launchlatam.pages.dev", BASE = "https://api.example.workers.dev", TOKEN = "k".repeat(48);
let n = 0;
const env = (o = {}) => ({ DB: makeDB(), ALLOWED_ORIGINS: SITE, ADMIN_TOKEN: TOKEN, FEATURE_LEADS: "1", FEATURE_ORDER_INTAKE: "1", CONSENT_VERSION: "t", ...o });
function req(path, { method = "GET", body, auth, origin = SITE } = {}) {
  const h = { "CF-Connecting-IP": "198.51.100." + (++n % 250) }; if (origin) h.Origin = origin; if (auth) h.Authorization = "Bearer " + auth;
  if (body !== undefined) h["Content-Type"] = "application/json";
  return new Request(BASE + path, { method, headers: h, body: body === undefined ? undefined : JSON.stringify(body) });
}

test("lead score is deterministic, bounded and ordered by need/intent", () => {
  assert.equal(leadScore({}), 5);
  assert.equal(leadScore({ scan: 0, stack: "lovable", intent: "launch", ref: "lp-x", target: "https://a.lovable.app" }), 100);
  assert.equal(leadScore({ scan: 82, stack: "", intent: "", ref: "scan", target: "https://github.com/a/b" }), 6 + 10 + 5);
  assert.ok(leadScore({ scan: 40, intent: "fix", ref: "plan-es" }) > leadScore({ scan: 90, intent: "unsure", ref: "dir-x" }));
  assert.equal(inferStack("https://foo.lovable.app/"), "lovable");
  assert.equal(inferStack("https://github.com/a/b"), "");
});

test("POST /lead stores lead_score, stack and intent; honeypot stores nothing", async () => {
  const e = env();
  let r = await worker.fetch(req("/lead", { method: "POST", body: { email: "x@example.com", target: "https://demo.lovable.app", score: 60, ref: "plan-es", intent: "launch", lang: "es", consent: true, website: "" } }), e);
  assert.equal(r.status, 201);
  const row = e.DB.raw.prepare("SELECT lead_score, stack, intent, ref, is_test FROM leads").get();
  assert.deepEqual({ ...row }, { lead_score: 14 + 20 + 25 + 15 + 5, stack: "lovable", intent: "launch", ref: "plan-es", is_test: 1 });
  r = await worker.fetch(req("/lead", { method: "POST", body: { email: "y@example.com", consent: true, website: "http://spam" } }), e);
  assert.equal(r.status, 201);
  assert.equal(e.DB.raw.prepare("SELECT COUNT(*) AS c FROM leads").get().c, 1);
  r = await worker.fetch(req("/lead", { method: "POST", body: { email: "z@example.com", consent: true, intent: "hack", stack: "<b>" } }), e);
  assert.equal(r.status, 201);
  assert.deepEqual({ ...e.DB.raw.prepare("SELECT stack, intent FROM leads ORDER BY rowid DESC").get() }, { stack: "", intent: "" });
});

test("D1 failure on lead insert degrades to 503 temporarily_unavailable", async () => {
  const e = env(); const db = e.DB; const orig = db.prepare;
  e.DB = { ...db, prepare: sql => sql.startsWith("INSERT INTO leads") ? { bind: () => ({ run: async () => { throw new Error("D1_ERROR: limit exceeded"); } }) } : orig(sql) };
  const r = await worker.fetch(req("/lead", { method: "POST", body: { email: "q@example.com", consent: true } }), e);
  assert.equal(r.status, 503); assert.equal((await r.json()).error, "temporarily_unavailable");
});

test("dashboard shell is public but holds no data; data and CSV require the token", async () => {
  const e = env();
  let r = await worker.fetch(req("/dashboard", { origin: null }), e);
  assert.equal(r.status, 200); const html = await r.text();
  assert.match(html, /Centro de mando/); assert.doesNotMatch(html, /[\w.]+@[\w.]+\.\w+|lead_[a-z0-9]/);
  assert.match(r.headers.get("Content-Security-Policy"), /script-src 'self'/);
  assert.equal(r.headers.get("X-Robots-Tag"), "noindex, nofollow");
  for (const p of ["/admin/dashboard", "/admin/export?kind=leads", "/admin/kpis"]) {
    r = await worker.fetch(req(p, { origin: null, method: p.endsWith("kpis") ? "POST" : "GET" }), e); assert.equal(r.status, 401, p);
    r = await worker.fetch(req(p, { origin: null, auth: "wrong".repeat(10), method: p.endsWith("kpis") ? "POST" : "GET" }), e); assert.equal(r.status, 401, p);
  }
  r = await worker.fetch(req("/admin/dashboard?days=7", { origin: null, auth: TOKEN }), e);
  assert.equal(r.status, 200); const d = await r.json();
  assert.equal(d.overview.visits, null); assert.equal(d.traffic.connected, false); assert.equal(d.resources.cost_usd, 0);
  assert.equal(d.revenue.whop_live.connected, false);
});

test("KPI upsert, CSV export (formula-safe) and health cron", async () => {
  const e = env();
  let r = await worker.fetch(req("/admin/kpis", { origin: null, auth: TOKEN, method: "POST", body: { items: [{ day: "2026-12-04", kpi: "visitas", value_7d: 10, goal_7d: 150, total: 13 }, { day: "bad", kpi: "x" }] } }), e);
  assert.deepEqual(await r.json(), { ok: true, upserted: 1 });
  await worker.fetch(req("/admin/kpis", { origin: null, auth: TOKEN, method: "POST", body: { items: [{ day: "2026-12-04", kpi: "visitas", value_7d: 11, total: 14 }] } }), e);
  assert.equal(e.DB.raw.prepare("SELECT value_7d FROM kpi_snapshots").get().value_7d, 11);
  e.DB.raw.prepare("INSERT INTO leads (id,email,target,lang,ref,is_test) VALUES ('lead_abcdef12','a@b.co','=HYPERLINK(1)','es','scan',0)").run();
  r = await worker.fetch(req("/admin/export?kind=leads", { origin: null, auth: TOKEN }), e);
  assert.equal(r.status, 200); assert.match(r.headers.get("Content-Type"), /text\/csv/);
  const csv = await r.text(); assert.match(csv, /^id,created_at,email/); assert.match(csv, /"'=HYPERLINK\(1\)"/);
  const fake = async url => new Response("", { status: url.includes("checkout-broken") ? 500 : url.includes("whop.com/checkout") ? 307 : 200 });
  const out = await runHealth(e, fake);
  assert.equal(out.checked, HEALTH_TARGETS.length + 1); assert.deepEqual(out.failed, []);
  assert.equal(e.DB.raw.prepare("SELECT COUNT(*) AS c FROM health_checks WHERE ok=1").get().c, HEALTH_TARGETS.length + 1);
  assert.match(e.DB.raw.prepare("SELECT detail FROM events WHERE type='health.run'").get().detail, /^ok:/);
  const bad = await runHealth(e, async () => { throw new Error("down"); });
  assert.ok(bad.failed.includes("home-es"));
  r = await worker.fetch(req("/admin/dashboard", { origin: null, auth: TOKEN }), e); const d = await r.json();
  assert.ok(d.health.last.length > 0); assert.ok(d.actions.some(a => a.includes("home-es")));
  assert.equal(d.kpis.latest.visitas.value_7d, 11);
});

test("POST /lead recommended_plan: valid id stored, invalid -> NULL, empty/absent -> NULL (allow-list only)", async () => {
  const e = env();
  const post = async (extra, mail) => { const r = await worker.fetch(req("/lead", { method: "POST", body: { email: mail + "@example.com", consent: true, ref: "plan-es", intent: "launch", ...extra } }), e); assert.equal(r.status, 201); return e.DB.raw.prepare("SELECT recommended_plan AS p FROM leads WHERE email=?").get(mail + "@example.com").p; };
  for (const id of PLAN_IDS) assert.equal(await post({ recommended_plan: id }, "ok-" + id), id);
  assert.deepEqual(PLAN_IDS, ["fix", "l149", "l299", "l499", "m29", "m79"]);
  assert.equal(await post({ recommended_plan: "enterprise" }, "bad1"), null);
  assert.equal(await post({ recommended_plan: "<script>alert(1)</script>" }, "bad2"), null);
  assert.equal(await post({ recommended_plan: "FIX" }, "bad3"), null);
  assert.equal(await post({ recommended_plan: "fix; DROP TABLE leads" }, "bad4"), null);
  assert.equal(await post({ recommended_plan: 149 }, "bad5"), null);
  assert.equal(await post({ recommended_plan: "" }, "empty"), null);
  assert.equal(await post({ recommended_plan: null }, "nul"), null);
  assert.equal(await post({}, "absent"), null);
});
