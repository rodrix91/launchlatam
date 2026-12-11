// LaunchLatam API v1 (library) — Cloudflare Worker + D1, free plan only. Plain JS module, no dependencies.
//
// Public (CORS: ALLOWED_ORIGINS only):
//   GET  /health                 liveness + DB check
//   GET  /config                 which public forms are enabled (front-end feature flags)
//   GET  /catalog                active services with current prices and checkout links
//   POST /lead                   post-scan "send me the report and fix plan"   (FEATURE_LEADS=1)
//   POST /order-intake           post-purchase intake (Whop order id, repo/URL)  (FEATURE_ORDER_INTAKE=1)
// Admin (Authorization: Bearer <ADMIN_TOKEN>, no CORS, used by ops/admin.py):
//   GET    /admin/stats
//   GET    /admin/orders?status=&limit=&include_test=1     GET /admin/orders/<id>
//   POST   /admin/orders                                    PATCH /admin/orders/<id>   DELETE /admin/orders/<id>
//   GET    /admin/leads?status=&limit=&include_test=1      GET /admin/leads/<id>
//   PATCH  /admin/leads/<id>                                DELETE /admin/leads/<id>
//   GET    /admin/services            GET /admin/events?limit=
//
// Privacy: no request logging (observability off), IPs are only used as rate-limit keys inside
// Cloudflare's Rate Limiting counters and are never written to D1. The events table holds ids only.

import { leadScore, inferStack, STACKS, INTENTS, PLAN_IDS, runHealth, dashboard, exportCsv, upsertKpis } from "./engine.js";
import { DASH_HTML, DASH_JS } from "./dashboard.js";
export { runHealth };
export const VERSION = "1.1.0";
export const ORDER_STATUSES = ["new", "contacted", "access_granted", "in_progress", "delivered", "closed", "refunded", "cancelled"];
export const LEAD_STATUSES = ["new", "contacted", "converted", "closed"];
const LANGS = ["es", "pt", "en"];
const MAX_BODY = 8192;
const DEFAULT_ORIGINS = "https://launchlatam.pages.dev,https://rodrix91.github.io";

// ---------- helpers ----------
const SEC_HEADERS = {
  "Cache-Control": "no-store",
  "X-Content-Type-Options": "nosniff",
  "Referrer-Policy": "no-referrer",
  "X-Frame-Options": "DENY",
  "Content-Security-Policy": "default-src 'none'; frame-ancestors 'none'",
  "Strict-Transport-Security": "max-age=31536000",
};
function allowedOrigins(env) { return String(env.ALLOWED_ORIGINS || DEFAULT_ORIGINS).split(",").map(s => s.trim()).filter(Boolean); }
function cors(origin) {
  return origin ? { "Access-Control-Allow-Origin": origin, "Access-Control-Allow-Methods": "GET, POST, OPTIONS", "Access-Control-Allow-Headers": "Content-Type", "Access-Control-Max-Age": "600", "Vary": "Origin" } : { "Vary": "Origin" };
}
function json(obj, status = 200, origin = null, extra = {}) {
  return new Response(JSON.stringify(obj), { status, headers: { "Content-Type": "application/json; charset=utf-8", ...SEC_HEADERS, ...cors(origin), ...extra } });
}
class HttpError extends Error { constructor(status, code, extra) { super(code); this.status = status; this.code = code; this.extra = extra; } }
const flag = v => String(v ?? "0").trim() === "1";
const now = () => new Date().toISOString().replace(/\.\d{3}Z$/, "Z");

export function newId(prefix) {
  const b = new Uint8Array(10); crypto.getRandomValues(b);
  return prefix + "_" + Array.from(b, x => x.toString(36).padStart(2, "0")).join("").slice(0, 16);
}

export async function readJson(request) {
  const ct = (request.headers.get("Content-Type") || "").toLowerCase();
  if (!ct.startsWith("application/json")) throw new HttpError(415, "unsupported_media_type");
  const len = request.headers.get("Content-Length");
  if (len && /^\d+$/.test(len) && +len > MAX_BODY) throw new HttpError(413, "request_too_large");
  if (!request.body) throw new HttpError(400, "invalid_json");
  const reader = request.body.getReader(); const dec = new TextDecoder("utf-8", { fatal: true }); let used = 0; let s = "";
  try {
    for (;;) {
      const { value, done } = await reader.read();
      if (done) break;
      used += value.byteLength;
      if (used > MAX_BODY) throw new HttpError(413, "request_too_large");
      s += dec.decode(value, { stream: true });
    }
    s += dec.decode();
  } catch (e) { try { await reader.cancel(); } catch {} if (e instanceof HttpError) throw e; throw new HttpError(400, "invalid_json"); }
  let o; try { o = JSON.parse(s); } catch { throw new HttpError(400, "invalid_json"); }
  if (!o || typeof o !== "object" || Array.isArray(o)) throw new HttpError(400, "invalid_json");
  return o;
}

