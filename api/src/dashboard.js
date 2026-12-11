// Private executive dashboard shell. The HTML/JS hold NO data: everything is fetched from /admin/dashboard
// with the bearer token the operator pastes (kept in sessionStorage of that tab only, never in the URL).
export const DASH_HTML = `<!doctype html><html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="robots" content="noindex,nofollow"><title>LaunchLatam · Centro de mando</title>
<style>
:root{--bg:#F2DCC0;--ink:#1E1412;--card:#FFF7EC;--acc:#E2522B;--ok:#2F7D4F;--bad:#B3261E;--mut:#6B5547}
@media (prefers-color-scheme:dark){:root{--bg:#1E1412;--ink:#F2DCC0;--card:#2A1E1B;--mut:#CDB59B}}
*{box-sizing:border-box}body{margin:0;font:15px/1.5 system-ui,sans-serif;background:var(--bg);color:var(--ink)}
header{display:flex;flex-wrap:wrap;gap:.75rem;align-items:center;justify-content:space-between;padding:1rem 1.25rem;border-bottom:2px solid var(--ink)}
h1{font-size:1.2rem;margin:0}h2{font-size:1rem;margin:0 0 .5rem;text-transform:uppercase;letter-spacing:.04em}
main{padding:1rem 1.25rem;display:grid;gap:1rem;grid-template-columns:repeat(auto-fit,minmax(300px,1fr))}
section{background:var(--card);border:1.5px solid var(--ink);border-radius:12px;padding:1rem;overflow:auto}
section.wide{grid-column:1/-1}.kpi{display:grid;grid-template-columns:repeat(auto-fit,minmax(130px,1fr));gap:.5rem}
.kpi div{border:1px solid var(--mut);border-radius:8px;padding:.5rem}.kpi b{display:block;font-size:1.5rem}.mut{color:var(--mut);font-size:.85rem}
table{border-collapse:collapse;width:100%;font-size:.85rem}td,th{padding:.3rem .4rem;border-bottom:1px solid var(--mut);text-align:left;vertical-align:top}
.ok{color:var(--ok);font-weight:600}.bad{color:var(--bad);font-weight:600}.bar{height:10px;background:var(--acc);border-radius:4px;min-width:2px}
button,select,input{font:inherit;padding:.45rem .7rem;border:1.5px solid var(--ink);border-radius:8px;background:var(--card);color:var(--ink);min-height:44px}
button.p{background:var(--ink);color:var(--bg)}#login{max-width:420px;margin:3rem auto;background:var(--card);border:1.5px solid var(--ink);border-radius:12px;padding:1.25rem}
#login input{width:100%;margin:.5rem 0}.row{display:flex;gap:.5rem;flex-wrap:wrap;align-items:center}
</style></head><body>
<header><h1>LaunchLatam · Centro de mando</h1><div class="row" id="ctl" hidden>
<label>Período <select id="days"><option value="7">7 días</option><option value="30" selected>30 días</option><option value="90">90 días</option><option value="365">365 días</option></select></label>
<select id="csv" aria-label="Exportar CSV"><option value="">Exportar CSV…</option><option>leads</option><option>orders</option><option>health</option><option>events</option><option>kpis</option></select>
<button id="out">Salir</button></div></header>
<form id="login" hidden><h2>Acceso privado</h2><p class="mut">Pegá el token de administrador. Se guarda solo en esta pestaña.</p>
<label for="tok">Token</label><input id="tok" type="password" autocomplete="off" required minlength="32"><button class="p" type="submit">Entrar</button><p id="err" class="bad" role="alert"></p></form>
<main id="app" hidden aria-live="polite"></main>
<script src="/dashboard.js" defer></script></body></html>`;

