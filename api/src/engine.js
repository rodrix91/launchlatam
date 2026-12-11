// LaunchLatam growth engine (2026-12-10): deterministic lead scoring, cron health checks, private executive
// dashboard data, CSV export and KPI snapshots. Free plan only, no dependencies, no paid APIs.
// Everything shown comes from D1, GoatCounter (if GC_TOKEN is set) or snapshots pushed by ops; missing data is null.

export const SITE = "https://launchlatam.pages.dev";
// Free-plan limits we design against (Cloudflare docs, Dec 2026). Usage counters that need the Cloudflare
// GraphQL API are not read (no API token in the Worker): the dashboard says so instead of guessing.
export const FREE_LIMITS = {
  workers_requests_per_day: 100000, workers_cpu_ms_per_request: 10, workers_subrequests_per_request: 50,
  cron_triggers_per_account: 5, d1_storage_bytes: 5e9, d1_rows_read_per_day: 5e6, d1_rows_written_per_day: 1e5,
};
export const HEALTH_TARGETS = [
  ["home-es", SITE + "/"], ["home-pt", SITE + "/pt/"], ["home-en", SITE + "/en/"], ["escaneo", SITE + "/escaneo/"],
  ["planes", SITE + "/planes/"], ["confianza", SITE + "/confianza/"], ["sitemap", SITE + "/sitemap.xml"],
  ["checkout-fix", "https://whop.com/checkout/plan_piOLtMVL76dAx"], ["checkout-l149", "https://whop.com/checkout/plan_UGMauz38tKkaT"],
  ["checkout-l299", "https://whop.com/checkout/plan_t6dbTisrUWPgl"], ["checkout-l499", "https://whop.com/checkout/plan_K1J2c5WGRJ8Yc"],
  ["checkout-m29", "https://whop.com/checkout/plan_n0Z3I4XdzCcu2"], ["checkout-m79", "https://whop.com/checkout/plan_7wGfi5iJUIHOB"],
  ["store", "https://whop.com/launchlatam-f782"],
];
const HEALTH_KEEP_DAYS = 30;

// ---------- lead scoring (0-100, deterministic, documented in api/README.md) ----------
export const STACKS = ["lovable", "bolt", "supabase", "cursor", "replit", "v0", "other"];
export const INTENTS = ["launch", "fix", "maintenance", "unsure"];
// Plans the /planes/ quiz can recommend. Same stable ids as services.id and the quiz keys (site/assets/plan.js). Allow-list for leads.recommended_plan.
export const PLAN_IDS = ["fix", "l149", "l299", "l499", "m29", "m79"];
export function inferStack(target) {
  const t = String(target || "").toLowerCase();
  if (/lovable\.(app|dev)|lovableproject\.com/.test(t)) return "lovable";
  if (/bolt\.new|\.bolt\.host/.test(t)) return "bolt";
  if (/\.replit\.(app|dev)/.test(t)) return "replit";
  if (/\.v0\.(app|dev)|v0\.dev/.test(t)) return "v0";
  if (/supabase/.test(t)) return "supabase";
  return "";
}
export function leadScore({ scan = null, stack = "", intent = "", ref = "", target = null } = {}) {
  let s = Number.isInteger(scan) && scan >= 0 && scan <= 100 ? Math.round((100 - scan) * 0.35) : 5; // need: up to 35
  s += { lovable: 20, bolt: 20, supabase: 20, cursor: 15, replit: 15, v0: 15, other: 5 }[stack] ?? 0;   // fit: up to 20
  s += { launch: 25, fix: 20, maintenance: 15, unsure: 5 }[intent] ?? 0;                                  // intent: up to 25
  s += /^(lp|sample|plan)-/.test(ref) ? 15 : ref === "scan" ? 10 : /^(blog|dir)-/.test(ref) ? 8 : 0;     // source: up to 15
  s += target ? 5 : 0;                                                                                     // has app/repo: 5
  return Math.max(0, Math.min(100, s));
}

