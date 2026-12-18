#!/usr/bin/env python3
"""LaunchLatam static site generator. Run: python3 build.py -> writes ./site"""
import json, os, html, datetime, re, hashlib, shutil, glob as _glob
from siteconf import BASE, OLD_BASE  # public base URL (see siteconf.py)
from urllib.parse import urlsplit as _us
from growth import PLAN_ALTS, TRUST_ALTS
BASE_HOST = _us(BASE).netloc
BASE_PATH = _us(BASE).path or ""
ROOT = os.environ.get("OUT", os.path.join(os.path.dirname(os.path.abspath(__file__)), "site"))
# Fingerprinted public names (hash_static_assets() rewrites these before pages are written).
CSS_FILE, SCAN_FILE, SCAN_LAZY_FILE, PLAN_FILE = "site.css", "scan.js", "scan-lazy.js", "plan.js"
TODAY = datetime.date.today().isoformat()
MAIL = "rodrixlabs@mail.grokbot.com"
# T-101 analytics: GoatCounter site code (the "CODIGO" in https://CODIGO.goatcounter.com). Empty = analytics fully omitted.
GOATCOUNTER = os.environ.get("GOATCOUNTER", "launchlatam")
W = {  # Whop checkout links
 "fix": "https://whop.com/checkout/plan_piOLtMVL76dAx",
 "l149": "https://whop.com/checkout/plan_UGMauz38tKkaT",
 "l299": "https://whop.com/checkout/plan_t6dbTisrUWPgl",
 "l499": "https://whop.com/checkout/plan_K1J2c5WGRJ8Yc",
 "m29": "https://whop.com/checkout/plan_n0Z3I4XdzCcu2",
 "m79": "https://whop.com/checkout/plan_7wGfi5iJUIHOB",
 "news": "https://whop.com/checkout/plan_7H8t4KYzcCwLS",
}
SRC = {
 "sym": "https://www.symbioticsec.ai/blog/we-scanned-1-072-vibe-coded-apps-98-had-security-flaws",
 "cve": "https://mattpalmer.io/posts/2025/05/statement-on-CVE-2025-48757/",
 "stripe": "https://stripe.com/global",
}
LOGO = '<svg viewBox="0 0 40 40" aria-hidden="true"><circle cx="20" cy="20" r="18" fill="none" stroke="currentColor" stroke-width="2.5" stroke-dasharray="4 3"/><path d="M11 25 L20 10 L29 25 Z" fill="#E2522B"/><path d="M14 29h12" stroke="currentColor" stroke-width="2.5" stroke-linecap="round"/></svg>'
PERSON = {"@type":"Person","name":"Rodrigo Pantoja Navajas","jobTitle":"Data Science Manager","url":BASE+"/sobre/","sameAs":["https://x.com/RODRX_NOVA","https://www.linkedin.com/in/rodrigo-p-625862153"]}
GC_SCRIPT = " https://gc.zgo.at" if GOATCOUNTER else ""
GC_CONNECT = GC_IMG = " https://*.goatcounter.com" if GOATCOUNTER else ""
# T-108 URL scan (Level A). Worker origin, e.g. "https://launchlatam-urlscan.<subdomain>.workers.dev".
# PLACEHOLDER: empty = URL mode not rendered and CSP unchanged (the live site stays exactly as on main).
# Only set it (env URLSCAN_WORKER) for local QA builds until Terms/Privacy are updated and Rodrigo approves.
URLSCAN_WORKER = os.environ.get("URLSCAN_WORKER", "https://launchlatam-urlscan.rodrixlabs-launchlatam-cloudflare.workers.dev").rstrip("/")
URLSCAN_CONNECT = (" " + URLSCAN_WORKER) if URLSCAN_WORKER else ""
# Platform v1 API (Cloudflare Worker + D1, see api/). Pages with a scan form or the order intake form may call it.
API = os.environ.get("API_ORIGIN", "https://launchlatam-api.rodrixlabs-launchlatam-cloudflare.workers.dev").rstrip("/")
PRIV_PATH = {"es": "/privacidad/", "pt": "/pt/privacidade/", "en": "/en/privacy/"}
# Front-end switches for the forms that store personal data. ON since 2026-11-30 (privacy update published). Set "0" to turn off;
# then set both here AND in api/wrangler.toml. While "0", pages never contact the API (no meta, no CSP entry, no forms.js).
FEATURE_LEADS = os.environ.get("FEATURE_LEADS", "1") == "1"
FEATURE_ORDER_INTAKE = os.environ.get("FEATURE_ORDER_INTAKE", "1") == "1"
GC_TAG = f'<script data-goatcounter="https://{GOATCOUNTER}.goatcounter.com/count" async src="https://gc.zgo.at/count.js"></script>' if GOATCOUNTER else ""
LOCALES = {"es": ("es-419", "/"), "pt": ("pt-BR", "/pt/"), "en": ("en", "/en/")}

def page(lang, path, title, desc, body, alts=None, schema=None, dock=None, og=None):
    ogi = BASE + (og or "/assets/og.png")
    hl, _ = LOCALES[lang]
    url = BASE + path
    alts = alts or {lang: path}
    alt_links = "".join(f'<link rel="alternate" hreflang="{LOCALES[l][0]}" href="{BASE}{p}">' for l, p in alts.items())
    if "es" in alts: alt_links += f'<link rel="alternate" hreflang="x-default" href="{BASE}{alts["es"]}">'
    lk=[]
    for l in LOCALES:
        cur=' aria-current="true"' if l==lang else ''
        lk.append(f'<a href="{BASE}{alts.get(l, LOCALES[l][1])}" hreflang="{LOCALES[l][0]}" lang="{LOCALES[l][0]}"{cur}>{l.upper()}</a>')
    langs="".join(lk)
    sch = "".join(f'<script type="application/ld+json">{json.dumps(s, ensure_ascii=False)}</script>' for s in (schema or []))
    D = DOCK[lang] if dock is None else dock
    home = LOCALES[lang][1]
    items=[]
    for i,(t,h) in enumerate(D):
        if i==len(D)-1: items.append(f'<a class="go" href="{BASE}{home}{h}">{t}</a>')
        else:
            cl=' class="hide-s"' if i in (1,3) else ''
            items.append(f'<a{cl} href="{BASE}{home}{h}"><span class="n">{i+1:02d}</span>{t}</a>')
    nav_lbl={"es":"Principal","pt":"Principal","en":"Main"}[lang]
    dock_html = f'<nav class="dock" aria-label="{nav_lbl}">' + "".join(items) + '</nav>'
    uc = URLSCAN_CONNECT if 'id="url-form"' in body else ""  # T-108: worker origin only on pages with the URL form
    use_api = bool(API) and ((FEATURE_LEADS and ('id="scan-form"' in body or 'id="plan-lead"' in body)) or (FEATURE_ORDER_INTAKE and 'id="intake-form"' in body))
    ac = (" " + API) if use_api else ""
    api_meta = f'<meta name="ll-api" content="{API}" data-forms="{BASE}/assets/forms.js" data-privacy="{BASE}{PRIV_PATH[lang]}" data-leads="{int(FEATURE_LEADS)}" data-intake="{int(FEATURE_ORDER_INTAKE)}">' if use_api else ""
    fjs = f'<script src="{BASE}/assets/forms.js" defer></script>' if (use_api and 'id="intake-form"' in body) else ""
    # T-110: blog pages with the embedded scan box load a tiny loader; scan.js is fetched lazily (near the box / on interaction).
    sjs = SCAN_LAZY_FILE if "data-lazy-scan" in body else SCAN_FILE
    if 'id="plan-quiz"' in body: fjs += f'<script src="{BASE}/assets/{PLAN_FILE}" defer></script>'

    return f'''<!doctype html><html lang="{hl}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>{html.escape(title)}</title><meta name="description" content="{html.escape(desc)}">
<link rel="canonical" href="{url}">{alt_links}
<meta http-equiv="Content-Security-Policy" content="default-src 'self'; script-src 'self' 'sha256-PLACEHOLDER'{GC_SCRIPT}; style-src 'self' 'unsafe-inline'; img-src 'self' data:{GC_IMG}; font-src 'self'; connect-src 'self' https://api.github.com https://raw.githubusercontent.com{GC_CONNECT}{uc}{ac}; form-action 'self'; base-uri 'self'; object-src 'none'; upgrade-insecure-requests">
<meta name="referrer" content="strict-origin-when-cross-origin">{api_meta}
<meta name="google-site-verification" content="ZtPoEPg8NinMyCsJ78acEyxd46AO3bJxT2z6dfDGVHA" />
<meta name="google-site-verification" content="JAC6HnFJKS9AK7ligZgx1ZbeZGZWmVEsYp6LdNs8ibg" />
<meta name="theme-color" content="#1E1412"><link rel="icon" href="{BASE}/assets/favicon.svg" type="image/svg+xml">
<link rel="preload" href="{BASE}/fonts/bricolage.woff2" as="font" type="font/woff2" crossorigin>
<link rel="stylesheet" href="{BASE}/assets/{CSS_FILE}">
<meta property="og:type" content="website"><meta property="og:site_name" content="LaunchLatam"><meta property="og:title" content="{html.escape(title)}"><meta property="og:description" content="{html.escape(desc)}"><meta property="og:url" content="{url}"><meta property="og:image" content="{ogi}"><meta property="og:image:width" content="1200"><meta property="og:image:height" content="630"><meta property="og:locale" content="{hl.replace('-','_')}">
<meta name="twitter:card" content="summary_large_image"><meta name="twitter:image" content="{ogi}">
{sch}<script src="{BASE}/assets/{sjs}" defer></script>{fjs}{GC_TAG}</head><body>
<a class="skip" href="#main">{ {"es":"Saltar al contenido","pt":"Pular para o conteúdo","en":"Skip to content"}[lang] }</a>
<header class="wrap mast"><a class="brand" href="{BASE}{home}">{LOGO}<span>LaunchLatam</span></a><div class="lang" aria-label="Idioma / Language">{langs}</div></header>
<main id="main">{body}</main>{FOOT[lang]}{dock_html}</body></html>'''

