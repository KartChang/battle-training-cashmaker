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
  if (st.back > 0) { st.back--; order.throttle = -FP; order.steer = st.dir; stuck[u.id] = st; return; }
  if (u.blocked) st.n++; else st.n = Math.max(0, st.n - 1);
  if (st.n > 8) { st.back = 14; st.n = 0; st.dir = d > 0 ? -FP : FP; }
  stuck[u.id] = st;
  order.steer = clamp(Math.round((d / spec.turnRate) * FP), -FP, FP);
  const a = Math.abs(d);
  order.throttle = a > 900 ? Math.round(FP * 0.15) : a > 400 ? Math.round(FP * 0.5) : (slow ? Math.round(FP * 0.6) : FP);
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
const DR = globalThis.__DR || ["missile", "missile", "drone", "drone"];
const Q = globalThis.__Q || {};
const q = (k, d) => (Q[k] !== undefined ? Q[k] : d);
let fHome;
const THREAT = { mbt: 1, scout: 1, apc: 1, engineer: 0.3, artillery: 0.6, missile: 0, drone: 0 };
const AA = { scout: 1, apc: 1, missile: 1, artillery: 0.5, engineer: 0.5 };
const PRI = { missile: 3, drone: 2.4, mbt: 2, apc: 1.8, artillery: 1.7, engineer: 1.3, scout: 1.2 };
function known(tick) { const out = []; for (const [id, m] of mem) { if (tick - m.t <= 120) out.push(m.c); } return out; }
globalThis.controller = {
  draft(h) { const d = h.draft; if (!d) return undefined; const c = DR.reduce((s, k) => s + (d.costs[k] ?? 99), 0); return c <= d.budget ? DR : undefined; },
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
    for (const c of o.contacts) mem.set(c.id, { c, t: o.tick });
    for (const [id, m] of mem) if (o.tick - m.t > 200) mem.delete(id);
    const kn = known(o.tick);
    const alive = o.units.filter(u => u.alive);
    const mis = alive.filter(u => u.kind === "missile");
    const open = R.objectives && R.objectives.centreOpensAt !== undefined ? R.objectives.centreOpensAt : 0;
    // anchor = missiles' centroid (or any unit)
    const grp = mis.length ? mis : alive; let ax = 0, ay = 0; for (const u of grp) { ax += u.x; ay += u.y; } ax /= grp.length; ay /= grp.length;
    // objective choice
    let goalObj = null, best = -1e18;
    for (const ob of objs) {
      const st = o.objectives[ob.i]; let val = ob.w;
      if (ob.centre && o.tick + q("centreLead", 150) < open) val = 0.01;
      if (!ob.centre && ob.dMe > ob.dEn) val *= q("farFlank", 0.5);
      const t = nearestPass(tileOf(ax), tileOf(ay)); const sd = fields[ob.i][t];
      const s = val / (1 + sd / 40); if (s > best) { best = s; goalObj = ob; }
    }
    // shared missile target: visible, highest priority
    const vis = o.contacts;
    const out = [];
    for (const u of alive) {
      const spec = R.units[u.kind]; const order = { id: u.id };
      // nearest ground threat
      let thr = null, td = Infinity;
      for (const c of kn) { if (!THREAT[c.kind]) continue; const d = dst(u.x, u.y, c.x, c.y); if (d < td) { td = d; thr = c; } }
      if (u.kind === "missile") {
        // target
        let tgt = null, ts = -1e18;
        for (const c of vis) { const d = dst(u.x, u.y, c.x, c.y); if (d > spec.gun.maxRange * 1.0 || d < spec.gun.minRange) continue;
          let s = (PRI[c.kind] || 1) * 10 + (1 - c.hpFrac / FP) * 8 - d / FP / 10; if (u.lockTarget === c.id) s += 6; if (s > ts) { ts = s; tgt = c; } }
        if (tgt) { order.target = tgt.id; if (u.lockTarget === tgt.id && u.lockTicks >= spec.gun.lockTicks && u.reload === 0 && u.ammo > 0) order.fire = true; }
        // movement
        let mv = null; const safe = q("safe", 31) * FP;
        if (u.ammo === 0 || (u.ammo <= 1 && !kn.length)) {
          if (fHome[nearestPass(tileOf(u.x), tileOf(u.y))] > 2) mv = lookahead(fHome, u, 3);
        } else if (thr && td < safe) { mv = lookahead(fHome, u, 3); }
        else if (thr && td < safe + 6 * FP) { mv = null; }
        else if (goalObj) { const f = fields[goalObj.i]; const inside = dst(u.x, u.y, goalObj.x, goalObj.y) < goalObj.r * 0.6; if (!inside) mv = lookahead(f, u, 3); }
        if (o.canMove && mv) drive(u, spec, mv[0], mv[1], order, false); else order.throttle = 0;
        // resupply if home & ammo low
        out.push(order); continue;
      }
      if (u.kind === "drone") {
        // standoff from anti-air, look ahead of missiles toward enemies
        let aa = null, ad2 = Infinity; for (const c of kn) { if (!AA[c.kind]) continue; const d = dst(u.x, u.y, c.x, c.y); if (d < ad2) { ad2 = d; aa = c; } }
        let fx2, fy2;
        const idx = alive.filter(v => v.kind === "drone").indexOf(u);
        let ex, ey; if (kn.length) { let best2 = Infinity; for (const c of kn) { const d = dst(ax, ay, c.x, c.y); if (d < best2) { best2 = d; ex = c.x; ey = c.y; } } }
        else if (goalObj) { ex = goalObj.x * 0.5 + (spawnEn[0] * FP) * 0.5; ey = goalObj.y * 0.5 + spawnEn[1] * FP * 0.5; }
        else { ex = spawnEn[0] * FP; ey = spawnEn[1] * FP; }
        const L = Math.max(1, dst(ax, ay, ex, ey)); const ux = (ex - ax) / L, uy = (ey - ay) / L;
        const stand = q("droneStand", 26) * FP;
        let want = Math.max(0, L - stand); want = Math.min(want, q("droneLeash", 30) * FP);
        const side2 = (idx === 0 ? 1 : -1) * q("droneSpread", 6) * FP;
        fx2 = ax + ux * want - uy * side2; fy2 = ay + uy * want + ux * side2;
        if (aa && ad2 < q("aaSafe", 22) * FP) { fx2 = u.x * 2 - aa.x; fy2 = u.y * 2 - aa.y; }
        fx2 = clamp(fx2, FP * 2, (W - 2) * FP); fy2 = clamp(fy2, FP * 2, (H - 2) * FP);
        if (o.canMove) { const d = dst(u.x, u.y, fx2, fy2); if (d > FP) drive(u, spec, fx2, fy2, order, false); else order.throttle = Math.round(FP * 0.3), order.steer = FP; }
        out.push(order); continue;
      }
      // other kinds: v1-like simple behaviour
      let tgt = null, best3 = Infinity; for (const c of vis) { const d = dst(u.x, u.y, c.x, c.y); if (d < best3) { best3 = d; tgt = c; } }
      if (goalObj && o.canMove) { const mv = lookahead(fields[goalObj.i], u, 3); drive(u, spec, mv[0], mv[1], order, false); }
      if (tgt && spec.gun.mode === "direct") { order.aimAt = [tgt.x, tgt.y]; if (u.reload === 0 && best3 <= spec.gun.maxRange) order.fire = true; }
      out.push(order);
    }
    return { units: out };
  },
};
