// Offline tests: dashboard traffic excludes /rodrix-agent-kits* and QA/diagnostic paths; leads/events exclude QA rows.
import test from "node:test";
import assert from "node:assert/strict";
import worker from "../src/index.js";
import { excludedReason, summarizeHits } from "../src/engine.js";
import { makeDB } from "./d1shim.mjs";

const TOKEN = "k".repeat(48);
const env = (o = {}) => ({ DB: makeDB(), ALLOWED_ORIGINS: "https://launchlatam.pages.dev", ADMIN_TOKEN: TOKEN, ...o });
const dash = async e => (await worker.fetch(new Request("https://api.example/admin/dashboard?days=30", { headers: { Authorization: "Bearer " + TOKEN } }), e)).json();
const J = (b, s = 200) => new Response(JSON.stringify(b), { status: s, headers: { "Content-Type": "application/json" } });

test("excludedReason: /rodrix-agent-kits and subpaths, QA paths, not lookalikes or events", () => {
  assert.equal(excludedReason("/rodrix-agent-kits", false), "rodrix-agent-kits");
  assert.equal(excludedReason("/rodrix-agent-kits/", false), "rodrix-agent-kits");
  assert.equal(excludedReason("/rodrix-agent-kits/kits/agent-config-hygiene-kit/start", false), "rodrix-agent-kits");
  assert.equal(excludedReason("/rodrix-agent-kitsx", false), null);
  assert.equal(excludedReason("/inti-diag-test", false), "qa");
  assert.equal(excludedReason("/launchlatam/escaneo/", false), "qa");
  assert.equal(excludedReason("/planes/", false), null);
  assert.equal(excludedReason("/", false), null);
  assert.equal(excludedReason("scan_run", true), null);
});

test("summarizeHits: visits = LaunchLatam pageviews only; events counted apart", () => {
  const s = summarizeHits([
    { path: "/", count: 9, event: false }, { path: "/rodrix-agent-kits", count: 2, event: false },
    { path: "/rodrix-agent-kits/pricing", count: 1, event: false }, { path: "/inti-diag-test", count: 1, event: false },
    { path: "/en", count: 1, event: false }, { path: "scan_run", count: 1, event: true },
  ]);
  assert.equal(s.visits, 10); assert.equal(s.events, 1);
  assert.deepEqual(s.excluded, { "rodrix-agent-kits": 3, qa: 1 });
  assert.deepEqual(s.pages.map(p => p.path), ["/", "/en"]);
});

test("dashboard traffic: pages /stats/hits, excludes kits + QA, previous period too", async () => {
  const calls = [];
  const cur = [{ path: "/", count: 9, event: false, path_id: 1 }, { path: "/rodrix-agent-kits", count: 2, event: false, path_id: 2 },
    { path: "/rodrix-agent-kits/compare", count: 1, event: false, path_id: 3 }, { path: "scan_run", count: 1, event: true, path_id: 4 }];
  const prev = [{ path: "/pt", count: 4, event: false, path_id: 1 }, { path: "/inti-diag-test", count: 1, event: false, path_id: 5 }];
  let n = 0;
  const f = async (u) => {
    const url = new URL(u); calls.push(url.pathname);
    if (url.pathname.endsWith("/stats/hits")) { n++; return J({ hits: n === 1 ? cur : prev, more: false }); }
    if (url.pathname.endsWith("/stats/toprefs")) return J({ stats: [{ name: "", count: 5 }] });
    return J({}, 404);
  };
  const d = await dash(env({ GC_TOKEN: "gc-test-not-real", __fetchForTests: f }));
  assert.equal(d.traffic.connected, true);
  assert.equal(d.traffic.visits, 9); assert.equal(d.overview.visits, 9);
  assert.equal(d.traffic.visits_prev, 4);
  assert.deepEqual(d.traffic.excluded, { rodrix_agent_kits: 3, qa: 0, total: 3 });
  assert.ok(!calls.some(p => p.endsWith("/stats/total")), "no longer uses gross /stats/total");
  assert.ok(!JSON.stringify(d).includes("gc-test-not-real"));
});

test("dashboard: qa+ leads and QA lead/order events are hidden even if is_test were 0", async () => {
  const e = env();
  const t = "2026-12-10T12:00:00Z";
  e.DB.raw.prepare("INSERT INTO leads (id,email,status,is_test,created_at,updated_at) VALUES ('lead_qa000001','QA+x@example.org','new',0,?,?)").run(t, t);
  e.DB.raw.prepare("INSERT INTO leads (id,email,status,is_test,created_at,updated_at) VALUES ('lead_real0001','cliente@correo.com','new',0,?,?)").run(t, t);
  e.DB.raw.prepare("INSERT INTO events (type,entity_id,detail,created_at) VALUES ('lead.created','lead_t1','score:65,test',?)").run(t);
  e.DB.raw.prepare("INSERT INTO events (type,entity_id,detail,created_at) VALUES ('lead.created','lead_real0001','score:40',?)").run(t);
  const d = await dash(e);
  assert.deepEqual(d.leads.items.map(l => l.id), ["lead_real0001"]);
  const ids = d.events.filter(x => x.type === "lead.created").map(x => x.entity_id);
  assert.deepEqual(ids, ["lead_real0001"]);
});

test("dashboard events: legacy QA rows with detail exactly 'test' (deleted leads) are hidden too", async () => {
  const e = env();
  e.DB.raw.prepare("INSERT INTO events (type,entity_id,detail,created_at) VALUES ('lead.created','lead_old001','test','2026-12-01T00:11:50Z')").run();
  e.DB.raw.prepare("INSERT INTO events (type,entity_id,detail,created_at) VALUES ('lead.created','lead_real002','score:40','2026-12-01T00:12:50Z')").run();
  const d = await dash(e);
  assert.deepEqual(d.events.filter(x => x.type === "lead.created").map(x => x.entity_id), ["lead_real002"]);
});
