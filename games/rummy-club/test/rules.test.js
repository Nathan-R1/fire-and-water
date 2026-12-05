// Rummy Club: melds, scoring, turns, and the run (combats, draws, the shop).

const test = require('node:test');
const assert = require('node:assert');
const Chips = require('../shared/chips');
const Turn = require('../shared/turn');
const Cat = require('../shared/catalogue');
const g = require('../server/room');

let id = 1000;
const ch = (n, c, extra = {}) => ({ id: id++, n, c, wild: false, enh: null, ...extra });
const W = (extra = {}) => ({ id: id++, n: null, c: null, wild: true, enh: null, ...extra });
const R0 = Chips.rulesFor([], null);
const val = (chips, rules = R0) => Chips.analyse(chips, rules);

test('sets: 3 or 4 of a number in different colours, worth the sum × 5 (or × 10 for 4)', () => {
  assert.equal(val([ch(7, 'r'), ch(7, 'b'), ch(7, 'y')]).value, 105);
  assert.equal(val([ch(13, 'r'), ch(13, 'b'), ch(13, 'y'), ch(13, 'k')]).value, 520, '52 × 10');
  assert.equal(val([ch(7, 'r'), ch(7, 'r'), ch(7, 'y')]).ok, false, 'repeated colour');
  assert.equal(val([ch(7, 'r'), ch(8, 'b'), ch(7, 'y')]).ok, false, 'mixed numbers');
  assert.equal(val([ch(7, 'r'), W(), ch(7, 'y')]).value, 75, 'a wild is worth 1: 15 × 5');
  assert.equal(val([ch(7, 'r'), ch(7, 'b')]).ok, false, 'too few');
});

test('runs: 3+ in a row in one colour, worth the sum × 3, 6, 10, 15… (the triangular numbers)', () => {
  assert.equal(val([ch(10, 'r'), ch(11, 'r'), ch(12, 'r')]).value, 99);
  assert.equal(val([ch(9, 'b'), ch(10, 'b'), ch(11, 'b'), ch(12, 'b')]).value, 252, '42 × 6');
  assert.equal(val([ch(2, 'y'), ch(3, 'y'), ch(4, 'y'), ch(5, 'y')]).value, 84, '14 × 6');
  assert.equal(val([1, 2, 3, 4, 5, 6].map((n) => ch(n, 'k'))).value, 315, '21 × 15');
  assert.equal(val([ch(4, 'r'), ch(5, 'b'), ch(6, 'r')]).ok, false, 'one colour');
  assert.equal(val([ch(4, 'r'), ch(6, 'r'), ch(7, 'r')]).ok, false, 'a gap');
  const w = val([ch(4, 'r'), W(), ch(6, 'r')]);
  assert.ok(w.ok && w.kind === 'run');
  assert.deepEqual(w.display.map((d) => d.n), [4, 5, 6], 'the wild fills the gap');
  assert.equal(w.value, 33, '(4 + 1 + 6) × 3');
  assert.equal(val([ch(12, 'k'), ch(13, 'k'), ch(1, 'k')]).ok, false, 'no wrapping');
  // splitting a long run loses points; extending gains
  const long = [5, 6, 7, 8, 9, 10].map((n) => ch(n, 'r'));
  assert.equal(val(long).value, 675, '45 × 15');
  assert.equal(val(long.slice(0, 3)).value + val(long.slice(3)).value, 135);
});

test('power chips and bosses bend the rules', () => {
  const R = (rack, boss) => Chips.rulesFor(rack, boss);
  assert.ok(val([ch(12, 'k'), ch(13, 'k'), ch(1, 'k')], R(['wraparound'])).ok, 'Wraparound');
  assert.ok(val([ch(5, 'r'), ch(5, 'r'), ch(5, 'b')], R(['colorblind'])).ok, 'Colour Blind');
  assert.ok(val([ch(5, 'r'), ch(7, 'b'), ch(5, 'k')], R(['lucky7'])).ok, 'Lucky Seven: a 7 stands in');
  assert.equal(val([ch(10, 'r'), ch(11, 'r'), ch(12, 'r')], R(['redhot'])).value, 198, 'Red Hot');
  assert.equal(val([ch(13, 'r'), ch(13, 'b'), ch(13, 'y'), ch(13, 'k')], R(['rainbow'])).value, 1040, 'Rainbow');
  assert.equal(val([4, 5, 7, 8].map((n) => ch(n, 'y')), R(['longarm'])).value, 144, 'Long Arm: 4-5-7-8 is a run of 4, 24 × 6');
  assert.equal(val([4, 5, 7, 8].map((n) => ch(n, 'y'))).ok, false, 'not without it');
  assert.equal(val([4, 6, 8].map((n) => ch(n, 'y')), R(['longarm'])).ok, false, 'only one gap');
  assert.equal(val([3, 5, 6, 7].map((n) => ch(n, 'b')), R(['longarm'])).value, 126, 'the gap can be anywhere inside: 21 × 6');
  assert.equal(val([ch(4, 'y'), ch(6, 'y'), W()], R(['longarm'])).ok, true, 'wilds still fill in as usual');
  assert.equal(val([1, 2, 3, 4, 5].map((n) => ch(n, 'y')), R(['longarm'])).value, 150, 'a plain run of 5 is still × 10');
  assert.equal(val([ch(4, 'r'), ch(5, 'r'), ch(6, 'r')], R([], 'longway')).ok, false, 'The Long Way');
  assert.equal(val([ch(7, 'r'), ch(7, 'b'), ch(7, 'y')], R([], 'splitter')).ok, false, 'The Splitter');
  assert.equal(val([ch(7, 'r'), W(), ch(7, 'y')], R([], 'purist')).ok, false, 'The Purist');
  // The Grindstone: the type's mult and bonus points halved, the chips' own points in full
  assert.equal(val([ch(13, 'r'), ch(13, 'b'), ch(13, 'y'), ch(13, 'k')], R([], 'grindstone')).value, 260, '52 × (10 ÷ 2)');
  assert.equal(val([ch(2, 'r'), ch(3, 'r'), ch(4, 'r')], R([], 'grindstone')).value, 14, '9 × 1.5, rounded');
  // the colour bosses: that colour's chips are worth 0 (wilds have no colour)
  assert.equal(val([ch(7, 'r'), ch(7, 'b'), ch(7, 'y')], R([], 'stopsign')).value, 70, 'The Stop Sign: (0 + 7 + 7) × 5');
  assert.equal(val([ch(7, 'r'), ch(7, 'b'), ch(7, 'y')], R([], 'coldshoulder')).value, 70, 'The Cold Shoulder');
  assert.equal(val([ch(7, 'k'), ch(7, 'b'), W()], R([], 'blackout')).value, 40, 'The Blackout: (0 + 7 + 1) × 5');
  assert.equal(val([ch(7, 'y', { plus: 20 }), ch(7, 'b'), ch(7, 'r')], R([], 'coward')).value, 70, 'The Coward: polish too');
  assert.equal(val([ch(7, 'r'), ch(7, 'b'), ch(7, 'y')], R(['dealerserror'], 'splitter')).ok, true, 'Dealer\'s Error');
  assert.equal(val([ch(5, 'r', { enh: 'glass' }), ch(5, 'r'), ch(5, 'b')]).ok, true, 'Glass counts as any colour');
  assert.equal(val([ch(7, 'r', { enh: 'bonus' }), ch(7, 'b'), ch(7, 'y')]).value, 205, 'Bonus: (21 + 20 chips) × 5');
  assert.equal(val([ch(7, 'r', { enh: 'mult' }), ch(7, 'b'), ch(7, 'y')]).value, 210, 'Mult: 21 × (5 + 5)');
  assert.equal(val([ch(7, 'r', { enh: 'glass' }), ch(7, 'b'), ch(7, 'y')]).value, 210, 'Glass: 21 × 5 × 2');
  assert.equal(val([ch(7, 'r', { enh: 'bonus' }), ch(7, 'b', { enh: 'mult' }), ch(7, 'y', { enh: 'glass' })]).value, 820, 'all three: 41 × 10 × 2');
  assert.equal(val([ch(5, 'r', { enh: 'plastic' }), ch(5, 'r'), ch(5, 'b')]).ok, true, 'Plastic counts as any colour');
  assert.equal(val([ch(5, 'r', { enh: 'plastic' }), ch(5, 'r'), ch(5, 'b')]).value, 75, 'and changes nothing else');
  assert.equal(Chips.scoreBoard([[ch(7, 'r'), ch(7, 'b'), ch(7, 'y')]], R(['multiplier'])), 131, 'Multiplier × 1.25');
});

test('a turn: play from your hand, never take chips back, every meld valid', () => {
  const a = ch(7, 'r'), b = ch(7, 'b'), c = ch(7, 'y'), d = ch(7, 'k'), x = ch(3, 'r');
  const chips = Object.fromEntries([a, b, c, d, x].map((k) => [k.id, k]));
  const ok = Turn.validate({ before: [], hand: [a.id, b.id, c.id, x.id], after: [[a.id, b.id, c.id]], chips, rules: R0 });
  assert.ok(ok.ok);
  assert.deepEqual(ok.hand, [x.id]);
  assert.equal(Turn.validate({ before: [], hand: [a.id], after: [], chips, rules: R0 }).ok, false, 'must play something');
  assert.equal(Turn.validate({ before: [[a.id, b.id, c.id]], hand: [d.id], after: [[a.id, b.id]], chips, rules: R0 }).ok, false, 'can\'t take back');
  assert.equal(Turn.validate({ before: [], hand: [a.id, b.id], after: [[a.id, b.id]], chips, rules: R0 }).ok, false, 'invalid meld');
  assert.equal(Turn.validate({ before: [], hand: [a.id, b.id], after: [[a.id, b.id, c.id]], chips, rules: R0 }).ok, false, 'not your chip');
  assert.ok(Turn.validate({ before: [[a.id, b.id, c.id]], hand: [d.id], after: [[a.id, b.id, c.id, d.id]], chips, rules: R0 }).ok, 'add to a meld');
});

// ── The room ──

function room(mode = 'coop', seed = 1) {
  const r = g.createRoom('RUMMY', { mode, seed });
  for (const role of r.roles) g.join(r, `s-${role}`);
  g.takeEvents(r);
  return r;
}
// Give a player exactly these chips (taken out of the pile and the other hand).
function giveHand(r, role, chips) {
  const c = r.combat;
  for (const k of chips) { r.chips[k.id] = k; r.bag.push(k.id); }
  c.hands[role] = chips.map((k) => k.id);
}

test('a combat: 14 chips each from one shared bag; you see your hand, not your partner\'s or the bag', () => {
  const r = room();
  const s1 = g.snapshot(r, 'p1');
  assert.equal(s1.combat.hand.length, g.HAND);
  assert.equal(s1.combat.partner.count, g.HAND);
  assert.equal(s1.combat.partner.hand, null, 'hidden');
  assert.equal(s1.combat.pileCount, 54 - 28, 'a 54-chip bag: 1–13 in each colour once, and 2 wilds');
  assert.ok(!JSON.stringify(s1).includes('"pile"'), 'the bag\'s order is never sent');
  assert.equal(s1.combat.target, 300);
  g.showHand(r, 'p1');
  assert.equal(g.snapshot(r, 'p1').combat.partner.hand.length, g.HAND, 'p1 looks at p2\'s hand');
  assert.equal(g.snapshot(r, 'p2').combat.partner.hand, null, 'p2 hasn\'t looked');
  g.showHand(r, 'p1');
  assert.equal(g.snapshot(r, 'p1').combat.partner.hand, null, 'and hides it again');
});

test('End turn scores the board and passes the turn', () => {
  const r = room();
  const set = [ch(7, 'r'), ch(7, 'b'), ch(7, 'y')];
  giveHand(r, 'p1', [...set, ch(2, 'b')]);
  assert.equal(g.endTurn(r, 'p2', [[r.combat.hands.p2[0]]]), false, 'not p2\'s turn');
  assert.ok(g.endTurn(r, 'p1', [set.map((k) => k.id)]));
  assert.equal(r.combat.score, 116, '105 × 1.1 momentum');
  assert.equal(r.combat.turn, 'p2');
  assert.equal(r.phase, 'combat', '116 < 300');
  assert.ok(g.takeEvents(r).some((e) => e.type === 'scored' && e.gained === 116 && e.momentum === 1.1));
});

