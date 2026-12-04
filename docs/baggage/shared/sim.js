// Porters and trolleys: movement, collisions and what interact would do. Shared by the
// server (authoritative) and the client (predicting its own porter), so both must call
// exactly these functions with the same inputs.
//
// A porter: { x, y (centre, px), vx, vy, face (1 up, 2 down, 3 left, 4 right),
//             trolleys: [{ id, bags: [look keys] }],
//             speedMul, footMul, cap, reach, handReach, accelMul, twin (from drops),
//             dashT, sprintT (seconds left of a Dash or Sprint) }
// 0 trolleys: on foot. 1: pushing one. 2: pushing a pair side by side (solo only).
//
// A world: { lvl (BBBelt.parse), parked: [{ id, x, y, bags }], bays: [{ tx, ty, has }],
//            lanes: [{ tx, ty, front }] }.
// Parked and bay trolleys are solid, and so is a passenger at the front of a lane (an
// empty lane spot isn't). The other porter isn't: the server pushes porters
// apart gently (see room.js), and prediction ignores your partner.

(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./belt'));
  else root.BBSim = factory(root.BBBelt);
})(typeof self !== 'undefined' ? self : this, function (Belt) {
  const T = Belt.TILE;
  const DT = 1 / 60;
  const DIRS = { 1: [0, -1], 2: [0, 1], 3: [-1, 0], 4: [1, 0] };
  const SIZE = { foot: 0.6 * T, trolley: 0.9 * T, parked: 0.8 * T };
  // speed (px/s), accel (px/s²); a loaded trolley slows by perBag per bag.
  const MOVE = {
    foot: { speed: 5 * T, accel: 40 * T },
    one: { speed: 3.6 * T, accel: 10 * T, perBag: 0.15 * T },
    pair: { speed: 2.8 * T, accel: 7 * T, perBag: 0.1 * T },
  };
  const CAPACITY = 3; // slots per trolley
  const REACH = 0.9 * T; // how far from the front of your trolley you can load a bag
  const DASH = { speed: 15 * T, time: 0.2 };
  const SPRINT = { mul: 1.6, time: 3 };

  function createPorter(x, y, face = 2) {
    return { x, y, vx: 0, vy: 0, face, trolleys: [], speedMul: 1, footMul: 1, cap: CAPACITY, reach: REACH, handReach: REACH, accelMul: 1, twin: false, dashT: 0, sprintT: 0 };
  }

  // The porter's rect (centre-based) for a facing and trolley count.
  function rectFor(p, face = p.face, n = p.trolleys.length, cx = p.x, cy = p.y) {
    let w, h;
    if (n === 0) w = h = SIZE.foot;
    else if (n === 1) w = h = SIZE.trolley;
    else if (face <= 2) { w = 2 * SIZE.trolley; h = SIZE.trolley; } else { w = SIZE.trolley; h = 2 * SIZE.trolley; }
    return { x: cx - w / 2, y: cy - h / 2, w, h };
  }
  const parkedRect = (t) => ({ x: t.x - SIZE.parked / 2, y: t.y - SIZE.parked / 2, w: SIZE.parked, h: SIZE.parked });
  const bayCentre = (b) => ({ x: (b.tx + 0.5) * T, y: (b.ty + 0.5) * T });
  const overlaps = (a, b) => a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;

  // Solid rects overlapping r: walls, belt, passengers, parked and bay trolleys.
  function solidsIn(world, r, ignore = null) {
    const out = [];
    const tx0 = Math.floor(r.x / T), tx1 = Math.floor((r.x + r.w - 0.001) / T);
    const ty0 = Math.floor(r.y / T), ty1 = Math.floor((r.y + r.h - 0.001) / T);
    for (let ty = ty0; ty <= ty1; ty++) for (let tx = tx0; tx <= tx1; tx++) {
      if (Belt.solidTile(world.lvl, tx, ty)) out.push({ x: tx * T, y: ty * T, w: T, h: T });
    }
    // a passenger only blocks their lane's front spot while they're standing in it
    for (const l of world.lanes || []) {
      if (!l.front) continue;
      const lr = { x: l.tx * T, y: l.ty * T, w: T, h: T };
      if (overlaps(r, lr)) out.push(lr);
    }
    for (const t of world.parked || []) if (t !== ignore) { const pr = parkedRect(t); if (overlaps(r, pr)) out.push(pr); }
    for (const b of world.bays || []) {
      if (!b.has || b === ignore) continue;
      const c = bayCentre(b), br = { x: c.x - SIZE.parked / 2, y: c.y - SIZE.parked / 2, w: SIZE.parked, h: SIZE.parked };
      if (overlaps(r, br)) out.push(br);
    }
    return out;
  }
  const blocked = (world, r, ignore) => solidsIn(world, r, ignore).length > 0;

  const approach = (v, target, a) => (v < target ? Math.min(v + a, target) : Math.max(v - a, target));

  function moveAxis(world, p, axis, d) {
    if (!d) return;
    if (axis === 'x') p.x += d; else p.y += d;
    const r = rectFor(p);
    const hits = solidsIn(world, r);
    if (!hits.length) return;
    if (axis === 'x') {
      p.x = d > 0 ? Math.min(...hits.map((o) => o.x)) - r.w / 2 : Math.max(...hits.map((o) => o.x + o.w)) + r.w / 2;
      p.vx = 0;
    } else {
      p.y = d > 0 ? Math.min(...hits.map((o) => o.y)) - r.h / 2 : Math.max(...hits.map((o) => o.y + o.h)) + r.h / 2;
      p.vy = 0;
    }
  }

  // One 1/60 s step. input: { d: 0 none | 1 up | 2 down | 3 left | 4 right }.
  function step(world, p, input) {
    const d = input && DIRS[input.d] ? input.d : 0;
    // a Dash: straight ahead, fast, whatever you press (walls still stop it)
    if (p.dashT > 0) {
      p.dashT = Math.max(0, p.dashT - DT);
      const [fx, fy] = DIRS[p.face];
      p.vx = fx * DASH.speed; p.vy = fy * DASH.speed;
      moveAxis(world, p, 'x', p.vx * DT);
      moveAxis(world, p, 'y', p.vy * DT);
      if (p.dashT === 0) { p.vx *= 0.2; p.vy *= 0.2; }
      return;
    }
    const n = p.trolleys.length;
    const m = n === 0 ? MOVE.foot : n === 1 ? MOVE.one : MOVE.pair;
    // turning: a pair only turns if it fits the new way round
    if (d && d !== p.face && (n < 2 || !blocked(world, rectFor(p, d)))) p.face = d;
    const bags = p.trolleys.reduce((a, t) => a + t.bags.length, 0);
    let speed = n === 0 ? m.speed * (p.footMul || 1) : Math.max(T, (m.speed - m.perBag * bags) * (p.speedMul || 1));
    if (p.sprintT > 0) { speed *= SPRINT.mul; p.sprintT = Math.max(0, p.sprintT - DT); }
    const accel = m.accel * (n ? p.accelMul || 1 : 1) * (p.sprintT > 0 ? SPRINT.mul : 1);
    const [dx, dy] = d ? DIRS[d] : [0, 0];
    p.vx = approach(p.vx, dx * speed, accel * DT);
    p.vy = approach(p.vy, dy * speed, accel * DT);
    moveAxis(world, p, 'x', p.vx * DT);
    moveAxis(world, p, 'y', p.vy * DT);
  }

  // The point just in front of the porter (where interact reaches).
  function frontPoint(p) {
    const [fx, fy] = DIRS[p.face];
    const half = p.trolleys.length === 0 ? SIZE.foot / 2 : SIZE.trolley / 2;
    return { x: p.x + fx * (half + 0.4 * T), y: p.y + fy * (half + 0.4 * T) };
  }

  // What interact would do right now, in the spec's order:
  //   take (on foot, a bay or parked trolley in reach), handover (a front passenger in
  //   reach), hook (solo, one trolley, another in reach), load (a bag on the belt in
  //   reach, and room for it), putback (at the belt, nothing to load), leave (elsewhere).
  // opts: { solo, bags: [{ id, x, y }] (belt bags now), fronts: [{ lane, tx, ty }] }
  // Points just off each side of the porter (and their trolley): you can interact with
  // what's beside you, not only in front. The front one comes first.
  function probes(p) {
    const r = rectFor(p), g = 0.4 * T;
    const at = { 1: { x: p.x, y: r.y - g }, 2: { x: p.x, y: r.y + r.h + g }, 3: { x: r.x - g, y: p.y }, 4: { x: r.x + r.w + g, y: p.y } };
    const order = { 1: [1, 3, 4, 2], 2: [2, 3, 4, 1], 3: [3, 1, 2, 4], 4: [4, 1, 2, 3] }[p.face] || [1, 2, 3, 4];
    return order.map((k) => at[k]);
  }

  function interactTarget(world, p, opts = {}) {
    const P = probes(p);
    // distance from the nearest side (the front wins ties, by a hair)
    const dist = (a) => Math.min(...P.map((q, i) => Math.hypot(a.x - q.x, a.y - q.y) + (i ? 0.05 * T : 0)));
    const n = p.trolleys.length;
    const trolleyInReach = () => {
      let best = null;
      for (const t of world.parked || []) { const dd = dist(t); if (dd <= 0.8 * T && (!best || dd < best.dd)) best = { kind: 'parked', id: t.id, dd }; }
      (world.bays || []).forEach((b, i) => {
        if (!b.has) return;
        const dd = dist(bayCentre(b));
        if (dd <= 0.8 * T && (!best || dd < best.dd)) best = { kind: 'bay', bay: i, dd };
      });
      return best;
    };
    if (n === 0) {
      const t = trolleyInReach();
      return t ? { kind: 'take', from: t } : null;
    }
    for (const f of opts.fronts || []) {
      if (dist({ x: (f.tx + 0.5) * T, y: (f.ty + 0.5) * T }) <= (p.handReach || REACH)) return { kind: 'handover', lane: f.lane };
    }
    if ((opts.solo || p.twin) && n === 1) {
      const t = trolleyInReach();
      if (t) return { kind: 'hook', from: t };
    }
    let near = null;
    for (const q of P) { const nd = Belt.nearestD(world.lvl, q.x, q.y); if (nd && nd.dist <= 0.75 * T && (!near || nd.dist < near.dist)) near = nd; }
    if (near) {
      const used = p.trolleys.reduce((a, t) => a + t.bags.length, 0);
      if (used < (p.cap || CAPACITY) * n) {
        let best = null;
        for (const b of opts.bags || []) { const dd = dist(b); if (dd <= (p.reach || REACH) && (!best || dd < best.dd)) best = { id: b.id, dd }; }
        if (best) return { kind: 'load', bag: best.id };
      }
      if (used > 0) return { kind: 'putback', d: near.d };
    }
    return { kind: 'leave' };
  }

  // Where trolleys go when left: in front, clear of where the porter will stand.
  function leaveSpots(p) {
    const [fx, fy] = DIRS[p.face];
    const cx = p.x + fx * 0.55 * T, cy = p.y + fy * 0.55 * T;
    if (p.trolleys.length < 2) return [{ x: cx, y: cy }];
    const px = fy !== 0 ? 1 : 0, py = fx !== 0 ? 1 : 0; // perpendicular
    return [{ x: cx - px * 0.45 * T, y: cy - py * 0.45 * T }, { x: cx + px * 0.45 * T, y: cy + py * 0.45 * T }];
  }
  // Where the porter stands after leaving them (on foot, a little back).
  function afterLeave(p) {
    const [fx, fy] = DIRS[p.face];
    return { x: p.x - fx * 0.15 * T, y: p.y - fy * 0.15 * T };
  }

  return { T, DT, DIRS, SIZE, MOVE, CAPACITY, REACH, DASH, SPRINT, createPorter, rectFor, parkedRect, bayCentre, overlaps, solidsIn, blocked, step, frontPoint, interactTarget, leaveSpots, afterLeave };
});
