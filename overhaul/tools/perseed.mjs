import { readFileSync, writeFileSync } from "node:fs";
import { runMatch, RULES_S3_CURRENT } from "./arena-sim.mjs";
const [fa, ob, n, s0, out] = process.argv.slice(2);
function load(f) { const src = readFileSync(f, "utf8"); return () => { for (const k of ["controller","__P","__Q","__DR","__HD","__MODE"]) delete globalThis[k]; new Function(src)(); const c = globalThis.controller; const w = { hello: h => c.hello(h), tick: o => { const r = c.tick(o) || {}; return { tick: o.tick, units: r.units ?? [] }; } }; if (c.draft) w.draft = h => c.draft(h); return w; }; }
const A = load(fa), B = load(ob); const res = {};
for (let s = +s0; s < +s0 + +n; s++) { const seed = (s * 2654435761) >>> 0; let p = 0;
  for (const side of [0, 1]) { const a = A(), b = B(); const r = runMatch(seed, side === 0 ? a : b, side === 0 ? b : a, { rules: RULES_S3_CURRENT });
    p += r.final.winner === side ? 1 : r.final.winner === 1 - side ? 0 : 0.5; }
  res[s] = p; }
writeFileSync(out, JSON.stringify(res));