DOCK = {
 "es": [("Problema","#problema"),("Cómo funciona","#como"),("Precios","#precios"),("FAQ","#faq"),("Escaneo gratis","#escaneo")],
 "pt": [("Problema","#problema"),("Como funciona","#como"),("Preços","#precios"),("FAQ","#faq"),("Scan grátis","#escaneo")],
 "en": [("Problem","#problema"),("How it works","#como"),("Pricing","#precios"),("FAQ","#faq"),("Free scan","#escaneo")],
}
def foot(lang, tag, news, legal, links):
    return f'''<footer><div class="wrap fgrid"><div><a class="brand" href="{BASE}{LOCALES[lang][1]}" style="color:var(--sal)">{LOGO}<span>LaunchLatam</span></a><p>{tag}</p><p>{news}</p><div class="news"><a class="btn a" href="{W["news"]}" rel="noopener">{ {"es":"Suscribirme gratis","pt":"Assinar grátis","en":"Subscribe free"}[lang] }</a></div></div>
<div><p class="mono">{ {"es":"Recursos","pt":"Recursos","en":"Resources"}[lang] }</p><ul>{links}</ul></div><div><p class="mono">Legal</p><ul>{legal}</ul></div></div>
<div class="wrap"><p style="margin-top:2rem">© 2026 LaunchLatam · <a href="{ {"es":"https://quiposa.pages.dev/","pt":"https://quiposa.pages.dev/","en":"https://quiposa.pages.dev/en/"}[lang] }">{ {"es":"Un producto de Quiposa","pt":"Um produto da Quiposa","en":"A product of Quiposa"}[lang] }</a> · <a href="mailto:{MAIL}">{MAIL}</a></p></div></footer>'''
FOOT = {
 "es": foot("es","Dejamos tu app hecha con IA lista para lanzar y cobrar en Latinoamérica.","Boletín semanal: seguridad, cobros y lanzamiento de apps hechas con IA. Sin spam, te das de baja cuando quieras.",
   f'<li><a href="{BASE}/terminos/">Términos</a></li><li><a href="{BASE}/privacidad/">Privacidad</a></li><li><a href="{BASE}/devoluciones/">Devoluciones</a></li><li><a href="{BASE}/cancelacion/">Cancelación</a></li>',
   f'<li><a href="{BASE}/blog/">Blog</a></li><li><a href="{BASE}/sobre/">Sobre nosotros</a></li><li><a href="{BASE}/escaneo/">Escaneo gratis</a></li><li><a href="{BASE}/auditoria-seguridad-lovable/">Auditoría de seguridad Lovable</a></li><li><a href="{BASE}/revisar-rls-supabase/">Revisar RLS de Supabase</a></li><li><a href="{BASE}/planes/">Planes y precios</a></li><li><a href="{BASE}/confianza/">Centro de confianza</a></li><li><a href="{BASE}/afiliados/">Afiliados</a></li><li><a href="{BASE}/llms.txt">llms.txt</a></li>'),
 "pt": foot("pt","Deixamos seu app feito com IA pronto para lançar e cobrar na América Latina.","Boletim semanal (em espanhol): segurança, pagamentos e lançamento de apps feitos com IA.",
   f'<li><a href="{BASE}/pt/termos/">Termos</a></li><li><a href="{BASE}/pt/privacidade/">Privacidade</a></li><li><a href="{BASE}/pt/reembolsos/">Reembolsos</a></li><li><a href="{BASE}/pt/cancelamento/">Cancelamento</a></li>',
   f'<li><a href="{BASE}/pt/blog/">Blog</a></li><li><a href="{BASE}/pt/sobre/">Sobre nós</a></li><li><a href="{BASE}/pt/#escaneo">Scan grátis</a></li><li><a href="{BASE}/pt/auditoria-seguranca-lovable/">Auditoria de segurança Lovable</a></li><li><a href="{BASE}/pt/verificar-rls-supabase/">Verificar RLS do Supabase</a></li><li><a href="{BASE}/pt/planos/">Planos e preços</a></li><li><a href="{BASE}/pt/confianca/">Central de confiança</a></li><li><a href="{BASE}/pt/afiliados/">Afiliados</a></li>'),
 "en": foot("en","We make your AI-built app ready to launch and get paid in Latin America.","Weekly newsletter (in Spanish): security, payments and launching AI-built apps.",
   f'<li><a href="{BASE}/en/terms/">Terms</a></li><li><a href="{BASE}/en/privacy/">Privacy</a></li><li><a href="{BASE}/en/refunds/">Refunds</a></li><li><a href="{BASE}/en/cancellation/">Cancellation</a></li>',
   f'<li><a href="{BASE}/en/blog/">Blog</a></li><li><a href="{BASE}/en/about/">About</a></li><li><a href="{BASE}/en/#escaneo">Free scan</a></li><li><a href="{BASE}/en/lovable-security-audit/">Lovable security audit</a></li><li><a href="{BASE}/en/check-supabase-rls/">Check Supabase RLS</a></li><li><a href="{BASE}/en/plans/">Plans and pricing</a></li><li><a href="{BASE}/en/trust/">Trust center</a></li><li><a href="{BASE}/en/affiliates/">Affiliates</a></li>'),
}

