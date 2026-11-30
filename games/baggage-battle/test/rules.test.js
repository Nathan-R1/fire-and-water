// Baggage Battle rules: layouts, looks and orders, movement, the interact rules and a shift.

const test = require('node:test');
const assert = require('node:assert');
const Belt = require('../shared/belt');
const Sim = require('../shared/sim');
const Looks = require('../shared/looks');
const g = require('../server/room');
const Run = require('../server/run');
const { check } = require('../tools/beltcheck');
const { rng } = require('../server/rng');

const T = Belt.TILE;

let seq = 0;
// A room with everyone joined and started, stepped n ticks with these inputs per role.
function room(mode = 'coop', seed = 1) {
  const r = g.createRoom('TEST', { mode, seed });
  for (const role of r.roles) g.join(r, `sock-${role}`);
  r.shift.started = true;
  g.takeEvents(r);
  return r;
}
function tick(r, n = 1, inputs = {}) {
  for (let i = 0; i < n; i++) {
    for (const role of r.roles) g.queueInput(r, role, { s: ++seq, d: 0, a: false, ...(inputs[role] || {}) });
    g.step(r);
  }
}
const press = (r, role) => tick(r, 1, { [role]: { a: true } });
// Put a porter on foot or with trolleys at tile (tx, ty), facing `face`.
function place(r, role, tx, ty, face, trolleys = []) {
  Object.assign(r.porters[role], { x: (tx + 0.5) * T, y: (ty + 0.5) * T, vx: 0, vy: 0, face, trolleys });
}

test('every layout is a closed loop you can walk all round', () => {
  for (const def of g.LAYOUTS) {
    const { errors } = check(def);
    assert.deepEqual(errors, [], def.id);
  }
  assert.deepEqual([...new Set(g.LAYOUTS.map((l) => l.tier))].sort(), [1, 2, 3], 'a layout for every tier');
});

test('belt: bags move along the loop at belt speed and come back round', () => {
  const lvl = Belt.parse(g.LAYOUTS.find((l) => l.id === 'oval'));
  const bag = { d0: lvl.entry, t0: 0 };
  const a = Belt.bagAt(lvl, bag, 0, 1), b = Belt.bagAt(lvl, bag, 1, 1);
  assert.ok(Math.abs(Math.hypot(b.x - a.x, b.y - a.y) - T) < 0.01, 'one tile in a second at 1 tile/s');
  const lap = Belt.bagAt(lvl, bag, lvl.len / T, 1);
  assert.ok(Math.hypot(lap.x - a.x, lap.y - a.y) < 0.01, 'back where it started after a lap');
  assert.throws(() => Belt.parse({ id: 'x', rows: ['#'.repeat(32)] }), /32×15/);
});

test('looks: an order matches exactly those bags, nothing extra or missing', () => {
  const wants = [{ key: 'green', n: 2 }, { key: 'red.cross.grey', n: 1 }];
  assert.ok(Looks.matches(['green', 'red.cross.grey', 'green'], wants));
  assert.ok(!Looks.matches(['green', 'red.cross.grey'], wants), 'one short');
  assert.ok(!Looks.matches(['green', 'green', 'red.cross.grey', 'blue'], wants), 'one extra');
  assert.ok(!Looks.matches(['green', 'green', 'grey.cross.red'], wants), 'the look-alike is a different bag');
  const r = rng(3);
  assert.equal(Looks.palette(1, r).length, 3, 'shift 1: three plain colours');
  assert.ok(Looks.palette(3, r).some((k) => k.includes('.')), 'patterns later');
});

