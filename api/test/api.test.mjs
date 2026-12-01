// Offline tests for the LaunchLatam API Worker (no network, no Cloudflare account).
import test from "node:test";
import assert from "node:assert/strict";
import worker from "../src/index.js";
import { cleanTarget, cleanEmail, ORDER_STATUSES } from "../src/lib.js";
import { makeDB } from "./d1shim.mjs";

const SITE = "https://rodrix91.github.io";
const BASE = "https://api.example.workers.dev";
const TOKEN = "t".repeat(48);
let ipn = 0;
function env(over = {}) { return { DB: makeDB(), ALLOWED_ORIGINS: SITE, ADMIN_TOKEN: TOKEN, FEATURE_LEADS: "1", FEATURE_ORDER_INTAKE: "1", CONSENT_VERSION: "test", ...over }; }
function req(path, { method = "GET", body, origin = SITE, auth, headers = {} } = {}) {
  const h = { "CF-Connecting-IP": "203.0.113." + (++ipn % 250), ...headers };
  if (origin) h.Origin = origin;
  if (auth) h.Authorization = "Bearer " + auth;
  if (body !== undefined) h["Content-Type"] = "application/json";
  return new Request(BASE + path, { method, headers: h, body: body === undefined ? undefined : (typeof body === "string" ? body : JSON.stringify(body)) });
}
async function call(e, path, opts) { const r = await worker.fetch(req(path, opts), e); return { status: r.status, headers: r.headers, body: await r.json().catch(() => null) }; }
const ORDER = { order_id: "mem_TEST123", email: "qa@example.com", target: "owner/repo", plan: "fix", consent: true, lang: "es", test: true };

test("health, config, catalog", async () => {
  const e = env({ FEATURE_LEADS: "0", FEATURE_ORDER_INTAKE: "0" });
  let r = await call(e, "/health"); assert.equal(r.status, 200); assert.equal(r.body.db, true);
  r = await call(e, "/config"); assert.deepEqual([r.body.lead_form, r.body.order_intake], [false, false]);
  assert.equal(r.headers.get("Access-Control-Allow-Origin"), SITE);
  r = await call(e, "/catalog"); assert.equal(r.body.items.length, 7);
  assert.deepEqual(r.body.items.find(x => x.id === "fix"), { id: "fix", name_es: "Fix Pack", name_pt: "Fix Pack", name_en: "Fix Pack", kind: "one_time", price_usd: 29, checkout_url: "https://whop.com/checkout/plan_piOLtMVL76dAx" });
});

test("CORS only for the site; security headers present", async () => {
  const e = env();
  let r = await call(e, "/config", { origin: "https://evil.example" });
  assert.equal(r.headers.get("Access-Control-Allow-Origin"), null);
  assert.equal(r.headers.get("X-Content-Type-Options"), "nosniff");
  const pre = await worker.fetch(req("/lead", { method: "OPTIONS", origin: "https://evil.example" }), e); assert.equal(pre.status, 403);
  const ok = await worker.fetch(req("/lead", { method: "OPTIONS" }), e); assert.equal(ok.status, 204);
});

test("feature flags off => public forms refuse and store nothing", async () => {
  const e = env({ FEATURE_LEADS: "0", FEATURE_ORDER_INTAKE: "0" });
  assert.equal((await call(e, "/order-intake", { method: "POST", body: ORDER })).status, 503);
  assert.equal((await call(e, "/lead", { method: "POST", body: { email: "a@example.com", consent: true } })).status, 503);
  assert.equal(e.DB.raw.prepare("SELECT COUNT(*) n FROM orders").get().n, 0);
  assert.equal(e.DB.raw.prepare("SELECT COUNT(*) n FROM leads").get().n, 0);
});

