// Whop checkout QA (read-only: opens each checkout page, never submits). Usage: node qa_whop.js
// A non-existent plan also answers HTTP 200 on Whop, so we check the rendered offer: seller, price, and the app/repo field.
const { chromium } = require('playwright');
const PLANS = [ // all in the LaunchLatam business biz_YSCoOO900PaK57 (2026-11-30); news = free product prod_yOSJDllNo6sKW
  ['fix', 'piOLtMVL76dAx', '29', true], ['l149', 'UGMauz38tKkaT', '149', true], ['l299', 't6dbTisrUWPgl', '299', true],
  ['l499', 'K1J2c5WGRJ8Yc', '499', true], ['m29', 'n0Z3I4XdzCcu2', '29', true], ['m79', '7wGfi5iJUIHOB', '79', true],
  ['news', '7H8t4KYzcCwLS', 'free', true],
];
// Whop localizes the price by visitor IP (from Bolivia it shows BOB with the USD rate), so accept $N or the converted amount.
const num = x => +x.replace(/\./g, '').replace(',', '.');
function priceOk(t, usd) {
  if (new RegExp('(US)?\\$\\s?' + usd + '([.,]00)?\\b').test(t)) return true;
  const rate = t.match(/1 USD = ([\d.,]+) ([A-Z]{3})/); if (!rate) return false;
  const amts = [...t.matchAll(new RegExp('([\\d.,]+)\\s?' + rate[2], 'g'))].map(m => num(m[1])).filter(v => v > 1);
  return amts.some(v => Math.abs(v / num(rate[1]) - usd) / usd < 0.01);
}
const res = []; const ok = (n, p, i = '') => { res.push(p); console.log((p ? 'PASS' : 'FAIL'), n, i); };
(async () => {
  const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--headless=new'] });
  for (const [key, id, price, ll] of PLANS) {
    const ctx = await b.newContext({ viewport: { width: 1280, height: 900 }, locale: 'es-419' }); const pg = await ctx.newPage();
    const r = await pg.goto('https://whop.com/checkout/plan_' + id + (key === 'fix' ? '?ref=report' : ''), { waitUntil: 'domcontentloaded', timeout: 45000 });
    ok(`${key} plan_${id} HTTP 200`, r.status() === 200, String(r.status()));
    await pg.waitForFunction(() => document.body && /LaunchLatam|\d/.test(document.body.innerText) && /(\$|USD|BOB|ARS|PYG)/.test(document.body.innerText), null, { timeout: 25000 }).catch(() => {});
    await pg.waitForTimeout(3000);
    const t = await pg.evaluate(() => document.body.innerText);
    if (price === 'free') ok(`${key} price Free`, /\b(Free|Gratis|Grátis)\b/i.test(t), (t.match(/\b(Free|Gratis|Grátis)\b/i) || [''])[0]);
    else if (price) ok(`${key} price = USD ${price}`, priceOk(t, +price), (t.match(/[\d.,]+\s?(BOB|USD)|\$\s?[\d.,]+/) || [''])[0]);
    if (ll) {
      ok(`${key} seller LaunchLatam`, /LaunchLatam/i.test(t));
      ok(`${key} no Stack Registry`, !/Stack Registry/i.test(t));
      if (key !== 'news') ok(`${key} asks app/repo URL`, /URL de tu app o repositorio/i.test(t));
    }
    await ctx.close();
  }
  await b.close();
  const f = res.filter(x => !x).length; console.log(`\n${res.length - f}/${res.length} passed`); process.exit(f ? 1 : 0);
})();
