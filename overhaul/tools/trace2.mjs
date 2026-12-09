import { readFileSync } from "node:fs";
import { runMatch, RULES_S3_CURRENT } from "./arena-sim.mjs";
const [fa, fb, s0 = "1", n = "3"] = process.argv.slice(2);
function load(f) { const src = readFileSync(f, "utf8"); return () => { for (const k of ["controller","__P","__Q","__DRAFT","__DR"]) delete globalThis[k]; new Function(src)(); const c = globalThis.controller; const w = { hello: h => c.hello(h), tick: o => { const r = c.tick(o) || {}; return { tick: o.tick, units: r.units ?? [] }; } }; if (c.draft) w.draft = h => c.draft(h); return w; }; }
const A = load(fa), B = load(fb);
for (let s = +s0; s < +s0 + +n; s++) { const seed = (s * 2654435761) >>> 0;
 for (const side of [0, 1]) {
  const a = A(), b = B(); const lines = [];
  const r = runMatch(seed, side === 0 ? a : b, side === 0 ? b : a, { rules: RULES_S3_CURRENT, onTick: (st) => {
    if (st.tick % 300 === 0) { const me = st.units.filter(u => u.side === side), en = st.units.filter(u => u.side !== side);
      const f = us => us.map(u => u.alive ? `${u.kind[0]}${u.kind==="drone"?"r":""}${Math.round(u.hp)}${u.ammo>=0?"a"+u.ammo:""}` : "x").join(",");
      lines.push(`t${st.tick} sc ${st.score[side]}-${st.score[1-side]} me[${f(me)}] en[${f(en)}]`); } } });
  const won = r.final.winner === side ? "W" : r.final.winner === 1 - side ? "L" : "D";
  console.log(`seed ${s} side ${side}: ${won} ${r.final.reason} t${r.final.tick} score ${r.final.score[side]}-${r.final.score[1-side]}`);
  if (won !== "W") console.log("  " + lines.join("\n  "));
 }}
