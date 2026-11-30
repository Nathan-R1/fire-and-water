// Bag looks: a colour, optionally with a pattern in a second colour, and matching a
// trolley's bags against a passenger's thought bubble. Shared by server and client.
//
// A look is a string key: 'red' (plain), or 'red.cross.grey' (red crosses on grey).

(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.BBLooks = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  const COLORS = {
    red: '#e5484d', blue: '#3e7bfa', green: '#30a46c', yellow: '#f5c518', purple: '#9b5de5', grey: '#8b8d98',
    white: '#eeeeee', black: '#222222',
  };
  // The colour-blind setting's letter for each colour.
  const LETTER = { red: 'R', blue: 'B', green: 'G', yellow: 'Y', purple: 'P', grey: 'Gy', white: 'W', black: 'K' };
  const PLAIN = ['red', 'blue', 'green', 'yellow', 'purple', 'grey'];
  const PATTERNS = ['stripes', 'checks', 'cross'];
  const PATTERN_NAME = { stripes: 'stripes', checks: 'checks', cross: '×' };

  const parse = (key) => {
    const [c, p, c2] = String(key).split('.');
    return p ? { c, p, c2 } : { c };
  };
  const name = (key) => {
    const l = parse(key);
    return l.p ? `${l.c} ${PATTERN_NAME[l.p]} ${l.c2}` : l.c;
  };

  // The looks in play for a shift: `colors` plain colours, then (tier 2+) patterns in
  // contrasting pairs, then (tier 3) look-alikes: the same two colours swapped.
  function palette(tier, rand) {
    const pick = (list, n) => {
      const a = list.slice();
      for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rand() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
      return a.slice(0, n);
    };
    const plain = pick(PLAIN, tier <= 1 ? 3 : 4);
    if (tier <= 1) return plain;
    const out = plain.slice();
    const pats = tier >= 3 ? PATTERNS : ['stripes', 'checks'];
    const n = tier >= 3 ? 4 : 2;
    for (let k = 0; k < n; k++) {
      const [c, c2] = pick(PLAIN, 2);
      const p = pats[Math.floor(rand() * pats.length)];
      out.push(`${c}.${p}.${c2}`);
      if (tier >= 3 && k < 2) out.push(`${c2}.${p}.${c}`); // look-alike
    }
    return [...new Set(out)];
  }

  // wants: [{ key, n }]. Exactly these bags, nothing extra?
  function matches(bags, wants) {
    const need = new Map();
    for (const w of wants) need.set(w.key, (need.get(w.key) || 0) + w.n);
    if (bags.length !== [...need.values()].reduce((a, b) => a + b, 0)) return false;
    for (const b of bags) {
      const left = need.get(b) || 0;
      if (!left) return false;
      need.set(b, left - 1);
    }
    return true;
  }

  return { COLORS, LETTER, PLAIN, PATTERNS, parse, name, palette, matches };
});
