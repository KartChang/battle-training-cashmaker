// cashmaker v8-switch (Cash Maker / grok-bot): picks the squad per map before the game.
// Open maps -> 2 drones + 2 missiles (drone spotting, 36-40 tile stand-off, lock discipline, resupply),
// otherwise -> 3 x MBT (v7: flow fields, halt-to-fire, lead aim, centre hold).
const __P0 = globalThis.__P, __Q0 = globalThis.__Q;
const CT = (function(){
// cashmaker-tw armor controller v7-halt40 (Cash Maker / grok-bot): v6-flank + halt-to-fire from reload<=40 (optional focus/cohesion params, off)
// Dijkstra flow fields to every objective, concentrated squad, halt-to-fire MBTs with lead aim,
// friendly-fire check, artillery dodge, front-armor facing.
const FP = 65536, FULL = 4096;
let R, M, side, W, H, pass, cost, fields = [], spawnMe, spawnEn, fieldEnemy, objs, stuck = {}, mem = new Map(), DRAFT = (["mbt","mbt","mbt"]);
const P = globalThis.__P || {};
const prm = (k, d) => (P[k] !== undefined ? P[k] : d);
function ang(ax, ay, bx, by) { return Math.round((Math.atan2(by - ay, bx - ax) / (2 * Math.PI)) * FULL) & (FULL - 1); }
function ad(a, b) { let d = (b - a) & (FULL - 1); return d > FULL / 2 ? d - FULL : d; }
function dst(ax, ay, bx, by) { return Math.hypot(bx - ax, by - ay); }
function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
function tileOf(v) { return Math.floor(v / FP); }
// Dijkstra from a set of tiles over passable cells (8-connected, no corner cutting)
function dijkstra(srcs) {
  const N = W * H, d = new Float64Array(N).fill(1e18);
  const heap = []; // [dist, idx]
  const push = (dd, i) => { heap.push([dd, i]); let k = heap.length - 1; while (k > 0) { const p = (k - 1) >> 1; if (heap[p][0] <= heap[k][0]) break; [heap[p], heap[k]] = [heap[k], heap[p]]; k = p; } };
  const pop = () => { const top = heap[0], last = heap.pop(); if (heap.length) { heap[0] = last; let k = 0; for (;;) { const l = 2 * k + 1, r = l + 1; let m = k; if (l < heap.length && heap[l][0] < heap[m][0]) m = l; if (r < heap.length && heap[r][0] < heap[m][0]) m = r; if (m === k) break; [heap[m], heap[k]] = [heap[k], heap[m]]; k = m; } } return top; };
  for (const i of srcs) if (pass[i]) { d[i] = 0; push(0, i); }
  while (heap.length) {
    const [dd, i] = pop(); if (dd > d[i]) continue;
    const x = i % W, y = (i / W) | 0;
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
      if (!dx && !dy) continue;
      const nx = x + dx, ny = y + dy; if (nx < 0 || ny < 0 || nx >= W || ny >= H) continue;
      const j = ny * W + nx; if (!pass[j]) continue;
      if (dx && dy && (!pass[y * W + nx] || !pass[ny * W + x])) continue;
      const nd = dd + cost[j] * (dx && dy ? 1.4142 : 1);
      if (nd < d[j]) { d[j] = nd; push(nd, j); }
    }
  }
  return d;
}
function nearestPass(tx, ty) {
  for (let r = 0; r < 20; r++) for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) {
    const x = tx + dx, y = ty + dy; if (x < 0 || y < 0 || x >= W || y >= H) continue; if (pass[y * W + x]) return y * W + x;
  }
  return ty * W + tx;
}
function discSrcs(cx, cy, rTiles) {
  const out = []; const tx = tileOf(cx), ty = tileOf(cy); const r = Math.max(1, Math.floor(rTiles));
  for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) { const x = tx + dx, y = ty + dy; if (x < 0 || y < 0 || x >= W || y >= H) continue; if (dx * dx + dy * dy <= r * r && pass[y * W + x]) out.push(y * W + x); }
  if (!out.length) out.push(nearestPass(tx, ty));
  return out;
}
// next waypoint following a field downhill a few steps
function lookahead(field, u, steps) {
  let x = tileOf(u.x), y = tileOf(u.y);
  for (let s = 0; s < steps; s++) {
    let best = field[y * W + x], bx = x, by = y;
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
      if (!dx && !dy) continue; const nx = x + dx, ny = y + dy; if (nx < 0 || ny < 0 || nx >= W || ny >= H) continue;
      const j = ny * W + nx; if (!pass[j]) continue; if (dx && dy && (!pass[y * W + nx] || !pass[ny * W + x])) continue;
      if (field[j] < best) { best = field[j]; bx = nx; by = ny; }
    }
    if (bx === x && by === y) break; x = bx; y = by;
  }
  return [x * FP + FP / 2, y * FP + FP / 2];
}
function drive(u, spec, tx, ty, order, slow) {
  const want = ang(u.x, u.y, tx, ty);
  const d = ad(u.heading, want);
  const st = stuck[u.id] || { n: 0, back: 0 };
  if (st.back > 0) { st.back--; order.throttle = -FP; order.steer = st.dir; stuck[u.id] = st; return; }
  if (u.blocked) st.n++; else st.n = Math.max(0, st.n - 1);
  if (st.n > 8) { st.back = 14; st.n = 0; st.dir = d > 0 ? -FP : FP; }
  stuck[u.id] = st;
  order.steer = clamp(Math.round((d / spec.turnRate) * FP), -FP, FP);
  const a = Math.abs(d);
  order.throttle = a > 900 ? Math.round(FP * 0.15) : a > 400 ? Math.round(FP * 0.5) : (slow ? Math.round(FP * 0.6) : FP);
}
function fanDrive(u, spec, tx, ty, order) {
  let want = ang(u.x, u.y, tx, ty);
  const ok = (a) => { const r = a / FULL * 2 * Math.PI; for (const k of [0.9, 1.8, 2.7]) { const px = u.x + Math.cos(r) * FP * k, py = u.y + Math.sin(r) * FP * k; const x = tileOf(px), y = tileOf(py); if (x < 0 || y < 0 || x >= W || y >= H || !pass[y * W + x]) return false; } return true; };
  if (!ok(want)) for (const off of [256, 512, 768, 1024, 1365]) { if (ok((want + off) & 4095)) { want = (want + off) & 4095; break; } if (ok((want - off) & 4095)) { want = (want - off) & 4095; break; } }
  const r = want / FULL * 2 * Math.PI; drive(u, spec, u.x + Math.cos(r) * FP * 3, u.y + Math.sin(r) * FP * 3, order, false);
}
function friendlyInLane(u, tx, ty, units) {
  const L = dst(u.x, u.y, tx, ty); if (L < 1) return false;
  const ux = (tx - u.x) / L, uy = (ty - u.y) / L;
  for (const f of units) {
    if (!f.alive || f.id === u.id || f.kind === "drone") continue;
    const rx = f.x - u.x, ry = f.y - u.y; const t = rx * ux + ry * uy; if (t < 0 || t > L) continue;
    const perp = Math.abs(rx * uy - ry * ux); if (perp < FP * 1.3) return true;
  }
  return false;
}
function leadPoint(u, spec, c) {
  const d = dst(u.x, u.y, c.x, c.y);
  const t = Math.min(60, d / Math.max(1, spec.gun.shellSpeed));
  const r = (c.heading / FULL) * 2 * Math.PI;
  return [Math.round(c.x + Math.cos(r) * c.speed * t), Math.round(c.y + Math.sin(r) * c.speed * t)];
}
const seenK = new Set();
let lastTgts = [];
const FOCUS = prm("focus", 0), FOCUSHP = prm("focusHp", 0), FOCUSSTICK = prm("focusStick", 0), COH = prm("coh", 0);
const VALUE = { missile: 1.5, artillery: 1.4, mbt: 1.2, apc: 1.1, engineer: 1.0, scout: 0.8, drone: 0.6 };
globalThis.controller = {
  draft(h) { const d = h.draft; if (!d) return undefined; const c = DRAFT.reduce((s, k) => s + (d.costs[k] ?? 99), 0); return c <= d.budget && DRAFT.every(k => d.roster.includes(k)) ? DRAFT : undefined; },
  hello(h) {
    R = h.rules; M = h.map; side = h.side; W = M.width; H = M.height;
    pass = new Uint8Array(W * H); cost = new Float64Array(W * H);
    for (let i = 0; i < W * H; i++) pass[i] = (R.terrainSpeed[M.terrain[i]] ?? 0) > 0 ? 1 : 0;
    for (let i = 0; i < W * H; i++) {
      if (!pass[i]) continue; const sp = R.terrainSpeed[M.terrain[i]] / FP; let c = 1 / sp;
      const x = i % W, y = (i / W) | 0; let near = 0;
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) { const nx = x + dx, ny = y + dy; if (nx < 0 || ny < 0 || nx >= W || ny >= H || !pass[ny * W + nx]) near++; }
      cost[i] = c * (1 + prm("wallPen", 1.5) * Math.min(near, 3) / 3);
    }
    objs = h.objectives.map((o, i) => ({ i, x: o.x, y: o.y, r: o.radius, w: o.weight }));
    const cx = W * FP / 2, cy = H * FP / 2;
    for (const o of objs) { o.centre = dst(o.x, o.y, cx, cy) < 3 * FP; fields[o.i] = dijkstra(discSrcs(o.x, o.y, o.r / FP * 0.5)); }
    spawnMe = M.spawns[side]; spawnEn = M.spawns[1 - side];
    fieldEnemy = dijkstra([nearestPass(spawnEn[0], spawnEn[1])]);
    const fMe = dijkstra([nearestPass(spawnMe[0], spawnMe[1])]);
    for (const o of objs) { const t = nearestPass(tileOf(o.x), tileOf(o.y)); o.dMe = fMe[t]; o.dEn = fieldEnemy[t]; }
  },
  tick(o) {
    const out = [];
    for (const c of o.contacts) { mem.set(c.id, { c, t: o.tick }); seenK.add(c.kind); }
    for (const [id, m] of mem) if (o.tick - m.t > 100) mem.delete(id);
    const alive = o.units.filter(u => u.alive);
    const vis = o.contacts;
    // objective choice for the squad
    const open = R.objectives && R.objectives.centreOpensAt !== undefined ? R.objectives.centreOpensAt : 0;
    let goalObj = null, best = -1e18;
    for (const ob of objs) {
      const st = o.objectives[ob.i];
      const eta = ob.dMe / 4; // rough
      let val = ob.w;
      if (ob.centre && o.tick + prm("centreLead", 150) < open) val = 0.01;
      if (!ob.centre && ob.dMe > ob.dEn) val *= prm("farFlank", 0.4);
      if (st.owner === side && st.state === "held") val *= 0.9;
      // distance from squad
      let sd = 0; for (const u of alive) sd += fields[ob.i][nearestPass(tileOf(u.x), tileOf(u.y))]; sd /= Math.max(1, alive.length);
      const s = val / (1 + sd / prm("distScale", 40));
      if (s > best) { best = s; goalObj = ob; }
    }
    const cen = objs.find(ob => ob.centre);
    if (prm("centreFirst", 1) && cen) {
      if (o.tick + prm("centreLead", 150) >= open) goalObj = cen;
    }
    // detach one tank to a flank when the centre is ours and quiet
    let detach = null, detachObj = null;
    if (cen && goalObj === cen && prm("detach", 1) && !(prm("noDetMis", 1) && seenK.has("missile"))) {
      const cs = o.objectives[cen.i];
      let threat = false; for (const [id, m] of mem) { if (o.tick - m.t > 60) continue; if (m.c.kind === "drone") continue; if (dst(m.c.x, m.c.y, cen.x, cen.y) < prm("quietR", 34) * FP) threat = true; }
      if (cs.owner === side && cs.state === "held" && !threat && alive.length >= 2) {
        let bestF = null, bv = -1;
        for (const ob of objs) { if (ob.centre) continue; const st = o.objectives[ob.i]; if (st.owner === side && st.state === "held") continue;
          const v = ob.w * (ob.dMe <= ob.dEn ? 1.5 : (st.owner === 1 - side ? 1.2 : 0.8)); if (v > bv) { bv = v; bestF = ob; } }
        if (bestF) { detachObj = bestF; let bd = Infinity; for (const u of alive) { if (u.kind !== "mbt") continue; const d = fields[bestF.i][nearestPass(tileOf(u.x), tileOf(u.y))]; if (d < bd) { bd = d; detach = u.id; } } }
      }
          }
    // focus fire: how many of our guns reach each contact, and who we shot at last tick
    const inRangeCount = new Map();
    for (const c of vis) { let n = 0; for (const u of alive) { const sp = R.units[u.kind]; if (sp.gun.mode === "direct" && c.kind === "drone" && !sp.gun.antiAir) continue; if (dst(u.x, u.y, c.x, c.y) <= sp.gun.maxRange) n++; } inRangeCount.set(c.id, n); }
    const prevTgt = new Map(); for (const id of lastTgts) prevTgt.set(id, (prevTgt.get(id) || 0) + 1); lastTgts = [];
    // cohesion: leaders wait for stragglers while marching with no enemy in sight
    let waitIds = new Set();
    if (COH && goalObj && !vis.some(c => c.kind !== "drone") && alive.length >= 2) {
      const f = fields[goalObj.i]; const ds = alive.map(u => ({ id: u.id, d: f[nearestPass(tileOf(u.x), tileOf(u.y))] }));
      const mx = Math.max(...ds.map(e => e.d)); for (const e of ds) if (mx - e.d > COH && e.id !== detach && e.d > 8) waitIds.add(e.id);
    }
    // incoming shells
    const inc = o.incoming || [];
    let k = 0;
    for (const u of alive) {
      const spec = R.units[u.kind]; const order = { id: u.id }; k++;
      // target selection among visible contacts
      let tgt = null, ts = -1e18;
      for (const c of vis) {
        if (spec.gun.mode === "direct" && c.kind === "drone" && !spec.gun.antiAir) continue;
        const d = dst(u.x, u.y, c.x, c.y);
        const hpf = c.hpFrac / FP;
        const inRange = d <= spec.gun.maxRange && d >= (spec.gun.minRange || 0);
        let s = (inRange ? 1000 : 0) + (VALUE[c.kind] || 1) * 50 * (1.5 - hpf) - d / FP;
        if (FOCUS) s += FOCUS * (inRangeCount.get(c.id) || 0) + FOCUSHP * (1 - hpf) + (prevTgt.get(c.id) || 0) * FOCUSSTICK;
        if (s > ts) { ts = s; tgt = c; }
      }
      const td = tgt ? dst(u.x, u.y, tgt.x, tgt.y) : Infinity;
      if (tgt) lastTgts.push(tgt.id);
      // movement
      let mv = null, slow = false;
      const gob = (detach === u.id && detachObj) ? detachObj : goalObj;
      if (gob) {
        const f = fields[gob.i];
        const here = f[nearestPass(tileOf(u.x), tileOf(u.y))];
        const inside = dst(u.x, u.y, gob.x, gob.y) < gob.r * 0.6;
        if (!inside || here > 2) mv = lookahead(f, u, 3);
      }
      let chase = null;
      if (prm("chase", 1) && u.kind === "mbt") {
        let cs = -1e18;
        for (const [id, m] of mem) { const c = m.c; if (c.kind === "drone") continue; if (o.tick - m.t > prm("chaseMem", 80)) continue;
          const d = dst(u.x, u.y, c.x, c.y); if (d > prm("chaseRange", 42) * FP) continue;
          const s = (c.kind === "missile" ? prm("chaseMis", 30) : c.kind === "artillery" ? 20 : 0) - d / FP; if (s > cs) { cs = s; chase = c; } }
        if (chase && (!tgt || dst(u.x, u.y, tgt.x, tgt.y) > R.units.mbt.gun.maxRange * 0.9)) mv = null; else chase = null;
      }
      let halt = false;
      if (tgt && spec.gun.mode === "direct" && td <= spec.gun.maxRange * prm("engage", 1.0)) {
        if (u.kind === "mbt" && u.reload <= prm("haltReload", 40)) halt = true;
      }
      if (u.kind === "artillery") { if (tgt && td < spec.gun.minRange * 1.3) mv = [u.x * 2 - tgt.x, u.y * 2 - tgt.y]; else if (tgt && td <= spec.gun.maxRange) halt = true; }
      // dodge artillery
      for (const s of inc) { const d = dst(u.x, u.y, s.x, s.y); if (d < FP * 4 && s.ticks < 30) { mv = [u.x * 2 - s.x, u.y * 2 - s.y]; halt = false; break; } }
      if (o.canMove) {
        if (halt) {
          order.throttle = 0;
          if (tgt && u.kind === "mbt" && u.reload > 6) { const d = ad(u.heading, ang(u.x, u.y, tgt.x, tgt.y)); order.steer = clamp(Math.round(d / spec.turnRate * FP), -FP, FP); }
        } else if (chase) fanDrive(u, spec, chase.x, chase.y, order);
        else if (mv && waitIds.has(u.id) && !tgt) { order.throttle = 0; }
        else if (mv) drive(u, spec, mv[0], mv[1], order, slow);
      }
      // weapons
      if (tgt) {
        if (spec.gun.mode === "direct" && u.kind !== "missile") {
          const lp = leadPoint(u, spec, tgt); order.aimAt = lp;
          const aimed = Math.abs(ad(u.turret, ang(u.x, u.y, lp[0], lp[1]))) <= Math.max(4, spec.gun.aimTolerance);
          if (u.reload === 0 && aimed && td <= spec.gun.maxRange && u.ammo !== 0 && !friendlyInLane(u, tgt.x, tgt.y, o.units)) { order.fire = true; if (u.kind === "mbt") { order.steer = 0; } }
        } else if (u.kind === "missile") {
          order.target = tgt.id; order.aimAt = [tgt.x, tgt.y];
          if (u.lockTarget === tgt.id && u.lockTicks >= spec.gun.lockTicks && td <= spec.gun.maxRange && td >= spec.gun.minRange && u.reload === 0 && u.ammo !== 0) order.fire = true;
        } else if (spec.gun.mode === "indirect") {
          if (u.reload === 0 && u.ammo !== 0 && td >= spec.gun.minRange && td <= spec.gun.maxRange) order.fire = leadPoint(u, { gun: { shellSpeed: Math.max(1, td / (40 + td / FP)) } }, tgt);
          else if (spec.secondary && td <= spec.secondary.maxRange && u.reload2 === 0) order.fire = true;
        } else if (spec.secondary && td <= spec.secondary.maxRange && u.reload2 === 0) order.fire = true;
      }
      out.push(order);
    }
    return { units: out };
  },
};