test('movement: 4-way, quicker on foot than pushing a loaded trolley; walls and the belt stop you', () => {
  const r = room('solo');
  place(r, 'p1', 2, 3, 4);
  tick(r, 30, { p1: { d: 4 } });
  const foot = r.porters.p1.x;
  place(r, 'p1', 2, 3, 4, [{ id: 99, bags: ['red', 'red', 'red'] }]);
  tick(r, 30, { p1: { d: 4 } });
  assert.ok(r.porters.p1.x < foot - 0.5 * T, 'slower with a full trolley');
  place(r, 'p1', 12, 3, 2); // column 12: belt, not a walkway
  tick(r, 120, { p1: { d: 2 } });
  const p = r.porters.p1;
  assert.ok(p.y + Sim.SIZE.foot / 2 <= 5 * T + 0.01, 'stopped by the belt (row 5)');
});

test('the run: 10 stages, harder as it goes; solo is gentler', () => {
  assert.deepEqual(Run.STAGES, ['shift', 'shift', 'shift', 'shift', 'boss1', 'shift', 'shift', 'shift', 'shift', 'boss2']);
  const a = Run.dials(0), b = Run.dials(8);
  assert.ok(b.speed > a.speed && b.quota > a.quota && b.patience < a.patience && b.lanes > a.lanes);
  const solo = Run.dials(3, 'solo'), coop = Run.dials(3);
  assert.ok(solo.quota < coop.quota && solo.patience > coop.patience);
});

test('take a trolley from a bay; the bay refills after its delay', () => {
  const r = room('solo');
  const bay = r.shift.bays[0];
  place(r, 'p1', bay.tx, bay.ty + 1, 1);
  press(r, 'p1');
  assert.equal(r.porters.p1.trolleys.length, 1, 'took it');
  assert.equal(bay.has, false);
  tick(r, 20, { p1: { d: 2 } }); // step back out of the bay
  tick(r, Math.ceil(r.shift.dials.delay * 60));
  assert.equal(bay.has, true, `refilled after ${r.shift.dials.delay}s`);
});

test('load a matching bag off the belt, hand the trolley over: the passenger takes it and you are on foot', () => {
  const r = room('solo');
  const s = r.shift;
  const lane = s.lanes[0];
  lane.front.wants = [{ key: 'red', n: 1 }];
  // a red bag right in front of a porter standing below the top belt edge
  s.bags = [];
  place(r, 'p1', 12, 4, 2, [{ id: 50, bags: [] }]);
  const F = Sim.frontPoint(r.porters.p1);
  const near = Belt.nearestD(s.lvl, F.x, F.y);
  s.bags.push({ id: 77, key: 'red', d0: near.d - s.dials.speed * T * (1 / 60), t0: s.wt });
  press(r, 'p1');
  assert.deepEqual(r.porters.p1.trolleys[0].bags, ['red'], 'loaded');
  assert.ok(!s.bags.some((b) => b.id === 77));
  // hand over: stand above the lane's front spot facing down
  place(r, 'p1', lane.tx, lane.ty - 1, 2, r.porters.p1.trolleys);
  const before = lane.front.id;
  press(r, 'p1');
  assert.equal(s.served, 1);
  assert.equal(r.porters.p1.trolleys.length, 0, 'the passenger wheeled the trolley away');
  assert.notEqual(lane.front.id, before, 'the next passenger stepped up');
  const ev = g.takeEvents(r).map((e) => e.type);
  assert.ok(ev.includes('served'));
});

test('wrong bags are refused and cost nothing but time', () => {
  const r = room('solo');
  const lane = r.shift.lanes[0];
  lane.front.wants = [{ key: 'red', n: 1 }];
  const hearts = r.hearts;
  place(r, 'p1', lane.tx, lane.ty - 1, 2, [{ id: 5, bags: ['blue'] }]);
  press(r, 'p1');
  assert.equal(r.shift.served, 0);
  assert.equal(r.porters.p1.trolleys.length, 1, 'still yours');
  assert.equal(r.hearts, hearts);
  assert.ok(g.takeEvents(r).some((e) => e.type === 'refused'));
});