test('reaching the target at End turn wins, pays coins and opens the shop', () => {
  const r = room();
  const run = [ch(10, 'r'), ch(11, 'r'), ch(12, 'r')];
  const set = [ch(9, 'r'), ch(9, 'b'), ch(9, 'y'), ch(9, 'k')];
  giveHand(r, 'p1', [...run, ch(2, 'b')]);
  giveHand(r, 'p2', [...set, ch(3, 'y')]);
  g.endTurn(r, 'p1', [run.map((k) => k.id)]);
  assert.equal(r.combat.score, 109, '99 × 1.1');
  assert.equal(r.phase, 'combat', '109 < 300');
  g.endTurn(r, 'p2', [run.map((k) => k.id), set.map((k) => k.id)]);
  assert.equal(r.phase, 'shop', '(99 + 216) × 1.2 = 378 ≥ 300');
  assert.equal(r.coins, Cat.REWARD[0] + Cat.drawCoins(Cat.DRAWS[0], false), 'base + unused draws (+1 per 2)');
});

test('a rejected turn changes nothing; drawing spends a draw and passes the turn', () => {
  const r = room();
  giveHand(r, 'p1', [ch(7, 'r'), ch(8, 'b'), ch(9, 'y')]);
  const ids = r.combat.hands.p1.slice();
  assert.equal(g.endTurn(r, 'p1', [ids]), false);
  assert.ok(g.takeEvents(r).some((e) => e.type === 'rejected'));
  assert.deepEqual(r.combat.hands.p1, ids);
  const left = r.combat.drawsLeft;
  g.draw(r, 'p1');
  assert.equal(r.combat.drawsLeft, left - 1);
  assert.equal(r.combat.hands.p1.length, 4);
  assert.equal(r.combat.turn, 'p2');
});

test('out of draws ends the run (unless Second Wind); Chips up Sleeves draws 2', () => {
  const r = room('solo');
  r.combat.drawsLeft = 0;
  g.draw(r, 'p1');
  assert.equal(r.phase, 'over');
  assert.equal(r.result, 'defeat');
  const r2 = room('solo', 2);
  r2.rack = ['secondwind', 'sleeves'];
  g.startCombat(r2);
  const d = r2.combat.drawsLeft, h = r2.combat.hands.p1.length;
  g.draw(r2, 'p1');
  assert.equal(r2.combat.drawsLeft, d - 1, 'one draw');
  assert.equal(r2.combat.hands.p1.length, h + 2, '2 chips');
  assert.equal(r2.combat.putBackN, Math.max(0, h + 2 - g.MAX_HAND), 'past the max hand: put the extra back');
  r2.combat.putBack = null; r2.combat.putBackN = 0;
  // at the max hand: put both back, one at a time, then the turn passes
  r2.combat.turn = 'p1'; r2.combat.hands.p1 = r2.combat.pile.splice(0, g.MAX_HAND);
  g.draw(r2, 'p1');
  assert.equal(r2.combat.putBack, 'p1'); assert.equal(r2.combat.putBackN, 2);
  assert.ok(g.putBack(r2, 'p1', r2.combat.hands.p1[0]));
  assert.equal(r2.combat.putBack, 'p1', 'one more');
  assert.ok(g.putBack(r2, 'p1', r2.combat.hands.p1[0]));
  assert.equal(r2.combat.putBack, null); assert.equal(r2.combat.hands.p1.length, g.MAX_HAND);
  r2.combat.drawsLeft = 0;
  g.draw(r2, 'p1');
  assert.equal(r2.phase, 'combat', 'Second Wind');
  assert.equal(r2.combat.drawsLeft, 1);
});

test('passing chips (2 per combat; Generous: the first each turn free) and Recycler', () => {
  const r = room();
  for (let k = 0; k < 2; k++) assert.ok(g.pass(r, 'p1', r.combat.hands.p1[0]));
  assert.equal(r.combat.hands.p2.length, g.HAND + 2);
  assert.equal(g.pass(r, 'p1', r.combat.hands.p1[0]), false, 'out of passes');
  r.rack.push('generous');
  assert.ok(g.pass(r, 'p1', r.combat.hands.p1[0]), 'Generous: one free pass this turn');
  assert.equal(g.pass(r, 'p1', r.combat.hands.p1[0]), false, 'only one a turn');
  assert.equal(r.combat.passesLeft, 0);
  r.combat.passesLeft = 1;
  assert.ok(g.pass(r, 'p1', r.combat.hands.p1[0]), 'then the usual ones');
  assert.equal(r.combat.passesLeft, 0);
  r.combat.turnNo++;
  assert.ok(g.pass(r, 'p1', r.combat.hands.p1[0]), 'a new turn: free again');
  r.rack.push('recycler');
  const before = r.combat.hands.p1[0];
  assert.ok(g.recycle(r, 'p1', before));
  assert.notEqual(r.combat.hands.p1[0], before);
  assert.equal(g.recycle(r, 'p1', r.combat.hands.p1[0]), false, 'once per combat');
});

test('the shop: buy power strings (5 slots), open a pack, services on the bag; things cost coins', () => {
  const r = room('solo');
  g.winCombat(r);
  assert.equal(r.phase, 'shop');
  r.coins = 1000;
  r.shop.power = ['tenner', 'peek']; r.shop.flags = [{}, {}];
  assert.ok(g.buyPower(r, 'p1', 0));
  assert.equal(r.rack.length, 1);
  assert.equal(r.coins, 1000 - Cat.POWER_BY_ID.tenner.cost, 'paid');
  r.coins = 0;
  assert.equal(g.buyPower(r, 'p1', 1), false, 'can\'t afford it');
  r.coins = 1000;
  r.rack.push('peek', 'banker', 'generous', 'rainbow');
  assert.equal(g.buyPower(r, 'p1', 1), false, 'rack full');
  assert.ok(g.sell(r, 'p1', 'peek'));
  const bag = r.bag.length;
  assert.ok(g.openPack(r, 'p1', 0));
  assert.equal(r.shop.packs[0].options.length, 3);
  assert.ok(g.pickPack(r, 'p1', 0, 2));
  assert.equal(r.bag.length, bag + 1);
  assert.equal(g.pickPack(r, 'p1', 0, 1), false, 'one per pack');
  assert.equal(r.shop.services.length, 2, 'two services on offer');
  const target = r.chips[r.bag.find((i) => r.chips[i].n === 5)];
  // each service is good once; try them all by setting the offers
  const use = (id, arg, extra = {}) => { r.shop.services = [{ id, used: false, deal: [target.id], ...extra }]; return g.service(r, 'p1', { i: 0, id: target.id, arg }); };
  assert.equal(use('nudge', 1), false, 'no Nudge any more');
  assert.equal(use('recolour', 'b'), false, 'no Recolour any more');
  assert.equal(use('enhance', 'nonsense', { enh: ['bonus', 'gold'] }), false);
  assert.ok(use('enhance', 'gold', { enh: ['bonus', 'gold'] }));
  assert.equal(g.service(r, 'p1', { i: 0, id: target.id, arg: 'bonus' }), false, 'used up');
  assert.equal(target.enh, 'gold');
  assert.ok(use('duplicate'));
  assert.ok(use('remove'));
  assert.ok(!r.bag.includes(target.id));
  const before = JSON.stringify(r.shop.services);
  assert.ok(g.reroll(r, 'p1'));
  assert.notEqual(JSON.stringify(r.shop.services), before, 'fresh services');
});

test('the next combat starts when everyone is ready; 12 combats in all, then victory', () => {
  const r = room('coop', 3);
  for (let k = 0; k < 11; k++) {
    g.winCombat(r);
    assert.equal(r.phase, 'shop');
    g.next(r, 'p1');
    assert.equal(r.phase, 'shop', 'waiting for p2');
    g.next(r, 'p2');
    assert.equal(r.phase, 'combat');
  }
  assert.deepEqual([r.ante, r.blind], [3, 2]);
  assert.equal(r.combat.target, 4500);
  g.winCombat(r);
  assert.equal(r.phase, 'over');
  assert.equal(r.result, 'victory');
});

test('bosses: The Miser makes a draw cost 2; The Tax takes every 3rd turn\'s draw', () => {
  const r = room('solo', 4);
  r.ante = 0; r.blind = 2; r.bosses[0] = 'miser';
  g.startCombat(r);
  assert.equal(r.combat.drawsLeft, Cat.DRAWS[0], 'the full budget');
  assert.equal(g.snapshot(r, 'p1').combat.drawCost, 2);
  g.draw(r, 'p1');
  assert.equal(r.combat.drawsLeft, Cat.DRAWS[0] - 2, 'a draw costs 2');
  if (r.combat.putBack) g.putBack(r, 'p1', r.combat.hands.p1[0]);
  r.combat.drawsLeft = 1;
  assert.ok(g.draw(r, 'p1'));
  assert.equal(r.combat.drawsLeft, 0, 'with 1 left it takes the last one');
  assert.equal(r.phase, 'combat');
  if (r.combat.putBack) g.putBack(r, 'p1', r.combat.hands.p1[0]);
  r.bosses[0] = 'tax';
  g.startCombat(r);
  const d = r.combat.drawsLeft;
  for (let k = 0; k < 3; k++) { g.draw(r, 'p1'); if (r.combat.putBack) g.putBack(r, 'p1', r.combat.hands.p1[0]); }
  assert.equal(r.combat.drawsLeft, d - 4, '3 draws + the tax');
});

test('leaving on your turn hands it to your partner', () => {
  const r = room();
  g.leave(r, 's-p1');
  assert.equal(r.combat.turn, 'p2');
});

test('Starting chips are always dealt into the opening hands (a random pick if too many)', () => {
  const r = room('coop', 21);
  const marked = r.bag.slice(0, 5);
  for (const i of marked) r.chips[i].enh = 'starting';
  g.startCombat(r);
  const dealt = [...r.combat.hands.p1, ...r.combat.hands.p2];
  for (const i of marked) assert.ok(dealt.includes(i), 'dealt');
  assert.equal(r.combat.hands.p1.length, g.HAND);
  assert.equal(r.combat.hands.p2.length, g.HAND);
  assert.ok(r.combat.hands.p1.some((i) => marked.includes(i)) && r.combat.hands.p2.some((i) => marked.includes(i)), 'shared between you');
  // more than fit in two hands (28): every hand chip is a starting chip, the rest wait in the bag
  for (const i of r.bag.slice(0, 40)) r.chips[i].enh = 'starting';
  g.startCombat(r);
  for (const i of [...r.combat.hands.p1, ...r.combat.hands.p2]) assert.equal(r.chips[i].enh, 'starting');
  assert.equal(r.combat.hands.p1.length + r.combat.hands.p2.length, 2 * g.HAND);
  assert.equal(r.combat.pile.filter((i) => r.chips[i].enh === 'starting').length, r.bag.filter((i) => r.chips[i].enh === 'starting').length - 28);
  // solo: up to 14
  const s = room('solo', 22);
  for (const i of s.bag.slice(0, 20)) s.chips[i].enh = 'starting';
  g.startCombat(s);
  assert.ok(s.combat.hands.p1.every((i) => s.chips[i].enh === 'starting'));
});

test('Momentum: each turn ended by playing adds ×0.1 to the board; a draw resets it', () => {
  const r = room('solo', 23);
  const melds = [[ch(2, 'r'), ch(3, 'r'), ch(4, 'r')], [ch(2, 'b'), ch(3, 'b'), ch(4, 'b')], [ch(2, 'y'), ch(3, 'y'), ch(4, 'y')]];
  giveHand(r, 'p1', melds.flat());
  const board = [];
  board.push(melds[0].map((k) => k.id)); g.endTurn(r, 'p1', board.map((m) => m.slice()));
  assert.equal(r.combat.momentum, 1.1);
  assert.equal(r.combat.score, 30, '27 × 1.1 = 29.7');
  board.push(melds[1].map((k) => k.id)); g.endTurn(r, 'p1', board.map((m) => m.slice()));
  assert.equal(r.combat.momentum, 1.2);
  assert.equal(r.combat.score, 65, '54 × 1.2 = 64.8');
  g.draw(r, 'p1');
  assert.equal(r.combat.momentum, 1, 'drawing resets it');
  assert.equal(r.combat.score, 54, 'and the score shown drops with it: 54 × 1.0');
  assert.ok(g.takeEvents(r).some((e) => e.type === 'drew' && e.lostMomentum));
  board.push(melds[2].map((k) => k.id)); g.endTurn(r, 'p1', board.map((m) => m.slice()));
  assert.equal(r.combat.momentum, 1.1);
  assert.equal(r.combat.score, 89, '81 × 1.1: less than steady play would have scored (81 × 1.3 = 105)');
  assert.equal(g.snapshot(r, 'p1').combat.momentum, 1.1);
});

