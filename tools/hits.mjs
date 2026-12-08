import { readFileSync } from "node:fs";
import { decodeReplay, verifyReplay, rulesFor } from "./arena-sim.mjs";
const f = process.argv[2]; const me = process.argv[3] || "cashmaker";
const rep = decodeReplay(readFileSync(f, "utf8"));
const v = verifyReplay(rep, { rules: rulesFor(rep.header.rulesVersion), keepStates: true });
const S = v.states; const mySide = rep.header.bots.findIndex(b => b.name === me);
const out = [];
for (let t = 1; t < S.length; t++) { const a = S[t - 1], b = S[t]; if (!a || !b) continue;
  for (const u of b.units) { const p = a.units.find(x => x.id === u.id); if (p && u.hp < p.hp) {
    // nearest enemy
    let nd = 1e9; for (const e of b.units) if (e.side !== u.side && e.alive) nd = Math.min(nd, Math.hypot(e.x - u.x, e.y - u.y) / 65536);
    out.push(`${t}:${u.side === mySide ? "ME" : "EN"}-${u.kind}${u.id} -${p.hp - u.hp} (hp${u.hp}, moving ${u.speed > 0 ? 1 : 0}, nearestEnemy ${nd.toFixed(0)})`); } } }
console.log(f.split("/").pop(), JSON.stringify(rep.header.drafts), "\n " + out.slice(0, 14).join("\n "));
