// Offline tests for the read-only Whop live block of the private dashboard (no network).
import test from "node:test";
import assert from "node:assert/strict";
import worker from "../src/index.js";
import { _resetWhopCache, WHOP_ACCOUNT } from "../src/engine.js";
import { makeDB } from "./d1shim.mjs";

const TOKEN = "k".repeat(48), KEY = "test-key-not-real";
const env = (o = {}) => ({ DB: makeDB(), ALLOWED_ORIGINS: "https://launchlatam.pages.dev", ADMIN_TOKEN: TOKEN, ...o });
const dash = async e => (await worker.fetch(new Request("https://api.example/admin/dashboard", { headers: { Authorization: "Bearer " + TOKEN } }), e)).json();
const J = (b, s = 200) => new Response(JSON.stringify(b), { status: s, headers: { "Content-Type": "application/json" } });
const page = (data, next = null) => ({ data, page_info: { has_next_page: !!next, end_cursor: next } });

test("no WHOP_API_KEY: not connected, no Whop calls", async () => {
  _resetWhopCache(); let calls = 0;
  const d = await dash(env({ __fetchForTests: async () => { calls++; return J({}); } }));
  assert.equal(d.revenue.whop_live.connected, false); assert.equal(calls, 0);
});

test("key of another business (Stack Registry): stops after /accounts/me, reads nothing", async () => {
  _resetWhopCache(); const seen = [];
  const f = async (u, o) => { seen.push([new URL(u).pathname, o.method]); return J({ id: "biz_lDFrvEaNjWT4JW", title: "Stack Registry" }); };
  const d = await dash(env({ WHOP_API_KEY: KEY, __fetchForTests: f }));
  const w = d.revenue.whop_live;
  assert.equal(w.connected, true); assert.equal(w.wrong_account, true); assert.match(w.error, /otro negocio/);
  assert.equal(w.payments, null); assert.equal(w.memberships, null);
  assert.deepEqual(seen, [["/api/v1/accounts/me", "GET"]]);
  assert.ok(!JSON.stringify(d).includes(KEY));
});

test("LaunchLatam key: counts paid payments and revenue in USD, memberships; GET only", async () => {
  _resetWhopCache(); const methods = new Set(), urls = [];
  const f = async (u, o) => {
    const url = new URL(u); methods.add(o.method); urls.push(url.pathname + url.search);
    if (url.pathname.endsWith("/accounts/me")) return J({ id: WHOP_ACCOUNT });
    if (url.pathname.endsWith("/payments")) {
      if (!url.searchParams.get("after")) return J(page([
        { id: "pay_1", account_id: WHOP_ACCOUNT, status: "paid", amount_charged: { amount: "29.00", currency: "usd" }, refunded_amount: { amount: "0", currency: "usd" } },
        { id: "pay_2", account_id: WHOP_ACCOUNT, status: "open", amount_charged: { amount: "149.00", currency: "usd" } },
      ], "c1"));
      return J(page([{ id: "pay_3", account_id: WHOP_ACCOUNT, status: "paid", amount_charged: { amount: "79.00", currency: "usd" }, refunded_amount: { amount: "29.00", currency: "usd" } }]));
    }
    if (url.pathname.endsWith("/memberships")) return J(page([{ id: "mem_1", status: "active" }, { id: "mem_2", status: "expired" }]));
    return J({}, 404);
  };
  const d = await dash(env({ WHOP_API_KEY: KEY, __fetchForTests: f }));
  const w = d.revenue.whop_live;
  assert.deepEqual(w.payments, { total: 3, paid: 2, truncated: false, non_usd: 0 });
  assert.equal(w.revenue_usd, 79); assert.equal(w.refunded_usd, 29);
  assert.deepEqual(w.memberships, { total: 2, active: 1, truncated: false });
  assert.deepEqual([...methods], ["GET"]);
  assert.ok(urls.filter(x => !x.includes("accounts/me")).every(x => x.includes("account_id=" + WHOP_ACCOUNT)));
});

test("missing payment scope: memberships still shown, payments error reported, rest of dashboard intact", async () => {
  _resetWhopCache();
  const f = async u => {
    const p = new URL(u).pathname;
    if (p.endsWith("/accounts/me")) return J({ id: WHOP_ACCOUNT });
    if (p.endsWith("/payments")) return J({ error: { type: "forbidden", message: "Company API key is not authorized for the payment:basic:read scope." } }, 403);
    return J(page([]));
  };
  const d = await dash(env({ WHOP_API_KEY: KEY, __fetchForTests: f }));
  const w = d.revenue.whop_live;
  assert.equal(w.payments, null); assert.deepEqual(w.memberships, { total: 0, active: 0, truncated: false });
  assert.match(w.error, /payment:basic:read/); assert.equal(d.ok, true); assert.ok(d.overview);
});

test("Whop network failure does not break the dashboard", async () => {
  _resetWhopCache();
  const d = await dash(env({ WHOP_API_KEY: KEY, __fetchForTests: async () => { throw new Error("timeout"); } }));
  assert.equal(d.ok, true); assert.match(d.revenue.whop_live.error, /no respondió/);
});