test("order intake: happy path, duplicate, validation, consent, origin", async () => {
  const e = env();
  let r = await call(e, "/order-intake", { method: "POST", body: ORDER });
  assert.equal(r.status, 201); assert.match(r.body.id, /^ord_[a-z0-9]{16}$/);
  const row = e.DB.raw.prepare("SELECT * FROM orders").get();
  assert.equal(row.target, "https://github.com/owner/repo"); assert.equal(row.is_test, 1); assert.equal(row.status, "new"); assert.equal(row.source, "intake_form");
  assert.equal((await call(e, "/order-intake", { method: "POST", body: ORDER })).body.error, "order_already_received");
  for (const [k, v, err] of [["email", "nope", "invalid_email"], ["target", "http://x.com", "invalid_target"], ["plan", "free", "invalid_plan"], ["plan", "news", "invalid_plan"], ["order_id", "x y", "invalid_order_id"], ["consent", false, "consent_required"]]) {
    r = await call(e, "/order-intake", { method: "POST", body: { ...ORDER, order_id: "mem_" + k + String(v).length, [k]: v } });
    assert.equal(r.status, 400, k); assert.equal(r.body.error, err);
  }
  assert.equal((await call(e, "/order-intake", { method: "POST", body: ORDER, origin: "https://evil.example" })).status, 403);
  assert.equal((await call(e, "/order-intake", { method: "POST", body: ORDER, origin: null })).status, 403);
  assert.equal((await call(e, "/order-intake", { method: "POST", body: "{bad" })).status, 400);
  assert.equal((await call(e, "/order-intake", { method: "POST", body: { ...ORDER, notes: "x".repeat(9000) } })).status, 413);
  const ev = e.DB.raw.prepare("SELECT type, detail FROM events").all();
  assert.deepEqual(ev.map(x => x.type), ["order.created"]);
  assert.ok(!JSON.stringify(ev).includes("example.com"), "events hold no personal data");
});

test("order intake stores Whop redirect ids and drops malformed ones", async () => {
  const e = env();
  const r = await call(e, "/order-intake", { method: "POST", body: { ...ORDER, order_id: "pay_ABC123xyz", whop: { payment_id: "pay_ABC123xyz", membership_id: "mem_Q1w2E3", checkout_id: "chs_9z8y7x", plan_id: "plan_piOLtMVL76dAx", status: "success" } } });
  assert.equal(r.status, 201);
  const row = e.DB.raw.prepare("SELECT * FROM orders").get();
  assert.deepEqual([row.whop_payment_id, row.whop_membership_id, row.whop_checkout_id, row.whop_plan_id, row.whop_status], ["pay_ABC123xyz", "mem_Q1w2E3", "chs_9z8y7x", "plan_piOLtMVL76dAx", "success"]);
  await call(e, "/order-intake", { method: "POST", body: { ...ORDER, order_id: "TEST-2", whop: { payment_id: "<script>", membership_id: "x".repeat(200), status: "DROP TABLE" } } });
  const row2 = e.DB.raw.prepare("SELECT * FROM orders WHERE whop_order_id='TEST-2'").get();
  assert.deepEqual([row2.whop_payment_id, row2.whop_membership_id, row2.whop_status], [null, null, null]);
});

test("is_test only honoured for reserved example domains", async () => {
  const e = env();
  await call(e, "/order-intake", { method: "POST", body: { ...ORDER, email: "real@gmail.com" } });
  assert.equal(e.DB.raw.prepare("SELECT is_test FROM orders").get().is_test, 0);
});

test("honeypot pretends success but stores nothing", async () => {
  const e = env();
  const r = await call(e, "/lead", { method: "POST", body: { email: "bot@example.com", consent: true, website: "http://spam" } });
  assert.equal(r.status, 201);
  assert.equal(e.DB.raw.prepare("SELECT COUNT(*) n FROM leads").get().n, 0);
});

test("lead capture stores minimal fields", async () => {
  const e = env();
  const r = await call(e, "/lead", { method: "POST", body: { email: "Lead@Example.com", target: "https://app.example.com/path?x=1#h", score: 62, ref: "blog-rls", consent: "1", lang: "pt", test: true } });
  assert.equal(r.status, 201);
  const row = e.DB.raw.prepare("SELECT * FROM leads").get();
  assert.equal(row.email, "lead@example.com"); assert.equal(row.target, "https://app.example.com/path"); assert.equal(row.score, 62); assert.equal(row.ref, "blog-rls"); assert.equal(row.lang, "pt");
});

test("rate limit (fallback) and binding", async () => {
  const e = env();
  const ip = { "CF-Connecting-IP": "198.51.100.77" };
  let last;
  for (let i = 0; i < 6; i++) last = await call(e, "/lead", { method: "POST", body: { email: `r${i}@example.com`, consent: true }, headers: ip });
  assert.equal(last.status, 429);
  const e2 = env({ RL_PUBLIC: { limit: async () => ({ success: false }) } });
  assert.equal((await call(e2, "/lead", { method: "POST", body: { email: "x@example.com", consent: true } })).status, 429);
});

test("turnstile enforced when a secret is configured", async () => {
  let seen;
  const e = env({ TURNSTILE_SECRET: "s", __fetchForTests: async (u, o) => { seen = String(o.body); return new Response(JSON.stringify({ success: seen.includes("response=good") })); } });
  assert.equal((await call(e, "/lead", { method: "POST", body: { email: "a@example.com", consent: true } })).body.error, "captcha_required");
  assert.equal((await call(e, "/lead", { method: "POST", body: { email: "a@example.com", consent: true, turnstile: "bad" } })).body.error, "captcha_failed");
  assert.equal((await call(e, "/lead", { method: "POST", body: { email: "a@example.com", consent: true, turnstile: "good" } })).status, 201);
});

