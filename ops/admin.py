#!/usr/bin/env python3
"""LaunchLatam ops CLI for agents: list/manage orders and leads in the LaunchLatam API (Cloudflare Worker + D1).

Token: env LAUNCHLATAM_ADMIN_TOKEN, or the file in LAUNCHLATAM_ADMIN_TOKEN_FILE
(default /workspace/quiposa/.secrets/launchlatam-api-admin-token.txt, chmod 600). Never print it.
Stdlib only. See docs/OPERATIONS.md.

  python3 ops/admin.py health | stats | services | events [-n 20]
  python3 ops/admin.py orders [--status new] [--include-test] [--full]
  python3 ops/admin.py leads  [--status new] [--include-test] [--full]
  python3 ops/admin.py show ord_xxx
  python3 ops/admin.py set-status ord_xxx contacted [--notes "Correo enviado 30-nov"]
  python3 ops/admin.py add-order --email a@b.com --target owner/repo --plan fix [--whop-id R-123] [--lang es] [--test]
  python3 ops/admin.py delete ord_xxx --yes
  python3 ops/admin.py inbox                 # new orders + new leads (for the daily/inbox routine); exit 0, prints NADA NUEVO if empty
"""
import argparse, json, os, sys, urllib.request, urllib.error

API = os.environ.get("LAUNCHLATAM_API", "https://launchlatam-api.rodrixlabs-launchlatam-cloudflare.workers.dev").rstrip("/")
TOKEN_FILE = os.environ.get("LAUNCHLATAM_ADMIN_TOKEN_FILE", "/workspace/quiposa/.secrets/launchlatam-api-admin-token.txt")
ORDER_STATUSES = ["new", "contacted", "access_granted", "in_progress", "delivered", "closed", "refunded", "cancelled"]
LEAD_STATUSES = ["new", "contacted", "converted", "closed"]


def token():
    t = os.environ.get("LAUNCHLATAM_ADMIN_TOKEN", "").strip()
    if not t and os.path.exists(TOKEN_FILE):
        t = open(TOKEN_FILE, encoding="utf-8").read().strip()
    if not t:
        sys.exit(f"No admin token: set LAUNCHLATAM_ADMIN_TOKEN or create {TOKEN_FILE}")
    return t


def call(method, path, body=None, auth=True):
    data = json.dumps(body).encode() if body is not None else None
    req = urllib.request.Request(API + path, data=data, method=method)
    req.add_header("User-Agent", "launchlatam-ops/1.0")
    if data is not None:
        req.add_header("Content-Type", "application/json")
    if auth:
        req.add_header("Authorization", "Bearer " + token())
    try:
        with urllib.request.urlopen(req, timeout=20) as r:
            return json.loads(r.read() or b"{}")
    except urllib.error.HTTPError as e:
        try:
            err = json.loads(e.read()).get("error")
        except Exception:
            err = e.reason
        sys.exit(f"API error {e.code}: {err}")


def mask(email):
    if not email or "@" not in email:
        return email or ""
    u, d = email.split("@", 1)
    return (u[:2] + "***@" + d) if len(u) > 2 else ("***@" + d)


def table(rows, cols):
    if not rows:
        print("(sin resultados)")
        return
    w = {c: max(len(c), *(len(str(r.get(c, "") or "")) for r in rows)) for c in cols}
    w = {c: min(v, 48) for c, v in w.items()}
    print("  ".join(c.ljust(w[c]) for c in cols))
    print("  ".join("-" * w[c] for c in cols))
    for r in rows:
        print("  ".join(str(r.get(c, "") or "")[: w[c]].ljust(w[c]) for c in cols))