// ---------- validation (exported for tests) ----------
const EMAIL_RE = /^[A-Za-z0-9.!#$%&'*+/=?^_`{|}~-]+@[A-Za-z0-9](?:[A-Za-z0-9-]{0,61}[A-Za-z0-9])?(?:\.[A-Za-z0-9](?:[A-Za-z0-9-]{0,61}[A-Za-z0-9])?)+$/;
const CTRL_RE = /[\u0000-\u001f\u007f\u2028\u2029]/;
export function cleanEmail(v) {
  const s = typeof v === "string" ? v.trim().toLowerCase() : "";
  if (!s || s.length > 254 || CTRL_RE.test(s) || !EMAIL_RE.test(s)) throw new HttpError(400, "invalid_email");
  return s;
}
// Accepts "owner/repo", "github.com/owner/repo" or an https URL (no credentials, no private hosts by name).
export function cleanTarget(v, required = true) {
  let s = typeof v === "string" ? v.trim() : "";
  if (!s) { if (required) throw new HttpError(400, "invalid_target"); return null; }
  if (s.length > 300 || CTRL_RE.test(s) || /\s/.test(s)) throw new HttpError(400, "invalid_target");
  if (/^[\w.-]{1,39}\/[\w.-]{1,100}$/.test(s)) return "https://github.com/" + s.replace(/\.git$/, "");
  if (/^(www\.)?github\.com\//i.test(s)) s = "https://" + s;
  let u; try { u = new URL(s); } catch { throw new HttpError(400, "invalid_target"); }
  if (u.protocol !== "https:" || u.username || u.password || u.port && u.port !== "443") throw new HttpError(400, "invalid_target");
  const h = u.hostname.toLowerCase();
  if (!h.includes(".") || h === "localhost" || h.endsWith(".localhost") || h.endsWith(".local") || h.endsWith(".internal") || /^[\d.]+$/.test(h) || h.startsWith("[")) throw new HttpError(400, "invalid_target");
  u.hash = ""; u.search = "";
  return u.toString();
}
export function cleanText(v, max, code = "invalid_text") {
  if (v == null || v === "") return "";
  if (typeof v !== "string" || v.length > max) throw new HttpError(400, code);
  return v.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, "").trim();
}
export function cleanWhopId(v, required) {
  const s = typeof v === "string" ? v.trim() : "";
  if (!s) { if (required) throw new HttpError(400, "invalid_order_id"); return null; }
  if (!/^[A-Za-z0-9_-]{3,64}$/.test(s)) throw new HttpError(400, "invalid_order_id");
  return s;
}
// Ids Whop appends to the post-purchase redirect (optional). Unknown shapes are dropped, never rejected.
export function cleanWhopRefs(w) {
  const o = { payment: null, membership: null, checkout: null, plan: null, status: null };
  if (!w || typeof w !== "object") return o;
  const id = (v, re) => typeof v === "string" && re.test(v.trim()) ? v.trim() : null;
  o.payment = id(w.payment_id, /^(pay|R)_[A-Za-z0-9]{3,60}$/);
  o.membership = id(w.membership_id, /^mem_[A-Za-z0-9]{3,60}$/);
  o.checkout = id(w.checkout_id, /^chs_[A-Za-z0-9]{3,60}$/);
  o.plan = id(w.plan_id, /^plan_[A-Za-z0-9]{3,60}$/);
  o.status = id(w.status, /^[a-z_]{3,20}$/);
  return o;
}
const cleanLang = v => LANGS.includes(v) ? v : "es";
const cleanRef = v => typeof v === "string" && /^[a-z0-9][a-z0-9_-]{0,63}$/.test(v) ? v : "";

// ---------- abuse controls ----------
const memHits = new Map(); // per-isolate fallback when the Rate Limiting binding is absent (tests / local)
async function rateLimit(binding, key, limit = 5) {
  if (binding && typeof binding.limit === "function") {
    const { success } = await binding.limit({ key });
    if (!success) throw new HttpError(429, "rate_limited", { "Retry-After": "60" });
    return;
  }
  const t = Date.now(), w = 60000, e = memHits.get(key);
  if (!e || t - e.t > w) { memHits.set(key, { t, n: 1 }); return; }
  if (++e.n > limit) throw new HttpError(429, "rate_limited", { "Retry-After": "60" });
}
async function verifyTurnstile(env, token, ip) {
  if (!env.TURNSTILE_SECRET) return; // not configured: honeypot + origin + rate limit still apply
  if (typeof token !== "string" || !token || token.length > 2048) throw new HttpError(400, "captcha_required");
  const f = env.__fetchForTests || fetch;
  const body = new URLSearchParams({ secret: env.TURNSTILE_SECRET, response: token });
  if (ip) body.set("remoteip", ip);
  let ok = false;
  try { const r = await f("https://challenges.cloudflare.com/turnstile/v0/siteverify", { method: "POST", body }); ok = !!(await r.json()).success; } catch { ok = false; }
  if (!ok) throw new HttpError(400, "captcha_failed");
}

// Constant-time token check over SHA-256 digests.
async function digest(s) { return new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s))); }
export async function checkAdmin(request, env) {
  const expected = env.ADMIN_TOKEN;
  if (!expected || String(expected).length < 32) throw new HttpError(503, "admin_disabled");
  const h = request.headers.get("Authorization") || "";
  const got = h.startsWith("Bearer ") ? h.slice(7) : "";
  const [a, b] = await Promise.all([digest(got), digest(String(expected))]);
  let diff = 0; for (let i = 0; i < a.length; i++) diff |= a[i] ^ b[i];
  if (diff !== 0 || !got) throw new HttpError(401, "unauthorized");
}

