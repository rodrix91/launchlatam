# Growth engine pages (2026-12-10): plan picker + transparent plans + FAQ by intent (/planes/) and trust center (/confianza/).
# Facts only: prices come from build.W/C, refund/delivery terms are a summary of the published legal pages, no metrics,
# testimonials or certifications. The quiz runs in site/assets/plan.js (no inline JS, CSP 'self').
import html, json

PLAN_ALTS = {"es": "/planes/", "pt": "/pt/planos/", "en": "/en/plans/"}
TRUST_ALTS = {"es": "/confianza/", "pt": "/pt/confianca/", "en": "/en/trust/"}
REFUND = {"es": "/devoluciones/", "pt": "/pt/reembolsos/", "en": "/en/refunds/"}
PRIV = {"es": "/privacidad/", "pt": "/pt/privacidade/", "en": "/en/privacy/"}
SCAN = {"es": "/escaneo/", "pt": "/pt/#escaneo", "en": "/en/#escaneo"}
SRC_SCAN = "https://github.com/rodrix91/launchlatam/blob/main/site/assets/scan.js"
SRC_REPO = "https://github.com/rodrix91/launchlatam"

P = {
"es": dict(
  title="¿Qué plan de LaunchLatam te conviene? Precios claros y test de 30 segundos",
  desc="Compará Fix Pack (USD 29), Lanzamiento (149 a 499) y Mantenimiento (29 o 79 cada 30 días). Respondé 4 preguntas y te decimos cuál conviene, con plazos y reembolsos claros.",
  kick="Planes y precios", h1="¿Qué plan te conviene? <em>Respondé 4 preguntas.</em>",
  lede="Sin llamadas ni formularios largos: elegís, ves los precios en USD (más los impuestos aplicables según tu país) y pagás en Whop con tarjeta, Mercado Pago, Pix u OXXO según tu país.",
  q=[("stage","¿En qué punto está tu app?",[("fix","Funciona, pero no sé si es segura"),("launch","Quiero empezar a cobrar"),("maint","Ya está en producción y quiero mantenerla")]),
     ("countries","¿En cuántos países vas a cobrar?",[("1","En 1 país"),("3","En 2 o 3 países"),("0","Todavía no sé")]),
     ("scan","¿Hiciste el escaneo gratis?",[("bad","Sí, y encontró fallas"),("ok","Sí, y salió bien"),("none","Todavía no, o mi repo es privado")]),
     ("stack","¿Con qué la construiste?",[("lovable","Lovable"),("bolt","Bolt"),("cursor","Cursor"),("replit","Replit"),("v0","v0"),("other","Otra")])],
  go="Ver mi recomendación", rec="Te recomendamos", why="Por qué", buy="Elegir {p}", scan_first="Hacer el escaneo gratis primero",
  reasons={"fix":"Corrige hasta 5 fallas críticas con un pull request que revisás antes de aplicar. Es la forma más barata de saber que tu app no expone datos.",
           "fixscan":"Primero hacé el escaneo gratis (2 minutos) para ver qué falla. Si tu repo es privado, el Fix Pack igual sirve: te pedimos acceso de lectura después de pagar.",
           "l149":"Para 1 país y una app que ya pasa el escaneo: seguridad completa, 1 cobro local y páginas legales básicas.",
           "l299":"Para 1 país cuando el escaneo encontró fallas o no lo hiciste: corrige todas las fallas críticas, integra el cobro local y deja el deploy con cabeceras seguras.",
           "l499":"Para cobrar en 2 o 3 países: 2 pasarelas locales, versión en español y portugués y checklist de cumplimiento por país.",
           "m29":"Tu app ya está en producción: escaneo semanal, parches de seguridad y dependencias al día.",
           "m79":"Producción en varios países: todo lo de Base más monitoreo de cobros, cambios normativos y 2 h de mejoras al mes."},
  th=("Plan","Precio","Qué incluye","Plazo"), once="pago único", every="cada 30 días", free="gratis",
  scan_row=("Escaneo gratis","USD 0","Revisa un repo público de GitHub o la URL de tu app: secretos expuestos, tablas sin RLS, cobros y páginas legales. Chequeo automático, no auditoría.","Al instante"),
  times={"fix":"72 h hábiles","l149":"5 a 10 días hábiles","l299":"5 a 10 días hábiles","l499":"5 a 10 días hábiles","m29":"Continuo","m79":"Continuo"},
  terms="Todos los cambios llegan como pull request en tu repositorio: nada se aplica sin tu OK. Reembolso del 100% si no empezamos, si no entregamos lo acordado o si nos atrasamos más de 5 días hábiles; tenés 14 días corridos para pedirlo. Las suscripciones se cancelan cuando quieras.",
  terms_link="Política de devoluciones completa",
  ck_h="Checklist para lanzar y cobrar (gratis)", ck=["RLS activado en todas las tablas de Supabase con datos de usuarios","La clave service_role nunca está en el frontend ni en el repo","Ningún secreto (.env, claves de API) subido a GitHub","Webhooks de pago verificados con firma y sin confiar en el navegador","Cabeceras de seguridad: HTTPS, HSTS y Content-Security-Policy","Política de privacidad y términos según la ley de datos de tu país","Un medio de pago local (Mercado Pago, Pix u OXXO) además de tarjeta","Respaldo de la base de datos y forma de restaurarlo"],
  lm_h="¿Te mando la recomendación y este checklist por email?", lm_p="Te escribimos una vez desde {mail} con tu recomendación y el checklist. Sin spam y sin suscripción automática.",
  lm_email="Tu email", lm_cons="Acepto que LaunchLatam guarde mi email y mis respuestas para enviarme esto, según la", lm_priv="política de privacidad", lm_send="Enviármelo",
  lm_ok="Listo. Te escribimos desde {mail} en las próximas 24 h hábiles.", lm_err="No se pudo enviar. Escribinos a {mail}.", lm_rl="Demasiados intentos. Probá en un minuto.",
  faq_h="Preguntas frecuentes, según lo que necesitás",
  faq=[("Antes de comprar",[("¿Cuál es la diferencia entre el Fix Pack y un Lanzamiento?","El Fix Pack (USD 29) corrige hasta 5 fallas críticas de seguridad que encuentra el escaneo. Un Lanzamiento (USD 149 a 499) suma cobros locales, páginas legales y el deploy, para que tu app pueda cobrar."),
                            ("¿Necesito hacer el escaneo antes de pagar?","No es obligatorio, pero conviene: es gratis, tarda unos minutos y te muestra qué falla. Si tu repo es privado, podés comprar igual y te pedimos acceso de lectura."),
                            ("¿Los precios incluyen todo?","Los precios están en USD, de pago único o cada 30 días según el plan, más los impuestos aplicables según tu país. Whop calcula los impuestos y puede convertir a tu moneda según el medio de pago; el total se muestra en el checkout antes de pagar.")]),
       ("Seguridad y datos",[("¿Me van a pedir contraseñas o la clave service_role?","No. Trabajamos con acceso de lectura a tu repositorio como colaborador en GitHub y todo cambio llega como pull request."),
                             ("¿Qué hacen con mi código?","El escaneo de repos corre en tu navegador y no recibimos tu código. Para el trabajo pago leemos tu repo solo con el acceso que vos das y podés revocarlo cuando quieras.")]),
       ("Pagos, plazos y reembolsos",[("¿Cómo pago desde Bolivia, Argentina, Paraguay u otro país?","El pago es en Whop, que acepta tarjeta y, según tu país, Mercado Pago, Pix, OXXO y otros medios."),
                                     ("¿Cuánto tarda?","El Fix Pack, 72 horas hábiles. Un lanzamiento, de 5 a 10 días hábiles según países y pasarelas."),
                                     ("¿Y si no quedo conforme?","Reembolso del 100% si no empezamos, si no entregamos lo acordado o si nos atrasamos más de 5 días hábiles sobre el plazo. Si frenás un trabajo empezado, el reembolso es proporcional. Tenés 14 días corridos para pedirlo.")]),
       ("Después de comprar",[("¿Qué pasa después de pagar?","Recibís el recibo de Whop y en 24 horas hábiles te escribimos para pedir acceso de lectura al repositorio. Después trabajamos y te entregamos un pull request para revisar."),
                              ("¿Puedo cancelar el mantenimiento?","Sí, cuando quieras. No se cobran los períodos siguientes; los ya pagados no se reembolsan.")])],
  trust_cta="Cómo trabajamos y qué datos guardamos",
),
"pt": dict(
  title="Qual plano do LaunchLatam é para você? Preços claros e teste de 30 segundos",
  desc="Compare Fix Pack (US$29), Lançamento (149 a 499) e Manutenção (29 ou 79 a cada 30 dias). Responda 4 perguntas e indicamos o plano, com prazos e reembolsos claros.",
  kick="Planos e preços", h1="Qual plano é para você? <em>Responda 4 perguntas.</em>",
  lede="Sem ligações nem formulários longos: você escolhe, vê os preços em USD (mais os impostos aplicáveis conforme o seu país) e paga na Whop com cartão, Pix, Mercado Pago ou OXXO conforme o seu país.",
  q=[("stage","Em que ponto está o seu app?",[("fix","Funciona, mas não sei se é seguro"),("launch","Quero começar a cobrar"),("maint","Já está em produção e quero manter")]),
     ("countries","Em quantos países você vai cobrar?",[("1","Em 1 país"),("3","Em 2 ou 3 países"),("0","Ainda não sei")]),
     ("scan","Você fez o scan grátis?",[("bad","Sim, e encontrou falhas"),("ok","Sim, e passou"),("none","Ainda não, ou meu repo é privado")]),
     ("stack","Com o que você construiu?",[("lovable","Lovable"),("bolt","Bolt"),("cursor","Cursor"),("replit","Replit"),("v0","v0"),("other","Outra")])],
  go="Ver minha recomendação", rec="Recomendamos", why="Por quê", buy="Escolher {p}", scan_first="Fazer o scan grátis primeiro",
  reasons={"fix":"Corrige até 5 falhas críticas com um pull request que você revisa antes de aplicar. É a forma mais barata de saber que seu app não expõe dados.",
           "fixscan":"Primeiro faça o scan grátis (2 minutos) para ver o que falha. Se seu repo é privado, o Fix Pack também serve: pedimos acesso de leitura depois do pagamento.",
           "l149":"Para 1 país e um app que já passa no scan: segurança completa, 1 pagamento local e páginas legais básicas.",
           "l299":"Para 1 país quando o scan encontrou falhas ou você não fez: corrige todas as falhas críticas, integra o pagamento local e deixa o deploy com cabeçalhos seguros.",
           "l499":"Para cobrar em 2 ou 3 países: 2 gateways locais, versão em espanhol e português e checklist de conformidade por país.",
           "m29":"Seu app já está em produção: scan semanal, patches de segurança e dependências em dia.",
           "m79":"Produção em vários países: tudo do Base mais monitoramento de pagamentos, mudanças regulatórias e 2 h de melhorias por mês."},
  th=("Plano","Preço","O que inclui","Prazo"), once="pagamento único", every="a cada 30 dias", free="grátis",
  scan_row=("Scan grátis","US$0","Revisa um repo público do GitHub ou a URL do seu app: segredos expostos, tabelas sem RLS, pagamentos e páginas legais. Verificação automática, não auditoria.","Na hora"),
  times={"fix":"72 h úteis","l149":"5 a 10 dias úteis","l299":"5 a 10 dias úteis","l499":"5 a 10 dias úteis","m29":"Contínuo","m79":"Contínuo"},
  terms="Todas as mudanças chegam como pull request no seu repositório: nada é aplicado sem o seu OK. Reembolso de 100% se não começamos, se não entregamos o combinado ou se atrasamos mais de 5 dias úteis; você tem 14 dias corridos para pedir. As assinaturas podem ser canceladas quando quiser.",
  terms_link="Política de reembolsos completa",
  ck_h="Checklist para lançar e cobrar (grátis)", ck=["RLS ativado em todas as tabelas do Supabase com dados de usuários","A chave service_role nunca está no frontend nem no repo","Nenhum segredo (.env, chaves de API) enviado ao GitHub","Webhooks de pagamento verificados com assinatura, sem confiar no navegador","Cabeçalhos de segurança: HTTPS, HSTS e Content-Security-Policy","Política de privacidade e termos conforme a LGPD ou a lei do seu país","Um meio de pagamento local (Pix, Mercado Pago ou OXXO) além do cartão","Backup do banco de dados e forma de restaurar"],
  lm_h="Quer receber a recomendação e este checklist por email?", lm_p="Escrevemos uma vez de {mail} com a sua recomendação e o checklist. Sem spam e sem assinatura automática.",
  lm_email="Seu email", lm_cons="Aceito que a LaunchLatam guarde meu email e minhas respostas para enviar isto, conforme a", lm_priv="política de privacidade", lm_send="Enviar para mim",
  lm_ok="Pronto. Escrevemos de {mail} nas próximas 24 h úteis.", lm_err="Não foi possível enviar. Escreva para {mail}.", lm_rl="Muitas tentativas. Tente em um minuto.",
  faq_h="Perguntas frequentes, conforme o que você precisa",
  faq=[("Antes de comprar",[("Qual a diferença entre o Fix Pack e um Lançamento?","O Fix Pack (US$29) corrige até 5 falhas críticas de segurança encontradas pelo scan. Um Lançamento (US$149 a 499) soma pagamentos locais, páginas legais e o deploy, para seu app poder cobrar."),
                            ("Preciso fazer o scan antes de pagar?","Não é obrigatório, mas vale a pena: é grátis, leva poucos minutos e mostra o que falha. Se seu repo é privado, pode comprar mesmo assim e pedimos acesso de leitura."),
                            ("Os preços incluem tudo?","Os preços são em USD, pagamento único ou a cada 30 dias conforme o plano, mais os impostos aplicáveis conforme o seu país. A Whop calcula os impostos e pode converter para a sua moeda conforme o meio de pagamento; o total aparece no checkout antes de pagar.")]),
       ("Segurança e dados",[("Vocês vão pedir senhas ou a chave service_role?","Não. Trabalhamos com acesso de leitura ao seu repositório como colaborador no GitHub e toda mudança chega como pull request."),
                             ("O que vocês fazem com o meu código?","O scan de repos roda no seu navegador e não recebemos seu código. No trabalho pago lemos seu repo só com o acesso que você der, e você pode revogá-lo quando quiser.")]),
       ("Pagamentos, prazos e reembolsos",[("Como pago do Brasil ou de outro país?","O pagamento é na Whop, que aceita cartão e, conforme o país, Pix, Mercado Pago, OXXO e outros meios."),
                                     ("Quanto tempo leva?","O Fix Pack, 72 horas úteis. Um lançamento, de 5 a 10 dias úteis conforme países e gateways."),
                                     ("E se eu não ficar satisfeito?","Reembolso de 100% se não começamos, se não entregamos o combinado ou se atrasamos mais de 5 dias úteis. Se você parar um trabalho já iniciado, o reembolso é proporcional. Você tem 14 dias corridos para pedir.")]),
       ("Depois de comprar",[("O que acontece depois do pagamento?","Você recebe o recibo da Whop e em 24 horas úteis escrevemos para pedir acesso de leitura ao repositório. Depois trabalhamos e entregamos um pull request para revisar."),
                              ("Posso cancelar a manutenção?","Sim, quando quiser. Os próximos períodos não são cobrados; os já pagos não são reembolsados.")])],
  trust_cta="Como trabalhamos e quais dados guardamos",
),
"en": dict(
  title="Which LaunchLatam plan fits you? Clear prices and a 30-second quiz",
  desc="Compare Fix Pack ($29), Launch ($149 to $499) and Maintenance ($29 or $79 every 30 days). Answer 4 questions and get a recommendation, with clear delivery times and refunds.",
  kick="Plans and pricing", h1="Which plan fits you? <em>Answer 4 questions.</em>",
  lede="No calls, no long forms: pick a plan, see the prices in USD (plus applicable taxes depending on your country) and pay on Whop by card, Mercado Pago, Pix or OXXO depending on your country.",
  q=[("stage","Where is your app today?",[("fix","It works, but I don't know if it's safe"),("launch","I want to start charging"),("maint","It's in production and I want to maintain it")]),
     ("countries","How many countries will you charge in?",[("1","1 country"),("3","2 or 3 countries"),("0","Not sure yet")]),
     ("scan","Did you run the free scan?",[("bad","Yes, and it found issues"),("ok","Yes, and it passed"),("none","Not yet, or my repo is private")]),
     ("stack","What did you build it with?",[("lovable","Lovable"),("bolt","Bolt"),("cursor","Cursor"),("replit","Replit"),("v0","v0"),("other","Other")])],
  go="See my recommendation", rec="We recommend", why="Why", buy="Choose {p}", scan_first="Run the free scan first",
  reasons={"fix":"Fixes up to 5 critical issues in a pull request you review before applying. The cheapest way to know your app is not leaking data.",
           "fixscan":"Run the free scan first (2 minutes) to see what fails. If your repo is private, the Fix Pack still works: we ask for read access after payment.",
           "l149":"For 1 country and an app that already passes the scan: full security, 1 local payment method and basic legal pages.",
           "l299":"For 1 country when the scan found issues or you haven't run it: fixes every critical issue, adds local payments and ships with secure headers.",
           "l499":"To charge in 2 or 3 countries: 2 local gateways, Spanish and Portuguese versions and a per-country compliance checklist.",
           "m29":"Your app is in production: weekly scan, security patches and up-to-date dependencies.",
           "m79":"Production in several countries: everything in Base plus payment monitoring, regulatory changes and 2 h of improvements a month."},
  th=("Plan","Price","What's included","Delivery"), once="one-time", every="every 30 days", free="free",
  scan_row=("Free scan","$0","Checks a public GitHub repo or your app's URL: exposed secrets, tables without RLS, payments and legal pages. Automated check, not an audit.","Instant"),
  times={"fix":"72 business hours","l149":"5 to 10 business days","l299":"5 to 10 business days","l499":"5 to 10 business days","m29":"Ongoing","m79":"Ongoing"},
  terms="Every change arrives as a pull request in your repository: nothing is applied without your OK. Full refund if we haven't started, if we don't deliver what was agreed or if we're more than 5 business days late; you have 14 calendar days to ask. Subscriptions can be cancelled anytime.",
  terms_link="Full refund policy",
  ck_h="Launch-and-charge checklist (free)", ck=["RLS enabled on every Supabase table with user data","The service_role key is never in the frontend or the repo","No secrets (.env, API keys) pushed to GitHub","Payment webhooks verified by signature, never trusting the browser","Security headers: HTTPS, HSTS and Content-Security-Policy","Privacy policy and terms under your country's data law","A local payment method (Mercado Pago, Pix or OXXO) besides cards","A database backup and a way to restore it"],
  lm_h="Want this recommendation and checklist by email?", lm_p="We'll write once from {mail} with your recommendation and the checklist. No spam, no automatic subscription.",
  lm_email="Your email", lm_cons="I agree that LaunchLatam stores my email and answers to send me this, under the", lm_priv="privacy policy", lm_send="Send it to me",
  lm_ok="Done. We'll write from {mail} within 24 business hours.", lm_err="Could not send. Email us at {mail}.", lm_rl="Too many attempts. Try again in a minute.",
  faq_h="FAQ, by what you need",
  faq=[("Before buying",[("What's the difference between the Fix Pack and a Launch?","The Fix Pack ($29) fixes up to 5 critical security issues found by the scan. A Launch ($149 to $499) adds local payments, legal pages and deployment so your app can charge."),
                         ("Do I need to run the scan before paying?","It's not required, but it helps: it's free, takes a few minutes and shows what fails. If your repo is private you can still buy and we'll ask for read access."),
                         ("Do prices include everything?","Prices are in USD, one-time or every 30 days depending on the plan, plus applicable taxes depending on your country. Whop calculates taxes and may convert to your currency depending on the payment method; the total is shown at checkout before you pay.")]),
       ("Security and data",[("Will you ask for passwords or the service_role key?","No. We work with read access to your repository as a GitHub collaborator, and every change arrives as a pull request."),
                             ("What do you do with my code?","The repo scan runs in your browser and we never receive your code. For paid work we read your repo only with the access you grant, and you can revoke it anytime.")]),
       ("Payments, timing and refunds",[("How do I pay from Latin America?","Payment is on Whop, which takes cards and, depending on your country, Mercado Pago, Pix, OXXO and more."),
                                       ("How long does it take?","The Fix Pack, 72 business hours. A launch, 5 to 10 business days depending on countries and gateways."),
                                       ("What if I'm not satisfied?","Full refund if we haven't started, if we don't deliver what was agreed or if we're more than 5 business days late. If you stop work already started, the refund is proportional. You have 14 calendar days to ask.")]),
       ("After buying",[("What happens after I pay?","You get Whop's receipt and within 24 business hours we email you to ask for read access to the repository. Then we work and deliver a pull request for you to review."),
                        ("Can I cancel maintenance?","Yes, anytime. Future periods are not charged; periods already paid are not refunded.")])],
  trust_cta="How we work and what data we keep",
),
}

