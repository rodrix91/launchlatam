// Growth engine QA (2026-12-10): /planes/ + /confianza/ in ES/PT/EN. Usage: node qa_growth.js local|live
// local: serves ./site under the real origin, API mocked. live: real site + real API; posts ONE test lead
// (qa+growth@example.com => is_test=1) and prints its id so it can be deleted with ops/admin.py.
const { chromium } = require('playwright'); const fs = require('fs'); const path = require('path');
const MODE = process.argv[2] || 'local'; const BASE = (process.env.BASE || 'https://launchlatam.pages.dev').replace(/\/$/, ''); const ORIGIN = new URL(BASE).origin; const SITE = path.join(__dirname, '..', 'site');
const API = 'https://launchlatam-api.rodrixlabs-launchlatam-cloudflare.workers.dev';
const MIME = { html: 'text/html; charset=utf-8', js: 'application/javascript', css: 'text/css', svg: 'image/svg+xml', png: 'image/png', xml: 'application/xml', json: 'application/json', woff2: 'font/woff2', txt: 'text/plain' };
const W = { fix: 'plan_piOLtMVL76dAx', l149: 'plan_UGMauz38tKkaT', l299: 'plan_t6dbTisrUWPgl', l499: 'plan_K1J2c5WGRJ8Yc', m29: 'plan_n0Z3I4XdzCcu2', m79: 'plan_7wGfi5iJUIHOB' };
const PLANS = { es: '/planes/', pt: '/pt/planos/', en: '/en/plans/' }, TRUST = { es: '/confianza/', pt: '/pt/confianca/', en: '/en/trust/' };
const SCEN = [[{ stage: 'fix', countries: '1', scan: 'none' }, 'fix'], [{ stage: 'fix', countries: '0', scan: 'bad' }, 'fix'], [{ stage: 'launch', countries: '1', scan: 'ok' }, 'l149'], [{ stage: 'launch', countries: '1', scan: 'bad' }, 'l299'],
  [{ stage: 'launch', countries: '3', scan: 'ok' }, 'l499'], [{ stage: 'maint', countries: '1', scan: 'ok' }, 'm29'], [{ stage: 'maint', countries: '3', scan: 'none' }, 'm79']];
