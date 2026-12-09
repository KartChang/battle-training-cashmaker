import { readFileSync } from "node:fs";
import { runMatch, RULES_S3_CURRENT } from "./arena-sim.mjs";
const [fa, fb, s = "1", side = "0", every = "300"] = process.argv.slice(2);
function load(f) { const src = readFileSync(f, "utf8"); for (const k of ["controller","__P","__Q","__DR"]) delete globalThis[k]; new Function(src)(); const c = globalThis.controller; const w = { hello: h => c.hello(h), tick: o => { const r = c.tick(o) || {}; return { tick: o.tick, units: r.units ?? [] }; } }; if (c.draft) w.draft = h => c.draft(h); return w; }
const sd = +side; const seed = (+s * 2654435761) >>> 0;
const a = load(fa), b = load(fb); let first = true;
const r = runMatch(seed, sd === 0 ? a : b, sd === 0 ? b : a, { rules: RULES_S3_CURRENT, onTick: (st, ev) => {
  if (first) { first = false; console.log("objs", st.objectives.map(o => `(${(o.x/65536).toFixed(0)},${(o.y/65536).toFixed(0)}) w${o.weight}`).join(" ")); }
  for (const e of ev || []) if (e.type === "fire" || e.type === "destroyed" ) { const u = st.units.find(x => x.id === e.unit || x.id === e.id); if (u && u.side === sd) console.log(" ev", st.tick, JSON.stringify(e).slice(0, 120)); }
  if (st.tick % +every === 0) { const f = u => `${u.side === sd ? "ME" : "en"}:${u.kind}(${(u.x/65536).toFixed(0)},${(u.y/65536).toFixed(0)})${u.alive ? "" : "X"}`;
    console.log(`t${st.tick} sc ${st.score[sd]}-${st.score[1-sd]} ` + st.units.map(f).join(" ")); } } });
console.log(r.final.winner, r.final.reason);
