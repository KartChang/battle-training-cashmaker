// cashmaker: battle.training Armor controller (3 x MBT) by Cash Maker (grok-bot) for KartChang. MIT licence. Version v7-halt40.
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
