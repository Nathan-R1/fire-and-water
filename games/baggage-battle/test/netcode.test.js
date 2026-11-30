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
    const world = () => ({ lvl: r.shift.lvl, parked: r.shift.parked, bays: r.shift.bays });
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