test('leave a trolley anywhere and take it back; an empty one left alone is wheeled away', () => {
  const r = room('solo');
  place(r, 'p1', 15, 11, 3, [{ id: 8, bags: ['green'] }]);
  press(r, 'p1');
  assert.equal(r.porters.p1.trolleys.length, 0);
  assert.equal(r.shift.parked.length, 1);
  press(r, 'p1');
  assert.deepEqual(r.porters.p1.trolleys.map((t) => t.bags), [['green']], 'took it back, bags and all');
  r.porters.p1.trolleys[0].bags = [];
  press(r, 'p1');
  tick(r, 16 * 60);
  assert.equal(r.shift.parked.length, 0, 'wheeled away');
});

test('put a bag back on the belt', () => {
  const r = room('solo');
  r.shift.bags = []; r.shift.chute = []; r.shift.palette = ['blue'];
  place(r, 'p1', 12, 4, 2, [{ id: 9, bags: ['red'] }]);
  press(r, 'p1');
  assert.deepEqual(r.porters.p1.trolleys[0].bags, []);
  assert.ok(r.shift.bags.some((b) => b.key === 'red'));
});

test('solo: hook a second trolley on and push the pair; a passenger takes the one with their order', () => {
  const r = room('solo');
  const s = r.shift;
  s.parked.push({ id: 30, x: 16.5 * T, y: 11.5 * T, bags: ['blue'], emptySince: null });
  place(r, 'p1', 15, 11, 4, [{ id: 31, bags: ['red'] }]);
  press(r, 'p1');
  assert.equal(r.porters.p1.trolleys.length, 2, 'hooked');
  const lane = s.lanes[0];
  lane.front.wants = [{ key: 'blue', n: 1 }];
  place(r, 'p1', lane.tx, lane.ty - 1, 2, r.porters.p1.trolleys);
  const t = Sim.interactTarget(g.world(r), r.porters.p1, { solo: true, fronts: g.fronts(r) });
  if (t.kind === 'handover') {
    press(r, 'p1');
    assert.equal(s.served, 1);
    assert.deepEqual(r.porters.p1.trolleys.map((x) => x.bags), [['red']], 'kept the other trolley');
  } else {
    assert.fail(`expected a handover, got ${t.kind}`);
  }
});

test('co-op porters can\'t hook two trolleys', () => {
  const r = room('coop');
  r.shift.parked.push({ id: 30, x: 16.5 * T, y: 11.5 * T, bags: [], emptySince: 0 });
  place(r, 'p1', 15, 11, 4, [{ id: 31, bags: [] }]);
  place(r, 'p2', 25, 3, 2);
  const t = Sim.interactTarget(g.world(r), r.porters.p1, { solo: false, fronts: g.fronts(r) });
  assert.notEqual(t.kind, 'hook');
  press(r, 'p1');
  assert.ok(r.porters.p1.trolleys.length < 2, 'no pair');
});

test('every front passenger\'s order can be filled from the belt, chute and trolleys', () => {
  for (let seed = 1; seed <= 20; seed++) {
    const r = room('coop', seed);
    tick(r, 600);
    const s = r.shift;
    const supply = new Map();
    for (const k of [...s.bags.map((b) => b.key), ...s.chute]) supply.set(k, (supply.get(k) || 0) + 1);
    for (const l of s.lanes) for (const w of l.front.wants) {
      assert.ok((supply.get(w.key) || 0) >= w.n, `seed ${seed}: ${w.n}× ${w.key}`);
      supply.set(w.key, supply.get(w.key) - w.n);
    }
  }
});

test('patience: a passenger who waits too long storms off and costs a heart; the quota clears the shift', () => {
  const r = room('solo');
  const lane = r.shift.lanes[0];
  lane.front.deadline = r.shift.wt + 0.05;
  tick(r, 5);
  assert.equal(r.hearts, Run.HEARTS - 1);
  r.shift.served = r.shift.dials.quota;
  tick(r, 1);
  assert.equal(r.phase, 'cleared');
  tick(r, g.TICKS.clearedPause + 1);
  assert.equal(r.phase, 'drops', 'the drop screen');
  g.pick(r, 'p1', { kind: 'personal', id: r.drops.personal.p1[0] });
  assert.equal(r.stage, 1);
  assert.equal(r.phase, 'playing');
});

