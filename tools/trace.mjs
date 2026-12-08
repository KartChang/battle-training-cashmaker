import { readFileSync } from "node:fs";
import { runMatch, RULES_S3_CURRENT } from "./arena-sim.mjs";
const [fa, fb, s = "1", side = "0"] = process.argv.slice(2);
function load(f, log) { const src = readFileSync(f, "utf8"); delete globalThis.controller; for (const k of ["__P","__Q","__DRAFT","__DR"]) delete globalThis[k]; new Function(src)(); const c = globalThis.controller;
  return { draft: c.draft && (h => c.draft(h)), hello: h => { if (log) console.log("objs", h.objectives.map(o => [o.x/65536|0, o.y/65536|0, o.weight]), "spawn", h.map.spawns); return c.hello(h); }, tick: o => { const r = c.tick(o) || {};
    if (log && o.tick % 150 === 0) console.log(o.tick, JSON.stringify(o.score ?? o.scores ?? ""), o.units.map(u => `${u.kind[0]}${u.kind[1]}:${u.alive ? (u.x/65536|0)+","+(u.y/65536|0)+" hp"+u.hp+" a"+(u.ammo??"") : "X"}`).join(" | "), "| en:", o.contacts.map(c => `${c.kind[0]}${c.kind[1]}@${c.x/65536|0},${c.y/65536|0}`).join(" "));
    return { tick: o.tick, units: r.units ?? [] }; } }; }
const seed = (+s * 2654435761) >>> 0; const sd = +side;
const a = load(fa, true); const b = load(fb, false);
// note: globals clobbered by second load; controllers keep closures
const r = runMatch(seed, sd === 0 ? a : b, sd === 0 ? b : a, { rules: RULES_S3_CURRENT });
console.log("winner", r.final.winner, "me", sd, r.final.reason, "ticks", r.final.tick ?? r.final.ticks, JSON.stringify(r.final.score ?? ""));