async function logEvent(db, type, entityId, detail = "") {
  await db.prepare("INSERT INTO events (type, entity_id, detail, created_at) VALUES (?1, ?2, ?3, ?4)").bind(type, entityId ?? null, String(detail).slice(0, 200), now()).run();
}
async function planExists(db, plan) {
  if (typeof plan !== "string" || !/^[a-z0-9]{2,16}$/.test(plan)) return false;
  return !!(await db.prepare("SELECT id FROM services WHERE id = ?1 AND active = 1 AND kind != 'free'").bind(plan).first());
}

// Graceful degradation: a D1 quota/outage answers 503 "temporarily_unavailable" (the form then shows the mail fallback).
async function guard(fn) {
  try { return await fn(); } catch (e) {
    if (e instanceof HttpError) throw e;
    throw new HttpError(503, "temporarily_unavailable", { "Retry-After": "3600" });
  }
}
// ---------- public handlers ----------
async function publicPost(request, env, okOrigin, kind) {
  // Browser-only endpoints: the Origin must be the site (blocks cross-site form posts and naive scripts).
  if (!okOrigin) throw new HttpError(403, "forbidden_origin");
  const enabled = kind === "lead" ? flag(env.FEATURE_LEADS) : flag(env.FEATURE_ORDER_INTAKE);
  if (!enabled) throw new HttpError(503, "not_enabled");
  const ip = request.headers.get("CF-Connecting-IP") || "unknown";
  await rateLimit(env.RL_PUBLIC, kind + ":" + ip);
  const b = await readJson(request);
  // Honeypot: real visitors never see/fill the "website" field. Pretend success, store nothing.
  if (typeof b.website === "string" && b.website.trim() !== "") return { ok: true, id: newId(kind === "lead" ? "lead" : "ord") };
  if (b.consent !== true && b.consent !== "1") throw new HttpError(400, "consent_required");
  await verifyTurnstile(env, b.turnstile, ip);
  const email = cleanEmail(b.email);
  const lang = cleanLang(b.lang);
  const isTest = /@example\.(com|org|net)$/.test(email) ? 1 : 0; // reserved example domains (RFC 2606) are always QA rows
  const cv = String(env.CONSENT_VERSION || "unset").slice(0, 40);
  const db = env.DB;
  if (kind === "lead") {
    const target = cleanTarget(b.target, false);
    const score = Number.isInteger(b.score) && b.score >= 0 && b.score <= 100 ? b.score : null;
    const ref = cleanRef(b.ref) || "scan";
    const stack = STACKS.includes(b.stack) ? b.stack : inferStack(target);
    const intent = INTENTS.includes(b.intent) ? b.intent : "";
    // Quiz plan: exact match against the fixed allow-list, otherwise NULL (never free text).
    const recommended = typeof b.recommended_plan === "string" && PLAN_IDS.includes(b.recommended_plan) ? b.recommended_plan : null;
    const ls = leadScore({ scan: score, stack, intent, ref, target });
    const id = newId("lead"); const t = now();
    await guard(() => db.prepare("INSERT INTO leads (id,email,target,score,lang,ref,status,consent_version,is_test,created_at,updated_at,lead_score,stack,intent,recommended_plan) VALUES (?1,?2,?3,?4,?5,?6,'new',?7,?8,?9,?9,?10,?11,?12,?13)")
      .bind(id, email, target, score, lang, ref, cv, isTest, t, ls, stack, intent, recommended).run());
    await logEvent(db, "lead.created", id, "score:" + ls + (isTest ? ",test" : ""));
    return { ok: true, id };
  }
  const whop = cleanWhopId(b.order_id, true);
  const target = cleanTarget(b.target, true);
  const plan = typeof b.plan === "string" ? b.plan : "";
  if (!(await planExists(db, plan))) throw new HttpError(400, "invalid_plan");
  const notes = cleanText(b.notes, 1000, "invalid_notes");
  const dup = await db.prepare("SELECT id FROM orders WHERE whop_order_id = ?1").bind(whop).first();
  if (dup) throw new HttpError(409, "order_already_received");
  const wr = cleanWhopRefs(b.whop);
  const id = newId("ord"); const t = now();
  await db.prepare("INSERT INTO orders (id,whop_order_id,email,target,plan,status,notes,lang,source,consent_version,is_test,created_at,updated_at,whop_payment_id,whop_membership_id,whop_checkout_id,whop_plan_id,whop_status) VALUES (?1,?2,?3,?4,?5,'new',?6,?7,'intake_form',?8,?9,?10,?10,?11,?12,?13,?14,?15)")
    .bind(id, whop, email, target, plan, notes, lang, cv, isTest, t, wr.payment, wr.membership, wr.checkout, wr.plan, wr.status).run();
  await logEvent(db, "order.created", id, "intake_form" + (isTest ? ",test" : ""));
  return { ok: true, id };
}

