// Rummy Club in the browser only (GitHub Pages): no server. The same host and game logic as
// online (server/host.js, server/room.js) run on this page, behind a stand-in for socket.io's
// io(), so client.js runs unchanged. Solo only. The run in progress is saved in this browser
// after every move, and so is each bag's best difficulty won (which unlocks the next).
//
// Bundled by tools/build-pages.js into rummy/local.js, loaded in place of socket.io.

const { createHost } = require('../server/host');
const game = require('../server/room');
const Cat = require('../shared/catalogue');
const Save = require('./save');

const params = new URLSearchParams(location.search);
const resume = params.get('resume') === '1';

// A new run: solo, with the bag and difficulty asked for (a difficulty not yet unlocked on
// that bag falls back to the highest that is). Continuing: the saved run, as it was.
function makeRoom(code, msg) {
  if (resume) {
    const saved = Save.loadRun(game, code);
    if (saved) return saved;
  }
  const ids = Cat.BAGS.map((b) => b.id);
  const bag = Cat.BAG_BY_ID[msg.bag] && Save.bagUnlocked(ids, msg.bag) ? msg.bag : 'classic'; // (a locked bag: Classic)
  const diff = Math.min(Number(msg.diff) | 0, Save.highestUnlocked(bag, Cat.DIFFICULTIES.length));
  return game.createRoom(code, { mode: 'solo', bag, diff });
}

// After every update: keep the run (or forget it once it's lost), and a win unlocks the next
// difficulty on that bag.
function onSync(entry) {
  const s = entry.state;
  if (s.phase === 'over' && s.result === 'victory') Save.recordWin(s.bagType, s.diff);
  if (s.phase === 'over' && s.result === 'defeat') Save.clearRun();
  else Save.saveRun(game.PROTOCOL, s);
}

// dev: the debug options in ⚙ (win this combat, +50 coins, any power string)
const host = createHost({ dev: true, makeRoom, onSync, log: (where, e) => console.error(`[rummy] ${where}:`, e) });

// The stand-in for socket.io's client: same on / emit, delivered a moment later (as a network
// would), so nothing runs inside another handler.
let nextId = 1;
function io() {
  const clientHandlers = {}, hostHandlers = {};
  const later = (fn) => setTimeout(fn, 0);
  const id = `local-${nextId++}`;
  const socket = {
    connected: false,
    on(name, fn) { (clientHandlers[name] = clientHandlers[name] || []).push(fn); return socket; },
    emit(name, data) { later(() => { const fn = hostHandlers[name]; if (fn) fn(data); }); return socket; },
    disconnect() { socket.connected = false; later(() => hostHandlers.disconnect && hostHandlers.disconnect()); },
  };
  host.connect({
    id,
    emit: (name, data) => later(() => { for (const fn of clientHandlers[name] || []) fn(data); }),
    on: (name, fn) => { hostHandlers[name] = fn; },
    kick: () => {},
  });
  later(() => { socket.connected = true; for (const fn of clientHandlers.connect || []) fn(); });
  return socket;
}

self.io = io;
self.RC_LOCAL = true; // the client hides what needs a server (room link, co-op)
