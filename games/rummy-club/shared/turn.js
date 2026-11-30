// Is a turn legal? The board before and after (melds as arrays of chip ids), the hand of
// the player whose turn it is, and the rules. Shared: the client checks before sending
// End turn, the server checks before accepting it.
//
// A legal turn: no chip leaves the board (you can't take chips back into your hand), every
// new chip came from your hand, at least one did, and every meld is valid.

(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./chips'));
  else root.RCTurn = factory(root.RCChips);
})(typeof self !== 'undefined' ? self : this, function (Chips) {
  function validate({ before, hand, after, chips, rules }) {
    if (!Array.isArray(after) || after.some((m) => !Array.isArray(m))) return { ok: false, reason: 'Bad board' };
    const seen = new Set();
    for (const m of after) for (const id of m) {
      if (seen.has(id)) return { ok: false, reason: 'A chip is in two places' };
      if (!chips[id]) return { ok: false, reason: 'Unknown chip' };
      seen.add(id);
    }
    const was = new Set(before.flat());
    for (const id of was) if (!seen.has(id)) return { ok: false, reason: 'Chips can\'t go back from the board to a hand' };
    const handSet = new Set(hand);
    const played = [...seen].filter((id) => !was.has(id));
    for (const id of played) if (!handSet.has(id)) return { ok: false, reason: 'That chip isn\'t in your hand' };
    if (!played.length) return { ok: false, reason: 'Play at least one chip from your hand (or draw)' };
    for (const m of after) {
      const a = Chips.analyse(m.map((id) => chips[id]), rules);
      if (!a.ok) return { ok: false, reason: a.reason, meld: m };
    }
    return { ok: true, played, hand: hand.filter((id) => !seen.has(id)) };
  }
  return { validate };
});