// ---------- admin handlers ----------
function listParams(url, statuses) {
  const status = url.searchParams.get("status");
  if (status && !statuses.includes(status)) throw new HttpError(400, "invalid_status");
  const limit = Math.min(Math.max(parseInt(url.searchParams.get("limit") || "50", 10) || 50, 1), 200);
  const includeTest = url.searchParams.get("include_test") === "1";
  return { status, limit, includeTest };
}
async function adminList(db, table, url, statuses) {
  const { status, limit, includeTest } = listParams(url, statuses);
  const where = []; const args = [];
  if (status) { args.push(status); where.push(`status = ?${args.length}`); }
  if (!includeTest) where.push("is_test = 0");
  args.push(limit);
  const sql = `SELECT * FROM ${table}${where.length ? " WHERE " + where.join(" AND ") : ""} ORDER BY created_at DESC LIMIT ?${args.length}`;
  const r = await db.prepare(sql).bind(...args).all();
  return { ok: true, items: r.results || [] };
}
async function adminPatch(db, table, id, b, statuses) {
  const row = await db.prepare(`SELECT * FROM ${table} WHERE id = ?1`).bind(id).first();
  if (!row) throw new HttpError(404, "not_found");
  const sets = []; const args = [];
  if (b.status !== undefined) { if (!statuses.includes(b.status)) throw new HttpError(400, "invalid_status"); args.push(b.status); sets.push(`status = ?${args.length}`); }
  if (b.notes !== undefined) { args.push(cleanText(b.notes, 4000, "invalid_notes")); sets.push(`notes = ?${args.length}`); }
  if (table === "orders" && b.whop_order_id !== undefined) { args.push(cleanWhopId(b.whop_order_id, false)); sets.push(`whop_order_id = ?${args.length}`); }
  if (!sets.length) throw new HttpError(400, "nothing_to_update");
  args.push(now()); sets.push(`updated_at = ?${args.length}`);
  args.push(id);
  await db.prepare(`UPDATE ${table} SET ${sets.join(", ")} WHERE id = ?${args.length}`).bind(...args).run();
  const kind = table === "orders" ? "order" : "lead";
  if (b.status !== undefined && b.status !== row.status) await logEvent(db, kind + ".status", id, row.status + "->" + b.status);
  else await logEvent(db, kind + ".updated", id);
  return { ok: true, item: await db.prepare(`SELECT * FROM ${table} WHERE id = ?1`).bind(id).first() };
}
async function adminDelete(db, table, id) {
  const r = await db.prepare(`DELETE FROM ${table} WHERE id = ?1`).bind(id).run();
  const changes = r?.meta?.changes ?? 0;
  if (!changes) throw new HttpError(404, "not_found");
  await logEvent(db, (table === "orders" ? "order" : "lead") + ".deleted", id);
  return { ok: true, deleted: id };
}

