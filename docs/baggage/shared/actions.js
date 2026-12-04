// What interact does, and replaying inputs for prediction. Shared by the server (which
// applies each input once, authoritatively) and the client (which replays its un-acked
// inputs on top of every snapshot), so an interact shows on your screen the moment you
// press it. If the server decides differently (your partner took that trolley first),
// the next snapshot's replay simply comes out different and the picture corrects.
//
// A world here: { lvl, parked, bays, bags, lanes, speed, pauses, delay, wt, started, solo,
//                 others: [rects of other porters], partner: {x, y} | null,
//                 home: {x, y} (where this porter starts), coolMul,
//                 active: the porter's equipped active item { uid, id, ready, coolUntil } | null,
//                 newId() }
// interact() mutates it and the porter, and returns what happened (or null):
//   { type: 'take' | 'hook' | 'load' | 'putback' | 'leave' | 'cant-leave' | 'refused' }
//   { type: 'active', id }          an active drop fired: you were on foot with nothing to
//                                    interact with
//   { type: 'served', lane, give }   the caller moves the queue on (the next passenger's
//                                    order is random, so only the server knows it)

(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./belt'), require('./sim'), require('./looks'), require('./drops'));
  else root.BBActions = factory(root.BBBelt, root.BBSim, root.BBLooks, root.BBDrops);
})(typeof self !== 'undefined' ? self : this, function (Belt, Sim, Looks, Drops) {
  const T = Belt.TILE;

  const bagsAt = (w) => w.bags.map((b) => ({ id: b.id, ...Belt.bagAt(w.lvl, b, w.wt, w.speed, w.pauses) }));

  const ready = (w, it) => it && it.ready && !(it.coolUntil > w.wt);
  // Fire the porter's equipped active, if it's ready. Returns what happened, or null.
  function useActive(w, p) {
    const it = w.active;
    const d = it && Drops.BY_ID[it.id];
    if (!d || !ready(w, it)) return null;
    const [fx, fy] = Sim.DIRS[p.face];
    const free = (x, y) => !Sim.blocked(w, Sim.rectFor(p, p.face, p.trolleys.length, x, y));
    switch (it.id) {
      case 'recall':
        if (!w.home || !free(w.home.x, w.home.y)) return null;
        p.x = w.home.x; p.y = w.home.y; p.vx = p.vy = 0;
        break;
      case 'beacon': {
        if (!w.partner) return null;
        const spot = [[0, 0], [0.7, 0], [-0.7, 0], [0, 0.7], [0, -0.7]].map(([ox, oy]) => [w.partner.x + ox * T, w.partner.y + oy * T]).find(([x, y]) => free(x, y));
        if (!spot) return null;
        p.x = spot[0]; p.y = spot[1]; p.vx = p.vy = 0;
        break;
      }
      case 'dash': p.dashT = Sim.DASH.time; break;
      case 'sprint': p.sprintT = Sim.SPRINT.time; break;
      case 'call': {
        const spot = { x: p.x + fx * 0.75 * T, y: p.y + fy * 0.75 * T };
        const r = Sim.parkedRect(spot);
        if (Sim.blocked(w, r) || Sim.overlaps(r, Sim.rectFor(p)) || (w.others || []).some((o) => Sim.overlaps(o, r))) return null;
        w.parked.push({ id: w.newId(), x: spot.x, y: spot.y, bags: [], emptySince: w.wt });
        break;
      }
      case 'brake': w.pauses.push([w.wt, w.wt + 5]); break;
      case 'coffee': for (const l of w.lanes) if (l.front) l.front.deadline = w.wt + l.front.patience; break;
      default: return null;
    }
    if (d.uses === 'shift') it.ready = false;
    else it.coolUntil = w.wt + d.cooldown * (w.coolMul || 1);
    return { type: 'active', id: it.id };
  }
  const fronts = (w) => w.lanes.filter((l) => l.front).map((l) => ({ lane: l.lane, tx: l.tx, ty: l.ty }));

  function interact(w, p) {
    const t = Sim.interactTarget(w, p, { solo: w.solo, bags: bagsAt(w), fronts: fronts(w) });
    if (!t) return p.trolleys.length ? null : useActive(w, p); // nothing else to do: your active
    const takeFrom = (from) => {
      if (from.kind === 'bay') {
        const b = w.bays[from.bay];
        b.has = false; b.refillAt = w.wt + w.delay;
        return { trolley: { id: w.newId(), bags: [] }, undo: () => { b.has = true; b.refillAt = null; } };
      }
      const i = w.parked.findIndex((x) => x.id === from.id);
      const [x] = w.parked.splice(i, 1);
      return { trolley: { id: x.id, bags: x.bags }, undo: () => w.parked.splice(i, 0, x) };
    };
    const [fx, fy] = Sim.DIRS[p.face];
    switch (t.kind) {
      case 'take': {
        const { trolley, undo } = takeFrom(t.from);
        const spots = [[p.x + fx * 0.15 * T, p.y + fy * 0.15 * T], [p.x, p.y]];
        const ok = spots.find(([x, y]) => !Sim.blocked(w, Sim.rectFor(p, p.face, 1, x, y)));
        if (!ok) { undo(); return null; }
        p.trolleys = [trolley]; p.x = ok[0]; p.y = ok[1]; p.vx = p.vy = 0;
        return { type: 'take' };
      }
      case 'hook': {
        const { trolley, undo } = takeFrom(t.from);
        const px = fy !== 0 ? 0.45 * T : 0, py = fx !== 0 ? 0.45 * T : 0;
        const spots = [[p.x, p.y], [p.x - px, p.y - py], [p.x + px, p.y + py]];
        const ok = spots.find(([x, y]) => !Sim.blocked(w, Sim.rectFor(p, p.face, 2, x, y)));
        if (!ok) { undo(); return null; }
        p.trolleys.push(trolley); p.x = ok[0]; p.y = ok[1]; p.vx = p.vy = 0;
        return { type: 'hook' };
      }
      case 'handover': {
        const lane = w.lanes[t.lane];
        const wants = lane.front.wants;
        let give = null;
        if (Looks.matches(p.trolleys[0].bags, wants)) give = [0];
        else if (p.trolleys[1] && Looks.matches(p.trolleys[1].bags, wants)) give = [1];
        else if (p.trolleys.length === 2 && Looks.matches(p.trolleys.flatMap((x) => x.bags), wants)) give = [0, 1];
        if (!give) return { type: 'refused', lane: t.lane };
        p.trolleys = p.trolleys.filter((_, i) => !give.includes(i));
        p.vx = p.vy = 0;
        return { type: 'served', lane: t.lane, give };
      }
      case 'load': {
        const i = w.bags.findIndex((b) => b.id === t.bag);
        const tr = p.trolleys.find((x) => x.bags.length < (p.cap || Sim.CAPACITY));
        if (i < 0 || !tr) return null;
        tr.bags.push(w.bags[i].key);
        w.bags.splice(i, 1);
        return { type: 'load' };
      }
      case 'putback': {
        if (!Belt.clearAt(w.lvl, w.bags, t.d, w.wt, w.speed, 0.8 * T, w.pauses)) return null;
        const tr = [...p.trolleys].reverse().find((x) => x.bags.length);
        w.bags.push({ id: w.newId(), key: tr.bags.pop(), d0: t.d, t0: w.wt });
        return { type: 'putback' };
      }
      case 'leave': {
        const placed = [];
        const withPlaced = () => ({ ...w, parked: w.parked.concat(placed) });
        for (const sp of Sim.leaveSpots(p)) {
          const r = Sim.parkedRect(sp);
          if (Sim.blocked(withPlaced(), r) || (w.others || []).some((o) => Sim.overlaps(o, r))) return { type: 'cant-leave' };
          placed.push({ ...sp });
        }
        const foot = Sim.afterLeave(p);
        if (Sim.blocked(withPlaced(), Sim.rectFor(p, p.face, 0, foot.x, foot.y))) return { type: 'cant-leave' };
        p.trolleys.forEach((tr, i) => w.parked.push({ id: tr.id, x: placed[i].x, y: placed[i].y, bags: tr.bags, emptySince: tr.bags.length ? null : w.wt }));
        p.trolleys = []; p.x = foot.x; p.y = foot.y; p.vx = p.vy = 0;
        return { type: 'leave' };
      }
    }
    return null;
  }

  // Holding interact for HOLD_DROP seconds drops the top bag off your trolley (it's left
  // for lost-and-found); keep holding to drop the next. held: interact is down this step.
  const HOLD_DROP = 2;
  function hold(w, p, held) {
    const tr = [...p.trolleys].reverse().find((t) => t.bags.length);
    if (!held || !tr || !w.started) { p.holdT = 0; return null; }
    p.holdT = (p.holdT || 0) + Sim.DT;
    if (p.holdT < HOLD_DROP - 1e-9) return null;
    p.holdT = 0;
    return { type: 'dropbag', key: tr.bags.pop() };
  }

  // ── Prediction (client) ──

  const copy = (x) => JSON.parse(JSON.stringify(x)); // a JSON round trip: works on older Safari

  // A world and your porter, rebuilt from a snapshot. Ids for things you create while
  // predicting are negative, until the server's snapshot names them.
  function fromSnapshot(snap, lvl, role) {
    const srv = snap.porters[role];
    const me = Sim.createPorter(srv.x, srv.y, srv.face);
    for (const k of PORTER_FIELDS) if (srv[k] !== undefined) me[k] = srv[k];
    me.trolleys = copy(srv.trolleys);
    let tmp = 0;
    const others = Object.keys(snap.porters).filter((r) => r !== role);
    const items = snap.items || { team: [], personal: {}, equip: {} };
    const equipped = [...(items.personal[role] || []), ...items.team].find((i) => i.uid === items.equip[role]);
    const world = {
      lvl, parked: copy(snap.parked), bays: copy(snap.bays), bags: copy(snap.bags), lanes: copy(snap.lanes),
      speed: snap.speed, pauses: copy(snap.pauses || []), delay: snap.delay, wt: snap.wt, started: snap.started,
      solo: snap.mode === 'solo', served: snap.served,
      others: others.map((r) => Sim.rectFor({ ...snap.porters[r], trolleys: snap.porters[r].trolleys })),
      partner: others.length ? { x: snap.porters[others[0]].x, y: snap.porters[others[0]].y } : null,
      home: srv.home || null, coolMul: srv.coolMul || 1,
      active: equipped ? copy(equipped) : null,
      newId: () => --tmp,
    };
    return { world, me };
  }

  // One input, as the server applies it: move, then interact. inp.wt is the world time
  // the client expects the server to apply it at (bags have moved by then).
  function apply(world, me, inp) {
    Sim.step(world, me, inp);
    if (!world.started && (inp.d || inp.a)) world.started = true;
    let ev = null;
    if (inp.a && world.started) {
      if (Number.isFinite(inp.wt)) world.wt = Math.max(world.wt, inp.wt);
      ev = interact(world, me);
      if (ev && ev.type === 'served') {
        world.served++;
        world.lanes[ev.lane].front = null; // the next passenger's order: wait for the server
      }
    }
    return hold(world, me, !!inp.h) || ev;
  }

  // Porter fields a snapshot carries for prediction (movement, reach, drops' effects).
  const PORTER_FIELDS = ['vx', 'vy', 'speedMul', 'footMul', 'cap', 'reach', 'handReach', 'accelMul', 'twin', 'dashT', 'sprintT', 'holdT'];

  return { interact, useActive, ready, hold, HOLD_DROP, fromSnapshot, apply, bagsAt, fronts, PORTER_FIELDS };
});