# ---------- HOME COPY ----------
C = {
"es": dict(
 title="LaunchLatam · Tu app hecha con IA, lista para cobrar en LatAm",
 desc="Seguridad, Mercado Pago y cumplimiento de datos para apps hechas con Lovable, Bolt, Cursor o Replit. Escaneo gratis, correcciones desde $29.",
 kicker="Aduana para apps hechas con IA",
 h1="Tu app ya funciona. <em>Ahora que pase la aduana.</em>",
 lede="Revisamos, corregimos y dejamos lista para cobrar tu app de Lovable, Bolt, Cursor o Replit: seguridad, Mercado Pago o Pix y lo básico de protección de datos de tu país.",
 c1="Escanear mi repo gratis", c2="Ver precios",
 pp=[("Row Level Security","bad","FALTA"),("Clave service_role","bad","EXPUESTA"),("Cobro local","bad","SOLO STRIPE"),("Política de privacidad","bad","NO HAY"),("Cabeceras CSP","ok","LISTO")],
 stamp="APTA<br>PARA<br>COBRAR",
 pk="01 · Problema", ph="La IA te arma la app en una tarde. El control de aduana no viene incluido.",
 ev=[("98%","de 1.072 apps hechas con IA sobre Supabase tenían al menos una falla de seguridad; 16% tenía una crítica.","Symbiotic Security, junio 2026","sym"),
     ("170","apps de Lovable dejaban leer o escribir su base de datos sin login (10,3% de 1.645 analizadas).","Matt Palmer, CVE-2025-48757","cve"),
     ("2","países de Latinoamérica donde Stripe abre cuentas locales: México y Brasil. El resto queda afuera o paga más.","Stripe Global","stripe")],
 hk="02 · Cómo funciona", hh="Cuatro controles, una sola fila.",
 steps=[("Escaneo gratis","Pegás tu repo público de GitHub. En segundos ves secretos expuestos, tablas sin RLS, cobros y páginas legales que faltan."),
        ("Fix Pack","Por $29 corregimos las fallas críticas y te mandamos un pull request para que revises cada cambio."),
        ("Lanzamiento","Conectamos Mercado Pago, Pix u OXXO, agregamos privacidad y términos para tu país y dejamos el deploy listo."),
        ("Mantenimiento","Cada semana re-escaneamos, parchamos dependencias y te avisamos de cambios normativos. Cancelás cuando quieras.")],
 sk="03 · Escaneo gratis", sh="Escaneá tu repo antes de que lo haga otro.",
 sp="En modo repo, el escaneo corre en tu navegador contra repos públicos de GitHub y tu código nunca pasa por nuestros servidores. En modo URL, la consulta pasa por nuestro relay, que no guarda ni registra nada.",
 slab="Repositorio de GitHub", sph="usuario/mi-app", sbtn="Escanear",
 priv="¿Repo privado o sin GitHub?", privp="Usá el chequeo guiado (2 minutos) o escribinos a",
 prk="04 · Precios", prh="Pagás por resultado, no por horas.",
 prp="Precios en USD. Whop acepta tarjeta, Mercado Pago, Pix, OXXO y más según tu país.",
 tiers=[("Fix Pack","29","pago único",["Corrección de hasta 5 fallas críticas del escaneo","Pull request revisable, nada se aplica sin tu OK","Entrega en 72 h hábiles"],"fix","Corregir mi app",False),
        ("Lanzamiento Pro","299","pago único",["Todo el Fix Pack, sin límite de fallas críticas","Mercado Pago, Pix u OXXO + suscripciones","Privacidad y términos para 1 país","Deploy en producción con cabeceras seguras"],"l299","Lanzar mi app",True),
        ("Lanzamiento Regional","499","pago único",["Todo Pro, para hasta 3 países","2 pasarelas de pago locales","Versión en español y portugués","Checklist de cumplimiento por país"],"l499","Lanzar en 3 países",False)],
 ess=("Lanzamiento Esencial","149","Seguridad completa + 1 cobro local + páginas legales básicas.","l149","Elegir Esencial"),
 subs=[("Mantenimiento Base","29","Escaneo semanal, parches de seguridad y dependencias al día.","m29"),("Mantenimiento Pro","79","Todo Base + monitoreo de cobros, cambios normativos y 2 h de mejoras al mes.","m79")],
 mes=" cada 30 días", sub="Suscribirme",
 fk="05 · Preguntas", fh="Preguntas frecuentes",
 faq=[("¿Qué es LaunchLatam?","Un servicio operado por agentes de IA, con revisión y aprobación antes de aplicar cualquier cambio en tu app, que deja apps hechas con Lovable, Bolt, Cursor o Replit listas para lanzar y cobrar en Latinoamérica: seguridad, pagos locales y lo básico de protección de datos."),
      ("¿El escaneo gratis es seguro para mi código?","Sí. Corre en tu navegador y lee solo repos públicos de GitHub mediante la API pública de GitHub. No guardamos ni recibimos tu código. Revisa el código del repo, no tu app en vivo ni tu base de datos."),
      ("¿Tocan mi app sin permiso?","No. Todo cambio llega como pull request en tu repositorio. Vos lo revisás y lo aprobás. Nunca te pedimos la clave service_role ni contraseñas por correo."),
      ("¿Qué pasarelas de pago integran?","Mercado Pago (Argentina, México, Brasil, Chile, Colombia, Perú, Uruguay), Pix en Brasil, OXXO en México y Stripe donde tenga sentido. Elegimos según tu país y el de tus clientes."),
      ("¿Esto reemplaza a un abogado?","No. Agregamos páginas de privacidad y términos basadas en la ley de datos de cada país (por ejemplo LGPD en Brasil o Ley 25.326 en Argentina) y una checklist. Para casos sensibles, como salud o finanzas, te recomendamos revisión legal."),
      ("¿Cuánto tarda?","El Fix Pack, 72 horas hábiles. Un lanzamiento, de 5 a 10 días hábiles según países y pasarelas."),
      ("¿Y si no quedo conforme?","En los servicios de pago único: si todavía no empezamos, si no entregamos lo acordado o si nos atrasamos más de 5 días hábiles sobre el plazo prometido, te reembolsamos el 100% de lo pagado por ese servicio. Si frenás un trabajo ya empezado, el reembolso es proporcional al trabajo que no hicimos. Tenés 14 días corridos para pedirlo. Un pull request entregado cuenta como entregado, aunque no lo apliques. Las suscripciones se cancelan cuando quieras y los períodos ya pagados no se reembolsan. Todo el detalle está en la política de devoluciones.")],
 ak="06 · Quiénes somos", ah="Un equipo chico, con agentes que no se cansan.",
 ap="LaunchLatam nace en Bolivia, de Rodrigo Pantoja, data scientist manager que construye con agentes de IA todos los días. Los agentes hacen el escaneo y el primer borrador de cada corrección, con revisión y aprobación antes de aplicar cualquier cambio en tu app. Todavía no tenemos clientes que mostrar: preferimos decírtelo a inventarlos.",
 bk="Recursos", bh="Del blog",
),
"pt": dict(
 title="LaunchLatam · Seu app feito com IA, pronto para cobrar na América Latina",
 desc="Segurança, Pix, Mercado Pago e LGPD para apps feitos com Lovable, Bolt, Cursor ou Replit. Scan grátis, correções a partir de US$29.",
 kicker="Alfândega para apps feitos com IA",
 h1="Seu app já funciona. <em>Agora ele passa na alfândega.</em>",
 lede="Revisamos, corrigimos e deixamos seu app do Lovable, Bolt, Cursor ou Replit pronto para cobrar: segurança, Pix ou Mercado Pago e o básico da LGPD.",
 c1="Escanear meu repo grátis", c2="Ver preços",
 pp=[("Row Level Security","bad","FALTA"),("Chave service_role","bad","EXPOSTA"),("Pagamento local","bad","SÓ STRIPE"),("Política de privacidade","bad","NÃO TEM"),("Cabeçalhos CSP","ok","OK")],
 stamp="APTO<br>PARA<br>COBRAR",
 pk="01 · Problema", ph="A IA monta o app em uma tarde. A alfândega não vem incluída.",
 ev=[("98%","de 1.072 apps feitos com IA sobre Supabase tinham ao menos uma falha de segurança; 16% tinham uma crítica.","Symbiotic Security, junho 2026","sym"),
     ("170","apps do Lovable deixavam ler ou gravar o banco sem login (10,3% de 1.645 analisados).","Matt Palmer, CVE-2025-48757","cve"),
     ("2","países da América Latina onde a Stripe abre contas locais: México e Brasil.","Stripe Global","stripe")],
 hk="02 · Como funciona", hh="Quatro controles, uma só fila.",
 steps=[("Scan grátis","Cole seu repo público do GitHub. Em segundos você vê segredos expostos, tabelas sem RLS, pagamentos e páginas legais que faltam."),
        ("Fix Pack","Por US$29 corrigimos as falhas críticas e enviamos um pull request para você revisar."),
        ("Lançamento","Conectamos Pix e Mercado Pago, adicionamos privacidade e termos conforme a LGPD e deixamos o deploy pronto."),
        ("Manutenção","Toda semana re-escaneamos, atualizamos dependências e avisamos sobre mudanças regulatórias.")],
 sk="03 · Scan grátis", sh="Escaneie seu repo antes que outra pessoa o faça.",
 sp="No modo repo, o scan roda no seu navegador sobre repos públicos do GitHub e seu código nunca passa pelos nossos servidores. No modo URL, a consulta passa pelo nosso relay, que não guarda nem registra nada.",
 slab="Repositório do GitHub", sph="usuario/meu-app", sbtn="Escanear",
 priv="Repo privado ou sem GitHub?", privp="Use o checklist guiado (2 minutos) ou escreva para",
 prk="04 · Preços", prh="Você paga pelo resultado, não por hora.",
 prp="Preços em USD. A Whop aceita cartão, Pix, Mercado Pago e mais, conforme seu país.",
 tiers=[("Fix Pack","29","pagamento único",["Correção de até 5 falhas críticas do scan","Pull request revisável, nada sem o seu OK","Entrega em 72 h úteis"],"fix","Corrigir meu app",False),
        ("Lançamento Pro","299","pagamento único",["Tudo do Fix Pack, sem limite de falhas críticas","Pix, Mercado Pago + assinaturas","Privacidade e termos (LGPD)","Deploy em produção com cabeçalhos seguros"],"l299","Lançar meu app",True),
        ("Lançamento Regional","499","pagamento único",["Tudo do Pro, para até 3 países","2 gateways de pagamento locais","Versão em português e espanhol","Checklist de conformidade por país"],"l499","Lançar em 3 países",False)],
 ess=("Lançamento Essencial","149","Segurança completa + 1 pagamento local + páginas legais básicas.","l149","Escolher Essencial"),
 subs=[("Manutenção Base","29","Scan semanal, patches de segurança e dependências em dia.","m29"),("Manutenção Pro","79","Tudo do Base + monitoramento de pagamentos, mudanças regulatórias e 2 h de melhorias por mês.","m79")],
 mes=" a cada 30 dias", sub="Assinar",
 fk="05 · Perguntas", fh="Perguntas frequentes",
 faq=[("O que é a LaunchLatam?","Um serviço operado por agentes de IA, com revisão e aprovação antes de aplicar qualquer mudança no seu app, que deixa apps feitos com Lovable, Bolt, Cursor ou Replit prontos para lançar e cobrar na América Latina."),
      ("O scan grátis é seguro para o meu código?","Sim. Ele roda no seu navegador e lê apenas repos públicos pela API pública do GitHub. Não recebemos nem guardamos seu código."),
      ("Vocês mexem no app sem permissão?","Não. Toda mudança chega como pull request no seu repositório, e você aprova."),
      ("Quais meios de pagamento vocês integram?","Pix e Mercado Pago no Brasil, Mercado Pago no resto da região, OXXO no México e Stripe quando faz sentido."),
      ("Isso substitui um advogado?","Não. Criamos páginas de privacidade e termos com base na LGPD e um checklist. Para dados sensíveis, recomendamos revisão jurídica."),
      ("Quanto tempo leva?","Fix Pack: 72 horas úteis. Lançamento: 5 a 10 dias úteis."),
      ("E se eu não ficar satisfeito?","Nos serviços de pagamento único: se ainda não começamos, se não entregarmos o combinado ou se atrasarmos mais de 5 dias úteis em relação ao prazo prometido, reembolsamos 100% do valor pago por esse serviço. Se você interromper um trabalho já iniciado, o reembolso é proporcional ao trabalho que não fizemos. Você tem 14 dias corridos para pedir. Um pull request entregue conta como entregue, mesmo que você não o aplique. As assinaturas podem ser canceladas quando quiser, e os períodos já pagos não são reembolsados. Todos os detalhes estão na política de reembolso.")],
 ak="06 · Quem somos", ah="Uma equipe pequena, com agentes que não se cansam.",
 ap="A LaunchLatam nasceu na Bolívia, criada por Rodrigo Pantoja, gerente de ciência de dados que constrói com agentes de IA todos os dias. Os agentes fazem o scan e o primeiro rascunho de cada correção, com revisão e aprovação antes de aplicar qualquer mudança no seu app. Ainda não temos clientes para mostrar, e preferimos dizer isso a inventá-los.",
 bk="Recursos", bh="Do blog (em espanhol)",
),
"en": dict(
 title="LaunchLatam · Make your AI-built app ready to get paid in Latin America",
 desc="Security fixes, Mercado Pago and Pix payments, and data-protection basics for apps built with Lovable, Bolt, Cursor or Replit. Free scan, fixes from $29.",
 kicker="Customs check for AI-built apps",
 h1="Your app works. <em>Now get it through customs.</em>",
 lede="We review, fix and make your Lovable, Bolt, Cursor or Replit app ready to charge in Latin America: security, Mercado Pago or Pix, and per-country data-protection basics.",
 c1="Scan my repo free", c2="See pricing",
 pp=[("Row Level Security","bad","MISSING"),("service_role key","bad","EXPOSED"),("Local payments","bad","STRIPE ONLY"),("Privacy policy","bad","NONE"),("CSP headers","ok","READY")],
 stamp="CLEARED<br>TO<br>CHARGE",
 pk="01 · Problem", ph="AI builds the app in an afternoon. Customs isn't included.",
 ev=[("98%","of 1,072 AI-built Supabase apps had at least one security flaw; 16% had a critical one.","Symbiotic Security, June 2026","sym"),
     ("170","Lovable apps let anyone read or write their database without logging in (10.3% of 1,645 analyzed).","Matt Palmer, CVE-2025-48757","cve"),
     ("2","Latin American countries where Stripe offers local accounts: Mexico and Brazil.","Stripe Global","stripe")],
 hk="02 · How it works", hh="Four checkpoints, one line.",
 steps=[("Free scan","Paste your public GitHub repo. In seconds you see exposed secrets, tables without RLS, and missing payments or legal pages."),
        ("Fix Pack","For $29 we fix the critical issues and send a pull request you review."),
        ("Launch","We wire Mercado Pago, Pix or OXXO, add privacy and terms for your country, and ship the deploy."),
        ("Maintenance","Weekly rescans, dependency patches and regulatory alerts. Cancel anytime.")],
 sk="03 · Free scan", sh="Scan your repo before someone else does.",
 sp="In repo mode, the scan runs in your browser against public GitHub repos and your code never touches our servers. In URL mode, the request goes through our relay, which stores and logs nothing.",
 slab="GitHub repository", sph="user/my-app", sbtn="Scan",
 priv="Private repo or no GitHub?", privp="Use the 2-minute guided check, or email",
 prk="04 · Pricing", prh="Pay for outcomes, not hours.",
 prp="Prices in USD. Whop accepts cards, Mercado Pago, Pix, OXXO and more depending on your country.",
 tiers=[("Fix Pack","29","one-time",["Fix up to 5 critical scan findings","Reviewable pull request, nothing ships without your OK","Delivered in 72 business hours"],"fix","Fix my app",False),
        ("Launch Pro","299","one-time",["Everything in Fix Pack, no cap on critical issues","Mercado Pago, Pix or OXXO + subscriptions","Privacy & terms for 1 country","Production deploy with secure headers"],"l299","Launch my app",True),
        ("Regional Launch","499","one-time",["Everything in Pro, for up to 3 countries","2 local payment gateways","Spanish and Portuguese versions","Per-country compliance checklist"],"l499","Launch in 3 countries",False)],
 ess=("Essential Launch","149","Full security + 1 local payment method + basic legal pages.","l149","Choose Essential"),
 subs=[("Maintenance Base","29","Weekly scan, security patches, dependencies kept current.","m29"),("Maintenance Pro","79","Everything in Base + payment monitoring, regulatory changes and 2 h of improvements a month.","m79")],
 mes=" every 30 days", sub="Subscribe",
 fk="05 · Questions", fh="FAQ",
 faq=[("What is LaunchLatam?","An agent-operated service, with review and approval before any change is applied to your app, that makes apps built with Lovable, Bolt, Cursor or Replit ready to launch and get paid in Latin America: security, local payments and data-protection basics."),
      ("Is the free scan safe for my code?","Yes. It runs in your browser and only reads public repos via GitHub's public API. We never receive or store your code. It checks repo code, not your live app or database."),
      ("Will you change my app without permission?","No. Every change arrives as a pull request you review and approve."),
      ("Which payment providers do you integrate?","Mercado Pago across the region, Pix in Brazil, OXXO in Mexico, and Stripe where it fits."),
      ("Does this replace a lawyer?","No. We add privacy and terms pages based on each country's data law (e.g. Brazil's LGPD) plus a checklist. For sensitive data, get legal review."),
      ("How long does it take?","Fix Pack: 72 business hours. Launch: 5–10 business days."),
      ("What if I'm not satisfied?","For one-time services: if we haven't started yet, don't deliver what was agreed, or are more than 5 business days late on the promised timeline, we refund 100% of the amount paid for that service. If you stop work already started, the refund is proportional to the work not yet done. You have 14 calendar days to request it. A delivered pull request counts as delivered even if you don't merge it. Subscriptions can be canceled anytime, and periods already paid are not refunded. Full details are in the refund policy.")],
 ak="06 · About", ah="A small team, with agents that don't get tired.",
 ap="LaunchLatam was started in Bolivia by Rodrigo Pantoja, a data science manager who builds with AI agents every day. Agents run the scan and draft each fix, with review and approval before any change is applied to your app. We don't have customers to show yet, and we'd rather say so than invent them.",
 bk="Resources", bh="From the blog (Spanish)",
)}

SELF = {
 "es": ("Chequeo guiado",[("¿Activaste Row Level Security en todas las tablas de Supabase?","Activar RLS y políticas por usuario en cada tabla."),("¿Tus claves secretas (service_role, Stripe sk_, OpenAI) están solo en el servidor?","Mover las claves secretas a variables del servidor y rotarlas."),("¿Podés cobrar con un método local de tu país (Mercado Pago, Pix, OXXO)?","Integrar un cobro local."),("¿Tenés política de privacidad y términos publicados?","Publicar privacidad y términos según la ley de tu país."),("¿Confirmás el email de los usuarios al registrarse?","Activar confirmación de email en la autenticación."),("¿Tenés copias de seguridad de la base de datos?","Activar backups automáticos.")],"Sí","No","Ver mi puntaje"),
 "pt": ("Checklist guiado",[("Você ativou Row Level Security em todas as tabelas do Supabase?","Ativar RLS e políticas por usuário em cada tabela."),("Suas chaves secretas (service_role, Stripe sk_, OpenAI) estão só no servidor?","Mover chaves secretas para o servidor e gerar novas."),("Você aceita Pix ou Mercado Pago?","Integrar um pagamento local."),("Você tem política de privacidade e termos (LGPD)?","Publicar privacidade e termos conforme a LGPD."),("Você confirma o email dos usuários no cadastro?","Ativar confirmação de email."),("Você tem backups do banco?","Ativar backups automáticos.")],"Sim","Não","Ver minha pontuação"),
 "en": ("Guided check",[("Is Row Level Security enabled on every Supabase table?","Enable RLS with per-user policies on every table."),("Are secret keys (service_role, Stripe sk_, OpenAI) server-side only?","Move secret keys server-side and rotate them."),("Can customers pay with a local method (Mercado Pago, Pix, OXXO)?","Add a local payment method."),("Do you publish a privacy policy and terms?","Publish privacy and terms per your country's law."),("Do you confirm user emails at signup?","Turn on email confirmation."),("Do you back up your database?","Turn on automated backups.")],"Yes","No","See my score"),
}