def main(argv=None):
    p = argparse.ArgumentParser(description="LaunchLatam ops CLI (orders, leads, catalog)")
    sub = p.add_subparsers(dest="cmd", required=True)
    sub.add_parser("health"); sub.add_parser("stats"); sub.add_parser("services")
    ev = sub.add_parser("events"); ev.add_argument("-n", type=int, default=20)
    for name, sts in (("orders", ORDER_STATUSES), ("leads", LEAD_STATUSES)):
        s = sub.add_parser(name); s.add_argument("--status", choices=sts); s.add_argument("--include-test", action="store_true")
        s.add_argument("--full", action="store_true", help="show full emails"); s.add_argument("-n", type=int, default=50)
        s.add_argument("--json", action="store_true")
    sh = sub.add_parser("show"); sh.add_argument("id")
    ss = sub.add_parser("set-status"); ss.add_argument("id"); ss.add_argument("status"); ss.add_argument("--notes")
    nt = sub.add_parser("note"); nt.add_argument("id"); nt.add_argument("notes")
    ao = sub.add_parser("add-order"); ao.add_argument("--email", required=True); ao.add_argument("--target", required=True)
    ao.add_argument("--plan", required=True); ao.add_argument("--whop-id"); ao.add_argument("--lang", default="es", choices=["es", "pt", "en"])
    ao.add_argument("--notes", default=""); ao.add_argument("--test", action="store_true")
    ib = sub.add_parser("inbox"); ib.add_argument("--include-test", action="store_true"); ib.add_argument("--full", action="store_true")
    dl = sub.add_parser("delete"); dl.add_argument("id"); dl.add_argument("--yes", action="store_true")
    a = p.parse_args(argv)

    def res(i):
        if i.startswith("ord_"): return "orders"
        if i.startswith("lead_"): return "leads"
        sys.exit("id must start with ord_ or lead_")

    if a.cmd == "health":
        print(json.dumps(call("GET", "/health", auth=False), indent=2)); return
    if a.cmd == "stats":
        print(json.dumps(call("GET", "/admin/stats"), indent=2, ensure_ascii=False)); return
    if a.cmd == "services":
        table(call("GET", "/admin/services")["items"], ["id", "name_es", "kind", "price_usd", "whop_plan", "active"]); return
    if a.cmd == "events":
        table(call("GET", f"/admin/events?limit={a.n}")["items"], ["id", "created_at", "type", "entity_id", "detail"]); return
    if a.cmd in ("orders", "leads"):
        q = f"/admin/{a.cmd}?limit={a.n}" + (f"&status={a.status}" if a.status else "") + ("&include_test=1" if a.include_test else "")
        items = call("GET", q)["items"]
        if a.json:
            print(json.dumps(items, indent=2, ensure_ascii=False)); return
        for r in items:
            r["email"] = r["email"] if a.full else mask(r["email"])
            r["test"] = "TEST" if r.get("is_test") else ""
        cols = ["id", "created_at", "status", "plan", "email", "target", "whop_order_id", "test"] if a.cmd == "orders" else ["id", "created_at", "status", "email", "target", "score", "ref", "test"]
        table(items, cols); return
    if a.cmd == "inbox":
        t = "&include_test=1" if a.include_test else ""
        o = call("GET", "/admin/orders?status=new&limit=200" + t)["items"]
        l = call("GET", "/admin/leads?status=new&limit=200" + t)["items"]
        if not o and not l:
            print("NADA NUEVO: 0 pedidos y 0 leads en estado new"); return
        print(f"PEDIDOS NUEVOS: {len(o)} · LEADS NUEVOS: {len(l)}")
        for r in o:
            print(f"- {r['id']} {r['created_at']} plan={r['plan']} email={r['email'] if a.full else mask(r['email'])} target={r['target']} whop={r.get('whop_order_id') or '-'}{' TEST' if r.get('is_test') else ''}")
        for r in l:
            print(f"- {r['id']} {r['created_at']} score={r.get('score')} ref={r.get('ref')} email={r['email'] if a.full else mask(r['email'])} target={r.get('target') or '-'}{' TEST' if r.get('is_test') else ''}")
        return
    if a.cmd == "show":
        print(json.dumps(call("GET", f"/admin/{res(a.id)}/{a.id}")["item"], indent=2, ensure_ascii=False)); return
    if a.cmd == "set-status":
        body = {"status": a.status}
        if a.notes is not None: body["notes"] = a.notes
        it = call("PATCH", f"/admin/{res(a.id)}/{a.id}", body)["item"]; print(f"{it['id']}: {it['status']}"); return
    if a.cmd == "note":
        it = call("PATCH", f"/admin/{res(a.id)}/{a.id}", {"notes": a.notes})["item"]; print(f"{it['id']}: notes updated"); return
    if a.cmd == "add-order":
        r = call("POST", "/admin/orders", {"email": a.email, "target": a.target, "plan": a.plan, "whop_order_id": a.whop_id, "lang": a.lang, "notes": a.notes, "test": a.test})
        print(r["id"]); return
    if a.cmd == "delete":
        if not a.yes: sys.exit("Refusing to delete without --yes")
        print(call("DELETE", f"/admin/{res(a.id)}/{a.id}")["deleted"], "deleted"); return


if __name__ == "__main__":
    main()
