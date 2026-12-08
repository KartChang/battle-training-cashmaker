import { readFileSync } from "node:fs";
import { runMatch, RULES_S3_CURRENT, rulesFor, urbanFamilyFor } from "./arena-sim.mjs";
const [fa, fb, n = "10", start = "1"] = process.argv.slice(2);
const rules = RULES_S3_CURRENT;
function load(f) { const src = readFileSync(f, "utf8"); return () => { delete globalThis.controller; delete globalThis.__P; delete globalThis.__Q; delete globalThis.__DRAFT; delete globalThis.__DR; new Function(src)(); const c = globalThis.controller; const w = { hello: h => c.hello(h), tick: o => { const r = c.tick(o) || {}; return { tick: o.tick, units: r.units ?? [] }; } }; if (c.draft) w.draft = h => c.draft(h); return w; }; }
const A = load(fa), B = load(fb);
let w = 0, l = 0, d = 0, sw = 0, sl = 0, sd = 0; const reasons = {};
for (let s = +start; s < +start + +n; s++) {
  const seed = (s * 2654435761) >>> 0; let pts = 0;
  for (const side of [0, 1]) {
    const a = A(), b = B();
    const r = runMatch(seed, side === 0 ? a : b, side === 0 ? b : a, { rules, names: side === 0 ? ["A", "B"] : ["B", "A"] });
    const won = r.final.winner === side, lost = r.final.winner === 1 - side;
    if (won) { w++; pts += 1; } else if (lost) l++; else { d++; pts += 0.5; }
    const k = (won ? "W:" : lost ? "L:" : "D:") + r.final.reason; reasons[k] = (reasons[k] || 0) + 1;
  }
  if (pts > 1) sw++; else if (pts < 1) sl++; else sd++;
}
console.log(`${fa} vs ${fb}: games W-L-D ${w}-${l}-${d} (${(100 * (w + d / 2) / (w + l + d)).toFixed(1)}%)  sets ${sw}-${sl}-${sd}`, JSON.stringify(reasons));