test("admin auth", async () => {
  const e = env();
  assert.equal((await call(e, "/admin/orders")).status, 401);
  assert.equal((await call(e, "/admin/orders", { auth: "wrong" })).status, 401);
  assert.equal((await call(env({ ADMIN_TOKEN: "" }), "/admin/orders", { auth: "" })).status, 503);
  const r = await call(e, "/admin/orders", { auth: TOKEN });
  assert.equal(r.status, 200); assert.equal(r.headers.get("Access-Control-Allow-Origin"), null);
});

test("admin order lifecycle: create, list, patch status, events, delete", async () => {
  const e = env({ FEATURE_ORDER_INTAKE: "0" });
  let r = await call(e, "/admin/orders", { method: "POST", auth: TOKEN, body: { email: "buyer@example.com", target: "https://github.com/a/b", plan: "l149", whop_order_id: "R-123", test: true } });
  assert.equal(r.status, 200); const id = r.body.id;
  assert.equal((await call(e, "/admin/orders", { auth: TOKEN })).body.items.length, 0, "tests hidden by default");
  assert.equal((await call(e, "/admin/orders?include_test=1", { auth: TOKEN })).body.items.length, 1);
  r = await call(e, `/admin/orders/${id}`, { method: "PATCH", auth: TOKEN, body: { status: "contacted", notes: "Correo enviado" } });
  assert.equal(r.body.item.status, "contacted");
  assert.equal((await call(e, `/admin/orders/${id}`, { method: "PATCH", auth: TOKEN, body: { status: "bogus" } })).status, 400);
  r = await call(e, "/admin/events", { auth: TOKEN });
  assert.deepEqual(r.body.items.map(x => x.type), ["order.status", "order.created"]);
  assert.equal(r.body.items[0].detail, "new->contacted");
  r = await call(e, "/admin/stats", { auth: TOKEN }); assert.deepEqual(r.body.orders, {});
  assert.equal((await call(e, "/admin/orders", { method: "POST", auth: TOKEN, body: { email: "real@gmail.com", target: "a/b", plan: "fix" } })).body.error, "customer_data_disabled");
  assert.equal((await call(env({ STORE_CUSTOMER_DATA: "1" }), "/admin/orders", { method: "POST", auth: TOKEN, body: { email: "real@gmail.com", target: "a/b", plan: "fix" } })).status, 200);
  assert.equal((await call(e, `/admin/orders/${id}`, { method: "DELETE", auth: TOKEN })).status, 200);
  assert.equal((await call(e, `/admin/orders/${id}`, { auth: TOKEN })).status, 404);
  assert.equal((await call(e, "/admin/orders/ord_abc%27%20OR%201", { auth: TOKEN })).status, 404);
});

test("validators", () => {
  assert.equal(cleanTarget("github.com/o/r"), "https://github.com/o/r");
  for (const bad of ["https://localhost/x", "https://10.0.0.1/", "https://user:pw@x.com/", "javascript:alert(1)", "https://x", "https://a.local/", "https://x.com:8443/"]) assert.throws(() => cleanTarget(bad), bad);
  assert.throws(() => cleanEmail("a@b"));
  assert.throws(() => cleanEmail("a\n@b.com"));
  assert.equal(cleanEmail(" A@B.co "), "a@b.co");
  assert.ok(ORDER_STATUSES.includes("delivered"));
});

test("unknown routes and methods", async () => {
  const e = env();
  assert.equal((await call(e, "/nope")).status, 404);
  assert.equal((await call(e, "/lead")).status, 405);
  assert.equal((await call(e, "/")).status, 200);
});

test("CORS: default origins allow Cloudflare Pages and the transition GitHub Pages origin only", async () => {
  for (const o of ["https://launchlatam.pages.dev", "https://rodrix91.github.io"]) {
    const r = await worker.fetch(req("/config", { origin: o }), env({ ALLOWED_ORIGINS: undefined }), {});
    assert.equal(r.headers.get("Access-Control-Allow-Origin"), o);
  }
  const bad = await worker.fetch(req("/config", { origin: "https://evil.example" }), env({ ALLOWED_ORIGINS: undefined }), {});
  assert.notEqual(bad.headers.get("Access-Control-Allow-Origin"), "https://evil.example");
});
