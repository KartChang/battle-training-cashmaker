import { Match, RULES_S3_CURRENT } from "./arena-sim.mjs";
import { writeFileSync } from "node:fs";
const [s0, n, out] = process.argv.slice(2); const F = {};
for (let s = +s0; s < +s0 + +n; s++) { const seed = (s * 2654435761) >>> 0; const m = new Match(seed, { rules: RULES_S3_CURRENT }); const h = m.hello(0); const M = h.map, W = M.width, H = M.height;
  const cnt = new Array(10).fill(0), cc = new Array(10).fill(0); let cn = 0;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const t = M.terrain[y * W + x]; cnt[t]++; if (Math.hypot(x - W / 2, y - H / 2) < 20) { cc[t]++; cn++; } }
  const N = W * H; const objs = h.objectives;
  const fogv = Array.isArray(M.fog) ? M.fog.length : (typeof M.fog === "object" ? JSON.stringify(M.fog).slice(0, 40) : M.fog);
  F[s] = { family: M.family, grammar: typeof M.grammar === "string" ? M.grammar : JSON.stringify(M.grammar).slice(0, 30), forest: +(cnt[1] / N).toFixed(3), water: +(cnt[2] / N).toFixed(3), rock: +(cnt[4] / N).toFixed(3), ruin: +(cnt[6] / N).toFixed(3), bld: +(cnt[8] / N).toFixed(3), cForest: +(cc[1] / cn).toFixed(3), cBlock: +((cc[4] + cc[6] + cc[8]) / cn).toFixed(3), nObj: objs.length, wsum: objs.reduce((a, o) => a + o.weight, 0), fog: fogv };
}
writeFileSync(out, JSON.stringify(F)); console.log(JSON.stringify(F[+s0]));
