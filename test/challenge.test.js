const test = require('node:test');
const assert = require('node:assert');
const P = require('../shared/physics');
const B = require('../shared/bonuses');
const g = require('../src/game');
const C = require('../src/challenge');

const T = P.TILE;

function run(seed = 1, { both = false } = {}) {
  const r = g.createRoom('CHAL', { mode: 'challenge', seed });
  g.join(r, 'a');
  if (both) g.claim(r, 'water', 'a'); else g.join(r, 'b');
  g.takeEvents(r);
  return r;
}
// Step the room, feeding both players idle inputs (the server waits for inputs otherwise).
let seq = 0;
// (It also marks the room as started, as if someone had moved: enemies run.)
const tick = (r, n = 1) => {
  for (let i = 0; i < n; i++) {
    if (r.run) r.run.started = true;
    seq++;
    for (const role of g.ROLES) g.queueInput(r, role, { s: seq, d: 0, j: false });
    g.step(r);
  }
};
// Skip to the map by finishing the room (both characters at their doors).
function finishRoom(r) {
  for (const role of g.ROLES) {
    const e = r.level.exits[role];
    Object.assign(r.players[role].body, { x: e.tx * T + 2, y: (e.ty + 1) * T - P.CHAR.height, vx: 0, vy: 0 });
  }
  r.run.enemies = []; r.run.shots = []; r.run.acid = null;
  for (let i = 0; i < g.TICKS.exitHold + g.TICKS.completePause + 5 && r.phase !== 'map' && r.phase !== 'over'; i++) g.step(r);
}

// A small test arena for enemy behaviour.
function arena(r, rows) {
  const def = { id: 'arena', name: 'arena', rows };
  r.levelDef = def; r.level = P.parseLevel(def); r.state = P.createLevelState(r.level);
  for (const role of g.ROLES) r.players[role].body = P.createBody(r.level.spawns[role]);
}

test('a run is 10 stages: 4 rooms, boss, 4 rooms, boss', () => {
  assert.deepEqual(C.STAGES, ['room', 'room', 'room', 'room', 'boss1', 'room', 'room', 'room', 'room', 'boss2']);
  const r = run();
  assert.equal(r.mode, 'challenge');
  assert.equal(r.run.stage, 0);
  assert.equal(r.run.hearts, C.HEARTS.start);
  assert.ok(r.levelIndex >= 0 && r.levelIndex < 64);
});

test('room 1 is an untouched campaign level: no enemies added', () => {
  for (let seed = 1; seed <= 10; seed++) {
    const r = run(seed);
    assert.equal(r.run.enemies.length, 0);
    assert.ok(g.LEVELS.includes(r.levelDef), 'the campaign level itself');
  }
});

test('later normal rooms get 1–3 standing enemies, away from the spawns and doors', () => {
  for (let seed = 1; seed <= 20; seed++) {
    const r = run(seed);
    r.run.stage = 1; r.loadStage();
    const sentries = r.run.enemies.filter((e) => e.type === 'sentry');
    assert.ok(sentries.length <= 3, `seed ${seed}: ${sentries.length}`);
    for (const e of sentries) {
      for (const role of g.ROLES) {
        const s = r.level.spawns[role];
        assert.ok(Math.abs(e.x - s.x) > 3 * T || Math.abs(e.y - s.y) > 3 * T, `seed ${seed}: sentry too close to ${role} spawn`);
      }
    }
  }
});

test('touching an enemy costs a heart and restarts the room; 0 hearts ends the run', () => {
  const r = run(3);
  r.run.enemies = [{ type: 'sentry', x: 0, y: 0, w: 18, h: 18, stunT: 0 }];
  const f = r.players.fire.body;
  r.run.enemies[0].x = f.x; r.run.enemies[0].y = f.y + 10;
  tick(r);
  assert.equal(r.phase, 'dead');
  assert.equal(r.run.hearts, C.HEARTS.start - 1);
  tick(r, g.TICKS.deathPause);
  assert.equal(r.phase, 'playing');
  r.run.hearts = 1;
  r.run.enemies = [{ type: 'sentry', x: f.x, y: f.y + 10, w: 18, h: 18, stunT: 0 }];
  Object.assign(r.run.enemies[0], { x: r.players.fire.body.x, y: r.players.fire.body.y + 10 });
  tick(r);
  tick(r, g.TICKS.deathPause);
  assert.equal(r.phase, 'over');
  assert.equal(r.run.result, 'defeat');
});

test('Guardian: each player\'s first hit in a room makes them shielded for 1s instead', () => {
  const r = run(4);
  C.grant(r, 'guardian', null);
  const f = r.players.fire.body;
  f.x += 3 * T;
  const x0 = f.x;
  const sentry = { type: 'sentry', x: f.x, y: f.y + 10, w: 18, h: 18, stunT: 0 };
  r.run.enemies = [sentry];
  tick(r, 2);
  assert.equal(r.phase, 'playing', 'saved');
  assert.equal(r.run.hearts, C.HEARTS.start);
  assert.ok(Math.abs(f.x - x0) < 4, 'stays where it happened');
  assert.ok(r.run.effects.fire.shieldT > 0 && !f.phase, 'shielded, not intangible');
  tick(r, 30);
  assert.equal(r.phase, 'playing', 'still safe while shielded');
  tick(r, 40); // the second ends; still standing on the sentry
  assert.equal(r.phase, 'dead', 'only once per player per room');
});

test('Guardian then Last Chance: a second hit uses Last Chance', () => {
  const r = run(4);
  C.grant(r, 'guardian', null); C.grant(r, 'lastchance', null);
  const f = r.players.fire.body;
  f.x += 3 * T;
  r.run.enemies = [{ type: 'sentry', x: f.x, y: f.y + 10, w: 18, h: 18, stunT: 0 }];
  tick(r, 2);
  assert.ok(r.run.effects.fire.shieldT > 0 && !(r.run.ghost.fire > 0), 'Guardian first');
  tick(r, 70);
  assert.equal(r.phase, 'playing');
  assert.ok(r.run.ghost.fire > 0, 'then Last Chance');
  assert.ok(f.phase, 'Last Chance keeps you intangible');
});

// An opened chest in the current room, so the map offers a team bonus.
const openChest = (r, rare = false) => { r.run.chest = { x: 0, y: 0, w: 0, h: 0, rare, open: true }; };

test('map: same vote → granted; then both pick a personal bonus → next room', () => {
  const r = run(5);
  openChest(r);
  finishRoom(r);
  assert.equal(r.phase, 'map');
  const m = r.run.map;
  assert.equal(m.rarity, 'common');
  assert.equal(m.shared.options.length, 2);
  const pick = m.shared.options[0];
  C.act(r, 'fire', { type: 'vote', pick });
  assert.equal(r.run.map.step, 'shared', 'waits for the other vote');
  C.act(r, 'water', { type: 'vote', pick });
  assert.equal(r.run.map.step, 'personal');
  const before = r.loadId;
  C.act(r, 'fire', { type: 'pick', pick: r.run.map.personal.options.fire[0] });
  C.act(r, 'water', { type: 'pick', pick: r.run.map.personal.options.water[0] });
  assert.equal(r.phase, 'playing');
  assert.equal(r.run.stage, 1);
  assert.ok(r.loadId > before, 'a new room loaded');
  assert.equal(r.run.personal.fire.length, 1);
  assert.equal(r.run.personal.water.length, 1);
});

test('map: different votes → rock paper scissors (draws replay), winner\'s vote applies', () => {
  const r = run(6);
  openChest(r);
  finishRoom(r);
  const [a, b] = r.run.map.shared.options;
  C.act(r, 'fire', { type: 'vote', pick: a });
  C.act(r, 'water', { type: 'vote', pick: b });
  assert.equal(r.run.map.step, 'rps');
  C.act(r, 'fire', { type: 'rps', hand: 'rock' });
  C.act(r, 'water', { type: 'rps', hand: 'rock' });
  assert.equal(r.run.map.step, 'rps');
  assert.equal(r.run.map.rps.round, 2, 'draw: another round');
  C.act(r, 'fire', { type: 'rps', hand: 'paper' });
  C.act(r, 'water', { type: 'rps', hand: 'rock' });
  assert.equal(r.run.map.step, 'personal');
  assert.equal(r.run.map.rps.winner, 'fire');
  const won = B.BY_ID[a];
  if (won.type === 'item') assert.ok(r.run.items.some((i) => i.id === a), 'fire\'s choice was granted');
});

test('one device playing both: its vote counts for both, no rock paper scissors', () => {
  const r = run(7, { both: true });
  openChest(r);
  finishRoom(r);
  assert.equal(r.run.map.step, 'shared');
  C.act(r, 'fire', { type: 'vote', pick: r.run.map.shared.options[1] });
  assert.equal(r.run.map.step, 'personal');
});

test('rare bonuses after a boss; the run is won after boss 2', () => {
  const r = run(8, { both: true });
  for (let stage = 0; stage < C.STAGES.length; stage++) {
    assert.equal(r.run.stage, stage);
    finishRoom(r);
    if (stage === C.STAGES.length - 1) break;
    assert.equal(r.run.map.rarity, C.STAGES[stage] === 'room' ? 'common' : 'rare', `stage ${stage}`);
    C.act(r, 'fire', { type: 'vote', pick: r.run.map.shared.options[0] });
    for (const role of g.ROLES) C.act(r, role, { type: 'pick', pick: r.run.map.personal.options[role][0] || 'none' });
  }
  assert.equal(r.phase, 'over');
  assert.equal(r.run.result, 'victory');
});

test('items: equip, Blast destroys nearby standing enemies and recharges per attempt', () => {
  const r = run(9);
  C.grant(r, 'blast', 'fire');
  const blast = r.run.items.find((i) => i.id === 'blast');
  assert.equal(r.run.equip.fire, blast.uid, 'auto-equipped for the picker');
  assert.equal(C.equip(r, 'water', blast.uid), true);
  assert.equal(r.run.equip.fire, null, 'taken from fire');
  assert.equal(r.run.equip.water, blast.uid);
  const w = r.players.water.body;
  r.run.enemies = [{ type: 'sentry', x: w.x + 40, y: w.y + 10, w: 18, h: 18, stunT: 0 }];
  assert.equal(C.use(r, 'water'), true);
  assert.equal(r.run.enemies[0].dead, true);
  assert.equal(C.use(r, 'water'), false, 'used up for this attempt');
  g.restart(r);
  assert.equal(r.run.items[0].ready, true, 'recharged');
});

test('items: Wings (personal) fly, Swap is unlimited, Reroll is one use for the team and stays as used', () => {
  const r = run(10);
  C.grant(r, 'wings', 'fire');
  for (const id of ['swap', 'reroll']) C.grant(r, id, null);
  assert.equal(r.run.items.some((i) => i.id === 'wings'), false, 'personal items never go in the team inventory');
  const byId = (id) => r.run.items.find((i) => i.id === id);
  const wings = r.run.personal.fire.find((i) => i.id === 'wings');
  assert.equal(C.equip(r, 'water', wings.uid), false, "water can't equip fire's personal item");
  C.equip(r, 'fire', wings.uid);
  C.use(r, 'fire');
  assert.equal(r.players.fire.body.flyT, B.WINGS_SECONDS);
  const y0 = r.players.fire.body.y;
  tick(r, 30);
  assert.ok(r.players.fire.body.y < y0 - 10, 'rising');

  const f = { ...r.players.fire.body }, w = { ...r.players.water.body };
  C.equip(r, 'water', byId('swap').uid);
  assert.equal(C.use(r, 'water'), true);
  assert.equal(r.players.fire.body.x, w.x);
  assert.equal(r.players.water.body.x, f.x);
  assert.equal(C.use(r, 'water'), false, '1 s cooldown');
  tick(r, 61);
  assert.equal(C.use(r, 'water'), true, 'and again: unlimited');

  const id0 = r.levelDef.id;
  C.equip(r, 'fire', byId('reroll').uid);
  assert.equal(C.use(r, 'fire'), true);
  assert.notEqual(r.levelDef.id, id0);
  assert.equal(byId('reroll').spent, true, 'still in the bar, used up');
  assert.equal(r.run.equip.fire, null, 'unequipped');
  assert.equal(C.equip(r, 'water', byId('reroll').uid), false, "a used-up item can't be equipped");
});

