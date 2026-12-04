// T-125 QA: affiliate pages (ES/PT/EN). Usage: node qa_affiliates.js local|live  (BASE env as in the other QA scripts)
// Checks: 200, verbatim text from affiliates/*.md, commission table = 30% of the prices published on the home page, store link,
// local scan link, hreflang, FAQPage, 0 JS/CSP errors, no external requests (live also: store 200).
const { chromium } = require('playwright'); const fs = require('fs'); const path = require('path');
const MODE = process.argv[2] || 'local'; const BASE = (process.env.BASE || 'https://launchlatam.pages.dev').replace(/\/$/, ''); const ORIGIN = new URL(BASE).origin; const SITE = path.join(__dirname, '..', 'site');
const STORE = 'https://whop.com/launchlatam-f782'; const MIME = { html: 'text/html; charset=utf-8', js: 'application/javascript', css: 'text/css', svg: 'image/svg+xml', png: 'image/png', xml: 'application/xml', json: 'application/json', woff2: 'font/woff2', txt: 'text/plain' };
const PAGES = [{ lang: 'es', p: '/afiliados/', dec: ',', scan: '/escaneo/' }, { lang: 'pt', p: '/pt/afiliados/', dec: ',', scan: '/pt/#escaneo' }, { lang: 'en', p: '/en/affiliates/', dec: '.', scan: '/en/#escaneo' }];
const PRICES = [29, 149, 299, 499, 29, 79]; // published: Fix Pack, Esencial, Pro, Regional, Mantenimiento Base, Mantenimiento Pro
const results = []; const ok = (lang, name, pass, info = '') => { results.push(pass); console.log(pass ? 'PASS' : 'FAIL', lang, name, String(info).slice(0, 200)); };
const fmt = (n, dec) => n.toFixed(2).replace('.', dec);
(async () => {
  const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--headless=new'] });
  // published prices on the home page (source of truth for the table check)
  const homeHtml = MODE === 'local' ? fs.readFileSync(path.join(SITE, 'index.html'), 'utf8') : await (await fetch(BASE + '/')).text();
  for (const pr of [29, 149, 299, 499, 79]) ok('home', 'price published: USD ' + pr, new RegExp('\\b' + pr + '\\b').test(homeHtml.replace(/<[^>]+>/g, ' ')));
  for (const a of PAGES) {
    const ctx = await b.newContext({ viewport: { width: 390, height: 844 } }); const pg = await ctx.newPage(); const errs = [], ext = [];
    pg.on('pageerror', e => errs.push(e.message)); pg.on('console', m => { if (m.type() === 'error') errs.push(m.text()); });
    pg.on('request', r => { const u = r.url(); if (!u.startsWith(ORIGIN + '/') && !u.startsWith('https://gc.zgo.at/') && !u.startsWith('https://launchlatam.goatcounter.com/') && !u.startsWith('data:')) ext.push(u); });
    await pg.route('https://gc.zgo.at/**', r => r.fulfill({ contentType: 'application/javascript', body: '' })); await pg.route('https://*.goatcounter.com/**', r => r.fulfill({ status: 204, body: '' }));
    if (MODE === 'local') await pg.route(BASE + '/**', r => { let rel = new URL(r.request().url()).pathname; if (rel.endsWith('/')) rel += 'index.html'; const f = path.join(SITE, rel); if (!fs.existsSync(f)) return r.fulfill({ status: 404, body: 'nf' }); r.fulfill({ status: 200, contentType: MIME[f.split('.').pop()] || 'application/octet-stream', body: fs.readFileSync(f) }); });
    const resp = await pg.goto(BASE + a.p, { waitUntil: 'networkidle' }); ok(a.lang, 'page 200', resp.status() === 200, resp.status());
    const st = await pg.evaluate(() => ({ text: document.querySelector('article').innerText, h1: document.querySelector('h1').innerText, hrefs: [...document.querySelectorAll('article a')].map(x => x.href), rows: [...document.querySelectorAll('article table tr')].map(r => [...r.children].map(c => c.innerText.trim())),
      canon: document.querySelector('link[rel=canonical]').href, alts: [...document.querySelectorAll('link[rel=alternate][hreflang]')].map(x => x.hreflang + '=' + x.href), ld: [...document.querySelectorAll('script[type="application/ld+json"]')].map(s => JSON.parse(s.textContent)), ol: document.querySelectorAll('article ol').length }));
    const md = fs.readFileSync(path.join(__dirname, '..', 'affiliates', `afiliados.${a.lang}.md`), 'utf8');
    const norm = s => s.replace(/\*\*|\[|\]\([^)]*\)|[`]/g, '').replace(/\s+/g, ' ').trim(); const pageText = st.text.replace(/\s+/g, ' ');
    const sents = norm(md.split(/\n---|\n## /)[0]).split(/(?<=[.:?!])\s/).filter(s => s.length > 40);
    const missing = sents.filter(s => !pageText.includes(s.replace(/^#+ /, '').replace(/^\d+\.\s+/, '').replace(/^[-|:\s]+/, '').slice(0, 60)));
    ok(a.lang, 'copy matches affiliates/*.md (' + sents.length + ' sentences)', missing.length <= 2, missing.slice(0, 2).join(' || '));
    ok(a.lang, 'h1 = headline', st.h1.length > 10 && md.startsWith('**' + st.h1 + '**'), st.h1);
    ok(a.lang, 'conditions: 30% first payment, no application', /30\s?%/.test(st.text) && (a.lang === 'es' ? /No hace falta postularse/ : a.lang === 'pt' ? /Não é preciso se candidatar/ : /No application is required/).test(st.text));
    const rows = st.rows.slice(1); ok(a.lang, 'commission table 6 rows', rows.length === 6, rows.length);
    ok(a.lang, 'table prices = published prices and commission = 30%', rows.length === 6 && rows.every((r, i) => r[1] === 'USD ' + PRICES[i] && r[2] === 'USD ' + fmt(PRICES[i] * 0.3, a.dec)), JSON.stringify(rows.map(r => r.slice(1))));
    ok(a.lang, 'store link ' + STORE + ' (x>=2)', st.hrefs.filter(h => h === STORE).length >= 2, st.hrefs.filter(h => h === STORE).length);
    ok(a.lang, 'free scan link is local', st.hrefs.includes(BASE + a.scan), a.scan);
    ok(a.lang, 'canonical self + hreflang es/pt/en/x-default', st.canon === BASE + a.p && ['es-419', 'pt-BR', 'en', 'x-default'].every(h => st.alts.some(x => x.startsWith(h + '='))), st.alts.length);
    ok(a.lang, 'JSON-LD FAQPage with 6 questions', st.ld.some(d => d['@type'] === 'FAQPage' && d.mainEntity.length === 6));
    ok(a.lang, 'honest: automated check, not an audit', (a.lang === 'es' ? /chequeo automático, no una auditoría/ : a.lang === 'pt' ? /checagem automática, não uma auditoria/ : /automated check, not a full audit/).test(st.text));
    ok(a.lang, 'no JS/CSP errors', errs.length === 0, errs.join(' | ')); ok(a.lang, 'no unexpected external requests', ext.length === 0, ext.join(' '));
    await pg.screenshot({ path: `/workspace/qa-shots/aff-${MODE}-${a.lang}.png`, fullPage: true }); await ctx.close();
  }
  if (MODE === 'live') { const r = await fetch(STORE, { redirect: 'follow', headers: { 'user-agent': 'Mozilla/5.0' } }); const t = await r.text(); ok('store', 'Whop store 200 + LaunchLatam offer', r.status === 200 && /LaunchLatam/.test(t) && /Escaneo gratis y correcciones desde USD 29/.test(t), r.status); }
  const nf = results.filter(x => !x).length; await b.close(); console.log(`\n${results.length - nf}/${results.length} PASS`); process.exit(nf ? 1 : 0);
})();
