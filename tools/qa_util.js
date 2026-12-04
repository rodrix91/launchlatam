// Shared helpers for hashed scan.js / scan-lazy.js URLs (T-131) and the sample-report leak check (T-132).
const SCAN_JS_RE = /\/assets\/scan(?:-[a-f0-9]{10})?\.js$/;
const SCAN_LAZY_RE = /\/assets\/scan-lazy(?:-[a-f0-9]{10})?\.js$/;
const isScanJsUrl = u => SCAN_JS_RE.test(String(u).split('?')[0]);
const isScanLazyUrl = u => SCAN_LAZY_RE.test(String(u).split('?')[0]);
const isScanJsRel = rel => isScanJsUrl(rel);
// Test-repo identifiers, secret patterns and repo-relative paths that must never appear in the published sample.
const SAMPLE_LEAK_RE = /david210690|lovable-supabase-mvp-starter|sk_live_|sk_test_|sk-ant-|sk-proj-|AKIA[0-9A-Z]{16}|gh[pousr]_[A-Za-z0-9]{36}|eyJ[A-Za-z0-9_-]{10,}\.eyJ|BEGIN [A-Z ]*PRIVATE KEY|APP_USR-\d{6,}|sb_secret_|AIza[0-9A-Za-z_-]{35}|re_[A-Za-z0-9]{8}_[A-Za-z0-9]{20,}|github\.com\/david210690|(^|[\s'"`>=])(\.?env|src\/|supabase\/migrations|package\.json)(?=$|[\s'"`<])/i;
function sampleRefFromPath(p) {
  const slug = String(p).replace(/\/$/, '').split('/').filter(Boolean).pop();
  return 'sample-' + (slug || 'home');
}
function sampleClean(text) {
  return !SAMPLE_LEAK_RE.test(String(text || ''));
}
const SAMPLE_LABEL = { es: /Ejemplo · repo de prueba/, pt: /Exemplo · repo de teste/, en: /Example · test repo/ };
const SAMPLE_DISC = { es: /chequeo automático, no auditoría/i, pt: /verificação automática, não auditoria/i, en: /automated check, not an audit/i };
module.exports = { isScanJsUrl, isScanLazyUrl, isScanJsRel, SAMPLE_LEAK_RE, sampleRefFromPath, sampleClean, SAMPLE_LABEL, SAMPLE_DISC };
