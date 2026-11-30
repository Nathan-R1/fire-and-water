// A Baggage Battle room: players, the input buffer, and the shift being played (belt,
// bays, trolleys, passengers). No I/O, so it's unit testable. Anything the clients react
// to once (sounds, banners) goes in room.events.

const fs = require('fs');
const path = require('path');
const Belt = require('../shared/belt');
const Sim = require('../shared/sim');
const Looks = require('../shared/looks');
const Actions = require('../shared/actions');
const { rng } = require('./rng');
const Run = require('./run');

const T = Belt.TILE;
const DT = Sim.DT;
const PROTOCOL = 1; // bump when the client/server messages change: old clients are told to reload
const ROLES = ['p1', 'p2'];
const TICKS = { clearedPause: 180, failedPause: 150 };
// Input buffer, as in Fire & Water: one input per client tick, one step per input, in
// order. A late input makes the porter wait (up to MAX_WAIT ticks), never guess.
const MAX_WAIT = 30;
const CATCH_UP_AT = 3;
const MAX_QUEUE = 120;
const QUEUE_LEN = 1;        // passengers waiting behind each front passenger (one shows behind them)
const EMPTY_TROLLEY_S = 15; // an empty trolley left alone is wheeled away after this
const LOST_LAPS = 3;        // a bag that goes round this many times is lost
const CHUTE_GAP_S = 0.6;    // at least this long between bags out of the chute

const LAYOUT_DIR = path.join(__dirname, '..', 'data', 'belts');
const LAYOUTS = fs.readdirSync(LAYOUT_DIR).filter((f) => f.endsWith('.json')).sort()
  .map((f) => JSON.parse(fs.readFileSync(path.join(LAYOUT_DIR, f), 'utf8')));

function newPlayer() {
  return { socketId: null, queue: [], lastSeq: 0, ack: 0, waited: 0 };
}

// mode: 'coop' (two porters) or 'solo' (one, who can push two trolleys at once).
function createRoom(code, { mode = 'coop', seed = (Math.random() * 2 ** 32) >>> 0, layouts = LAYOUTS } = {}) {
  const roles = mode === 'solo' ? ['p1'] : ROLES.slice();
  const room = {
    code, mode, roles, seed, rand: rng(seed), layouts,
    players: Object.fromEntries(roles.map((r) => [r, newPlayer()])),
    hearts: Run.HEARTS, maxHearts: Run.HEARTS, stage: 0, result: null,
    simTick: 0, phase: 'playing', phaseTicks: 0, events: [], nextId: 1,
  };
  loadShift(room);
  return room;
}

// Spread k picks evenly over a list (bays, lanes).
const spread = (list, k) => (k >= list.length ? list.slice() : Array.from({ length: k }, (_, i) => list[Math.round((i * (list.length - 1)) / Math.max(1, k - 1))]));

function loadShift(room) {
  const kind = Run.STAGES[room.stage];
  const dl = Run.dials(room.stage, room.mode);
  const options = room.layouts.filter((l) => (l.tier || 1) === dl.tier);
  const def = (options.length ? options : room.layouts)[Math.floor(room.rand() * (options.length || room.layouts.length))];
  const lvl = Belt.parse(def);
  const s = {
    def, lvl, dials: dl, kind,
    label: Run.LABELS[kind] || `Shift ${room.stage + 1 - (room.stage > 4 ? 1 : 0)}`,
    palette: Looks.palette(dl.looks, room.rand),
    wt: 0, started: false, served: 0,
    bags: [], chute: [], lastChute: -Infinity, parked: [],
    bays: spread(lvl.bays, dl.bays).map((b) => ({ tx: b.tx, ty: b.ty, has: true, refillAt: null })),
    lanes: spread(lvl.lanes, dl.lanes).map((l, i) => ({ lane: i, tx: l.tx, ty: l.ty, front: null, queue: [] })),
  };
  room.shift = s;
  room.porters = {};
  room.roles.forEach((r, i) => {
    const st = lvl.starts[i % lvl.starts.length];
    room.porters[r] = Sim.createPorter((st.tx + 0.5) * T, (st.ty + 0.5) * T, 2);
  });
  for (const l of s.lanes) {
    for (let k = 0; k < QUEUE_LEN; k++) l.queue.push(newPassenger(room));
    nextFront(room, l);
  }
  topUp(room);
  // Start with the belt part full: what's in the chute queue, spread round the loop.
  const n = Math.min(s.chute.length, Math.floor(lvl.path.length / 3));
  for (let k = 0; k < n; k++) s.bags.push({ id: room.nextId++, key: s.chute.shift(), d0: s.lvl.entry - k * 3 * T, t0: 0 });
  room.events.push({ type: 'shift', stage: room.stage, label: s.label, def });
}