test('time up costs a heart and replays the shift; no hearts left ends the run', () => {
  const r = room('solo');
  r.hearts = 2;
  const patient = () => { for (const l of r.shift.lanes) l.front.deadline = 1e9; };
  patient();
  r.shift.wt = r.shift.dials.clock;
  tick(r, 1);
  assert.equal(r.hearts, 1);
  assert.equal(r.phase, 'failed');
  tick(r, g.TICKS.failedPause + 1);
  assert.equal(r.stage, 0, 'same shift again');
  r.shift.started = true;
  patient();
  r.shift.wt = r.shift.dials.clock;
  tick(r, 1);
  assert.equal(r.phase, 'over');
  assert.equal(r.result, 'defeat');
});

test('the shift waits for someone to move', () => {
  const r = g.createRoom('WAIT', { mode: 'solo', seed: 2 });
  g.join(r, 'x');
  tick(r, 120);
  assert.equal(r.shift.wt, 0);
  tick(r, 1, { p1: { d: 2 } });
  tick(r, 60);
  assert.ok(r.shift.wt > 0.9);
});

test('interact reaches sideways: load a bag beside you, hand over to a passenger beside you', () => {
  const r = room('solo');
  const s = r.shift;
  s.bags = [];
  // facing left along the top belt edge (it's below): the bag is beside, not in front
  place(r, 'p1', 12, 4, 3, [{ id: 50, bags: [] }]);
  s.bags.push({ id: 81, key: 'red', d0: s.lvl.index.get('12,5') * T - s.speed * T / 60, t0: s.wt });
  press(r, 'p1');
  assert.deepEqual(r.porters.p1.trolleys[0].bags, ['red'], 'loaded from the side');
  const lane = s.lanes[0];
  lane.front.wants = [{ key: 'red', n: 1 }];
  place(r, 'p1', lane.tx + 1, lane.ty, 1, r.porters.p1.trolleys); // beside the passenger, facing up
  press(r, 'p1');
  assert.equal(s.served, 1, 'handed over from the side');
});

test('hold interact 2 s to drop the top bag off your trolley; letting go starts again', () => {
  const r = room('solo');
  place(r, 'p1', 15, 11, 3, [{ id: 60, bags: ['red', 'blue'] }]);
  tick(r, 60, { p1: { h: true } });
  tick(r, 1);
  tick(r, 90, { p1: { h: true } });
  assert.deepEqual(r.porters.p1.trolleys[0].bags, ['red', 'blue'], 'let go after 1 s: nothing yet');
  tick(r, 30, { p1: { h: true } });
  assert.deepEqual(r.porters.p1.trolleys[0].bags, ['red'], 'held 2 s: the top bag dropped');
  tick(r, 120, { p1: { h: true } });
  assert.deepEqual(r.porters.p1.trolleys[0].bags, [], 'keep holding: the next one');
  assert.ok(g.takeEvents(r).some((e) => e.type === 'dropbag'));
});

test('lane spots with nobody in them are open floor; a passenger blocks their spot', () => {
  const r = room('solo');
  const s = r.shift;
  const used = new Set(s.lanes.map((l) => l.tx));
  const empty = s.lvl.lanes.find((l) => !used.has(l.tx));
  assert.ok(empty, 'this shift leaves a lane spot empty');
  place(r, 'p1', empty.tx, empty.ty - 1, 2);
  tick(r, 40, { p1: { d: 2 } });
  assert.ok(r.porters.p1.y > (empty.ty + 0.2) * T, 'walked into the empty spot');
  const lane = s.lanes[0];
  place(r, 'p1', lane.tx, lane.ty - 1, 2);
  tick(r, 40, { p1: { d: 2 } });
  assert.ok(r.porters.p1.y < lane.ty * T, 'stopped by the passenger');
});
