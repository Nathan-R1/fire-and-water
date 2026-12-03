// Seeded RNG (mulberry32). Rummy Club's own copy: games don't share code.
function rng(seed) {
  let a = seed >>> 0;
  const next = () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  // where it's got to, and back there (Undo puts the dice back too: no rerolling by undoing)
  next.save = () => a;
  next.load = (v) => { a = v >>> 0; };
  return next;
}
module.exports = { rng };