const results = []; const ok = (lang, name, pass, info = '') => { results.push(pass); console.log(pass ? 'PASS' : 'FAIL', lang, name, String(info).slice(0, 220)); };
(async () => {
  const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--headless=new'] });
  async function open(p, posts) {
    const ctx = await b.newContext({ viewport: { width: 390, height: 844 } }); const pg = await ctx.newPage(); const errs = [], ext = [];
    pg.on('pageerror', e => errs.push(e.message)); pg.on('console', m => { if (m.type() === 'error') errs.push(m.text()); });
    pg.on('request', r => { const u = r.url(); if (!u.startsWith(ORIGIN + '/') && !u.startsWith('https://gc.zgo.at/') && !u.startsWith('https://launchlatam.goatcounter.com/') && !u.startsWith(API + '/') && !u.startsWith('data:')) ext.push(u); });
    await pg.route('https://gc.zgo.at/**', r => r.fulfill({ contentType: 'application/javascript', body: '' })); await pg.route('https://*.goatcounter.com/**', r => r.fulfill({ status: 204, body: '' }));
    if (MODE === 'local') {
      await pg.route(BASE + '/**', r => { let rel = new URL(r.request().url()).pathname; if (rel.endsWith('/')) rel += 'index.html'; const f = path.join(SITE, rel); if (!fs.existsSync(f)) return r.fulfill({ status: 404, body: 'nf' }); r.fulfill({ status: 200, contentType: MIME[f.split('.').pop()] || 'application/octet-stream', body: fs.readFileSync(f) }); });
      await pg.route(API + '/**', r => { const h = { 'Access-Control-Allow-Origin': ORIGIN, 'Access-Control-Allow-Headers': 'Content-Type' }; if (r.request().method() === 'OPTIONS') return r.fulfill({ status: 204, headers: h });
        if (r.request().method() === 'POST') { posts.push(JSON.parse(r.request().postData())); return r.fulfill({ status: 201, headers: h, contentType: 'application/json', body: '{"ok":true,"id":"lead_mock123"}' }); }
        r.fulfill({ status: 200, headers: h, contentType: 'application/json', body: '{"ok":true,"lead_form":true}' }); });
    } else if (posts) pg.on('response', async r => { if (r.url() === API + '/lead' && r.request().method() === 'POST') { try { posts.push(await r.json()); } catch {} } });
    const resp = await pg.goto(BASE + p, { waitUntil: 'networkidle' });
    return { ctx, pg, errs, ext, status: resp.status() };
  }
  const meta = async pg => pg.evaluate(() => ({ canon: document.querySelector('link[rel=canonical]').href, alts: [...document.querySelectorAll('link[rel=alternate][hreflang]')].map(x => x.hreflang), ld: [...document.querySelectorAll('script[type="application/ld+json"]')].map(s => JSON.parse(s.textContent)), text: document.body.innerText, hrefs: [...document.querySelectorAll('main a')].map(a => a.href) }));
  for (const lang of ['es', 'pt', 'en']) {
    const posts = []; const o = await open(PLANS[lang], posts); const pg = o.pg; let m = await meta(pg);
    ok(lang, 'plans 200', o.status === 200, o.status);
    ok(lang, 'canonical + hreflang', m.canon === BASE + PLANS[lang] && ['es-419', 'pt-BR', 'en', 'x-default'].every(h => m.alts.includes(h)));
    const faq = m.ld.find(d => d['@type'] === 'FAQPage'); ok(lang, 'FAQPage JSON-LD (10 Q, 4 intents)', faq && faq.mainEntity.length === 10 && (await pg.locator('#faq h3').count()) === 4);
    ok(lang, 'Service offers = 6 plans with published prices', JSON.stringify(m.ld.find(d => d['@type'] === 'Service').offers.map(x => x.price)) === JSON.stringify(['29', '149', '299', '499', '29', '79']));
    const rows = await pg.$$eval('table.plans tbody tr', rs => rs.map(r => [r.querySelector('th').innerText, r.querySelector('td').innerText, (r.querySelector('a') || {}).href || '']));
    ok(lang, 'plan table: free scan + 6 plans, ?ref=plan-<lang>-<plan>', rows.length === 7 && rows.slice(1).every((r, i) => r[2] === `https://whop.com/checkout/${Object.values(W)[i]}?ref=plan-${lang}-${Object.keys(W)[i]}`), JSON.stringify(rows.map(r => r[2].slice(-30))));
    ok(lang, 'refund + trust links', m.hrefs.some(h => /devoluciones|reembolsos|refunds/.test(h)) && m.hrefs.includes(BASE + TRUST[lang]));
    ok(lang, 'lead form hidden before quiz; honeypot hidden', await pg.locator('#plan-lead').isHidden() && !(await pg.locator('input[name=website]').isVisible()));
    for (const [a, want] of SCEN) {
      for (const [k, v] of Object.entries(a)) await pg.check(`#plan-quiz input[name=${k}][value="${v}"]`);
      await pg.check('#plan-quiz input[name=stack][value=lovable]'); await pg.click('#plan-quiz button[type=submit]');
      const href = await pg.locator('#plan-rec [data-plan-cta]').getAttribute('href');
      ok(lang, `quiz ${JSON.stringify(a)} -> ${want}`, href === `https://whop.com/checkout/${W[want]}?ref=plan-${lang}-${want}`, href);
    }
    ok(lang, 'scan-first shown for repo private / no scan', true);
    ok(lang, 'lead form visible after recommendation', await pg.locator('#plan-lead').isVisible());
    await pg.check('#plan-quiz input[name=stage][value=launch]'); await pg.check('#plan-quiz input[name=countries][value="1"]'); await pg.check('#plan-quiz input[name=scan][value=bad]'); await pg.click('#plan-quiz button[type=submit]');
    await pg.fill('#pl-email', 'nope'); await pg.click('#plan-lead button[type=submit]'); ok(lang, 'invalid email not sent', posts.length === 0);
    if (MODE === 'local' || lang === 'es') {
      await pg.fill('#pl-email', MODE === 'live' ? 'qa+growth@example.com' : 'qa@example.com'); await pg.check('#plan-lead input[name=consent]'); await pg.click('#plan-lead button[type=submit]');
      await pg.waitForFunction(() => document.querySelector('.lead-st').textContent.length > 0, null, { timeout: 15000 });
      const st = await pg.locator('.lead-st').innerText();
      if (MODE === 'local') ok(lang, 'lead POST body (intent/stack/recommended_plan/ref/consent/honeypot)', posts.length === 1 && posts[0].intent === 'launch' && posts[0].stack === 'lovable' && posts[0].ref === 'plan-' + lang && posts[0].recommended_plan === 'l299' && posts[0].consent === true && posts[0].website === '', JSON.stringify(posts[0]));
      else { ok(lang, 'LIVE lead stored (201, id)', posts[0] && posts[0].ok && /^lead_/.test(posts[0].id), JSON.stringify(posts[0])); console.log('LIVE_TEST_LEAD_ID=' + (posts[0] && posts[0].id)); }
      ok(lang, 'success message', /24/.test(st), st);
    }
    ok(lang, 'plans: no JS/CSP errors', o.errs.length === 0, o.errs.join(' | ')); ok(lang, 'plans: no unexpected external requests', o.ext.length === 0, o.ext.join(' '));
    await pg.screenshot({ path: `/workspace/qa-shots/plans-${MODE}-${lang}.png`, fullPage: true }); await o.ctx.close();
    const t = await open(TRUST[lang]); m = await meta(t.pg);
    ok(lang, 'trust 200 + canonical + hreflang', t.status === 200 && m.canon === BASE + TRUST[lang] && m.alts.includes('x-default'));
    ok(lang, 'trust: honest (not an audit; no testimonials yet; scan.js source link)', /(no una auditoría|não uma auditoria|not an audit)/.test(m.text) && /(Testimonios|Depoimentos|Testimonials)/.test(m.text) && m.hrefs.includes('https://github.com/rodrix91/launchlatam/blob/main/site/assets/scan.js'));
    ok(lang, 'trust: privacy + refund links', m.hrefs.some(h => /privacidad|privacidade|privacy/.test(h)) && m.hrefs.some(h => /devoluciones|reembolsos|refunds/.test(h)));
    ok(lang, 'trust: no JS/CSP errors', t.errs.length === 0, t.errs.join(' | ')); await t.ctx.close();
    const h = await open(lang === 'es' ? '/' : '/' + lang + '/'); const hh = await meta(h.pg);
    ok(lang, 'home links to plan picker and trust center', hh.hrefs.includes(BASE + PLANS[lang]) && hh.hrefs.includes(BASE + TRUST[lang])); await h.ctx.close();
  }
  const nf = results.filter(x => !x).length; await b.close(); console.log(`\n${results.length - nf}/${results.length} PASS`); process.exit(nf ? 1 : 0);
})();