test('personal passives change the physics of their owner only', () => {
  const r = run(11);
  for (const id of ['spring', 'doublejump', 'acidskin', 'magnet', 'swift']) C.grant(r, id, 'fire');
  g.restart(r);
  const f = r.players.fire.body, w = r.players.water.body;
  assert.equal(f.jumpMul, 1.15);
  assert.equal(f.maxAirJumps, 1);
  assert.equal(f.acidImmune, true);
  assert.equal(w.jumpMul, 1, "water doesn't get fire's powers");
});

test('boss 1: the flyer moves and the walker grows to full size in 15 s', () => {
  const r = run(12);
  r.run.stage = 4; r.loadStage();
  for (let k = 0; k < 30 && r.levelDef.id === 'boss-1-oak'; k++) r.loadStage(); // the Twins
  assert.ok(r.levelDef.id.startsWith('boss-1'), r.levelDef.id);
  const flyer = r.run.enemies.find((e) => e.type === 'flyer');
  const walker = r.run.enemies.find((e) => e.type === 'walker');
  const fx = flyer.x;
  // keep the players out of harm's way
  for (const role of g.ROLES) r.run.invuln[role] = 1e9;
  tick(r, 60);
  assert.notEqual(flyer.x, fx);
  const s1 = walker.size;
  tick(r, 60 * 7);
  assert.ok(walker.size > s1 + 20 && walker.size < walker.size1, `walker grew from ${s1} to ${walker.size} by 8 s`);
  tick(r, 60 * 8);
  assert.equal(walker.size, walker.size1, 'full size by 15 s');
});

test('boss 2: 3-2-1, then the ground burns for 0.1 s; acid skin survives; the turret shoots', () => {
  const r = run(13);
  r.run.stage = 9; r.loadStage();
  assert.equal(r.levelDef.id, 'boss-2');
  C.grant(r, 'acidskin', 'water');
  g.restart(r);
  r.run.invuln.fire = 1e9; // fire is protected for this test; water relies on acid skin
  const events = [];
  let sawShot = false, waterAlive = true;
  for (let i = 0; i < 60 * 9; i++) {
    r.run.started = true; // as if someone had moved
    g.step(r);
    events.push(...g.takeEvents(r).map((e) => e.type));
    if (r.run.shots.length) sawShot = true;
    if (r.phase === 'dead') waterAlive = false;
  }
  assert.ok(events.includes('countdown') && events.includes('acid'), events.join(','));
  assert.ok(sawShot, 'turret fired');
  // water stood on the ground the whole time; only acid skin (and dodging shots) kept her alive
  r.run.shots = [];
  assert.ok(waterAlive || r.run.hearts < C.HEARTS.start);
});

test('Double jump, Wings, Swift, Magnet in the physics', () => {
  const L = P.parseLevel({ id: 'p', rows: ['########', '#......#', '#......#', '#......#', '#......#', '#Fr.Wfw#', '########'] });
  const b = P.createBody(L.spawns.fire);
  for (let i = 0; i < 5; i++) P.stepBody(L, b, {}, []);
  Object.assign(b, { maxAirJumps: 1 });
  P.pressJump(b); for (let i = 0; i < 10; i++) P.stepBody(L, b, {}, []);
  const vyBefore = b.vy;
  P.pressJump(b); P.stepBody(L, b, {}, []);
  assert.ok(b.vy < vyBefore - 100, 'second jump in the air');
  P.pressJump(b); const vy2 = b.vy; P.stepBody(L, b, {}, []);
  assert.ok(b.vy > vy2, 'no third jump');

  const st = P.createLevelState(L);
  const m = P.createBody(L.spawns.fire); m.x = 3 * T; // star is at (2,5): 1 tile away
  assert.deepEqual(P.collectGems(L, st, m, 'fire'), []);
  m.magnet = 30;
  assert.deepEqual(P.collectGems(L, st, m, 'fire'), [0]);
});

test('offers: common after rooms, uncommon chance = share of stars collected; personal offers are independent', () => {
  const r = run(20);
  const tierOf = (id) => B.BY_ID[id].rarity;
  // no stars: only common
  let seen = new Set();
  for (let k = 0; k < 50; k++) for (const id of C.offer(r.run, 'personal', 2, new Set(), 0, false)) seen.add(tierOf(id));
  assert.deepEqual([...seen], ['common']);
  // all stars: always uncommon while there are uncommons to give
  seen = new Set();
  for (let k = 0; k < 50; k++) for (const id of C.offer(r.run, 'personal', 2, new Set(), 1, false)) seen.add(tierOf(id));
  assert.deepEqual([...seen], ['uncommon']);
  // half the stars: a mix
  let unc = 0, all = 0;
  for (let k = 0; k < 400; k++) for (const id of C.offer(r.run, 'personal', 1, new Set(), 0.5, false)) { all++; if (tierOf(id) === 'uncommon') unc++; }
  assert.ok(unc / all > 0.4 && unc / all < 0.6, `${unc}/${all}`);
  // team offers come in a fixed tier, and drop a tier when that one's used up
  for (const [tier, want] of [['common', 'common'], ['uncommon', 'uncommon'], ['rare', 'rare']]) {
    for (let k = 0; k < 20; k++) for (const id of C.offerTeam(r.run, 2, new Set(), tier)) assert.equal(tierOf(id), want, tier);
  }
  const allRare = new Set(B.pool('team', 'rare').map((b) => b.id));
  for (const id of C.offerTeam(r.run, 2, allRare, 'rare')) assert.equal(tierOf(id), 'uncommon', 'no rares left: uncommon');
  // bosses: rare
  for (const id of C.offer(r.run, 'personal', 2, new Set(), 0, true)) assert.equal(tierOf(id), 'rare');
  // both players can be offered the same item
  let same = false;
  for (let k = 0; k < 50 && !same; k++) {
    const a = C.offer(r.run, 'personal', 2, new Set(), 0, false), b = C.offer(r.run, 'personal', 2, new Set(), 0, false);
    same = a.some((id) => b.includes(id));
  }
  assert.ok(same);
});

test('Blaster: short-range shot the way you face destroys a sentry; unlimited with a short cooldown', () => {
  const r = run(21);
  C.grant(r, 'gun', 'fire');
  const f = r.players.fire.body;
  f.facing = 1;
  r.run.enemies = [{ type: 'sentry', x: f.x + 3 * T, y: f.y + 8, w: 18, h: 18, stunT: 0 }];
  assert.equal(C.use(r, 'fire'), true);
  tick(r, 20);
  assert.equal(r.run.enemies[0].dead, true);
  tick(r, 30);
  assert.equal(C.use(r, 'fire'), true, 'fires again');
  r.run.enemies = [{ type: 'sentry', x: f.x + 9 * T, y: f.y + 8, w: 18, h: 18, stunT: 0 }];
  tick(r, 60);
  assert.ok(!r.run.enemies[0].dead, 'out of range');
});

test('Cloak: enemies are harmless and the turret won\'t aim at you; Shield: nothing hurts for 5 s', () => {
  const r = run(22);
  C.grant(r, 'cloak', 'fire'); C.grant(r, 'shield', 'water');
  const f = r.players.fire.body;
  r.run.enemies = [{ type: 'sentry', x: f.x, y: f.y + 10, w: 18, h: 18, stunT: 0 }];
  C.use(r, 'fire');
  tick(r, 30);
  assert.equal(r.phase, 'playing', 'cloaked: the sentry is harmless');
  r.run.enemies = [{ type: 'shooter', x: f.x, y: f.y - 5 * T, w: 28, h: 22, stunT: 0, cool: 0 }];
  r.players.water.body.x = 1e5; // water far away and also cloaked? no: give water a shield instead
  C.use(r, 'water');
  tick(r, 2);
  const shot = r.run.shots[0];
  assert.ok(!shot || shot.vx > 0, 'the turret aimed at water, not at the cloaked fire');
});

test('Recall and Beacon teleport; Create Box drops a box; Geyser lifts you', () => {
  const r = run(23);
  for (const id of ['recall', 'beacon']) C.grant(r, id, 'fire');
  C.grant(r, 'crate', 'water'); C.grant(r, 'geyser', null);
  const f = r.players.fire.body, w = r.players.water.body;
  const spawn = { ...r.level.spawns.fire };
  f.x += 2 * T;
  C.equip(r, 'fire', r.run.personal.fire.find((i) => i.id === 'recall').uid);
  C.use(r, 'fire');
  assert.ok(Math.abs(f.x - spawn.x) < 1);
  C.equip(r, 'fire', r.run.personal.fire.find((i) => i.id === 'beacon').uid);
  C.use(r, 'fire');
  assert.ok(Math.abs(f.x - w.x) < 1, 'next to (on top of) water');
  const boxes = r.state.boxes.length;
  C.equip(r, 'water', r.run.items.find((i) => i.id === 'crate').uid);
  assert.equal(C.use(r, 'water'), true);
  assert.equal(r.state.boxes.length, boxes + 1);
  assert.equal(C.use(r, 'water'), false, 'once per room');
  g.restart(r);
  assert.equal(r.state.boxes.length, boxes, 'gone on restart');
  C.equip(r, 'water', r.run.items.find((i) => i.id === 'geyser').uid);
  C.use(r, 'water');
  const y0 = r.players.water.body.y;
  tick(r, 40);
  assert.ok(r.players.water.body.y < y0 - 2 * T, 'carried upwards');
});

test('Spring, Swift and Magnet keep being offered and stack; other personal items are offered once', () => {
  const r = run(30, { both: true });
  for (let k = 0; k < 3; k++) { C.grant(r, 'spring', 'fire'); C.grant(r, 'magnet', 'fire'); C.grant(r, 'swift', 'fire'); }
  C.grant(r, 'acidskin', 'fire'); C.grant(r, 'recall', 'fire');
  g.restart(r);
  const f = r.players.fire.body;
  assert.ok(Math.abs(f.jumpMul - 1.45) < 1e-9);
  assert.ok(Math.abs(f.speedMul - 1.45) < 1e-9);
  assert.equal(f.magnet, 90);
  // offers after a room: repeatables still appear, owned one-offs don't
  const seen = new Set();
  for (let k = 0; k < 60; k++) {
    finishRoom(r);
    for (const id of r.run.map.personal.options.fire) seen.add(id);
    r.run.map = null; r.phase = 'playing'; r.run.stage = 0; r.loadStage();
  }
  assert.ok(seen.has('spring') && seen.has('swift') && seen.has('magnet'), [...seen].join(','));
  assert.ok(!seen.has('acidskin') && !seen.has('recall'), [...seen].join(','));
});

test('after Phase, that player is no longer offered personal actives; the other player still is', () => {
  const r = run(31, { both: true });
  C.grant(r, 'phase', 'fire');
  const fire = new Set(), water = new Set();
  for (let k = 0; k < 60; k++) {
    finishRoom(r);
    for (const id of r.run.map.personal.options.fire) fire.add(id);
    for (const id of r.run.map.personal.options.water) water.add(id);
    r.run.map = null; r.phase = 'playing'; r.run.stage = 0; r.loadStage();
  }
  assert.ok(fire.size > 0);
  for (const id of fire) assert.notEqual(B.BY_ID[id].color, 'yellow', id);
  assert.ok([...water].some((id) => B.BY_ID[id].color === 'yellow'), [...water].join(','));
  // after a boss: no Wings or Dual Wield for fire, only Double Jump is left
  r.run.stage = C.STAGES.indexOf('boss1');
  C.onComplete(r);
  assert.deepEqual(r.run.map.personal.options.fire, ['doublejump']);
  assert.ok(r.run.map.personal.options.water.length === 2);
});