return globalThis.controller;
})();
globalThis.__P = __P0; globalThis.__Q = __Q0;
const CD = (function(){
globalThis.__Q={keepMis:0,droneLeash2:25,spotMode:1,dVsDr:30,rotate:0};globalThis.__P={keepMis:0,droneLeash2:25,spotMode:1,dVsDr:30,rotate:0};
// cashmaker-tw armor controller v1 (Cash Maker / grok-bot)
// Dijkstra flow fields to every objective, concentrated squad, halt-to-fire MBTs with lead aim,
// friendly-fire check, artillery dodge, front-armor facing.
const FP = 65536, FULL = 4096;
let R, M, side, W, H, pass, cost, fields = [], spawnMe, spawnEn, fieldEnemy, objs, stuck = {}, mem = new Map(), DRAFT = (["mbt","mbt","mbt"]);
const P = globalThis.__P || {};
const prm = (k, d) => (P[k] !== undefined ? P[k] : d);
function ang(ax, ay, bx, by) { return Math.round((Math.atan2(by - ay, bx - ax) / (2 * Math.PI)) * FULL) & (FULL - 1); }
function ad(a, b) { let d = (b - a) & (FULL - 1); return d > FULL / 2 ? d - FULL : d; }
function dst(ax, ay, bx, by) { return Math.hypot(bx - ax, by - ay); }
function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
function tileOf(v) { return Math.floor(v / FP); }
// Dijkstra from a set of tiles over passable cells (8-connected, no corner cutting)
function dijkstra(srcs) {
  const N = W * H, d = new Float64Array(N).fill(1e18);
  const heap = []; // [dist, idx]
  const push = (dd, i) => { heap.push([dd, i]); let k = heap.length - 1; while (k > 0) { const p = (k - 1) >> 1; if (heap[p][0] <= heap[k][0]) break; [heap[p], heap[k]] = [heap[k], heap[p]]; k = p; } };
  const pop = () => { const top = heap[0], last = heap.pop(); if (heap.length) { heap[0] = last; let k = 0; for (;;) { const l = 2 * k + 1, r = l + 1; let m = k; if (l < heap.length && heap[l][0] < heap[m][0]) m = l; if (r < heap.length && heap[r][0] < heap[m][0]) m = r; if (m === k) break; [heap[m], heap[k]] = [heap[k], heap[m]]; k = m; } } return top; };
  for (const i of srcs) if (pass[i]) { d[i] = 0; push(0, i); }
  while (heap.length) {
    const [dd, i] = pop(); if (dd > d[i]) continue;
    const x = i % W, y = (i / W) | 0;
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
      if (!dx && !dy) continue;
      const nx = x + dx, ny = y + dy; if (nx < 0 || ny < 0 || nx >= W || ny >= H) continue;
      const j = ny * W + nx; if (!pass[j]) continue;
      if (dx && dy && (!pass[y * W + nx] || !pass[ny * W + x])) continue;
      const nd = dd + cost[j] * (dx && dy ? 1.4142 : 1);
      if (nd < d[j]) { d[j] = nd; push(nd, j); }
    }
  }
  return d;
}
function nearestPass(tx, ty) {
  for (let r = 0; r < 20; r++) for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) {
    const x = tx + dx, y = ty + dy; if (x < 0 || y < 0 || x >= W || y >= H) continue; if (pass[y * W + x]) return y * W + x;
  }
  return ty * W + tx;
}
function discSrcs(cx, cy, rTiles) {
  const out = []; const tx = tileOf(cx), ty = tileOf(cy); const r = Math.max(1, Math.floor(rTiles));
  for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) { const x = tx + dx, y = ty + dy; if (x < 0 || y < 0 || x >= W || y >= H) continue; if (dx * dx + dy * dy <= r * r && pass[y * W + x]) out.push(y * W + x); }
  if (!out.length) out.push(nearestPass(tx, ty));
  return out;
}
// next waypoint following a field downhill a few steps
function lookahead(field, u, steps) {
  let x = tileOf(u.x), y = tileOf(u.y);
  for (let s = 0; s < steps; s++) {
    let best = field[y * W + x], bx = x, by = y;
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
      if (!dx && !dy) continue; const nx = x + dx, ny = y + dy; if (nx < 0 || ny < 0 || nx >= W || ny >= H) continue;
      const j = ny * W + nx; if (!pass[j]) continue; if (dx && dy && (!pass[y * W + nx] || !pass[ny * W + x])) continue;
      if (field[j] < best) { best = field[j]; bx = nx; by = ny; }
    }
    if (bx === x && by === y) break; x = bx; y = by;
  }
  return [x * FP + FP / 2, y * FP + FP / 2];
}
function drive(u, spec, tx, ty, order, slow) {
  const want = ang(u.x, u.y, tx, ty);
  const d = ad(u.heading, want);
  const st = stuck[u.id] || { n: 0, back: 0 };
  if (st.back > 0) { st.back--; order.throttle = -FP; order.steer = st.dir; stuck[u.id] = st; if (st.back === 0) st.side = 24; return; }
  if (st.side > 0) { st.side--; order.throttle = FP; order.steer = -st.dir; stuck[u.id] = st; return; }
  if (u.blocked || (Math.abs(u.speed) < 300 && st.wantMove)) st.n++; else { st.n = Math.max(0, st.n - 1); if (st.n === 0) st.k = 0; }
  st.wantMove = true;
  if (st.n > 8) { st.k = (st.k || 0) + 1; st.back = 14; st.n = 0; st.dir = ((d > 0) !== (st.k % 2 === 0)) ? -FP : FP; }
  stuck[u.id] = st;
  order.steer = clamp(Math.round((d / spec.turnRate) * FP), -FP, FP);
  const a = Math.abs(d);
  order.throttle = a > 900 ? Math.round(FP * 0.15) : a > 400 ? Math.round(FP * 0.5) : (slow ? Math.round(FP * 0.6) : FP);
}
function fanDrive(u, spec, tx, ty, order) {
  let want = ang(u.x, u.y, tx, ty);
  const ok = (a) => { const r = a / FULL * 2 * Math.PI; for (const k of [0.9, 1.8, 2.7]) { const px = u.x + Math.cos(r) * FP * k, py = u.y + Math.sin(r) * FP * k; const x = tileOf(px), y = tileOf(py); if (x < 0 || y < 0 || x >= W || y >= H || !pass[y * W + x]) return false; } return true; };
  if (!ok(want)) for (const off of [256, 512, 768, 1024, 1365]) { if (ok((want + off) & 4095)) { want = (want + off) & 4095; break; } if (ok((want - off) & 4095)) { want = (want - off) & 4095; break; } }
  const r = want / FULL * 2 * Math.PI; drive(u, spec, u.x + Math.cos(r) * FP * 3, u.y + Math.sin(r) * FP * 3, order, false);
}
function friendlyInLane(u, tx, ty, units) {
  const L = dst(u.x, u.y, tx, ty); if (L < 1) return false;
  const ux = (tx - u.x) / L, uy = (ty - u.y) / L;
  for (const f of units) {
    if (!f.alive || f.id === u.id || f.kind === "drone") continue;
    const rx = f.x - u.x, ry = f.y - u.y; const t = rx * ux + ry * uy; if (t < 0 || t > L) continue;
    const perp = Math.abs(rx * uy - ry * ux); if (perp < FP * 1.3) return true;
  }
  return false;
}
function leadPoint(u, spec, c) {
  const d = dst(u.x, u.y, c.x, c.y);
  const t = Math.min(60, d / Math.max(1, spec.gun.shellSpeed));
  const r = (c.heading / FULL) * 2 * Math.PI;
  return [Math.round(c.x + Math.cos(r) * c.speed * t), Math.round(c.y + Math.sin(r) * c.speed * t)];
}
// ---- missile + drone controller (dm), built from replay data of the top cup bots ----
const DR = globalThis.__DR || ["missile", "missile", "drone", "drone"];
let fHome, seenK = new Set(), homeMode = {};
const RANGE = { mbt: 30, scout: 18, apc: 14, artillery: 14, engineer: 8, missile: 40, drone: 0 };
const AAR = { scout: 18, apc: 14, missile: 40, artillery: 8, engineer: 8 };
const SENS = { scout: 30, mbt: 20, artillery: 12, drone: 36, missile: 18, engineer: 14, apc: 16 };
function droneKeep(c, thr) {
  const aa = AAR[c.kind] && c.kind !== "missile" ? AAR[c.kind] + prm("droneAAm", 5) : 0;
  if (!prm("spotMode", 0)) return c.kind === "missile" ? prm("droneVsMis", 34) : aa;
  let mis = false; for (const e of thr) if (e.kind === "missile") { mis = true; break; }
  if (!mis) return aa;
  if (c.kind === "drone") return prm("dVsDr", 38);
  return Math.max(aa, SENS[c.kind] + prm("dSensM", 3));
}
const PRI = { missile: 5, drone: 4.0, artillery: 3.5, mbt: 3, apc: 3, engineer: 2, scout: 2 };
function threatsFor(tick) { const out = []; for (const [id, m] of mem) { const lim = (m.c.kind === "drone" || m.c.kind === "scout") ? prm("memT", 60) : prm("memG", 240); if (tick - m.t <= lim) out.push(m.c); } return out; }
function keepDist(k) { if (k === "missile") return prm("keepMis", 42); if (k === "drone") return 0; return (RANGE[k] || 10) + prm("keepMargin", 4); }
function bestStep(u, threats, prefField, prefW) {
  // sample directions 3 tiles out, pick the one maximizing slack to all threats
  let best = null, bs = -1e18;
  for (let a = 0; a < 16; a++) {
    const r = a / 16 * 2 * Math.PI; const px = u.x + Math.cos(r) * FP * 3, py = u.y + Math.sin(r) * FP * 3;
    const tx = tileOf(px), ty = tileOf(py); if (tx < 1 || ty < 1 || tx >= W - 1 || ty >= H - 1 || !pass[ty * W + tx]) continue;
    let okp = true; for (const kk of [0.7, 1.4, 2.1]) { const mx = tileOf(u.x + Math.cos(r) * FP * kk), my = tileOf(u.y + Math.sin(r) * FP * kk); if (!pass[my * W + mx]) { okp = false; break; } } if (!okp) continue;
    let slack = 1e9; for (const c of threats) { const k = keepDist(c.kind); if (!k) continue; slack = Math.min(slack, dst(px, py, c.x, c.y) / FP - k); }
    let sc = Math.min(slack, 8) * 10; if (prefField) sc -= prefField[ty * W + tx] * prefW;
    if (sc > bs) { bs = sc; best = [px, py]; }
  }
  return best;
}
globalThis.controller = {
  draft(h) { const d = h.draft; if (!d) return undefined; const c = DR.reduce((s, k) => s + (d.costs[k] ?? 99), 0); return c <= d.budget && DR.every(k => d.roster.includes(k)) ? DR : undefined; },
  hello(h) {
    R = h.rules; M = h.map; side = h.side; W = M.width; H = M.height;
    pass = new Uint8Array(W * H); cost = new Float64Array(W * H);
    for (let i = 0; i < W * H; i++) pass[i] = (R.terrainSpeed[M.terrain[i]] ?? 0) > 0 ? 1 : 0;
    for (let i = 0; i < W * H; i++) { if (!pass[i]) continue; const x = i % W, y = (i / W) | 0; let near = 0;
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) { const nx = x + dx, ny = y + dy; if (nx < 0 || ny < 0 || nx >= W || ny >= H || !pass[ny * W + nx]) near++; }
      cost[i] = (FP / R.terrainSpeed[M.terrain[i]]) * (1 + 1.5 * Math.min(near, 3) / 3); }
    objs = h.objectives.map((o, i) => ({ i, x: o.x, y: o.y, r: o.radius, w: o.weight }));
    const cx = W * FP / 2, cy = H * FP / 2;
    for (const o of objs) { o.centre = dst(o.x, o.y, cx, cy) < 3 * FP; fields[o.i] = dijkstra(discSrcs(o.x, o.y, o.r / FP * 0.5)); }
    spawnMe = M.spawns[side]; spawnEn = M.spawns[1 - side];
    fHome = dijkstra([nearestPass(spawnMe[0], spawnMe[1])]);
    fieldEnemy = dijkstra([nearestPass(spawnEn[0], spawnEn[1])]);
    for (const o of objs) { const t = nearestPass(tileOf(o.x), tileOf(o.y)); o.dMe = fHome[t]; o.dEn = fieldEnemy[t]; }
  },
  tick(o) {
    for (const c of o.contacts) { mem.set(c.id, { c, t: o.tick }); seenK.add(c.kind); }
    for (const [id, m] of mem) if (o.tick - m.t > 300) mem.delete(id);
    const thr = threatsFor(o.tick);
    const alive = o.units.filter(u => u.alive);
    const mis = alive.filter(u => u.kind === "missile");
    const open = R.objectives && R.objectives.centreOpensAt !== undefined ? R.objectives.centreOpensAt : 0;
    let ax = 0, ay = 0; const grp = mis.length ? mis : alive; for (const u of grp) { ax += u.x; ay += u.y; } ax /= grp.length; ay /= grp.length;
    // objective
    let goalObj = null, best = -1e18;
    for (const ob of objs) { let val = ob.w; if (ob.centre && o.tick + 150 < open) val = 0.01; if (!ob.centre && ob.dMe > ob.dEn) val *= 0.5;
      let hot = 0; for (const c of thr) { if (c.kind === "drone") continue; const dd = dst(ob.x, ob.y, c.x, c.y) / FP; if (dd < keepDist(c.kind) + 4) hot++; }
      if (hot) val *= prm("hotMul", 0.15);
      const sd = fields[ob.i][nearestPass(tileOf(ax), tileOf(ay))]; const sc = val / (1 + sd / 150); if (sc > best) { best = sc; goalObj = ob; } }
    // focus enemy: nearest known non-drone to our missiles (else any)
    let focus = null, fd = Infinity; for (const c of thr) { if (c.kind === "drone" && prm("noDrFocus", 1)) continue; const d = dst(ax, ay, c.x, c.y) * (c.kind === "drone" ? 1.6 : 1); if (d < fd) { fd = d; focus = c; } }
    const vis = o.contacts; const out = []; const claimed = {};
    const inc = o.incoming || [];
    for (const u of alive) {
      const spec = R.units[u.kind]; const order = { id: u.id };
      if (u.kind === "missile") {
        // target choice
        let tgt = null, ts = -1e18;
        for (const c of vis) { const d = dst(u.x, u.y, c.x, c.y); if (d > spec.gun.maxRange || d < spec.gun.minRange) continue;
          let s2 = (c.kind === "drone" ? prm("priDr", 4) : (PRI[c.kind] || 1)) * prm("priW", 10) + (1 - c.hpFrac / FP) * 8 - d / FP / 8;
          if (u.lockTarget === c.id) s2 += prm("lockKeep", 25) * Math.min(1, u.lockTicks / 20 + 0.3);
          if (claimed[c.id] && (c.kind === "drone" || c.hpFrac < FP / 2)) s2 -= 30;
          if (s2 > ts) { ts = s2; tgt = c; } }
        if (tgt) { claimed[tgt.id] = 1; order.target = tgt.id; if (u.lockTarget === tgt.id && u.lockTicks >= spec.gun.lockTicks && u.reload === 0 && u.ammo > 0) order.fire = true; }
        // ammo management
        const hd = fHome[nearestPass(tileOf(u.x), tileOf(u.y))];
        if (u.ammo === 0) homeMode[u.id] = true;
        if (homeMode[u.id] && u.ammo >= (R.units.missile.ammo || 6)) homeMode[u.id] = false;
        if (u.ammo <= prm("lowAmmo", 1) && !tgt && thr.length === 0) homeMode[u.id] = true;
        if (prm("rotate", 1) && !tgt && u.ammo <= prm("rotAmmo", 2) && !mis.some(v => v !== u && homeMode[v.id])) homeMode[u.id] = true;
        let mv = null, stop = false;
        let danger = false; for (const c of thr) { const k = keepDist(c.kind); if (k && dst(u.x, u.y, c.x, c.y) < k * FP) danger = true; }
        if (danger) mv = bestStep(u, thr, fHome, prm("fleeHome", 0.02));
        else if (homeMode[u.id]) { if (hd > 1.5) mv = lookahead(fHome, u, 3); else stop = true; }
        else if (tgt) { stop = true; }
        else {
          // approach: toward focus until within attack distance, else objective
          let near = null, nd = Infinity; for (const c of thr) { if (c.kind === "drone") continue; const d = dst(u.x, u.y, c.x, c.y); if (d < nd) { nd = d; near = c; } }
          const myS = o.score ? o.score[side] : 0, enS = o.score ? o.score[1 - side] : 0;
          const behind = enS - myS > prm("behindBy", 1e9) && o.tick > prm("behindT", 0);
          let objSafe = false; if (goalObj && (prm("objFirst", 0) || behind)) { objSafe = true; for (const c of thr) { if (c.kind === "drone") continue; const k = keepDist(c.kind); if (k && dst(goalObj.x, goalObj.y, c.x, c.y) < (k + prm("objSafeM", 2)) * FP) objSafe = false; } }
          if (objSafe) { const inside = dst(u.x, u.y, goalObj.x, goalObj.y) < goalObj.r * 0.6; if (!inside) mv = lookahead(fields[goalObj.i], u, 3); else stop = true; }
          else if (near && nd < prm("approachR", 60) * FP) {
            const want = Math.max(keepDist(near.kind) + 1, prm("attackD", 36)) * FP;
            if (nd > want + 2 * FP) { mv = bestStep(u, thr, null, 0); const dir = ang(u.x, u.y, near.x, near.y); const r = dir / FULL * 2 * Math.PI; const px = u.x + Math.cos(r) * 3 * FP, py = u.y + Math.sin(r) * 3 * FP; if (pass[tileOf(py) * W + tileOf(px)]) mv = [px, py]; else mv = lookahead(fieldEnemy, u, 3); }
            else stop = true;
          } else if (goalObj) { const inside = dst(u.x, u.y, goalObj.x, goalObj.y) < goalObj.r * 0.6; if (!inside) mv = lookahead(fields[goalObj.i], u, 3); else stop = true; }
        }
        { const st = stuck[u.id]; if (st && st.k >= 2 && mv && !stop) { st.esc = 40; st.k = 0; } if (st && st.esc > 0) { st.esc--; mv = lookahead(homeMode[u.id] || danger ? fHome : (goalObj ? fields[goalObj.i] : fHome), u, 3); stop = false; } }
        for (const sh of inc) if (dst(u.x, u.y, sh.x, sh.y) < 4 * FP && sh.ticks < 30) { mv = [u.x * 2 - sh.x, u.y * 2 - sh.y]; stop = false; }
        if (o.canMove) { if (mv && !stop) drive(u, spec, mv[0], mv[1], order, false); else order.throttle = 0; }
        out.push(order); continue;
      }
      if (u.kind === "drone") {
        const di = alive.filter(v => v.kind === "drone").indexOf(u);
        let px, py;
        if (focus) {
          const aaR = AAR[focus.kind];
          let sd = prm("spotMode", 0) ? Math.max(prm("droneSpot", 10), droneKeep(focus, thr)) : (aaR ? (focus.kind === "missile" ? prm("droneVsMis", 34) : aaR + prm("droneAAm", 5)) : prm("droneSpot", 10));
          const L = Math.max(FP, dst(focus.x, focus.y, ax, ay)); const ux = (ax - focus.x) / L, uy = (ay - focus.y) / L;
          const sideOff = (di === 0 ? 1 : -1) * prm("droneSpread", 0.5);
          const c = Math.cos(sideOff), s3 = Math.sin(sideOff); const vx = ux * c - uy * s3, vy = ux * s3 + uy * c;
          px = focus.x + vx * sd * FP; py = focus.y + vy * sd * FP;
        } else {
          const tx = goalObj ? goalObj.x : W * FP / 2, ty = goalObj ? goalObj.y : H * FP / 2;
          const ex = spawnEn[0] * FP, ey = spawnEn[1] * FP; const t = Math.min(1, o.tick / 900);
          px = tx * (1 - t * 0.5) + ex * t * 0.5; py = ty * (1 - t * 0.5) + ey * t * 0.5;
          const L = dst(ax, ay, px, py), lim = prm("droneLeash", 30) * FP; if (L > lim) { px = ax + (px - ax) * lim / L; py = ay + (py - ay) * lim / L; }
          py += (di === 0 ? 4 : -4) * FP;
        }
        // repel from AA units
        for (let it = 0; it < 2; it++) for (const c of thr) { const kk = droneKeep(c, thr); if (!kk) continue; const keep = kk * FP; const d = dst(px, py, c.x, c.y); if (d < keep) { const k = keep / Math.max(1, d); px = c.x + (px - c.x) * k; py = c.y + (py - c.y) * k; } }
        const kd = prm("droneVsDr", 0) * FP; if (kd) for (const c of thr) { if (c.kind !== "drone") continue; const d = dst(px, py, c.x, c.y); if (d < kd) { const k = kd / Math.max(1, d); px = c.x + (px - c.x) * k; py = c.y + (py - c.y) * k; } }
        { const L = dst(ax, ay, px, py), lim = prm("droneLeash2", 999) * FP; if (L > lim) { px = ax + (px - ax) * lim / L; py = ay + (py - ay) * lim / L; } }
        px = clamp(px, 2 * FP, (W - 2) * FP); py = clamp(py, 2 * FP, (H - 2) * FP);
        if (o.canMove) { if (dst(u.x, u.y, px, py) > FP) drive(u, spec, px, py, order, false); else { order.throttle = Math.round(FP * 0.4); order.steer = FP; } }
        out.push(order); continue;
      }
      // fallback for other kinds
      let tg = null, bd = Infinity; for (const c of vis) { const d = dst(u.x, u.y, c.x, c.y); if (d < bd) { bd = d; tg = c; } }
      if (goalObj && o.canMove) { const mv = lookahead(fields[goalObj.i], u, 3); drive(u, spec, mv[0], mv[1], order, false); }
      if (tg && spec.gun.mode === "direct") { order.aimAt = [tg.x, tg.y]; if (u.reload === 0 && bd <= spec.gun.maxRange) order.fire = true; }
      out.push(order);
    }
    return { units: out };
  },
};

return globalThis.controller;
})();

function mapFeat(h) { const M = h.map, W = M.width, H = M.height; let f = 0, cf = 0, cn = 0, wa = 0, bl = 0;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const t = M.terrain[y * W + x]; if (t === 1) f++; if (t === 2) wa++; if (t === 8 || t === 6 || t === 4) bl++;
    const dx = x - W / 2, dy = y - H / 2; if (dx * dx + dy * dy < 400) { cn++; if (t === 1) cf++; } }
  const N = W * H; return { family: M.family, forest: f / N, water: wa / N, block: bl / N, cForest: cf / Math.max(1, cn), nObj: (h.objectives || []).length }; }
let MODE = null;
function choose(h) { if (globalThis.__MODE) return globalThis.__MODE; const F = mapFeat(h); return (F.cForest < 0.3) ? "dm" : "mbt"; }
globalThis.controller = {
  draft(h) { MODE = choose(h); return MODE === "dm" ? CD.draft(h) : CT.draft(h); },
  hello(h) { if (!MODE) MODE = choose(h); (MODE === "dm" ? CD : CT).hello(h); },
  tick(o) { return (MODE === "dm" ? CD : CT).tick(o); },
};