// ── Action chips ──
function withAction(r, role, action) {
  const a = { id: r.nextId++, n: null, c: null, wild: false, enh: null, action };
  r.chips[a.id] = a; r.bag.push(a.id);
  r.combat.hands[role].push(a.id);
  return a;
}

test('action chips can\'t go in melds', () => {
  assert.equal(val([ch(7, 'r'), ch(7, 'b'), { id: id++, n: null, c: null, wild: false, enh: null, action: 'tutor' }]).ok, false);
});

test('Tutor: take any chip left in the bag; used up for this combat, back in the bag next combat', () => {
  const r = room('solo', 30);
  const t = withAction(r, 'p1', 'tutor');
  const want = r.combat.pile[20];
  const momentum = r.combat.momentum, draws = r.combat.drawsLeft;
  assert.ok(g.useAction(r, 'p1', { id: t.id, pick: want }));
  assert.ok(r.combat.hands.p1.includes(want) && !r.combat.hands.p1.includes(t.id));
  assert.ok(!r.combat.pile.includes(want));
  assert.equal(r.combat.turn, 'p1', 'still your turn');
  assert.equal(r.combat.drawsLeft, draws, 'no draw spent');
  assert.equal(r.combat.momentum, momentum);
  assert.ok(r.bag.includes(t.id), 'still in the bag');
  assert.equal(g.useAction(r, 'p1', { id: t.id, pick: r.combat.pile[0] }), false, 'used up');
  g.startCombat(r);
  assert.ok([...r.combat.pile, ...r.combat.hands.p1].includes(t.id), 'back next combat');
});

test('Scout: see the top 5, take 1; End turn and Draw wait until you have', () => {
  const r = room('solo', 31);
  const s = withAction(r, 'p1', 'scout');
  const top = r.combat.pile.slice(0, 5);
  assert.ok(g.useAction(r, 'p1', { id: s.id }));
  assert.deepEqual(g.snapshot(r, 'p1').combat.scout.map((x) => x.id), top);
  assert.equal(g.draw(r, 'p1'), false, 'pick first');
  assert.equal(g.scoutPick(r, 'p1', r.combat.pile[7]), false, 'only one of the 5');
  assert.ok(g.scoutPick(r, 'p1', top[3]));
  assert.ok(r.combat.hands.p1.includes(top[3]));
  assert.deepEqual(r.combat.pile.slice(0, 4), [top[0], top[1], top[2], top[4]], 'the rest stay on top');
  assert.equal(g.snapshot(r, 'p1').combat.scout, null);
});

test('Refresh swaps up to 3 chips; Stoke adds 0.5 Momentum; Clone copies a chip for this combat only', () => {
  const r = room('solo', 32);
  const rf = withAction(r, 'p1', 'refresh');
  const back = r.combat.hands.p1.filter((x) => x !== rf.id).slice(0, 3);
  const n = r.combat.hands.p1.length;
  assert.equal(g.useAction(r, 'p1', { id: rf.id, chips: [...back, r.combat.hands.p1[5]] }), false, 'at most 3');
  assert.ok(g.useAction(r, 'p1', { id: rf.id, chips: back }));
  assert.equal(r.combat.hands.p1.length, n - 1, 'same size, less the Refresh chip');
  assert.ok(back.every((x) => !r.combat.hands.p1.includes(x) && r.combat.pile.includes(x)), 'what you put back stays in the bag');
  const st = withAction(r, 'p1', 'stoke');
  g.useAction(r, 'p1', { id: st.id });
  assert.equal(r.combat.momentum, 1.5);
  const cl = withAction(r, 'p1', 'clone');
  const src = r.chips[r.combat.hands.p1.find((x) => !r.chips[x].action)];
  g.useAction(r, 'p1', { id: cl.id, target: src.id });
  const copy = r.chips[r.combat.hands.p1[r.combat.hands.p1.length - 1]];
  assert.ok(copy.temp && copy.n === src.n && copy.c === src.c);
  assert.ok(!r.bag.includes(copy.id), 'not in the bag');
  g.startCombat(r);
  assert.equal(r.chips[copy.id], undefined, 'gone after the combat');
});

test('chip packs can hold action chips; an action chip can only be enhanced as Starting', () => {
  const r = room('solo', 33);
  g.winCombat(r); r.coins = 1000;
  assert.equal(r.shop.actions, undefined, 'no separate action chip offers');
  let found = null;
  for (let k = 0; k < 40 && !found; k++) {
    r.shop.packs = [{ options: null, taken: false }];
    g.openPack(r, 'p1', 0);
    const i = r.shop.packs[0].options.findIndex((o) => o.action);
    if (i >= 0) { g.pickPack(r, 'p1', 0, i); found = r.chips[r.bag[r.bag.length - 1]]; }
  }
  assert.ok(found && found.action, 'an action chip turned up in a pack');
  const a = found;
  r.shop.services = [{ id: 'enhance', used: false, deal: [a.id], enh: ['bonus', 'starting'], enhAction: ['bonus', 'starting'] }, { id: 'enhance', used: false, deal: [a.id], enh: ['bonus', 'starting'], enhAction: ['bonus', 'starting'] }];
  assert.equal(g.service(r, 'p1', { i: 0, id: a.id, arg: 'bonus' }), false);
  assert.ok(g.service(r, 'p1', { i: 0, id: a.id, arg: 'starting' }));
  r.shop.services = [{ id: 'nudge', used: false }];
  assert.equal(g.service(r, 'p1', { i: 0, id: a.id, arg: 1 }), false);
});

test('every player sees the full bag in the snapshot', () => {
  const r = room();
  const s = g.snapshot(r, 'p1');
  assert.equal(s.bag.length, r.bag.length);
  assert.equal(s.combat.left.length, r.combat.pile.length);
});

test('flushes: 3–4 of a number in one colour × 12; 5–6 × 30', () => {
  assert.equal(val([ch(8, 'b'), ch(8, 'b'), ch(8, 'b')]).value, 288, '24 × 12');
  assert.equal(val([ch(8, 'b'), ch(8, 'b'), ch(8, 'b'), ch(8, 'b')]).value, 384, '32 × 12');
  const five = val([ch(8, 'b'), ch(8, 'b'), ch(8, 'b'), ch(8, 'b'), ch(8, 'b')]);
  assert.ok(five.ok && five.kind === 'flush');
  assert.equal(five.value, 1200, '40 × 30');
  assert.equal(val(Array.from({ length: 6 }, () => ch(13, 'r'))).value, 2340, '78 × 30');
  assert.equal(val(Array.from({ length: 7 }, () => ch(13, 'r'))).ok, false, 'at most 6');
  assert.equal(val([ch(8, 'b'), ch(8, 'b'), ch(8, 'r'), ch(8, 'b'), ch(8, 'b')]).ok, false, 'one colour');
  assert.equal(val([ch(8, 'b'), W(), ch(8, 'b')]).value, 204, 'a wild fits: 17 × 12');
  assert.equal(val([ch(8, 'b'), ch(8, 'b', { enh: 'glass' }), ch(8, 'r', { enh: 'glass' })]).ok, true, 'glass is any colour');
  assert.equal(val([ch(8, 'b'), ch(8, 'b'), ch(8, 'b')], Chips.rulesFor([], 'splitter')).ok, true, 'The Splitter: flushes still count');
  assert.equal(val([ch(7, 'r'), ch(7, 'b'), ch(7, 'y')]).kind, 'set', 'mixed colours are still a set');
});

test('the run remembers when a flush or big flush is first played (the breakdown lists them from then on)', () => {
  const r = room('solo', 40);
  assert.deepEqual(g.snapshot(r, 'p1').seen, []);
  const fl = [ch(2, 'b'), ch(2, 'b'), ch(2, 'b')];
  giveHand(r, 'p1', [...fl, ch(9, 'r')]);
  g.endTurn(r, 'p1', [fl.map((k) => k.id)]);
  assert.deepEqual(g.snapshot(r, 'p1').seen, ['flush']);
  g.startCombat(r);
  assert.deepEqual(g.snapshot(r, 'p1').seen, ['flush'], 'kept for the run');
});

test('max hand size: drawing at 15 means putting a chip back before the turn passes', () => {
  const r = room();
  const c = r.combat;
  // under the max: a plain draw
  g.draw(r, 'p1');
  assert.equal(c.hands.p1.length, g.HAND + 1);
  assert.equal(c.turn, 'p2');
  g.draw(r, 'p2');
  // at the max (15): draw to 16, then must put one back
  const pile = c.pile.length;
  assert.ok(g.draw(r, 'p1'));
  assert.equal(c.hands.p1.length, g.MAX_HAND + 1);
  assert.equal(c.putBack, 'p1');
  assert.equal(c.turn, 'p1', 'the turn waits');
  assert.equal(g.draw(r, 'p1'), false, 'nothing else until a chip is back');
  assert.equal(g.putBack(r, 'p2', c.hands.p2[0]), false, 'only the drawer');
  const back = c.hands.p1[3];
  assert.ok(g.putBack(r, 'p1', back));
  assert.equal(c.hands.p1.length, g.MAX_HAND);
  assert.ok(!c.hands.p1.includes(back) && c.pile.includes(back));
  assert.equal(c.pile.length, pile, 'one out, one back');
  assert.equal(c.putBack, null);
  assert.equal(c.turn, 'p2');
  assert.equal(g.snapshot(r, 'p1').combat.maxHand, g.MAX_HAND);
});

test('the starting bag has a Starting wild per player, dealt into each opening hand', () => {
  for (const mode of ['solo', 'coop']) {
    for (let seed = 1; seed <= 5; seed++) {
      const r = room(mode, seed);
      const starting = r.bag.filter((id) => r.chips[id].wild && r.chips[id].enh === 'starting');
      assert.equal(starting.length, r.roles.length, mode);
      for (const role of r.roles) assert.equal(r.combat.hands[role].filter((id) => starting.includes(id)).length, 1, `${mode}: one in ${role}'s hand`);
    }
  }
});

test('a player back from a dropped connection gets their seat, even before the old one is gone', () => {
  const r = g.createRoom('RUMMY', { mode: 'coop', seed: 5 });
  assert.equal(g.join(r, 'a1', 'tok-aaaaaaaa'), 'p1');
  assert.equal(g.join(r, 'b1', 'tok-bbbbbbbb'), 'p2');
  assert.equal(g.join(r, 'x', 'tok-stranger'), null, 'full: a stranger watches');
  assert.equal(g.join(r, 'a2', 'tok-aaaaaaaa'), 'p1', 'same tab, new connection: back in p1');
  g.leave(r, 'a1'); // the old connection finally drops
  assert.equal(r.players.p1.socketId, 'a2', 'and stays seated');
});

test('leaving while owing a put-back puts the drawn chip back and passes the turn', () => {
  const r = room();
  const c = r.combat;
  while (c.hands.p1.length < g.MAX_HAND) c.hands.p1.push(c.pile.shift());
  g.draw(r, 'p1');
  assert.equal(c.putBack, 'p1');
  const drawn = c.hands.p1[c.hands.p1.length - 1];
  g.leave(r, 's-p1');
  assert.equal(c.putBack, null);
  assert.ok(c.pile.includes(drawn) && c.hands.p1.length === g.MAX_HAND);
  assert.equal(c.turn, 'p2', 'the partner can carry on');
  assert.ok(g.draw(r, 'p2'));
});

// ── The AI partner ──
const Bot = require('../server/bot');

test('AI partner: only for an empty co-op seat; a player joining takes over', () => {
  const r = g.createRoom('RUMMY', { mode: 'coop', seed: 9 });
  g.join(r, 'a', 'tok-aaaaaaaa');
  assert.ok(g.setBot(r, 'p1', true));
  assert.ok(r.players.p2.bot);
  assert.deepEqual(g.snapshot(r, 'p1').bots, ['p2']);
  assert.equal(g.join(r, 'b', 'tok-bbbbbbbb'), 'p2', 'a player gets the seat');
  assert.equal(r.players.p2.bot, false, 'and the AI steps aside');
  assert.equal(g.setBot(r, 'p1', true), false, 'not while a player sits there');
  const solo = room('solo');
  assert.equal(g.setBot(solo, 'p1', true), false, 'co-op only');
});