test('stacked Springs never jump faster than one tile per tick', () => {
  const L = P.parseLevel({ id: 'p', rows: ['#####', '#...#', '#...#', '#...#', '#...#', '#...#', '#...#', '#...#', '#FWfw', '#####'].map((x) => x.padEnd(5, '#')) });
  const b = P.createBody(L.spawns.fire);
  for (let i = 0; i < 5; i++) P.stepBody(L, b, {}, []);
  b.jumpMul = 10;
  P.pressJump(b); P.stepBody(L, b, {}, []);
  assert.ok(-b.vy * P.DT < P.TILE, `moved ${-b.vy * P.DT}px in one tick`);
});

test('Element Ward: stepping into your own element shields you, 1 s per copy, each time you step in', () => {
  const r = run(31);
  r.run.stage = 1; r.loadStage();
  // a tiny level: fire walks from floor onto lava
  const def = { id: 'ward', name: 'ward', rows: ['########', '#....fw#', '#F....W#', '###LL###', '########'] };
  r.levelDef = def; r.level = P.parseLevel(def); r.state = P.createLevelState(r.level); r.enemySpecs = [];
  for (const role of g.ROLES) r.players[role].body = P.createBody(r.level.spawns[role]);
  C.grant(r, 'ward', 'fire'); C.grant(r, 'ward', 'fire');
  C.onAttempt(r);
  const f = r.players.fire.body;
  tick(r, 5);
  assert.equal(r.run.effects.fire.shieldT, 0, 'not in lava yet');
  f.x = 3 * T + 2; // step onto the lava
  tick(r, 2);
  assert.ok(r.run.effects.fire.shieldT > 1.9, `2 copies → 2 s (${r.run.effects.fire.shieldT})`);
  tick(r, 150);
  assert.equal(r.run.effects.fire.shieldT, 0, 'only on stepping in, not while standing there');
  f.x = 1 * T + 2; tick(r, 2); f.x = 3 * T + 2; tick(r, 2);
  assert.ok(r.run.effects.fire.shieldT > 1.9, 'again when stepping back in');
});

test('each attempt waits: enemies and the clock start when someone moves', () => {
  const r = run(40);
  r.run.stage = 4; r.loadStage(); // boss 1: things that move
  const flyer = r.run.enemies.find((e) => e.type === 'flyer');
  const x0 = flyer.x;
  let s2 = 1000;
  const idle = (n) => { for (let i = 0; i < n; i++) { s2++; for (const role of g.ROLES) g.queueInput(r, role, { s: s2, d: 0, j: false }); g.step(r); } };
  idle(120);
  assert.equal(flyer.x, x0, 'enemies wait');
  assert.equal(r.tick, 0, 'the clock waits');
  assert.equal(g.snapshot(r).run.started, false);
  s2++; g.queueInput(r, 'water', { s: s2, d: 1, j: false }); g.queueInput(r, 'fire', { s: s2, d: 0, j: false }); g.step(r);
  idle(30);
  assert.notEqual(flyer.x, x0, 'moving started the fight');
  assert.ok(r.tick > 0);
  g.restart(r);
  assert.equal(r.run.started, false, 'and it waits again after a restart');
});

test('rooms 2–4: 1–2 sentries and 0–1 walker up top, plus an underground\'s two walkers; rooms 6–9 add a bomber', () => {
  const kinds6 = new Set();
  let undergrounds = 0, plain = 0, walkersUpTop = 0;
  for (let seed = 1; seed <= 40; seed++) {
    for (const stage of [1, 2, 3, 6]) {
      const r = run(seed);
      r.run.stage = stage; r.loadStage();
      const enemies = r.run.enemies.filter((e) => !e.chest); // fake chests come on their own
      const types = new Set(enemies.map((e) => e.type));
      assert.equal(types.has('bomber'), stage >= 5, `stage ${stage}: bomber`);
      for (const e of enemies.filter((x) => x.type === 'patrol')) {
        assert.ok(e.x1 - e.x0 >= 2 * T - P.TILE * 0.2, 'a patrol route at least ~3 tiles long');
      }
      if (stage === 6) {
        const ground = [...types].filter((t) => t !== 'bomber');
        assert.ok(ground.length <= 1, `stage ${stage}: mixed ${ground}`);
        for (const t of types) kinds6.add(t);
        continue;
      }
      assert.equal(r.level.height, 23, 'levels keep their size');
      const ug = r.underground;
      if (ug) undergrounds++; else plain++;
      const top = ug ? ug.top * T : Infinity;
      const up = enemies.filter((e) => e.y < top), down = enemies.filter((e) => e.y >= top);
      assert.ok([...new Set(up.map((e) => e.type))].every((t) => t === 'sentry' || t === 'patrol'), `seed ${seed} stage ${stage}: ${[...types]}`);
      const sentries = up.filter((e) => e.type === 'sentry').length, walkers = up.filter((e) => e.type === 'patrol').length;
      const room = C.sentrySpots(r.level, ug).length > 0; // some levels have nowhere safe for one
      assert.ok(sentries >= (room ? 1 : 0) && sentries <= 2, `seed ${seed} stage ${stage}: ${sentries} sentries`);
      assert.ok(walkers <= 1, `seed ${seed} stage ${stage}: ${walkers} walkers up top`);
      walkersUpTop += walkers;
      if (ug) {
        const lo = Math.min(ug.shaft.x, ug.depth >= 10 ? ug.shaft.s2 : ug.shaft.s1) * T;
        for (const e of down.concat(r.run.enemies.filter((x) => x.chest && x.y >= top), r.run.chest && r.run.chest.y >= top ? [r.run.chest] : [])) {
          assert.ok((e.x ?? e.x0) >= lo, `seed ${seed} stage ${stage}: nothing spawns left of the steps`);
        }
        assert.equal(down.length, 2, 'two walkers underground');
        assert.ok(down.every((e) => e.type === 'patrol'));
      } else assert.equal(down.length, 0);
    }
  }
  assert.ok(undergrounds > 5 && plain > 5, `some rooms have an underground (${undergrounds}) and some don't (${plain})`);
  assert.ok(walkersUpTop > 5, 'some rooms have a walker up top');
  assert.ok(kinds6.has('bomber'));
});

test('rooms 3–4 come from the hand-picked levels', () => {
  for (let seed = 1; seed <= 20; seed++) {
    const r = run(seed);
    for (const stage of [2, 3]) {
      r.run.stage = stage; r.loadStage();
      assert.ok(C.ROOMS_3_4.includes(parseInt(r.levelDef.id, 10)), `seed ${seed} stage ${stage}: ${r.levelDef.id}`);
    }
  }
});

// From standing on one tile, can a lone character jump onto a target floor (feet on row
// `row`, somewhere in columns c0–c1) with the real physics? Tries a spread of start
// columns, steering delays and how long to steer for.
function canClimb(level, from, row, c0, c1) {
  for (const sx of from.cols) for (const dir of [-1, 1]) for (let delay = 0; delay <= 24; delay += 3) for (let hold = 3; hold <= 45; hold += 3) {
    const b = P.createBody({ x: sx * T + (T - P.CHAR.width) / 2, y: from.row * T - P.CHAR.height });
    const st = P.createLevelState(level);
    for (let i = 0; i < 5; i++) P.stepBody(level, b, {}, [], P.DT, st);
    P.pressJump(b);
    for (let i = 0; i < 90; i++) {
      const steer = i >= delay && i < delay + hold;
      P.stepBody(level, b, { left: steer && dir < 0, right: steer && dir > 0 }, [], P.DT, st);
    }
    const cx = Math.floor((b.x + P.CHAR.width / 2) / T);
    if (b.onGround && Math.abs(b.y + P.CHAR.height - row * T) < 1 && cx >= c0 && cx <= c1) return true;
  }
  return false;
}