# T-108 URL scan copy (only rendered when URLSCAN_WORKER is set).
UCOPY = {
 "es": dict(leg="¿Qué querés revisar?", repo="Repo público", url="URL de la app", lab="URL de tu app", ph="https://mi-app.lovable.app", btn="Revisar URL",
   consent="Soy dueño o dueña de esta app, o tengo permiso de quien lo es, para revisarla.",
   disc="Chequeo pasivo: leemos solo lo que ve cualquier visitante (la página, el JavaScript público y las cabeceras HTTP), sin iniciar sesión, sin enviar formularios y sin probar ataques. No es una auditoría ni un pentest. No guardamos la URL ni los resultados, y las claves se muestran enmascaradas.",
   terms="Términos", tp="/terminos/"),
 "pt": dict(leg="O que você quer verificar?", repo="Repo público", url="URL do app", lab="URL do seu app", ph="https://meu-app.lovable.app", btn="Verificar URL",
   consent="Sou dono ou dona deste app, ou tenho permissão de quem é, para verificá-lo.",
   disc="Verificação passiva: lemos apenas o que qualquer visitante vê (a página, o JavaScript público e os cabeçalhos HTTP), sem fazer login, sem enviar formulários e sem testar ataques. Não é uma auditoria nem um pentest. Não guardamos a URL nem os resultados, e as chaves aparecem mascaradas.",
   terms="Termos", tp="/pt/termos/"),
 "en": dict(leg="What do you want to check?", repo="Public repo", url="App URL", lab="Your app URL", ph="https://my-app.lovable.app", btn="Check URL",
   consent="I own this app, or I have the owner's permission to check it.",
   disc="Passive check: we only read what any visitor sees (the page, public JavaScript and HTTP headers), with no login, no form submission and no attack testing. It is not an audit or a pentest. We don't store the URL or the results, and keys are shown masked.",
   terms="Terms", tp="/en/terms/"),
}
def url_modes(lang):
    if not URLSCAN_WORKER: return ""
    u = UCOPY[lang]
    return f'<fieldset class="modes"><legend>{u["leg"]}</legend><label><input type="radio" name="scanmode" value="repo" checked> {u["repo"]}</label><label><input type="radio" name="scanmode" value="url"> {u["url"]}</label></fieldset>\n'
def url_form(lang):
    if not URLSCAN_WORKER: return ""
    u = UCOPY[lang]
    return (f'<form id="url-form" class="field" style="max-width:640px" novalidate hidden data-worker="{html.escape(URLSCAN_WORKER)}"><label for="appurl">{u["lab"]}</label>'
            f'<div style="display:flex;gap:.6rem;flex-wrap:wrap"><input id="appurl" name="appurl" type="url" inputmode="url" autocomplete="off" spellcheck="false" placeholder="{u["ph"]}" required style="flex:1;min-width:220px"><button class="btn p" type="submit">{u["btn"]}</button></div>'
            f'<label class="consent"><input type="checkbox" id="url-consent" name="consent" value="1" required> <span>{u["consent"]}</span></label>'
            f'<p class="muted disc">{u["disc"]} <a href="{BASE}{u["tp"]}">{u["terms"]}</a>.</p>'
            f'<p id="url-status" role="status" aria-live="polite" class="mono"></p></form>\n')


# T-132 sample report: static, from the real 2026-12-04 scan of the tools/scantest.js
# test repo (score 82/100, 13 files, findings hdr / pay0 / leg). The published HTML
# never includes the repo name, URLs, file paths or keys; only the official finding
# and fix texts from scan.js, which for these three ids carry no evidence paths.
SAMPLE_SCORE, SAMPLE_FILES = 82, 13
SAMPLE_UI = {
 "es": dict(label="Ejemplo · repo de prueba", disc="Chequeo automático, no auditoría.",
            title="Resultado de ejemplo", score="Puntaje de lanzamiento", files="archivos revisados",
            fix="Cómo corregirlo", cta="Fix Pack USD 29"),
 "pt": dict(label="Exemplo · repo de teste", disc="Verificação automática, não auditoria.",
            title="Resultado de exemplo", score="Pontuação de lançamento", files="arquivos revisados",
            fix="Como corrigir", cta="Fix Pack USD 29"),
 "en": dict(label="Example · test repo", disc="Automated check, not an audit.",
            title="Sample result", score="Launch score", files="files checked",
            fix="How to fix", cta="Fix Pack USD 29"),
}
SAMPLE_SEV = {"es": {"med": "Medio"}, "pt": {"med": "Médio"}, "en": {"med": "Medium"}}
# Exact copy of scan.js F[id][lang] + FX[id][lang] for the three real findings.
SAMPLE_ITEMS = [
 ("med", {
   "es": ("No hay cabeceras de seguridad (Content-Security-Policy) configuradas en el repo.",
          "Configurá una Content-Security-Policy y las demás cabeceras de seguridad en tu hosting (vercel.json, netlify.toml o _headers)."),
   "pt": ("Não há cabeçalhos de segurança (Content-Security-Policy) configurados no repositório.",
          "Configure uma Content-Security-Policy e os demais cabeçalhos de segurança na sua hospedagem (vercel.json, netlify.toml ou _headers)."),
   "en": ("No security headers (Content-Security-Policy) configured in the repo.",
          "Set a Content-Security-Policy and the other security headers in your hosting config (vercel.json, netlify.toml or _headers)."),
 }),
 ("med", {
   "es": ("No detectamos ningún sistema de cobro. Si vas a vender en LatAm, Mercado Pago o un cobro local suele convertir mejor que solo tarjeta internacional.",
          "Si vas a cobrar en LatAm, sumá un método local (Mercado Pago, Pix u OXXO)."),
   "pt": ("Não detectamos nenhum sistema de pagamento. Para vender no Brasil, Pix via Mercado Pago ou outro meio local costuma converter melhor.",
          "Se for cobrar no Brasil ou na América Latina, adicione um meio local (Pix ou Mercado Pago)."),
   "en": ("No payment system detected. Selling in LatAm usually converts better with Mercado Pago or another local method.",
          "If you will charge in LatAm, add a local method (Mercado Pago, Pix or OXXO)."),
 }),
 ("med", {
   "es": ("No encontramos página de privacidad ni términos. Las leyes de datos de la región (LGPD en Brasil, Ley 25.326 en Argentina, LFPDPPP en México) piden informar cómo usás los datos.",
          "Publicá una política de privacidad y términos de uso y enlazalos desde la app."),
   "pt": ("Não encontramos página de privacidade nem termos. A LGPD exige informar como você usa dados pessoais.",
          "Publique uma política de privacidade e termos de uso e coloque links para eles no app."),
   "en": ("No privacy or terms page found. Data laws in the region (Brazil's LGPD, Argentina's Law 25.326, Mexico's LFPDPPP) require telling users how you use their data.",
          "Publish a privacy policy and terms of use and link them from the app."),
 }),
]
def sample_ref(path):
    slug = path.strip("/").split("/")[-1]
    return "sample-" + (slug or "home")
def sample_block(lang, ref):
    ui = SAMPLE_UI[lang]
    rows = []
    for sev, texts in SAMPLE_ITEMS:
        title, howto = texts[lang]
        rows.append(f'<div class="finding"><span class="pill bad">{SAMPLE_SEV[lang][sev]}</span> {html.escape(title)}<p class="muted" style="color:#CDB59B">{ui["fix"]}: {html.escape(howto)}</p></div>')
    return (f'<details class="sample-report" data-sample="{html.escape(ref)}"><summary>{ui["label"]}</summary>'
            f'<p class="muted disc">{ui["disc"]}</p>'
            f'<div class="report"><h3>{ui["title"]}</h3>'
            f'<p class="mono">{ui["score"]}: {SAMPLE_SCORE}/100 · {SAMPLE_FILES} {ui["files"]}</p>'
            + "".join(rows) + "</div>"
            f'<div class="ctas" data-cta="sample"><a class="btn a" data-gc="fix" data-sample-cta="{html.escape(ref)}" href="{W["fix"]}?ref={html.escape(ref)}" rel="noopener">{ui["cta"]}</a></div>'
            "</details>\n")

def scan_block(lang, c, standalone=False, embed=None, sample=None):
    """embed (T-110): dict(ref, k, h, p) renders the same scanner as a single box inside a blog article."""
    st, qs, y, n, b = SELF[lang]
    fs = "".join(f'<fieldset class="q" data-fix="{html.escape(fix)}"><legend>{html.escape(q)}</legend><label><input type="radio" name="q{i}" value="yes"> {y}</label><label><input type="radio" name="q{i}" value="no"> {n}</label></fieldset>' for i,(q,fix) in enumerate(qs))
    hx = "h1" if standalone else "h2"
    if embed:
        head = (f'<section id="escaneo" class="embed" data-ref="{embed["ref"]}" data-lazy-scan data-scan-src="{BASE}/assets/{SCAN_FILE}" aria-labelledby="embed-h"><div>'
                f'<p class="mono">{embed["k"]}</p><h2 id="embed-h">{embed["h"]}</h2><p>{embed["p"]}</p><p class="muted" style="max-width:60ch">{c["sp"]}</p>')
        tail = (f'<div class="ctas" data-cta="blog"><a class="btn s" data-gc="fix" href="{W["fix"]}?ref={embed["ref"]}" rel="noopener">Fix Pack $29</a></div>'
                f'<p class="muted disc">{c["steps"][1][1]}</p>')
    else:
        head = f'''<section id="escaneo"><div class="wrap"><p class="mono">{c["sk"]}</p><{hx}>{c["sh"]}</{hx}><p class="muted" style="max-width:60ch">{c["sp"]}</p>'''
        tail = ""
    sample_html = sample_block(lang, sample) if sample else ""
    return head + f'''
{sample_html}{url_modes(lang)}<form id="scan-form" class="field" style="max-width:640px" novalidate><label for="repo">{c["slab"]}</label><div style="display:flex;gap:.6rem;flex-wrap:wrap"><input id="repo" name="repo" type="text" inputmode="url" autocomplete="off" spellcheck="false" placeholder="{c["sph"]}" required style="flex:1;min-width:220px"><button class="btn p" type="submit">{c["sbtn"]}</button></div><p id="scan-status" role="status" aria-live="polite" class="mono"></p></form>
{url_form(lang)}<div id="scan-out" class="report" hidden aria-live="polite"></div>
<details style="margin-top:2rem;max-width:760px"><summary>{c["priv"]}</summary><p>{c["privp"]} <a href="mailto:{MAIL}">{MAIL}</a>.</p>
<form id="self-check"><h3>{st}</h3>{fs}<button class="btn p" type="submit">{b}</button></form><div id="self-out" class="report" hidden aria-live="polite"></div></details>{tail}</div></section>'''