T = {
"es": dict(title="Centro de confianza: cómo trabajamos y qué datos guardamos · LaunchLatam",
  desc="Hechos verificables sobre LaunchLatam: cómo funciona el escaneo, qué nunca pedimos ni guardamos, dónde están tus datos, garantía de reembolso y metodología abierta.",
  kick="Centro de confianza", h1="Confianza, con hechos y sin adornos.",
  lede="Acá está lo que hacemos y lo que no, en concreto. Si algo no aparece, es porque todavía no lo tenemos.",
  s=[("Cómo funciona el escaneo gratis",["<b>Repo de GitHub:</b> el escaneo corre en tu navegador y lee solo repos públicos con la API pública de GitHub. Tu código no pasa por nuestros servidores.",
        "<b>URL de la app:</b> un Worker de Cloudflare lee solo archivos públicos de tu app (HTML, JS, cabeceras), con tu consentimiento explícito. No guarda la URL ni el resultado, bloquea direcciones privadas y limita los intentos por IP y por dominio.",
        "Es un <b>chequeo automático, no una auditoría</b>: puede no detectar algunos problemas y puede marcar falsos positivos."]),
     ("Lo que nunca te pedimos",["Contraseñas, ni por correo ni por ningún otro canal.","La clave <code>service_role</code> de Supabase ni otras claves secretas.","Acceso de escritura a producción: trabajamos con acceso de lectura al repo y entregamos un pull request que vos revisás y aplicás."]),
     ("Qué datos guardamos y dónde",["<b>Cloudflare D1:</b> tu email y el resultado del escaneo, solo si pedís que te los enviemos, y los datos del formulario post-compra.",
        "<b>Whop:</b> el pago, el recibo y el email de compra. No vemos ni guardamos los datos de tu tarjeta.",
        "<b>GoatCounter:</b> visitas y eventos agregados, sin cookies ni identificadores personales.",
        "No activamos registros (logs) de la API. Tu IP se usa solo como contador temporal antiabuso y no se guarda.",
        "Podés pedir una copia de tus datos o que los borremos escribiendo a {mail}. Detalle en la {priv}."]),
     ("Garantía",["Reembolso del 100% si no empezamos, si no entregamos lo acordado o si nos atrasamos más de 5 días hábiles sobre el plazo prometido. Si frenás un trabajo empezado, el reembolso es proporcional. Tenés 14 días corridos para pedirlo. Detalle en la {refund}."]),
     ("Seguridad de este sitio",["HTTPS con HSTS, Content-Security-Policy y cabeceras de seguridad en todas las páginas.","Sin cookies de terceros ni scripts de publicidad.","Formularios con consentimiento explícito, campo trampa contra bots y límite de envíos por minuto."]),
     ("Metodología abierta",["El código del escáner es público: podés leer exactamente qué revisa en <a href=\"{src}\" rel=\"noopener\">scan.js en GitHub</a>.","Revisa secretos expuestos, tablas de Supabase sin Row Level Security, la integración de pagos, las páginas legales y las cabeceras de seguridad.","Las correcciones siguen la documentación oficial de Supabase y de cada pasarela de pago."]),
     ("Lo que todavía no tenemos",["Testimonios ni casos de éxito: somos un servicio nuevo y no vamos a inventarlos.","Certificaciones como SOC 2 o ISO 27001.","Dominio propio: por ahora el sitio vive en launchlatam.pages.dev."]),
     ("Quiénes somos",["LaunchLatam es un producto de Quiposa, creado en Bolivia por Rodrigo Pantoja. Lo operan agentes de IA con revisión y aprobación antes de aplicar cualquier cambio en tu app. Contacto: {mail}."])],
  cta="Probá el escaneo gratis", cta2="Ver planes y precios", refund="política de devoluciones", priv="política de privacidad"),
"pt": dict(title="Central de confiança: como trabalhamos e quais dados guardamos · LaunchLatam",
  desc="Fatos verificáveis sobre a LaunchLatam: como funciona o scan, o que nunca pedimos nem guardamos, onde ficam seus dados, garantia de reembolso e metodologia aberta.",
  kick="Central de confiança", h1="Confiança, com fatos e sem enfeites.",
  lede="Aqui está o que fazemos e o que não fazemos, em concreto. Se algo não aparece, é porque ainda não temos.",
  s=[("Como funciona o scan grátis",["<b>Repo do GitHub:</b> o scan roda no seu navegador e lê só repos públicos pela API pública do GitHub. Seu código não passa pelos nossos servidores.",
        "<b>URL do app:</b> um Worker da Cloudflare lê só arquivos públicos do seu app (HTML, JS, cabeçalhos), com o seu consentimento explícito. Não guarda a URL nem o resultado, bloqueia endereços privados e limita as tentativas por IP e por domínio.",
        "É uma <b>verificação automática, não uma auditoria</b>: pode não detectar alguns problemas e pode marcar falsos positivos."]),
     ("O que nunca pedimos",["Senhas, nem por email nem por nenhum outro canal.","A chave <code>service_role</code> do Supabase ou outras chaves secretas.","Acesso de escrita à produção: trabalhamos com acesso de leitura ao repo e entregamos um pull request que você revisa e aplica."]),
     ("Quais dados guardamos e onde",["<b>Cloudflare D1:</b> seu email e o resultado do scan, só se você pedir que enviemos, e os dados do formulário pós-compra.",
        "<b>Whop:</b> o pagamento, o recibo e o email da compra. Não vemos nem guardamos os dados do seu cartão.",
        "<b>GoatCounter:</b> visitas e eventos agregados, sem cookies nem identificadores pessoais.",
        "Não ativamos registros (logs) da API. Seu IP é usado só como contador temporário antiabuso e não é guardado.",
        "Você pode pedir uma cópia dos seus dados ou a exclusão escrevendo para {mail}. Detalhes na {priv}."]),
     ("Garantia",["Reembolso de 100% se não começamos, se não entregamos o combinado ou se atrasamos mais de 5 dias úteis sobre o prazo prometido. Se você parar um trabalho iniciado, o reembolso é proporcional. Você tem 14 dias corridos para pedir. Detalhes na {refund}."]),
     ("Segurança deste site",["HTTPS com HSTS, Content-Security-Policy e cabeçalhos de segurança em todas as páginas.","Sem cookies de terceiros nem scripts de publicidade.","Formulários com consentimento explícito, campo armadilha contra bots e limite de envios por minuto."]),
     ("Metodologia aberta",["O código do scanner é público: você pode ler exatamente o que ele verifica em <a href=\"{src}\" rel=\"noopener\">scan.js no GitHub</a>.","Verifica segredos expostos, tabelas do Supabase sem Row Level Security, a integração de pagamentos, as páginas legais e os cabeçalhos de segurança.","As correções seguem a documentação oficial do Supabase e de cada gateway de pagamento."]),
     ("O que ainda não temos",["Depoimentos ou casos de sucesso: somos um serviço novo e não vamos inventá-los.","Certificações como SOC 2 ou ISO 27001.","Domínio próprio: por enquanto o site fica em launchlatam.pages.dev."]),
     ("Quem somos",["A LaunchLatam é um produto da Quiposa, criado na Bolívia por Rodrigo Pantoja. É operada por agentes de IA com revisão e aprovação antes de aplicar qualquer mudança no seu app. Contato: {mail}."])],
  cta="Fazer o scan grátis", cta2="Ver planos e preços", refund="política de reembolsos", priv="política de privacidade"),
"en": dict(title="Trust center: how we work and what data we keep · LaunchLatam",
  desc="Verifiable facts about LaunchLatam: how the scan works, what we never ask for or store, where your data lives, refund guarantee and open methodology.",
  kick="Trust center", h1="Trust, with facts and no fluff.",
  lede="Here is what we do and what we don't, concretely. If something isn't listed, it's because we don't have it yet.",
  s=[("How the free scan works",["<b>GitHub repo:</b> the scan runs in your browser and reads only public repos through GitHub's public API. Your code never touches our servers.",
        "<b>App URL:</b> a Cloudflare Worker reads only your app's public files (HTML, JS, headers), with your explicit consent. It stores neither the URL nor the result, blocks private addresses and rate-limits attempts per IP and per domain.",
        "It is an <b>automated check, not an audit</b>: it may miss some problems and may flag false positives."]),
     ("What we never ask for",["Passwords, by email or any other channel.","Your Supabase <code>service_role</code> key or other secret keys.","Write access to production: we work with read access to the repo and deliver a pull request that you review and apply."]),
     ("What data we keep and where",["<b>Cloudflare D1:</b> your email and scan result, only if you ask us to send them, and the post-purchase form data.",
        "<b>Whop:</b> the payment, receipt and purchase email. We never see or store your card details.",
        "<b>GoatCounter:</b> aggregated visits and events, with no cookies or personal identifiers.",
        "API request logging is off. Your IP is used only as a temporary anti-abuse counter and is not stored.",
        "You can ask for a copy of your data or its deletion by emailing {mail}. Details in the {priv}."]),
     ("Guarantee",["Full refund if we haven't started, if we don't deliver what was agreed or if we're more than 5 business days late. If you stop work already started, the refund is proportional. You have 14 calendar days to ask. Details in the {refund}."]),
     ("Security of this site",["HTTPS with HSTS, Content-Security-Policy and security headers on every page.","No third-party cookies or ad scripts.","Forms with explicit consent, a bot honeypot field and a per-minute submission limit."]),
     ("Open methodology",["The scanner code is public: read exactly what it checks in <a href=\"{src}\" rel=\"noopener\">scan.js on GitHub</a>.","It checks exposed secrets, Supabase tables without Row Level Security, the payment integration, legal pages and security headers.","Fixes follow the official documentation of Supabase and each payment gateway."]),
     ("What we don't have yet",["Testimonials or case studies: we are a new service and we won't make them up.","Certifications such as SOC 2 or ISO 27001.","Our own domain: for now the site lives at launchlatam.pages.dev."]),
     ("Who we are",["LaunchLatam is a product of Quiposa, created in Bolivia by Rodrigo Pantoja. It is operated by AI agents, with review and approval before any change is applied to your app. Contact: {mail}."])],
  cta="Try the free scan", cta2="See plans and pricing", refund="refund policy", priv="privacy policy"),
}