test('AI partner plays its turns: melds when it can, else draws; and puts back when full', () => {
  const r = g.createRoom('RUMMY', { mode: 'coop', seed: 10 });
  g.join(r, 'a', 'tok-aaaaaaaa');
  g.setBot(r, 'p1', true);
  const c = r.combat;
  assert.equal(g.botDue(r), null, 'your turn first');
  g.draw(r, 'p1');
  assert.equal(g.botDue(r), 'p2');
  // give it a sure set
  const set = [ch(9, 'r'), ch(9, 'b'), ch(9, 'y')];
  for (const k of set) { r.chips[k.id] = k; r.bag.push(k.id); c.hands.p2.push(k.id); }
  c.target = 1e9; // keep the combat going
  assert.ok(g.botAct(r));
  assert.ok(c.board.length >= 1, 'it laid melds');
  assert.ok(c.board.flat().length >= 3);
  assert.equal(c.turn, 'p1', 'and passed the turn back');
  // with nothing to play it draws (and puts one back if its hand is full)
  c.hands.p2 = []; c.board = [];
  const junk = [ch(1, 'r'), ch(5, 'b'), ch(9, 'y'), ch(13, 'k'), ch(3, 'y'), ch(7, 'k'), ch(11, 'r'), ch(2, 'b'), ch(6, 'y'), ch(10, 'k'), ch(4, 'r'), ch(8, 'b'), ch(12, 'y'), ch(1, 'k'), ch(5, 'y')];
  for (const k of junk) { r.chips[k.id] = k; c.hands.p2.push(k.id); }
  const pile = c.pile.slice();
  c.pile = pile.filter((id) => !r.chips[id].wild); // no wild to rescue it
  c.turn = 'p2';
  const plan = Bot.plan(c.board, c.hands.p2, r.chips, g.rules(r));
  if (plan === null) {
    assert.ok(g.botAct(r));
    assert.equal(c.putBack, 'p2', 'drew at 15: owes a put-back');
    assert.ok(g.botAct(r));
    assert.equal(c.hands.p2.length, g.MAX_HAND);
    assert.equal(c.turn, 'p1');
  }
});

test('the AI\'s plan is always a legal turn', () => {
  for (let seed = 1; seed <= 40; seed++) {
    const r = g.createRoom('RUMMY', { mode: 'coop', seed });
    g.join(r, 'a'); g.setBot(r, 'p1', true);
    const c = r.combat;
    for (let t = 0; t < 10 && r.phase === 'combat'; t++) {
      const plan = Bot.plan(c.board, c.hands.p2, r.chips, g.rules(r));
      if (plan) assert.ok(require('../shared/turn').validate({ before: c.board, hand: c.hands.p2, after: plan.board, chips: r.chips, rules: g.rules(r) }).ok, `seed ${seed}`);
      c.turn = 'p2';
      g.botAct(r);
      if (r.phase === 'combat') c.turn = 'p2';
    }
  }
});

// ── Meld levels and the new power strings ──
test('Level Up: +1 mult and +20 chips for a meld type, stacking; offered in ~1 in 4 power slots', () => {
  const set3 = [ch(7, 'r'), ch(7, 'b'), ch(7, 'y')];
  assert.equal(val(set3).value, 105, '21 × 5');
  assert.equal(val(set3, Chips.rulesFor([], null, { levels: { set3: 1 } })).value, 246, '(21 + 20) × 6');
  assert.equal(val(set3, Chips.rulesFor([], null, { levels: { set3: 3 } })).value, 648, '(21 + 60) × 8');
  assert.equal(val([ch(7, 'r'), ch(7, 'b'), ch(7, 'y'), ch(7, 'k')], Chips.rulesFor([], null, { levels: { set3: 3 } })).value, 280, 'only that type: sets of 4 untouched');
  const r = room('solo', 41);
  g.winCombat(r); r.coins = 1e9;
  r.shop.power = ['levelup', 'levelup'];
  assert.equal(g.buyPower(r, 'p1', 0), false, 'needs a meld type');
  assert.ok(g.buyPower(r, 'p1', 0, 'run4'));
  assert.ok(g.buyPower(r, 'p1', 1, 'run4'), 'the same type again');
  assert.equal(r.levels.run4, 2);
  assert.equal(r.rack.length, 0, 'no rack slot used');
  assert.equal(g.snapshot(r, 'p1').levels.run4, 2);
  let levelups = 0, slots = 0;
  for (let k = 0; k < 400; k++) { g.reroll(r, 'p1'); slots += r.shop.power.length; levelups += r.shop.power.filter((x) => x === 'levelup').length; }
  assert.ok(levelups / slots > 0.18 && levelups / slots < 0.32, `${levelups}/${slots}`);
});

test('power strings: +5 mult for a type, chips, and the growing ones', () => {
  const run3 = [ch(4, 'b'), ch(5, 'b'), ch(6, 'b')], set3 = [ch(7, 'r'), ch(7, 'b'), ch(7, 'y')];
  const R = (rack, prog) => Chips.rulesFor(rack, null, prog);
  assert.equal(val(run3, R(['shorthop'])).value, 15 * 8, 'Short Hop: 15 × (3 + 5)');
  assert.equal(val(set3, R(['shorthop'])).value, 105, 'only runs of 3');
  assert.equal(val(set3, R(['tenner'])).value, 31 * 5, 'Tenner: +10 chips');
  assert.equal(val(run3, R(['runchips'])).value, 35 * 3, 'Fast Lane: +20 chips to runs');
  assert.equal(val(set3, R(['setchips'])).value, 41 * 5, 'Matching Set: +20 chips to sets');
  // Runner: +1, +5 per run played since you got it
  assert.equal(val(run3, R(['runner'], { counts: { run3: 4, run4: 1 }, at: { runner: 2 } })).value, (15 + 1 + 15) * 3, '3 runs since: +16 chips');
  // Triplets: × the board, +0.1 per set of 3 since (Tidepool +0.2, Tsunami +0.5)
  const rules = R(['triplets'], { counts: { set3: 5 }, at: { triplets: 1 } });
  assert.equal(rules.boardX, 1.4, '4 sets of 3 since: ×1.4 (no float fuzz)');
  assert.equal(Chips.scoreBoard([set3], rules), Math.round(105 * 1.4));
  assert.equal(R(['tidepool'], { counts: { flush: 3 } }).boardX, 1.6, 'Tidepool +0.2 each');
  assert.equal(R(['tsunami'], { counts: { bigflush: 3 } }).boardX, 2.5, 'Tsunami +0.5 each');
  assert.equal(R(['hopscotch', 'triplets'], { counts: { run3: 3, set3: 3 } }).boardX, 1.69, 'two of them multiply: 1.3 × 1.3');
});

test('the table\'s +mult power strings: +mult to every meld while their test holds', () => {
  const run3 = () => [ch(4, 'b'), ch(5, 'b'), ch(6, 'b')]; // 15 points, × 3
  const m = (rack, table) => Chips.rulesFor(rack, null, {}, table).addMult.set3;
  const board = (n, extra = []) => [...Array.from({ length: n }, run3), ...extra];
  const t = (o = {}) => ({ board: board(1), hand: [ch(5, 'r')], freeSlot: false, ...o });
  assert.equal(val(run3(), Chips.rulesFor(['twoup'], null, {}, t())).value, 15 * 5, 'Two Up: 15 × (3 + 2)');
  assert.equal(m(['packedhouse'], t({ board: board(6) })), 5); assert.equal(m(['packedhouse'], t({ board: board(5) })), 0);
  assert.equal(m(['quiettable'], t({ board: board(3) })), 5); assert.equal(m(['quiettable'], t({ board: board(4) })), 0);
  assert.equal(m(['roomtospare'], t({ freeSlot: true })), 5); assert.equal(m(['roomtospare'], t()), 0);
  assert.equal(m(['natural'], t()), 5); assert.equal(m(['natural'], t({ board: [[ch(4, 'b'), W(), ch(6, 'b')]] })), 0, 'a wild on the board');
  assert.equal(m(['blackhand'], t({ hand: [ch(3, 'k'), ch(9, 'k')] })), 10);
  assert.equal(m(['blackhand'], t({ hand: [ch(3, 'k'), W()] })), 0, 'a wild isn\'t black');
  assert.equal(m(['blackhand'], t({ hand: [ch(3, 'k'), { id: id++, n: null, c: null, brick: true }, { id: id++, n: null, c: null, action: 'tutor' }] })), 10, 'bricks and action chips don\'t count');
  assert.equal(m(['blackhand'], t({ hand: [ch(3, 'k'), ch(3, 'r')] })), 0, 'a red chip');
  assert.equal(m(['lightload'], t({ hand: [1, 2, 3, 4].map((n) => ch(n, 'r')) })), 10);
  assert.equal(m(['lightload'], t({ hand: [1, 2, 3, 4, 5].map((n) => ch(n, 'r')) })), 0);
  assert.equal(m(['stockpile'], t({ board: board(3) })), 2, '9 chips'); assert.equal(m(['stockpile'], t({ board: board(7) })), 6, '21 chips: +2 +2×2');
  assert.equal(m(['lonewolf'], t({ board: board(2) })), 10); assert.equal(m(['lonewolf'], t({ board: board(3) })), 0);
  assert.equal(m(['pennies'], t({ board: [[ch(1, 'r'), ch(1, 'b'), ch(1, 'y'), W()]] })), 6, 'three 1s (not the wild)');
  assert.equal(m(['heavypockets'], t({ hand: [ch(13, 'r'), ch(12, 'b'), ch(5, 'y')] })), 5, '30 points');
  assert.equal(m(['heavypockets'], t({ hand: [ch(13, 'r'), ch(12, 'b'), ch(4, 'y')] })), 0);
  assert.equal(m(['twoup', 'lonewolf', 'quiettable'], t()), 17, 'they add up');
  // in a room: the board and the hand of whoever's turn it is
  const r = room('solo', 7);
  r.rack = ['lightload']; r.combat.hands.p1 = r.combat.hands.p1.slice(0, 3);
  assert.equal(g.rules(r).addMult.run3, 10);
  r.combat.hands.p1 = r.combat.pile.splice(0, 6);
  assert.equal(g.rules(r).addMult.run3, 0);
});

test('Money Talks: +1 point to every meld per coin; Piggy Bank: interest up to +10', () => {
  const run3 = [ch(4, 'b'), ch(5, 'b'), ch(6, 'b')];
  assert.equal(val(run3, Chips.rulesFor(['moneytalks'], null, {}, { coins: 12 })).value, (15 + 12) * 3, '12 coins: +12 points');
  assert.equal(val(run3, Chips.rulesFor(['moneytalks'], null, {}, { coins: 0 })).value, 45);
  const r = room('solo', 3); r.coins = 7; r.rack = ['moneytalks'];
  assert.equal(g.rules(r).addChips.set3, 7, 'the room\'s coins');
  assert.equal(Cat.interest(60), 5, 'usually at most +5');
  assert.equal(Cat.interest(60, Cat.interestMax(['piggybank'])), 10, 'Piggy Bank: +10 from 50');
  assert.equal(Cat.interest(37, Cat.interestMax(['piggybank'])), 7);
});

test('Morph: a rare service; raise or lower dealt chips by 1 (numbers wrap; specials step brick, wild, Scout…)', () => {
  const M = Cat.morphed;
  assert.equal(M(ch(5, 'r'), 1).n, 6); assert.equal(M(ch(5, 'r'), -1).n, 4);
  assert.equal(M(ch(13, 'b'), 1).n, 1, '13 → 1'); assert.equal(M(ch(1, 'b'), -1).n, 13, '1 → 13');
  assert.equal(M(ch(13, 'b'), 1).c, 'b', 'keeps its colour');
  const brick = { id: id++, n: null, c: null, wild: false, enh: null, brick: true };
  assert.equal(M(brick, 1).wild, true, 'brick ▲ wild'); assert.equal(M(brick, 1).brick, undefined);
  assert.equal(M(W(), 1).action, 'scout', 'wild ▲ Scout'); assert.equal(M(W(), -1).brick, true, 'wild ▼ brick');
  assert.equal(M(brick, -1).action, 'clone', 'brick ▼ Clone (round again)');
  const tutor = { id: id++, n: null, c: null, wild: false, enh: 'replay', action: 'tutor' };
  assert.equal(M(tutor, -1).action, 'scout'); assert.equal(M(tutor, -1).enh, 'replay', 'an action enhancement stays on an action chip');
  assert.equal(M({ ...tutor, action: 'scout' }, -1).enh, null, 'but not on a wild');
  assert.equal(M(W({ enh: 'starting' }), 1).enh, 'starting', 'Starting fits anything');
  // in the shop: 1 in 10 second services; all changes at once, each chip by 1
  const r = room('solo', 9);
  r.phase = 'shop'; r.coins = 50; r.shop = { power: [], flags: [], packs: [], services: [], rerolls: 0, ready: {} };
  const [a, b, c] = r.bag.filter((i) => r.chips[i].n === 5).map((i) => r.chips[i]);
  r.shop.services = [{ id: 'morph', used: false, deal: [a.id, b.id] }];
  assert.equal(g.service(r, 'p1', { i: 0, changes: { [c.id]: 1 } }), false, 'not in its deal');
  assert.equal(g.service(r, 'p1', { i: 0, changes: { [a.id]: 2 } }), false, 'only by 1');
  assert.equal(g.service(r, 'p1', { i: 0, changes: {} }), false, 'at least one');
  assert.ok(g.service(r, 'p1', { i: 0, changes: { [a.id]: 1, [b.id]: -1 } }));
  assert.equal(a.n, 6); assert.equal(b.n, 4); assert.equal(r.coins, 50 - Cat.price(6));
  assert.equal(g.service(r, 'p1', { i: 0, changes: { [a.id]: 1 } }), false, 'used up');
  let morphs = 0;
  for (let k = 0; k < 600; k++) { g.reroll(r, 'p1'); r.coins = 999; morphs += r.shop.services.filter((x) => x.id === 'morph').length; }
  assert.ok(morphs > 30 && morphs < 95, `${morphs} in 600`);
});

