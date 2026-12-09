import { readFileSync } from "node:fs";
import { runMatch, RULES_S3_CURRENT } from "./arena-sim.mjs";
const [fa, opps, n = "15", s0 = "101"] = process.argv.slice(2);
function load(f) { const src = readFileSync(f, "utf8"); return () => { for (const k of ["controller","__P","__Q","__DR"]) delete globalThis[k]; new Function(src)(); const c = globalThis.controller; const w = { hello: h => c.hello(h), tick: o => { const r = c.tick(o) || {}; return { tick: o.tick, units: r.units ?? [] }; } }; if (c.draft) w.draft = h => c.draft(h); return w; }; }
const A = load(fa);
for (const ob of opps.split(",")) { const B = load(ob); const cnt = {};
 for (let s = +s0; s < +s0 + +n; s++) { const seed = (s * 2654435761) >>> 0;
  for (const side of [0, 1]) { const a = A(), b = B(); let fired = 0;
   const r = runMatch(seed, side === 0 ? a : b, side === 0 ? b : a, { rules: RULES_S3_CURRENT });
   if (r.final.winner === side) continue;
   const me = r.final.units.filter(u => u.side === side && u.kind === "missile");
   const ammo = me.reduce((t, u) => t + (u.alive ? u.ammo : 0), 0), alive = me.filter(u => u.alive).length;
   const k = `${r.final.reason} misAlive${alive} ammoLeft${ammo >= 6 ? "6+" : ammo}`; cnt[k] = (cnt[k] || 0) + 1; } }
 console.log(ob, JSON.stringify(cnt)); }
