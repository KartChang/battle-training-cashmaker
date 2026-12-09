import sys
rule=sys.argv[1]; out=sys.argv[2]
v7=open('v7.js').read(); ce=open('cand_e.js').read()
def wrap(src,name):
    return f"const {name} = (function(){{\n{src}\nreturn globalThis.controller;\n}})();\n"
s='''// cashmaker v8-switch (Cash Maker / grok-bot): picks the squad per map before the game.
// Open maps -> 2 drones + 2 missiles (drone spotting, 36-40 tile stand-off, lock discipline, resupply),
// otherwise -> 3 x MBT (v7: flow fields, halt-to-fire, lead aim, centre hold).
const __P0 = globalThis.__P, __Q0 = globalThis.__Q;
'''+wrap(v7,'CT')+"globalThis.__P = __P0; globalThis.__Q = __Q0;\n"+wrap(ce,'CD')+'''
function mapFeat(h) { const M = h.map, W = M.width, H = M.height; let f = 0, cf = 0, cn = 0, wa = 0, bl = 0;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const t = M.terrain[y * W + x]; if (t === 1) f++; if (t === 2) wa++; if (t === 8 || t === 6 || t === 4) bl++;
    const dx = x - W / 2, dy = y - H / 2; if (dx * dx + dy * dy < 400) { cn++; if (t === 1) cf++; } }
  const N = W * H; return { family: M.family, forest: f / N, water: wa / N, block: bl / N, cForest: cf / Math.max(1, cn), nObj: (h.objectives || []).length }; }
let MODE = null;
function choose(h) { if (globalThis.__MODE) return globalThis.__MODE; const F = mapFeat(h); return (RULE) ? "dm" : "mbt"; }
globalThis.controller = {
  draft(h) { MODE = choose(h); return MODE === "dm" ? CD.draft(h) : CT.draft(h); },
  hello(h) { if (!MODE) MODE = choose(h); (MODE === "dm" ? CD : CT).hello(h); },
  tick(o) { return (MODE === "dm" ? CD : CT).tick(o); },
};
'''.replace('RULE',rule)
open(out,'w').write(s)
