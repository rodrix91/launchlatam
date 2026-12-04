// Growth push 2026-12-03 QA: service landing pages (landings.py). Usage: node qa_landing.js local|live
// local: serves ./site under the real origin; GitHub + Worker mocked. live: real site, real Worker (CORS from blog pages),
// GitHub mocked except for one real repo scan (keeps the 60/h unauthenticated quota). GoatCounter always stubbed.
const { chromium } = require('playwright'); const fs = require('fs'); const path = require('path');
const { isScanJsUrl, isScanJsRel, sampleRefFromPath, sampleClean, SAMPLE_LABEL, SAMPLE_DISC } = require('./qa_util');
const MODE = process.argv[2] || 'local'; const BASE = (process.env.BASE || 'https://launchlatam.pages.dev').replace(/\/$/, ''); const BASE_PATH = new URL(BASE).pathname.replace(/\/$/, ''); const ORIGIN = new URL(BASE).origin; const stripBase = p => (BASE_PATH && p.startsWith(BASE_PATH) ? p.slice(BASE_PATH.length) : p) || '/'; const SITE = path.join(__dirname, '..', 'site');
const WORKER = 'https://launchlatam-urlscan.rodrixlabs-launchlatam-cloudflare.workers.dev';
const FIX = 'https://whop.com/checkout/plan_piOLtMVL76dAx';
const PLANS = ['piOLtMVL76dAx', 'UGMauz38tKkaT', 't6dbTisrUWPgl', 'K1J2c5WGRJ8Yc', 'n0Z3I4XdzCcu2', '7wGfi5iJUIHOB', '7H8t4KYzcCwLS']; // all 7 plans in the LaunchLatam Whop business (2026-11-30)
const SP = { es: 'En modo repo, el escaneo corre en tu navegador contra repos públicos de GitHub y tu código nunca pasa por nuestros servidores. En modo URL, la consulta pasa por nuestro relay, que no guarda ni registra nada.',
  pt: 'No modo repo, o scan roda no seu navegador sobre repos públicos do GitHub e seu código nunca passa pelos nossos servidores. No modo URL, a consulta passa pelo nosso relay, que não guarda nem registra nada.' };
