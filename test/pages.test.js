// The GitHub Pages build, end to end. Rummy Club: build the site (into a temporary folder), then run rummy/ (the real
// client.js on the bundled in-browser host, local.js) in a sandbox with a stand-in DOM and
// localStorage. Join, draw, the run saved, a reload continues it; wins open difficulties.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const os = require('os');
const { build } = require('../tools/build-pages');

// the site, built once into a temporary folder (not docs/: that's committed)
let SITE = null, RC = null;
test.before(async () => {
  SITE = await build(fs.mkdtempSync(path.join(os.tmpdir(), 'pages-')));
  RC = path.join(SITE, 'rummy');
});

// just enough DOM for client.js to run
class El {
  constructor() { this.children = []; this.handlers = {}; this.style = {}; this.dataset = {}; this.hidden = false; this.disabled = false; this.className = ''; this._text = '';
    this.classList = { add: (c) => { this.className += ` ${c}`; }, remove() {}, toggle() {}, contains: () => false }; }
  set textContent(v) { this._text = String(v); this.children = []; } get textContent() { return this._text; }
  set innerHTML(v) { this._html = v; this.children = []; } get innerHTML() { return this._html || ''; }
  append(...c) { this.children.push(...c); } prepend(...c) { this.children.unshift(...c); }
  addEventListener(t, f) { (this.handlers[t] = this.handlers[t] || []).push(f); }
  click() { for (const f of this.handlers.click || []) f({ stopPropagation() {}, preventDefault() {}, target: this }); }
  querySelector() { return new El(); } querySelectorAll() { return []; } closest() { return null; } setAttribute() {} remove() {} cloneNode() { return new El(); }
  getBoundingClientRect() { return { left: 0, top: 0, right: 400, bottom: 600, width: 400, height: 600 }; }
  get offsetWidth() { return 400; } get offsetHeight() { return 100; }
}

function page(search, storage) {
  const els = {};
  const sb = {
    console, Math, JSON, Map, Set, Object, Array, String, Number, Promise, Date, URLSearchParams, structuredClone,
    setTimeout, clearTimeout, requestAnimationFrame: (f) => setTimeout(() => f(Date.now()), 0), cancelAnimationFrame() {},
    performance: { now: () => Date.now() }, innerHeight: 800, innerWidth: 400,
    location: { search, href: '', origin: 'http://x', replace() {} }, history: { replaceState() {} },
    localStorage: storage, sessionStorage: { getItem: () => null, setItem() {} }, navigator: {}, prompt() {}, alert() {},
    document: { getElementById: (id) => els[id] || (els[id] = new El()), createElement: () => new El(), addEventListener() {}, body: new El() },
    addEventListener() {},
  };
  sb.self = sb; sb.window = sb;
  vm.createContext(sb);
  for (const f of ['shared/catalogue.js', 'shared/chips.js', 'shared/turn.js', 'local.js', 'client.js']) vm.runInContext(fs.readFileSync(path.join(RC, f), 'utf8'), sb, { filename: f });
  return { sb, els };
}
const memoryStorage = () => { const m = new Map(); return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k), m }; };
const settle = (ms = 120) => new Promise((r) => setTimeout(r, ms));

test('Pages build: no socket.io, the host bundled in', () => {
  const html = fs.readFileSync(path.join(RC, 'index.html'), 'utf8');
  assert.ok(html.includes('<script src="local.js"></script>'));
  assert.ok(!html.includes('socket.io'));
  assert.ok(fs.existsSync(path.join(SITE, '.nojekyll')));
  assert.ok(fs.readFileSync(path.join(SITE, 'index.html'), 'utf8').includes('rummy/save.js'));
});

test('Pages build: play solo, the run saved after each move, and continued after a reload', async () => {
  const storage = memoryStorage();
  const { els, sb } = page('?room=LOCAL&mode=solo&bag=classic&diff=0', storage);
  await settle();
  assert.equal(sb.RC_LOCAL, true);
  assert.equal(els.share.hidden, true, 'no room link to share');
  const saved = JSON.parse(storage.getItem('rc-run'));
  assert.equal(saved.state.mode, 'solo');
  assert.equal(saved.state.combat.hands.p1.length, 14);
  els.draw.click();
  await settle();
  const after = JSON.parse(storage.getItem('rc-run'));
  assert.equal(after.state.combat.hands.p1.length, 15, 'the draw is saved');
  assert.equal(after.state.combat.drawsLeft, saved.state.combat.drawsLeft - 1);
  // a reload: the same hand, the same draws left
  const again = page('?room=LOCAL&mode=solo&resume=1&bag=classic&diff=0', storage);
  await settle();
  const cont = JSON.parse(storage.getItem('rc-run'));
  assert.deepEqual(cont.state.combat.hands.p1, after.state.combat.hands.p1);
  assert.equal(cont.state.combat.drawsLeft, after.state.combat.drawsLeft);
  assert.equal(cont.rng, after.rng, 'the dice carry on from where they were');
  void again;
});