def _plans(lang, C, W):
    c = C[lang]; rows = []
    for name, price, per, feats, key, cta, hot in c["tiers"]:
        rows.append((key, name, price, P[lang]["once"], "; ".join(feats)))
    en, ep, ed, ek, ec = c["ess"]; rows.insert(1, (ek, en, ep, P[lang]["once"], ed))
    for a, p, d, k in c["subs"]: rows.append((k, a, p, P[lang]["every"], d))
    return rows

def plans_page(lang, C, W, BASE, MAIL, page):
    p = P[lang]; path = PLAN_ALTS[lang]; esc = html.escape
    rows = _plans(lang, C, W)
    names = {k: n for k, n, *_ in rows}; prices = {k: pr for k, _, pr, *_ in rows}
    qs = ""
    for qi, (key, label, opts) in enumerate(p["q"]):
        req = ' required' if key != "stack" else ''
        qs += f'<fieldset class="quiz-q"><legend>{qi+1}. {esc(label)}</legend>' + "".join(
            f'<label><input type="radio" name="{key}" value="{v}"{req}> {esc(t)}</label>' for v, t in opts) + '</fieldset>'
    data = {"rec": p["rec"], "why": p["why"], "buy": p["buy"], "scan_first": p["scan_first"], "reasons": p["reasons"], "names": names, "prices": prices,
            "links": {k: W[k] for k in names}, "scan": BASE + SCAN[lang], "lang": lang,
            "ok": p["lm_ok"].format(mail=MAIL), "err": p["lm_err"].format(mail=MAIL), "rl": p["lm_rl"]}
    table = "".join(f'<tr><th scope="row">{esc(n)}</th><td>USD {pr}<br><small>{esc(per)}</small></td><td>{esc(inc)}</td><td>{esc(p["times"][k])}</td><td><a class="btn s" data-plan-cta="{k}" href="{W[k]}?ref=plan-{lang}-{k}" rel="noopener">{esc(p["buy"].format(p=n))}</a></td></tr>' for k, n, pr, per, inc in rows)
    sr = p["scan_row"]
    table = f'<tr><th scope="row">{esc(sr[0])}</th><td>{esc(sr[1])}</td><td>{esc(sr[2])}</td><td>{esc(sr[3])}</td><td><a class="btn a" href="{BASE}{SCAN[lang]}">{esc(p["scan_first"])}</a></td></tr>' + table
    ck = "".join(f"<li>{esc(x)}</li>" for x in p["ck"])
    faq_html = ""; faq_all = []
    for grp, items in p["faq"]:
        faq_html += f'<h3>{esc(grp)}</h3>' + "".join(f'<details><summary>{esc(q)}</summary><p>{esc(a)}</p></details>' for q, a in items)
        faq_all += items
    priv = BASE + PRIV[lang]
    lead = (f'<form id="plan-lead" class="lead-box" novalidate hidden><h3>{esc(p["lm_h"])}</h3><p class="muted">{esc(p["lm_p"].format(mail=MAIL))}</p>'
            f'<div class="field"><label for="pl-email">{esc(p["lm_email"])}</label><input id="pl-email" name="email" type="email" autocomplete="email" required maxlength="254"></div>'
            f'<div class="hp" aria-hidden="true"><label>Website <input name="website" tabindex="-1" autocomplete="off"></label></div>'
            f'<label class="cons"><input type="checkbox" name="consent" required> {esc(p["lm_cons"])} <a href="{priv}">{esc(p["lm_priv"])}</a>.</label>'
            f'<button class="btn p" type="submit">{esc(p["lm_send"])}</button><p class="lead-st" role="status" aria-live="polite"></p></form>')
    body = (f'<div class="wrap" style="padding:3rem 0 1rem"><p class="mono kicker">{esc(p["kick"])}</p><h1>{p["h1"]}</h1><p class="lede">{esc(p["lede"])}</p></div>'
            f'<section id="test" style="background:var(--arena-2)"><div class="wrap" style="max-width:860px"><form id="plan-quiz" class="quiz" data-plan=\'{esc(json.dumps(data, ensure_ascii=False))}\'>{qs}'
            f'<button class="btn a" type="submit">{esc(p["go"])} →</button></form><div id="plan-rec" class="report" hidden tabindex="-1"></div>{lead}</div></section>'
            f'<section id="precios"><div class="wrap"><h2>{ {"es":"Todos los planes: precios en USD, más impuestos aplicables según tu país","pt":"Todos os planos: preços em USD, mais impostos aplicáveis conforme o país","en":"All plans: prices in USD, plus applicable taxes depending on your country"}[lang] }</h2><div class="plans-wrap"><table class="plans"><thead><tr>' + "".join(f'<th scope="col">{esc(h)}</th>' for h in p["th"]) + f'<th scope="col"><span class="vh">CTA</span></th></tr></thead><tbody>{table}</tbody></table></div>'
            f'<p class="muted">{esc(p["terms"])} <a href="{BASE}{REFUND[lang]}">{esc(p["terms_link"])}</a> · <a href="{BASE}{TRUST_ALTS[lang]}">{esc(p["trust_cta"])}</a></p></div></section>'
            f'<section id="checklist" style="background:var(--arena-2)"><div class="wrap" style="max-width:860px"><h2>{esc(p["ck_h"])}</h2><ol class="checklist">{ck}</ol></div></section>'
            f'<section id="faq"><div class="wrap" style="max-width:860px"><h2>{esc(p["faq_h"])}</h2>{faq_html}</div></section>')
    offers = [{"@type": "Offer", "name": n, "price": pr, "priceCurrency": "USD", "url": W[k]} for k, n, pr, *_ in rows]
    schema = [{"@context": "https://schema.org", "@type": "Service", "name": "LaunchLatam", "provider": {"@type": "Organization", "name": "LaunchLatam", "url": BASE + "/"}, "areaServed": "Latin America", "offers": offers},
              {"@context": "https://schema.org", "@type": "FAQPage", "mainEntity": [{"@type": "Question", "name": q, "acceptedAnswer": {"@type": "Answer", "text": a}} for q, a in faq_all]},
              {"@context": "https://schema.org", "@type": "HowTo", "name": p["ck_h"], "step": [{"@type": "HowToStep", "position": i, "text": x} for i, x in enumerate(p["ck"], 1)]}]
    return page(lang, path, p["title"], p["desc"], body, PLAN_ALTS, schema)

