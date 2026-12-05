// A Rummy Club room: the run (antes, combats, coins, the shop), the combat being played
// (the shared bag, hands, the board, draws, whose turn), and what each player may see.
// No I/O, so it's unit testable. Things the clients react to once go in room.events.

const Chips = require('../shared/chips');
const Turn = require('../shared/turn');
const Cat = require('../shared/catalogue');
const { rng } = require('./rng');
const Bot = require('./bot');

const PROTOCOL = 14;
const ROLES = ['p1', 'p2'];
const HAND = 14;
const MAX_HAND = 15; // draw at (or over) this and you put a chip back in the bag after
// the starting bag's own rules (see the catalogue's BAGS)
const bagRule = (room, key) => (Cat.BAG_BY_ID[room.bagType] || {})[key];
// the most chips a hand can hold before a draw makes you put one back
const maxHand = (room) => (bagRule(room, 'maxHand') || MAX_HAND)
  + (has(room, 'biggrip') ? 2 : 0) // Big Grip: +2
  + (has(room, 'openhouse') && room.combat ? room.combat.board.length : 0) // Open House: +1 a meld on the board
  + (has(room, 'deeppockets') ? DEEP_POCKETS : 0) // Deep Pockets: +6 (and 6 fewer draws)
  + (has(room, 'trophycase') ? trophies(room) : 0) // Trophy Case: +1 a boss beaten since you got it
  + (has(room, 'bigcatch') ? catches(room) : 0); // Big Catch: +1 a big flush played since you got it
const DEEP_POCKETS = 6;
// a shop service's deal: 14, and 1 more for each chip of max hand above the usual 15 (Big
// Bag, Big Grip, Deep Pockets, Trophy Case, Big Catch; not Open House, as there's no board in the shop)
const serviceDeal = (room) => Cat.SERVICE_DEAL + Math.max(0, maxHand(room)
  - (has(room, 'openhouse') && room.combat ? room.combat.board.length : 0) - MAX_HAND);
const catches = (room) => Math.max(0, (room.counts.bigflush || 0) - (room.catchAt || 0));
const trophies = (room) => Math.max(0, room.bossesBeaten - (room.trophyAt || 0));
// the starting hand: 14 (Trophy Case: +1 a boss beaten since you got it); a played-out hand refills to it too
const startHand = (room) => HAND + (has(room, 'trophycase') ? trophies(room) : 0);
const rackSlots = (room) => bagRule(room, 'rack') || Cat.RACK_SLOTS;
const hard = (room, id) => Cat.atLeast(room.diff, id); // difficulty: this level or above
const targetOf = (room) => Cat.target(room.ante, room.blind, room.diff);
const PASSES = 2;
// Remove can't thin the bag below the opening hands plus a full combat's draws
const minBag = (room) => HAND * room.roles.length + Cat.DRAWS[0];
// Momentum: every turn ended by playing adds this to a team-wide multiplier on the board's
// score; drawing resets it to ×1. Steady play pays; hoarding with draws costs.
const MOMENTUM = 0.1;

function createRoom(code, { mode = 'coop', seed = (Math.random() * 2 ** 32) >>> 0, bag = 'classic', diff = 0 } = {}) {
  const roles = mode === 'solo' ? ['p1'] : ROLES.slice();
  const room = {
    code, mode, roles, seed, rand: rng(seed), nextId: 1, events: [],
    players: Object.fromEntries(roles.map((r) => [r, { socketId: null }])),
    chips: {}, bag: [], rack: [], coins: 0, ante: 0, blind: 0, bosses: [],
    phase: 'combat', result: null, combat: null, shop: null,
    seen: [], // meld kinds played this run that the breakdown only lists once seen ('flush', 'bigflush')
    watching: {}, // role -> they've chosen to see their partner's hand (until they tap again)
    levels: {}, // meld type -> Level Ups bought (+1 mult, +20 chips each)
    counts: {}, // meld type -> melds of that type played this run (what the growing power strings count)
    scored: {}, // meld type -> what melds of that type scored on the winning boards, this run
    bossesBeaten: 0, trophyAt: 0, catchAt: 0, // bosses beaten this run; the counts when you got Trophy Case / Big Catch
    powerAt: {}, // power string id -> its types' counts when you got it (it grows from there)
    permanent: [], // power strings that can't be sold (Airline Seat)
    glass: {},     // power string id -> combats left before it breaks (Glass)
    spike: 0,      // things bought this shop: draws lost next combat (Diamond Spike)
    combatNo: 0,   // combats started this run (co-op: who starts alternates)
    shopsOpened: 0,
  };
  room.bagType = Cat.BAG_BY_ID[bag] ? bag : 'classic';
  room.diff = Number.isInteger(diff) && diff >= 0 && diff < Cat.DIFFICULTIES.length ? diff : 0;
  const nextId = () => room.nextId++;
  const start = room.bagType === 'splattered' ? Chips.splatteredBag(nextId, room.rand) : Chips.startingBag(nextId, room.bagType);
  if (hard(room, 'brickwall')) start.push(Chips.brick(nextId()), Chips.brick(nextId())); // Brick Wall: 2 bricks
  for (const ch of start) { room.chips[ch.id] = ch; room.bag.push(ch.id); }
  room.coins = bagRule(room, 'coins') || 0;
  // Gilded: 8 random number chips start enhanced (not Starting: that's the wilds' job)
  if (room.bagType === 'gilded') {
    const enh = Cat.ENHANCEMENTS.filter((e) => !e.action && e.id !== 'starting').map((e) => e.id);
    shuffle(room, room.bag.filter((id) => !room.chips[id].wild)).slice(0, 8).forEach((id) => { room.chips[id].enh = enh[Math.floor(room.rand() * enh.length)]; });
  }
  // a steadier opening: a Starting wild in each player's opening hand (solo 1, co-op both).
  // Splattered instead gets one extra Starting wild on a Timer: gone for good after the first combat.
  if (room.bagType === 'splattered') {
    const w = { id: nextId(), n: null, c: null, wild: true, enh: 'starting', timer: true };
    room.chips[w.id] = w; room.bag.push(w.id);
  } else room.bag.filter((id) => room.chips[id].wild).slice(0, roles.length).forEach((id) => { room.chips[id].enh = 'starting'; });
  // a bag's own opening power string (Black Bag: Colour Blind, so it can make sets)
  if (bagRule(room, 'power')) addPower(room, bagRule(room, 'power'));
  // Antes 1–3: normal bosses, no repeats; the last ante: a final boss
  const normal = shuffle(room, Cat.BOSSES.filter((b) => !b.final).map((b) => b.id));
  const final = Cat.BOSSES.filter((b) => b.final).map((b) => b.id);
  room.bosses = [...normal.slice(0, Cat.TARGETS.length - 1), final[Math.floor(room.rand() * final.length)]];
  startCombat(room);
  return room;
}

