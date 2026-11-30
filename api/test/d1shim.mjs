// Minimal Cloudflare D1 stand-in over node:sqlite (Node >= 22.13), for offline tests only.
import { DatabaseSync } from "node:sqlite";
import { readFileSync, readdirSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { join, dirname } from "node:path";

const MIG = join(dirname(fileURLToPath(import.meta.url)), "..", "migrations");
export function makeDB() {
  const db = new DatabaseSync(":memory:");
  for (const f of readdirSync(MIG).filter(f => f.endsWith(".sql")).sort()) db.exec(readFileSync(join(MIG, f), "utf8"));
  const norm = sql => sql.replace(/\?(\d+)/g, "?"); // D1 ?N params -> positional (tests bind in order)
  const stmt = (sql, args = []) => {
    // Map ?N to positional args by expanding in placeholder order.
    const order = [...sql.matchAll(/\?(\d+)/g)].map(m => +m[1] - 1);
    const vals = order.length ? order.map(i => args[i]) : args;
    const s = db.prepare(norm(sql));
    return {
      bind: (...a) => stmt(sql, a),
      first: async () => s.get(...vals) ?? null,
      all: async () => ({ results: s.all(...vals) }),
      run: async () => { const r = s.run(...vals); return { meta: { changes: Number(r.changes) } }; },
    };
  };
  return { prepare: sql => stmt(sql), raw: db };
}