test('the cash-out says how much the growing power strings grew this combat', () => {
  const r = room('solo', 11);
  r.rack = ['quads', 'runner', 'pogo', 'tenner']; r.powerAt = { quads: 0, runner: 0 };
  r.counts = { set4: 5, run3: 2, run4: 1 }; r.combat.counts = { set4: 3, run3: 2 };
  g.winCombat(r);
  const won = g.takeEvents(r).find((e) => e.type === 'won');
  assert.deepEqual(won.grew, [{ id: 'quads', x: 1.5, by: 0.3 }, { id: 'runner', chips: 16, by: 10 }, { id: 'pogo', x: 1.4, by: 0.4 }]);
});

test('melds played are counted for the growing power strings, from when you get one', () => {
  const r = room('solo', 42);
  g.addPower(r, 'triplets');
  assert.equal(r.powerAt.triplets, 0);
  const set = [ch(9, 'r'), ch(9, 'b'), ch(9, 'y')];
  giveHand(r, 'p1', [...set, ch(2, 'k')]);
  assert.ok(g.endTurn(r, 'p1', [set.map((k) => k.id)]));
  assert.equal(r.counts.set3, 1);
  assert.equal(r.combat.score, Math.round(Math.round(27 * 5 * 1.1) * 1.1), 'it counts the set just played: ×1.1, then Momentum');
  const r2 = room('solo', 43);
  r2.counts.set3 = 6;
  g.addPower(r2, 'triplets');
  assert.equal(g.rules(r2).boardX, 1, 'bought late: starts at ×1');
});

test('playing out your whole hand draws a fresh 14, free', () => {
  const r = room('solo', 44);
  const set = [ch(9, 'r'), ch(9, 'b'), ch(9, 'y')];
  giveHand(r, 'p1', set);
  const draws = r.combat.drawsLeft, pile = r.combat.pile.length;
  r.combat.momentum = 1.3;
  assert.ok(g.endTurn(r, 'p1', [set.map((k) => k.id)]));
  assert.equal(r.combat.hands.p1.length, g.HAND, 'a full hand again');
  assert.equal(r.combat.pile.length, pile - g.HAND);
  assert.equal(r.combat.drawsLeft, draws, 'no draw spent');
  assert.equal(r.combat.momentum, 1.4, 'Momentum kept (and raised by the play)');
  assert.ok(g.takeEvents(r).some((e) => e.type === 'refilled' && e.count === g.HAND));
});

test('choosing to see your partner\'s hand lasts the whole lobby, not just the combat', () => {
  const r = room();
  g.showHand(r, 'p1');
  assert.ok(g.snapshot(r, 'p1').combat.partner.hand);
  g.winCombat(r); g.next(r, 'p1'); g.next(r, 'p2');
  assert.equal(r.phase, 'combat');
  assert.ok(g.snapshot(r, 'p1').combat.partner.hand, 'still shown in the next combat');
  assert.equal(g.snapshot(r, 'p2').combat.partner.hand, null, 'p2 never asked');
  g.showHand(r, 'p1');
  assert.equal(g.snapshot(r, 'p1').combat.partner.hand, null, 'until you tap again');
});

test('endless: after the final boss you can keep going, the targets growing ×10 then ×500 three bosses on', () => {
  assert.equal(Cat.target(4, 2), 45000, 'the first endless boss: 10 × the final boss');
  assert.equal(Cat.target(7, 2), 2250000, 'three bosses on: 500 ×');
  assert.ok(Cat.target(5, 2) > Cat.target(4, 2) * 3.5 && Cat.target(6, 2) < Cat.target(7, 2) / 3.5, 'evenly in between');
  assert.equal(Cat.target(4, 0), 30000, 'Small and Big keep their shares');
  const r = room('coop', 3);
  for (let k = 0; k < 11; k++) { g.winCombat(r); g.next(r, 'p1'); g.next(r, 'p2'); }
  g.winCombat(r);
  assert.equal(r.result, 'victory');
  assert.equal(g.goEndless(r, 'p1'), true);
  assert.equal(r.phase, 'shop');
  g.next(r, 'p1'); g.next(r, 'p2');
  assert.deepEqual([r.ante, r.blind, r.combat.target], [4, 0, 30000]);
  assert.ok(r.bosses[4], 'the new ante rolled a boss');
  assert.equal(r.combat.drawsMax, Cat.DRAWS[3]);
  g.winCombat(r); g.next(r, 'p1'); g.next(r, 'p2'); g.winCombat(r); g.next(r, 'p1'); g.next(r, 'p2');
  g.winCombat(r);
  assert.equal(r.phase, 'shop', 'no end in endless');
  assert.equal(g.snapshot(r, 'p1').endless, true);
});

test('per-combat power strings: grow within a combat, back to the start the next', () => {
  const R = (rack, combatCounts) => Chips.rulesFor(rack, null, { combatCounts });
  assert.equal(R(['pogo'], { run3: 3 }).boardX, 1.6, 'Pogo: +0.2 per run of 3 this combat');
  assert.equal(R(['pogo'], {}).boardX, 1, 'and ×1 with none');
  const set3 = [ch(7, 'r'), ch(7, 'b'), ch(7, 'y')];
  assert.equal(val(set3, R(['triad'], {})).value, (21 + 20) * 5, 'Triad: +20 chips to start');
  assert.equal(val(set3, R(['triad'], { set3: 2 })).value, (21 + 40) * 5, '+10 per set of 3 this combat');
  const r = room('solo', 45);
  g.addPower(r, 'pogo');
  const run = [ch(3, 'b'), ch(4, 'b'), ch(5, 'b')];
  giveHand(r, 'p1', [...run, ch(9, 'k')]);
  g.endTurn(r, 'p1', [run.map((k) => k.id)]);
  assert.equal(r.combat.counts.run3, 1);
  assert.equal(g.rules(r).boardX, 1.2);
  g.winCombat(r); g.next(r, 'p1');
  assert.equal(g.rules(r).boardX, 1, 'a new combat: back to ×1');
});

test('Crowd, Polisher, Tempered, Big Grip, Encore, Steady Hands, Spotlight', () => {
  const two = [[ch(7, 'r'), ch(7, 'b'), ch(7, 'y')], [ch(2, 'k'), ch(3, 'k'), ch(4, 'k')]];
  assert.equal(Chips.scoreBoard(two, Chips.rulesFor(['crowd'])), Math.round((105 + 27) * 1.2), 'Crowd: ×1.2 for 2 melds');
  assert.equal(Chips.chipValue({ n: 7, plus: 20 }), 27, 'a polished chip counts its +chips');
  // Polisher: some played chips gain +10
  const r = room('solo', 46); g.addPower(r, 'polisher');
  let polished = 0;
  for (let k = 0; k < 20; k++) {
    const set = [ch(9, 'r'), ch(9, 'b'), ch(9, 'y')];
    giveHand(r, 'p1', [...set, ch(1, 'k')]); r.combat.board = []; r.combat.score = 0; r.combat.target = 1e9;
    g.endTurn(r, 'p1', [set.map((x) => x.id)]); r.combat.turn = 'p1';
    polished += set.filter((x) => r.chips[x.id].plus === 10).length;
  }
  assert.ok(polished > 4 && polished < 24, `about 1 in 5 of 60: ${polished}`);
  // Tempered
  const t = room('solo', 47); g.addPower(t, 'tempered');
  const glass = [ch(5, 'r', { enh: 'glass' }), ch(5, 'b', { enh: 'glass' }), ch(5, 'y', { enh: 'glass' })];
  for (const k of glass) { t.chips[k.id] = k; t.bag.push(k.id); t.combat.played.add(k.id); }
  g.winCombat(t);
  assert.ok(glass.every((k) => t.bag.includes(k.id)), 'no glass shattered');
  // Big Grip
  const b = room('solo', 48); g.addPower(b, 'biggrip');
  assert.equal(g.snapshot(b, 'p1').combat.maxHand, 17);
  while (b.combat.hands.p1.length < 16) b.combat.hands.p1.push(b.combat.pile.shift());
  g.draw(b, 'p1'); assert.equal(b.combat.putBack, null, '16 → 17: no put-back');
  // Encore: down to 2 → a fresh hand
  const e = room('solo', 49); g.addPower(e, 'encore');
  const set = [ch(8, 'r'), ch(8, 'b'), ch(8, 'y')];
  giveHand(e, 'p1', [...set, ch(1, 'k'), ch(13, 'b')]);
  g.endTurn(e, 'p1', [set.map((x) => x.id)]);
  assert.equal(e.combat.hands.p1.length, g.HAND, '2 left, refilled to 14');
  // Steady Hands: a draw halves the gain
  const s = room('solo', 50); g.addPower(s, 'steadyhands');
  s.combat.momentum = 1.6; g.draw(s, 'p1');
  assert.equal(s.combat.momentum, 1.3);
  // Spotlight: enhanced chips dealt into the opening hand
  const sp = room('solo', 51); g.addPower(sp, 'spotlight');
  const marked = sp.bag.filter((id) => !sp.chips[id].wild).slice(0, 6);
  for (const id of marked) sp.chips[id].enh = 'bonus';
  g.startCombat(sp);
  for (const id of marked) assert.ok(sp.combat.hands.p1.includes(id), 'dealt');
});

test('power pack: 1 in 5 pack slots; pick 1 of 3 power strings (needs a free slot)', () => {
  // count over fresh shops
  let bags = 0, packs = 0;
  const fresh = () => { const rr = room('solo', 1000 + bags + packs); g.winCombat(rr); rr.coins = 1000; return rr.shop.packs; };
  for (let k = 0; k < 150; k++) for (const p of fresh()) { packs++; if (p.kind === 'power') bags++; }
  assert.ok(bags / packs > 0.12 && bags / packs < 0.28, `${bags}/${packs}`);
  const b = room('solo', 53);
  g.winCombat(b); b.coins = 1000;
  b.shop.packs = [{ kind: 'power', options: null, taken: false }];
  assert.ok(g.openPack(b, 'p1', 0));
  const opts = b.shop.packs[0].options;
  assert.equal(opts.length, 3);
  assert.equal(new Set(opts.map((o) => o.power)).size, 3, 'three different power strings');
  assert.ok(opts.every((o) => Cat.POWER_BY_ID[o.power]));
  b.rack.push('peek', 'banker', 'generous', 'rainbow', 'tenner');
  assert.equal(g.pickPack(b, 'p1', 0, 0), false, 'rack full');
  b.rack.pop();
  assert.ok(g.pickPack(b, 'p1', 0, 1));
  assert.ok(b.rack.includes(opts[1].power));
  assert.equal(g.pickPack(b, 'p1', 0, 2), false, 'one per bag');
});

test('the run tally: what each meld type scored on the winning boards, across combats', () => {
  const r = room('solo', 54);
  const set = [ch(9, 'r'), ch(9, 'b'), ch(9, 'y')], run = [ch(2, 'k'), ch(3, 'k'), ch(4, 'k'), ch(5, 'k')];
  giveHand(r, 'p1', [...set, ...run, ch(13, 'r')]);
  r.combat.target = 1e9;
  g.endTurn(r, 'p1', [set.map((k) => k.id), run.map((k) => k.id)]);
  g.winCombat(r);
  assert.deepEqual(r.scored, { set3: 135, run4: 84 }, '27 × 5, 14 × 6');
  g.next(r, 'p1');
  const set2 = [ch(5, 'r'), ch(5, 'b'), ch(5, 'y')];
  giveHand(r, 'p1', [...set2, ch(13, 'k')]);
  r.combat.target = 1e9;
  g.endTurn(r, 'p1', [set2.map((k) => k.id)]);
  g.winCombat(r);
  assert.equal(r.scored.set3, 135 + 75, 'adds up across combats');
  assert.equal(r.counts.set3, 2);
  assert.equal(g.snapshot(r, 'p1').scored.set3, 210);
});