async function handleAdmin(request, env, url) {
  await rateLimit(env.RL_ADMIN, "admin:" + (request.headers.get("CF-Connecting-IP") || "unknown"), 60);
  await checkAdmin(request, env);
  const db = env.DB; const m = request.method;
  const parts = url.pathname.split("/").filter(Boolean); // ["admin", resource, id?]
  const [, res, id] = parts;
  if (parts.length > 3 || (id && !/^(ord|lead)_[a-z0-9]{6,32}$/.test(id))) throw new HttpError(404, "not_found");
  if (res === "stats" && m === "GET" && !id) {
    const q = t => db.prepare(`SELECT status, COUNT(*) AS n FROM ${t} WHERE is_test = 0 GROUP BY status`).all();
    const [o, l] = await Promise.all([q("orders"), q("leads")]);
    const fold = r => Object.fromEntries((r.results || []).map(x => [x.status, x.n]));
    return { ok: true, orders: fold(o), leads: fold(l), flags: { leads: flag(env.FEATURE_LEADS), order_intake: flag(env.FEATURE_ORDER_INTAKE) }, version: VERSION };
  }
  if (res === "dashboard" && m === "GET" && !id) return dashboard(env, url);
  if (res === "export" && m === "GET" && !id) {
    const c = await exportCsv(env, url); if (!c) throw new HttpError(400, "invalid_kind");
    return new Response(c.body, { status: 200, headers: { ...SEC_HEADERS, "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": `attachment; filename="launchlatam-${c.kind}.csv"` } });
  }
  if (res === "kpis" && m === "POST" && !id) return upsertKpis(env, await readJson(request));
  if (res === "health-run" && m === "POST" && !id) return runHealth(env);
  if (res === "services" && m === "GET" && !id) return { ok: true, items: (await db.prepare("SELECT * FROM services ORDER BY sort").all()).results || [] };
  if (res === "events" && m === "GET" && !id) {
    const limit = Math.min(Math.max(parseInt(url.searchParams.get("limit") || "50", 10) || 50, 1), 500);
    return { ok: true, items: (await db.prepare("SELECT * FROM events ORDER BY id DESC LIMIT ?1").bind(limit).all()).results || [] };
  }
  if (res === "orders" || res === "leads") {
    const table = res, statuses = res === "orders" ? ORDER_STATUSES : LEAD_STATUSES;
    if (!id && m === "GET") return adminList(db, table, url, statuses);
    if (id && m === "GET") { const row = await db.prepare(`SELECT * FROM ${table} WHERE id = ?1`).bind(id).first(); if (!row) throw new HttpError(404, "not_found"); return { ok: true, item: row }; }
    if (id && m === "PATCH") return adminPatch(db, table, id, await readJson(request), statuses);
    if (id && m === "DELETE") return adminDelete(db, table, id);
    if (!id && m === "POST" && table === "orders") {
      // Team records a sale seen in Whop (dashboard/receipt). Same validation as the public form.
      const b = await readJson(request);
      const email = cleanEmail(b.email), target = cleanTarget(b.target, true), whop = cleanWhopId(b.whop_order_id, false);
      if (!(await planExists(db, b.plan))) throw new HttpError(400, "invalid_plan");
      const isTest = b.test === true ? 1 : 0;
      // Real customer rows wait for the approved privacy update (Cloudflare D1 as storage provider).
      if (!isTest && !flag(env.STORE_CUSTOMER_DATA)) throw new HttpError(503, "customer_data_disabled");
      if (whop && await db.prepare("SELECT id FROM orders WHERE whop_order_id = ?1").bind(whop).first()) throw new HttpError(409, "order_already_received");
      const oid = newId("ord"); const t = now();
      await db.prepare("INSERT INTO orders (id,whop_order_id,email,target,plan,status,notes,lang,source,consent_version,is_test,created_at,updated_at) VALUES (?1,?2,?3,?4,?5,'new',?6,?7,'admin',NULL,?8,?9,?9)")
        .bind(oid, whop, email, target, b.plan, cleanText(b.notes, 4000, "invalid_notes"), cleanLang(b.lang), isTest, t).run();
      await logEvent(db, "order.created", oid, "admin" + (isTest ? ",test" : ""));
      return { ok: true, id: oid };
    }
  }
  throw new HttpError(404, "not_found");
}

