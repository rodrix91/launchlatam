// QA for the GitHub Pages -> Cloudflare Pages move: every old URL must land on the same path
// under the new base, keeping ?query and #hash (incl. ?ref= and Whop's /pedido/ params).
// Usage: node qa_redirects.js   (OLD_BASE / BASE env override the defaults)
const { chromium } = require('playwright');
const OLD = (process.env.OLD_BASE || 'https://rodrix91.github.io/launchlatam').replace(/\/$/, '');
const NEW = (process.env.BASE || 'https://launchlatam.pages.dev').replace(/\/$/, '');
let pass = 0, fail = 0; const ok = (n, c, d = '') => { c ? pass++ : fail++; console.log((c ? 'PASS ' : 'FAIL ') + n + ' ' + d); };
(async () => {
  const sm = await (await fetch(NEW + '/sitemap.xml')).text();
  const paths = [...sm.matchAll(/<loc>([^<]+)<\/loc>/g)].map(m => m[1].slice(NEW.length));
  const extra = ['/pedido/', '/pt/pedido/', '/en/order/', '/gracias/'];
  const cases = [...paths, ...extra].map(p => [p, '', '']);
  cases.push(['/blog/checklist-seguridad-apps-vibe-coding/', '?ref=tabnews', '']);
  cases.push(['/escaneo/', '?ref=badge&utm_source=readme', '#resultado']);
  cases.push(['/pt/', '?ref=report', '#escaneo']);
  cases.push(['/pt/', '', '#escaneo']); // TabNews 01 link
  cases.push(['/pedido/', '?plan=l149&payment_id=pay_TESTqa1&membership_id=mem_TESTqa1&checkout_id=chs_TESTqa1&plan_id=plan_UGMauz38tKkaT&status=success', '']);
  cases.push(['/pedido/', '?receipt_id=R_TESTqa1&status=success', '']);
  cases.push(['/no-existe/viejo/', '?ref=x', '#y']); // unknown old path -> 404 stub maps 1:1
  const b = await chromium.launch();
  for (const js of [true, false]) {
    const ctx = await b.newContext({ javaScriptEnabled: js }); const pg = await ctx.newPage();
    for (const [p, q, h] of (js ? cases : cases.filter(c => !c[1] && !c[0].startsWith('/no-existe')).slice(0, 8))) {
      const want = NEW + p + (js ? q + h : '');
      try {
        await pg.goto(OLD + p + q + h, { waitUntil: 'domcontentloaded' });
        await pg.waitForURL(u => u.href.startsWith(NEW), { timeout: 15000 });
        ok((js ? 'js ' : 'nojs ') + p + q + h, pg.url() === want, pg.url() === want ? '' : 'got ' + pg.url());
      } catch (e) { ok((js ? 'js ' : 'nojs ') + p + q + h, false, String(e).slice(0, 120)); }
    }
    await ctx.close();
  }
  // Whop params reach the order form on the new origin.
  const pg = await b.newPage();
  await pg.goto(OLD + '/pedido/?plan=l149&payment_id=pay_TESTqa1&membership_id=mem_TESTqa1&status=success');
  await pg.waitForURL(u => u.href.startsWith(NEW)); await pg.waitForTimeout(1500);
  const oid = await pg.locator('#i-oid').inputValue().catch(() => '');
  ok('pedido prefill from Whop params after redirect', oid === 'pay_TESTqa1', 'order id=' + oid);
  // Raw stub: canonical + meta refresh to the new URL, no analytics; assets still served on the old host.
  const raw = await (await fetch(OLD + '/escaneo/')).text();
  ok('stub has canonical to new', raw.includes(`<link rel="canonical" href="${NEW}/escaneo/">`));
  ok('stub has meta refresh to new', raw.includes(`content="0; url=${NEW}/escaneo/"`));
  ok('stub loads no analytics', !raw.includes('goatcounter'));
  for (const a of ['/assets/badge-es.svg', '/assets/badge-pt.svg', '/assets/badge-en.svg', '/llms.txt']) ok('old asset 200 ' + a, (await fetch(OLD + a)).status === 200);
  const rob = await (await fetch(OLD + '/robots.txt')).text(); ok('old robots points to new sitemap', rob.includes(NEW + '/sitemap.xml'));
  await b.close(); console.log(`\n${pass}/${pass + fail} passed`); process.exit(fail ? 1 : 0);
})();