test('High Roller: +10 points for a meld of only 11s, 12s and 13s', () => {
  const R = Chips.rulesFor(['highroller']);
  assert.equal(val([ch(12, 'r'), ch(12, 'b'), ch(12, 'y')], R).value, (36 + 10) * 5, '(36 + 10) × 5');
  assert.equal(val([ch(11, 'k'), ch(12, 'k'), ch(13, 'k')], R).value, (36 + 10) * 3, 'runs too');
  assert.equal(val([ch(11, 'k'), W(), ch(13, 'k')], R).value, (25 + 10) * 3, 'a wild fits');
  assert.equal(val([ch(10, 'r'), ch(10, 'b'), ch(10, 'y')], R).value, 150, 'not 10s');
});

test('each chip counts toward a meld type only once a combat (no re-forming the same wilds)', () => {
  const r = room('solo', 55);
  g.addPower(r, 'tsunami');
  r.combat.target = 1e9;
  const wilds = [W(), W(), W(), W()];
  for (const w of wilds) { r.chips[w.id] = w; r.bag.push(w.id); }
  const a = ch(7, 'r'), b = ch(9, 'b'), s7b = ch(7, 'b'), s7y = ch(7, 'y');
  const flush4 = [ch(4, 'k'), ch(4, 'k'), ch(4, 'k'), ch(4, 'k')], f5 = ch(4, 'k');
  giveHand(r, 'p1', [...wilds, a, b, s7b, s7y, ...flush4, f5, ch(13, 'r')]);
  const ids = (l) => l.map((k) => k.id);
  assert.ok(g.endTurn(r, 'p1', [ids([...wilds, a])]));
  assert.equal(r.combat.counts.bigflush, 1, 'a big flush');
  r.combat.turn = 'p1';
  // the same 4 wilds moved onto a fresh 9 (the old 7 goes into a set): not a new big flush
  assert.ok(g.endTurn(r, 'p1', [ids([...wilds, b]), ids([a, s7b, s7y])]));
  assert.equal(r.combat.counts.bigflush, 1, 'still 1: those wilds already counted');
  assert.equal(r.combat.counts.set3, 1, 'the set is new');
  assert.equal(g.rules(r).boardX, 1.5, 'Tsunami grew once');
  r.combat.turn = 'p1';
  // growing a flush of 4 into a big flush is new for big flushes
  assert.ok(g.endTurn(r, 'p1', [ids([...wilds, b]), ids([a, s7b, s7y]), ids(flush4)]));
  assert.equal(r.combat.counts.flush, 1);
  r.combat.turn = 'p1';
  assert.ok(g.endTurn(r, 'p1', [ids([...wilds, b]), ids([a, s7b, s7y]), ids([...flush4, f5])]));
  assert.equal(r.combat.counts.bigflush, 2, 'a flush grown into a big flush counts');
});

test('Clone and Duplicate copy Polisher\'s extra points', () => {
  const r = room('solo', 56);
  const t = withAction(r, 'p1', 'clone');
  const src = r.chips[r.combat.hands.p1.find((id) => !r.chips[id].action && !r.chips[id].wild)];
  src.plus = 20;
  assert.ok(g.useAction(r, 'p1', { id: t.id, target: src.id }));
  const copy = r.chips[r.combat.hands.p1[r.combat.hands.p1.length - 1]];
  assert.equal(copy.plus, 20, 'Clone');
  g.winCombat(r);
  r.shop.services = [{ id: 'duplicate', used: false, deal: [src.id] }];
  assert.ok(g.service(r, 'p1', { i: 0, id: src.id }));
  assert.equal(r.chips[r.bag[r.bag.length - 1]].plus, 20, 'Duplicate');
});

test('solo: every turn you play draws a free chip (the first one in a run says so)', () => {
  const r = room('solo', 57);
  r.combat.target = 1e9;
  const set = [ch(9, 'r'), ch(9, 'b'), ch(9, 'y')];
  giveHand(r, 'p1', [...set, ch(1, 'k'), ch(13, 'b')]);
  const draws = r.combat.drawsLeft;
  r.combat.momentum = 1.2;
  g.endTurn(r, 'p1', [set.map((k) => k.id)]);
  assert.equal(r.combat.hands.p1.length, 3, '2 left + 1 free');
  assert.equal(r.combat.drawsLeft, draws, 'no draw spent');
  assert.equal(r.combat.momentum, 1.3, 'Momentum kept (and raised by the play)');
  assert.ok(g.takeEvents(r).some((e) => e.type === 'freedraw' && e.first));
  const set2 = [ch(5, 'r'), ch(5, 'b'), ch(5, 'y')];
  for (const k of set2) { r.chips[k.id] = k; r.combat.hands.p1.push(k.id); }
  g.endTurn(r, 'p1', [set.map((k) => k.id), set2.map((k) => k.id)]);
  assert.ok(g.takeEvents(r).some((e) => e.type === 'freedraw' && !e.first), 'later ones: no pop-up');
  const co = room('coop', 58);
  const s3 = [ch(9, 'r'), ch(9, 'b'), ch(9, 'y')];
  giveHand(co, 'p1', [...s3, ch(1, 'k')]);
  co.combat.target = 1e9;
  g.endTurn(co, 'p1', [s3.map((k) => k.id)]);
  assert.equal(co.combat.hands.p1.length, 1, 'not in co-op');
});

test('starting bags: picked when hosting, kept for a new run', () => {
  const make = (bag, mode = 'solo') => { const r = g.createRoom('BAGS', { mode, seed: 3, bag }); return r; };
  const chipsOf = (r) => r.bag.map((id) => r.chips[id]);
  assert.equal(make('classic').bag.length, 54);
  assert.equal(make('big').bag.length, 106);
  const wild = chipsOf(make('wild'));
  assert.equal(wild.length, 58); assert.equal(wild.filter((c) => c.wild).length, 6);
  const black = chipsOf(make('black'));
  assert.equal(black.length, 54);
  assert.ok(black.every((c) => c.brick || ['k', 'b'].includes(c.c)), 'black and blue only');
  assert.equal(black.filter((c) => c.wild).length, 0, 'no wilds');
  assert.equal(black.filter((c) => c.brick).length, 2, '2 bricks');
  assert.equal(g.rackSlots(make('black')), 4, 'one slot fewer');
  assert.deepEqual(make('black').rack, ['colorblind'], 'Black Bag starts with Colour Blind');
  assert.deepEqual(make('classic').rack, [], 'other bags start with none');
  const spl = chipsOf(make('splattered'));
  assert.equal(spl.length, 55, 'Splattered: 54 random chips + the timed Starting wild');
  assert.ok(spl.every((c) => c.wild || (c.n >= 1 && c.n <= 13)), 'no bricks');
  for (let seed = 1; seed <= 30; seed++) { const x = g.createRoom('S', { mode: 'solo', seed, bag: 'splattered' }); assert.ok(!x.bag.some((id) => x.chips[id].brick), `seed ${seed}: no bricks`); }
  assert.equal(Cat.BAGS[Cat.BAGS.length - 1].id, 'splattered', 'last in the list');
  const court = chipsOf(make('court'));
  assert.equal(court.length, 58); assert.ok(court.every((c) => c.wild || c.n >= 7), '7–13 only');
  const gilded = chipsOf(make('gilded'));
  assert.equal(gilded.filter((c) => !c.wild && c.enh).length, 8, '8 enhanced chips');
  assert.equal(make('nonsense').bagType, 'classic', 'unknown: classic');
  assert.equal(chipsOf(make('wild', 'coop')).filter((c) => c.wild && c.enh === 'starting').length, 2, 'still a Starting wild each');
  assert.equal(g.snapshot(make('court'), 'p1').bagType, 'court');
});

test('bags: bricks, Gold, Powerhouse, Creative, Big Bag', () => {
  const brick = Chips.brick(999);
  assert.equal(Chips.analyse([brick, ch(7, 'r'), ch(7, 'b')], Chips.rulesFor()).ok, false, 'a brick can\'t be played');
  const gold = g.createRoom('GLD', { mode: 'solo', seed: 1, bag: 'gold' });
  assert.equal(gold.coins, 10);
  const ph = g.createRoom('PWR', { mode: 'solo', seed: 1, bag: 'powerhouse' });
  assert.equal(g.rackSlots(ph), 6);
  assert.equal(ph.combat.drawsMax, 6);
  const cr = g.createRoom('CRE', { mode: 'solo', seed: 1, bag: 'creative' });
  assert.equal(cr.bag.length, 56);
  g.winCombat(cr);
  assert.deepEqual(cr.shop.power, ['levelup', 'levelup', 'levelup'], 'first shop: 3 Level Ups');
  cr.coins = 0;
  assert.ok(g.buyPower(cr, 'p1', 0, 'set3') && g.buyPower(cr, 'p1', 1, 'set3') && g.buyPower(cr, 'p1', 2, 'run4'), 'free');
  assert.deepEqual([cr.coins, cr.levels.set3, cr.levels.run4, cr.spike], [0, 2, 1, 0]);
  assert.equal(cr.shop.packs.length + cr.shop.services.length, 0, 'and nothing else');
  assert.equal(g.reroll(cr, 'p1'), false, 'no reroll in it');
  for (let k = 0; k < 40; k++) { g.next(cr, 'p1'); g.winCombat(cr); if (cr.phase !== 'shop') break; assert.ok(cr.shop.services.every((x) => x.id !== 'remove'), 'never Remove'); }
  const big = g.createRoom('BIG', { mode: 'solo', seed: 1, bag: 'big' });
  assert.equal(g.snapshot(big, 'p1').combat.maxHand, 18);
});

test('co-op: who starts alternates each combat', () => {
  const r = room('coop', 59);
  assert.equal(r.combat.turn, 'p1');
  g.winCombat(r); g.next(r, 'p1'); g.next(r, 'p2');
  assert.equal(r.combat.turn, 'p2');
  g.winCombat(r); g.next(r, 'p1'); g.next(r, 'p2');
  assert.equal(r.combat.turn, 'p1');
});

test('difficulty: each level adds its rule to the ones above', () => {
  const D = (id) => Cat.DIFF[id];
  const mk = (diff, bag = 'classic') => g.createRoom('DIF', { mode: 'solo', seed: 7, bag, diff });
  // Dining Chair: the Small blind pays no reward (interest and draws still do)
  const dc = mk(D('dining')); dc.coins = 50; const left = dc.combat.drawsLeft; g.winCombat(dc);
  assert.equal(dc.coins, 50 + 5 + Cat.drawCoins(left), 'no reward, +5 interest, draws');
  const dc2 = mk(D('dining')); dc2.blind = 1; dc2.coins = 0; const left2 = dc2.combat.drawsLeft; g.winCombat(dc2);
  assert.equal(dc2.coins, Cat.REWARD[1] + Cat.drawCoins(left2), 'the Big blind pays');
  const sofa = mk(0); sofa.coins = 0; const l3 = sofa.combat.drawsLeft; g.winCombat(sofa);
  assert.equal(sofa.coins, Cat.REWARD[0] + Cat.drawCoins(l3), 'Sofa: Small pays');
  // Lawn Chair: the final boss is 10,000; Ante 1 unchanged
  assert.equal(Cat.target(3, 2, D('lawn')), 10000);
  assert.equal(Cat.target(0, 0, D('lawn')), 300);
  assert.equal(mk(D('dining')).combat.target, 300);
  // Airline Seat: some power strings come permanent and can't be sold
  const air = mk(D('airline'));
  g.winCombat(air); air.coins = 1e9;
  let perm = 0;
  for (let k = 0; k < 200; k++) { g.reroll(air, 'p1'); perm += (air.shop.flags || []).filter((f) => f.permanent).length; }
  assert.ok(perm > 40, `permanent offers: ${perm}`);
  air.shop.power = ['tenner']; air.shop.flags = [{ permanent: true }];
  assert.ok(g.buyPower(air, 'p1', 0));
  assert.equal(g.sell(air, 'p1', 'tenner'), false, 'permanent: can\'t be sold');
  // Brick Wall: 2 bricks to start
  const bw = mk(D('brickwall'));
  assert.equal(bw.bag.filter((id) => bw.chips[id].brick).length, 2);
  const below = mk(D('airline'));
  assert.equal(below.bag.filter((id) => below.chips[id].brick).length, 0, 'not below Brick Wall');
  // Glass: a glass power string breaks after 3 combats
  const gl = mk(D('glass'));
  g.winCombat(gl); gl.coins = 1e9;
  gl.shop.power = ['tenner']; gl.shop.flags = [{ glass: true }];
  g.buyPower(gl, 'p1', 0);
  for (let k = 0; k < 2; k++) { g.next(gl, 'p1'); g.winCombat(gl); gl.coins = 1e9; assert.ok(gl.rack.includes('tenner'), `still there after ${k + 1}`); }
  g.next(gl, 'p1'); g.winCombat(gl); gl.coins = 1e9;
  assert.ok(!gl.rack.includes('tenner'), 'broken after 3');
  // Diamond Spike: each purchase is a draw less next combat (at least 1)
  const sp = mk(D('spike'));
  g.winCombat(sp); sp.coins = 1e9;
  sp.shop.power = ['tenner', 'levelup']; sp.shop.flags = [{}, {}];
  g.buyPower(sp, 'p1', 0); g.buyPower(sp, 'p1', 1, 'set3');
  g.next(sp, 'p1');
  assert.equal(sp.combat.drawsMax, Cat.DRAWS[0] - 2);
  assert.equal(g.snapshot(sp, 'p1').diff, D('spike'));
});