// ---------- health checks (cron) ----------
export async function runHealth(env, fetchImpl) {
  const f = fetchImpl || env.__fetchForTests || fetch;
  const db = env.DB;
  const runId = "hc_" + new Date().toISOString().replace(/[-:TZ.]/g, "").slice(0, 14);
  const results = await Promise.all(HEALTH_TARGETS.map(async ([name, url]) => {
    const t0 = Date.now(); let status = 0;
    try {
      const r = await f(url, { method: "GET", redirect: "manual", headers: { "User-Agent": "launchlatam-health/1.0 (+https://launchlatam.pages.dev/confianza/)" }, signal: AbortSignal.timeout(10000) });
      status = r.status; try { await r.body?.cancel(); } catch {}
    } catch { status = 0; }
    return { name, url, status, ms: Date.now() - t0, ok: status >= 200 && status < 400 ? 1 : 0 };
  }));
  let dbOk = 0; try { dbOk = (await db.prepare("SELECT 1 AS ok").first()) ? 1 : 0; } catch {}
  results.push({ name: "d1", url: "d1://launchlatam-db", status: dbOk ? 200 : 0, ms: 0, ok: dbOk });
  const failed = results.filter(r => !r.ok).map(r => r.name);
  try {
    const stmts = results.map(r => db.prepare("INSERT INTO health_checks (run_id,name,url,status,ms,ok) VALUES (?1,?2,?3,?4,?5,?6)").bind(runId, r.name, r.url, r.status, r.ms, r.ok));
    if (db.batch) await db.batch(stmts); else for (const s of stmts) await s.run();
    const cutoff = new Date(Date.now() - HEALTH_KEEP_DAYS * 864e5).toISOString().slice(0, 19) + "Z";
    await db.prepare("DELETE FROM health_checks WHERE created_at < ?1").bind(cutoff).run();
    await db.prepare("INSERT INTO events (type, entity_id, detail, created_at) VALUES ('health.run', ?1, ?2, ?3)")
      .bind(runId, (failed.length ? "fail:" + failed.join(",") : "ok:" + results.length).slice(0, 200), new Date().toISOString().slice(0, 19) + "Z").run();
  } catch { /* graceful degradation: D1 quota/outage must never crash the cron */ }
  return { run_id: runId, checked: results.length, failed, results };
}

