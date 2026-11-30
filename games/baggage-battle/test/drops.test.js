// Drops: offers by rarity, the drop screen, passives and actives (and predicting them).

const test = require('node:test');
const assert = require('node:assert');
const Belt = require('../shared/belt');
const Sim = require('../shared/sim');
const Drops = require('../shared/drops');
const Actions = require('../shared/actions');
const g = require('../server/room');
const Run = require('../server/run');

const T = Belt.TILE;
let seq = 0;
function room(mode = 'coop', seed = 1) {
  const r = g.createRoom('DROP', { mode, seed });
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
const place = (r, role, tx, ty, face, trolleys = []) => Object.assign(r.porters[role], { x: (tx + 0.5) * T, y: (ty + 0.5) * T, vx: 0, vy: 0, face, trolleys });
// Clear a shift and get to the drop screen.
function toDrops(r) {
  r.shift.served = r.shift.dials.quota;
  tick(r, g.TICKS.clearedPause + 2);
  assert.equal(r.phase, 'drops');
}

test('the catalogue: personal drops in three tiers, team drops from bosses, every one described', () => {
  const tiers = new Set(Drops.LIST.filter((d) => d.scope === 'personal').map((d) => d.rarity));
  assert.deepEqual([...tiers].sort(), ['common', 'rare', 'uncommon']);
  assert.ok(Drops.LIST.filter((d) => d.scope === 'team').length >= 5);
  for (const d of Drops.LIST) {
    assert.ok(d.name && d.desc && d.icon, d.id);
    if (d.kind === 'active') assert.ok(d.uses === 'shift' || (d.uses === 'cooldown' && d.cooldown > 0), d.id);
  }
  assert.ok(Drops.LIST.some((d) => d.kind === 'active') && Drops.LIST.some((d) => d.kind === 'passive'));
});

test('after a shift each porter picks 1 of 2 personal drops; the next shift starts once both have', () => {
  const r = room('coop', 2);
  toDrops(r);
  for (const role of r.roles) {
    assert.equal(r.drops.personal[role].length, 2);
    for (const id of r.drops.personal[role]) assert.equal(Drops.BY_ID[id].scope, 'personal');
    assert.ok(r.drops.personal[role].every((id) => Drops.BY_ID[id].rarity !== 'rare'), 'no rares after a normal shift');
  }
  assert.equal(r.drops.team, null, 'team drops only from bosses');
  assert.equal(g.pick(r, 'p1', { kind: 'personal', id: 'nope' }), false);
  g.pick(r, 'p1', { kind: 'personal', id: r.drops.personal.p1[0] });
  assert.equal(r.phase, 'drops', 'waiting for p2');
  g.pick(r, 'p2', { kind: 'personal', id: r.drops.personal.p2[1] });
  assert.equal(r.phase, 'playing');
  assert.equal(r.stage, 1);
  assert.equal(r.items.personal.p1.length, 1);
});

test('more of the clock left: more uncommon offers', () => {
  let fast = 0, slow = 0;
  for (let seed = 1; seed <= 40; seed++) {
    for (const [left, add] of [[0.95, (n) => { fast += n; }], [0.02, (n) => { slow += n; }]]) {
      const r = room('solo', seed);
      r.shift.wt = r.shift.dials.clock * (1 - left);
      for (const l of r.shift.lanes) l.front.deadline = 1e9;
      toDrops(r);
      add(r.drops.personal.p1.filter((id) => Drops.BY_ID[id].rarity === 'uncommon').length);
    }
  }
  assert.ok(fast > slow * 2, `fast ${fast} vs slow ${slow}`);
});

test('after a boss: rare personal drops, and a team drop the two of you vote on', () => {
  const r = room('coop', 3);
  r.stage = 4; g.loadShift(r); r.shift.started = true;
  toDrops(r);
  assert.ok(r.drops.boss);
  for (const role of r.roles) assert.ok(r.drops.personal[role].every((id) => Drops.BY_ID[id].rarity === 'rare'));
  assert.equal(r.drops.team.length, 2);
  const [a, b] = r.drops.team;
  g.pick(r, 'p1', { kind: 'team', id: a });
  g.pick(r, 'p2', { kind: 'team', id: b });
  assert.ok([a, b].includes(r.drops.teamPick), 'a split vote is settled at random');
  assert.ok(g.takeEvents(r).some((e) => e.type === 'vote-split'));
  for (const role of r.roles) g.pick(r, role, { kind: 'personal', id: r.drops.personal[role][0] });
  assert.equal(r.stage, 5);
});

test('solo never gets co-op-only drops; non-stacking drops aren\'t offered twice', () => {
  const r = room('solo', 4);
  for (let k = 0; k < 30; k++) {
    for (const id of g.offer(r, 'p1', 'personal', 2, ['uncommon', 'rare'])) assert.ok(!Drops.BY_ID[id].coop, id);
  }
  g.grant(r, 'charm', 'p1');
  for (let k = 0; k < 30; k++) assert.ok(!g.offer(r, 'p1', 'personal', 2, ['uncommon']).includes('charm'));
  g.grant(r, 'turbo', 'p1');
  let seen = false;
  for (let k = 0; k < 30; k++) if (g.offer(r, 'p1', 'personal', 2, ['common']).includes('turbo')) seen = true;
  assert.ok(seen, 'Turbo Wheels stacks, so it stays on offer');
});

test('passives: Bigger Trolley, Turbo Wheels, Running Shoes, Grabber Arm change your porter', () => {
  const r = room('solo', 5);
  for (const id of ['bigger', 'turbo', 'turbo', 'shoes', 'grabber']) g.grant(r, id, 'p1');
  const p = r.porters.p1;
  assert.equal(p.cap, 4);
  assert.ok(Math.abs(p.speedMul - 1.3) < 1e-9);
  assert.ok(Math.abs(p.footMul - 1.2) < 1e-9);
  assert.equal(p.reach, 1.4 * T);
  g.loadShift(r);
  assert.equal(r.porters.p1.cap, 4, 'kept in the next shift');
});

test('team passives: Slow Belt, Trolley Wrangler and Free Wi-Fi apply from the next shift; Extra Staff adds a heart', () => {
  const r = room('solo', 6);
  const base = { ...r.shift };
  for (const id of ['slowbelt', 'wrangler', 'wifi']) g.grant(r, id, null);
  g.loadShift(r);
  assert.ok(Math.abs(r.shift.speed - base.dials.speed * 0.85) < 1e-9);
  assert.equal(r.shift.delay, r.shift.dials.delay / 2);
  assert.equal(r.shift.lanes[0].front.patience, r.shift.dials.patience * 1.25);
  const max = r.maxHearts;
  r.hearts = 2;
  g.grant(r, 'staff', null);
  assert.equal(r.maxHearts, max + 1);
  assert.equal(r.hearts, max + 1);
});

test('actives fire on interact only when you\'re on foot with nothing else to do', () => {
  const r = room('solo', 7);
  g.grant(r, 'sprint', 'p1');
  assert.equal(r.items.equip.p1, r.items.personal.p1[0].uid, 'equipped when it\'s your first active');
  const bay = r.shift.bays[0];
  place(r, 'p1', bay.tx, bay.ty + 1, 1);
  press(r, 'p1');
  assert.equal(r.porters.p1.trolleys.length, 1, 'next to a bay: interact takes the trolley, not the active');
  assert.equal(r.porters.p1.sprintT, 0);
  place(r, 'p1', 15, 11, 3);
  press(r, 'p1');
  assert.ok(r.porters.p1.sprintT > 0, 'on foot, nothing around: Sprint');
  press(r, 'p1');
  assert.ok(g.takeEvents(r).filter((e) => e.type === 'active').length === 1, 'then it cools down');
});

test('Dash, Recall, Trolley Call, Beacon', () => {
  const r = room('coop', 8);
  for (const id of ['dash', 'recall', 'call', 'beacon']) g.grant(r, id, 'p1');
  const use = (id) => { g.equip(r, 'p1', r.items.personal.p1.find((i) => i.id === id).uid); press(r, 'p1'); };
  place(r, 'p1', 6, 11, 4);
  place(r, 'p2', 25, 3, 2);
  use('dash');
  tick(r, 20);
  assert.ok(r.porters.p1.x > 8.5 * T, `dashed (${(r.porters.p1.x / T).toFixed(1)})`);
  use('recall');
  assert.deepEqual([r.porters.p1.x, r.porters.p1.y], [r.porters.p1.home.x, r.porters.p1.home.y]);
  place(r, 'p1', 15, 11, 4);
  const parked = r.shift.parked.length;
  use('call');
  assert.equal(r.shift.parked.length, parked + 1, 'a trolley rolled up');
  place(r, 'p1', 6, 11, 4);
  use('beacon');
  assert.ok(Math.hypot(r.porters.p1.x - r.porters.p2.x, r.porters.p1.y - r.porters.p2.y) < T, 'next to p2');
  use('recall');
  assert.notDeepEqual([r.porters.p1.x, r.porters.p1.y], [r.porters.p1.home.x, r.porters.p1.home.y], 'Recall is once per shift');
});

test('team actives: Belt Brake stops the belt for 5 s; Coffee Round refills patience; either of you can use them', () => {
  const r = room('coop', 9);
  g.grant(r, 'brake', null); g.grant(r, 'coffee', null);
  assert.ok(r.items.equip.p1 && r.items.equip.p2, 'equipped for both');
  const s = r.shift;
  const bag = s.bags[0];
  place(r, 'p1', 15, 11, 3);
  place(r, 'p2', 2, 3, 2);
  g.equip(r, 'p1', r.items.team.find((i) => i.id === 'brake').uid);
  press(r, 'p1');
  const at = Belt.bagD(bag, s.wt, s.speed, s.pauses);
  tick(r, 120);
  assert.ok(Math.abs(Belt.bagD(bag, s.wt, s.speed, s.pauses) - at) < 1e-6, 'bags stand still');
  tick(r, 4 * 60);
  assert.ok(Belt.bagD(bag, s.wt, s.speed, s.pauses) > at + T, 'and move again after 5 s');
  for (const l of s.lanes) l.front.deadline = s.wt + 1;
  g.equip(r, 'p2', r.items.team.find((i) => i.id === 'coffee').uid);
  press(r, 'p2');
  for (const l of s.lanes) assert.ok(l.front.deadline > s.wt + l.front.patience - 1, 'patience refilled');
  assert.equal(r.items.team.find((i) => i.id === 'coffee').ready, false, 'used up for the team this shift');
});

test('actives recharge every shift; Afterburner halves cooldowns', () => {
  const r = room('solo', 10);
  g.grant(r, 'recall', 'p1'); g.grant(r, 'afterburner', 'p1');
  const it = r.items.personal.p1[0];
  it.ready = false;
  g.loadShift(r);
  assert.equal(it.ready, true);
  assert.equal(r.porters.p1.coolMul, 0.5);
});

test('Charm: front passengers near you lose patience half as fast', () => {
  const r = room('solo', 11);
  g.grant(r, 'charm', 'p1');
  const lane = r.shift.lanes[0];
  place(r, 'p1', lane.tx, lane.ty - 1, 2);
  const left0 = lane.front.deadline - r.shift.wt;
  tick(r, 120);
  const left1 = lane.front.deadline - r.shift.wt;
  assert.ok(Math.abs((left0 - left1) - 1) < 0.05, `drained ${(left0 - left1).toFixed(2)} s in 2 s`);
});

test('the client predicts actives exactly: Dash and Sprint from a snapshot', () => {
  const r = room('solo', 12);
  g.grant(r, 'dash', 'p1'); g.grant(r, 'sprint', 'p1');
  place(r, 'p1', 6, 11, 4);
  for (const id of ['dash', 'sprint']) {
    g.equip(r, 'p1', r.items.personal.p1.find((i) => i.id === id).uid);
    const snap = JSON.parse(JSON.stringify(g.snapshot(r)));
    const { world, me } = Actions.fromSnapshot(snap, r.shift.lvl, 'p1');
    const inputs = [{ d: 0, a: true }, ...Array.from({ length: 40 }, () => ({ d: 4, a: false }))];
    for (const inp of inputs) {
      const msg = { s: ++seq, ...inp };
      Actions.apply(world, me, { ...msg, wt: r.shift.wt + Sim.DT });
      g.queueInput(r, 'p1', msg);
      g.step(r);
    }
    assert.ok(Math.abs(me.x - r.porters.p1.x) < 1e-9 && Math.abs(me.y - r.porters.p1.y) < 1e-9, `${id}: predicted ${me.x} vs server ${r.porters.p1.x}`);
    tick(r, 600); // cool down
    place(r, 'p1', 6, 11, 4);
  }
});

test('a player who leaves on the drop screen gets their first option, so nobody is stuck', () => {
  const r = room('coop', 13);
  toDrops(r);
  g.pick(r, 'p1', { kind: 'personal', id: r.drops.personal.p1[0] });
  g.leave(r, 'sock-p2');
  tick(r, 1);
  assert.equal(r.phase, 'playing');
  assert.equal(r.items.personal.p2.length, 1);
});

test('the run still ends in victory after the last boss (no drops then)', () => {
  const r = room('solo', 14);
  r.stage = Run.STAGES.length - 1; g.loadShift(r); r.shift.started = true;
  r.shift.served = r.shift.dials.quota;
  tick(r, g.TICKS.clearedPause + 2);
  assert.equal(r.phase, 'over');
  assert.equal(r.result, 'victory');
});