function newPassenger(room) {
  return { id: room.nextId++, hue: Math.floor(room.rand() * 360) };
}

// The next passenger steps up to the front of a lane, thinking of their bags.
function nextFront(room, lane) {
  const s = room.shift;
  const p = lane.queue.shift();
  lane.queue.push(newPassenger(room));
  const total = 1 + Math.floor(room.rand() * s.dials.maxBags);
  const counts = new Map();
  for (let k = 0; k < total; k++) {
    const key = s.palette[Math.floor(room.rand() * s.palette.length)];
    counts.set(key, (counts.get(key) || 0) + 1);
  }
  lane.front = { ...p, wants: [...counts].map(([key, n]) => ({ key, n })), patience: s.dials.patience, deadline: s.wt + s.dials.patience };
}

// Every bag a front passenger is waiting for is on the belt, in the chute, or on a
// trolley; otherwise it goes into the chute. Decoys keep the belt busy.
function topUp(room) {
  const s = room.shift;
  const supply = new Map();
  const add = (k) => supply.set(k, (supply.get(k) || 0) + 1);
  for (const b of s.bags) add(b.key);
  for (const k of s.chute) add(k);
  for (const t of s.parked) t.bags.forEach(add);
  for (const r of room.roles) for (const t of room.porters[r].trolleys) t.bags.forEach(add);
  const urgent = [];
  for (const l of s.lanes) {
    if (!l.front) continue;
    for (const w of l.front.wants) {
      const have = supply.get(w.key) || 0;
      const use = Math.min(have, w.n);
      supply.set(w.key, have - use);
      for (let k = use; k < w.n; k++) urgent.push(w.key);
    }
  }
  s.chute.unshift(...urgent);
  const target = Math.floor(s.lvl.path.length / 3);
  while (s.bags.length + s.chute.length < target) s.chute.push(s.palette[Math.floor(room.rand() * s.palette.length)]);
}

// ── Players and inputs (as Fire & Water) ──

function join(room, socketId) {
  for (const r of room.roles) if (room.players[r].socketId === socketId) return r;
  const free = room.roles.find((r) => !room.players[r].socketId);
  if (!free) return null;
  const p = room.players[free];
  Object.assign(p, newPlayer(), { socketId });
  return free;
}
function leave(room, socketId) {
  for (const r of room.roles) if (room.players[r].socketId === socketId) room.players[r].socketId = null;
}
const isEmpty = (room) => room.roles.every((r) => !room.players[r].socketId);

// One tick of input: { s: seq, d: 0..4, a: interact pressed, u: item }.
function queueInput(room, role, msg) {
  const p = room.players[role];
  if (!p || !msg) return;
  const { s, d } = msg;
  if (!Number.isInteger(s) || s <= p.lastSeq) return;
  if (!Number.isInteger(d) || d < 0 || d > 4) return;
  p.lastSeq = s;
  p.queue.push({ s, d, a: msg.a === true });
  if (p.queue.length > MAX_QUEUE) p.queue.shift();
}

function discardInputs(room) {
  for (const r of room.roles) {
    const p = room.players[r];
    if (p.queue.length) p.ack = p.queue[p.queue.length - 1].s;
    p.queue = [];
    p.waited = 0;
  }
}

function nextSteps(room) {
  const steps = [];
  for (const role of room.roles) {
    const p = room.players[role];
    const n = p.queue.length > CATCH_UP_AT ? 2 : p.queue.length ? 1 : 0;
    if (n === 0) {
      if (p.socketId && ++p.waited <= MAX_WAIT) continue; // wait for the late input
      steps.push([role, null]); // stalled (or nobody there): stand still
      continue;
    }
    p.waited = 0;
    for (let k = 0; k < n; k++) steps.push([role, p.queue.shift()]);
  }
  return steps;
}