const DISC = { es: /chequeo automático, no auditoría/i, pt: /verificação automática, não auditoria/i };
const PROMISE = /100% segur|totalmente segur|fully secure|completely secure|garantizamos|garantimos|garantiza que|we guarantee|sin riesgos|sem riscos|aprobad[oa] por|certificad/i;
const MIME = { html: 'text/html; charset=utf-8', js: 'application/javascript', css: 'text/css', svg: 'image/svg+xml', png: 'image/png', xml: 'application/xml', json: 'application/json', woff2: 'font/woff2', txt: 'text/plain' };
const results = []; const ok = (lang, name, pass, info = '') => { results.push({ lang, name, pass: !!pass, info }); console.log((pass ? 'PASS' : 'FAIL'), lang, name, String(info).slice(0, 180)); };
const FAKE_SK = 'sk_live_' + 'QAFAKE0000000000000000000000';
const MOCK_URL = { ok: true, target: { host: 'qa-app.example' }, scanned: { js: 3 }, findings: [{ id: 'stripe_secret', sev: 'critical', ev: 'sk_liv…QAFK', where: '/assets/index-qa.js' }, { id: 'csp_missing', sev: 'medium' }, { id: 'https_ok', sev: 'ok' }] };
async function setup(b, { mockGH = true, mockWorker = MODE === 'local', delayScan = 0 } = {}) {
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 }); const pg = await ctx.newPage();
  const errs = [], ext = [], reqs = [], workerCalls = [];
  pg.on('pageerror', e => errs.push('pageerror ' + e.message)); pg.on('console', m => { if (m.type() === 'error') errs.push('console ' + m.text()); });
  pg.on('request', r => { const u = r.url(); reqs.push(u); if (u.startsWith(WORKER)) workerCalls.push(u); if (!/^https:\/\/(launchlatam\.pages\.dev|rodrix91\.github\.io|api\.github\.com|raw\.githubusercontent\.com|gc\.zgo\.at|launchlatam\.goatcounter\.com)\//.test(u) && !u.startsWith(WORKER) && !(r.method() === 'GET' && u === 'https://launchlatam-api.rodrixlabs-launchlatam-cloudflare.workers.dev/config') /* T-113: forms.js reads flags after a result; nothing is POSTed without the visitor submitting the lead form */ && !u.startsWith('data:')) ext.push(u); });
  await pg.route('https://gc.zgo.at/**', r => r.fulfill({ contentType: 'application/javascript', body: 'window.__gc=[];window.goatcounter={count:function(o){window.__gc.push(o.path)}};' }));
  await pg.route('https://*.goatcounter.com/**', r => r.fulfill({ status: 204, body: '' }));
  if (MODE === 'local') await pg.route(BASE + '/**', async r => { let rel = stripBase(new URL(r.request().url()).pathname); if (rel.endsWith('/')) rel += 'index.html'; const f = path.join(SITE, rel); if (!fs.existsSync(f)) return r.fulfill({ status: 404, body: 'nf' }); if (delayScan && isScanJsRel(rel)) await new Promise(z => setTimeout(z, delayScan)); r.fulfill({ status: 200, contentType: MIME[f.split('.').pop()] || 'application/octet-stream', body: fs.readFileSync(f) }); });
  else if (delayScan) await pg.route(u => isScanJsUrl(u), async r => { await new Promise(z => setTimeout(z, delayScan)); r.continue(); });
  if (mockGH) {
    await pg.route('https://api.github.com/**', r => { const u = r.request().url(); const h = { 'Access-Control-Allow-Origin': '*', 'Content-Type': 'application/json' };
      if (/\/git\/trees\//.test(u)) return r.fulfill({ headers: h, body: JSON.stringify({ tree: ['.env', 'src/lib/pay.ts', 'supabase/migrations/001_init.sql', 'package.json'].map(p => ({ type: 'blob', path: p })) }) });
      return r.fulfill({ headers: h, body: JSON.stringify({ default_branch: 'main' }) }); });
    await pg.route('https://raw.githubusercontent.com/**', r => { const u = r.request().url(); let body = '{}'; if (u.endsWith('/.env')) body = 'STRIPE=' + FAKE_SK; else if (u.endsWith('pay.ts')) body = 'import Stripe from "stripe";const s="' + FAKE_SK + '";'; else if (u.endsWith('.sql')) body = 'create table public.profiles (id uuid);'; r.fulfill({ headers: { 'Access-Control-Allow-Origin': '*' }, body }); });
  }
  if (mockWorker) await pg.route(WORKER + '/**', r => r.fulfill({ headers: { 'Access-Control-Allow-Origin': ORIGIN, 'Content-Type': 'application/json' }, body: JSON.stringify(MOCK_URL) }));
  return { ctx, pg, errs, ext, reqs, workerCalls };
}
const scanLoaded = reqs => reqs.some(u => isScanJsUrl(u));
const LPS = [ { lang: 'es', p: '/auditoria-seguridad-lovable/', ref: 'lp-auditoria-es' }, { lang: 'pt', p: '/pt/auditoria-seguranca-lovable/', ref: 'lp-auditoria-pt' }, { lang: 'en', p: '/en/lovable-security-audit/', ref: 'lp-audit-en' },
  { lang: 'es', p: '/revisar-rls-supabase/', ref: 'lp-rls-es', rls: true }, { lang: 'pt', p: '/pt/verificar-rls-supabase/', ref: 'lp-rls-pt', rls: true }, { lang: 'en', p: '/en/check-supabase-rls/', ref: 'lp-rls-en', rls: true } ];
(async () => {
  const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--headless=new'] });
  for (const a of LPS) {
    const { ctx, pg, errs, ext, reqs, workerCalls } = await setup(b);
    const resp = await pg.goto(BASE + a.p, { waitUntil: 'networkidle' }); await pg.waitForTimeout(400);
    ok(a.lang, 'page 200', resp.status() === 200, resp.status());
    const st = await pg.evaluate(() => ({ h1: document.querySelector('h1').innerText, boxes: document.querySelectorAll('#escaneo').length, dref: document.querySelector('#escaneo').dataset.ref,
      whop: [...document.querySelectorAll('a[href*="whop.com"]')].map(x => x.href), text: document.body.innerText, canon: document.querySelector('link[rel=canonical]').href,
      alts: [...document.querySelectorAll('link[rel=alternate][hreflang]')].map(x => x.hreflang), ld: [...document.querySelectorAll('script[type="application/ld+json"]')].map(s => JSON.parse(s.textContent)['@type']) }));
    ok(a.lang, a.rls ? 'h1 mentions Lovable + RLS' : 'h1 mentions Lovable + price', /Lovable/.test(st.h1) && (a.rls ? /RLS/.test(st.h1) : /29/.test(st.h1)), st.h1);
    ok(a.lang, 'exactly one scan box with data-ref', st.boxes === 1 && st.dref === a.ref, st.dref);
    ok(a.lang, 'only existing Whop plans', st.whop.length > 0 && st.whop.every(u => PLANS.some(p => u.includes('plan_' + p))), st.whop.length);
    const sref = sampleRefFromPath(a.p);
    ok(a.lang, 'Fix Pack CTAs carry ref', st.whop.filter(u => u.startsWith(FIX)).every(u => u === FIX + '?ref=' + a.ref || u === FIX + '?ref=' + sref || !u.includes('?')), st.whop.filter(u => u.startsWith(FIX)).join(' '));
    ok(a.lang, 'no promised results', !PROMISE.test(st.text));
    ok(a.lang, 'canonical self + hreflang es/pt/en/x-default', st.canon === BASE + a.p && ['es-419', 'pt-BR', 'en', 'x-default'].every(h => st.alts.includes(h)), st.alts.join(','));
    ok(a.lang, 'JSON-LD Service + FAQPage', st.ld.includes('Service') && st.ld.includes('FAQPage'), st.ld.join(','));
    if (a.rls) {
      const x = await pg.evaluate(() => ({ text: document.body.innerText, hrefs: [...document.querySelectorAll('article a')].map(l => l.href), offers: JSON.parse([...document.querySelectorAll('script[type="application/ld+json"]')].map(s => s.textContent).find(t => /"Service"/.test(t))).offers.map(o => o.price) }));
      ok(a.lang, 'honest framing: automatic check, not audit + published privacy sentence', (a.lang === 'en' ? /automated check, not an audit/i : DISC[a.lang]).test(x.text) && (a.lang === 'en' ? /your code never touches our servers\. In URL mode, the request goes through our relay, which stores and logs nothing/.test(x.text) : x.text.includes(SP[a.lang])), '');
      ok(a.lang, 'sources: Supabase RLS doc + NVD CVE-2025-48757', x.hrefs.includes('https://supabase.com/docs/guides/database/postgres/row-level-security') && x.hrefs.includes('https://nvd.nist.gov/vuln/detail/CVE-2025-48757'), '');
      ok(a.lang, 'schema offers only free + Fix Pack (0, 29)', x.offers.join(',') === '0,29', x.offers.join(','));
      ok(a.lang, 'no unsourced figures (only 29, 5, 72, dates)', !/\b\d{2,3}\s?%|\$\s?(?!29\b)\d|US\$\s?(?!29\b)\d|USD\s?(?!29\b)\d/.test(x.text.replace(/CVE-2025-48757/g, '')), '');
    }
    const sample = await pg.evaluate(() => {
      const d = document.querySelector('#escaneo details.sample-report');
      if (!d) return null;
      return { open: d.open, label: (d.querySelector('summary') || {}).textContent || '', text: d.textContent, findings: d.querySelectorAll('.finding').length, score: (d.querySelector('.report .mono') || {}).textContent || '', href: (d.querySelector('[data-sample-cta]') || {}).href || '', ref: d.getAttribute('data-sample') };
    });
    ok(a.lang, 'sample report present above the form', sample && SAMPLE_LABEL[a.lang].test(sample.label) && SAMPLE_DISC[a.lang].test(sample.text) && /82\/100/.test(sample.score) && sample.findings === 3, JSON.stringify(sample && { label: sample.label, score: sample.score, findings: sample.findings }));
    ok(a.lang, 'sample Fix Pack uses sample-<page> ref', sample && sample.ref === sref && sample.href === FIX + '?ref=' + sref, sample && sample.href);
    ok(a.lang, 'sample evidence has no keys, test-repo name or paths', sample && sampleClean(sample.text), sample && sample.text.slice(0, 200));
    const sampPos = await pg.evaluate(() => {
      const d = document.querySelector('#escaneo details.sample-report');
      const f = document.getElementById('scan-form');
      if (!d || !f) return false;
      return !!(d.compareDocumentPosition(f) & Node.DOCUMENT_POSITION_FOLLOWING);
    });
    ok(a.lang, 'sample block is above the scan form', sampPos);
    await pg.locator('#escaneo details.sample-report summary').click();
    await pg.waitForTimeout(200);
    await pg.evaluate(() => { const a = document.querySelector('[data-sample-cta]'); if (a) { a.addEventListener('click', e => e.preventDefault(), { once: true }); a.click(); } });
    await pg.focus('#repo');
    await pg.focus('#repo');
    const gc0 = await pg.evaluate(() => window.__gc || []);
    ok(a.lang, 'events sample_open + scan_form_focus once + cta_click/sample-<page>', gc0.includes('sample_open') && gc0.filter(x => x === 'scan_form_focus').length === 1 && gc0.includes('cta_click/' + sref), gc0.join(','));
    await pg.screenshot({ path: `/workspace/qa-shots/lp-${MODE}-${a.lang}-sample.png` });
    await pg.screenshot({ path: `/workspace/qa-shots/lp-${MODE}-${a.lang}-top.png` });
    await pg.locator('#escaneo').scrollIntoViewIfNeeded(); await pg.waitForTimeout(1200);
    ok(a.lang, 'scan.js loads near the box', scanLoaded(reqs));
    await pg.fill('#repo', 'qa-owner/qa-app'); await pg.click('#scan-form button');
    await pg.waitForFunction(() => !document.getElementById('scan-out').hidden && document.querySelector('#scan-out .ctas'), null, { timeout: 30000 }).catch(() => {});
    const out = await pg.evaluate(() => ({ t: document.getElementById('scan-out').innerText, links: [...document.querySelectorAll('#scan-out .ctas a')].map(x => [x.getAttribute('data-gc'), x.href]) }));
    ok(a.lang, 'repo scan renders a result', /\d+\/100/.test(out.t), out.t.slice(0, 80).replace(/\s+/g, ' '));
    ok(a.lang, 'result CTA carries ref', out.links.some(x => x[1].includes('ref=' + a.ref)), JSON.stringify(out.links));
    await pg.screenshot({ path: `/workspace/qa-shots/lp-${MODE}-${a.lang}-result.png` });
    if (MODE === 'local') {
      await pg.check('input[name=scanmode][value=url]'); await pg.fill('#appurl', 'https://qa-app.example'); await pg.check('#url-consent'); await pg.click('#url-form button');
      await pg.waitForTimeout(2000); const u = await pg.evaluate(() => document.getElementById('scan-out').innerText);
      ok(a.lang, 'URL scan (mocked worker) renders', workerCalls.length > 0 && /\d+\/100|stripe|clave|chave|key/i.test(u), u.slice(0, 80).replace(/\s+/g, ' '));
    }
    ok(a.lang, 'no JS errors', errs.length === 0, errs.join(' | '));
    ok(a.lang, 'no unexpected external requests', ext.length === 0, ext.join(' '));
    await ctx.close();
  }
  await b.close(); const f = results.filter(r => !r.pass); console.log(`\n${results.length - f.length}/${results.length} PASS`); process.exit(f.length ? 1 : 0);
})();
