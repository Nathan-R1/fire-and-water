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

  // The rules in force: the team's power strings (rack: [ids]) and the boss (unless
  // Dealer's Error cancels it).
  function rulesFor(rack = [], bossId = null) {
    const has = (id) => rack.includes(id);
    const boss = has('dealerserror') ? null : bossId;
    return {
      lucky7: has('lucky7'), wrap: has('wraparound'), colorBlind: has('colorblind'),
      longArm: has('longarm'), bigHands: has('bighands'), highRoller: has('highroller'),
      rainbow: has('rainbow'), multiplier: has('multiplier'),
      runX2: { r: has('redhot'), b: has('bluemoon'), y: has('yellowbelly'), k: has('blacktie') },
      minRun: boss === 'longway' ? 4 : 3,
      noSets: boss === 'splitter', purist: boss === 'purist', cap: boss === 'leveller' ? 100 : Infinity,
    };
  }

  const isWild = (ch, rules) => ch.wild || (rules.lucky7 && ch.n === 7);
  const anyColour = (ch) => ch.enh === 'glass' || ch.enh === 'plastic';
  const chipValue = (ch) => (ch.wild ? 1 : ch.n); // a wild is worth 1; a Lucky Seven 7 still 7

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
    if (rules.noSets) return { ok: false, reason: 'No sets against The Splitter' };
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
    if (start === null) return { ok: false, reason: 'A run is consecutive numbers' };
    const slots = Array.from({ length: len }, (_, i) => ((start - 1 + i) % 13) + 1);
    const wilds = chips.filter((c) => isWild(c, rules));
    const display = slots.map((n) => {
      const at = nat.find((c) => c.n === n);
      return at ? { chip: at, n, c: at.c } : { chip: wilds.shift(), n, c: cols[0] || null };
    });
    return { ok: true, display, colour: cols[0] || null };
  }

  // What a meld is worth (sum of its chips × 4 for a set of 3, × 6 for a set of 4,
  // × length for a run), with enhancements and power strings.
  // A meld type's multiplier: set of 3 × 4, of 4 × 6 (× 8 with Big Hands), flush × 8,
  // big flush (5–6) × 20, run × its length (× length + 2 from 5 up with Long Arm).
  function baseMult(kind, len, rules) {
    if (kind === 'set') return len === 4 ? (rules.bigHands ? 8 : 6) : 4;
    if (kind === 'flush') return len >= 5 ? 20 : 8;
    return rules.longArm && len >= 5 ? len + 2 : len;
  }
  const chipSum = (chips) => chips.reduce((a, c) => a + chipValue(c), 0);

  function value(kind, chips, info, rules) {
    const len = chips.length;
    const count = (e) => chips.filter((c) => c.enh === e).length;
    // chips × mult: Bonus +20 chips, Mult +5 mult, Glass ×2 mult (each)
    let v = (chipSum(chips) + 20 * count('bonus')) * (baseMult(kind, len, rules) + 5 * count('mult')) * Math.pow(2, count('glass'));
    if (kind === 'run' && info.colour && rules.runX2[info.colour]) v *= 2;
    if (kind === 'set' && rules.rainbow && len === 4 && new Set(chips.map((c) => c.c)).size === 4 && chips.every((c) => !isWild(c, rules))) v *= 2;
    if (rules.highRoller && chips.every((c) => isWild(c, rules) || c.n >= 10)) v += 10;
    return Math.round(Math.min(v, rules.cap));
  }

  // A meld: valid as a set or a run (the better one if both)? { ok, kind, value, display, reason }
  function analyse(chips, rules) {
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

  // The board's score: every meld's value (× 1.25 with Multiplier). board: [[chip]]
  function scoreBoard(board, rules) {
    let total = 0;
    for (const m of board) { const a = analyse(m, rules); if (a.ok) total += a.value; }
    return Math.round(total * (rules.multiplier ? 1.25 : 1));
  }

  // The starting bag: 1–13 in each colour, once, and 2 wilds (54 chips): small enough that
  // a chip you change turns up often.
  function startingBag(nextId) {
    const bag = [];
    for (let k = 0; k < 1; k++) for (const c of COLORS) for (let n = 1; n <= 13; n++) bag.push({ id: nextId(), n, c, wild: false, enh: null });
    for (let k = 0; k < 2; k++) bag.push({ id: nextId(), n: null, c: null, wild: true, enh: null });
    return bag;
  }

  return { COLORS, COLOR_NAME, rulesFor, isWild, chipValue, chipSum, baseMult, analyse, scoreBoard, startingBag };
});