const shuffle = (room, list) => {
  const a = list.slice();
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(room.rand() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
};
// a power string you have and that's working (The Heartbreaker switches one off each turn)
const has = (room, id) => room.rack.includes(id) && !(room.combat && room.combat.off === id);
const activeRack = (room) => room.rack.filter((id) => !(room.combat && room.combat.off === id));
const bossNow = (room) => (room.blind === 2 ? room.bosses[room.ante] : null);
// the table, for the +mult power strings that depend on it: the board, the hand of whoever's turn it is
const table = (room) => {
  const c = room.combat;
  return {
    board: c ? c.board.map((m) => m.map((id) => room.chips[id])) : [],
    hand: c && c.hands[c.turn] ? c.hands[c.turn].map((id) => room.chips[id]) : [],
    freeSlot: room.rack.length < rackSlots(room),
    coins: room.coins,
  };
};
const rules = (room) => Chips.rulesFor(activeRack(room), bossNow(room), { levels: room.levels, counts: room.counts, at: room.powerAt, combatCounts: room.combat ? room.combat.counts : {} }, table(room));
const bossActive = (room) => (has(room, 'dealerserror') ? null : bossNow(room));
// a seat is taken by a player here, or by the AI partner
const seated = (room, r) => !!(room.players[r].socketId || room.players[r].bot);
const present = (room) => room.roles.filter((r) => seated(room, r));
const ev = (room, type, extra = {}) => room.events.push({ type, ...extra });

function startCombat(room) {
  room.undo = null;
  for (const id of Object.keys(room.chips)) if (room.chips[id].temp) delete room.chips[id]; // last combat's Clones
  const pile = shuffle(room, room.bag);
  const hands = Object.fromEntries(room.roles.map((r) => [r, []]));
  // Starting chips are dealt first, shared out between the hands (more than fit: a
  // random pick, as the pile is already shuffled); the rest of each hand from the pile.
  // (Spotlight: every enhanced chip counts as Starting)
  const isStarter = (ch) => ch.enh === 'starting' || (has(room, 'spotlight') && !!ch.enh);
  const size = startHand(room);
  const starters = pile.filter((id) => isStarter(room.chips[id])).slice(0, size * room.roles.length);
  const offset = Math.floor(room.rand() * room.roles.length);
  starters.forEach((id, i) => hands[room.roles[(i + offset) % room.roles.length]].push(id));
  for (const id of starters) pile.splice(pile.indexOf(id), 1);
  for (const r of room.roles) hands[r].push(...pile.splice(0, size - hands[r].length));
  let draws = bagRule(room, 'draws') || Cat.drawsFor(room.ante);
  if (has(room, 'deeppockets')) draws = Math.max(1, draws - DEEP_POCKETS); // Deep Pockets
  // Diamond Spike: a draw less for everything bought in the shop (at least 1 left)
  const spiked = Math.min(room.spike, Math.max(0, draws - 1));
  draws -= spiked;
  room.spike = 0;
  // co-op: who starts alternates each combat
  const first = room.roles[room.combatNo % room.roles.length];
  room.combatNo++;
  room.combat = {
    target: targetOf(room), drawsLeft: draws, drawsMax: draws,
    pile, hands, board: [], score: 0, momentum: 1, turn: first, turnNo: 0,
    passesLeft: PASSES, recycled: false,
    secondWind: has(room, 'secondwind'), played: new Set(),
    used: [],    // action chips used up this combat (back in the bag next combat)
    scout: null, // { role, ids }: Scout's top 5, waiting for its player to take one
    counts: {},  // meld type -> played this combat (the power strings that grow within a combat)
    counted: {}, // meld type -> chip ids already in a counted meld of that type this combat (each chip counts once)
    putBack: null, // role: drew past the max hand size, must put chips back before the turn passes
    putBackN: 0, // how many still to put back
  };
  room.phase = 'combat';
  room.shop = null;
  ev(room, 'combat', { ante: room.ante, blind: room.blind, target: room.combat.target, boss: bossActive(room), first, spiked });
  heartbreak(room);
}

// (an Exploding pick waiting holds everything else up)
const myTurn = (room, role) => room.phase === 'combat' && room.combat.turn === role && !room.combat.putBack && !room.combat.explode;

// The next player's turn (your partner, if they're here). The Tax: every 3rd turn costs a draw.
// The Heartbreaker: a random power string off for this turn (none to pick: nothing off)
function heartbreak(room) {
  const c = room.combat;
  c.off = null;
  if (bossActive(room) !== 'heartbreaker' || !room.rack.length) return;
  c.off = room.rack[Math.floor(room.rand() * room.rack.length)];
  ev(room, 'heartbreak', { id: c.off, start: c.turnNo === 0 });
}

function nextTurn(room) {
  const c = room.combat;
  c.turnNo++;
  heartbreak(room);
  if (bossActive(room) === 'tax' && c.turnNo % 3 === 0) {
    if (!spendDraw(room)) return;
    ev(room, 'tax');
  }
  const others = room.roles.filter((r) => r !== c.turn && seated(room, r));
  if (others.length) c.turn = others[0];
}

// Spend one of the team's draws. Out of draws (and no Second Wind): the run is over.
function spendDraw(room) {
  const c = room.combat;
  if (c.drawsLeft <= 0 && c.secondWind) { c.secondWind = false; c.drawsLeft += 2; ev(room, 'secondwind'); }
  if (c.drawsLeft <= 0) { lose(room, 'Out of draws'); return false; }
  c.drawsLeft--;
  return true;
}

function lose(room, why) {
  room.phase = 'over'; room.result = 'defeat';
  ev(room, 'run-over', { result: 'defeat', why });
}

// End turn with the board arranged like this (melds as arrays of chip ids).
function endTurn(room, role, after) {
  if (!myTurn(room, role) || room.combat.scout) return false;
  const c = room.combat;
  const res = Turn.validate({ before: c.board, hand: c.hands[role], after, chips: room.chips, rules: rules(room) });
  if (!res.ok) { ev(room, 'rejected', { role, reason: res.reason }); return false; }
  c.board = after.map((m) => m.slice());
  c.hands[role] = res.hand;
  for (const id of res.played) {
    c.played.add(id);
  }
  // the board is scored when a turn ends, × Momentum (which this turn has just raised)
  // every meld with a chip played this turn counts as played (the growing power strings count them)
  const fresh = new Set(res.played);
  const playedTypes = [];
  for (const m of c.board) {
    if (!m.some((id) => fresh.has(id))) continue;
    const a = Chips.analyse(m.map((id) => room.chips[id]), rules(room));
    if (a.ok) {
      const t = Chips.meldType(a.kind, m.length);
      // a new meld of its type only if none of its chips already counted for that type this
      // combat (so the same wilds can't be re-formed into "new" big flushes turn after turn)
      const used = (c.counted[t] = c.counted[t] || []);
      if (m.some((id) => used.includes(id))) continue;
      used.push(...m);
      room.counts[t] = (room.counts[t] || 0) + 1;
      c.counts[t] = (c.counts[t] || 0) + 1;
      playedTypes.push(t);
    }
  }
  // The Wither: each meld type played loses a level (before this turn's score), given back
  // once the combat's won
  if (bossActive(room) === 'wither') {
    const lost = [...new Set(playedTypes)].filter((t) => (room.levels[t] || 0) > 0);
    c.withered = c.withered || {};
    for (const t of lost) { room.levels[t]--; c.withered[t] = (c.withered[t] || 0) + 1; }
    if (lost.length) ev(room, 'withered', { role, types: lost });
  }
  // the growing power strings that just grew
  const prog = { counts: room.counts, at: room.powerAt, combatCounts: c.counts };
  const grew = room.rack
    .filter((id) => { const v = Chips.powerValue(id, prog); return v && v.grows && Chips.EFFECTS[id].types.some((t) => playedTypes.includes(t)); })
    .map((id) => { const v = Chips.powerValue(id, prog); return v.x !== undefined ? { id, x: v.x } : { id, chips: v.chips }; });
  const before = c.score;
  c.momentum = Math.round((c.momentum + MOMENTUM) * 10) / 10;
  c.score = Math.round(Chips.scoreBoard(c.board.map((m) => m.map((id) => room.chips[id])), rules(room)) * c.momentum);
  for (const m of c.board) {
    const a = Chips.analyse(m.map((id) => room.chips[id]), rules(room));
    const kind = a.kind === 'flush' ? (m.length >= 5 ? 'bigflush' : 'flush') : null;
    if (kind && !room.seen.includes(kind)) room.seen.push(kind);
  }
  // Polisher: each chip just played may gain +10 chips for good (counted from the next score)
  let polished = 0;
  if (has(room, 'polisher')) for (const id of res.played) if (room.rand() < 0.2) { room.chips[id].plus = (room.chips[id].plus || 0) + 10; polished++; }
  ev(room, 'scored', { role, score: c.score, gained: c.score - before, played: res.played.length, momentum: c.momentum, grew, polished });
  if (c.score >= c.target) return winCombat(room), true;
  // played out your hand (down to 2 or fewer with Encore): a fresh 14 (free: no draw spent, Momentum kept)
  if (c.hands[role].length <= (has(room, 'encore') ? 2 : 0) && c.pile.length) {
    const got = c.pile.splice(0, startHand(room) - c.hands[role].length);
    c.hands[role].push(...got);
    ev(room, 'refilled', { role, count: got.length });
  } else if (room.mode === 'solo' && c.pile.length && c.hands[role].length < maxHand(room)) {
    // solo: every turn you play draws you a chip, free (no draw spent, Momentum kept)
    const got = c.pile.shift();
    c.hands[role].push(got);
    ev(room, 'freedraw', { role, chip: got, first: !room.freeDrawSeen });
    room.freeDrawSeen = true;
  }
  nextTurn(room);
  return true;
}

function draw(room, role) {
  if (!myTurn(room, role) || room.combat.scout) return false;
  const c = room.combat;
  if (!c.pile.length) { lose(room, 'The bag is empty'); return true; }
  if (!spendDraw(room)) return true;
  // The Miser: a draw costs 2 (with just 1 left, it takes the last one)
  if (bossActive(room) === 'miser' && c.drawsLeft > 0) c.drawsLeft--;
  // Chips up Sleeves: 2 chips a draw. Past the max hand (or past the hand you had, if that was
  // already over it): put that many back
  const had = c.hands[role].length;
  const got = c.pile.splice(0, has(room, 'sleeves') ? 2 : 1);
  c.hands[role].push(...got);
  const over = Math.max(0, c.hands[role].length - Math.max(had, maxHand(room)));
  const full = over > 0;
  const lost = c.momentum > 1;
  // a draw resets Momentum to ×1 (Steady Hands: halves what it had gained)
  c.momentum = has(room, 'steadyhands') ? Math.round((1 + (c.momentum - 1) / 2) * 10) / 10 : 1;
  // the score shown drops with the Momentum: the board as it stands
  if (lost) c.score = Math.round(Chips.scoreBoard(c.board.map((m) => m.map((id) => room.chips[id])), rules(room)) * c.momentum);
  ev(room, 'drew', { role, chip: got[got.length - 1], chips: got, lostMomentum: lost, momentum: c.momentum, putBack: full, score: c.score });
  if (full) { c.putBack = role; c.putBackN = over; } // the turn passes once they've put them back
  else nextTurn(room);
  return true;
}

// Drew at the max hand size: put a chip from your hand (the new one too) back in the bag.
function putBack(room, role, id) {
  const c = room.combat;
  if (room.phase !== 'combat' || c.putBack !== role) return false;
  const i = c.hands[role].indexOf(id);
  if (i < 0) return false;
  c.hands[role].splice(i, 1);
  c.pile.splice(Math.floor(room.rand() * (c.pile.length + 1)), 0, id);
  ev(room, 'putback', { role });
  if (--c.putBackN > 0) return true; // (Chips up Sleeves: another to go)
  c.putBack = null;
  nextTurn(room);
  return true;
}

// Hand your partner a chip (co-op; 2 per combat; Generous: the first pass each turn is free).
function pass(room, role, id) {
  const c = room.combat;
  if (!myTurn(room, role) || room.mode === 'solo') return false;
  const to = room.roles.find((r) => r !== role);
  const i = c.hands[role].indexOf(id);
  const free = has(room, 'generous') && c.freePassTurn !== c.turnNo;
  if (i < 0 || (!free && c.passesLeft <= 0)) return false;
  c.hands[role].splice(i, 1);
  c.hands[to].push(id);
  if (free) c.freePassTurn = c.turnNo; else c.passesLeft--;
  ev(room, 'passed', { role, to });
  return true;
}

// Recycler: once per combat, swap a chip in your hand for the top of the bag.
function recycle(room, role, id) {
  const c = room.combat;
  if (!myTurn(room, role) || !has(room, 'recycler') || c.recycled || !c.pile.length) return false;
  const i = c.hands[role].indexOf(id);
  if (i < 0) return false;
  c.hands[role][i] = c.pile.shift();
  c.pile.push(id);
  c.recycled = true;
  ev(room, 'recycled', { role });
  return true;
}

// Use an action chip from your hand: { id, pick?, chips?, target? }. On your turn; it
// doesn't end it. Scout shows its player the top 5, and they take one with scoutPick.
function useAction(room, role, msg) {
  if (!myTurn(room, role) || !msg) return false;
  const c = room.combat;
  if (c.scout) return false; // finish Scouting first
  const hand = c.hands[role];
  const ch = room.chips[msg.id];
  if (!ch || !ch.action || !hand.includes(ch.id)) return false;
  const others = (ids) => Array.isArray(ids) && ids.every((x) => x !== ch.id && hand.includes(x)) && new Set(ids).size === ids.length;
  switch (ch.action) {
    case 'tutor': {
      const i = c.pile.indexOf(msg.pick);
      if (i < 0) return false;
      hand.push(c.pile.splice(i, 1)[0]);
      break;
    }
    case 'scout':
      if (!c.pile.length) return false;
      c.scout = { role, ids: c.pile.slice(0, 5) };
      break;
    case 'refresh': {
      const ids = msg.chips;
      if (!others(ids) || ids.length < 1 || ids.length > 3) return false;
      // draw the new ones first, then shuffle yours back in: you never draw back what you put back
      for (const x of ids) hand.splice(hand.indexOf(x), 1);
      for (let k = 0; k < ids.length && c.pile.length; k++) hand.push(c.pile.shift());
      for (const x of ids) c.pile.splice(Math.floor(room.rand() * (c.pile.length + 1)), 0, x);
      break;
    }
    case 'stoke': c.momentum = Math.round((c.momentum + 0.5) * 10) / 10; break;
    case 'clone': {
      const t = room.chips[msg.target];
      if (!others([msg.target]) || t.action) return false;
      const copy = newChip(room, { n: t.n, c: t.c, wild: t.wild, enh: t.enh, plus: t.plus || 0, temp: true });
      hand.push(copy.id);
      break;
    }
    default: return false;
  }
  hand.splice(hand.indexOf(ch.id), 1);
  // its enhancement, on top of what it does
  const e = ch.enh;
  if (e === 'fire') c.momentum = Math.round((c.momentum + 0.5) * 10) / 10; // Fire: +0.5 Momentum
  if (e === 'growth') while (hand.length < maxHand(room) && c.pile.length) hand.push(c.pile.shift()); // Growth: a full hand, free
  // Replay: the first use in a combat puts it back in the bag (anywhere); after that, used up
  c.replayed = c.replayed || [];
  if (e === 'replay' && !c.replayed.includes(ch.id)) {
    c.replayed.push(ch.id);
    c.pile.splice(Math.floor(room.rand() * (c.pile.length + 1)), 0, ch.id);
  } else c.used.push(ch.id);
  // Exploding: now pick a chip in your hand to take out of the bag for good
  if (e === 'exploding' && hand.length && room.bag.length > minBag(room)) c.explode = role;
  ev(room, 'action', { role, action: ch.action, enh: e || null });
  return true;
}

// Exploding: the chip picked leaves your hand and the bag for good (null: none).
function explodePick(room, role, id) {
  const c = room.combat;
  if (room.phase !== 'combat' || c.explode !== role) return false;
  if (id !== null && id !== undefined) {
    const hand = c.hands[role];
    if (!hand.includes(id)) return false;
    hand.splice(hand.indexOf(id), 1);
    room.bag = room.bag.filter((x) => x !== id);
    ev(room, 'exploded', { role, chip: { ...room.chips[id] } });
  }
  c.explode = null;
  return true;
}

// Scout: take one of the top 5 (the rest stay where they were).
function scoutPick(room, role, id) {
  const c = room.combat;
  if (!myTurn(room, role) || !c.scout || c.scout.role !== role || !c.scout.ids.includes(id)) return false;
  c.pile.splice(c.pile.indexOf(id), 1);
  c.hands[role].push(id);
  c.scout = null;
  return true;
}

function showHand(room, role) {
  if (room.phase !== 'combat' || !room.roles.includes(role)) return false;
  room.watching[role] = !room.watching[role]; // kept for the whole lobby, every combat
  return true;
}

function winCombat(room) {
  const c = room.combat;
  c.off = null; // (The Heartbreaker's done)
  // The Wither's done: the levels it took come back
  for (const [t, n] of Object.entries(c.withered || {})) room.levels[t] = (room.levels[t] || 0) + n;
  c.withered = null;
  if (room.blind === 2) room.bossesBeaten++;
  const gold = c.board.flat().filter((id) => room.chips[id].enh === 'gold').length;
  const income = {
    // Dining Chair: the Small blind pays no reward
    base: hard(room, 'dining') && room.blind === 0 ? 0 : Cat.REWARD[room.blind],
    noReward: hard(room, 'dining') && room.blind === 0,
    drawsLeft: c.drawsLeft,
    draws: Cat.drawCoins(c.drawsLeft, has(room, 'banker')),
    interest: Cat.interest(room.coins, Cat.interestMax(room.rack)),
    interestMax: Cat.interestMax(room.rack),
    gold: gold * 2,
  };
  income.held = room.coins; // what the interest was paid on
  income.total = income.base + income.draws + income.interest + income.gold;
  room.coins += income.total;
  // glass chips played this combat may shatter
  const shattered = has(room, 'tempered') ? [] : [...c.played].filter((id) => room.chips[id].enh === 'glass' && room.rand() < 0.25); // Tempered: never
  if (shattered.length) room.bag = room.bag.filter((id) => !shattered.includes(id));
  // Timer chips: out of the bag for good once the combat's over
  room.bag = room.bag.filter((id) => !room.chips[id].timer);
  // the run's tally: what each meld type scored on this winning board
  for (const m of c.board) {
    const a = Chips.analyse(m.map((id) => room.chips[id]), rules(room));
    if (a.ok) { const t = Chips.meldType(a.kind, m.length); room.scored[t] = (room.scored[t] || 0) + a.value; }
  }
  ev(room, 'won', { score: c.score, target: c.target, income, shattered: shattered.length, grew: grewThisCombat(room) });
  // glass power strings: one combat closer to breaking
  for (const id of Object.keys(room.glass)) {
    if (--room.glass[id] > 0) continue;
    dropPower(room, id);
    ev(room, 'power-broke', { id });
  }
  // the winning board, for the clients to show for a moment before the shop
  room.lastCombat = { board: c.board.map((m) => m.map((id) => ({ ...room.chips[id] }))), score: c.score, target: c.target, momentum: c.momentum, income };
  if (!room.endless && room.ante === Cat.TARGETS.length - 1 && room.blind === 2) {
    room.phase = 'over'; room.result = 'victory';
    ev(room, 'run-over', { result: 'victory' });
    return;
  }
  openShop(room);
}

// ── The shop ──

// A random power string you don't have (and not in `not`): common 60%, uncommon 30%, rare 10%.
function rollPower(room, not = []) {
  const roll = room.rand();
  const tier = roll < 0.6 ? 'common' : roll < 0.9 ? 'uncommon' : 'rare';
  // (co-op-only power strings, like Generous, never come up in solo)
  const ok = (p) => !room.rack.includes(p.id) && !not.includes(p.id) && !(p.coop && room.mode === 'solo');
  let pool = Cat.POWER.filter((p) => ok(p) && p.rarity === tier);
  if (!pool.length) pool = Cat.POWER.filter(ok);
  return pool.length ? pool[Math.floor(room.rand() * pool.length)].id : null;
}
function offerPower(room, n) {
  const out = [];
  for (let k = 0; k < n; k++) {
    // a slot can be a Level Up instead (any number of times)
    const r = room.rand();
    if (r < Cat.LEVELALL_CHANCE) { out.push(Cat.LEVELALL.id); continue; } // (rare)
    if (r < Cat.LEVELALL_CHANCE + Cat.LEVELUP_CHANCE) { out.push(Cat.LEVELUP.id); continue; }
    const id = rollPower(room, out);
    if (id) out.push(id);
  }
  return out;
}
// Airline Seat / Glass: a power string may come permanent (can't be sold) or glass (breaks
// after 3 combats). Rolled when it's offered.
const rollFlags = (room) => ({
  permanent: hard(room, 'airline') && room.rand() < Cat.PERMANENT_CHANCE,
  glass: hard(room, 'glass') && room.rand() < Cat.GLASS_CHANCE,
});
const flagsFor = (room, ids) => ids.map((id) => (id && id !== Cat.LEVELUP.id && id !== Cat.LEVELALL.id ? rollFlags(room) : {}));
// The shop's 2 packs: each a chip pack, or (1 in 5) a power bag.
// (either can come Big, 1 in 10: pick 1 of 5 for 1.5 × the price)
const offerPacks = (room) => [0, 1].map(() => ({ kind: room.rand() < Cat.POWERBAG.chance ? 'power' : 'chip', big: room.rand() < Cat.BIG_PACK.chance, options: null, taken: false }));
// A power string joins the rack; the growing ones count from now.
function addPower(room, id, flags = {}) {
  room.rack.push(id);
  if (flags.permanent) room.permanent.push(id);
  if (flags.glass) room.glass[id] = Cat.GLASS_LIFE;
  if (id === 'trophycase') room.trophyAt = room.bossesBeaten; // counts from now
  if (id === 'bigcatch') room.catchAt = room.counts.bigflush || 0; // counts from now
  if (Chips.EFFECTS[id]) room.powerAt[id] = Chips.EFFECTS[id].types.reduce((a, t) => a + (room.counts[t] || 0), 0);
}
// Enhance's 2 enhancements: the rare ones (Exploding, Growth) only sometimes in the running
// Enhance's options: 2 for number chips (and wilds) and 2 for action chips, so whichever chip
// you pick there are 2 that fit it (Starting fits both kinds)
const offerEnh = (room) => {
  const pool = Cat.ENHANCEMENTS.filter((e) => !e.rare || room.rand() < Cat.RARE_ENH_CHANCE).map((e) => e.id);
  const pick = (action) => shuffle(room, pool.filter((id) => Cat.enhFits(id, { action }))).slice(0, 2);
  return { enh: pick(false), enhAction: pick(true) };
};
// the Enhance options for this chip
const enhFor = (offer, ch) => (ch.action ? offer.enhAction : offer.enh) || [];
// Two random services, each good for one use; an Enhance comes with its 2 enhancements to choose from.
// A power string leaves the rack (sold or broken).
function dropPower(room, id) {
  room.rack = room.rack.filter((x) => x !== id);
  room.permanent = room.permanent.filter((x) => x !== id);
  delete room.glass[id];
  delete room.powerAt[id];
}
// (Creative: no Remove, ever)
// Each deals its own 14 random chips from the bag to pick from, fixed for the visit.
// Morph (rare) takes the second service's place 1 time in 10.
const offerServices = (room) => {
  const ids = shuffle(room, Cat.SERVICES.filter((x) => !x.rare).map((x) => x.id).filter((id) => !(id === 'remove' && bagRule(room, 'noRemove')))).slice(0, 2);
  if (ids.length === 2 && room.rand() < Cat.MORPH_CHANCE) ids[1] = 'morph';
  return ids.map((id) => ({ id, used: false, deal: shuffle(room, room.bag.slice()).slice(0, serviceDeal(room)), ...(id === 'enhance' ? offerEnh(room) : {}) }));
};

function openShop(room) {
  room.shopsOpened++;
  // Creative: the first shop is 3 Level Ups and nothing else
  const creative = bagRule(room, 'firstShop') === 'levelups' && room.shopsOpened === 1;
  // a bag's starter pack (Splattered: Long Arm or Colour Blind): the first shop's power string row
  const starter = bagRule(room, 'starter') && room.shopsOpened === 1 ? { options: bagRule(room, 'starter').slice(), taken: false } : null;
  const power = creative ? [Cat.LEVELUP.id, Cat.LEVELUP.id, Cat.LEVELUP.id] : starter ? [] : offerPower(room, 2);
  room.shop = {
    power, flags: flagsFor(room, power), starter,
    packs: creative ? [] : offerPacks(room),
    services: creative ? [] : offerServices(room),
    rerolls: 0, ready: {}, noReroll: creative,
    freeLevelUps: creative, // Creative's first shop: its 3 Level Ups are free
  };
  room.phase = 'shop';
  room.combat = null;
}

const canPay = (room, cost) => room.coins >= Cat.price(cost);
const pay = (room, cost) => { room.coins -= Cat.price(cost); };

// Buy offer i. A Level Up needs the meld type to level (it doesn't take a rack slot).
function buyPower(room, role, i, type) {
  const s = room.shop;
  if (room.phase !== 'shop' || !s.power[i]) return false;
  if (s.power[i] === Cat.LEVELALL.id) {
    if (!canPay(room, Cat.LEVELALL.cost)) return false;
    pay(room, Cat.LEVELALL.cost);
    room.spike++;
    for (const t of Chips.TYPES) room.levels[t] = (room.levels[t] || 0) + 1;
    s.power[i] = null;
    ev(room, 'levelup', { role, meld: 'all' });
    return true;
  }
  if (s.power[i] === Cat.LEVELUP.id) {
    const cost = s.freeLevelUps ? 0 : Cat.LEVELUP.cost;
    if (!Chips.TYPES.includes(type) || !canPay(room, cost)) return false;
    pay(room, cost);
    if (cost) room.spike++; // (free ones don't count for Diamond Spike)
    room.levels[type] = (room.levels[type] || 0) + 1;
    s.power[i] = null;
    ev(room, 'levelup', { role, meld: type, level: room.levels[type] });
    return true;
  }
  if (room.rack.length >= rackSlots(room)) return false;
  const p = Cat.POWER_BY_ID[s.power[i]];
  if (!canPay(room, p.cost)) return false;
  pay(room, p.cost);
  room.spike++;
  addPower(room, p.id, (s.flags || [])[i]);
  s.power[i] = null;
  ev(room, 'bought', { role, id: p.id });
  return true;
}

// The starter pack (a bag's first shop): option k, free. One pick, and it needs a free slot.
function pickStarter(room, role, k) {
  const st = room.phase === 'shop' && room.shop.starter;
  const id = st && !st.taken && st.options[k];
  if (!id || room.rack.length >= rackSlots(room) || room.rack.includes(id)) return false;
  addPower(room, id);
  st.taken = true;
  ev(room, 'bought', { role, id });
  return true;
}

function sell(room, role, id) {
  if (room.phase !== 'shop' || !room.rack.includes(id) || room.permanent.includes(id)) return false; // permanent: can't be sold
  dropPower(room, id);
  room.coins += Math.floor(Cat.price(Cat.POWER_BY_ID[id].cost) / 2);
  ev(room, 'sold', { role, id });
  return true;
}

function newChip(room, props) {
  const ch = { id: room.nextId++, n: null, c: null, wild: false, enh: null, ...props };
  room.chips[ch.id] = ch;
  return ch;
}

function openPack(room, role, i) {
  const pk = room.shop && room.shop.packs[i];
  const P = pk && pk.kind === 'power' ? Cat.POWERBAG : Cat.PACK;
  const cost = pk && Cat.packCost(P, pk.big);
  if (room.phase !== 'shop' || !pk || pk.options || !canPay(room, cost)) return false;
  pay(room, cost);
  const n = pk.big ? Cat.BIG_PACK.options : 3;
  room.spike++;
  // a power bag: 3 power strings, rolled like the shop's
  if (pk.kind === 'power') {
    const ids = [];
    for (let k = 0; k < n; k++) { const id = rollPower(room, ids); if (id) ids.push(id); }
    pk.options = ids.map((id) => ({ power: id, ...rollFlags(room) }));
    return true;
  }
  // each of the 3: an action chip (1 in 4), a wild (1 in 10), or an enhanced number chip
  const enh = shuffle(room, Cat.ENHANCEMENTS.filter((e) => !e.action).map((e) => e.id)); // (number chips: not the action ones)
  const pick = (list) => list[Math.floor(room.rand() * list.length)];
  pk.options = Array.from({ length: n }, (_, k) => k).map((k) => {
    const roll = room.rand();
    if (roll < 0.25) return { n: null, c: null, wild: false, enh: null, action: pick(Cat.ACTIONS).id };
    if (roll < 0.35) return { n: null, c: null, wild: true, enh: null };
    return { n: 1 + Math.floor(room.rand() * 13), c: pick(Chips.COLORS), wild: false, enh: enh[k % enh.length] };
  });
  return true;
}

function pickPack(room, role, i, k) {
  const pk = room.shop && room.shop.packs[i];
  if (room.phase !== 'shop' || !pk || !pk.options || pk.taken || !pk.options[k]) return false;
  if (pk.options[k].power) {
    const id = pk.options[k].power;
    if (room.rack.length >= rackSlots(room) || room.rack.includes(id)) return false;
    addPower(room, id, pk.options[k]);
    pk.taken = true;
    ev(room, 'bought', { role, id });
    return true;
  }
  // a Big Chip Pack: pick 2 of its 5
  pk.got = pk.got || [];
  if (pk.got.includes(k)) return false;
  const ch = newChip(room, pk.options[k]);
  room.bag.push(ch.id);
  pk.got.push(k);
  if (pk.got.length >= (pk.big ? Cat.BIG_PACK.chipPicks : 1)) pk.taken = true;
  ev(room, 'added', { role, chip: ch });
  return true;
}

// One of the shop's two services on a chip from its deal: { i, id, arg }. Each is good once.
function service(room, role, msg) {
  if (room.phase !== 'shop' || !msg) return false;
  const offer = room.shop.services[msg.i];
  if (!offer || offer.used) return false;
  const sv = Cat.SERVICE_BY_ID[offer.id];
  if (sv && sv.id === 'morph') return morph(room, role, offer, sv, msg.changes);
  const ch = room.chips[msg.id];
  if (!sv || !ch || !room.bag.includes(ch.id) || !(offer.deal || []).includes(ch.id) || !canPay(room, sv.cost)) return false;
  switch (sv.id) {
    case 'remove':
      if (room.bag.length <= minBag(room)) return false;
      room.bag = room.bag.filter((x) => x !== ch.id);
      break;
    // (a copy doesn't keep Starting: no stacking up guaranteed wilds in the opening hand)
    case 'duplicate': room.bag.push(newChip(room, { n: ch.n, c: ch.c, wild: ch.wild, enh: ch.enh === 'starting' ? null : ch.enh, action: ch.action, plus: ch.plus || 0 }).id); break;
    case 'enhance':
      if (!enhFor(offer, ch).includes(msg.arg)) return false;
      if (!Cat.enhFits(msg.arg, ch)) return false; // action chips: Starting or an action one; the rest: not those
      ch.enh = msg.arg;
      break;
    default: return false;
  }
  pay(room, sv.cost);
  room.spike++;
  offer.used = true;
  ev(room, 'service', { role, kind: sv.id, chip: { ...ch }, enh: sv.id === 'enhance' ? msg.arg : null });
  return true;
}

// Morph: changes { chipId: 1 | -1 } for chips in its deal (at least one), all at once.
function morph(room, role, offer, sv, changes) {
  if (!changes || typeof changes !== 'object' || !canPay(room, sv.cost)) return false;
  const list = Object.entries(changes).map(([id, dir]) => [Number(id), dir]);
  if (!list.length || list.some(([id, dir]) => (dir !== 1 && dir !== -1) || !offer.deal.includes(id) || !room.bag.includes(id))) return false;
  const chips = list.map(([id, dir]) => {
    const ch = room.chips[id], now = Cat.morphed(ch, dir);
    for (const k of Object.keys(ch)) delete ch[k]; // (in place: the chip stays the same object)
    Object.assign(ch, now);
    return { ...ch };
  });
  pay(room, sv.cost);
  room.spike++;
  offer.used = true;
  ev(room, 'service', { role, kind: 'morph', chip: chips[0], chips });
  return true;
}

function reroll(room, role) {
  if (room.phase !== 'shop' || room.shop.noReroll) return false; // (Creative's first shop: just the Level Ups)
  const cost = Cat.REROLL.cost + room.shop.rerolls;
  if (!canPay(room, cost)) return false;
  pay(room, cost);
  room.shop.rerolls++;
  room.shop.power = room.shop.starter ? [] : offerPower(room, 2); // (the starter pack stays)
  room.shop.flags = flagsFor(room, room.shop.power);
  room.shop.services = offerServices(room);
  // fresh packs too (one opened but not yet picked from is kept)
  room.shop.packs = room.shop.packs.length ? offerPacks(room).map((p, i) => (room.shop.packs[i] && room.shop.packs[i].options && !room.shop.packs[i].taken ? room.shop.packs[i] : p)) : [];
  return true;
}

// The growing power strings (for the run or the combat) that grew this combat: what they're
// worth now and how much they grew: [{ id, x, by } | { id, chips, by }]
function grewThisCombat(room) {
  const c = room.combat;
  const prog = { counts: room.counts, at: room.powerAt, combatCounts: c.counts };
  return room.rack.map((id) => {
    const e = Chips.EFFECTS[id], v = Chips.powerValue(id, prog);
    if (!e || !v || !v.grows) return null;
    const n = e.types.reduce((a, t) => a + (c.counts[t] || 0), 0);
    if (!n) return null;
    if (v.x !== undefined) return { id, x: v.x, by: Math.round((e.x || e.cx) * n * 100) / 100 };
    return { id, chips: v.chips, by: (e.grow || e.cgrow) * n };
  }).filter(Boolean);
}

// Ready for the next combat; it starts when everyone here is ready.
function next(room, role) {
  if (room.phase !== 'shop' || !room.roles.includes(role)) return false;
  room.shop.ready[role] = true;
  if (present(room).every((r) => room.shop.ready[r] || room.players[r].bot)) { // the AI's always ready
    room.blind++;
    if (room.blind > 2) { room.blind = 0; room.ante++; }
    // endless: each new ante rolls its boss from either pool (normal or final)
    while (room.bosses.length <= room.ante) room.bosses.push(Cat.BOSSES[Math.floor(room.rand() * Cat.BOSSES.length)].id);
    startCombat(room);
  }
  return true;
}

// After the final boss: keep going (endless), with the targets growing exponentially.
function goEndless(room, role) {
  if (room.phase !== 'over' || room.result !== 'victory' || !room.roles.includes(role)) return false;
  room.endless = true;
  room.result = null;
  ev(room, 'endless', { role });
  openShop(room);
  return true;
}

// ── Players ──

// token: the tab's own id, so a player coming back (a dropped connection) gets their seat
// back, even before the server has noticed the old connection is gone.
function join(room, socketId, token = null) {
  for (const r of room.roles) if (room.players[r].socketId === socketId) return r;
  const mine = token && room.roles.find((r) => room.players[r].token === token);
  if (mine) { room.players[mine].socketId = socketId; return mine; }
  const free = room.roles.find((r) => !room.players[r].socketId);
  if (!free) return null;
  room.players[free].socketId = socketId;
  room.players[free].token = token;
  if (room.players[free].bot) { room.players[free].bot = false; ev(room, 'ai', { on: false, role: free, why: 'joined' }); } // a player takes over from the AI
  return free;
}

// Turn the AI partner on or off for your partner's seat (co-op, and only while it's empty).
function setBot(room, role, on) {
  if (room.mode !== 'coop' || !room.roles.includes(role) || !room.players[role].socketId) return false;
  const other = room.roles.find((r) => r !== role);
  const p = room.players[other];
  if (on) {
    if (p.socketId || p.bot) return false; // someone's in that seat
    p.bot = true;
  } else {
    if (!p.bot) return false;
    p.bot = false;
    const c = room.combat;
    if (room.phase === 'combat') {
      while (c.putBack === other) putBack(room, other, c.hands[other][c.hands[other].length - 1]);
      if (c.turn === other) c.turn = role;
    }
  }
  ev(room, 'ai', { on, role: other });
  return true;
}
// The AI has something to do: its turn, or a chip to put back.
function botDue(room) {
  const c = room.combat;
  if (room.phase !== 'combat' || !c || c.scout || c.explode) return null;
  const r = c.putBack || c.turn;
  return room.players[r] && room.players[r].bot ? r : null;
}
// One move by the AI: put a chip back, or play / draw.
function botAct(room) {
  const r = botDue(room);
  if (!r) return false;
  const c = room.combat;
  // the AI's moves aren't undone on their own (it would only play them again): one with no
  // draw leaves the undo as it was, so Undo takes back your move and the AI's reply together
  const keep = room.undo;
  const pile = c.pile.slice();
  let ok;
  if (c.putBack === r) ok = putBack(room, r, Bot.putBackChoice(c.hands[r], room.chips, rules(room)));
  else {
    const move = Bot.plan(c.board, c.hands[r], room.chips, rules(room));
    ok = (move && endTurn(room, r, move.board)) || draw(room, r);
  }
  room.undo = room.phase === 'combat' && room.combat === c && samePile(pile, c.pile) ? keep : null;
  return ok;
}

// ---- Undo: the last move, if it drew nothing (anyone at the table can take it back) ----
// What a move can change: everything but who's connected, the events, the dice and the undo.
const NOT_SAVED = new Set(['players', 'events', 'rand', 'undo', 'watching']);
function saveState(room) {
  const s = {};
  for (const k of Object.keys(room)) if (!NOT_SAVED.has(k)) s[k] = room[k];
  return { state: structuredClone(s), rng: room.rand.save() };
}
const samePile = (a, b) => a.length === b.length && a.every((id, i) => id === b[i]);
// Run a combat move (End turn, Pass, an action chip…); if it worked, didn't touch the bag
// (no draw, no refill, no Refresh/Scout/Recycle) and the combat's still on, it can be undone.
function record(room, role, fn) {
  const before = room.phase === 'combat' && room.combat ? saveState(room) : null;
  const ok = fn();
  if (!ok) return ok;
  const c = room.combat;
  room.undo = before && room.phase === 'combat' && room.combatNo === before.state.combatNo && samePile(before.state.combat.pile, c.pile)
    ? { role, ...before } : null;
  return ok;
}
// Any other move that changes the game: no undoing past it.
function clearing(room, fn) {
  const ok = fn();
  if (ok) room.undo = null;
  return ok;
}
function undo(room, role) {
  const u = room.undo;
  if (!u || !room.roles.includes(role) || room.phase !== 'combat' || room.combatNo !== u.state.combatNo) return false;
  for (const k of Object.keys(u.state)) room[k] = u.state[k];
  room.rand.load(u.rng);
  room.undo = null;
  ev(room, 'undone', { role, by: u.role });
  return true;
}
function leave(room, socketId) {
  for (const r of room.roles) {
    if (room.players[r].socketId !== socketId) continue;
    room.players[r].socketId = null;
    // gone while owing a put-back: the chips they just drew go back for them
    const c = room.combat;
    while (room.phase === 'combat' && c.putBack === r) putBack(room, r, c.hands[r][c.hands[r].length - 1]);
  }
  // it was their turn and their partner is still here: hand it over
  if (room.phase === 'combat' && !seated(room, room.combat.turn)) {
    const here = present(room);
    if (here.length) room.combat.turn = here[0];
  }
}
const isEmpty = (room) => room.roles.every((r) => !room.players[r].socketId); // the AI alone doesn't keep a room

function takeEvents(room) {
  const e = room.events;
  room.events = [];
  return e;
}

// What one player sees: their own hand, their partner's when they choose to look (never
// Hands), never the order of the bag (except the top 3 with Peek).
function snapshot(room, role) {
  const chip = (id) => ({ ...room.chips[id] });
  const c = room.combat;
  const out = {
    v: PROTOCOL, mode: room.mode, roles: room.roles, me: role, present: present(room), bots: room.roles.filter((r) => room.players[r].bot),
    phase: room.phase, result: room.result, ante: room.ante, blind: room.blind, antes: Cat.TARGETS.length, endless: !!room.endless,
    canUndo: !!(room.undo && room.roles.includes(role) && room.phase === 'combat'), bosses: room.bosses, boss: bossActive(room), seen: room.seen.slice(), coins: room.coins, rack: room.rack.slice(), bagSize: room.bag.length, bagType: room.bagType, diff: room.diff, rackSlots: rackSlots(room),
    permanent: room.permanent.slice(), glass: { ...room.glass }, spike: room.spike, minBag: minBag(room),
    levels: { ...room.levels }, counts: { ...room.counts }, scored: { ...room.scored }, powerAt: { ...room.powerAt }, trophies: has(room, 'trophycase') ? trophies(room) : 0, catches: has(room, 'bigcatch') ? catches(room) : 0,
    last: room.phase !== 'combat' ? room.lastCombat || null : null,
    bag: room.bag.map(chip), // the full bag (every chip the team owns, in play or not)
  };
  if (c) {
    const partner = room.roles.find((r) => r !== role);
    // tap the Partner line to see their hand (or hide it again)
    const seePartner = partner && room.watching[role];
    out.combat = {
      target: c.target, score: c.score, momentum: c.momentum, drawsLeft: c.drawsLeft, drawsMax: c.drawsMax, turn: c.turn, turnNo: c.turnNo,
      passesLeft: c.passesLeft, freePass: has(room, 'generous') && c.freePassTurn !== c.turnNo, pileCount: c.pile.length,
      board: c.board.map((m) => m.map(chip)),
      hand: role && c.hands[role] ? c.hands[role].map(chip) : [],
      shown: !!(role && room.watching[role]),
      partner: partner ? { role: partner, count: c.hands[partner].length, hand: seePartner ? c.hands[partner].map(chip) : null } : null,
      peek: has(room, 'peek') ? c.pile.slice(0, 3).map(chip) : null,
      // what's left in the bag (sorted, never in order): for Tutor, and to plan with
      left: c.pile.map(chip).sort((a, b) => (a.action ? 1 : 0) - (b.action ? 1 : 0) || (a.wild - b.wild) || String(a.c).localeCompare(String(b.c)) || (a.n - b.n)),
      scout: c.scout && c.scout.role === role ? c.scout.ids.map(chip) : null,
      explode: c.explode === role,
      putBack: c.putBack, maxHand: maxHand(room), counts: { ...c.counts },
      off: c.off || null, putBackN: c.putBackN || 0, sleeves: has(room, 'sleeves'), drawCost: bossActive(room) === 'miser' ? 2 : 1, canRecycle: has(room, 'recycler') && !c.recycled,
    };
  }
  if (room.shop) {
    out.shop = { ...JSON.parse(JSON.stringify(room.shop)), rerollCost: Cat.price(Cat.REROLL.cost + room.shop.rerolls) };
  }
  return out;
}

module.exports = {
  PROTOCOL, ROLES, HAND, MAX_HAND, minBag, MOMENTUM, createRoom, startCombat, join, leave, isEmpty, takeEvents, snapshot, rules,
  goEndless, addPower, rackSlots, record, clearing, undo, setBot, botDue, botAct, endTurn, draw, putBack, pass, recycle, showHand, useAction, scoutPick, explodePick, winCombat, buyPower, pickStarter, sell, openPack, pickPack, service, reroll, next,
};