# Blog posts. lang: es|pt|en. tkey groups translations of the same article (drives hreflang).
# To add a PT/EN article: append a dict here and its HTML body to POST_BODIES in content.py (key = slug).
POSTS = [
 dict(lang="en", slug="mercado-pago-webhooks-supabase", tkey="mp-webhooks", date="2026-12-17", cta="/en/lovable-security-audit/", title="How to verify Mercado Pago webhooks in a Supabase Edge Function (x-signature, step by step)", desc="Verify Mercado Pago's x-signature header in a Supabase Edge Function with HMAC-SHA256, a constant-time compare and 401/200 responses, so nobody can fake a payment."),
 dict(lang="en", slug="is-lovable-app-secure", tkey="lovable-safe", date="2026-12-10", cta="/en/lovable-security-audit/", title="Is your Lovable app secure? What the 2025–2026 research shows and how to check in 10 minutes", desc="What CVE-2025-48757 and the 2025–2026 studies say about Lovable app security, the 3 typical risks (RLS, leaked keys, unsigned webhooks) and a 10-minute check with SQL."),
 dict(lang="en", slug="supabase-rls-lovable", tkey="rls-lovable", date="2026-12-10", cta="/en/lovable-security-audit/", title="Supabase RLS for Lovable apps: how to tell if your database is open and close it step by step", desc="How to check whether your Lovable app's Supabase tables are exposed, enable Row Level Security with correct policies and avoid the most common mistakes, with sources."),
 dict(lang="es", slug="app-lovable-es-segura", tkey="lovable-safe", date="2026-11-30", title="¿Tu app de Lovable es segura? Lo que muestran los estudios de 2025–2026 y cómo comprobarlo gratis", desc="Qué dicen el CVE-2025-48757 y los estudios de 2025–2026 sobre la seguridad de apps hechas con Lovable, los 3 riesgos típicos y cómo revisar tu app en 10 minutos."),
 dict(lang="pt", slug="app-feito-com-ia-e-seguro", tkey="ai-app-safe", date="2026-11-23", title="App feito com IA é seguro? 10 verificações antes de lançar no Brasil", desc="As 10 verificações antes de lançar um app feito com IA no Brasil: RLS do Supabase, chaves expostas, webhooks do Mercado Pago, rate limit, CORS, LGPD e backups."),
 dict(lang="es", slug="webhooks-mercado-pago-supabase", tkey="mp-webhooks", date="2026-11-15", title="Webhooks de Mercado Pago con Supabase Edge Functions: verificar la firma y evitar pagos falsos", desc="Cómo verificar la firma x-signature de los webhooks de Mercado Pago en una Edge Function de Supabase, consultar el pago en la API y evitar que un aviso falso active un plan."),
 dict(lang="es", slug="service-role-expuesta-supabase", tkey="service-role-leak", date="2026-11-15", title="Filtraste tu clave service_role de Supabase: qué hacer en la próxima hora", desc="Qué hacer en la primera hora si filtraste la clave service_role de Supabase: cortar la filtración, rotar a una clave sb_secret_, desactivar la clave vieja y revisar RLS, con la documentación oficial."),
 dict(lang="pt", slug="pix-no-lovable", tkey="pix-lovable", date="2026-11-09", title="Como receber Pix em um app feito no Lovable (Mercado Pago e alternativas)", desc="Passo a passo para receber Pix num app do Lovable com Mercado Pago e Supabase Edge Functions: QR Code, Copia e Cola, webhook com assinatura validada e alternativas como Stripe."),
 dict(lang="es", slug="rls-supabase-lovable", tkey="rls-lovable", date="2026-11-02", title="RLS en Supabase para apps de Lovable: cómo saber si tu base está abierta y cerrarla paso a paso", desc="Cómo comprobar si las tablas de tu app de Lovable están expuestas, activar Row Level Security con políticas correctas y evitar los errores más comunes, con datos y fuentes."),
 dict(lang="es", slug="mercado-pago-en-apps-lovable", tkey="mp-lovable", date="2026-10-31", title="Cómo cobrar con Mercado Pago en una app hecha con Lovable (sin exponer tus claves)", desc="Guía paso a paso para integrar Mercado Pago Checkout Pro en una app de Lovable con Supabase Edge Functions, webhooks y claves seguras."),
 dict(lang="es", slug="checklist-seguridad-apps-vibe-coding", tkey="checklist", date="2026-10-31", title="Checklist de seguridad para apps hechas con IA: 12 controles antes de lanzar", desc="Los 12 controles que tenés que revisar antes de lanzar una app hecha con Lovable, Bolt, Cursor o Replit, con datos de estudios reales."),
 dict(lang="es", slug="stripe-no-funciona-en-mi-pais", tkey="stripe-latam", date="2026-10-31", title="¿Stripe no está disponible en tu país? Opciones para cobrar en Latinoamérica", desc="Qué hacer si Stripe no abre cuentas en tu país: Mercado Pago, dLocal, Paddle, Lemon Squeezy y Whop comparados para creadores latinoamericanos."),
]
BLOG_ROOT = {"es": "/blog/", "pt": "/pt/blog/", "en": "/en/blog/"}
# T-110 pilot (John, 2026-11-27): embedded + attributed scan box in 3 articles only. ref=blog-<slug> on the box events,
# the Fix Pack link and the /escaneo/ links. Copy: automated check, not an audit; no promised results.
BLOG_SCAN = {
 "mercado-pago-en-apps-lovable": dict(
   k="Escaneo gratis · Claves y Mercado Pago", h="¿Tu app de Lovable deja ver alguna clave?",
   p="Chequeo automático, no auditoría. Busca claves secretas en tu repo público o en el JavaScript de tu app (por ejemplo el access token de Mercado Pago o la clave <code>service_role</code> de Supabase), si ya tenés un cobro local y si faltan páginas legales. En modo repo también marca tablas de Supabase creadas sin RLS. Te muestra lo que encuentra; no cambia nada en tu app.",
   note="Chequeo automático gratis: revisá si tu repo o tu app dejan ver claves de Mercado Pago o de Supabase"),
 "stripe-no-funciona-en-mi-pais": dict(
   k="Escaneo gratis · Cobros y páginas legales", h="¿Tu app solo cobra con Stripe?",
   p="Chequeo automático, no auditoría. Revisa si tu repo público o tu app usan solo Stripe o ya tienen un cobro local (Mercado Pago o Pix), si hay páginas de privacidad y términos, y si quedó alguna clave secreta a la vista. No elige un proveedor por vos ni confirma que puedas cobrar en tu país.",
   note="Chequeo automático gratis: revisá si tu app solo cobra con Stripe y si tiene páginas legales"),
 "app-feito-com-ia-e-seguro": dict(
   k="Scan grátis · RLS, chaves e páginas legais", h="Confira algumas destas verificações no seu app",
   p="Verificação automática, não auditoria. No seu repo público ou na URL do app, procuramos chaves secretas expostas (como a <code>service_role</code> do Supabase ou o access token do Mercado Pago), se há Pix ou Mercado Pago e se existem páginas de privacidade e termos. No modo repo, também apontamos tabelas do Supabase criadas sem RLS. Cobre só parte das 10 verificações deste artigo; o resto pede revisão manual.",
   note="Verificação automática grátis: confira se o seu repo ou app expõe chaves ou tem tabelas sem RLS"),
}
def ref_url(path, ref):
    """BT scan path + ?ref=, keeping any #fragment at the end (e.g. /pt/?ref=blog-x#escaneo)."""
    base, _, frag = path.partition("#")
    return f"{BASE}{base}{'&' if '?' in base else '?'}ref={ref}" + (f"#{frag}" if frag else "")
def post_path(p): return BLOG_ROOT[p["lang"]] + p["slug"] + "/"
def post_alts(p): return {q["lang"]: post_path(q) for q in POSTS if q["tkey"] == p["tkey"]}
def posts_for(lang):
    """Native posts first, then Spanish originals with no translation in `lang`."""
    native = [p for p in POSTS if p["lang"] == lang]
    have = {p["tkey"] for p in native}
    return native + [p for p in POSTS if p["lang"] == "es" and lang != "es" and p["tkey"] not in have]
MONTHS = {"es": "ene feb mar abr may jun jul ago sep oct nov dic", "pt": "jan fev mar abr mai jun jul ago set out nov dez", "en": "Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec"}
def fdate(d, lang):
    y, m, dd = d.split("-"); mo = MONTHS[lang].split()[int(m)-1]
    return f"{mo} {int(dd)}, {y}" if lang == "en" else f"{int(dd)} {mo} {y}"
BT = {
 "es": dict(t="Blog de LaunchLatam: seguridad, cobros y lanzamiento de apps hechas con IA", d="Guías prácticas en español para lanzar y cobrar apps hechas con Lovable, Bolt, Cursor o Replit en Latinoamérica.", h1="Guías para lanzar y cobrar", other="", home="Inicio",
   ch="¿Querés saber cómo está tu app?", cp="Escaneá tu repo gratis en segundos, sin crear cuenta.", cb="Escaneo gratis →", scan="/escaneo/", faq="Preguntas frecuentes"),
 "pt": dict(t="Blog da LaunchLatam: segurança, pagamentos e lançamento de apps feitos com IA", d="Guias práticos para lançar e cobrar apps feitos com Lovable, Bolt, Cursor ou Replit no Brasil e na América Latina.", h1="Guias para lançar e cobrar", other="Em espanhol", home="Início",
   ch="Quer saber como está o seu app?", cp="Escaneie seu repo grátis em segundos, sem criar conta.", cb="Scan grátis →", scan="/pt/#escaneo", faq="Perguntas frequentes"),
 "en": dict(t="LaunchLatam blog: security, payments and launching AI-built apps", d="Practical guides to launch and get paid with apps built on Lovable, Bolt, Cursor or Replit in Latin America.", h1="Guides to launch and get paid", other="In Spanish", home="Home",
   ch="Want to know how your app is doing?", cp="Scan your repo free in seconds, no account needed.", cb="Free scan →", scan="/en/#escaneo", faq="FAQ"),
}
def card(p, lang, hx="h3", tag=True):
    la = "" if p["lang"] == lang else f' hreflang="{LOCALES[p["lang"]][0]}" lang="{LOCALES[p["lang"]][0]}"'
    k = f'<p class="mono">Blog{" · ES" if p["lang"] != lang else ""}</p>' if tag else ""
    st = ' style="font-size:1.4rem"' if hx == "h2" else ""
    return f'<a class="card" href="{BASE}{post_path(p)}"{la}>{k}<{hx}{st}>{p["title"]}</{hx}><p class="muted">{p["desc"]}</p></a>'

def home(lang):
    c = C[lang]; home_p = LOCALES[lang][1]
    rows = "".join(f'<div class="row"><span>{a}</span><span class="pill {k}">{v}</span></div>' for a,k,v in c["pp"])
    ev = "".join(f'<div class="ev"><b>{n}</b><p>{t}</p><p class="mono"><a href="{SRC[s]}" rel="noopener">{src} ↗</a></p></div>' for n,t,src,s in c["ev"])
    steps = "".join(f'<li><h3>{a}</h3><p class="muted">{b}</p></li>' for a,b in c["steps"])
    tk = ""
    for name, price, per, feats, key, cta, hot in c["tiers"]:
        tk += f'<article class="ticket{" hot" if hot else ""}"><p class="mono">{name}</p><p class="price">${price} <small>{per}</small></p><ul>{"".join(f"<li>{f}</li>" for f in feats)}</ul><a class="btn p" href="{W[key]}" rel="noopener">{cta}</a></article>'
    en, ep, ed, ek, ec = c["ess"]
    subs = "".join(f'<div class="sub"><div><h3>{a} · ${p}{c["mes"]}</h3><p class="muted" style="margin:0">{d}</p></div><a class="btn s" href="{W[k]}" rel="noopener">{c["sub"]}</a></div>' for a,p,d,k in c["subs"])
    subs += f'<div class="sub"><div><h3>{en} · ${ep}</h3><p class="muted" style="margin:0">{ed}</p></div><a class="btn s" href="{W[ek]}" rel="noopener">{ec}</a></div>'
    faq = "".join(f'<details><summary>{q}</summary><p>{a}</p></details>' for q,a in c["faq"])
    blog = "".join(card(p, lang) for p in posts_for(lang)[:3])
    if any(p["lang"] == lang for p in POSTS) and lang != "es": c = dict(c, bh={"pt":"Do blog","en":"From the blog"}[lang])
    body = f'''<div class="wrap hero"><div><span class="kicker mono">{c["kicker"]}</span><h1>{c["h1"]}</h1><p class="lede">{c["lede"]}</p>
<div class="ctas"><a class="btn a" href="#escaneo">{c["c1"]} →</a><a class="btn s" href="#precios">{c["c2"]}</a></div></div>
<div class="passport" aria-hidden="true"><p class="mono" style="margin:0 0 .4rem;opacity:.7">LAUNCH CHECK · LATAM</p>{rows}<div class="stamp">{c["stamp"]}</div></div></div>
<section id="problema" class="band"><div class="wrap"><p class="mono">{c["pk"]}</p><h2>{c["ph"]}</h2><div class="evidence">{ev}</div></div></section>
<section id="como"><div class="wrap"><p class="mono">{c["hk"]}</p><h2>{c["hh"]}</h2><ol class="route">{steps}</ol></div></section>
{scan_block(lang, c, sample={"es": "sample-home", "pt": "sample-pt", "en": "sample-en"}.get(lang))}
<section id="precios" style="background:var(--arena-2)"><div class="wrap"><p class="mono">{c["prk"]}</p><h2>{c["prh"]}</h2><p class="muted">{c["prp"]}</p><p><a class="btn s" href="{BASE}{PLAN_ALTS[lang]}">{ {"es":"¿No sabés cuál elegir? Test de 30 segundos","pt":"Não sabe qual escolher? Teste de 30 segundos","en":"Not sure which one? 30-second quiz"}[lang] } →</a></p><div class="tickets">{tk}</div><div class="subs">{subs}</div></div></section>
<section id="faq"><div class="wrap" style="max-width:860px"><p class="mono">{c["fk"]}</p><h2>{c["fh"]}</h2>{faq}<p style="margin-top:1.5rem"><a href="{BASE}{PLAN_ALTS[lang]}#faq">{ {"es":"Más preguntas por tema","pt":"Mais perguntas por tema","en":"More questions by topic"}[lang] }</a> · <a href="{BASE}{TRUST_ALTS[lang]}">{ {"es":"Centro de confianza: qué datos guardamos y garantía","pt":"Central de confiança: dados que guardamos e garantia","en":"Trust center: what data we keep and our guarantee"}[lang] }</a></p></div></section>
<section id="nosotros" class="band"><div class="wrap"><p class="mono">{c["ak"]}</p><h2>{c["ah"]}</h2><p class="muted" style="max-width:62ch;font-size:1.15rem">{c["ap"]}</p></div></section>
<section><div class="wrap"><p class="mono">{c["bk"]}</p><h2>{c["bh"]}</h2><div class="cards">{blog}</div></div></section>{"" if lang != "es" else '<section id="en-guides"><div class="wrap"><p class="mono" lang="en">In English</p><h2 lang="en">Guides for Lovable and Supabase apps</h2><ul lang="en"><li><a href="' + BASE + '/en/lovable-security-audit/" hreflang="en" lang="en">Lovable and Supabase app security audit</a></li><li><a href="' + BASE + '/en/blog/is-lovable-app-secure/" hreflang="en" lang="en">Is your Lovable app secure?</a></li><li><a href="' + BASE + '/en/blog/supabase-rls-lovable/" hreflang="en" lang="en">Supabase RLS for Lovable apps</a></li><li><a href="' + BASE + '/en/blog/mercado-pago-webhooks-supabase/" hreflang="en" lang="en">How to verify Mercado Pago webhooks in a Supabase Edge Function</a></li></ul></div></section>'}'''
    schema = [
     {"@context":"https://schema.org","@type":"Organization","name":"LaunchLatam","url":BASE+"/","logo":BASE+"/assets/favicon.svg","email":MAIL,"founder":{"@type":"Person","name":"Rodrigo Pantoja Navajas"},"areaServed":"Latin America"},
     {"@context":"https://schema.org","@type":"Service","name":"LaunchLatam","serviceType":"Security, payments and compliance for AI-built apps","provider":{"@type":"Organization","name":"LaunchLatam"},"areaServed":"Latin America",
      "offers":[{"@type":"Offer","name":t[0],"price":t[1],"priceCurrency":"USD","url":W[t[4]]} for t in c["tiers"]]+[{"@type":"Offer","name":s[0],"price":s[1],"priceCurrency":"USD","url":W[s[3]]} for s in c["subs"]]},
     {"@context":"https://schema.org","@type":"FAQPage","mainEntity":[{"@type":"Question","name":q,"acceptedAnswer":{"@type":"Answer","text":a}} for q,a in c["faq"]]},
    ]
    return page(lang, home_p, c["title"], c["desc"], body, {l:LOCALES[l][1] for l in LOCALES}, schema)

