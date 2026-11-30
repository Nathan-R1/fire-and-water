// The run: 10 stages (4 shifts, a boss, 4 shifts, a boss) and how hard each one is.
// Bosses play as hard shifts for now; their own rules come later (spec milestone 6).

const STAGES = ['shift', 'shift', 'shift', 'shift', 'boss1', 'shift', 'shift', 'shift', 'shift', 'boss2'];
const LABELS = { boss1: 'Boss: Rush Hour', boss2: 'Boss: The Baggage Gremlin' };
const HEARTS = 5;

// Difficulty dials for stage i (0-based). Solo: fewer lanes, smaller quota, more patience.
//   speed: belt tiles/s   lanes: passenger lanes   maxBags: bags per passenger (1..)
//   looks: palette tier   tier: belt layout tier   quota: passengers to serve
//   bays: bays in use     delay: bay refill (s)    patience (s)   clock: shift length (s)
function dials(i, mode = 'coop') {
  const k = Math.min(i, 9);
  const t = [
    { speed: 1.0, lanes: 2, maxBags: 1, looks: 1, tier: 1, quota: 6, bays: 3, delay: 5, patience: 40, clock: 150 },
    { speed: 1.2, lanes: 3, maxBags: 2, looks: 2, tier: 1, quota: 7, bays: 3, delay: 5, patience: 36, clock: 160 },
    { speed: 1.4, lanes: 3, maxBags: 2, looks: 2, tier: 2, quota: 8, bays: 3, delay: 6, patience: 32, clock: 170 },
    { speed: 1.6, lanes: 4, maxBags: 2, looks: 2, tier: 2, quota: 10, bays: 3, delay: 7, patience: 28, clock: 180 },
    { speed: 1.8, lanes: 5, maxBags: 2, looks: 2, tier: 2, quota: 12, bays: 4, delay: 6, patience: 26, clock: 200 },
    { speed: 1.8, lanes: 4, maxBags: 3, looks: 3, tier: 2, quota: 10, bays: 3, delay: 7, patience: 26, clock: 190 },
    { speed: 2.0, lanes: 5, maxBags: 3, looks: 3, tier: 3, quota: 11, bays: 3, delay: 8, patience: 24, clock: 200 },
    { speed: 2.2, lanes: 5, maxBags: 3, looks: 3, tier: 3, quota: 12, bays: 2, delay: 9, patience: 22, clock: 210 },
    { speed: 2.4, lanes: 6, maxBags: 3, looks: 3, tier: 3, quota: 14, bays: 2, delay: 10, patience: 20, clock: 220 },
    { speed: 2.4, lanes: 6, maxBags: 3, looks: 3, tier: 3, quota: 16, bays: 3, delay: 9, patience: 20, clock: 240 },
  ][k];
  if (mode !== 'solo') return { ...t };
  return { ...t, lanes: Math.max(2, t.lanes - 1), quota: Math.max(4, Math.round(t.quota * 0.6)), patience: Math.round(t.patience * 1.3) };
}

module.exports = { STAGES, LABELS, HEARTS, dials };