test('Pages saves: a difficulty opens on a bag once the one before is won with it', () => {
  const storage = memoryStorage();
  const sb = { localStorage: storage }; sb.self = sb;
  vm.createContext(sb);
  vm.runInContext(fs.readFileSync(path.join(RC, 'save.js'), 'utf8'), sb);
  const S = sb.RCSave;
  assert.equal(S.highestUnlocked('classic', 7), 0, 'Sofa only to start');
  assert.ok(!S.unlocked('classic', 1, 7));
  S.recordWin('classic', 0);
  assert.ok(S.unlocked('classic', 1, 7), 'won Sofa: Dining Chair opens');
  assert.ok(!S.unlocked('classic', 2, 7));
  assert.ok(!S.unlocked('black', 1, 7), 'per bag');
  S.recordWin('classic', 0); // winning a lower one again changes nothing
  assert.equal(S.wins().classic, 0);
  S.recordWin('classic', 6);
  assert.equal(S.highestUnlocked('classic', 7), 6, 'never past the last level');
});

test('Pages build: a locked difficulty asked for in the URL falls back to the highest open one', async () => {
  const storage = memoryStorage();
  page('?room=LOCAL&mode=solo&bag=classic&diff=5', storage);
  await settle();
  assert.equal(JSON.parse(storage.getItem('rc-run')).state.diff, 0);
});

test('Pages saves: the first three bags open; after them, each opens with a win on the bag before', () => {
  const storage = memoryStorage();
  const sb = { localStorage: storage }; sb.self = sb;
  vm.createContext(sb);
  vm.runInContext(fs.readFileSync(path.join(RC, 'save.js'), 'utf8'), sb);
  const S = sb.RCSave;
  const ids = ['classic', 'big', 'wild', 'black', 'court', 'splattered'];
  assert.deepEqual(ids.map((b) => S.bagUnlocked(ids, b)), [true, true, true, false, false, false]);
  S.recordWin('wild', 0);
  assert.deepEqual(ids.map((b) => S.bagUnlocked(ids, b)), [true, true, true, true, false, false], 'won with Wild: Black Bag');
  S.recordWin('black', 3);
  assert.ok(S.bagUnlocked(ids, 'court'), 'any difficulty counts');
  assert.ok(!S.bagUnlocked(ids, 'splattered'), 'Splattered last');
});

test('Pages build: a locked bag asked for in the URL starts Classic; debug is on', async () => {
  const storage = memoryStorage();
  const { els } = page('?room=LOCAL&mode=solo&bag=black&diff=0', storage);
  await settle();
  assert.equal(JSON.parse(storage.getItem('rc-run')).state.bagType, 'classic');
  assert.equal(els.devwin.hidden, false, 'the debug options show');
});

// ---- Fire & Water and Baggage Battle: their own server code, bundled, running on a page ----
// Load a game's local.js in a sandbox (no DOM needed: just the socket), connect, join.
function localServer(at) {
  const intervals = [];
  const sb = {
    console, Math, JSON, Map, Set, Object, Array, String, Number, Promise, Date, Symbol, Error, TypeError,
    setTimeout, clearTimeout, performance: { now: () => performance.now() },
    setInterval: (fn, ms) => { const h = setInterval(fn, ms); intervals.push(h); return h; }, clearInterval,
  };
  sb.self = sb; sb.window = sb; sb.globalThis = sb;
  vm.createContext(sb);
  vm.runInContext(fs.readFileSync(path.join(SITE, at, 'local.js'), 'utf8'), sb, { filename: `${at}/local.js` });
  return { sb, stop: () => intervals.forEach(clearInterval) };
}
const until = async (fn, ms = 2000) => { const end = Date.now() + ms; while (!fn() && Date.now() < end) await settle(20); return fn(); };

test('Pages build: Fire & Water runs on the page; one player takes both characters', async () => {
  const { sb, stop } = localServer('fire-and-water');
  try {
    assert.equal(sb.LOCAL_PLAY, true);
    const socket = sb.io('/fire-and-water');
    const got = {};
    for (const e of ['joined', 'state', 'roles']) socket.on(e, (m) => { got[e] = m; });
    socket.on('connect', () => socket.emit('join', { code: 'LOCAL' }));
    assert.ok(await until(() => got.joined && got.state), 'joined, and the game is running');
    assert.equal(got.joined.role, 'fire');
    assert.ok(got.joined.levels.length >= 60, 'the campaign is bundled in');
    socket.emit('swap');
    assert.ok(await until(() => got.roles && got.roles.roles.length === 2), 'and water too');
    let pong = false;
    socket.emit('p', () => { pong = true; });
    assert.ok(await until(() => pong), 'acks work (the ping)');
  } finally { stop(); }
});

test('Pages build: Fire & Water challenge runs start', async () => {
  const { sb, stop } = localServer('fire-and-water');
  try {
    const socket = sb.io('/fire-and-water');
    let joined = null;
    socket.on('joined', (m) => { joined = m; });
    socket.on('connect', () => socket.emit('join', { code: 'LOCAL', mode: 'challenge' }));
    assert.ok(await until(() => joined));
    assert.equal(joined.mode, 'challenge');
  } finally { stop(); }
});

test('Pages build: Baggage Battle runs on the page, solo', async () => {
  const { sb, stop } = localServer('baggage');
  try {
    const socket = sb.io('/baggage');
    const got = {};
    for (const e of ['joined', 'state', 'reload']) socket.on(e, (m) => { got[e] = m; });
    socket.on('connect', () => socket.emit('join', { code: 'LOCAL', mode: 'solo', v: require('../games/baggage-battle/server/room').PROTOCOL }));
    assert.ok(await until(() => got.joined && got.state), 'joined, and the shift is running');
    assert.equal(got.joined.mode, 'solo');
    assert.ok(got.joined.layout, 'a belt layout is bundled in');
  } finally { stop(); }
});
