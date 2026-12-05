// Chips and melds: is a group of chips a valid set, flush or run, how the wilds fill in,
// and what it's worth. Shared by server (authoritative) and client (showing valid melds).
//
// A chip: { id, n: 1..13 | null, c: 'r' | 'b' | 'y' | 'k' | null, wild: bool, enh: null | enhancement id,
//          action?: action chip id (played on its own, never in a meld), temp?: a Clone's copy }
// rules (from rulesFor): power strings and the boss bending the rules.

(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.RCChips = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  const COLORS = ['r', 'b', 'y', 'k'];
  const COLOR_NAME = { r: 'red', b: 'blue', y: 'yellow', k: 'black' };

  // The meld types (the score breakdown's rows, what Level Up raises).
  const TYPES = ['run3', 'run4', 'run5', 'set3', 'set4', 'flush', 'bigflush'];
  const TYPE_NAME = { run3: 'Runs of 3', run4: 'Runs of 4', run5: 'Runs of 5+', set3: 'Sets of 3', set4: 'Sets of 4', flush: 'Flushes (3–4)', bigflush: 'Big flushes (5–6)' };
  const RUNS = ['run3', 'run4', 'run5'], SETS = ['set3', 'set4'];
  const meldType = (kind, len) => (kind === 'run' ? (len >= 5 ? 'run5' : `run${len}`) : kind === 'set' ? `set${len}` : len >= 5 ? 'bigflush' : 'flush');
  const LEVEL = { chips: 20, mult: 1 }; // each Level Up of a meld type

  // What the scoring power strings do (names and text are in the catalogue):
  //   mult: +mult to these types · chips: +chips to these types
  //   grow: +chips, growing by `grow` each time one of these types is played (from when you got it)
  //   x: × the board, starting ×1 and growing by `x` each time one of these types is played
  //   cx / cgrow: like x / grow, but counting only this combat (back to the start each combat)
  const EFFECTS = {
    pogo: { types: ['run3'], cx: 0.2 }, escalator: { types: ['run4'], cx: 0.2 }, express: { types: ['run5'], cx: 0.5 },
    triad: { types: ['set3'], chips: 20, cgrow: 10 }, quartet: { types: ['set4'], chips: 20, cgrow: 10 },
    ripple: { types: ['flush'], chips: 20, cgrow: 10 }, deluge: { types: ['bigflush'], chips: 20, cgrow: 100 },
    shorthop: { types: ['run3'], mult: 5 }, threekind: { types: ['set3'], mult: 5 }, flushfund: { types: ['flush'], mult: 5 },
    hopscotch: { types: ['run3'], x: 0.1 }, staircase: { types: ['run4'], x: 0.1 }, marathon: { types: ['run5'], x: 0.1 },
    triplets: { types: ['set3'], x: 0.1 }, quads: { types: ['set4'], x: 0.1 },
    tidepool: { types: ['flush'], x: 0.2 }, tsunami: { types: ['bigflush'], x: 0.5 },
    tenner: { types: TYPES, chips: 10 }, runchips: { types: RUNS, chips: 20 }, setchips: { types: SETS, chips: 20 },
    runner: { types: RUNS, chips: 1, grow: 5 }, collector: { types: SETS, chips: 1, grow: 5 },
  };
  // The +mult power strings that depend on the table: +mult to every meld while their test
  // holds. t: { board: [[chip]], hand: [chip] (whoever's turn it is), freeSlot: bool }.
  // Each returns its +mult now (0: not on).
  const allChips = (t) => t.board.flat();
  const COND = {
    twoup: () => 2,
    packedhouse: (t) => (t.board.length >= 6 ? 5 : 0),
    quiettable: (t) => (t.board.length < 4 ? 5 : 0),
    roomtospare: (t) => (t.freeSlot ? 5 : 0),
    natural: (t) => (allChips(t).some((c) => c.wild) ? 0 : 5),
    // (bricks and action chips don't count against it; wilds do)
    blackhand: (t) => (t.hand.every((c) => c.brick || c.action || (c.c === 'k' && !c.wild)) ? 10 : 0),
    lightload: (t) => (t.hand.length < 5 ? 10 : 0),
    stockpile: (t) => 2 + 2 * Math.floor(allChips(t).length / 10),
    lonewolf: (t) => (t.board.length <= 2 ? 10 : 0),
    pennies: (t) => 2 * allChips(t).filter((c) => !c.wild && c.n === 1).length,
    heavypockets: (t) => (t.hand.reduce((a, c) => a + chipValue(c), 0) >= 30 ? 5 : 0),
  };
  // and the ones that give points (+chips) to every meld: t also has coins
  const COND_CHIPS = {
    moneytalks: (t) => Math.max(0, t.coins || 0),
  };

  // How many of a power string's types were played since you got it.
  // prog: { levels: {type: n}, counts: {type: played this run}, at: {powerId: counts when bought},
  //         combatCounts: {type: played this combat} }
  const round2 = (x) => Math.round(x * 100) / 100; // 1 + 0.1 × 3 is 1.3, not 1.30000004
  const playedSince = (id, prog) => EFFECTS[id].types.reduce((a, t) => a + ((prog.counts || {})[t] || 0), 0) - ((prog.at || {})[id] || 0);
  // A scoring power string's value now: { x } (× the board) or { chips, mult } (on its types);
  // grows: it changes as you play (combat: only within the combat).
  function powerValue(id, prog = {}) {
    const e = EFFECTS[id];
    if (!e) return null;
    const run = Math.max(0, playedSince(id, prog));
    const now = e.types.reduce((a, t) => a + ((prog.combatCounts || {})[t] || 0), 0);
    if (e.x) return { x: round2(1 + e.x * run), grows: true };
    if (e.cx) return { x: round2(1 + e.cx * now), grows: true, combat: true };
    if (e.grow) return { chips: e.chips + e.grow * run, mult: 0, grows: true };
    if (e.cgrow) return { chips: e.chips + e.cgrow * now, mult: 0, grows: true, combat: true };
    return { chips: e.chips || 0, mult: e.mult || 0 };
  }

  // The rules in force: the team's power strings (rack: [ids]), the boss (unless Dealer's
  // Error cancels it), and the run's progress (meld levels, what's been played).
  // table: { board, hand, freeSlot } for the +mult power strings that depend on it (COND).
  function rulesFor(rack = [], bossId = null, prog = {}, table = null) {
    const has = (id) => rack.includes(id);
    const boss = has('dealerserror') ? null : bossId;
    const addChips = {}, addMult = {};
    for (const t of TYPES) {
      const lv = (prog.levels || {})[t] || 0;
      addChips[t] = lv * LEVEL.chips; addMult[t] = lv * LEVEL.mult;
    }
    let boardX = 1;
    const xs = [];
    for (const id of rack) {
      const v = powerValue(id, prog);
      if (!v) continue;
      if (v.x !== undefined) { boardX *= v.x; xs.push({ id, x: v.x }); continue; }
      for (const t of EFFECTS[id].types) { addMult[t] += v.mult; addChips[t] += v.chips; }
    }
    // the table's +mult power strings: on every meld type
    const tbl = { board: [], hand: [], freeSlot: false, coins: 0, ...(table || {}) };
    const cond = rack.filter((id) => COND[id] || COND_CHIPS[id])
      .map((id) => (COND[id] ? { id, mult: COND[id](tbl), chips: 0 } : { id, mult: 0, chips: COND_CHIPS[id](tbl) }));
    for (const { mult, chips } of cond) for (const t of TYPES) { addMult[t] += mult; addChips[t] += chips; }
    boardX = Math.round(boardX * 10000) / 10000; // 1.3 × 1.3 is 1.69
    return {
      addChips, addMult, boardX, xs, cond, levels: { ...(prog.levels || {}) },
      lucky7: has('lucky7'), wrap: has('wraparound'), colorBlind: has('colorblind'),
      longArm: has('longarm'), highRoller: has('highroller'),
      rainbow: has('rainbow'), multiplier: has('multiplier'), crowd: has('crowd'),
      runX2: { r: has('redhot'), b: has('bluemoon'), y: has('yellowbelly'), k: has('blacktie') },
      minRun: boss === 'longway' ? 4 : 3,
      noSets: boss === 'splitter', purist: boss === 'purist',
      // The Grindstone: every meld type's mult and bonus points are halved
      halveBase: boss === 'grindstone',
      // the colour bosses: that colour's chips are worth 0 points
      zeroColour: { stopsign: 'r', coldshoulder: 'b', coward: 'y', blackout: 'k' }[boss] || null,
    };
  }

  const isWild = (ch, rules) => ch.wild || (rules.lucky7 && ch.n === 7);
  const anyColour = (ch) => ch.enh === 'glass' || ch.enh === 'plastic';
  // a wild is worth 1; a Lucky Seven 7 still 7; plus what Polisher has added to it
  // a chip's points (a colour boss makes its colour's worth 0: wilds have no colour)
  const chipValue = (ch, rules) => (rules && rules.zeroColour && !ch.wild && ch.c === rules.zeroColour ? 0 : (ch.brick ? 0 : ch.wild ? 1 : ch.n) + (ch.plus || 0));

  // Is this a valid set? Returns { ok, reason, display } (display: [{ chip, n, c }]).
  function asSet(chips, rules) {
    if (rules.noSets) return { ok: false, reason: 'No sets against The Splitter' };
    if (chips.length < 3 || chips.length > 4) return { ok: false, reason: 'A set is 3 or 4 chips' };
    const nat = chips.filter((c) => !isWild(c, rules));
    const n = nat.length ? nat[0].n : null;
    if (nat.some((c) => c.n !== n)) return { ok: false, reason: 'A set is one number' };
    const cols = nat.filter((c) => !anyColour(c)).map((c) => c.c);
    const dupes = cols.length - new Set(cols).size;
    if (dupes > (rules.colorBlind ? 1 : 0)) return { ok: false, reason: 'A set needs different colours' };
    const num = n || 13; // all wild: they stand for 13s
    return { ok: true, display: chips.map((c) => ({ chip: c, n: isWild(c, rules) ? num : c.n, c: c.wild ? null : c.c })), n: num };
  }

  // A flush: 3–6 of one number, all one colour (e.g. four blue 8s). Glass and wilds fit in.
  function asFlush(chips, rules) {
    if (chips.length < 3 || chips.length > 6) return { ok: false, reason: 'A flush is 3 to 6 chips' };
    const nat = chips.filter((c) => !isWild(c, rules));
    const n = nat.length ? nat[0].n : null;
    if (nat.some((c) => c.n !== n)) return { ok: false, reason: 'A flush is one number' };
    const cols = [...new Set(nat.filter((c) => !anyColour(c)).map((c) => c.c))];
    if (cols.length > 1) return { ok: false, reason: 'A flush is one colour' };
    const num = n || 13;
    return { ok: true, display: chips.map((c) => ({ chip: c, n: isWild(c, rules) ? num : c.n, c: cols[0] || null })), colour: cols[0] || null };
  }

  // Is this a valid run? Positions are found for the wilds; value doesn't depend on where.
  function asRun(chips, rules) {
    const len = chips.length;
    if (len < rules.minRun) return { ok: false, reason: `A run is ${rules.minRun} or more` };
    if (len > 13) return { ok: false, reason: 'A run is at most 13' };
    const nat = chips.filter((c) => !isWild(c, rules));
    const cols = [...new Set(nat.filter((c) => !anyColour(c)).map((c) => c.c))];
    if (cols.length > 1) return { ok: false, reason: 'A run is one colour' };
    const nums = nat.map((c) => c.n);
    if (new Set(nums).size !== nums.length) return { ok: false, reason: 'A run can\'t repeat a number' };
    // a start s with every natural inside [s, s + len - 1] (mod 13 with Wraparound)
    let start = null;
    for (let s = 1; s <= 13 && start === null; s++) {
      if (!rules.wrap && s + len - 1 > 13) break;
      if (nums.every((n) => (n - s + 13) % 13 < len)) start = s;
    }
    // Long Arm: the chips can span one more number, leaving one gap inside (4-5-7-8)
    let gap = null;
    if (start === null && rules.longArm && len + 1 <= 13) {
      for (let s = 1; s <= 13 && gap === null; s++) {
        if (!rules.wrap && s + len > 13) break;
        if (!nums.every((n) => (n - s + 13) % 13 <= len)) continue;
        const at = (i) => ((s - 1 + i) % 13) + 1;
        for (let i = 1; i < len && gap === null; i++) if (!nums.includes(at(i))) { start = s; gap = at(i); }
      }
    }
    if (start === null) return { ok: false, reason: 'A run is consecutive numbers' };
    const slots = Array.from({ length: len + (gap ? 1 : 0) }, (_, i) => ((start - 1 + i) % 13) + 1).filter((n) => n !== gap);
    const wilds = chips.filter((c) => isWild(c, rules));
    const display = slots.map((n) => {
      const at = nat.find((c) => c.n === n);
      return at ? { chip: at, n, c: at.c } : { chip: wilds.shift(), n, c: cols[0] || null };
    });
    return { ok: true, display, colour: cols[0] || null };
  }

  // What a meld is worth (sum of its chips × 5 for a set of 3, × 6 for a set of 4,
  // × length for a run), with enhancements and power strings.
  // A meld type's multiplier, steeper for harder melds: set of 3 × 5, of 4 × 10; flush × 12,
  // big flush (5–6) × 30; a run × 3, 6, 10, 15, 21… (the triangular numbers: length × (length − 1) ÷ 2,
  // by its chips, so a Long Arm run with a gap counts what's there).
  function baseMult(kind, len, rules) {
    if (kind === 'set') return len === 4 ? 10 : 5;
    if (kind === 'flush') return len >= 5 ? 30 : 12;
    return (len * (len - 1)) / 2;
  }
  // A meld type's mult and extra chips with levels and power strings (before its chips' own enhancements).
  const typeMult = (kind, len, rules) => baseMult(kind, len, rules) + ((rules.addMult || {})[meldType(kind, len)] || 0);
  const typeChips = (kind, len, rules) => (rules.addChips || {})[meldType(kind, len)] || 0;
  const chipSum = (chips, rules) => chips.reduce((a, c) => a + chipValue(c, rules), 0);

  function value(kind, chips, info, rules) {
    const len = chips.length;
    const count = (e) => chips.filter((c) => c.enh === e).length;
    // points × mult: Bonus +20 points, High Roller +10 points (a meld of only 11s, 12s and 13s,
    // wilds fitting in); Mult +5 mult, Glass ×2 mult (each), the colour and Rainbow power
    // strings ×2 mult. The Grindstone halves the type's mult and bonus points (not the chips' own)
    const half = rules.halveBase ? 0.5 : 1;
    const highRoller = rules.highRoller && chips.every((c) => isWild(c, rules) || c.n >= 11);
    const chipsTotal = chipSum(chips, rules) + typeChips(kind, len, rules) * half + 20 * count('bonus') + (highRoller ? 10 : 0);
    let mult = (typeMult(kind, len, rules) * half + 5 * count('mult')) * Math.pow(2, count('glass'));
    if (kind === 'run' && info.colour && rules.runX2[info.colour]) mult *= 2;
    if (kind === 'set' && rules.rainbow && len === 4 && new Set(chips.map((c) => c.c)).size === 4 && chips.every((c) => !isWild(c, rules))) mult *= 2;
    return Math.round(chipsTotal * mult);
  }

  // A meld: valid as a set or a run (the better one if both)? { ok, kind, value, display, reason }
  function analyse(chips, rules) {
    if (chips.some((c) => c.brick)) return { ok: false, reason: 'Bricks can\'t be played in a meld' };
    if (chips.some((c) => c.action)) return { ok: false, reason: 'Action chips are used on their own, not in melds' };
    if (rules.purist && chips.some((c) => c.wild)) return { ok: false, reason: 'Wilds can\'t be played against The Purist' };
    const set = asSet(chips, rules), run = asRun(chips, rules), flush = asFlush(chips, rules);
    const opts = [];
    if (set.ok) opts.push({ ok: true, kind: 'set', display: set.display, value: value('set', chips, set, rules) });
    if (flush.ok) opts.push({ ok: true, kind: 'flush', display: flush.display, value: value('flush', chips, flush, rules) });
    if (run.ok) opts.push({ ok: true, kind: 'run', display: run.display, value: value('run', chips, run, rules) });
    if (!opts.length) {
      const nat = chips.filter((c) => !isWild(c, rules));
      const oneNumber = nat.every((c) => c.n === (nat[0] && nat[0].n));
      return { ok: false, reason: chips.length < 3 ? 'A meld is at least 3 chips' : oneNumber ? (chips.length > 4 ? flush.reason : set.reason) : run.reason };
    }
    return opts.sort((a, b) => b.value - a.value)[0];
  }

  // Crowd: × 1 + 0.1 per meld on the board.
  const crowdX = (rules, melds) => (rules.crowd ? round2(1 + 0.1 * melds) : 1);
  // The board's score: every meld's value (× 1.25 with Multiplier, × the growing power strings). board: [[chip]]
  function scoreBoard(board, rules) {
    let total = 0;
    let melds = 0;
    for (const m of board) { const a = analyse(m, rules); if (a.ok) { total += a.value; melds++; } }
    return Math.round(total * (rules.multiplier ? 1.25 : 1) * (rules.boardX || 1) * crowdX(rules, melds));
  }

  // The starting bag: 1–13 in each colour, once, and 2 wilds (54 chips): small enough that
  // a chip you change turns up often.
  const brick = (id) => ({ id, n: null, c: null, wild: false, enh: null, brick: true });
  // Splattered: 54 chips, each one of the 53 kinds (52 numbers, a wild; no bricks) at random.
  function splatteredBag(nextId, rand) {
    const bag = [];
    for (let k = 0; k < 54; k++) {
      const i = Math.floor(rand() * 53);
      if (i < 52) bag.push({ id: nextId(), n: (i % 13) + 1, c: COLORS[Math.floor(i / 13)], wild: false, enh: null });
      else bag.push({ id: nextId(), n: null, c: null, wild: true, enh: null });
    }
    return bag;
  }
  // type: the starting bag picked when hosting (see the catalogue's BAGS); Gilded's
  // enhancements are added by the room (it has the random numbers).
  function startingBag(nextId, type = 'classic') {
    const shape = {
      classic: { copies: 1, colours: COLORS, from: 1, wilds: 2 },
      gilded: { copies: 1, colours: COLORS, from: 1, wilds: 2 },
      big: { copies: 2, colours: COLORS, from: 1, wilds: 2 },
      wild: { copies: 1, colours: COLORS, from: 1, wilds: 6 },
      black: { copies: 2, colours: ['k', 'b'], from: 1, wilds: 0, bricks: 2 },
      creative: { copies: 1, colours: COLORS, from: 1, wilds: 2, bricks: 2 },
      gold: { copies: 1, colours: COLORS, from: 1, wilds: 2 },
      powerhouse: { copies: 1, colours: COLORS, from: 1, wilds: 2 },
      court: { copies: 2, colours: COLORS, from: 7, wilds: 2 },
    }[type] || { copies: 1, colours: COLORS, from: 1, wilds: 2 };
    const bag = [];
    for (let k = 0; k < shape.copies; k++) for (const c of shape.colours) for (let n = shape.from; n <= 13; n++) bag.push({ id: nextId(), n, c, wild: false, enh: null });
    for (let k = 0; k < shape.wilds; k++) bag.push({ id: nextId(), n: null, c: null, wild: true, enh: null });
    for (let k = 0; k < (shape.bricks || 0); k++) bag.push(brick(nextId()));
    return bag;
  }

  return { COLORS, COLOR_NAME, COND, COND_CHIPS, powerValue, crowdX, TYPES, TYPE_NAME, RUNS, SETS, LEVEL, EFFECTS, meldType, playedSince, typeMult, typeChips, rulesFor, isWild, chipValue, chipSum, baseMult, analyse, scoreBoard, startingBag, splatteredBag, brick };
});
