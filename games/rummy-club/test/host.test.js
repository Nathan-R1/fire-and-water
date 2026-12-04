// The host (server/host.js) through fake connections: what socket.io does online and the
// in-browser build does on GitHub Pages.
const test = require('node:test');
const assert = require('node:assert');
const { createHost } = require('../server/host');
const game = require('../server/room');

function conn(host, id) {
  const handlers = {}, got = [];
  const c = { id, emit: (name, data) => got.push([name, data]), on: (name, fn) => { handlers[name] = fn; }, kick: (msg) => got.push(['kicked', msg]) };
  host.connect(c);
  return { send: (name, data) => handlers[name] && handlers[name](data), got, last: (name) => [...got].reverse().find((x) => x[0] === name)?.[1] };
}

test('host: join a solo room, get a view, play a move', () => {
  const host = createHost({ log: () => {} });
  const a = conn(host, 'a');
  a.send('join', { code: 'SOLO', mode: 'solo', v: game.PROTOCOL });
  assert.equal(a.last('joined').role, 'p1');
  const s = a.last('state');
  assert.equal(s.mode, 'solo');
  assert.equal(s.combat.hand.length, game.HAND);
  a.send('draw');
  assert.equal(a.last('state').combat.hand.length, game.HAND + 1);
  host.stop();
});

test('host: an old client is told to reload; a bad code is refused; canCreate gates new rooms', () => {
  const host = createHost({ canCreate: (code) => code === 'GOOD', log: () => {} });
  const a = conn(host, 'a');
  a.send('join', { code: 'GOOD', v: 1 });
  assert.ok(a.got.some(([n]) => n === 'reload'));
  const b = conn(host, 'b');
  b.send('join', { code: 'x!', v: game.PROTOCOL });
  assert.equal(b.last('error-msg'), 'Invalid room code');
  const c = conn(host, 'c');
  c.send('join', { code: 'NOPE', v: game.PROTOCOL });
  assert.equal(c.last('error-msg'), 'No game with that code');
  host.stop();
});

test('host: co-op previews go to the partner only; the same tab token gets its seat back', () => {
  const host = createHost({ log: () => {} });
  const a = conn(host, 'a'), b = conn(host, 'b');
  a.send('join', { code: 'COOP', mode: 'coop', v: game.PROTOCOL, token: 'token-aaaa' });
  b.send('join', { code: 'COOP', mode: 'coop', v: game.PROTOCOL, token: 'token-bbbb' });
  const room = host.rooms.get('COOP').state;
  const turn = room.combat.turn, mover = turn === 'p1' ? a : b, watcher = turn === 'p1' ? b : a;
  mover.send('preview', [[room.combat.hands[turn][0]]]);
  assert.ok(watcher.last('preview'));
  assert.equal(mover.last('preview'), undefined);
  // a's tab reconnects: same seat, the old connection is kicked
  const a2 = conn(host, 'a2');
  a2.send('join', { code: 'COOP', mode: 'coop', v: game.PROTOCOL, token: 'token-aaaa' });
  assert.equal(a2.last('joined').role, 'p1');
  assert.ok(a.got.some(([n]) => n === 'kicked'));
  host.stop();
});

test('host: onSync runs after every update (the browser build saves there)', () => {
  let n = 0;
  const host = createHost({ onSync: () => { n++; }, log: () => {} });
  const a = conn(host, 'a');
  a.send('join', { code: 'SAVE', mode: 'solo', v: game.PROTOCOL });
  const after = n;
  a.send('draw');
  assert.equal(n, after + 1);
  host.stop();
});
