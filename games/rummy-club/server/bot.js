// The AI partner: plays the other seat in co-op when it's empty and a player turns it on.
// Plain greedy play, no lookahead: lay the best new meld from its hand (again and again),
// then add chips onto melds already on the board where that's worth more; if it can't play
// anything, draw. It never uses action chips (they're left for you) and doesn't shop.

const Chips = require('../shared/chips');

// Every meld worth trying from these chips: sets/flushes by number, runs by colour, with
// the wilds filling gaps. Returns arrays of chip ids.
function candidates(ids, chips, rules) {
  const all = ids.map((id) => chips[id]).filter((c) => !c.action && !c.brick);
  const wilds = all.filter((c) => Chips.isWild(c, rules));
  const nat = all.filter((c) => !Chips.isWild(c, rules));
  const out = [];
  const withWilds = (base, need) => (need <= wilds.length ? [...base, ...wilds.slice(0, need)] : null);
  for (let n = 1; n <= 13; n++) {
    const same = nat.filter((c) => c.n === n);
    // a set: one of each colour (Glass fits anywhere)
    const byCol = new Map();
    for (const c of same) if (!byCol.has(c.c)) byCol.set(c.c, c);
    const set = [...byCol.values()].slice(0, 4);
    for (let k = Math.min(set.length, 4); k >= 1; k--) {
      for (let size = Math.max(3, k); size <= 4; size++) { const m = withWilds(set.slice(0, k), size - k); if (m) out.push(m); }
    }
    // a flush: one colour, 3–6 of the number
    for (const col of Chips.COLORS) {
      const one = same.filter((c) => c.c === col);
      for (let size = 3; size <= 6; size++) { const m = withWilds(one.slice(0, size), size - Math.min(one.length, size)); if (m && one.length) out.push(m); }
    }
  }
  // runs: a colour's numbers, any window of 3+ with the gaps filled by wilds
  for (const col of Chips.COLORS) {
    const mine = nat.filter((c) => c.c === col);
    for (let s = 1; s <= 13; s++) {
      const m = []; let need = 0;
      for (let n = s; n <= 13; n++) {
        const c = mine.find((x) => x.n === n);
        if (c) m.push(c); else need++;
        if (need > wilds.length) break;
        if (m.length + need >= rules.minRun && m.length) out.push([...m, ...wilds.slice(0, need)]);
      }
    }
  }
  return out.map((m) => m.map((c) => c.id));
}

const value = (ids, chips, rules) => {
  const a = Chips.analyse(ids.map((id) => chips[id]), rules);
  return a.ok ? a.value : -1;
};

// The bot's turn: { board } to End turn with, or null to draw.
function plan(board, hand, chips, rules) {
  const after = board.map((m) => m.slice());
  let left = hand.filter((id) => !chips[id].action);
  // 1. new melds, the most valuable first
  for (;;) {
    let best = null, bestV = 0;
    for (const m of candidates(left, chips, rules)) {
      const v = value(m, chips, rules);
      if (v > bestV) { best = m; bestV = v; }
    }
    if (!best) break;
    after.push(best);
    left = left.filter((id) => !best.includes(id));
  }
  // 2. add chips onto melds on the board, the biggest gain first
  for (;;) {
    let best = null;
    for (const id of left) for (let i = 0; i < after.length; i++) {
      const gain = value([...after[i], id], chips, rules) - value(after[i], chips, rules);
      if (value([...after[i], id], chips, rules) > 0 && gain > 0 && (!best || gain > best.gain)) best = { id, i, gain };
    }
    if (!best) break;
    after[best.i].push(best.id);
    left = left.filter((id) => id !== best.id);
  }
  return left.length < hand.filter((id) => !chips[id].action).length ? { board: after } : null;
}

// Hand full after a draw: put back the chip that helps least (action chips first, as the
// bot doesn't use them; never a wild).
function putBackChoice(hand, chips, rules) {
  const brick = hand.find((id) => chips[id].brick); // a dud: always the first to go
  if (brick) return brick;
  const action = hand.find((id) => chips[id].action);
  if (action) return action;
  const nat = hand.filter((id) => !Chips.isWild(chips[id], rules) && !chips[id].brick);
  if (!nat.length) return hand[hand.length - 1];
  const use = (id) => {
    const c = chips[id];
    return nat.filter((o) => o !== id && (chips[o].n === c.n || (chips[o].c === c.c && Math.abs(chips[o].n - c.n) <= 2))).length;
  };
  return nat.slice().sort((a, b) => use(a) - use(b) || chips[a].n - chips[b].n)[0];
}

module.exports = { plan, putBackChoice, candidates };
