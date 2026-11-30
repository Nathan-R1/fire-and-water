// The client predicts its own porter by replaying un-acked inputs on the server's state.
// That only works if the server applies exactly one step per input, in order, and waits
// for late inputs rather than guessing. These tests check that contract.

const test = require('node:test');
const assert = require('node:assert');
const Sim = require('../shared/sim');
const g = require('../server/room');
const { rng } = require('../server/rng');

function setup(seed) {
  const r = g.createRoom('NET', { mode: 'solo', seed });
  g.join(r, 'sock');
  g.takeEvents(r);
  return r;
}

test('queueInput rejects bad and out-of-order messages', () => {
  const r = setup(1);
  g.queueInput(r, 'p1', { s: 1, d: 2, a: false });
  g.queueInput(r, 'p1', { s: 1, d: 2 });  // duplicate
  g.queueInput(r, 'p1', { s: 0, d: 2 });  // old
  g.queueInput(r, 'p1', { s: 2, d: 9 });  // bad direction
  g.queueInput(r, 'p1', { s: 2.5, d: 1 }); // bad seq
  g.queueInput(r, 'p1', null);
  g.queueInput(r, 'nobody', { s: 3, d: 1 });
  assert.equal(r.players.p1.queue.length, 1);
});

test('a late input makes the porter wait, not keep walking', () => {
  const r = setup(2);
  g.queueInput(r, 'p1', { s: 1, d: 2, a: false });
  g.step(r);
  const y = r.porters.p1.y;
  for (let i = 0; i < 10; i++) g.step(r); // no inputs arrive
  assert.equal(r.porters.p1.y, y, 'held still while waiting');
});

// Inputs reach the server in order but with random delays (in ticks), and in bursts; the client
// predicts each one the moment it sends it. Whenever the server acks input k, the
// server's porter must be exactly where the client predicted it after input k.
for (const seed of [3, 4, 5]) {
  test(`prediction matches the server exactly under jitter (seed ${seed})`, () => {
    const r = setup(seed);
    const rand = rng(seed * 97);
    const world = () => ({ lvl: r.shift.lvl, parked: r.shift.parked, bays: r.shift.bays, lanes: r.shift.lanes });
    const me = JSON.parse(JSON.stringify(r.porters.p1));
    const predicted = new Map();
    const inflight = []; // [arrival tick, input]
    let tick = 0, seq = 0, d = 0, checked = 0, lastArrival = 0;
    for (; tick < 900; tick++) {
      if (rand() < 0.08) d = Math.floor(rand() * 5);
      const inp = { s: ++seq, d, a: false };
      Sim.step(world(), me, inp);
      predicted.set(seq, { x: me.x, y: me.y });
      // a websocket keeps order: a delayed input holds up the ones behind it (a burst)
      const delay = rand() < 0.1 ? 10 + Math.floor(rand() * 10) : Math.floor(rand() * 4);
      lastArrival = Math.max(lastArrival, tick + delay);
      inflight.push([lastArrival, inp]);
      while (inflight.length && inflight[0][0] <= tick) g.queueInput(r, 'p1', inflight.shift()[1]);
      const ack0 = r.players.p1.ack;
      g.step(r);
      const ack = r.players.p1.ack;
      if (ack !== ack0) {
        const p = predicted.get(ack);
        assert.ok(Math.abs(p.x - r.porters.p1.x) < 1e-9 && Math.abs(p.y - r.porters.p1.y) < 1e-9, `input ${ack}: predicted (${p.x},${p.y}) vs server (${r.porters.p1.x},${r.porters.p1.y})`);
        checked++;
      }
    }
    assert.ok(checked > 400, `checked ${checked} acks`);
  });
}