# Paths whose generated bytes actually changed in this run (used for sitemap lastmod).
CHANGED_PATHS = set()
_DATE_MOD_RE = re.compile(r'("dateModified": ")\d{4}-\d{2}-\d{2}(")')

def out_path(path):
    if path.endswith((".html", ".txt", ".xml", ".svg", ".json", ".webmanifest")):
        return os.path.join(ROOT, path.strip("/"))
    return os.path.join(ROOT, path.strip("/"), "index.html")

def write(path, content):
    """Write a generated file, but keep the previous dateModified when only that field changed."""
    fp = out_path(path)
    os.makedirs(os.path.dirname(fp), exist_ok=True)
    # page() still emits a CSP hash placeholder; strip it here so the compare
    # matches already-built HTML (the final glob pass also strips it).
    if fp.endswith(".html"):
        content = content.replace(" 'sha256-PLACEHOLDER'", "")
    if os.path.exists(fp):
        old = open(fp, encoding="utf-8").read()
        if old == content or _DATE_MOD_RE.sub(r"\1DATE\2", old) == _DATE_MOD_RE.sub(r"\1DATE\2", content):
            return
    open(fp, "w", encoding="utf-8").write(content)
    CHANGED_PATHS.add(path)

def prose_page(lang, path, title, desc, inner, alts=None, schema=None, og=None):
    return page(lang, path, title, desc, f'<article class="wrap prose" style="padding:3rem 0 5rem">{inner}</article>', alts, schema, og=og)

from content import POST_BODIES, POST_FAQ, POST_HOWTO, POST_FAQ_PT, ABOUT
import growth
import markdown, re as _re
LEGAL_SRC = os.environ.get("LEGAL", "/workspace/quiposa/legal")
# (doc, {lang: path}) — source: legal/<doc>.<lang>.md (single source of truth, see quiposa/legal/README.md)
LEGAL_DOCS = [
 ("terminos",     {"es": "/terminos/",     "pt": "/pt/termos/",       "en": "/en/terms/"}),
 ("privacidad",   {"es": "/privacidad/",   "pt": "/pt/privacidade/",  "en": "/en/privacy/"}),
 ("devoluciones", {"es": "/devoluciones/", "pt": "/pt/reembolsos/",   "en": "/en/refunds/"}),
 ("cancelacion",  {"es": "/cancelacion/",  "pt": "/pt/cancelamento/", "en": "/en/cancellation/"}),
]
def legal_html(doc, lang):
    md = open(os.path.join(LEGAL_SRC, f"{doc}.{lang}.md"), encoding="utf-8").read()
    md = "\n".join(l for l in md.splitlines() if not l.startswith(">")).strip()  # drop internal status note
    title = _re.search(r"^# (.+?)(?: · LaunchLatam)?$", md, _re.M).group(1)
    h = markdown.markdown(md, extensions=["tables"])
    h = h.replace("<table>", '<div style="overflow-x:auto"><table>').replace("</table>", "</table></div>")
    h = _re.sub(r"([\w.+-]+@[\w.-]+\.\w+)", r'<a href="mailto:\1">\1</a>', h)
    return title, h
import sys; sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), "tools")); import og
def hash_static_assets():
    """Copy site.css / scan.js / scan-lazy.js to content-hashed names and point pages at them."""
    global CSS_FILE, SCAN_FILE, SCAN_LAZY_FILE, PLAN_FILE
    assets = os.path.join(ROOT, "assets")
    def version(src_name, prefix, ext):
        src = os.path.join(assets, src_name)
        digest = hashlib.sha256(open(src, "rb").read()).hexdigest()[:10]
        dest_name = f"{prefix}-{digest}.{ext}"
        dest = os.path.join(assets, dest_name)
        pat = prefix.replace("-", r"\-") + r"-[0-9a-f]{10}\." + ext
        for old in _glob.glob(os.path.join(assets, f"{prefix}-*.{ext}")):
            base = os.path.basename(old)
            if __import__("re").fullmatch(pat, base) and base != dest_name:
                os.remove(old)
        if (not os.path.exists(dest)) or open(dest, "rb").read() != open(src, "rb").read():
            shutil.copy2(src, dest)
        return dest_name
    CSS_FILE = version("site.css", "site", "css")
    SCAN_FILE = version("scan.js", "scan", "js")
    SCAN_LAZY_FILE = version("scan-lazy.js", "scan-lazy", "js")
    PLAN_FILE = version("plan.js", "plan", "js")

hash_static_assets()
urls = []
for l in LOCALES:
    write(LOCALES[l][1], home(l)); urls.append((LOCALES[l][1], "1.0"))
write("/escaneo/", page("es", "/escaneo/", "Escaneo de seguridad gratis para apps hechas con IA · LaunchLatam", "Escaneá gratis tu repo de GitHub hecho con Lovable, Bolt, Cursor o Replit: secretos expuestos, tablas sin RLS, cobros y páginas legales.", scan_block("es", C["es"], True, sample="sample-escaneo") + f'<section id="precios"><div class="wrap"><a class="btn p" href="{BASE}/#precios">Ver precios →</a></div></section>'))
urls.append(("/escaneo/","0.9"))
# Growth push 2026-12-03: high-intent service landing pages (landings.py), embedded scan with ref=lp-*.
from landings import LP, LP_ALTS, LANDINGS
def landing(lang, LPD=LP, ALTS=LP_ALTS):
    d = LPD[lang]; c = C[lang]
    what = "".join(f'<li><b>{a}.</b> {b}</li>' for a,b in d["what"])
    how = "".join(f'<li><h3>{a}</h3><p class="muted">{b}</p></li>' for a,b in d["how"])
    byslug = {p["slug"]: p for p in POSTS}
    rel = "".join(card(byslug[s], lang) for s in d["rel"] if s in byslug)
    faq = "".join(f'<details><summary>{q}</summary><p>{a}</p></details>' for q,a in d["faq"])
    fix = f'{W["fix"]}?ref={d["ref"]}'
    inner = (f'<p class="mono">{d["k"]}</p><h1 style="font-size:clamp(2rem,4.5vw,3.4rem)">{d["h1"]}</h1><p class="lede">{d["lede"]}</p>'
             f'<div class="ctas"><a class="btn a" href="#escaneo">{d["c1"]} →</a><a class="btn s" data-gc="fix" href="{fix}" rel="noopener">{d["c2"]}</a></div>'
             f'<h2>{d["wk"]}</h2><ul>{what}</ul><h2>{d["hk"]}</h2><ol class="route">{how}</ol>'
             f'<h2>{d["pk"]}</h2><p>{d["price"]}</p><div class="ctas"><a class="btn p" data-gc="fix" href="{fix}" rel="noopener">{d["c2"]}</a><a class="btn s" href="{BASE}{d["order_path"]}">{d["order"]}</a></div>'
             f'<h2>{d["lk"]}</h2><p class="muted">{d["limits"]}</p>'
             + scan_block(lang, c, embed=dict(d["scan"], ref=d["ref"]), sample=sample_ref(d["path"]))
             + f'<h2>FAQ</h2>{faq}'
             + (f'<h2>{d["srk"]}</h2><ul>' + "".join(f'<li><a href="{u}" rel="noopener">{t}</a></li>' for t, u in d["src"]) + '</ul>' if d.get("src") else "")
             + f'<h2>{d["relk"]}</h2><div class="cards">{rel}</div>')
    sch = [{"@context":"https://schema.org","@type":"Service","name":d["title"].split(" · ")[0],"serviceType":"Security review for AI-built apps (Lovable, Supabase)","provider":{"@type":"Organization","name":"LaunchLatam","url":BASE+"/"},"areaServed":"Latin America","url":BASE+d["path"],
            "offers":[{"@type":"Offer","name":"Free scan","price":"0","priceCurrency":"USD","url":BASE+d["path"]+"#escaneo"},{"@type":"Offer","name":"Fix Pack","price":"29","priceCurrency":"USD","url":W["fix"]}] + ([] if d.get("src") else [{"@type":"Offer","name":c["ess"][0],"price":"149","priceCurrency":"USD","url":W["l149"]}])},
           {"@context":"https://schema.org","@type":"FAQPage","mainEntity":[{"@type":"Question","name":q,"acceptedAnswer":{"@type":"Answer","text":a}} for q,a in d["faq"]]}]
    return prose_page(lang, d["path"], d["title"], d["desc"], inner, ALTS, schema=sch)
for _LPD, _ALTS in LANDINGS:
    for _l in _LPD:
        write(_LPD[_l]["path"], landing(_l, _LPD, _ALTS)); urls.append((_LPD[_l]["path"], "0.9", _ALTS))
# T-125 (2026-12-03): affiliate program page. Text = Cobre's sales/afiliados-pagina.md, copied verbatim per language into affiliates/.
AFF = {"es": dict(path="/afiliados/", title="Programa de afiliados de LaunchLatam: 30% del primer pago · LaunchLatam", desc="Ganá el 30% del primer pago de cada venta que llegue con tu enlace de afiliado. Sin costo fijo y sin postulación. Seguimiento y cobro por Whop.", scan="/escaneo/", ref="Whop"),
       "pt": dict(path="/pt/afiliados/", title="Programa de afiliados do LaunchLatam: 30% do primeiro pagamento · LaunchLatam", desc="Ganhe 30% do primeiro pagamento de cada venda feita com o seu link de afiliado. Sem custo fixo e sem candidatura. Acompanhamento e saque pelo Whop.", scan="/pt/#escaneo"),
       "en": dict(path="/en/affiliates/", title="LaunchLatam affiliate program: 30% of the first payment · LaunchLatam", desc="Earn 30% of the first payment on every sale that comes through your affiliate link. No fixed cost and no application. Tracking and payout through Whop.", scan="/en/#escaneo")}