// ── The shift ──

const world = (room) => ({ lvl: room.shift.lvl, parked: room.shift.parked, bays: room.shift.bays });
const wtSec = (room) => room.shift.wt;
function bagsNow(room) {
  const s = room.shift;
  return s.bags.map((b) => ({ id: b.id, ...Belt.bagAt(s.lvl, b, s.wt, s.dials.speed) }));
}
const fronts = (room) => room.shift.lanes.filter((l) => l.front).map((l) => ({ lane: l.lane, tx: l.tx, ty: l.ty }));

// Interact: the rules are in shared/actions.js (the client predicts with the same code);
// here the world is the room's own state, so they change it for real.
function interact(room, role) {
  const s = room.shift;
  const w = {
    lvl: s.lvl, parked: s.parked, bays: s.bays, bags: s.bags, lanes: s.lanes,
    speed: s.dials.speed, delay: s.dials.delay, wt: s.wt, started: s.started, solo: room.mode === 'solo',
    others: room.roles.filter((r) => r !== role).map((r) => Sim.rectFor(room.porters[r])),
    newId: () => room.nextId++,
  };
  const ev = Actions.interact(w, room.porters[role]);
  if (!ev) return;
  if (ev.type === 'served') {
    s.served++;
    room.events.push({ type: 'served', role, lane: ev.lane, served: s.served, quota: s.dials.quota });
    nextFront(room, s.lanes[ev.lane]);
    return;
  }
  room.events.push({ role, ...ev });
}

// Porters overlapping each other are eased apart (never a hard collision: see the spec).
function separate(room) {
  if (room.roles.length < 2) return;
  const [a, b] = room.roles.map((r) => room.porters[r]);
  const ra = Sim.rectFor(a), rb = Sim.rectFor(b);
  if (!Sim.overlaps(ra, rb)) return;
  const ox = Math.min(ra.x + ra.w, rb.x + rb.w) - Math.max(ra.x, rb.x);
  const oy = Math.min(ra.y + ra.h, rb.y + rb.h) - Math.max(ra.y, rb.y);
  const w = world(room);
  const push = (p, dx, dy) => {
    const r = Sim.rectFor(p);
    if (!Sim.blocked(w, { ...r, x: r.x + dx, y: r.y + dy })) { p.x += dx; p.y += dy; }
  };
  const k = 1.5;
  if (ox < oy) { const s = a.x < b.x ? -1 : 1; push(a, s * k, 0); push(b, -s * k, 0); }
  else { const s = a.y < b.y ? -1 : 1; push(a, 0, s * k); push(b, 0, -s * k); }
}

function stepShift(room) {
  const s = room.shift;
  s.wt += DT;
  const speed = s.dials.speed;
  // lost bags
  const lost = s.bags.filter((b) => Belt.travelled(b, s.wt, speed) >= LOST_LAPS * s.lvl.len);
  if (lost.length) {
    s.bags = s.bags.filter((b) => !lost.includes(b));
    room.events.push({ type: 'lost', n: lost.length });
  }
  topUp(room);
  // the chute
  if (s.chute.length && s.wt - s.lastChute >= CHUTE_GAP_S && Belt.clearAt(s.lvl, s.bags, s.lvl.entry, s.wt, speed, 1.1 * T)) {
    s.bags.push({ id: room.nextId++, key: s.chute.shift(), d0: s.lvl.entry, t0: s.wt });
    s.lastChute = s.wt;
  }
  // bays refill once their delay is up and nobody's standing in the way
  for (const b of s.bays) {
    if (b.has || s.wt < b.refillAt) continue;
    const c = Sim.bayCentre(b), r = { x: c.x - Sim.SIZE.parked / 2, y: c.y - Sim.SIZE.parked / 2, w: Sim.SIZE.parked, h: Sim.SIZE.parked };
    if (room.roles.some((x) => Sim.overlaps(Sim.rectFor(room.porters[x]), r))) continue;
    b.has = true; b.refillAt = null;
  }
  // empty trolleys left alone are wheeled away
  s.parked = s.parked.filter((t) => t.bags.length || t.emptySince === null || s.wt - t.emptySince < EMPTY_TROLLEY_S);
  // patience
  for (const l of s.lanes) {
    if (l.front && s.wt >= l.front.deadline) {
      room.events.push({ type: 'stormoff', lane: l.lane });
      nextFront(room, l);
      if (loseHeart(room)) return;
    }
  }
  if (s.served >= s.dials.quota) {
    room.phase = 'cleared'; room.phaseTicks = 0;
    room.events.push({ type: 'cleared', stage: room.stage });
    return;
  }
  if (s.wt >= s.dials.clock) {
    room.events.push({ type: 'timeup' });
    if (loseHeart(room)) return;
    room.phase = 'failed'; room.phaseTicks = 0;
  }
}