test('Big packs (1 in 10): 5 to choose from, for 1.5 × the price; the Power Pack costs 5', () => {
  assert.equal(Cat.POWERBAG.cost, 5);
  assert.equal(Cat.packCost(Cat.PACK, true), 6, 'a Big Chip Pack: 4 × 1.5');
  assert.equal(Cat.packCost(Cat.POWERBAG, true), 8, 'a Big Power Pack: 5 × 1.5, rounded');
  const r = room('solo', 60);
  g.winCombat(r);
  r.coins = 100;
  r.shop.packs = [{ kind: 'chip', big: true, options: null, taken: false }, { kind: 'power', big: true, options: null, taken: false }];
  assert.ok(g.openPack(r, 'p1', 0));
  assert.equal(r.shop.packs[0].options.length, 5);
  assert.equal(r.coins, 94);
  assert.ok(g.openPack(r, 'p1', 1));
  assert.equal(r.shop.packs[1].options.length, 5);
  assert.equal(new Set(r.shop.packs[1].options.map((o) => o.power)).size, 5);
  assert.equal(r.coins, 86);
  let big = 0, n = 0;
  for (let s = 1; s <= 200; s++) { const x = room('solo', 2000 + s); g.winCombat(x); for (const p of x.shop.packs) { n++; if (p.big) big++; } }
  assert.ok(big / n > 0.05 && big / n < 0.16, `${big}/${n}`);
});

test('co-op-only power strings (Generous) never come up in solo', () => {
  const seen = (mode) => {
    const r = room(mode, 61); g.winCombat(r); r.coins = 1e9;
    const out = new Set();
    for (let k = 0; k < 400; k++) {
      g.reroll(r, 'p1');
      r.shop.power.forEach((id) => out.add(id));
      r.shop.packs = [{ kind: 'power', big: true, options: null, taken: false }];
      g.openPack(r, 'p1', 0);
      r.shop.packs[0].options.forEach((o) => out.add(o.power));
    }
    return out;
  };
  assert.ok(!seen('solo').has('generous'), 'not in solo');
  assert.ok(seen('coop').has('generous'), 'still in co-op');
});

test('shop services deal 14 random chips to pick from, fixed for the visit; Duplicate drops Starting', () => {
  const r = room('solo', 91);
  r.coins = 1e9;
  g.winCombat(r);
  for (const o of r.shop.services) {
    assert.equal(o.deal.length, Cat.SERVICE_DEAL);
    assert.equal(new Set(o.deal).size, o.deal.length, 'no repeats');
    assert.ok(o.deal.every((id) => r.bag.includes(id)), 'from the bag');
  }
  // a bigger max hand deals more: Deep Pockets +6
  r.rack.push('deeppockets'); g.reroll(r, 'p1');
  assert.ok(r.shop.services.every((x) => x.deal.length === Cat.SERVICE_DEAL + 6), 'Deep Pockets deals 20');
  r.rack.pop(); g.reroll(r, 'p1');
  const o = r.shop.services[0];
  const snap = JSON.stringify(o.deal);
  assert.equal(JSON.stringify(g.snapshot(r, 'p1').shop.services[0].deal), snap, 'sent to the client');
  const outside = r.bag.find((id) => !o.deal.includes(id));
  r.shop.services = [{ id: 'duplicate', used: false, deal: o.deal }];
  assert.equal(g.service(r, 'p1', { i: 0, id: outside }), false, 'only chips from the deal');
  const star = r.chips[o.deal[0]];
  star.enh = 'starting';
  assert.ok(g.service(r, 'p1', { i: 0, id: star.id }));
  const copy = r.chips[r.bag[r.bag.length - 1]];
  assert.equal(copy.enh, null, 'the copy is not Starting');
  assert.equal(star.enh, 'starting', 'the original keeps it');
  assert.ok(g.reroll(r, 'p1'));
  assert.ok(r.shop.services.every((x) => x.deal.length === Cat.SERVICE_DEAL), 'a reroll deals again');
});

test('max hand power strings: Open House, Deep Pockets, Trophy Case', () => {
  const r = room('solo', 92);
  const base = g.snapshot(r, 'p1').combat.maxHand;
  r.rack.push('openhouse');
  r.combat.board = [[1, 2, 3], [4, 5, 6]];
  assert.equal(g.snapshot(r, 'p1').combat.maxHand, base + 2, 'Open House: +1 a meld');
  r.combat.board = [];
  r.rack = ['deeppockets'];
  assert.equal(g.snapshot(r, 'p1').combat.maxHand, base + 6, 'Deep Pockets: +6');
  r.coins = 1e9;
  g.winCombat(r); g.next(r, 'p1');
  assert.equal(r.combat.drawsLeft, Cat.drawsFor(r.ante) - 6, 'and 6 fewer draws');
  r.rack = ['trophycase'];
  r.bossesBeaten = 3; r.trophyAt = 1;
  assert.equal(g.snapshot(r, 'p1').combat.maxHand, base + 2, 'Trophy Case: bosses beaten since');
  r.blind = 2;
  g.winCombat(r);
  assert.equal(r.bossesBeaten, 4);
  assert.equal(g.snapshot(r, 'p1').trophies, 3);
  r.phase = 'shop'; g.next(r, 'p1');
  assert.equal(r.combat.hands.p1.length, g.HAND + 3, 'Trophy Case: a bigger starting hand too');
});

test('Big Catch: +1 max hand for each big flush played since you got it', () => {
  const r = room('solo', 93);
  const base = g.snapshot(r, 'p1').combat.maxHand;
  r.counts.bigflush = 2;
  g.addPower(r, 'bigcatch');
  assert.equal(g.snapshot(r, 'p1').combat.maxHand, base, '+0 to start');
  r.counts.bigflush = 5;
  assert.equal(g.snapshot(r, 'p1').combat.maxHand, base + 3);
  assert.equal(g.snapshot(r, 'p1').catches, 3);
});

test('a Big Chip Pack picks 2 of its 5; a reroll deals fresh packs too', () => {
  const r = room('solo', 94);
  g.winCombat(r);
  r.coins = 100;
  r.shop.packs = [{ kind: 'chip', big: true, options: null, taken: false }, { kind: 'chip', big: false, options: null, taken: false }];
  assert.ok(g.openPack(r, 'p1', 0));
  const bag = r.bag.length;
  assert.ok(g.pickPack(r, 'p1', 0, 1));
  assert.equal(r.shop.packs[0].taken, false, 'one more to pick');
  assert.equal(g.pickPack(r, 'p1', 0, 1), false, 'not the same one twice');
  assert.ok(g.pickPack(r, 'p1', 0, 3));
  assert.equal(r.shop.packs[0].taken, true);
  assert.equal(g.pickPack(r, 'p1', 0, 4), false, 'two picks only');
  assert.equal(r.bag.length, bag + 2);
  // a small pack is still 1
  assert.ok(g.openPack(r, 'p1', 1));
  assert.ok(g.pickPack(r, 'p1', 1, 0));
  assert.equal(g.pickPack(r, 'p1', 1, 1), false);
  // reroll: fresh, unopened packs
  assert.ok(g.reroll(r, 'p1'));
  assert.equal(r.shop.packs.length, 2);
  assert.ok(r.shop.packs.every((p) => !p.options && !p.taken));
  // an opened pack not yet picked from is kept
  r.shop.packs[0] = { kind: 'chip', big: false, options: null, taken: false };
  assert.ok(g.openPack(r, 'p1', 0));
  const kept = r.shop.packs[0];
  assert.ok(g.reroll(r, 'p1'));
  assert.equal(r.shop.packs[0], kept);
});

test('Refresh never draws back the chips just put back, even from a nearly empty bag', () => {
  for (let seed = 1; seed <= 60; seed++) {
    const r = room('solo', 3000 + seed);
    const rf = withAction(r, 'p1', 'refresh');
    r.combat.pile = r.combat.pile.slice(0, 4);
    const back = r.combat.hands.p1.filter((x) => x !== rf.id).slice(0, 3);
    assert.ok(g.useAction(r, 'p1', { id: rf.id, chips: back }));
    assert.ok(back.every((x) => !r.combat.hands.p1.includes(x)), `seed ${seed}`);
  }
});

test('The Heartbreaker switches a power string off each turn; The Wither takes levels', () => {
  const r = room('solo', 95);
  r.rack = ['multiplier', 'encore', 'polisher'];
  r.bosses[0] = 'heartbreaker'; r.blind = 2;
  r.coins = 1e9;
  g.winCombat(r); r.blind = 1; g.next(r, 'p1');
  assert.equal(r.blind, 2);
  const c = r.combat;
  assert.ok(r.rack.includes(c.off), 'one off from the start');
  assert.equal(g.snapshot(r, 'p1').combat.off, c.off);
  const seen = new Set([c.off]);
  for (let k = 0; k < 30; k++) { c.turn = 'p1'; c.hands.p1.push(c.pile.shift()); g.draw(r, 'p1'); if (c.putBack) g.putBack(r, 'p1', c.hands.p1[0]); seen.add(c.off); c.drawsLeft = 10; }
  assert.equal(seen.size, 3, 'a new one each turn');
  // The Wither
  const w = room('solo', 96);
  w.bosses[0] = 'wither'; w.blind = 2; w.levels = { set3: 2 };
  w.coins = 1e9; g.winCombat(w); w.blind = 1; g.next(w, 'p1');
  const cw = w.combat; cw.turn = 'p1';
  const mk = (n, col) => { const x = { id: w.nextId++, n, c: col, wild: false, enh: null }; w.chips[x.id] = x; cw.hands.p1.push(x.id); return x.id; };
  const set = [mk(9, 'r'), mk(9, 'b'), mk(9, 'y')];
  assert.ok(g.endTurn(w, 'p1', [set]));
  assert.equal(w.levels.set3, 1, 'lost a level');
  cw.target = 1; g.winCombat(w);
  assert.equal(w.levels.set3, 2, 'given back once the combat is won');
});

test('bosses: normal ones at Antes 1–3 (no repeats), a final one at the last ante', () => {
  const finals = new Set(Cat.BOSSES.filter((b) => b.final).map((b) => b.id));
  assert.deepEqual([...finals].sort(), ['grindstone', 'heartbreaker', 'wither']);
  for (let seed = 1; seed <= 50; seed++) {
    const r = room('solo', 4000 + seed);
    const early = r.bosses.slice(0, 3);
    assert.ok(early.every((b) => !finals.has(b)), `seed ${seed}: ${early}`);
    assert.equal(new Set(early).size, 3, 'no repeats');
    assert.ok(finals.has(r.bosses[3]), 'the last ante: a final boss');
  }
});

