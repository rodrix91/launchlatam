// Platform v1 QA (order intake + lead capture). Usage:
//   node qa_platform.js live              -> real site + real API: flags off => forms hidden, nothing posted
//   node qa_platform.js live-on           -> real site + real API with flags on: REAL rows (qa+*@example.com, TEST-* ids); delete afterwards
//   node qa_platform.js local             -> local site/ under the real origin + real API (/config only)
//   OUT=/tmp/site-on FEATURE_LEADS=1 FEATURE_ORDER_INTAKE=1 python3 build.py, then
//   SITE_DIR=/tmp/site-on API_PROXY=http://127.0.0.1:8787 node qa_platform.js local-on
//                                         -> local site + API requests proxied to `wrangler dev` with flags on (TEST rows, local D1)
// GoatCounter is stubbed so QA never pollutes analytics.
const { chromium } = require('playwright'); const fs = require('fs'); const path = require('path');
const MODE = process.argv[2] || 'local'; const BASE = (process.env.BASE || 'https://launchlatam.pages.dev').replace(/\/$/, ''); const BASE_PATH = new URL(BASE).pathname.replace(/\/$/, ''); const ORIGIN = new URL(BASE).origin; const stripBase = p => (BASE_PATH && p.startsWith(BASE_PATH) ? p.slice(BASE_PATH.length) : p) || '/'; const SITE = process.env.SITE_DIR || path.join(__dirname, '..', 'site');
const API = 'https://launchlatam-api.rodrixlabs-launchlatam-cloudflare.workers.dev'; const PROXY = process.env.API_PROXY;
const MIME = { html: 'text/html; charset=utf-8', js: 'application/javascript', css: 'text/css', svg: 'image/svg+xml', png: 'image/png', xml: 'application/xml', json: 'application/json', woff2: 'font/woff2' };
const res = []; const ok = (n, p, i = '') => { res.push(p); console.log((p ? 'PASS' : 'FAIL'), n, i); };
const PAGES = [['es', '/pedido/'], ['pt', '/pt/pedido/'], ['en', '/en/order/']];
async function setup(ctx, errs, posts) {
  const pg = await ctx.newPage();
  pg.on('pageerror', e => errs.push('pageerror ' + e.message));
  pg.on('console', m => { if (m.type() === 'error' && !/Failed to load resource/.test(m.text())) errs.push(m.text()); });
  await pg.route('https://gc.zgo.at/**', r => r.fulfill({ contentType: 'application/javascript', body: 'window.__gc=[];window.goatcounter={count:function(o){window.__gc.push(o.path)}};' }));
  await pg.route('https://*.goatcounter.com/**', r => r.fulfill({ status: 204, body: '' }));
  if (!MODE.startsWith('live')) await pg.route(BASE + '/**', r => {
    let rel = stripBase(new URL(r.request().url()).pathname); if (rel.endsWith('/')) rel += 'index.html';
    const f = path.join(SITE, rel); if (!fs.existsSync(f)) return r.fulfill({ status: 404, body: 'nf' });
    r.fulfill({ status: 200, contentType: MIME[f.split('.').pop()] || 'application/octet-stream', body: fs.readFileSync(f) });
  });
  await pg.route(API + '/**', async r => {
    const u = new URL(r.request().url()); if (r.request().method() === 'POST') posts.push(u.pathname);
    if (!PROXY) return r.continue();
    const h = { ...r.request().headers() }; delete h.host;
    const resp = await fetch(PROXY + u.pathname + u.search, { method: r.request().method(), headers: h, body: r.request().postData() || undefined });
    r.fulfill({ status: resp.status, headers: Object.fromEntries(resp.headers), body: Buffer.from(await resp.arrayBuffer()) });
  });
  return pg;
}
(async () => {
  const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--headless=new'] });
  const on = MODE === 'local-on' || MODE === 'live-on';
  for (const [lang, p] of PAGES) {
    for (const vp of [{ width: 1280, height: 900 }, { width: 390, height: 844 }]) {
      const ctx = await b.newContext({ viewport: vp }); const errs = [], posts = [];
      const pg = await setup(ctx, errs, posts); const tag = `${lang}${p} ${vp.width}px`;
      const r = await pg.goto(BASE + p, { waitUntil: 'networkidle' });
      ok(tag + ' HTTP 200', r.status() === 200, String(r.status()));
      ok(tag + ' noindex', (await pg.$('meta[name=robots][content=noindex]')) !== null);
      await pg.waitForTimeout(400);
      const hidden = await pg.$eval('#intake-form', f => f.hidden);
      const offVis = await pg.$eval('#intake-off', e => !e.hidden);
      ok(tag + (on ? ' form visible (flag on)' : ' form hidden (flag off)'), on ? !hidden : hidden);
      ok(tag + (on ? ' fallback text hidden' : ' fallback text visible'), on ? !offVis : offVis);
      const sw = await pg.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1);
      ok(tag + ' no horizontal overflow', sw);
      if (on && vp.width === 1280) {
        await pg.click('button[type=submit]'); await pg.waitForTimeout(300);
        ok(tag + ' consent required client-side', posts.length === 0);
        const oid = 'TEST-' + lang + '-' + Date.now().toString(36);
        await pg.fill('#i-oid', oid); await pg.fill('#i-em', `qa+${lang}@example.com`); await pg.selectOption('#i-pl', 'fix');
        await pg.fill('#i-tg', 'rodrix91/launchlatam'); await pg.fill('#i-nt', 'TEST QA platform v1 — borrar');
        await pg.check('input[name=consent]'); await pg.click('button[type=submit]');
        await pg.waitForFunction(() => /\(ord_/.test(document.getElementById('intake-status').textContent), null, { timeout: 8000 }).catch(() => {});
        const st = await pg.textContent('#intake-status');
        ok(tag + ' order accepted', /\(ord_[a-z0-9]{16}\)/.test(st), st);
        ok(tag + ' gc event order_intake', (await pg.evaluate(() => window.__gc || [])).includes('order_intake'));
      }
      if (!on) ok(tag + ' nothing POSTed', posts.length === 0, posts.join(','));
      ok(tag + ' no console errors', errs.length === 0, errs.join(' | '));
      await ctx.close();
    }
  }
  // Whop post-purchase redirect parameters are prefilled and sent with the order.
  if (on) { const ctx = await b.newContext({ viewport: { width: 1280, height: 900 } }); const errs = [], posts = [];
    const pg = await setup(ctx, errs, posts); const sent = [];
    pg.on('request', r => { if (r.method() === 'POST' && r.url().endsWith('/order-intake')) sent.push(JSON.parse(r.postData() || '{}')); });
    const pay = 'pay_TEST' + Date.now().toString(36);
    await pg.goto(BASE + '/pedido/?receipt_id=' + pay + '&membership_id=mem_TESTqa1&state_id=chs_TESTqa1&plan_id=plan_UGMauz38tKkaT&checkout_status=success', { waitUntil: 'networkidle' });
    await pg.waitForTimeout(400);
    ok('whop redirect: order id prefilled', (await pg.inputValue('#i-oid')) === pay);
    ok('whop redirect: plan from plan_id', (await pg.inputValue('#i-pl')) === 'l149');
    await pg.fill('#i-em', 'qa+whop@example.com'); await pg.fill('#i-tg', 'https://github.com/rodrix91/launchlatam'); await pg.check('input[name=consent]');
    await pg.click('button[type=submit]');
    await pg.waitForFunction(() => /\(ord_/.test(document.getElementById('intake-status').textContent), null, { timeout: 8000 }).catch(() => {});
    ok('whop redirect: order accepted', /\(ord_[a-z0-9]{16}\)/.test(await pg.textContent('#intake-status')));
    const w = (sent[0] || {}).whop || {};
    ok('whop redirect: ids sent', w.payment_id === pay && w.membership_id === 'mem_TESTqa1' && w.checkout_id === 'chs_TESTqa1' && w.plan_id === 'plan_UGMauz38tKkaT' && w.status === 'success', JSON.stringify(w));
    await pg.goto(BASE + '/pedido/?payment=pay_x1y2z3&status=failed', { waitUntil: 'networkidle' }); await pg.waitForTimeout(300);
    ok('whop redirect: failed payment warned', /no se completó/.test(await pg.textContent('#intake-status')));
    ok('whop redirect: no console errors', errs.length === 0, errs.join(' | '));
    await ctx.close(); }
  // Lead capture after a scan result (repo mode, GitHub API stubbed with a tiny fake repo).
  { const ctx = await b.newContext({ viewport: { width: 1280, height: 900 } }); const errs = [], posts = [];
    const pg = await setup(ctx, errs, posts);
    await pg.route('https://api.github.com/**', r => { const u = r.request().url();
      if (/\/git\/trees\//.test(u)) return r.fulfill({ contentType: 'application/json', body: JSON.stringify({ tree: [{ path: 'package.json', type: 'blob', size: 50 }], truncated: false }) });
      return r.fulfill({ contentType: 'application/json', body: JSON.stringify({ default_branch: 'main', private: false, full_name: 'qa/demo' }) }); });
    await pg.route('https://raw.githubusercontent.com/**', r => r.fulfill({ body: '{"dependencies":{"stripe":"1"}}' }));
    await pg.goto(BASE + '/escaneo/', { waitUntil: 'networkidle' });
    await pg.fill('#repo', 'qa/demo'); await pg.click('#scan-form button');
    await pg.waitForSelector('#scan-out:not([hidden])', { timeout: 10000 }).catch(() => {});
    await pg.waitForTimeout(1200);
    const lead = await pg.$('.ll-lead');
    ok('lead box ' + (on ? 'shown (flag on)' : 'absent (flag off)'), on ? !!lead : !lead);
    if (on && lead) {
      await pg.fill('#ll-em', 'qa+lead@example.com'); await pg.check('.ll-lead input[name=consent]'); await pg.click('.ll-lead button');
      await pg.waitForTimeout(1500);
      ok('lead accepted', /24/.test(await pg.textContent('.ll-lead [role=status]')));
    }
    ok('scan page no console errors', errs.length === 0, errs.join(' | '));
    await ctx.close(); }
  await b.close();
  const f = res.filter(x => !x).length; console.log(`\n${res.length - f}/${res.length} passed`); process.exit(f ? 1 : 0);
})();