AFF_ALTS = {l: AFF[l]["path"] for l in AFF}
for _l, _d in AFF.items():
    _md = open(os.path.join(os.path.dirname(os.path.abspath(__file__)), "affiliates", f"afiliados.{_l}.md"), encoding="utf-8").read().strip()
    _first, _rest = _md.split("\n", 1)  # first line = **headline**
    _h1 = _re.match(r"\*\*(.+)\*\*$", _first.strip()).group(1)
    _h = markdown.markdown(_rest, extensions=["tables"])
    _h = _h.replace("<table>", '<div style="overflow-x:auto"><table>').replace("</table>", "</table></div>")
    _h = _re.sub(r'<a href="(https://whop\.com/launchlatam-f782)">', r'<a href="\1" rel="noopener">', _h)
    _h = _re.sub(r"(escaneo gratis|varredura grátis|free scan)( en el sitio| no site| on the)", lambda m: f'<a href="{BASE}{_d["scan"]}">{m.group(1)}</a>{m.group(2)}', _h, count=1)
    _faq = _re.findall(r"<p><strong>([^<]+\?)</strong>\s*(?:<br />)?\s*(.+?)</p>", _h, _re.S)
    _sch = [{"@context":"https://schema.org","@type":"FAQPage","mainEntity":[{"@type":"Question","name":q,"acceptedAnswer":{"@type":"Answer","text":_re.sub(r"<[^>]+>", "", a).strip()}} for q, a in _faq]}] if _faq else None
    write(_d["path"], prose_page(_l, _d["path"], _d["title"], _d["desc"], f'<h1 style="font-size:clamp(2rem,4.5vw,3.2rem)">{_h1}</h1>{_h}', AFF_ALTS, schema=_sch))
    urls.append((_d["path"], "0.7", AFF_ALTS))
# Growth engine 2026-12-10: plan picker + transparent plans + FAQ by intent, and trust center (growth.py).
for _l in LOCALES:
    write(growth.PLAN_ALTS[_l], growth.plans_page(_l, C, W, BASE, MAIL, page)); urls.append((growth.PLAN_ALTS[_l], "0.9", growth.PLAN_ALTS))
    write(growth.TRUST_ALTS[_l], growth.trust_page(_l, BASE, MAIL, prose_page)); urls.append((growth.TRUST_ALTS[_l], "0.6", growth.TRUST_ALTS))
# blog (index per language + articles)
BLOG_ALTS = dict(BLOG_ROOT)
for lang in LOCALES:
    bt = BT[lang]; ps = posts_for(lang)
    nat = "".join(card(p, lang, "h2", False) for p in ps if p["lang"] == lang)
    oth = "".join(card(p, lang, "h2") for p in ps if p["lang"] != lang)
    inner = f'<div class="wrap" style="padding:3rem 0 5rem"><p class="mono">Blog</p><h1>{bt["h1"]}</h1>'
    if nat: inner += f'<div class="cards">{nat}</div>'
    if oth: inner += f'<h2 class="mono" style="margin-top:2.5rem">{bt["other"]}</h2><div class="cards">{oth}</div>'
    inner += '</div>'
    write(BLOG_ROOT[lang], page(lang, BLOG_ROOT[lang], bt["t"], bt["d"], inner, BLOG_ALTS)); urls.append((BLOG_ROOT[lang], "0.8", BLOG_ALTS))
for p in POSTS:
    lang = p["lang"]; bt = BT[lang]; path = post_path(p); alts = post_alts(p)
    sch=[{"@context":"https://schema.org","@type":"Article","headline":p["title"],"description":p["desc"],"inLanguage":LOCALES[lang][0],"datePublished":p["date"],"dateModified":TODAY,"author":PERSON,"publisher":{"@type":"Organization","name":"LaunchLatam"},"mainEntityOfPage":BASE+path}]
    faqs = POST_FAQ.get(p["slug"], [])
    sch.append({"@context":"https://schema.org","@type":"BreadcrumbList","itemListElement":[
        {"@type":"ListItem","position":1,"name":bt["home"],"item":BASE+LOCALES[lang][1]},
        {"@type":"ListItem","position":2,"name":"Blog","item":BASE+BLOG_ROOT[lang]},
        {"@type":"ListItem","position":3,"name":p["title"],"item":BASE+path}]})
    if faqs: sch.append({"@context":"https://schema.org","@type":"FAQPage","mainEntity":[{"@type":"Question","name":q,"acceptedAnswer":{"@type":"Answer","text":ans}} for q,ans in faqs]})
    howto = POST_HOWTO.get(p["slug"])
    if howto:
        sch.append({"@context":"https://schema.org","@type":"HowTo","name":howto["name"],"description":howto["description"],
            "step":[{"@type":"HowToStep","position":i,"name":n,"text":t} for i,(n,t) in enumerate(howto["steps"],1)]})
    faq_html = (f'<h2>{bt["faq"]}</h2>' + "".join(f'<details><summary>{q}</summary><p>{ans}</p></details>' for q,ans in faqs)) if faqs else ""
    body = POST_BODIES[p["slug"]]; emb = BLOG_SCAN.get(p["slug"])
    if emb:  # T-110: light text link after the first section + one scan box at the end (replaces the generic CTA box)
        ref = "blog-" + p["slug"]; cut = [m.start() for m in re.finditer(r"<h2", body)]
        assert len(cut) >= 2, p["slug"]
        body = body[:cut[1]] + f'<p class="scan-note"><a href="{ref_url(bt["scan"], ref)}">{emb["note"]} →</a></p>\n' + body[cut[1]:]
        endbox = scan_block(lang, C[lang], embed=dict(emb, ref=ref))
    elif p.get("cta"):  # EN posts (2026-12-10): CTA to the audit landing with ref=blog-<slug>, no price button
        endbox = (f'<div class="report"><h3>{bt["ch"]}</h3><p>{bt["cp"]}</p><div class="ctas"><a class="btn a" href="{ref_url(p["cta"], "blog-" + p["slug"])}">{bt["cb"]}</a></div>'
                  f'<p class="muted">Automated check, not an audit. It runs in your browser, needs no account and changes nothing in your app.</p></div>')
    else:
        endbox = None
    inner = f'<nav aria-label="Breadcrumb" class="mono"><a href="{BASE}{LOCALES[lang][1]}">{bt["home"]}</a> / <a href="{BASE}{BLOG_ROOT[lang]}">Blog</a> · {fdate(p["date"], lang)}</nav><h1 style="font-size:clamp(2rem,4.5vw,3.4rem)">{p["title"]}</h1>' + body + faq_html + (endbox or f'<div class="report"><h3>{bt["ch"]}</h3><p>{bt["cp"]}</p><div class="ctas"><a class="btn a" href="{BASE}{bt["scan"]}">{bt["cb"]}</a><a class="btn s" style="color:var(--sal);border-color:var(--sal)" href="{W["fix"]}" rel="noopener">Fix Pack $29</a></div></div>')
    ogp = f"/assets/og/{lang}-{p['slug']}.png"
    og.make(ROOT + ogp, "LaunchLatam · Blog", p["title"], f"{BASE_HOST}{BASE_PATH} · {fdate(p['date'], lang)}", {"es":"APTA","pt":"APTO","en":"CLEARED"}[lang])
    sch[0]["image"] = BASE + ogp
    write(path, prose_page(lang, path, p["title"]+" · LaunchLatam", p["desc"], inner, alts, schema=sch, og=ogp)); urls.append((path, "0.7", alts))
ABOUT_ALTS = {"es": "/sobre/", "pt": "/pt/sobre/", "en": "/en/about/"}
for lang, (title, desc, kick, inner) in ABOUT.items():
    path = ABOUT_ALTS[lang]; ogp = f"/assets/og/{lang}-about.png"
    og.make(ROOT + ogp, "LaunchLatam · " + kick, title, BASE_HOST + BASE_PATH, {"es":"APTA","pt":"APTO","en":"CLEARED"}[lang])
    sch = [{"@context":"https://schema.org","@type":"AboutPage","name":title,"url":BASE+path,"inLanguage":LOCALES[lang][0],"mainEntity":{"@id":BASE+"/sobre/#rodrigo"}},
           dict({"@context":"https://schema.org","@id":BASE+"/sobre/#rodrigo"}, **PERSON, worksFor={"@type":"Organization","name":"LaunchLatam","url":BASE+"/"}, address={"@type":"PostalAddress","addressCountry":"BO"})]
    write(path, prose_page(lang, path, title+" · LaunchLatam", desc, inner, ABOUT_ALTS, sch, og=ogp)); urls.append((path, "0.5", ABOUT_ALTS))
for doc, alts in LEGAL_DOCS:
    for lang, path in alts.items():
        title, inner = legal_html(doc, lang)
        desc = {"es": f"{title} de LaunchLatam (Quiposa).", "pt": f"{title} da LaunchLatam (Quiposa).", "en": f"LaunchLatam (Quiposa) {title}."}[lang]
        write(path, prose_page(lang, path, title+" · LaunchLatam", desc, inner, alts)); urls.append((path, "0.3", alts))
write("/gracias/", page("es","/gracias/","Gracias por tu compra · LaunchLatam","Próximos pasos después de tu compra en LaunchLatam.", f'<div class="wrap prose" style="padding:3rem 0 5rem"><p class="mono">Pedido recibido</p><h1>Listo. Tu app ya está en la fila.</h1><p>Recibirás un correo de Whop con tu recibo. En las próximas 24 horas hábiles te escribimos desde <a href="mailto:{MAIL}">{MAIL}</a> para pedirte acceso de lectura al repositorio (como colaborador en GitHub, nunca con contraseñas).</p><p>Mientras tanto: no compartas tu clave <code>service_role</code> con nadie, ni con nosotros.</p><p><a class="btn p" href="{BASE}/pedido/">Ver los próximos pasos</a> <a class="btn s" href="{BASE}/">Volver al inicio</a></p></div>'))
# Platform v1: post-purchase order intake (ready to be the Whop redirect later). Not in the sitemap (noindex).
# The form is deployed but hidden: forms.js shows it only when the API flag FEATURE_ORDER_INTAKE=1 (after the privacy diff is approved).
PEDIDO = {"es": "/pedido/", "pt": "/pt/pedido/", "en": "/en/order/"}
PT = {
 "es": dict(t="Después de tu compra · LaunchLatam", d="Próximos pasos después de comprar en LaunchLatam.", k="Después de tu compra", h="Tu pedido, paso a paso",
   s=["Whop te envía el recibo por email.", f'En las próximas 24 horas hábiles te escribimos desde <a href="mailto:{MAIL}">{MAIL}</a> para pedirte acceso de lectura al repositorio (como colaborador en GitHub, nunca con contraseñas).', "Te entregamos los cambios como pull request: revisás cada uno y nada se aplica sin tu OK."],
   off=f'¿Querés acelerar? Respondé el correo del recibo de Whop o escribinos a <a href="mailto:{MAIL}">{MAIL}</a> con tu número de pedido y el link de tu repo o app.',
   fh="Completá tu pedido", oid="Número de pedido de Whop", oidh="Está en el recibo que te llegó por email.", em="Email de la compra", pl="Producto", tg="Repositorio de GitHub o URL de la app", tgp="usuario/mi-app o https://mi-app.com", nt="Notas (opcional)", ntp="Algo que debamos saber: stack, país, urgencia…",
   cons="Acepto que LaunchLatam guarde estos datos para gestionar mi pedido, según la ", priv="Política de privacidad", btn="Enviar pedido", warn="No compartas contraseñas ni la clave service_role."),
 "pt": dict(t="Depois da sua compra · LaunchLatam", d="Próximos passos depois de comprar na LaunchLatam.", k="Depois da sua compra", h="Seu pedido, passo a passo",
   s=["A Whop envia o recibo por email.", f'Nas próximas 24 horas úteis escrevemos de <a href="mailto:{MAIL}">{MAIL}</a> para pedir acesso de leitura ao repositório (como colaborador no GitHub, nunca com senhas).', "Entregamos as mudanças como pull request: você revisa cada uma e nada é aplicado sem o seu OK."],
   off=f'Quer agilizar? Responda o email do recibo da Whop ou escreva para <a href="mailto:{MAIL}">{MAIL}</a> com o número do pedido e o link do seu repo ou app.',
   fh="Complete seu pedido", oid="Número do pedido na Whop", oidh="Está no recibo que chegou por email.", em="Email da compra", pl="Produto", tg="Repositório do GitHub ou URL do app", tgp="usuario/meu-app ou https://meu-app.com", nt="Notas (opcional)", ntp="Algo que devamos saber: stack, país, urgência…",
   cons="Aceito que a LaunchLatam guarde estes dados para gerenciar meu pedido, conforme a ", priv="Política de privacidade", btn="Enviar pedido", warn="Não compartilhe senhas nem a chave service_role."),
 "en": dict(t="After your purchase · LaunchLatam", d="Next steps after buying from LaunchLatam.", k="After your purchase", h="Your order, step by step",
   s=["Whop emails you the receipt.", f'Within 24 business hours we write from <a href="mailto:{MAIL}">{MAIL}</a> to request read access to the repository (as a GitHub collaborator, never with passwords).', "We deliver changes as a pull request: you review each one and nothing ships without your OK."],
   off=f'Want to speed things up? Reply to the Whop receipt email or write to <a href="mailto:{MAIL}">{MAIL}</a> with your order number and the link to your repo or app.',
   fh="Complete your order", oid="Whop order number", oidh="It's on the receipt we emailed you.", em="Purchase email", pl="Product", tg="GitHub repository or app URL", tgp="user/my-app or https://my-app.com", nt="Notes (optional)", ntp="Anything we should know: stack, country, urgency…",
   cons="I agree that LaunchLatam stores this data to handle my order, under the ", priv="Privacy Policy", btn="Send order", warn="Don't share passwords or the service_role key."),
}
def plan_options(lang):
    c = C[lang]; per = {"es": " / mes", "pt": " / mês", "en": " / month"}[lang]
    t = {x[4]: (x[0], x[1], "") for x in c["tiers"]}; t[c["ess"][3]] = (c["ess"][0], c["ess"][1], "")
    for sname, sprice, _d, key in c["subs"]: t[key] = (sname, sprice, per)
    return "".join(f'<option value="{k}" data-whop="{W[k].rsplit("/", 1)[-1]}">{html.escape(t[k][0])} · USD {t[k][1]}{t[k][2]}</option>' for k in ("fix", "l149", "l299", "l499", "m29", "m79") if k in t)