test('Splattered: one Starting wild on a Timer, gone after the first combat', () => {
  for (const mode of ['solo', 'coop']) {
    const r = g.createRoom('SPL', { mode, seed: 5, bag: 'splattered' });
    for (const role of r.roles) g.join(r, `s-${role}`);
    const timed = Object.values(r.chips).filter((c) => c.timer);
    assert.equal(timed.length, 1);
    assert.ok(timed[0].wild && timed[0].enh === 'starting');
    assert.equal(Object.values(r.chips).filter((c) => c.enh === 'starting').length, 1, `${mode}: the only Starting chip`);
    assert.ok(r.roles.some((role) => r.combat.hands[role].includes(timed[0].id)), 'dealt into an opening hand');
    r.coins = 0; g.winCombat(r);
    assert.ok(!r.bag.includes(timed[0].id), 'gone from the bag');
  }
  // other bags: unchanged
  const c = g.createRoom('CLS', { mode: 'coop', seed: 5 });
  assert.equal(Object.values(c.chips).filter((x) => x.timer).length, 0);
  assert.equal(Object.values(c.chips).filter((x) => x.enh === 'starting').length, 2);
});

test('Undo: the last move if it drew nothing, by either player; never past a draw', () => {
  const r = room('coop', 97);
  const c0 = r.combat;
  const first = c0.turn, other = r.roles.find((x) => x !== first);
  const id = c0.hands[first][0];
  const before = JSON.stringify(g.snapshot(r, first).combat);
  // a pass: undoable, and the partner can undo it
  assert.ok(g.record(r, first, () => g.pass(r, first, id)));
  assert.ok(g.snapshot(r, other).canUndo, 'either player');
  assert.ok(g.undo(r, other));
  assert.equal(JSON.stringify(g.snapshot(r, first).combat), before, 'back as it was');
  assert.equal(g.undo(r, first), false, 'one move only');
  // an action chip (Clone): undoable, the copy gone again
  const t = withAction(r, first, 'clone');
  const src = r.combat.hands[first].find((x) => !r.chips[x].action);
  const n = r.nextId;
  assert.ok(g.record(r, first, () => g.useAction(r, first, { id: t.id, target: src })));
  assert.ok(g.undo(r, first));
  assert.equal(r.nextId, n);
  assert.ok(r.combat.hands[first].includes(t.id), 'the Clone chip back in hand');
  // a draw: not undoable, and it ends any undo
  assert.ok(g.record(r, first, () => g.pass(r, first, id)));
  assert.ok(g.clearing(r, () => g.draw(r, first)));
  assert.equal(g.snapshot(r, first).canUndo, false);
  assert.equal(g.undo(r, first), false);
});

test('Undo: an End turn (no draw) comes back with its score; a refill or free draw makes it final', () => {
  const r = room('solo', 98);
  const c = r.combat;
  const mk = (n, col) => { const x = { id: r.nextId++, n, c: col, wild: false, enh: null }; r.chips[x.id] = x; c.hands.p1.push(x.id); return x.id; };
  // solo: a played turn draws a free chip, so it can't be undone
  const set = [mk(9, 'r'), mk(9, 'b'), mk(9, 'y')];
  assert.ok(g.record(r, 'p1', () => g.endTurn(r, 'p1', [set])));
  assert.equal(g.snapshot(r, 'p1').canUndo, false, 'the free solo draw');
  // co-op: no free draw
  const k = room('coop', 99);
  const kc = k.combat, p = kc.turn;
  const mk2 = (n, col) => { const x = { id: k.nextId++, n, c: col, wild: false, enh: null }; k.chips[x.id] = x; kc.hands[p].push(x.id); return x.id; };
  const s2 = [mk2(9, 'r'), mk2(9, 'b'), mk2(9, 'y')];
  const hand = kc.hands[p].slice();
  k.rack.push('polisher');
  const dice = k.rand.save();
  assert.ok(g.record(k, p, () => g.endTurn(k, p, [s2])));
  assert.ok(k.combat.score > 0);
  assert.notEqual(k.combat.turn, p, 'the turn passed');
  assert.ok(g.undo(k, k.combat.turn), 'the partner undoes it');
  assert.equal(k.combat.score, 0);
  assert.equal(k.combat.turn, p);
  assert.deepEqual(k.combat.hands[p], hand);
  assert.equal(k.rand.save(), dice, 'the dice too: no rerolling Polisher');
  assert.ok(s2.every((id) => !k.chips[id].plus), 'no polish kept');
});

test('Undo with the AI: its no-draw reply goes with your move; a draw by it ends the undo', () => {
  const r = room('coop', 100);
  const c = r.combat;
  const me = c.turn, ai = r.roles.find((x) => x !== me);
  g.setBot(r, ai, true);
  assert.ok(g.record(r, me, () => g.pass(r, me, c.hands[me][0])));
  c.turn = ai; // the AI's go
  const pileBefore = r.combat.pile.length;
  g.botAct(r);
  if (r.combat.pile.length === pileBefore) assert.ok(g.snapshot(r, me).canUndo, 'played without drawing: still undoable');
  else assert.equal(g.snapshot(r, me).canUndo, false, 'it drew: final');
});

test('Undo: never once the target is beaten or the game is over', () => {
  const k = room('coop', 101);
  const kc = k.combat, p = kc.turn;
  kc.target = 1;
  const mk = (n, col) => { const x = { id: k.nextId++, n, c: col, wild: false, enh: null }; k.chips[x.id] = x; kc.hands[p].push(x.id); return x.id; };
  assert.ok(g.record(k, p, () => g.endTurn(k, p, [[mk(9, 'r'), mk(9, 'b'), mk(9, 'y')]])));
  assert.equal(k.phase, 'shop');
  assert.equal(g.snapshot(k, p).canUndo, false);
  assert.equal(g.undo(k, p), false, 'target beaten');
  const l = room('coop', 102);
  const q = l.combat.turn;
  assert.ok(g.record(l, q, () => g.pass(l, q, l.combat.hands[q][0])));
  l.combat.drawsLeft = 0; l.combat.secondWind = false;
  g.clearing(l, () => g.draw(l, q));
  assert.equal(l.phase, 'over');
  assert.equal(g.undo(l, q), false, 'game over');
});

test('Splattered: the first shop is a free starter pack (Long Arm or Colour Blind) in the power row', () => {
  const r = g.createRoom('SPL', { mode: 'solo', seed: 8, bag: 'splattered' });
  for (const role of r.roles) g.join(r, `s-${role}`);
  assert.deepEqual(r.rack, [], 'nothing to start with');
  r.coins = 0;
  g.winCombat(r);
  const sh = r.shop;
  assert.deepEqual(sh.starter, { options: ['longarm', 'colorblind'], taken: false });
  assert.deepEqual(sh.power, [], 'it takes the power string row');
  assert.ok(sh.packs.length && sh.services.length, 'the rest of the shop as usual');
  assert.equal(g.pickStarter(r, 'p1', 5), false);
  assert.ok(g.pickStarter(r, 'p1', 1), 'free');
  assert.deepEqual(r.rack, ['colorblind']);
  assert.equal(r.coins >= 0, true);
  assert.equal(g.pickStarter(r, 'p1', 0), false, 'one or the other');
  r.coins = 100;
  assert.ok(g.reroll(r, 'p1'));
  assert.deepEqual(r.shop.power, [], 'a reroll keeps the starter pack in the row');
  assert.ok(r.shop.starter.taken);
  // the next shop is ordinary
  g.next(r, 'p1'); r.coins = 0; g.winCombat(r);
  assert.equal(r.shop.starter, null);
  assert.equal(r.shop.power.length, 2);
  // other bags: no starter pack
  const c = room('solo', 9); c.coins = 0; g.winCombat(c);
  assert.equal(c.shop.starter, null);
});

test('Level Up All: a rare shop offer that levels every meld type', () => {
  const r = g.createRoom('L', { mode: 'solo', seed: 5 });
  r.coins = 100; g.winCombat(r);
  r.shop.power = [Cat.LEVELALL.id, null]; r.levels = { run3: 2 };
  const before = r.coins;
  assert.ok(g.buyPower(r, 'p1', 0));
  assert.equal(r.coins, before - Cat.price(Cat.LEVELALL.cost));
  for (const t of Chips.TYPES) assert.equal(r.levels[t], t === 'run3' ? 3 : 1, t);
  assert.equal(r.rack.length, 0, 'no rack slot');
  assert.equal(r.shop.power[0], null);
  // it comes up now and then
  let seen = 0;
  for (let seed = 1; seed <= 200; seed++) { const x = g.createRoom('L', { mode: 'solo', seed }); seen += g.offerPower ? g.offerPower(x, 2).filter((id) => id === 'levelall').length : 0; }
  if (g.offerPower) assert.ok(seen > 0 && seen < 60, `seen ${seen}`);
});

test('action chip enhancements: Replay, Fire, Exploding, Growth', () => {
  // which enhancements fit which chips
  const act = { action: 'stoke' }, num = { n: 5, c: 'r' };
  assert.ok(Cat.enhFits('fire', act) && !Cat.enhFits('fire', num), 'the action ones: action chips only');
  assert.ok(Cat.enhFits('bonus', num) && !Cat.enhFits('bonus', act), 'the rest: not action chips');
  assert.ok(Cat.enhFits('starting', act) && Cat.enhFits('starting', num), 'Starting: any');
  // Fire: +0.5 Momentum on top of Stoke's +0.5
  let r = room('solo', 60);
  let s = withAction(r, 'p1', 'stoke'); s.enh = 'fire';
  const m = r.combat.momentum;
  assert.ok(g.useAction(r, 'p1', { id: s.id }));
  assert.equal(r.combat.momentum, Math.round((m + 1) * 10) / 10);
  // Replay: the first use goes back in the bag, the second is used up
  r = room('solo', 61);
  s = withAction(r, 'p1', 'stoke'); s.enh = 'replay';
  assert.ok(g.useAction(r, 'p1', { id: s.id }));
  assert.ok(r.combat.pile.includes(s.id) && !r.combat.used.includes(s.id), 'back in the bag');
  r.combat.pile.splice(r.combat.pile.indexOf(s.id), 1); r.combat.hands.p1.push(s.id);
  assert.ok(g.useAction(r, 'p1', { id: s.id }));
  assert.ok(r.combat.used.includes(s.id) && !r.combat.pile.includes(s.id), 'then used up');
  // Growth: draws to a full hand, no draws spent
  r = room('solo', 62);
  s = withAction(r, 'p1', 'stoke'); s.enh = 'growth';
  const draws = r.combat.drawsLeft;
  assert.ok(g.useAction(r, 'p1', { id: s.id }));
  assert.equal(r.combat.hands.p1.length, g.snapshot(r, 'p1').combat.maxHand);
  assert.equal(r.combat.drawsLeft, draws);
  // Exploding: pick a hand chip, it leaves the bag for good; nothing else until you have
  r = room('solo', 63);
  s = withAction(r, 'p1', 'stoke'); s.enh = 'exploding';
  assert.ok(g.useAction(r, 'p1', { id: s.id }));
  assert.equal(g.snapshot(r, 'p1').combat.explode, true);
  assert.equal(g.draw(r, 'p1'), false, 'pick first');
  const gone = r.combat.hands.p1[0];
  assert.ok(g.explodePick(r, 'p1', gone));
  assert.ok(!r.bag.includes(gone) && !r.combat.hands.p1.includes(gone));
  assert.ok(g.draw(r, 'p1'), 'then play on');
  // Enhance in the shop: an action enhancement only on an action chip
  r = room('solo', 64); r.coins = 1e9; g.winCombat(r);
  const actId = (() => { const c = { id: r.nextId++, n: null, c: null, wild: false, enh: null, action: 'tutor' }; r.chips[c.id] = c; r.bag.push(c.id); return c.id; })();
  const numId = r.bag.find((x) => r.chips[x].n);
  r.shop.services[0] = { id: 'enhance', used: false, deal: [actId, numId], enh: ['fire', 'bonus'], enhAction: ['fire', 'bonus'] };
  assert.equal(g.service(r, 'p1', { i: 0, id: numId, arg: 'fire' }), false, 'not on a number chip');
  assert.equal(g.service(r, 'p1', { i: 0, id: actId, arg: 'bonus' }), false, 'not on an action chip');
  assert.ok(g.service(r, 'p1', { i: 0, id: actId, arg: 'fire' }));
  assert.equal(r.chips[actId].enh, 'fire');
  // every Enhance offers 2 that fit a number chip and 2 that fit an action chip
  for (let k = 0; k < 200; k++) {
    g.reroll(r, 'p1'); r.coins = 1e9;
    for (const o of r.shop.services.filter((x) => x.id === 'enhance')) {
      assert.equal(o.enh.filter((e) => Cat.enhFits(e, { n: 6, c: 'k' })).length, 2, o.enh.join());
      assert.equal(o.enhAction.filter((e) => Cat.enhFits(e, { action: 'tutor' })).length, 2, o.enhAction.join());
    }
  }
});