// ---------- GoatCounter (optional; only if GC_TOKEN secret exists) ----------
async function gcGet(env, path, params) {
  const f = env.__fetchForTests || fetch;
  const u = new URL("https://" + (env.GOATCOUNTER_CODE || "launchlatam") + ".goatcounter.com/api/v0" + path);
  for (const [k, v] of Object.entries(params || {})) u.searchParams.set(k, v);
  let st = 0;
  for (let i = 0; i < 3; i++) { // GoatCounter sometimes answers a transient 404 on /stats/* (seen in ops/gc_kpis.py): retry with backoff
    const r = await f(u.toString(), { headers: { Authorization: "Bearer " + env.GC_TOKEN, Accept: "application/json", "Content-Type": "application/json" }, signal: AbortSignal.timeout(8000) });
    if (r.ok) return r.json();
    st = r.status; try { await r.body?.cancel(); } catch {}
    if (![404, 429, 500, 502, 503].includes(st)) break;
    await new Promise(res => setTimeout(res, 400 * (i + 1)));
  }
  throw new Error("gc " + st);
}
// Traffic exclusions for the dashboard (2026-12-10, QA Inti). GoatCounter's /stats/total is gross: it also counts
// events and includes paths of another project served under the same site (/rodrix-agent-kits*) and old QA/diagnostic
// paths. We page /stats/hits (which separates pageviews from events) and subtract those paths, so "visits" = pageviews
// of LaunchLatam only. GoatCounter's stats API does not expose the user agent, so headless/Playwright/Lighthouse runs
// on real LaunchLatam paths cannot be told apart here; the scoreboard (ops) keeps the documented per-day QA exclusions.
export const EXCLUDED_PATH_PREFIXES = ["/rodrix-agent-kits"];          // another project on the same GoatCounter site
export const QA_PATHS = ["/inti-diag-test", "/launchlatam", "/launchlatam/pt", "/launchlatam/escaneo"]; // QA/diagnostic (ops/tools/gc_kpis.py TEST_EXCLUSIONS, 2026-11-16)
const normPath = (p, isEvent) => {
  let s = String(p || "").trim();
  if (isEvent) return s.replace(/^\//, "");
  if (s !== "/" ) s = s.replace(/\/+$/, "");
  return s || "/";
};
export function excludedReason(path, isEvent) {
  if (isEvent) return null;
  const p = normPath(path, false);
  if (EXCLUDED_PATH_PREFIXES.some(x => p === x || p.startsWith(x + "/"))) return "rodrix-agent-kits";
  if (QA_PATHS.includes(p)) return "qa";
  return null;
}
async function gcHitsAll(env, start, end) {
  const hits = []; const seen = new Set();
  for (let i = 0; i < 20; i++) {
    const params = { start, end, limit: "100" };
    if (seen.size) params.exclude_paths = [...seen].sort().join(","); // one comma-separated list (repeated params keep only the first)
    const d = await gcGet(env, "/stats/hits", params);
    const batch = (d.hits || []).filter(h => !seen.has(String(h.path_id)));
    hits.push(...batch); for (const h of batch) seen.add(String(h.path_id));
    if (!d.more || !batch.length) break;
  }
  return hits;
}
export function summarizeHits(hits) {
  const out = { visits: 0, events: 0, excluded: { "rodrix-agent-kits": 0, qa: 0 }, pages: [], event_counts: [] };
  for (const h of hits || []) {
    const n = Number(h.count) || 0;
    if (h.event) { out.events += n; out.event_counts.push({ name: normPath(h.path, true), count: n }); continue; }
    const why = excludedReason(h.path, false);
    if (why) { out.excluded[why] += n; continue; }
    out.visits += n; out.pages.push({ path: h.path, count: n });
  }
  out.pages.sort((a, b) => b.count - a.count); out.pages = out.pages.slice(0, 15);
  out.event_counts.sort((a, b) => b.count - a.count);
  return out;
}
async function traffic(env, days) {
  if (!env.GC_TOKEN) return { connected: false, note: "sin datos aún: GoatCounter no conectado (falta el secreto GC_TOKEN)" };
  const end = new Date(); const start = new Date(end - days * 864e5); const prev = new Date(start - days * 864e5);
  const iso = d => d.toISOString().slice(0, 19) + "Z";
  try {
    const cur = summarizeHits(await gcHitsAll(env, iso(start), iso(end)));   // sequential: GoatCounter rate limit
    const old = await gcHitsAll(env, iso(prev), iso(start)).then(summarizeHits).catch(() => null);
    const refs = await gcGet(env, "/stats/toprefs", { start: iso(start), end: iso(end), limit: "10" }).catch(() => ({}));
    const ex = cur.excluded;
    return { connected: true, source: `GoatCounter API en vivo · visitas = páginas vistas de LaunchLatam; excluidas ${ex["rodrix-agent-kits"]} de /rodrix-agent-kits* y ${ex.qa} de QA/diagnóstico (el navegador headless no se distingue en la API)`,
      days, visits: cur.visits, visits_prev: old ? old.visits : null, events: cur.events,
      excluded: { rodrix_agent_kits: ex["rodrix-agent-kits"], qa: ex.qa, total: ex["rodrix-agent-kits"] + ex.qa },
      refs: (refs.stats || []).map(s => ({ name: s.name || "(directo)", count: s.count })), pages: cur.pages, event_counts: cur.event_counts };
  } catch (e) { return { connected: true, error: "GoatCounter no respondió (" + String(e.message || e).slice(0, 40) + ")" }; }
}

// ---------- Whop live (read-only; only if the WHOP_API_KEY secret exists) ----------
// GET-only calls to the current Whop REST API (https://api.whop.com/api/v1), always filtered by
// account_id = LaunchLatam (biz_YSCoOO900PaK57). Before reading anything we ask GET /accounts/me which business the
// key belongs to; if it is not LaunchLatam (e.g. Stack Registry) we stop and read nothing else.
export const WHOP_ACCOUNT = "biz_YSCoOO900PaK57";
const WHOP_API = "https://api.whop.com/api/v1";
const WHOP_TTL_S = 600;
let whopMem = null; // per-isolate fallback cache
export function _resetWhopCache() { whopMem = null; }
async function whopGet(env, path, params) {
  const f = env.__fetchForTests || fetch;
  const u = new URL(WHOP_API + path);
  for (const [k, v] of Object.entries(params || {})) u.searchParams.set(k, v);
  const r = await f(u.toString(), { method: "GET", headers: { Authorization: "Bearer " + env.WHOP_API_KEY, Accept: "application/json" }, signal: AbortSignal.timeout(8000) });
  let body = null; try { body = await r.json(); } catch {}
  return { status: r.status, body };
}
const whopErr = (label, res) => {
  const msg = res.body?.error?.message ? String(res.body.error.message).slice(0, 120) : "";
  if (res.status === 401) return label + ": clave de Whop inválida (401)";
  if (res.status === 403) return label + ": la clave no tiene permiso de lectura" + (msg ? " (" + msg + ")" : " (403)");
  return label + ": Whop respondió " + res.status + (msg ? " (" + msg + ")" : "");
};
const amt = a => { // Whop money object {amount:"12.34",currency:"usd"} or plain number
  if (a == null) return null;
  if (typeof a === "object") { const n = Number(a.amount); return Number.isFinite(n) ? { n, cur: String(a.currency || "").toLowerCase() } : null; }
  const n = Number(a); return Number.isFinite(n) ? { n, cur: "usd" } : null;
};
async function whopList(env, path) {
  const items = []; let after = null, total = null;
  for (let page = 0; page < 10; page++) {
    const res = await whopGet(env, path, { account_id: WHOP_ACCOUNT, first: "100", ...(after ? { after } : {}) });
    if (res.status !== 200 || !Array.isArray(res.body?.data)) return { ok: false, error: whopErr(path.slice(1), res), status: res.status };
    for (const x of res.body.data) {
      const acc = x.account_id || x.company_id || x.company?.id || x.account?.id;
      if (acc && acc !== WHOP_ACCOUNT) continue; // never mix in another business
      items.push(x);
    }
    const pi = res.body.page_info || {};
    if (pi.total_count != null) total = pi.total_count;
    if (!pi.has_next_page || !pi.end_cursor) return { ok: true, items, truncated: false, total };
    after = pi.end_cursor;
  }
  return { ok: true, items, truncated: true, total };
}
export async function whopLive(env) {
  if (!env.WHOP_API_KEY) return { connected: false, note: "no conectado: el Worker no tiene credenciales de Whop (las ventas de Whop llegan vía scoreboard.csv)" };
  const now = Date.now();
  if (whopMem && now - whopMem.t < WHOP_TTL_S * 1000) return { ...whopMem.v, cached: true };
  const cache = typeof caches !== "undefined" ? caches.default : null;
  const ck = new Request("https://launchlatam-api.internal/whop-live/" + WHOP_ACCOUNT);
  if (cache) { try { const hit = await cache.match(ck); if (hit) { const v = await hit.json(); whopMem = { t: now, v }; return { ...v, cached: true }; } } catch {} }
  const out = { connected: true, account_id: WHOP_ACCOUNT, source: "Whop API v1 en vivo (solo lectura), caché 10 min", fetched_at: iso(new Date()),
    payments: null, memberships: null, revenue_usd: null, refunded_usd: null, error: null };
  try {
    const me = await whopGet(env, "/accounts/me");
    const owner = me.status === 200 ? me.body?.id : null;
    if (owner && owner !== WHOP_ACCOUNT) {
      out.error = "la clave WHOP_API_KEY pertenece a otro negocio de Whop (" + owner + "), no a LaunchLatam; no se leyó nada";
      out.wrong_account = true;
    } else {
      const [pay, mem] = await Promise.all([whopList(env, "/payments"), whopList(env, "/memberships")]);
      const errs = [];
      if (pay.ok) {
        const paid = pay.items.filter(p => p.status === "paid" || (p.paid_at && !["draft", "void", "open"].includes(p.status)));
        let gross = 0, refunded = 0, other = 0;
        for (const p of paid) {
          const a = amt(p.amount_charged) || amt(p.total) || amt(p.final_amount) || amt(p.subtotal);
          const rf = amt(p.refunded_amount);
          if (a && a.cur && a.cur !== "usd") { other++; continue; }
          gross += a ? a.n : 0;
          if (rf && (!rf.cur || rf.cur === "usd")) refunded += rf.n;
        }
        out.payments = { total: pay.items.length, paid: paid.length, truncated: pay.truncated, non_usd: other };
        out.revenue_usd = Math.round((gross - refunded) * 100) / 100; out.refunded_usd = Math.round(refunded * 100) / 100;
      } else errs.push(pay.error);
      if (mem.ok) {
        const active = mem.items.filter(m => ["active", "trialing", "completed"].includes(m.status)).length;
        out.memberships = { total: mem.items.length, active, truncated: mem.truncated };
      } else errs.push(mem.error);
      if (errs.length) out.error = errs.join(" · ");
    }
  } catch (e) { out.error = "Whop no respondió (" + String(e.message || e).slice(0, 60) + ")"; }
  // Cache successes and permission errors alike for 10 min (limits Whop calls); network failures are not cached.
  if (!/no respondió/.test(out.error || "")) {
    whopMem = { t: now, v: out };
    if (cache) { try { await cache.put(ck, new Response(JSON.stringify(out), { headers: { "Content-Type": "application/json", "Cache-Control": "max-age=" + WHOP_TTL_S } })); } catch {} }
  }
  return out;
}

// ---------- dashboard data ----------
const iso = d => d.toISOString().slice(0, 19) + "Z";
export async function dashboard(env, url) {
  const db = env.DB;
  const days = Math.min(Math.max(parseInt(url.searchParams.get("days") || "30", 10) || 30, 1), 365);
  const since = iso(new Date(Date.now() - days * 864e5));
  const errors = [];
  const all = async (sql, ...a) => { try { const st = db.prepare(sql); return (await (a.length ? st.bind(...a) : st).all()).results || []; } catch (e) { errors.push(sql.slice(0, 40) + ": " + String(e.message || e).slice(0, 120)); return []; } };
  const [leads, leadStatus, orders, orderStatus, revenue, events, healthLast, uptime, kpis, counts, health24] = await Promise.all([
    all("SELECT id,email,target,score,lead_score,stack,intent,recommended_plan,lang,ref,status,created_at FROM leads WHERE is_test=0 AND lower(email) NOT LIKE 'qa+%' AND created_at>=?1 ORDER BY COALESCE(lead_score,0) DESC, created_at DESC LIMIT 100", since),
    all("SELECT status, COUNT(*) AS n FROM leads WHERE is_test=0 AND lower(email) NOT LIKE 'qa+%' GROUP BY status"),
    all("SELECT o.id,o.plan,o.status,o.lang,o.created_at,o.whop_order_id,s.price_usd FROM orders o LEFT JOIN services s ON s.id=o.plan WHERE o.is_test=0 AND o.created_at>=?1 ORDER BY o.created_at DESC LIMIT 50", since),
    all("SELECT status, COUNT(*) AS n FROM orders WHERE is_test=0 GROUP BY status"),
    all("SELECT o.plan, COUNT(*) AS n, SUM(s.price_usd) AS usd FROM orders o JOIN services s ON s.id=o.plan WHERE o.is_test=0 AND o.status NOT IN ('refunded','cancelled') AND o.created_at>=?1 GROUP BY o.plan", since),
    all("SELECT id,type,entity_id,detail,created_at FROM events WHERE NOT ((type='lead.created' AND ((',' || detail || ',') LIKE '%,test,%' OR entity_id IN (SELECT id FROM leads WHERE is_test=1 OR lower(email) LIKE 'qa+%'))) OR (type='order.created' AND (detail LIKE '%test%' OR entity_id IN (SELECT id FROM orders WHERE is_test=1)))) ORDER BY id DESC LIMIT 100"),
    all("SELECT name,url,status,ms,ok,created_at FROM health_checks WHERE run_id=(SELECT run_id FROM health_checks ORDER BY id DESC LIMIT 1) ORDER BY name"),
    all("SELECT name, ROUND(100.0*SUM(ok)/COUNT(*),1) AS pct, COUNT(*) AS n FROM health_checks WHERE created_at>=?1 GROUP BY name ORDER BY name", iso(new Date(Date.now() - 7 * 864e5))),
    all("SELECT k.day,k.kpi,k.value_7d,k.goal_7d,k.total,k.source FROM kpi_snapshots k ORDER BY k.day DESC, k.kpi LIMIT 400"),
    all("SELECT (SELECT COUNT(*) FROM leads) AS leads, (SELECT COUNT(*) FROM orders) AS orders, (SELECT COUNT(*) FROM events) AS events, (SELECT COUNT(*) FROM health_checks) AS health_checks, (SELECT COUNT(*) FROM kpi_snapshots) AS kpi_snapshots, (SELECT COUNT(*) FROM services) AS services"),
    all("SELECT COUNT(*) AS runs FROM events WHERE type='health.run' AND created_at>=?1", iso(new Date(Date.now() - 864e5))),
  ]);
  let dbSize = null; try { const r = await db.prepare("SELECT 1").run(); dbSize = r?.meta?.size_after ?? null; } catch {}
  const latest = {}; for (const k of kpis) if (!latest[k.kpi]) latest[k.kpi] = k;
  const fold = r => Object.fromEntries(r.map(x => [x.status, x.n]));
  const qualified = leads.filter(l => (l.lead_score ?? 0) >= 60).length;
  const revUsd = revenue.reduce((a, r) => a + (r.usd || 0), 0); const nOrders = revenue.reduce((a, r) => a + r.n, 0);
  let whop; try { whop = await whopLive(env); } catch (e) { whop = { connected: !!env.WHOP_API_KEY, error: "Whop: " + String(e.message || e).slice(0, 60) }; }
  let tr; try { tr = await traffic(env, days); } catch (e) { tr = { connected: !!env.GC_TOKEN, error: "GoatCounter: " + String(e.message || e).slice(0, 60) }; }
  const visits = tr.visits ?? null;
  const failing = healthLast.filter(h => !h.ok).map(h => h.name);
  const actions = [];
  if (failing.length) actions.push("Revisar chequeos caídos: " + failing.join(", "));
  const newLeads = leads.filter(l => l.status === "new");
  if (newLeads.length) actions.push(`Contactar ${newLeads.length} lead(s) nuevo(s), empezando por el de mayor puntaje`);
  const newOrders = orders.filter(o => o.status === "new");
  if (newOrders.length) actions.push(`Atender ${newOrders.length} pedido(s) nuevo(s) (pedir acceso al repo)`);
  if (visits !== null && visits < 100) actions.push("Tráfico bajo (" + visits + " visitas en " + days + " días): priorizar distribución (directorios, contenido, comunidades)");
  if (!healthLast.length) actions.push("Sin chequeos de salud aún: el cron corre cada 6 h");
  return {
    ok: true, generated_at: iso(new Date()), days,
    overview: { visits, visits_prev: tr.visits_prev ?? null, leads_period: leads.length, leads_qualified: qualified,
      orders_period: nOrders, revenue_usd_d1: nOrders ? revUsd : 0, aov_usd: nOrders ? Math.round(revUsd / nOrders * 100) / 100 : null,
      lead_rate_pct: visits ? Math.round(1000 * leads.length / visits) / 10 : null, order_rate_pct: visits ? Math.round(1000 * nOrders / visits) / 10 : null },
    revenue: { d1_orders: revenue, note: "Ingresos según pedidos registrados en D1 (formulario post-compra o carga manual del equipo), precio de lista; no incluye ventas de Whop sin formulario.",
      whop_live: whop,
      scoreboard: { ventas: latest.ventas || null, ingresos_usd: latest.ingresos_usd || null, mrr_usd: latest.mrr_usd || null } },
    leads: { by_status: fold(leadStatus), items: leads }, orders: { by_status: fold(orderStatus), items: orders },
    traffic: tr, kpis: { latest, history: kpis },
    health: { last: healthLast, uptime_7d: uptime, runs_24h: health24[0]?.runs ?? 0, schedule: "cada 6 h (cron 0 */6 * * *)" },
    resources: { plan: "Cloudflare Workers Free + D1 Free (sin facturación)", cost_usd: 0, limits: FREE_LIMITS, d1_rows: counts[0] || {}, d1_size_bytes: dbSize,
      note: "Consumo diario de requests/filas: no expuesto (requiere token de API de Cloudflare); ver panel de Cloudflare. Con el volumen actual el uso es <1% de cada límite." },
    automations: [
      { name: "Chequeo de salud (sitio + 7 checkouts + tienda + D1)", where: "Worker cron launchlatam-api", schedule: "0 */6 * * *", last: healthLast[0]?.created_at || null },
      { name: "Respaldo D1", where: "D1 Time Travel (incluido en Free, 7 días) + export manual ops", schedule: "continuo", last: null },
      { name: "KPIs semanales (GoatCounter/Whop → scoreboard.csv → D1)", where: "ops/push_kpis.py (box)", schedule: "con cada scoreboard", last: kpis[0]?.day || null },
    ],
    events, actions, errors,
  };
}

// ---------- CSV export ----------
const csvCell = v => { const s = v == null ? "" : String(v); return /[",\n\r]/.test(s) || /^[=+\-@\t]/.test(s) ? '"' + (/^[=+\-@\t]/.test(s) ? "'" : "") + s.replace(/"/g, '""') + '"' : s; };
export async function exportCsv(env, url) {
  const kind = url.searchParams.get("kind") || "leads";
  const q = {
    leads: "SELECT id,created_at,email,target,score,lead_score,stack,intent,recommended_plan,ref,lang,status FROM leads WHERE is_test=0 AND lower(email) NOT LIKE 'qa+%' ORDER BY created_at DESC",
    orders: "SELECT id,created_at,plan,status,lang,whop_order_id,target FROM orders WHERE is_test=0 ORDER BY created_at DESC",
    health: "SELECT created_at,run_id,name,status,ms,ok FROM health_checks ORDER BY id DESC LIMIT 5000",
    events: "SELECT id,created_at,type,entity_id,detail FROM events WHERE NOT ((type='lead.created' AND ((',' || detail || ',') LIKE '%,test,%' OR entity_id IN (SELECT id FROM leads WHERE is_test=1 OR lower(email) LIKE 'qa+%'))) OR (type='order.created' AND (detail LIKE '%test%' OR entity_id IN (SELECT id FROM orders WHERE is_test=1)))) ORDER BY id DESC LIMIT 5000",
    kpis: "SELECT day,kpi,value_7d,goal_7d,total,source FROM kpi_snapshots ORDER BY day DESC, kpi",
  }[kind];
  if (!q) return null;
  const rows = (await env.DB.prepare(q).all()).results || [];
  const cols = rows.length ? Object.keys(rows[0]) : q.replace(/^SELECT (.+?) FROM.*$/s, "$1").split(",");
  return { kind, body: [cols.join(","), ...rows.map(r => cols.map(c => csvCell(r[c])).join(","))].join("\r\n") + "\r\n" };
}

// ---------- KPI snapshots (pushed by ops/push_kpis.py) ----------
export async function upsertKpis(env, b) {
  const items = Array.isArray(b.items) ? b.items.slice(0, 500) : [];
  const num = v => (v === null || v === "" || v === undefined) ? null : (Number.isFinite(+v) ? +v : NaN);
  let n = 0;
  for (const it of items) {
    if (!it || !/^\d{4}-\d{2}-\d{2}$/.test(it.day || "") || !/^[a-z0-9_]{2,40}$/.test(it.kpi || "")) continue;
    const v = [num(it.value_7d), num(it.goal_7d), num(it.total)]; if (v.some(Number.isNaN)) continue;
    await env.DB.prepare("INSERT INTO kpi_snapshots (day,kpi,value_7d,goal_7d,total,source,updated_at) VALUES (?1,?2,?3,?4,?5,?6,?7) ON CONFLICT(day,kpi) DO UPDATE SET value_7d=excluded.value_7d, goal_7d=excluded.goal_7d, total=excluded.total, source=excluded.source, updated_at=excluded.updated_at")
      .bind(it.day, it.kpi, v[0], v[1], v[2], String(it.source || "scoreboard.csv").slice(0, 60), iso(new Date())).run();
    n++;
  }
  return { ok: true, upserted: n };
}