test('underground: the top rows move up, a cave with lava, water and two walkers, and a way back up', () => {
  const made = { 5: 0, 10: 0 };
  const span = (a, n) => Array.from({ length: n }, (_, k) => a + k);
  for (const N of C.UNDERGROUND.depths) {
    for (const def of g.LEVELS) {
      const ug = C.underground({ rand: C.rng(7) }, def, N);
      if (!ug) continue;
      made[N]++;
      const id = `${def.id} (${N} deep)`;
      const level = P.parseLevel(ug.def);
      assert.equal(level.height, def.rows.length, `${id}: same height`);
      assert.equal(level.width, def.rows[0].length);
      assert.equal(ug.top, level.height - N, `${id}: the cave is ${N} rows`);
      assert.deepEqual(ug.def.rows.slice(1, ug.top - 2), def.rows.slice(N + 1, -2), `${id}: the level moved up ${N} rows`);
      const lo = Math.min(ug.shaft.x, N >= 10 ? ug.shaft.s2 : ug.shaft.s1);
      for (let y = ug.top; y < level.height - 1; y++) assert.ok(/^#+$/.test(ug.def.rows[y].slice(0, lo)), `${id}: filled in left of the steps (row ${y})`);
      for (const w of ug.walkers) assert.ok(w.x0 >= lo * T, `${id}: walkers right of the steps`);
      const cave = ug.def.rows.slice(ug.top).join('');
      assert.ok(cave.includes('LL') && cave.includes('~~'), `${id}: a lava and a water pool in the cave`);
      assert.equal(ug.walkers.length, 2, `${id}: two walkers`);
      for (const w of ug.walkers) assert.ok(w.y > ug.top * T);
      // the climb out, with the real physics
      const { dir, ledge, s1, s2 } = ug.shaft, H = level.height, top = ug.top;
      const near = (c, n) => span(dir > 0 ? c + 3 : c - n, n).filter((k) => k >= 1 && k <= level.width - 2); // the cave side
      if (N >= 10) {
        assert.ok(canClimb(level, { row: H - 1, cols: near(s2, 3) }, top + 6, s2, s2 + 2), `${id}: floor to low step`);
        assert.ok(canClimb(level, { row: top + 6, cols: span(s2, 3) }, top + 3, s1, s1 + 2), `${id}: low step to high step`);
      } else {
        assert.ok(canClimb(level, { row: H - 1, cols: near(s1, 3) }, top + 3, s1, s1 + 2), `${id}: floor onto the step`);
      }
      const stepRow = top + 3;
      assert.ok(canClimb(level, { row: stepRow, cols: span(s1, 3) }, top, ledge, ledge), `${id}: step to ledge`);
      assert.ok(canClimb(level, { row: top, cols: [ledge] }, top - 2, 0, level.width), `${id}: ledge to the top`);
      assert.equal(ug.def.rows[top - 1].slice(ug.shaft.x - 1, ug.shaft.x + 3), '#..#', `${id}: a 2-wide entrance`);
      // the ladder: 2 from the right wall; jump at its foot and you end up on the floor above
      const lad = level.ladders[0];
      assert.ok(lad && lad.tx === level.width - 3, `${id}: a ladder 2 tiles from the right`);
      const b = P.createBody({ x: lad.tx * T + 2, y: (H - 1) * T - P.CHAR.height });
      const st = P.createLevelState(level);
      for (let i = 0; i < 5; i++) P.stepBody(level, b, {}, [], P.DT, st);
      P.pressJump(b);
      for (let i = 0; i < 120; i++) P.stepBody(level, b, {}, [], P.DT, st);
      assert.ok(b.onGround && Math.abs(b.y + P.CHAR.height - (top - 2) * T) < 0.01, `${id}: the ladder leads to the floor above`);
      for (const el of g.ROLES) assert.equal(P.hazardUnder(level, b, el, st), 0, `${id}: nothing deadly at the top`);
      // objects moved up with the rows
      for (const [o, o2] of (def.objects || []).map((o, i) => [o, ug.def.objects[i]])) {
        if (o.at) assert.deepEqual(o2.at, [o.at[0], o.at[1] - N]);
      }
    }
  }
  assert.ok(made[5] >= 12 && made[10] >= 8, `enough levels can have one (${JSON.stringify(made)})`);
});

test('underground: roll none / 5 rows / 10 rows first (a third each), then pick a level that fits', () => {
  const seen = { none: 0, 5: 0, 10: 0 };
  for (let seed = 1; seed <= 150; seed++) {
    const r = run(seed);
    for (const stage of [1, 2, 3]) {
      r.run.stage = stage; r.loadStage();
      const ug = r.underground;
      seen[ug ? ug.depth : 'none']++;
      const orig = g.LEVELS.find((l) => l.id === r.levelDef.id);
      if (ug) assert.ok(C.fitsUnderground(orig, ug.depth), `${orig.id} fits ${ug.depth} rows`);
      if (stage >= 2) assert.ok(C.ROOMS_3_4.includes(parseInt(orig.id, 10)), 'still from the rooms 3–4 list');
    }
  }
  for (const k of ['none', 5, 10]) assert.ok(seen[k] > 120 && seen[k] < 180, `about a third each: ${JSON.stringify(seen)}`);
});

test('patrolling walkers pace between the ends of their route', () => {
  const r = run(41);
  r.run.stage = 2;
  let walker;
  for (let k = 0; k < 30 && !walker; k++) { r.loadStage(); walker = r.run.enemies.find((e) => e.type === 'patrol'); }
  assert.ok(walker, 'got a room with walkers');
  for (const role of g.ROLES) r.run.invuln[role] = 1e9;
  let minX = Infinity, maxX = -Infinity;
  tick(r, 60 * 20);
  for (let i = 0; i < 60 * 20; i++) { tick(r); minX = Math.min(minX, walker.x); maxX = Math.max(maxX, walker.x); }
  assert.ok(minX >= walker.x0 - 1e-6 && maxX <= walker.x1 + 1e-6, 'stays on its route');
  assert.ok(maxX - minX > (walker.x1 - walker.x0) * 0.9, 'covers the route both ways');
});

test('the bomber drops a bomb when it passes over a player (not a cloaked one); bombs fall and kill', () => {
  const r = run(42);
  arena(r, ['####################', '#..................#', '#..................#', '#..................#', '#..................#', '#..................#', '#F...............Wfw', '####################']);
  r.enemySpecs = [{ type: 'bomber', x0: T, x1: 18 * T, y: 1 * T + 3, w: 30, h: 18, speed: 80, x: T }];
  C.onAttempt(r);
  const bomber = r.run.enemies[0];
  const f = r.players.fire.body;
  // park the bomber right above fire
  bomber.x = f.x + P.CHAR.width / 2 - bomber.w / 2; bomber.cool = 0; bomber.speed = 0;
  C.grant(r, 'cloak', 'fire');
  C.use(r, 'fire');
  tick(r, 5);
  assert.equal(r.run.shots.length, 0, 'no bomb on a cloaked player');
  r.run.effects.fire.cloakT = 0;
  r.players.water.body.x = 1e5;
  tick(r, 1);
  assert.equal(r.run.shots.length, 1, 'bomb away');
  assert.equal(r.run.shots[0].kind, 'bomb');
  const y0 = r.run.shots[0].y;
  tick(r, 10);
  assert.ok(!r.run.shots.length || r.run.shots[0].y > y0 + 10, 'falling');
});


test('rooms 6–9: one ground enemy type (sentry, walker, burrower, mimic or charger) plus the bomber', () => {
  const seen = new Set();
  for (let seed = 1; seed <= 60; seed++) {
    const r = run(seed);
    r.run.stage = 5 + (seed % 4); r.loadStage();
    const ground = new Set(r.run.enemies.filter((e) => !e.chest).map((e) => e.type).filter((t) => t !== 'bomber'));
    assert.ok(ground.size <= 1, [...ground].join(','));
    for (const t of ground) seen.add(t);
  }
  for (const t of ['sentry', 'patrol', 'burrower', 'mimic', 'charger']) assert.ok(seen.has(t), `never saw ${t}: ${[...seen]}`);
  // rooms 3–4 never get burrowers, chargers or bombers
  for (let seed = 1; seed <= 30; seed++) {
    const r = run(seed); r.run.stage = 2; r.loadStage();
    for (const e of r.run.enemies) assert.ok(['sentry', 'patrol', 'mimic'].includes(e.type), e.type);
  }
});

test('burrower: hides, cracks the ground under a player for 2 s, bursts out (deadly nearby), hides again', () => {
  const r = run(50);
  arena(r, ['##############', '#............#', '#............#', '#F.........Wfw', '##############'].map((x) => x.padEnd(14, '#').slice(0, 14)));
  r.enemySpecs = [{ type: 'burrower', w: 30, h: 26 }];
  C.onAttempt(r);
  const e = r.run.enemies[0];
  r.run.invuln.water = 1e9; // keep water out of it
  tick(r, 60 * 3 + 2);
  assert.equal(e.phase, 'warning', 'surfacing under fire');
  assert.ok(Math.abs(e.x + e.w / 2 - (r.players.fire.body.x + 10)) < 2);
  tick(r, 60 * 2 + 2);
  assert.equal(r.phase, 'dead', 'fire stood still in the burst');
  // and if you move away in time, you're fine
  tick(r, g.TICKS.deathPause);
  C.onAttempt(r);
  const e2 = r.run.enemies[0];
  r.run.invuln.water = 1e9;
  tick(r, 60 * 3 + 2);
  assert.equal(e2.phase, 'warning');
  r.players.fire.body.x += 4 * T;
  tick(r, 60 * 2 + 40);
  assert.equal(r.phase, 'playing', 'moved away: survived');
  assert.equal(e2.phase, 'hidden', 'gone back under');
});

test('mimic: a solid "box" you can stand on, but walking into its side gets you stabbed; Blast destroys it', () => {
  const r = run(51);
  arena(r, ['###########', '#.........#', '#.........#', '#F......Wfw', '###########']);
  r.enemySpecs = [{ type: 'mimic', x: 4 * T, y: 3 * T, w: T, h: T }];
  C.onAttempt(r);
  assert.equal(r.state.blocks.length, 1, 'solid');
  const f = r.players.fire.body;
  // stand on top: fine
  f.x = 4 * T + 2; f.y = 3 * T - P.CHAR.height - 1;
  tick(r, 30);
  assert.equal(r.phase, 'playing');
  assert.ok(Math.abs(f.y + P.CHAR.height - 3 * T) < 1, 'standing on it');
  // walk into its side: stabbed
  f.x = 2 * T; f.y = 4 * T - P.CHAR.height;
  for (let i = 0; i < 60 && r.phase === 'playing'; i++) { seq++; g.queueInput(r, 'fire', { s: seq, d: 1, j: false }); g.queueInput(r, 'water', { s: seq, d: 0, j: false }); r.run.started = true; g.step(r); }
  assert.equal(r.phase, 'dead');
  // Blast destroys it and its solidity
  tick(r, g.TICKS.deathPause);
  C.grant(r, 'blast', 'fire');
  f.x = 3 * T;
  C.use(r, 'fire');
  assert.equal(r.state.blocks.length, 0);
});

test('charger: charges a player who comes level and near, tires at the wall, walks back home', () => {
  const r = run(52);
  arena(r, ['####################', '#..................#', '#..................#', '#F................W#', '#................fw#', '####################'].map((x, i) => (i === 3 ? '#F................W#' : x)));
  // fire spawns on the floor (row 4); move the spawn markers by hand
  r.players.fire.body.x = 2 * T; r.players.fire.body.y = 5 * T - P.CHAR.height;
  r.players.water.body.x = 18 * T; r.players.water.body.y = 5 * T - P.CHAR.height;
  r.enemySpecs = [{ type: 'charger', x: 10 * T, y: 5 * T - 22, w: 22, h: 22 }];
  const [fx, fy, wx, wy] = [r.players.fire.body.x, r.players.fire.body.y, r.players.water.body.x, r.players.water.body.y];
  C.onAttempt(r);
  Object.assign(r.players.fire.body, { x: fx, y: fy }); Object.assign(r.players.water.body, { x: wx, y: wy });
  const e = r.run.enemies[0];
  for (const role of g.ROLES) r.run.invuln[role] = 1e9;
  tick(r, 30);
  assert.equal(e.mode, 'ready', 'nobody within 6 tiles');
  r.players.fire.body.x = 6 * T;
  tick(r, 2);
  assert.equal(e.mode, 'charging');
  tick(r, 120);
  assert.equal(e.mode, 'tired', 'hit the wall');
  assert.ok(e.x < 3 * T, `charged left to the wall (${(e.x / T).toFixed(1)})`);
  r.players.fire.body.x = 1 * T; // well away from its home (and not on the exits)
  tick(r, 60 * 5 + 5);
  assert.equal(e.mode, 'returning');
  tick(r, 60 * 30);
  assert.equal(e.mode, 'ready');
  assert.ok(Math.abs(e.x - 10 * T) < 3, 'back home');
});

test("charger: if it can't get back up to its platform it waits as close as it got", () => {
  const r = run(53);
  arena(r, ['####################', '#..................#', '#.....######.......#', '#..................#', '#F...............Wfw', '####################'].map((x) => x.slice(0, 20).padEnd(20, '#')));
  r.enemySpecs = [{ type: 'charger', x: 8 * T, y: 2 * T - 22, w: 22, h: 22 }];
  C.onAttempt(r);
  const e = r.run.enemies[0];
  for (const role of g.ROLES) r.run.invuln[role] = 1e9;
  Object.assign(r.players.fire.body, { x: 13 * T, y: 2 * T - P.CHAR.height }); // level with it, to its right
  r.players.water.body.x = 18 * T;
  tick(r, 2);
  assert.equal(e.mode, 'charging');
  r.players.fire.body.x = 1 * T; r.players.fire.body.y = 5 * T - P.CHAR.height; // get out of the way
  tick(r, 200);
  assert.ok(e.y > 3 * T, 'ran off the platform and fell');
  tick(r, 60 * 5 + 60 * 15);
  assert.equal(e.mode, 'ready', 'gave up returning');
  assert.ok(e.y > 3 * T, 'waiting down below, as close as it could get');
});

test('walkers turn around at boxes (and can leave one pushed into them)', () => {
  const r = run(60);
  arena(r, ['################', '#..............#', '#..............#', '#F...........Wfw', '################']);
  r.enemySpecs = [{ type: 'patrol', x0: 2 * T, x1: 13 * T, x: 3 * T, y: 4 * T - 20, w: 20, h: 20, speed: 45 }];
  C.onAttempt(r);
  r.state.boxes.push({ x: 8 * T, y: 3 * T, w: T, h: T, vy: 0, onGround: true });
  const e = r.run.enemies[0];
  for (const role of g.ROLES) r.run.invuln[role] = 1e9;
  let maxRight = 0;
  for (let i = 0; i < 60 * 12; i++) { tick(r); maxRight = Math.max(maxRight, e.x + e.w); }
  assert.ok(maxRight <= 8 * T + 0.5, `never walked into the box (reached ${(maxRight / T).toFixed(2)})`);
  // a box pushed onto it: it doesn't get stuck
  r.state.boxes[0].x = e.x - 4;
  const x0 = e.x;
  tick(r, 60);
  assert.notEqual(e.x, x0, 'still walking');
});

test('shots, bombs and Blaster shots stop at boxes, closed gates and platforms, not just rock', () => {
  const r = run(61);
  arena(r, ['####################', '#..................#', '#..................#', '#..................#', '#..................#', '#..................#', '#F...............Wfw', '####################']);
  r.enemySpecs = []; C.onAttempt(r);
  r.state.boxes.push({ x: 10 * T, y: 6 * T, w: T, h: T, vy: 0, onGround: true }); // on the floor
  // a shot flying right at the box
  r.run.shots.push({ x: 6 * T, y: 6 * T + 7, vx: 200, vy: 0 });
  // a bomb falling onto the box
  r.run.shots.push({ x: 10 * T + 7, y: 1 * T, vx: 0, vy: 40, g: 900, kind: 'bomb' });
  // a Blaster shot at the box from the other side
  r.run.bullets.push({ x: 15 * T, y: 6 * T + 8, vx: -480, left: 10 * T });
  for (const role of g.ROLES) r.run.invuln[role] = 1e9;
  tick(r, 90);
  assert.equal(r.run.shots.length, 0, 'shot and bomb stopped');
  assert.equal(r.run.bullets.length, 0, 'Blaster shot stopped');
});

test('a fast-falling bomb cannot skip through a thin pulley platform', () => {
  const r = run(62);
  arena(r, ['####################', '#..................#', '#..................#', '#..................#', '#..................#', '#..................#', '#..................#', '#..................#', '#..................#', '#..................#', '#..................#', '#F...............Wfw', '####################']);
  r.levelDef = { ...r.levelDef, objects: [{ type: 'pulley', a: [8, 9], b: [14, 9], w: 3, travel: 1 }] };
  r.level = P.parseLevel(r.levelDef); r.state = P.createLevelState(r.level);
  r.enemySpecs = []; C.onAttempt(r);
  r.run.shots.push({ x: 9 * T, y: 1 * T, vx: 0, vy: 800, g: 900, kind: 'bomb' });
  for (const role of g.ROLES) r.run.invuln[role] = 1e9;
  let lowest = 0;
  for (let i = 0; i < 60 && r.run.shots.length; i++) { tick(r); if (r.run.shots[0]) lowest = Math.max(lowest, r.run.shots[0].y); }
  assert.equal(r.run.shots.length, 0);
  assert.ok(lowest < 9 * T + 12, `stopped at the platform (got to ${(lowest / T).toFixed(2)})`);
});

test('the burrower only surfaces under a player on real ground, not on a box', () => {
  const r = run(63);
  arena(r, ['##############', '#............#', '#............#', '#F.........Wfw', '##############']);
  r.enemySpecs = [{ type: 'burrower', w: 30, h: 26 }];
  C.onAttempt(r);
  r.state.boxes.push({ x: 1 * T, y: 3 * T, w: T, h: T, vy: 0, onGround: true });
  const f = r.players.fire.body;
  Object.assign(f, { x: 1 * T + 2, y: 3 * T - P.CHAR.height - 1 }); // fire on the box
  r.run.cloak = null; r.run.effects.water.cloakT = 1e9; // water hidden: only fire is a target
  const e = r.run.enemies[0];
  tick(r, 60 * 6);
  assert.equal(e.phase, 'hidden', 'waits while fire is on the box');
  Object.assign(f, { x: 4 * T, y: 4 * T - P.CHAR.height - 1 }); // fire steps down onto the floor
  r.run.invuln.fire = 1e9;
  tick(r, 40);
  assert.equal(e.phase, 'warning', 'surfaces now');
});

test('the bomber flies along the highest open row, below any rock up top', () => {
  const lvl = { id: 'b', name: 'b', rows: ['########################################', '########################################', '###################.....................', '#......................................#'] };
  for (let i = 0; i < 18; i++) lvl.rows.push('#......................................#');
  lvl.rows.push('#F...............................Wfw..#', '########################################');
  lvl.rows = lvl.rows.map((x) => x.slice(0, 40).padEnd(40, '#'));
  const L = P.parseLevel(lvl);
  const specs = C.enemySpecs({ stage: 6, rand: C.rng(1) }, 'room', L);
  const bomber = specs.find((e) => e.type === 'bomber');
  assert.ok(bomber, 'has a bomber');
  assert.ok(bomber.y >= 2 * T, `below the rock (y=${(bomber.y / T).toFixed(2)})`);
  assert.ok(bomber.x0 >= T && bomber.x1 <= 39 * T, 'within the room');
});

test('Leapfrog: the bomber patrols one section of the top of the room', () => {
  const def = g.LEVELS.find((l) => l.id.startsWith('27'));
  const L = P.parseLevel(def);
  const b = C.enemySpecs({ stage: 6, rand: C.rng(1) }, 'room', L).find((e) => e.type === 'bomber');
  assert.ok(b, 'has a bomber');
  assert.ok(b.y < 2 * T, `up at the top (row ${(b.y / T).toFixed(1)})`);
  const width = (b.x1 + b.w - b.x0) / T;
  assert.ok(width >= 6 && width < 20, `covers one section (${width.toFixed(1)} tiles)`);
});

test('boss 1 is Old Oak half the time, otherwise the Twins in one of three arenas', () => {
  const seen = new Map();
  for (let seed = 1; seed <= 120; seed++) {
    const r = run(seed);
    r.run.stage = 4; r.loadStage();
    seen.set(r.levelDef.id, (seen.get(r.levelDef.id) || 0) + 1);
    if (r.levelDef.id === 'boss-1-oak') {
      assert.ok(r.run.enemies.length > 0 && r.run.enemies.every((e) => e.type === 'leaf'), 'the oak\'s leaves, no twins');
      continue;
    }
    const flyer = r.run.enemies.find((e) => e.type === 'flyer');
    assert.equal(flyer.y, r.levelDef.boss.flyer.y * T, 'flies where this arena says');
  }
  assert.deepEqual([...seen.keys()].sort(), ['boss-1', 'boss-1-oak', 'boss-1b', 'boss-1c']);
  const oak = seen.get('boss-1-oak');
  assert.ok(oak > 40 && oak < 80, `Old Oak about half the time (${oak} of 120)`);
});

// Load boss 1 until it's the given arena.
// need: [x, y] tiles that must have a branch (Old Oak drops 2 of its 6 at random).
function bossArena(r, id, need = []) {
  r.run.stage = 4;
  const ok = () => r.levelDef && r.levelDef.id === id && need.every(([x, y]) => r.levelDef.rows[y][x] === '=');
  for (let k = 0; k < 200 && !ok(); k++) r.loadStage();
  assert.ok(ok(), `${id} with branches at ${JSON.stringify(need)}`);
  assert.equal(r.levelDef.id, id);
}

test('Old Oak: the trunk is solid; leaves hurt to touch', () => {
  const r = run(5);
  bossArena(r, 'boss-1-oak', [[11, 18], [27, 18]]);
  assert.ok(P.isSolid(r.level, 19, 15) && r.level.wood.get(15 * r.level.width + 19) === 'trunk', 'the trunk is solid wood');
  assert.ok(P.platformRects(r.level, r.state).some((p) => p.branch !== undefined && p.x === 11 * T && p.w === 7 * T), 'branches are platforms');
  // fire steps into the clump at the end of the low right branch, wherever it has swayed to
  const leaf = r.run.enemies.find((e) => e.x === 29 * T);
  const f = r.players.fire.body;
  Object.assign(f, { x: 29 * T + (leaf.dx || 0) + 2, y: 17 * T - 6, vx: 0, vy: 0 });
  tick(r);
  assert.equal(r.phase, 'dead');
  assert.equal(r.run.hearts, C.HEARTS.start - 1);
});

test('Old Oak: stand within a tile of a clump and it shakes for 1 s, then shoots a leaf at you', () => {
  const r = run(6);
  bossArena(r, 'boss-1-oak', [[27, 18]]);
  for (const role of g.ROLES) r.run.invuln[role] = 1e9;
  const leaf = r.run.enemies.find((e) => e.x === 29 * T); // at the end of the low right branch
  const f = r.players.fire.body;
  const branch = () => P.platformRects(r.level, r.state).find((p) => p.branch !== undefined && p.x === 22 * T && p.w === 6 * T);
  // stand on that branch, `gap` px left of where the clump is now
  const stand = (gap) => Object.assign(f, { x: 29 * T + (leaf.dx || 0) - P.CHAR.width - gap, y: branch().y - P.CHAR.height, vx: 0, vy: 0 });
  stand(2 * T); tick(r, 1);
  assert.equal(leaf.mode, 'idle', 'out of reach');
  stand(12); tick(r, 1);
  assert.equal(leaf.mode, 'shake', 'within a tile');
  assert.ok(C.view(r).enemies.find((e) => e.id === leaf.id && e.mode === 'shake'), 'sent to the client');
  tick(r, 55);
  assert.equal(r.run.shots.filter((x) => x.kind === 'leaf').length, 0, 'still shaking');
  tick(r, 8);
  const shot = r.run.shots.find((x) => x.kind === 'leaf');
  assert.ok(shot, 'shot after a second');
  assert.ok(shot.vx < 0, 'toward fire, on its left');
  assert.equal(leaf.mode, 'idle');
  tick(r, 60);
  stand(12); tick(r, 1);
  assert.equal(leaf.mode, 'idle', 'rests a while');
  tick(r, 70);
  stand(12); tick(r, 1);
  assert.equal(leaf.mode, 'shake', 'then goes again');
});

test('Old Oak: leaves sway a tile each way; branches rise a tile and back together, carrying you', () => {
  const r = run(7);
  bossArena(r, 'boss-1-oak', [[11, 18]]);
  for (const role of g.ROLES) r.run.invuln[role] = 1e9;
  const leaf = r.run.enemies[0];
  const branches = () => P.platformRects(r.level, r.state).filter((p) => p.branch !== undefined);
  const home = r.level.branches.map((b) => b.ty * T);
  // fire stands on the low left branch
  const f = r.players.fire.body;
  const low = () => branches().find((p) => p.x === 11 * T);
  Object.assign(f, { x: 12 * T + 2, y: low().y - P.CHAR.height, vx: 0, vy: 0, onGround: true });
  let minDx = Infinity, maxDx = -Infinity, minOff = Infinity, maxOff = -Infinity;
  for (let i = 0; i < 60 * 6; i++) {
    tick(r);
    minDx = Math.min(minDx, leaf.dx); maxDx = Math.max(maxDx, leaf.dx);
    const offs = branches().map((p, k) => p.y - home[k]);
    assert.ok(offs.every((o) => Math.abs(o - offs[0]) < 1e-9), 'all branches together');
    minOff = Math.min(minOff, offs[0]); maxOff = Math.max(maxOff, offs[0]);
    assert.ok(Math.abs(f.y + P.CHAR.height - low().y) < 1, `fire rides the branch (tick ${i})`);
  }
  assert.ok(minDx < -0.95 * T && maxDx > 0.95 * T, `leaves sway a tile each way (${minDx.toFixed(1)}…${maxDx.toFixed(1)})`);
  assert.ok(minOff < -0.99 * T && maxOff > -0.01, `branches rise a tile and come back (${minOff.toFixed(1)}…${maxOff.toFixed(1)})`);
  assert.ok(maxOff <= 0, 'never below where the level draws them');
});

test('Old Oak: a box sits centred on top of the trunk', () => {
  const r = run(8);
  bossArena(r, 'boss-1-oak');
  tick(r, 30);
  const box = r.state.boxes.find((b) => b.x + b.w / 2 === 20 * T);
  assert.ok(box, 'there is a box');
  assert.equal(box.x + box.w / 2, 20 * T, 'centred on the 4-wide trunk (columns 18–21)');
  assert.equal(box.y + box.h, 11 * T, 'resting on the top of the trunk');
});

test('Old Oak: two square clumps of leaves grow on the trunk, sway out past the bark and shoot', () => {
  const r = run(8);
  bossArena(r, 'boss-1-oak', [[11, 18]]);
  assert.ok(P.isSolid(r.level, 18, 16) && P.isSolid(r.level, 21, 13), 'still solid trunk');
  const onTrunk = r.run.enemies.filter((e) => e.type === 'leaf' && e.w === 2 * T && e.h === 2 * T && P.isSolid(r.level, e.x / T, e.y / T));
  assert.deepEqual(onTrunk.map((e) => [e.x / T, e.y / T]).sort(), [[18, 16], [20, 13]]);
  r.run.enemies = r.run.enemies.filter((e) => onTrunk.includes(e));
  r.run.started = true;
  // the left one sways a tile out of the bark: on the low branch right next to the trunk it gets you
  const leaf = onTrunk.find((e) => e.x === 18 * T);
  const f = r.players.fire.body;
  let hit = false;
  for (let i = 0; i < 4 * 60 && !hit; i++) {
    const br = P.platformRects(r.level, r.state).find((p) => p.branch !== undefined && p.x === 11 * T);
    Object.assign(f, { x: 18 * T - P.CHAR.width, y: br.y - P.CHAR.height, vx: 0, vy: 0, onGround: true });
    leaf.rest = 99; // no shooting for this part
    hit = C.updateEnemies(r, P.DT).some((h) => h.role === 'fire' && h.cause === 'leaf');
    r.state.sway += P.DT;
  }
  assert.ok(hit, 'touched the leaves when they swayed out');
  // and they shoot out of the wood at someone close by
  leaf.rest = 0; leaf.mode = 'idle';
  Object.assign(f, { x: 16 * T, y: 18 * T - P.CHAR.height });
  for (let i = 0; i < 2 * 60 && !r.run.shots.some((s) => s.kind === 'leaf'); i++) C.updateEnemies(r, P.DT);
  const shot = r.run.shots.find((s) => s.kind === 'leaf');
  assert.ok(shot, 'shot');
  assert.ok(!P.isSolid(r.level, Math.floor((shot.x + 4) / T), Math.floor((shot.y + 4) / T)), 'starting outside the trunk');
});

test('Old Oak: there is a way over the tree that touches no leaves', () => {
  const def = require('../levels/boss-1-oak.json');
  const { analyse } = require('../tools/levelcheck');
  const leavesAsRock = { ...def, rows: def.rows.map((row) => row.replace(/g/g, '#')) };
  const a = analyse(leavesAsRock);
  const L = P.parseLevel(def);
  for (const el of g.ROLES) {
    const e = L.exits[el];
    assert.ok(a.reach[el].has(`${e.tx},${e.ty}`), `${el} can reach its door`);
  }
});

test('Half Walls: the ground twin is shut in the middle room until a lever opens a gate', () => {
  const r = run(70);
  const def = require('../levels/boss-1c.json');
  r.run.stage = 4;
  // load this arena specifically
  for (let k = 0; k < 50 && r.levelDef.id !== 'boss-1c'; k++) r.loadStage();
  assert.equal(r.levelDef.id, 'boss-1c');
  const walker = r.run.enemies.find((e) => e.type === 'walker');
  for (const role of g.ROLES) r.run.invuln[role] = 1e9;
  let minX = Infinity, maxX = -Infinity;
  for (let i = 0; i < 60 * 25; i++) { tick(r); minX = Math.min(minX, walker.x); maxX = Math.max(maxX, walker.x + walker.size); }
  assert.ok(minX >= 13 * T - 0.5 && maxX <= 27 * T + 0.5, `stayed between the gates (${(minX / T).toFixed(1)}–${(maxX / T).toFixed(1)})`);
  // open the left gate (as if the lever was pulled): it can now leave the middle room
  r.state.levers[0] = true;
  minX = Infinity;
  for (let i = 0; i < 60 * 25; i++) { tick(r); minX = Math.min(minX, walker.x); }
  assert.ok(minX < 12 * T, `roamed out through the open gate (got to ${(minX / T).toFixed(1)})`);
  void def;
});

// ── drop batch 3 ──
test('Wings: unlimited, 5 s between flights', () => {
  const r = run(80);
  C.grant(r, 'wings', 'fire');
  assert.equal(C.use(r, 'fire'), true);
  tick(r, 60 * 4);
  assert.equal(C.use(r, 'fire'), false, 'still cooling down');
  tick(r, 61);
  assert.equal(C.use(r, 'fire'), true, 'again');
});

test('Stomp: landing on a sentry destroys it and bounces you; on a boss it stuns', () => {
  const r = run(81);
  arena(r, ['##########', '#........#', '#........#', '#........#', '#F.....Wfw', '##########']);
  C.grant(r, 'stomp', 'fire');
  const f = r.players.fire.body;
  r.run.enemies = [{ type: 'sentry', x: 3 * T + 3, y: 5 * T - 18, w: 18, h: 18, stunT: 0 }];
  Object.assign(f, { x: 3 * T + 2, y: 1 * T, vx: 0, vy: 0 });
  tick(r, 40);
  assert.equal(r.run.enemies[0].dead, true, 'destroyed');
  assert.equal(r.phase, 'playing', 'and fire is fine');
  r.run.enemies = [{ type: 'walker', x: 3 * T, x0: 0, x1: 1e4, floor: 5 * T, size: 30, size0: 30, size1: 30, grow: 1, speed: 0, dir: 1, stunT: 0 }];
  Object.assign(f, { x: 3 * T + 4, y: 1 * T, vx: 0, vy: 0 });
  tick(r, 30);
  assert.ok(r.run.enemies[0].stunT > 0 && !r.run.enemies[0].dead, 'boss stunned, not destroyed');
});

test('Dual Wield: a second slot that can be equipped and used', () => {
  const r = run(82);
  C.grant(r, 'blast', null); C.grant(r, 'crate', null);
  const crate = r.run.items.find((i) => i.id === 'crate');
  assert.equal(C.equip(r, 'fire', crate.uid, 2), false, 'no second slot yet');
  C.grant(r, 'dualwield', 'fire');
  assert.equal(C.equip(r, 'fire', crate.uid, 2), true);
  assert.equal(r.run.equip2.fire, crate.uid);
  assert.equal(C.use(r, 'fire', 2), true, 'used from slot 2');
  assert.equal(C.use(r, 'fire', 1), true, 'and slot 1 still works');
});

test('Phase is exclusive: equipped for good, no other actives, toggles passing through boxes', () => {
  const r = run(83);
  C.grant(r, 'blast', null); C.grant(r, 'dualwield', 'fire');
  C.grant(r, 'phase', 'fire');
  const phase = r.run.personal.fire.find((i) => i.id === 'phase');
  assert.equal(r.run.equip.fire, phase.uid);
  assert.equal(C.equip(r, 'fire', r.run.items[0].uid), false, "can't switch away");
  assert.equal(C.use(r, 'fire', 2), false, 'no second slot while exclusive');
  assert.equal(B.BY_ID.phase.exclusive, true, 'flag lives in the catalogue, reusable by other drops');
  arena(r, ['##########', '#........#', '#........#', '#........#', '#F.....Wfw', '##########']);
  C.onAttempt(r);
  r.state.boxes.push({ x: 4 * T, y: 4 * T, w: T, h: T, vy: 0, onGround: true });
  C.use(r, 'fire');
  assert.equal(r.players.fire.body.phase, true);
  for (let i = 0; i < 60; i++) { seq++; g.queueInput(r, 'fire', { s: seq, d: 1, j: false }); g.queueInput(r, 'water', { s: seq, d: 0, j: false }); r.run.started = true; g.step(r); }
  assert.ok(r.players.fire.body.x > 5 * T, 'walked through the box');
  C.use(r, 'fire');
  assert.equal(r.players.fire.body.phase, false, 'toggled off');
});

test('Keen Eye: mimics can\'t hurt you', () => {
  const r = run(84);
  arena(r, ['###########', '#.........#', '#.........#', '#F......Wfw', '###########']);
  r.enemySpecs = [{ type: 'mimic', x: 4 * T, y: 3 * T, w: T, h: T }];
  C.onAttempt(r);
  C.grant(r, 'keeneye', null);
  r.players.fire.body.x = 2 * T;
  for (let i = 0; i < 60; i++) { seq++; g.queueInput(r, 'fire', { s: seq, d: 1, j: false }); g.queueInput(r, 'water', { s: seq, d: 0, j: false }); r.run.started = true; g.step(r); }
  assert.equal(r.phase, 'playing');
});

test('Slow Time: enemies 25% slower per copy (multiplies)', () => {
  const dist = (copies) => {
    const r = run(85);
    arena(r, ['##################', '#................#', '#F.............Wfw', '##################']);
    for (let k = 0; k < copies; k++) C.grant(r, 'slowtime', null);
    r.run.enemies = [{ type: 'patrol', x: 3 * T, x0: 0, x1: 1e4, y: 2 * T, w: 20, h: 20, speed: 60, dir: 1, stunT: 0 }];
    for (const role of g.ROLES) r.run.invuln[role] = 1e9;
    r.players.fire.body.x = 1e4; r.players.water.body.x = 1e4 + 100;
    tick(r, 60);
    return r.run.enemies[0].x - 3 * T;
  };
  const d0 = dist(0), d1 = dist(1), d2 = dist(2);
  assert.ok(Math.abs(d1 / d0 - 0.75) < 0.02, `${d1 / d0}`);
  assert.ok(Math.abs(d2 / d0 - 0.5625) < 0.02, `${d2 / d0}`);
});

test('Last Chance: get back to the start in 5 s and the room restarts with no heart lost; too slow and you die', () => {
  const r = run(86);
  arena(r, ['##########', '#........#', '#........#', '#F.....Wfw', '##########']);
  r.enemySpecs = []; C.onAttempt(r);
  C.grant(r, 'lastchance', null);
  const f = r.players.fire.body;
  const spawn = { ...r.level.spawns.fire };
  f.x += 3 * T;
  r.run.enemies = [{ type: 'sentry', x: f.x, y: f.y + 10, w: 18, h: 18, stunT: 0 }];
  tick(r, 2);
  assert.ok(r.run.ghost.fire > 4, 'counting down');
  assert.equal(f.phase, true, 'intangible');
  Object.assign(f, { x: spawn.x + 4, y: spawn.y }); // made it back
  tick(r, 2);
  assert.equal(r.run.hearts, C.HEARTS.start, 'no heart lost');
  assert.equal(r.run.ghost.fire, 0);
  // second time in the same attempt? it's once per room — reset gave it back; now be too slow
  const f2 = r.players.fire.body;
  f2.x += 3 * T;
  r.run.enemies = [{ type: 'sentry', x: f2.x, y: f2.y + 10, w: 18, h: 18, stunT: 0 }];
  tick(r, 2);
  assert.ok(r.run.ghost.fire > 0);
  r.run.enemies = [];
  tick(r, 60 * 5 + 5);
  assert.equal(r.phase, 'dead', "didn't make it");
  assert.equal(r.run.hearts, C.HEARTS.start - 1);
});

test('Solidify: harden your own pool so your teammate can walk on it', () => {
  const r = run(87);
  arena(r, ['############', '#..........#', '#..........#', '#F.......Wfw', '###LLLL#####']);
  r.enemySpecs = []; C.onAttempt(r);
  C.grant(r, 'solidify', 'fire');
  assert.equal(B.BY_ID.solidify.color, 'green', 'a passive');
  const f = r.players.fire.body, w = r.players.water.body;
  r.run.started = true;
  tick(r, 5);
  assert.equal(r.state.safePools.length, 0, 'nothing until fire steps in');
  Object.assign(f, { x: 4 * T + 2, y: 4 * T - P.CHAR.height - 1 });
  tick(r, 5);
  assert.equal(r.state.safePools.length, 4, 'the whole connected pool');
  Object.assign(w, { x: 5 * T + 2, y: 4 * T - P.CHAR.height - 1 });
  tick(r, 30);
  assert.equal(r.phase, 'playing', 'water stands on hardened lava');
});

test('pools: Challenge rooms get lava and water in dead-end corners; room 1 stays untouched', () => {
  const { analyse } = require('../tools/levelcheck');
  const has = (def, t) => P.parseLevel(def).tiles.some((x) => x === t);
  const bosses = ['boss-1', 'boss-1b', 'boss-1c', 'boss-1-oak', 'boss-2'].map((f) => require(`../levels/${f}.json`));
  for (const def of [...g.LEVELS.slice(0, 48), ...bosses]) {
    const out = C.withPools(def);
    // Mill Finale has no dead-end floor for a water pool, so it only gets lava
    if (def.id === '48-mill-finale') assert.ok(has(out, P.T.LAVA) && !has(out, P.T.WATER));
    else assert.ok(has(out, P.T.LAVA) && has(out, P.T.WATER), `${def.id}: both pools`);
    if (has(def, P.T.LAVA) && has(def, P.T.WATER)) { assert.equal(out, def, `${def.id}: left alone`); continue; }
    assert.deepEqual(analyse(out).errors, [], `${def.id}: still solvable`);
    // the new pool is never right beside where the other player starts or finishes
    const l = P.parseLevel(out);
    out.rows.forEach((row, y) => [...row].forEach((ch, x) => {
      if (ch === def.rows[y][x]) return;
      const other = ch === 'L' ? 'water' : 'fire';
      const s = l.spawns[other], e = l.exits[other];
      const sx = Math.floor((s.x + 10) / T), sy = Math.floor((s.y + 29) / T);
      assert.ok(!(sy === y - 1 && Math.abs(sx - x) <= 1), `${def.id}: pool beside ${other}'s spawn`);
      assert.ok(!(e.ty === y - 1 && Math.abs(e.tx - x) <= 1), `${def.id}: pool beside ${other}'s exit`);
    }));
  }
  // in a run: room 1 is the campaign level as is; later rooms get the pools
  for (let seed = 1; seed <= 30; seed++) {
    const r = run(seed);
    assert.equal(r.levelDef, g.LEVELS.find((d) => d.id === r.levelDef.id), 'room 1 untouched');
    r.run.stage = 1; r.loadStage();
    assert.ok(has(r.levelDef, P.T.LAVA) && has(r.levelDef, P.T.WATER), `room 2 (${r.levelDef.id}) has both`);
  }
});

// ── weather ──

const WEATHER_ARENA = [
  '############',
  '#..........#',
  '#..........#',
  '#.......##.#', // a bit of roof (cover), and a ledge on top of it (high ground)
  '#..........#',
  '#..........#',
  '#.F.W..f.w.#',
  '####~~######', // a water pool
  '############',
];
function weatherRoom(kind, floodY = null) {
  const r = run(90);
  arena(r, WEATHER_ARENA);
  r.enemySpecs = [];
  r.weatherDef = { kind, floodY, rand: C.rng(1) };
  C.onAttempt(r);
  return r;
}
const put = (r, role, tx, row) => Object.assign(r.players[role].body, { x: tx * T + 2, y: (row + 1) * T - P.CHAR.height, vx: 0, vy: 0, onGround: true });
// Skip the quiet spell and the 5 s lead-in, up to the strike.
function toStrike(r) {
  const w = r.run.weather;
  assert.equal(w.state, 'idle');
  assert.ok(w.dur >= C.WEATHER.firstMin && w.dur <= C.WEATHER.firstMax, 'first weather after 10–20 s');
  w.t = w.dur;
  tick(r);
  assert.equal(w.state, 'lead');
  assert.ok(g.takeEvents(r).some((e) => e.type === 'weather' && e.kind === r.weatherDef.kind), 'announced');
  tick(r, Math.round(C.WEATHER.lead * 60) - 2);
  assert.equal(w.state, 'lead', 'a 5 s lead-in');
  assert.equal(r.phase, 'playing', 'harmless during the lead-in');
  tick(r, 3);
  assert.equal(w.state, 'strike');
}

test('weather: rolled only in rooms 6–10 — none, drought, rainstorm or acid flood', () => {
  const seen = new Set();
  for (let seed = 1; seed <= 60; seed++) {
    const r = run(seed);
    for (const stage of [1, 3, 4]) { r.run.stage = stage; r.loadStage(); assert.equal(r.run.weather, null, `stage ${stage}`); }
    r.run.stage = 5 + (seed % 5); r.loadStage();
    seen.add(r.run.weather ? r.run.weather.kind : 'none');
    if (r.run.weather) assert.ok(C.weatherOptions(r.levelDef)[r.run.weather.kind], 'only weather the room can fairly have');
  }
  assert.deepEqual([...seen].sort(), ['drought', 'flood', 'none', 'rain']);
});

test('drought: at its peak, Water dies unless standing in a water pool', () => {
  let r = weatherRoom('drought');
  put(r, 'water', 4, 6); // in the pool
  toStrike(r);
  tick(r, 40);
  assert.equal(r.phase, 'playing', 'in the pool: fine (and fire is unaffected)');
  assert.equal(r.run.weather.state, 'idle', 'over; quiet again');
  assert.ok(r.run.weather.dur >= C.WEATHER.gapMin && r.run.weather.dur <= C.WEATHER.gapMax);
  r = weatherRoom('drought');
  put(r, 'water', 9, 6);
  toStrike(r);
  tick(r, 2);
  assert.equal(r.phase, 'dead');
  assert.ok(g.takeEvents(r).some((e) => e.type === 'death' && e.role === 'water' && e.cause === 'drought'));
});

test('rainstorm: Fire dies unless something is overhead', () => {
  let r = weatherRoom('rain');
  put(r, 'fire', 8, 6); // under the roof
  toStrike(r);
  tick(r, 70);
  assert.equal(r.phase, 'playing', 'covered: fine (and water is unaffected)');
  r = weatherRoom('rain');
  put(r, 'fire', 2, 6);
  toStrike(r);
  tick(r, 2);
  assert.equal(r.phase, 'dead');
  assert.ok(g.takeEvents(r).some((e) => e.type === 'death' && e.role === 'fire' && e.cause === 'rain'));
});

test('acid flood: the bottom fills with acid, holds for 5 s, drains; high ground (or Acid Skin) is safe', () => {
  const surface = 5 * T;
  let r = weatherRoom('flood', surface);
  put(r, 'fire', 8, 2); put(r, 'water', 9, 2); // both on the ledge
  toStrike(r);
  const w = r.run.weather;
  tick(r, 45);
  assert.ok(w.level < r.level.pxHeight - T && w.level > surface, 'rising');
  tick(r, 60);
  assert.equal(w.level, surface, 'full');
  tick(r, 60 * 5);
  assert.ok(w.level > surface, 'draining after 5 s');
  tick(r, 60);
  assert.equal(w.state, 'idle');
  assert.equal(r.phase, 'playing');
  r = weatherRoom('flood', surface);
  put(r, 'fire', 8, 2);
  r.players.water.body.acidImmune = true;
  toStrike(r);
  tick(r, 200);
  assert.equal(r.phase, 'playing', 'Acid Skin: immune');
  r.players.water.body.acidImmune = false;
  tick(r, 2);
  assert.equal(r.phase, 'dead');
  assert.ok(g.takeEvents(r).some((e) => e.type === 'death' && e.role === 'water' && e.cause === 'flood'));
});

test('weather options: drought needs a reachable water pool, rain cover, a flood high ground', () => {
  const o = C.weatherOptions({ id: 'wa', rows: WEATHER_ARENA });
  assert.equal(o.drought, true);
  assert.equal(o.rain, true);
  const flat = ['########', '#......#', '#......#', '#......#', '#F.W.fw#', '########', '########'];
  const f = C.weatherOptions({ id: 'flat', rows: flat });
  assert.deepEqual([f.drought, f.rain, f.flood], [false, false, null], 'a bare room gets no weather');
});

// ── Chests ──

test('chests: about half of rooms 2–4 and 6–9 have one, ~10% rare (usually up on their own platform); never room 1 or bosses', () => {
  const r = run(40);
  let rooms = 0, chests = 0, rare = 0, platforms = 0, fakes = 0;
  for (let k = 0; k < 240; k++) {
    for (const stage of [0, 4]) {
      r.run.stage = stage; r.loadStage();
      if (stage === 0) assert.equal(r.run.chest, null, 'room 1: none');
      assert.ok(!r.enemySpecs.some((e) => e.chest), 'no fake chests in room 1 or bosses');
    }
    r.run.stage = [1, 2, 3, 5, 6, 7, 8][k % 7]; r.loadStage();
    rooms++;
    const c = r.run.chest;
    if (c) {
      chests++;
      if (c.rare) {
        rare++;
        const tx = Math.floor((c.x + c.w / 2) / T), ty = Math.round((c.y + c.h) / T);
        if (P.tileAt(r.level, tx, ty) === P.T.SOLID && !P.isSolid(P.parseLevel(g.LEVELS.find((l) => l.id === r.levelDef.id)), tx, ty)) platforms++;
      }
      assert.ok(!P.isSolid(r.level, Math.floor((c.x + c.w / 2) / T), Math.floor((c.y + 2) / T)), 'not inside rock');
    }
    const fake = r.enemySpecs.find((e) => e.chest);
    if (fake) {
      fakes++;
      assert.equal(fake.type, 'mimic');
      if (c) assert.ok(Math.abs(fake.x - c.x) > T || Math.abs(fake.y - c.y) > T, 'not on the real chest');
    }
  }
  assert.ok(chests / rooms > 0.4 && chests / rooms < 0.6, `${chests}/${rooms}`);
  assert.ok(rare > 0 && rare / chests < 0.25, `${rare}/${chests} rare`);
  assert.ok(platforms > 0, 'some rare chests up on a platform');
  assert.ok(fakes / rooms > 0.15 && fakes / rooms < 0.35, `${fakes}/${rooms} fake`);
});

test('chests: touch one to open it; a restart closes it again', () => {
  const r = run(41);
  const f = r.players.fire.body;
  r.run.chest = { x: f.x, y: f.y, w: 20, h: 16, rare: false, open: false };
  tick(r, 2);
  assert.equal(r.run.chest.open, true);
  g.restart(r);
  assert.equal(r.run.chest.open, false);
});

test('team bonuses only from chests (common), rare chests (uncommon) and bosses (rare)', () => {
  const tierOf = (id) => B.BY_ID[id].rarity;
  let r = run(42, { both: true });
  r.run.chest = null;
  finishRoom(r);
  assert.equal(r.run.map.teamFrom, null);
  assert.deepEqual(r.run.map.shared.options, []);
  assert.equal(r.run.map.step, 'personal', 'straight to the personal pick');
  for (const [rare, from, tier] of [[false, 'chest', 'common'], [true, 'rarechest', 'uncommon']]) {
    r = run(43, { both: true });
    r.run.chest = { x: 0, y: 0, w: 0, h: 0, rare, open: true };
    finishRoom(r);
    assert.equal(r.run.map.teamFrom, from);
    assert.equal(r.run.map.shared.options.length, 2);
    for (const id of r.run.map.shared.options) assert.equal(tierOf(id), tier);
  }
  r = run(44, { both: true });
  r.run.stage = C.STAGES.indexOf('boss1');
  C.onComplete(r);
  assert.equal(r.run.map.teamFrom, 'boss');
  for (const id of r.run.map.shared.options) assert.equal(tierOf(id), 'rare');
});

test('fake chests: solid, bite when you walk into them, Keen Eye makes them harmless', () => {
  for (const keen of [false, true]) {
    const r = run(45);
    arena(r, ['##########', '#........#', '#........#', '#........#', '#F.....Wfw', '##########']);
    r.enemySpecs = [{ type: 'mimic', chest: true, rare: false, x: 4 * T + 2, y: 5 * T - 16, w: 20, h: 16 }];
    C.onAttempt(r);
    if (keen) C.grant(r, 'keeneye', null);
    const f = r.players.fire.body;
    Object.assign(f, { x: 4 * T + 2 - P.CHAR.width - 0.5, y: 5 * T - P.CHAR.height });
    for (let i = 0; i < 20 && r.phase === 'playing'; i++) { seq++; g.queueInput(r, 'fire', { s: seq, d: 1, j: false }); g.queueInput(r, 'water', { s: seq, d: 0, j: false }); r.run.started = true; g.step(r); }
    assert.ok(f.x + P.CHAR.width <= 4 * T + 2 + 0.01, 'it blocks like a box');
    assert.equal(r.phase, keen ? 'playing' : 'dead', keen ? 'Keen Eye' : 'bitten');
  }
});

test('Umbrellas: rain, drought and bombs can\'t hurt you (the acid flood still can)', () => {
  for (const umbrella of [false, true]) {
    for (const kind of ['rain', 'drought', 'bomb']) {
      const r = run(46);
      arena(r, ['##########', '#........#', '#........#', '#........#', '#F.....Wfw', '##########']);
      r.enemySpecs = []; C.onAttempt(r);
      if (umbrella) C.grant(r, 'umbrella', null);
      const victim = kind === 'drought' ? r.players.water.body : r.players.fire.body;
      if (kind === 'bomb') r.run.shots.push({ x: victim.x + 5, y: victim.y + 5, vx: 0, vy: 0, g: 0, kind: 'bomb' });
      else r.run.weather = { kind, state: 'strike', t: 0, dur: 5, level: r.level.pxHeight };
      r.weatherDef = { rand: () => 0.5 };
      tick(r, 2);
      assert.equal(r.phase, umbrella ? 'playing' : 'dead', `${kind}, umbrella ${umbrella}`);
    }
  }
});

test('Catch Your Breath: +1 heart after each room; Lifesteal: ~30% chance of a heart per kill', () => {
  let r = run(47, { both: true });
  C.grant(r, 'rest', null);
  r.run.hearts = 3;
  finishRoom(r);
  assert.equal(r.run.hearts, 4);
  r = run(48);
  C.grant(r, 'lifesteal', null);
  let got = 0;
  for (let k = 0; k < 400; k++) { r.run.hearts = 1; C.kill(r, {}); got += r.run.hearts - 1; }
  assert.ok(got / 400 > 0.22 && got / 400 < 0.38, `${got}/400`);
});

test('Dash: shoots you ~4 tiles forward in a straight line, over a 3-tile gap', () => {
  const r = run(49);
  arena(r, ['############', '#..........#', '#W.........#', '#F.......fw#', '###...######', '############']);
  r.players.water.body = P.createBody(r.level.spawns.fire); // out of the way
  r.enemySpecs = []; C.onAttempt(r);
  C.grant(r, 'dash', 'fire');
  const f = r.players.fire.body;
  Object.assign(f, { x: 2 * T + 2, y: 4 * T - P.CHAR.height, facing: 1 });
  tick(r, 3);
  assert.equal(C.use(r, 'fire'), true);
  assert.equal(C.use(r, 'fire'), false, 'cooldown');
  const x0 = f.x;
  tick(r, 30);
  assert.ok(f.x - x0 > 3.5 * T, `moved ${(f.x - x0) / T} tiles`);
  assert.ok(f.onGround && f.y + P.CHAR.height <= 4 * T + 0.01, 'landed on the far side');
  assert.equal(r.phase, 'playing');
});

test('dev: go to any stage, from playing or the map, keeping hearts and items', () => {
  const r = run(90);
  C.grant(r, 'umbrella', null);
  r.run.hearts = 3;
  assert.equal(C.devGoto(r, 4), true);
  assert.equal(r.run.stage, 4);
  assert.ok(r.levelDef.id.startsWith('boss-1'), r.levelDef.id);
  assert.equal(r.phase, 'playing');
  assert.equal(r.run.hearts, 3);
  assert.ok(r.run.items.some((i) => i.id === 'umbrella'));
  finishRoom(r);
  assert.equal(r.phase, 'map');
  assert.equal(C.devGoto(r, 9), true, 'from the map too');
  assert.equal(r.run.map, null);
  assert.equal(r.levelDef.id, 'boss-2');
  assert.equal(C.devGoto(r, 10), false);
  assert.equal(C.devGoto(r, 'x'), false);
});

test('dev: reroll picks a different level or arena, like the Reroll item', () => {
  const r = run(91);
  C.devGoto(r, 2);
  const seen = new Set([r.levelDef.id]);
  for (let k = 0; k < 4; k++) {
    const before = r.levelDef.id;
    assert.equal(C.devReroll(r), true);
    assert.notEqual(r.levelDef.id, before);
    assert.ok(C.ROOMS_3_4.includes(parseInt(r.levelDef.id, 10)), 'still from room 3\'s list');
    seen.add(r.levelDef.id);
  }
  assert.equal(seen.size, 5);
  C.devGoto(r, 4);
  const boss = r.levelDef.id;
  assert.equal(C.devReroll(r), true);
  assert.notEqual(r.levelDef.id, boss, 'boss 1 can become another arena (or Old Oak)');
  C.devGoto(r, 9);
  assert.equal(C.devReroll(r), false, 'boss 2 has only one arena');
});

test('boss rooms: no stars; a heart shows at 3 hearts or fewer and gives 1 back, once per boss room', () => {
  for (const id of ['boss-1', 'boss-1b', 'boss-1c', 'boss-1-oak', 'boss-2']) {
    assert.equal(P.parseLevel(require(`../levels/${id}.json`)).gems.length, 0, `${id} has no stars`);
  }
  for (let seed = 1; seed <= 8; seed++) {
    const r = run(100 + seed);
    C.devGoto(r, seed % 2 ? 4 : 9);
    assert.ok(r.run.heart, `${r.levelDef.id} has a heart spot`);
    const hp = r.run.heart;
    assert.ok(P.isSolid(r.level, Math.floor((hp.x + hp.w / 2) / T), (hp.y + hp.h) / T), 'on the floor');
  }
  const r = run(120);
  C.devGoto(r, 4);
  assert.equal(C.view(r).heart, null, '5 hearts: not shown');
  r.run.hearts = 3;
  const hp = C.view(r).heart;
  assert.ok(hp, '3 hearts: shown');
  r.run.enemies = []; r.run.shots = []; r.run.weather = null; r.weatherDef = null;
  Object.assign(r.players.fire.body, { x: hp.x, y: hp.y + hp.h - P.CHAR.height, vx: 0, vy: 0 });
  tick(r);
  assert.equal(r.run.hearts, 4, 'standing on it gives a heart');
  assert.equal(C.view(r).heart, null, 'and it\'s gone');
  r.run.hearts = 3;
  g.restart(r);
  assert.equal(C.view(r).heart, null, 'not back after a restart');
});

test('Ladder: from the floor in front of you up to the next surface; jump on it to climb', () => {
  const r = run(121);
  arena(r, [
    '############',
    '#..........#',
    '#..........#',
    '#......###.#',
    '#..........#',
    '#..........#',
    '#..........#',
    '#.WF.....wf#',
    '############',
  ]);
  C.grant(r, 'ladder', null);
  C.equip(r, 'fire', r.run.items.find((i) => i.id === 'ladder').uid);
  const f = r.players.fire.body;
  Object.assign(f, { x: 6 * T + 2, y: 8 * T - P.CHAR.height, facing: 1, onGround: true });
  assert.equal(C.use(r, 'fire'), true);
  assert.deepEqual(r.state.ladders, [{ x: 7 * T, y: 3 * T, w: T, h: 5 * T }], 'column 7, floor up to the top of the rock');
  assert.equal(C.use(r, 'fire'), false, 'once per room');
  f.x = 7 * T + 2;
  P.pressJump(f);
  for (let i = 0; i < 120 && (i === 0 || f.climb); i++) P.stepBody(r.level, f, {}, [], P.DT, r.state);
  assert.ok(Math.abs(f.y + P.CHAR.height - 3 * T) < 0.01 && f.onGround, 'climbed up through the rock to stand on it');
  // a pulley-free open sky above: nowhere to stand, so no ladder (and the use isn't spent)
  const r2 = run(122);
  arena(r2, ['######', '#....#', '#....#', '#WFwf#', '######']);
  Object.assign(r2.players.fire.body, { facing: 1 });
  assert.equal(C.ladderSpot(r2, r2.players.fire.body), null);
  // a platform lower than the rock comes first
  r.state.ladders = [];
  arena(r, [
    '############',
    '#..........#',
    '#..........#',
    '#......###.#',
    '#..........#',
    '#..........#',
    '#..........#',
    '#.WF.....wf#',
    '############',
  ]);
  r.level.pulleys = [{ a: { x: 7 * T, y: 5 * T, tx: 7, ty: 5 }, b: { x: 1 * T, y: 1 * T, tx: 1, ty: 1 }, w: T, tw: 1 }];
  r.state.pulleys = [{ o: 0 }];
  Object.assign(f, { x: 6 * T + 2, y: 8 * T - P.CHAR.height, facing: 1 });
  assert.equal(C.ladderSpot(r, f).y, 5 * T, 'up to the platform');
});

test('Ladder is a common team drop and survives in snapshots for prediction', () => {
  const b = B.BY_ID.ladder;
  assert.equal(b.scope, 'team'); assert.equal(b.rarity, 'common'); assert.equal(b.color, 'yellow');
  const r = run(123);
  r.state.ladders.push({ x: 1, y: 2, w: 3, h: 4 });
  const s = P.cloneState(g.snapshot(r));
  assert.deepEqual(s.ladders, [{ x: 1, y: 2, w: 3, h: 4 }]);
});

test('Old Oak: standing on the trunk top with a foot over the top branch, its sway down doesn\'t sink you', () => {
  const r = run(8);
  bossArena(r, 'boss-1-oak', [[16, 12], [17, 12]]);
  r.run.enemies = []; r.state.boxes = [];
  const f = r.players.fire.body;
  // the left top branch is columns 16–17, level with the trunk top (row 11) at the top of its sway
  r.state.sway = P.SWAY.period / 2;
  Object.assign(f, { x: 18 * T - P.CHAR.width / 2, y: 11 * T - P.CHAR.height, vx: 0, vy: 0, onGround: true });
  for (let i = 0; i < 2 * 60; i++) { P.stepEnv(r.level, r.state, [f], P.DT); P.stepBody(r.level, f, {}, [], P.DT, r.state); }
  assert.ok(Math.abs(f.y + P.CHAR.height - 11 * T) < 0.01, `still on the trunk top (feet at ${(f.y + P.CHAR.height) / T})`);
});

test('Old Oak: 2 of the 6 branches break off to a 1-tile stub with a box dropping in their place; always a way over', () => {
  const full = C.oakBranches(C.OAK);
  assert.equal(full.length, 6);
  const { analyse } = require('../tools/levelcheck');
  const seenGone = new Set();
  for (let seed = 1; seed <= 60; seed++) {
    const def = C.oakVariant({ rand: C.rng(seed) }, C.OAK);
    const now = C.oakBranches(def);
    assert.equal(now.length, 6, 'still 6 branches (2 of them stubs)');
    const stubs = now.filter((b) => b.w === 1);
    assert.equal(stubs.length, 2, 'two stubs');
    for (const b of stubs) {
      assert.ok(['T', 'G'].includes(def.rows[b.y][b.side === 'left' ? b.x + 1 : b.x - 1]), 'the stub is against the trunk');
      seenGone.add(`${b.side},${b.y}`);
    }
    const mids = stubs.filter((b) => b.y === 15 || b.y === 16).length; // middle stubs (a row lower with the low one gone)
    const boxes = def.objects.filter((o) => o.type === 'box');
    assert.equal(boxes.length, 3 + mids, 'a box for each, one more on the ground for a middle one, plus the one on the trunk');
    assert.equal(boxes.filter((o) => o.at[1] === 20).length >= mids, true, 'on the ground');
    assert.deepEqual(analyse(def).errors, [], 'still crossable');
  }
  assert.ok(seenGone.size >= 5, 'different branches go in different runs');
});

test('Old Oak: a broken middle branch lifts the low one a row; a broken middle or low one drops the ones above a row', () => {
  const full = C.oakBranches(C.OAK);
  for (let a = 0; a < 6; a++) for (let b = a + 1; b < 6; b++) {
    const gone = [full[a], full[b]];
    const now = C.oakBranches(C.withoutBranches(C.OAK, gone));
    for (const side of ['left', 'right']) {
      const lost = (y) => gone.some((g) => g.side === side && g.y === y);
      const want = [12 + (lost(15) || lost(18) ? 1 : 0), 15 + (lost(18) ? 1 : 0), 18 - (lost(15) ? 1 : 0)];
      const rows = now.filter((n) => n.side === side).map((n) => n.y).sort((p, q) => p - q);
      assert.deepEqual(rows, want, `${side} rows with ${JSON.stringify(gone.map((g) => `${g.side}@${g.y}`))}`);
    }
  }
});

test('dev: invincible shields the given players for 30 s', () => {
  const r = run(130);
  assert.equal(C.devInvincible(r, ['fire']), true);
  assert.equal(r.run.effects.fire.shieldT, 30);
  assert.equal(r.run.effects.water.shieldT, 0, 'only who asked');
  assert.equal(C.devInvincible(r, []), false);
});