// ---------- router ----------
export async function handle(request, env) {
  const url = new URL(request.url);
  const origin = request.headers.get("Origin");
  const okOrigin = origin && allowedOrigins(env).includes(origin) ? origin : null;
  const p = url.pathname.replace(/\/+$/, "") || "/";
  try {
    if (p.startsWith("/admin/")) { const out = await handleAdmin(request, env, url); return out instanceof Response ? out : json(out); }
    if ((p === "/dashboard" || p === "/dashboard.js") && request.method === "GET") {
      const js = p === "/dashboard.js";
      return new Response(js ? DASH_JS : DASH_HTML, { status: 200, headers: { ...SEC_HEADERS, "Content-Type": js ? "text/javascript; charset=utf-8" : "text/html; charset=utf-8",
        "Content-Security-Policy": "default-src 'none'; script-src 'self'; style-src 'unsafe-inline'; connect-src 'self'; img-src 'self'; form-action 'none'; base-uri 'none'; frame-ancestors 'none'", "X-Robots-Tag": "noindex, nofollow" } });
    }
    if (request.method === "OPTIONS") {
      if (!["/lead", "/order-intake", "/config", "/catalog", "/health"].includes(p)) return json({ ok: false, error: "not_found" }, 404);
      return new Response(null, { status: okOrigin ? 204 : 403, headers: { ...SEC_HEADERS, ...cors(okOrigin) } });
    }
    if (p === "/health" && request.method === "GET") {
      let db = false; try { db = !!(await env.DB.prepare("SELECT 1 AS ok").first()); } catch {}
      return json({ ok: db, service: "launchlatam-api", version: VERSION, db }, db ? 200 : 503, okOrigin);
    }
    if (p === "/config" && request.method === "GET") {
      return json({ ok: true, lead_form: flag(env.FEATURE_LEADS), order_intake: flag(env.FEATURE_ORDER_INTAKE), turnstile_sitekey: env.TURNSTILE_SITEKEY || null }, 200, okOrigin, { "Cache-Control": "public, max-age=60" });
    }
    if (p === "/catalog" && request.method === "GET") {
      const r = await env.DB.prepare("SELECT id,name_es,name_pt,name_en,kind,price_usd,checkout_url FROM services WHERE active = 1 ORDER BY sort").all();
      return json({ ok: true, currency: "USD", items: r.results || [] }, 200, okOrigin, { "Cache-Control": "public, max-age=300" });
    }
    if ((p === "/lead" || p === "/order-intake") && request.method === "POST") {
      return json(await publicPost(request, env, okOrigin, p === "/lead" ? "lead" : "order"), 201, okOrigin);
    }
    if (["/lead", "/order-intake", "/health", "/config", "/catalog"].includes(p)) return json({ ok: false, error: "method_not_allowed" }, 405, okOrigin);
    if (p === "/") return json({ ok: true, service: "launchlatam-api", version: VERSION, docs: "https://github.com/rodrix91/launchlatam/tree/main/api" }, 200, okOrigin);
    return json({ ok: false, error: "not_found" }, 404, okOrigin);
  } catch (e) {
    if (e instanceof HttpError) return json({ ok: false, error: e.code }, e.status, p.startsWith("/admin/") ? null : okOrigin, e.extra || {});
    return json({ ok: false, error: "internal" }, 500, p.startsWith("/admin/") ? null : okOrigin);
  }
}