// Interacts are predicted with the same shared code. The client here does what the real
// one does: sends an input each tick and applies it to its predicted world at once;
// rebuilds that world from every snapshot (which arrive late, in order) and replays its
// un-acked inputs. Taking trolleys from bays, leaving them and taking them back
// (nothing contested, nothing time-dependent) must come out exactly as the server's.
for (const seed of [6, 7, 8]) {
  test(`interacts are predicted exactly: take, leave, retake (seed ${seed})`, () => {
    const Actions = require('../shared/actions');
    const r = setup(seed);
    r.shift.delay = 1e6; // no refills mid-test: the client couldn't know when they land
    const lvl = r.shift.lvl;
    const rand = rng(seed * 31);
    const state = (p, w) => JSON.stringify({ x: p.x, y: p.y, t: p.trolleys.map((t) => t.bags.length), parked: w.parked.map((t) => [t.x, t.y]), bays: w.bays.map((b) => b.has) });
    const snapsInFlight = [];
    const pending = [];
    let { world, me } = Actions.fromSnapshot(g.snapshot(r), lvl, 'p1');
    const predicted = new Map();
    let seq = 0, d = 0, a = false, interacts = 0, checked = 0, lastArrival = 0;
    const bot = (() => {
      let phase = 'toBay', bayI = Math.floor(rand() * r.shift.bays.length), t0 = 0;
      const go = (next) => { phase = next; t0 = -1; };
      return {
        next(p, tick) {
          if (t0 < 0) t0 = tick;
          const bay = r.shift.bays[bayI], bx = (bay.tx + 0.5) * 40;
          if (phase === 'toBay') {
            if (Math.abs(p.x - bx) > 4) return { d: p.x < bx ? 4 : 3, a: false };
            if (p.face !== 1) return { d: 1, a: false };
            go('take'); return { d: 0, a: true };
          }
          if (phase === 'take') { go('away'); return { d: 0, a: false }; }
          if (phase === 'away') { if (tick - t0 < 25) return { d: tick - t0 < 10 ? 2 : 4, a: false }; go('leave'); return { d: 0, a: true }; }
          if (phase === 'leave') { go('retake'); return { d: 0, a: false }; }
          if (phase === 'retake') { go('back'); return { d: 0, a: true }; }
          if (phase === 'back') { if (tick - t0 < 20) return { d: 3, a: false }; go('drop'); return { d: 0, a: true }; }
          bayI = Math.floor(rand() * r.shift.bays.length); go('toBay'); return { d: 1, a: false };
        },
      };
    })();
    const inflight = [];
    for (let tick = 0; tick < 800; tick++) {
      // a scripted porter (deciding from what it predicts, like a player): walk under a bay,
      // take its trolley, push it right, leave it, take it back, push it left, leave it
      ({ d, a } = bot.next(me, tick));
      const inp = { s: ++seq, d, a };
      pending.push(inp);
      Actions.apply(world, me, inp);
      predicted.set(seq, state(me, world));
      const delay = rand() < 0.1 ? 8 + Math.floor(rand() * 8) : Math.floor(rand() * 3);
      lastArrival = Math.max(lastArrival, tick + delay);
      inflight.push([lastArrival, inp]);
      while (inflight.length && inflight[0][0] <= tick) g.queueInput(r, 'p1', inflight.shift()[1]);
      const ack0 = r.players.p1.ack;
      g.step(r);
      if (a) interacts++;
      const ack = r.players.p1.ack;
      if (ack !== ack0) {
        const s = g.snapshot(r);
        assert.equal(state(r.porters.p1, { parked: s.parked, bays: s.bays }), predicted.get(ack), `input ${ack}`);
        checked++;
      }
      // snapshots every 2 ticks, arriving 3 ticks later; reconcile like the client
      if (tick % 2 === 0) snapsInFlight.push([tick + 3, JSON.parse(JSON.stringify(g.snapshot(r)))]);
      while (snapsInFlight.length && snapsInFlight[0][0] <= tick) {
        const snap = snapsInFlight.shift()[1];
        ({ world, me } = Actions.fromSnapshot(snap, lvl, 'p1'));
        while (pending.length && pending[0].s <= snap.porters.p1.ack) pending.shift();
        for (const p of pending) Actions.apply(world, me, p);
      }
    }
    const takes = g.takeEvents(r).filter((e) => e.type === 'take' || e.type === 'leave').length;
    assert.ok(takes >= 3, `exercised ${takes} takes and leaves (${interacts} presses)`);
    assert.ok(checked > 300);
  });
}

test('a contested trolley: both reach for the last one in a bay; the loser\'s prediction corrects', () => {
  const Actions = require('../shared/actions');
  const r = g.createRoom('BOTH', { mode: 'coop', seed: 9 });
  g.join(r, 'a'); g.join(r, 'b');
  r.shift.started = true;
  const T = 40, bay = r.shift.bays[0];
  for (const role of ['p1', 'p2']) Object.assign(r.porters[role], { x: (bay.tx + 0.5) * T, y: (bay.ty + 1.5) * T, face: 1, trolleys: [] });
  r.porters.p2.x += 0.2 * T;
  const snap = JSON.parse(JSON.stringify(g.snapshot(r)));
  // p2 predicts taking it…
  const mine = Actions.fromSnapshot(snap, r.shift.lvl, 'p2');
  Actions.apply(mine.world, mine.me, { s: 1, d: 0, a: true });
  assert.equal(mine.me.trolleys.length, 1, 'p2 sees itself take it at once');
  // …but p1's press reaches the server first
  g.queueInput(r, 'p1', { s: 1, d: 0, a: true });
  g.queueInput(r, 'p2', { s: 1, d: 0, a: true });
  g.step(r);
  assert.equal(r.porters.p1.trolleys.length, 1);
  assert.equal(r.porters.p2.trolleys.length, 0, 'the server gave it to p1');
  const after = Actions.fromSnapshot(JSON.parse(JSON.stringify(g.snapshot(r))), r.shift.lvl, 'p2');
  assert.equal(after.me.trolleys.length, 0, 'p2\'s next reconcile shows it with p1');
});

test('hold-to-drop is predicted exactly', () => {
  const Actions = require('../shared/actions');
  const r = setup(11);
  r.shift.started = true;
  Object.assign(r.porters.p1, { x: 15.5 * 40, y: 11.5 * 40, trolleys: [{ id: 1, bags: ['red', 'green'] }] });
  const { world, me } = Actions.fromSnapshot(JSON.parse(JSON.stringify(g.snapshot(r))), r.shift.lvl, 'p1');
  let seq = 0;
  for (let i = 0; i < 150; i++) {
    const inp = { s: ++seq, d: 0, a: false, h: i < 130 };
    Actions.apply(world, me, inp);
    g.queueInput(r, 'p1', inp);
    g.step(r);
    assert.deepEqual(me.trolleys[0].bags, r.porters.p1.trolleys[0].bags, `tick ${i}`);
  }
  assert.deepEqual(me.trolleys[0].bags, ['red']);
});
