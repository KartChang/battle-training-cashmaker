import { readFileSync } from "node:fs";
import { runMatch, RULES_S3_CURRENT } from "./arena-sim.mjs";
const [fa, fb, s = "1", side = "0", t0 = "900", t1 = "960"] = process.argv.slice(2);
const sd = +side; const seed = (+s * 2654435761) >>> 0;
function load(f, spy) { const src = readFileSync(f, "utf8"); for (const k of ["controller","__P","__Q","__DR"]) delete globalThis[k]; new Function(src)(); const c = globalThis.controller; const w = { hello: h => c.hello(h), tick: o => { const r = c.tick(o) || {}; if (spy && o.tick >= +t0 && o.tick < +t1 && o.tick % 10 === 0) { console.log("t", o.tick, "contacts", o.contacts.map(c => `${c.kind}#${c.id}(${(c.x/65536).toFixed(0)},${(c.y/65536).toFixed(0)})`).join(" ")); for (const u of o.units.filter(u=>u.kind==="missile")) console.log("   mis", u.id, "lock", u.lockTarget, u.lockTicks, "rel", u.reload, "ammo", u.ammo, "ord", JSON.stringify((r.units||[]).find(x=>x.id===u.id))); } return { tick: o.tick, units: r.units ?? [] }; } }; if (c.draft) w.draft = h => c.draft(h); return w; }
const a = load(fa, true), b = load(fb, false);
runMatch(seed, sd === 0 ? a : b, sd === 0 ? b : a, { rules: RULES_S3_CURRENT, maxTicks: +t1 + 1 });
