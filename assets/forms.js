// LaunchLatam platform v1 forms: post-scan lead capture and post-purchase order intake.
// Both need two switches: the build flag (meta ll-api data-leads/data-intake, set by build.py) and the API flag (/config).
// With the build flags off (default) this file is not even loaded. Flags are off until the
// updated privacy policy is approved and published. No cookies, no storage in the browser.
(function(){
"use strict";
var M=document.querySelector('meta[name="ll-api"]');if(!M)return;
var API=M.getAttribute("content"),L=(document.documentElement.lang||"es").slice(0,2),PRIV=M.getAttribute("data-privacy")||"";
var T={
es:{wfail:"Whop indica que el pago no se completó. Si se te cobró, escribinos con el recibo.",wok:"Recibimos los datos de tu compra en Whop. Completá lo que falta.",lh:"¿Te mando el informe y el plan de arreglo?",lp:"Dejanos tu email y te enviamos este resultado con los pasos para corregirlo. Sin spam.",em:"Tu email",send:"Enviarme el informe",cons:"Acepto que LaunchLatam guarde mi email y este resultado para enviarme el informe, según la ",priv:"Política de privacidad",ok:"Listo. Te escribimos dentro de 24 horas hábiles.",err:"No pudimos enviarlo. Probá de nuevo o escribinos.",bad:"Revisá el email.",consq:"Marcá la casilla para continuar.",rl:"Demasiados intentos. Esperá un minuto.",dup:"Ya recibimos este pedido. Te escribimos pronto.",iok:"Pedido recibido. Te escribimos dentro de 24 horas hábiles para pedirte acceso de lectura al repo."},
pt:{wfail:"A Whop indica que o pagamento não foi concluído. Se houve cobrança, escreva para nós com o recibo.",wok:"Recebemos os dados da sua compra na Whop. Complete o que falta.",lh:"Quer receber o relatório e o plano de correção?",lp:"Deixe seu email e enviamos este resultado com os passos para corrigir. Sem spam.",em:"Seu email",send:"Enviar o relatório",cons:"Aceito que a LaunchLatam guarde meu email e este resultado para me enviar o relatório, conforme a ",priv:"Política de privacidade",ok:"Pronto. Escrevemos em até 24 horas úteis.",err:"Não foi possível enviar. Tente de novo ou escreva para nós.",bad:"Confira o email.",consq:"Marque a caixa para continuar.",rl:"Muitas tentativas. Aguarde um minuto.",dup:"Já recebemos este pedido. Escrevemos em breve.",iok:"Pedido recebido. Escrevemos em até 24 horas úteis para pedir acesso de leitura ao repo."},
en:{wfail:"Whop says the payment did not complete. If you were charged, email us the receipt.",wok:"We got your Whop purchase details. Fill in the rest.",lh:"Want the report and a fix plan?",lp:"Leave your email and we'll send this result with the steps to fix it. No spam.",em:"Your email",send:"Send me the report",cons:"I agree that LaunchLatam stores my email and this result to send me the report, under the ",priv:"Privacy Policy",ok:"Done. We'll write within 24 business hours.",err:"We couldn't send it. Try again or email us.",bad:"Check the email.",consq:"Tick the box to continue.",rl:"Too many attempts. Wait a minute.",dup:"We already have this order. We'll write soon.",iok:"Order received. We'll write within 24 business hours to request read access to the repo."}
}[L]||{};
var cfgP=null;
function cfg(){if(!cfgP)cfgP=fetch(API+"/config",{credentials:"omit"}).then(function(r){return r.json()}).catch(function(){return {}});return cfgP}
function gc(n){try{if(window.goatcounter&&window.goatcounter.count)window.goatcounter.count({path:n,title:n,event:true})}catch(e){}}
function post(path,body){return fetch(API+path,{method:"POST",credentials:"omit",headers:{"Content-Type":"application/json"},body:JSON.stringify(body)}).then(function(r){return r.json().then(function(j){j._s=r.status;return j},function(){return {ok:false,_s:r.status}})},function(){return {ok:false,_s:0}})}
function msg(j){return j._s===429?T.rl:j.error==="order_already_received"?T.dup:j.error==="invalid_email"?T.bad:j.error==="consent_required"?T.consq:T.err}
function el(tag,attrs,html){var e=document.createElement(tag);for(var k in attrs)e.setAttribute(k,attrs[k]);if(html!=null)e.innerHTML=html;return e}
function esc(s){return String(s).replace(/[&<>"']/g,function(c){return {"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]})}

// ---- lead capture after a scan result ----
document.addEventListener("ll:result",function(ev){var out=ev.detail&&ev.detail.out;if(!out||M.getAttribute("data-leads")!=="1")return;
 cfg().then(function(c){if(!c||!c.lead_form||out.querySelector(".ll-lead"))return;
  var f=el("form",{"class":"field ll-lead",novalidate:"",style:"max-width:640px;margin-top:1.5rem"});
  f.innerHTML='<h3>'+T.lh+'</h3><p>'+T.lp+'</p><label for="ll-em">'+T.em+'</label><div style="display:flex;gap:.6rem;flex-wrap:wrap"><input id="ll-em" name="email" type="email" autocomplete="email" required maxlength="254" style="flex:1;min-width:220px"><button class="btn a" type="submit">'+T.send+'</button></div>'+
   '<div aria-hidden="true" style="position:absolute;left:-9999px"><label>Website<input name="website" tabindex="-1" autocomplete="off"></label></div>'+
   '<label class="consent"><input type="checkbox" name="consent" value="1" required> <span>'+T.cons+'<a href="'+esc(PRIV)+'">'+T.priv+'</a>.</span></label><p class="mono" role="status" aria-live="polite"></p>';
  out.appendChild(f);var st=f.querySelector("[role=status]");
  f.addEventListener("submit",function(e){e.preventDefault();if(!f.consent.checked){st.textContent=T.consq;return}
   var b=f.querySelector("button");b.disabled=true;
   var sc=parseInt(out.getAttribute("data-lead-score"),10);
   post("/lead",{email:f.email.value,target:out.getAttribute("data-lead-target")||"",score:isNaN(sc)?null:sc,ref:out.getAttribute("data-lead-ref")||"scan",lang:L,consent:true,website:f.website.value}).then(function(j){
    if(j.ok){st.textContent=T.ok;f.email.disabled=true;gc("lead_submit")}else{st.textContent=msg(j);b.disabled=false}})});
 })});

// ---- post-purchase order intake (/pedido/, /pt/pedido/, /en/order/) ----
var inf=document.getElementById("intake-form");
if(inf&&M.getAttribute("data-intake")==="1"){cfg().then(function(c){if(!c||!c.order_intake)return;inf.hidden=false;var off=document.getElementById("intake-off");if(off)off.hidden=true;
 var st=document.getElementById("intake-status"),W={};
 // Whop's post-purchase redirect appends ids (receipt_id/payment_id/payment, membership_id, state_id, plan_id, status/checkout_status).
 try{var q=new URLSearchParams(location.search),g=function(k){var v=q.get(k);return v&&/^[A-Za-z0-9_-]{3,64}$/.test(v)?v:null};
  W={payment_id:g("receipt_id")||g("payment_id")||g("payment"),membership_id:g("membership_id"),checkout_id:g("state_id")||g("checkout_id"),plan_id:g("plan_id"),status:g("checkout_status")||g("status")};
  var pl=q.get("plan");if(pl&&inf.plan.querySelector('option[value="'+pl.replace(/[^a-z0-9]/g,"")+'"]'))inf.plan.value=pl;
  if(W.plan_id){var o=inf.plan.querySelector('option[data-whop="'+W.plan_id+'"]');if(o)inf.plan.value=o.value}
  if(W.payment_id&&!inf.order_id.value)inf.order_id.value=W.payment_id;
  if(W.status&&/fail|cancel/i.test(W.status))st.textContent=T.wfail;else if(W.payment_id||W.membership_id)st.textContent=T.wok;
 }catch(e){}
 inf.addEventListener("submit",function(e){e.preventDefault();if(!inf.consent.checked){st.textContent=T.consq;return}
  var b=inf.querySelector("button[type=submit]");b.disabled=true;
  post("/order-intake",{order_id:inf.order_id.value.trim(),email:inf.email.value,target:inf.target.value.trim(),plan:inf.plan.value,notes:inf.notes.value,lang:L,consent:true,website:inf.website.value,whop:W}).then(function(j){
   if(j.ok){st.textContent=T.iok+" ("+(j.id||"")+")";gc("order_intake");Array.prototype.forEach.call(inf.elements,function(x){x.disabled=true})}else{st.textContent=msg(j);b.disabled=false}})});
})}
})();
