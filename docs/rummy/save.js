// Rummy Club's saves in this browser (the GitHub Pages build): the run in progress, and each
// bag's best difficulty won. A difficulty is open on a bag once the one before it has been
// won on that bag (Sofa always is). The bags up to Wild are open from the start; from
// Splattered on, each opens once a run has been won (any difficulty) with the bag before it.
// Used by the in-browser host (local.js) and the Pages splash. Storage can be missing or full
// (private windows): then nothing is kept, and everything still works.
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.RCSave = factory();
})(typeof self !== 'undefined' ? self : this, () => {
  const RUN = 'rc-run', WINS = 'rc-wins';
  const store = () => { try { return self.localStorage; } catch { return null; } };
  const read = (key) => { try { const s = store(); return s ? JSON.parse(s.getItem(key) || 'null') : null; } catch { return null; } };
  const write = (key, v) => { try { const s = store(); if (s) s.setItem(key, JSON.stringify(v)); } catch { /* full or blocked: not kept */ } };
  const remove = (key) => { try { const s = store(); if (s) s.removeItem(key); } catch { /* nothing to do */ } };

  // ---- Wins: { bagId: the highest difficulty level won } ----
  const wins = () => read(WINS) || {};
  function recordWin(bag, diff) {
    const w = wins();
    if ((w[bag] ?? -1) >= diff) return;
    w[bag] = diff;
    write(WINS, w);
  }
  // the highest level open on this bag (levels: how many there are)
  const highestUnlocked = (bag, levels) => Math.min(levels - 1, (wins()[bag] ?? -1) + 1);
  const unlocked = (bag, diff, levels) => diff <= highestUnlocked(bag, levels);
  // bags: the bag ids in order (the catalogue's). Open: before Splattered, or the one before won.
  const FIRST_LOCKED_BAG = 'splattered';
  function bagUnlocked(bags, bag) {
    const i = bags.indexOf(bag), first = bags.indexOf(FIRST_LOCKED_BAG);
    if (i < 0) return false;
    if (first < 0 || i < first) return true;
    return wins()[bags[i - 1]] !== undefined;
  }

  // ---- The run in progress ----
  // The room is plain data except a Set (the chips played this combat) and the dice (saved
  // as where they've got to). Who's connected, the events and the undo aren't kept.
  const SKIP = new Set(['players', 'events', 'rand', 'undo']);
  const replacer = (k, v) => (v instanceof Set ? { __set: [...v] } : v);
  const reviver = (k, v) => (v && typeof v === 'object' && Array.isArray(v.__set) ? new Set(v.__set) : v);

  function saveRun(protocol, room) {
    const state = {};
    for (const k of Object.keys(room)) if (!SKIP.has(k)) state[k] = room[k];
    try {
      const s = store();
      if (s) s.setItem(RUN, JSON.stringify({ v: protocol, at: Date.now(), rng: room.rand.save(), state }, replacer));
    } catch { /* full or blocked: not kept */ }
  }
  // the saved run's room, rebuilt (null if there isn't one, or it's from an older version)
  function loadRun(game, code) {
    let saved = null;
    try { const s = store(); saved = s && JSON.parse(s.getItem(RUN) || 'null', reviver); } catch { saved = null; }
    if (!saved || saved.v !== game.PROTOCOL || !saved.state) return null;
    const room = game.createRoom(code, { mode: 'solo', bag: saved.state.bagType, diff: saved.state.diff });
    Object.assign(room, saved.state, { code });
    room.rand.load(saved.rng);
    room.events = [];
    for (const r of room.roles) room.players[r] = { socketId: null };
    return room;
  }
  // what the splash shows for "Continue": the bag, difficulty and where the run is
  function runSummary() {
    const s = read(RUN);
    if (!s || !s.state) return null;
    return { v: s.v, bag: s.state.bagType, diff: s.state.diff, ante: s.state.ante, blind: s.state.blind, phase: s.state.phase, at: s.at };
  }
  const clearRun = () => remove(RUN);

  return { recordWin, highestUnlocked, unlocked, bagUnlocked, wins, saveRun, loadRun, runSummary, clearRun };
});
