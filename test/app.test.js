// The app around the games: the room-code registry, the splash's routes, and the rule
// that games never import each other (or anything at the root).

const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const { createCodes, CODE_LENGTH } = require('../lib/codes');
const { createApp } = require('../server');

const ROOT = path.join(__dirname, '..');

test('codes: reserved codes are fresh; claims never collide between games', () => {
  let t = 0;
  const codes = createCodes({ reserveMs: 1000, now: () => t });
  const a = codes.reserve('fire-and-water');
  assert.match(a, new RegExp(`^[A-Z2-9]{${CODE_LENGTH}}$`));
  assert.equal(codes.gameOf(a), 'fire-and-water');
  assert.equal(codes.claim(a, 'baggage'), false, 'another game cannot take it');
  assert.equal(codes.claim(a, 'fire-and-water'), true);
  t = 5000;
  assert.equal(codes.gameOf(a), 'fire-and-water', 'a claimed code does not expire');
  const b = codes.reserve('baggage');
  t = 7000;
  assert.equal(codes.gameOf(b), null, 'an unclaimed reservation expires');
  codes.release(a, 'baggage');
  assert.equal(codes.gameOf(a), 'fire-and-water', 'only its own game can release it');
  codes.release(a, 'fire-and-water');
  assert.equal(codes.gameOf(a), null);
  const many = new Set(Array.from({ length: 500 }, () => codes.reserve('x')));
  assert.equal(many.size, 500);
});

test('app: host reserves a code, join finds its game, old /?room= links redirect', async () => {
  const a = createApp({ dev: false });
  await new Promise((r) => a.server.listen(0, r));
  const base = `http://127.0.0.1:${a.server.address().port}`;
  const post = (body) => fetch(`${base}/api/room`, { method: 'POST', headers: { 'content-type': 'application/json' }, body });
  try {
    const host = await (await post(JSON.stringify({ game: 'fire-and-water' }))).json();
    assert.equal(host.game, 'fire-and-water');
    assert.deepEqual(await (await fetch(`${base}/api/room/${host.code}`)).json(), { game: 'fire-and-water' });
    assert.deepEqual(await (await fetch(`${base}/api/room/NOPE99`)).json(), { game: null });
    assert.equal((await post('{"game":"tetris"}')).status, 400);
    const old = await fetch(`${base}/?room=ABCD&level=3`, { redirect: 'manual' });
    assert.equal(old.status, 302);
    assert.equal(old.headers.get('location'), '/fire-and-water/?room=ABCD&level=3');
    assert.equal((await fetch(`${base}/`)).status, 200, 'the splash');
    assert.equal((await fetch(`${base}/fire-and-water/`)).status, 200);
    assert.equal((await fetch(`${base}/fire-and-water/shared/physics.js`)).status, 200);
    assert.equal((await fetch(`${base}/healthz`)).status, 200);
  } finally {
    a.stop();
  }
});

// Every relative require / path.join(__dirname, …) under games/<g>/ must stay inside games/<g>/.
test('isolation: no game reaches outside its own folder', () => {
  const gamesDir = path.join(ROOT, 'games');
  const bad = [];
  const walk = (dir, out = []) => {
    for (const f of fs.readdirSync(dir, { withFileTypes: true })) {
      const p = path.join(dir, f.name);
      if (f.isDirectory()) { if (f.name !== 'node_modules') walk(p, out); } else if (f.name.endsWith('.js')) out.push(p);
    }
    return out;
  };
  let files = 0;
  for (const g of fs.readdirSync(gamesDir)) {
    const home = path.join(gamesDir, g);
    if (!fs.statSync(home).isDirectory()) continue;
    for (const file of walk(home)) {
      files++;
      const src = fs.readFileSync(file, 'utf8');
      for (const m of src.matchAll(/require\(\s*['"](\.{1,2}\/[^'"]*)['"]\s*\)/g)) {
        const target = path.resolve(path.dirname(file), m[1]);
        if (!target.startsWith(home + path.sep)) bad.push(`${path.relative(ROOT, file)} requires ${m[1]}`);
      }
      for (const m of src.matchAll(/path\.join\(\s*__dirname((?:\s*,\s*['"][^'"]*['"])+)\s*\)/g)) {
        const parts = [...m[1].matchAll(/['"]([^'"]*)['"]/g)].map((x) => x[1]);
        const target = path.resolve(path.dirname(file), ...parts);
        if (target !== home && !target.startsWith(home + path.sep)) bad.push(`${path.relative(ROOT, file)} reaches ${parts.join('/')}`);
      }
    }
  }
  assert.ok(files > 10, 'it looked at the games');
  assert.deepEqual(bad, []);
});
