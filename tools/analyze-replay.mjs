import { readFileSync } from "node:fs";
import { decodeReplay, verifyReplay, rulesFor } from "./arena-sim.mjs";
const f = process.argv[2]; const me = process.argv[3] || "cashmaker";
const rep = decodeReplay(readFileSync(f, "utf8"));
const v = verifyReplay(rep, { rules: rulesFor(rep.header.rulesVersion), keepStates: true });
console.log("verify", v.ok, Object.keys(v));
const states = v.states || [];
const mySide = rep.header.bots.findIndex(b => b.name === me);
console.log("drafts", JSON.stringify(rep.header.drafts), "me side", mySide);
for (let t = 0; t < states.length; t += 300) {
  const s = states[t]; if (!s) continue;
  const us = s.units.map(u => `${u.side === mySide ? "M" : "E"}${u.kind[0]}${u.alive ? "" : "x"}(${(u.x / 65536) | 0},${(u.y / 65536) | 0},${u.hp})`).join(" ");
  console.log(t, "score", JSON.stringify(s.score), "obj", JSON.stringify((s.objectives || []).map(o => [((o.x / 65536) | 0), ((o.y / 65536) | 0), o.weight, o.owner, o.state])), us);
}