def trust_page(lang, BASE, MAIL, prose_page):
    t = T[lang]; path = TRUST_ALTS[lang]
    fmt = dict(mail=f'<a href="mailto:{MAIL}">{MAIL}</a>', priv=f'<a href="{BASE}{PRIV[lang]}">{t["priv"]}</a>', refund=f'<a href="{BASE}{REFUND[lang]}">{t["refund"]}</a>', src=SRC_SCAN)
    inner = f'<p class="mono">{html.escape(t["kick"])}</p><h1 style="font-size:clamp(2rem,4.5vw,3.2rem)">{html.escape(t["h1"])}</h1><p class="lede">{html.escape(t["lede"])}</p>'
    for h, items in t["s"]:
        inner += f'<h2>{html.escape(h)}</h2><ul>' + "".join(f"<li>{x.format(**fmt)}</li>" for x in items) + "</ul>"
    inner += f'<div class="ctas"><a class="btn a" href="{BASE}{SCAN[lang]}">{html.escape(t["cta"])} →</a><a class="btn s" href="{BASE}{PLAN_ALTS[lang]}">{html.escape(t["cta2"])}</a></div>'
    schema = [{"@context": "https://schema.org", "@type": "WebPage", "name": t["title"], "url": BASE + path, "inLanguage": {"es": "es-419", "pt": "pt-BR", "en": "en"}[lang],
               "publisher": {"@type": "Organization", "name": "LaunchLatam", "parentOrganization": {"@type": "Organization", "name": "Quiposa", "url": "https://quiposa.pages.dev/"}}}]
    return prose_page(lang, path, t["title"], t["desc"], inner, TRUST_ALTS, schema)