export const DASH_JS = `(function(){"use strict";
var K="ll_admin_tok",$=function(i){return document.getElementById(i)};
function esc(s){return String(s==null?"":s).replace(/[&<>"']/g,function(c){return{"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]})}
function v(x,suf){return x==null?'<span class="mut">sin datos aún</span>':esc(x)+(suf||"")}
function api(p){return fetch(p,{headers:{Authorization:"Bearer "+sessionStorage.getItem(K)},credentials:"omit",cache:"no-store"})}
function table(rows,cols){if(!rows||!rows.length)return'<p class="mut">sin datos aún</p>';return"<table><tr>"+cols.map(function(c){return"<th>"+esc(c[1])+"</th>"}).join("")+"</tr>"+rows.map(function(r){return"<tr>"+cols.map(function(c){var x=r[c[0]];if(c[0]==="ok")return'<td class="'+(x?"ok":"bad")+'">'+(x?"OK":"FALLA")+"</td>";return"<td>"+esc(x)+"</td>"}).join("")+"</tr>"}).join("")+"</table>"}
function bars(rows,lk,vk){if(!rows||!rows.length)return'<p class="mut">sin datos aún</p>';var m=Math.max.apply(null,rows.map(function(r){return r[vk]||0}))||1;return"<table>"+rows.map(function(r){return'<tr title="'+esc(r[lk])+": "+esc(r[vk])+'"><td>'+esc(r[lk])+'</td><td style="width:45%"><div class="bar" style="width:'+Math.round(100*(r[vk]||0)/m)+'%"></div></td><td>'+esc(r[vk])+"</td></tr>"}).join("")+"</table>"}
function kv(o){var k=Object.keys(o||{});if(!k.length)return'<span class="mut">sin datos aún</span>';return k.map(function(x){return esc(x)+": <b>"+esc(o[x])+"</b>"}).join(" · ")}
function delta(a,b){if(a==null||b==null)return"";if(!b)return' <span class="mut">(período anterior: '+b+")</span>";var d=Math.round(100*(a-b)/b);return' <span class="'+(d>=0?"ok":"bad")+'">'+(d>=0?"+":"")+d+"% vs anterior</span>"}
function whopBox(w){w=w||{};if(!w.connected)return'<p>Whop en vivo: <span class="mut">'+esc(w.note||"no conectado")+'</span></p>';var h='<p>Whop en vivo (solo lectura, LaunchLatam '+esc(w.account_id||"")+'): ';
if(w.wrong_account)return h+'<span class="bad">'+esc(w.error)+'</span></p>';
var p=w.payments,m=w.memberships;
h+='</p><div class="kpi"><div>Pagos Whop<b>'+v(p?p.total:null)+'</b></div><div>Pagos cobrados<b>'+v(p?p.paid:null)+'</b></div><div>Ingresos Whop (neto de reembolsos)<b>'+v(w.revenue_usd," USD")+'</b></div><div>Membresías Whop<b>'+v(m?m.total:null)+'</b></div><div>Membresías activas<b>'+v(m?m.active:null)+'</b></div></div>';
if(w.error)h+='<p class="bad">'+esc(w.error)+'</p>';
h+='<p class="mut">Consultado '+esc(w.fetched_at)+' UTC'+(w.cached?" (caché, máx. 10 min)":"")+'.</p>';return h}
function render(d){var o=d.overview,t=d.traffic,r=d.resources,h=d.health,s=d.revenue.scoreboard,kl=d.kpis.latest;
var sb=function(x){return x?esc(x.value_7d)+" (7 d) · "+esc(x.total)+" acum. <span class=mut>"+esc(x.day)+"</span>":'<span class="mut">sin datos aún</span>'};
$("app").innerHTML=
'<section class="wide"><h2>Resumen ejecutivo · '+d.days+' días</h2><div class="kpi">'+
'<div>Visitas<b>'+v(o.visits)+'</b>'+delta(o.visits,o.visits_prev)+'</div><div>Leads<b>'+v(o.leads_period)+'</b></div><div>Leads calificados (≥60)<b>'+v(o.leads_qualified)+'</b></div>'+
'<div>Pedidos (D1)<b>'+v(o.orders_period)+'</b></div><div>Ingresos D1<b>'+v(o.revenue_usd_d1," USD")+'</b></div><div>Ticket promedio<b>'+v(o.aov_usd," USD")+'</b></div>'+
'<div>Visita→lead<b>'+v(o.lead_rate_pct,"%")+'</b></div><div>Visita→pedido<b>'+v(o.order_rate_pct,"%")+'</b></div><div>Costo<b>'+esc(r.cost_usd)+' USD</b></div></div>'+
'<p class="mut">CAC, CLV, ROI, recompra y abandono: sin datos aún (se calculan cuando haya ventas reales). Generado '+esc(d.generated_at)+' UTC.</p></section>'+
'<section><h2>Próximas acciones</h2>'+(d.actions.length?"<ol>"+d.actions.map(function(a){return"<li>"+esc(a)+"</li>"}).join("")+"</ol>":'<p class="mut">Nada urgente.</p>')+'</section>'+
'<section><h2>Ingresos y ventas</h2>'+whopBox(d.revenue.whop_live)+'<p>Scoreboard (Whop vía Cobre):<br>Ventas: '+sb(s.ventas)+'<br>Ingresos USD: '+sb(s.ingresos_usd)+'<br>MRR USD: '+sb(s.mrr_usd)+'</p>'+table(d.revenue.d1_orders,[["plan","Plan"],["n","Pedidos"],["usd","USD"]])+'<p class="mut">'+esc(d.revenue.note)+'</p></section>'+
'<section><h2>Tráfico y marketing</h2>'+(t.connected&&!t.error?'<p class="mut">'+esc(t.source)+'</p><h3>Fuentes</h3>'+bars(t.refs,"name","count")+'<h3>Páginas</h3>'+bars(t.pages,"path","count"):'<p class="mut">'+esc(t.note||t.error)+'</p>')+'</section>'+
'<section><h2>Embudo (eventos)</h2>'+(t.event_counts?bars(t.event_counts.slice(0,15),"name","count"):'<p class="mut">sin datos aún</p>')+'<p class="mut">Scoreboard: escaneos '+sb(kl.escaneos)+'</p></section>'+
'<section class="wide"><h2>Leads (por puntaje)</h2><p>'+kv(d.leads.by_status)+'</p>'+table(d.leads.items,[["lead_score","Puntaje"],["created_at","Fecha"],["email","Email"],["target","App/repo"],["score","Escaneo"],["stack","Stack"],["intent","Intención"],["recommended_plan","Plan recomendado"],["ref","Origen"],["lang","Idioma"],["status","Estado"]])+'</section>'+
'<section class="wide"><h2>Pedidos</h2><p>'+kv(d.orders.by_status)+'</p>'+table(d.orders.items,[["created_at","Fecha"],["id","ID"],["plan","Plan"],["price_usd","USD"],["status","Estado"],["whop_order_id","Whop"]])+'</section>'+
'<section><h2>Salud del sistema</h2><p class="mut">'+esc(h.schedule)+' · corridas 24 h: '+esc(h.runs_24h)+'</p>'+table(h.last,[["name","Chequeo"],["status","HTTP"],["ms","ms"],["ok","Estado"]])+'<h3>Disponibilidad 7 días</h3>'+table(h.uptime_7d,[["name","Chequeo"],["pct","%"],["n","Muestras"]])+'</section>'+
'<section><h2>Recursos y costos</h2><p>'+esc(r.plan)+' · <b>'+esc(r.cost_usd)+' USD</b></p><p>Tamaño D1: '+v(r.d1_size_bytes==null?null:Math.round(r.d1_size_bytes/1024)," KB")+' de 5 GB</p><p>Filas: '+kv(r.d1_rows)+'</p><p class="mut">'+esc(r.note)+'</p>'+table(Object.keys(r.limits).map(function(k){return{k:k,v:r.limits[k]}}),[["k","Límite gratis"],["v","Valor"]])+'</section>'+
'<section><h2>Automatizaciones</h2>'+table(d.automations,[["name","Proceso"],["where","Dónde"],["schedule","Frecuencia"],["last","Última"]])+'</section>'+
'<section><h2>KPIs (scoreboard)</h2>'+table(Object.keys(kl).map(function(k){return kl[k]}),[["kpi","KPI"],["value_7d","7 días"],["goal_7d","Meta"],["total","Acum."],["day","Fecha"]])+'</section>'+
'<section class="wide"><h2>Actividad y auditoría</h2>'+table(d.events,[["created_at","Fecha"],["type","Tipo"],["entity_id","ID"],["detail","Detalle"]])+'</section>';}
function load(){$("app").innerHTML='<p>Cargando…</p>';api("/admin/dashboard?days="+$("days").value).then(function(r){if(r.status===401||r.status===503){sessionStorage.removeItem(K);show();$("err").textContent="Token inválido.";return}return r.json().then(render)}).catch(function(){$("app").innerHTML='<p class="bad">No se pudo cargar.</p>'})}
function show(){var t=!!sessionStorage.getItem(K);$("login").hidden=t;$("app").hidden=!t;$("ctl").hidden=!t;if(t)load()}
$("login").addEventListener("submit",function(e){e.preventDefault();sessionStorage.setItem(K,$("tok").value.trim());$("tok").value="";show()});
$("out").addEventListener("click",function(){sessionStorage.removeItem(K);show()});
$("days").addEventListener("change",load);
$("csv").addEventListener("change",function(){var k=this.value;this.value="";if(!k)return;api("/admin/export?kind="+k).then(function(r){return r.ok?r.blob():null}).then(function(b){if(!b)return;var a=document.createElement("a");a.href=URL.createObjectURL(b);a.download="launchlatam-"+k+"-"+new Date().toISOString().slice(0,10)+".csv";document.body.appendChild(a);a.click();a.remove()})});
show()})();`;