// Returns true if that was the last heart (the run is over).
function loseHeart(room) {
  room.hearts--;
  room.events.push({ type: 'heart', hearts: room.hearts });
  if (room.hearts > 0) return false;
  room.phase = 'over'; room.result = 'defeat';
  room.events.push({ type: 'run-over', result: 'defeat' });
  return true;
}

function step(room) {
  room.simTick++;
  if (room.phase !== 'playing') {
    discardInputs(room);
    if (room.phase === 'over') return;
    if (room.phase === 'cleared' && ++room.phaseTicks >= TICKS.clearedPause) {
      room.stage++;
      if (room.stage >= Run.STAGES.length) {
        room.phase = 'over'; room.result = 'victory';
        room.events.push({ type: 'run-over', result: 'victory' });
        return;
      }
      room.phase = 'playing';
      loadShift(room);
    } else if (room.phase === 'failed' && ++room.phaseTicks >= TICKS.failedPause) {
      room.phase = 'playing';
      loadShift(room); // try the shift again (a new layout roll)
    }
    return;
  }
  const s = room.shift;
  const w = world(room);
  for (const [role, inp] of nextSteps(room)) {
    const pl = room.players[role];
    if (inp) {
      pl.ack = inp.s;
      if (!s.started && (inp.d || inp.a)) s.started = true; // the shift starts when someone moves
    }
    Sim.step(w, room.porters[role], inp || { d: 0 });
    if (inp && inp.a && s.started) interact(room, role);
  }
  separate(room);
  if (s.started) stepShift(room);
}

function takeEvents(room) {
  const e = room.events;
  room.events = [];
  return e;
}

function snapshot(room) {
  const s = room.shift;
  const porter = (r) => {
    const p = room.porters[r];
    return { x: p.x, y: p.y, vx: p.vx, vy: p.vy, face: p.face, trolleys: p.trolleys.map((t) => ({ id: t.id, bags: t.bags.slice() })), ack: room.players[r].ack };
  };
  return {
    st: room.simTick, wt: s.wt, started: s.started, present: room.roles.filter((r) => room.players[r].socketId), phase: room.phase, result: room.result, mode: room.mode,
    stage: room.stage, stages: Run.STAGES.length, kind: s.kind, label: s.label, layout: s.def.id,
    hearts: room.hearts, maxHearts: room.maxHearts, served: s.served, quota: s.dials.quota, clock: s.dials.clock,
    speed: s.dials.speed, delay: s.dials.delay,
    porters: Object.fromEntries(room.roles.map((r) => [r, porter(r)])),
    parked: s.parked.map((t) => ({ id: t.id, x: t.x, y: t.y, bags: t.bags.slice() })),
    bays: s.bays.map((b) => ({ tx: b.tx, ty: b.ty, has: b.has, refillAt: b.refillAt })),
    bags: s.bags.map((b) => ({ id: b.id, key: b.key, d0: b.d0, t0: b.t0 })),
    lanes: s.lanes.map((l) => ({ lane: l.lane, tx: l.tx, ty: l.ty, front: l.front && { id: l.front.id, hue: l.front.hue, wants: l.front.wants, patience: l.front.patience, deadline: l.front.deadline }, queue: l.queue.map((q) => q.hue) })),
  };
}

module.exports = {
  PROTOCOL, ROLES, TICKS, MAX_WAIT, LAYOUTS, createRoom, loadShift, join, leave, isEmpty, queueInput, step, snapshot, takeEvents,
  interact, topUp, world, bagsNow, fronts,
};
