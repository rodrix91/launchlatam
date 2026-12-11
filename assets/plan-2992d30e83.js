// LaunchLatam plan picker (/planes/, /pt/planos/, /en/plans/): deterministic recommendation from 4 answers,
// links to the existing Whop plans with ?ref=plan-<lang>-<plan>, optional email follow-up stored in D1 (POST /lead).
(function(){"use strict";
var f=document.getElementById("plan-quiz");if(!f)return;
var D=JSON.parse(f.getAttribute("data-plan")),out=document.getElementById("plan-rec"),lf=document.getElementById("plan-lead");
var M=document.querySelector('meta[name="ll-api"]'),API=M?M.getAttribute("content"):"",last=null;
function gc(n){try{if(window.goatcounter&&window.goatcounter.count)window.goatcounter.count({path:n,title:n,event:true})}catch(e){}}
function esc(s){return String(s).replace(/[&<>"']/g,function(c){return{"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]})}
function val(n){var x=f.querySelector('input[name="'+n+'"]:checked');return x?x.value:""}
function pick(a){if(a.stage==="maint")return{k:a.countries==="3"?"m79":"m29"};
 if(a.stage==="launch"){if(a.countries==="3")return{k:"l499"};return{k:a.scan==="ok"?"l149":"l299"}}
 return{k:"fix",scanFirst:a.scan==="none",why:a.scan==="none"?"fixscan":"fix"}}
function link(k){return D.links[k]+"?ref=plan-"+D.lang+"-"+k}
f.addEventListener("focusin",function o(){gc("plan_quiz_start");f.removeEventListener("focusin",o)});
f.addEventListener("submit",function(e){e.preventDefault();
 var a={stage:val("stage"),countries:val("countries"),scan:val("scan"),stack:val("stack")};
 if(!a.stage||!a.countries||!a.scan){var miss=f.querySelector("fieldset input[required]:not(:checked)");f.reportValidity&&f.reportValidity();return}
 var r=pick(a),k=r.k,n=D.names[k];last={a:a,k:k};
 var buy='<a class="btn '+(r.scanFirst?"s":"a")+'" data-plan-cta="'+k+'" href="'+esc(link(k))+'" rel="noopener">'+esc(D.buy.replace("{p}",n))+" · USD "+esc(D.prices[k])+"</a>";
 var sc='<a class="btn '+(r.scanFirst?"a":"s")+'" href="'+esc(D.scan)+'">'+esc(D.scan_first)+"</a>";
 out.innerHTML='<p class="mono">'+esc(D.rec)+'</p><h3>'+esc(n)+" · USD "+esc(D.prices[k])+'</h3><p><b>'+esc(D.why)+":</b> "+esc(D.reasons[r.why||k])+'</p><div class="ctas">'+(r.scanFirst?sc+buy:buy+sc)+"</div>";
 out.hidden=false;out.focus();gc("plan_quiz/"+k);if(lf&&API)lf.hidden=false});
document.addEventListener("click",function(e){var x=e.target.closest&&e.target.closest("[data-plan-cta]");if(x)gc("cta_click/plan-"+x.getAttribute("data-plan-cta"))});
if(lf&&API)lf.addEventListener("submit",function(e){e.preventDefault();var st=lf.querySelector(".lead-st"),b=lf.querySelector("button");
 if(!lf.email.checkValidity()||!lf.consent.checked){lf.reportValidity&&lf.reportValidity();return}
 b.disabled=true;var a=last?last.a:{};
 fetch(API+"/lead",{method:"POST",credentials:"omit",headers:{"Content-Type":"application/json"},body:JSON.stringify({email:lf.email.value,ref:"plan-"+D.lang,intent:{fix:"fix",launch:"launch",maint:"maintenance"}[a.stage]||"unsure",stack:a.stack||"",recommended_plan:last&&last.k?last.k:null,lang:D.lang,consent:true,website:lf.website.value})})
 .then(function(r){return r.json().then(function(j){j._s=r.status;return j},function(){return{ok:false,_s:r.status}})},function(){return{ok:false,_s:0}})
 .then(function(j){if(j.ok){st.textContent=D.ok;lf.email.disabled=true;gc("lead_submit/plan-"+(last?last.k:"none"))}else{st.textContent=j._s===429?D.rl:D.err;b.disabled=false}})});
})();