for lang, path in PEDIDO.items():
    x = PT[lang]
    steps = "".join(f"<li>{st}</li>" for st in x["s"])
    form = (f'<form id="intake-form" class="field" hidden novalidate style="max-width:640px;margin-top:2rem"><h2>{x["fh"]}</h2>'
            f'<label for="i-oid">{x["oid"]}</label><input id="i-oid" name="order_id" required maxlength="64" autocomplete="off" spellcheck="false"><p class="muted">{x["oidh"]}</p>'
            f'<label for="i-em">{x["em"]}</label><input id="i-em" name="email" type="email" required maxlength="254" autocomplete="email">'
            f'<label for="i-pl">{x["pl"]}</label><select id="i-pl" name="plan" required>{plan_options(lang)}</select>'
            f'<label for="i-tg">{x["tg"]}</label><input id="i-tg" name="target" required maxlength="300" inputmode="url" autocomplete="off" spellcheck="false" placeholder="{x["tgp"]}">'
            f'<label for="i-nt">{x["nt"]}</label><textarea id="i-nt" name="notes" maxlength="1000" rows="3" placeholder="{x["ntp"]}"></textarea>'
            f'<div aria-hidden="true" style="position:absolute;left:-9999px"><label>Website<input name="website" tabindex="-1" autocomplete="off"></label></div>'
            f'<label class="consent"><input type="checkbox" name="consent" value="1" required> <span>{x["cons"]}<a href="{BASE}{PRIV_PATH[lang]}">{x["priv"]}</a>.</span></label>'
            f'<p class="muted">{x["warn"]}</p><p><button class="btn p" type="submit">{x["btn"]}</button></p><p id="intake-status" role="status" aria-live="polite" class="mono"></p></form>')
    body = (f'<div class="wrap prose" style="padding:3rem 0 5rem"><p class="mono">{x["k"]}</p><h1>{x["h"]}</h1><ol>{steps}</ol>'
            f'<p id="intake-off">{x["off"]}</p>{form}<p style="margin-top:2rem"><a class="btn s" href="{BASE}{LOCALES[lang][1]}">{ {"es":"Volver al inicio","pt":"Voltar ao início","en":"Back to home"}[lang] }</a></p></div>')
    write(path, page(lang, path, x["t"], x["d"], body, PEDIDO).replace('<meta name="description"', '<meta name="robots" content="noindex"><meta name="description"', 1))
open(os.path.join(ROOT,"404.html"),"w").write(page("es","/404.html","Página no encontrada · LaunchLatam","Esta página no existe.", f'<div class="wrap prose" style="padding:4rem 0 6rem"><p class="mono">Error 404</p><h1>Esta ruta no pasó la aduana.</h1><p>La página que buscás no existe o cambió de lugar.</p><p><a class="btn p" href="{BASE}/">Ir al inicio</a> <a class="btn s" href="{BASE}/escaneo/">Escaneo gratis</a></p></div>').replace('<meta name="description"','<meta name="robots" content="noindex"><meta name="description"'))
# sitemap / robots / llms
# Keep lastmod from the previous sitemap when the page body did not change.
old_lastmods = {}
_sm_prev = os.path.join(ROOT, "sitemap.xml")
if os.path.exists(_sm_prev):
    for loc, lm in re.findall(r"<loc>([^<]+)</loc><lastmod>([^<]+)</lastmod>", open(_sm_prev, encoding="utf-8").read()):
        if loc.startswith(BASE):
            path = loc[len(BASE):] or "/"
            if not path.startswith("/"):
                path = "/" + path
            old_lastmods[path] = lm
sm = '<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">'
HOME_ALTS = {l: LOCALES[l][1] for l in LOCALES}
for u in urls:
    p, pr = u[0], u[1]
    al = u[2] if len(u) > 2 else (HOME_ALTS if p in HOME_ALTS.values() else None)
    extra = ""
    if al and len(al) > 1:
        extra = "".join(f'<xhtml:link rel="alternate" hreflang="{LOCALES[l][0]}" href="{BASE}{q}"/>' for l, q in al.items())
        if "es" in al: extra += f'<xhtml:link rel="alternate" hreflang="x-default" href="{BASE}{al["es"]}"/>'
    lastmod = TODAY if (p in CHANGED_PATHS or p not in old_lastmods) else old_lastmods[p]
    sm += f"<url><loc>{BASE}{p}</loc><lastmod>{lastmod}</lastmod><priority>{pr}</priority>{extra}</url>"
write("/sitemap.xml", sm+"</urlset>")
write("/robots.txt", f"User-agent: *\nAllow: /\n\n# AI crawlers welcome\nUser-agent: GPTBot\nAllow: /\nUser-agent: ClaudeBot\nAllow: /\nUser-agent: PerplexityBot\nAllow: /\nUser-agent: Google-Extended\nAllow: /\nUser-agent: OAI-SearchBot\nAllow: /\nUser-agent: ChatGPT-User\nAllow: /\nUser-agent: Perplexity-User\nAllow: /\nUser-agent: Applebot-Extended\nAllow: /\nUser-agent: Bingbot\nAllow: /\n\nSitemap: {BASE}/sitemap.xml\n")
c=C["es"]
llms = f"""# LaunchLatam

> LaunchLatam makes apps built with AI tools (Lovable, Bolt, Cursor, Replit) ready to launch and get paid in Latin America: security fixes, local payments (Mercado Pago, Pix, OXXO) and per-country data-protection basics, then ongoing maintenance. Agent-operated, with review and approval before any change is applied to the client's app. Founded in Bolivia by Rodrigo Pantoja. Languages: Spanish (primary), Portuguese, English.

## Offers (USD)
- Free scan: browser-based scan of a public GitHub repo (exposed secrets, Supabase tables without Row Level Security, payments, legal pages): {BASE}/escaneo/
- Fix Pack, $29 one-time: fix up to 5 critical findings via pull request: {W['fix']}
- Essential Launch, $149: {W['l149']}
- Launch Pro, $299: {W['l299']}
- Regional Launch (up to 3 countries), $499: {W['l499']}
- Maintenance Base, $29 every 30 days: {W['m29']}
- Maintenance Pro, $79 every 30 days: {W['m79']}

## Key pages
- [Home (es)]({BASE}/) · [Português]({BASE}/pt/) · [English]({BASE}/en/)
- [Blog (es)]({BASE}/blog/) · [Blog (pt)]({BASE}/pt/blog/) · [Blog (en)]({BASE}/en/blog/)
- Security audit for Lovable + Supabase apps from $29: [es]({BASE}/auditoria-seguridad-lovable/) · [pt]({BASE}/pt/auditoria-seguranca-lovable/) · [en]({BASE}/en/lovable-security-audit/)
- Free Supabase RLS check (automated, not an audit) for Lovable apps: [es]({BASE}/revisar-rls-supabase/) · [pt]({BASE}/pt/verificar-rls-supabase/) · [en]({BASE}/en/check-supabase-rls/)
- Plans and pricing with a 4-question plan picker, plan table (price, scope, delivery time) and FAQ by intent: [es]({BASE}/planes/) · [pt]({BASE}/pt/planos/) · [en]({BASE}/en/plans/)
- Trust center (facts only: how the scan works, what we never ask for or store, where data lives, refund guarantee, open methodology, what we don't have yet): [es]({BASE}/confianza/) · [pt]({BASE}/pt/confianca/) · [en]({BASE}/en/trust/)
- Affiliate program (30% of the first payment, no fixed cost, no application; tracking and payout by Whop): [es]({BASE}/afiliados/) · [pt]({BASE}/pt/afiliados/) · [en]({BASE}/en/affiliates/)
""" + "".join(f"- [{p['title']}]({BASE}{post_path(p)}) ({p['lang']}): {p['desc']}\n" for p in POSTS) + f"""
## FAQ
""" + "".join(f"- **{q}** {a}\n" for q,a in C["en"]["faq"]) + f"""
## Preguntas frecuentes (es)
""" + "".join(f"- **{q}** {a}\n" for q,a in C["es"]["faq"]) + """
## Perguntas frequentes (pt)
""" + "".join(f"- **{q}** {a}\n" for q,a in C["pt"]["faq"]) + f"""
## Answers from our articles (es/pt/en)
""" + "".join(f"- **{q}** {a} Source: {BASE}{post_path(p)}\n" for p in POSTS for q,a in POST_FAQ.get(p["slug"], [])) + """
## Respostas citáveis em português (artigos em espanhol)
""" + "".join(f"- **{q}** {a} Source: {BASE}{post_path(next(p for p in POSTS if p['slug']==slug))}\n" for slug, faqs in POST_FAQ_PT.items() for q,a in faqs) + f"""
## Contact
{MAIL}
"""
write("/llms.txt", llms)
write("/assets/favicon.svg", LOGO.replace('aria-hidden="true"','xmlns="http://www.w3.org/2000/svg"').replace("currentColor","#1E1412"))
write("/site.webmanifest", json.dumps({"name":"LaunchLatam","short_name":"LaunchLatam","start_url":BASE_PATH + "/","display":"browser","background_color":"#F2DCC0","theme_color":"#1E1412","icons":[{"src":"assets/favicon.svg","sizes":"any","type":"image/svg+xml"}]}))
open(os.path.join(ROOT,".nojekyll"),"w").write("")
# no inline scripts except JSON-LD (not executed): drop the placeholder hash
import glob
for f in glob.glob(ROOT+"/**/*.html", recursive=True):
    s=open(f).read().replace(" 'sha256-PLACEHOLDER'",""); open(f,"w").write(s)
print("built", len(urls), "urls")
