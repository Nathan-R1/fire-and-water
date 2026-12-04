// Hall layouts and the conveyor belt. Shared by server and client.
//
// A layout is 32 × 15 tiles of 40 px. Characters:
//   '#' wall     '.' floor     '_' the queue area behind the passengers (solid)
//   '> < ^ v'    belt, the arrow is the way it runs
//   '='          a walkway over the belt: bags run underneath, porters walk across
//   'C'          the chute (solid): bags drop onto the belt tile next to it
//   'B'          a trolley bay      'P' the front spot of a passenger lane
//   'S'          where a porter starts (floor)
//
// The belt is one closed loop. Bags have no physics: a bag is { d0, t0 } and its
// distance along the loop at world time t (seconds) is d0 + speed × (t − t0), so the
// client works out every bag's position for itself.

(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.BBBelt = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  const TILE = 40;
  const W = 32, H = 15;
  const ARROW = { '>': [1, 0], '<': [-1, 0], '^': [0, -1], 'v': [0, 1] };
  const SOLID = new Set(['#', '_', 'C', '>', '<', '^', 'v']); // 'P' is solid only with a passenger in it (see sim.js)

  function parse(def) {
    const rows = def.rows;
    if (rows.length !== H || rows.some((r) => r.length !== W)) throw new Error(`layout ${def.id}: must be ${W}×${H}`);
    const at = (x, y) => (x >= 0 && y >= 0 && x < W && y < H ? rows[y][x] : '#');
    const find = (ch) => { const out = []; rows.forEach((r, y) => { for (let x = 0; x < W; x++) if (r[x] === ch) out.push({ tx: x, ty: y }); }); return out; };
    const isBelt = (c) => c in ARROW || c === '=';

    // Trace the loop from the first arrow, carrying straight on over walkways.
    const beltTiles = [];
    rows.forEach((r, y) => { for (let x = 0; x < W; x++) if (isBelt(r[x])) beltTiles.push(`${x},${y}`); });
    let start = null;
    for (let y = 0; y < H && !start; y++) for (let x = 0; x < W && !start; x++) if (at(x, y) in ARROW) start = [x, y];
    if (!start) throw new Error(`layout ${def.id}: no belt`);
    const path = [];
    const index = new Map();
    let [x, y] = start, dir = ARROW[at(x, y)];
    for (let k = 0; k <= beltTiles.length; k++) {
      const key = `${x},${y}`;
      if (index.has(key)) break;
      index.set(key, path.length);
      path.push({ tx: x, ty: y, x: (x + 0.5) * TILE, y: (y + 0.5) * TILE, bridge: at(x, y) === '=' });
      if (at(x, y) in ARROW) dir = ARROW[at(x, y)];
      x += dir[0]; y += dir[1];
      if (!isBelt(at(x, y))) throw new Error(`layout ${def.id}: the belt runs off at (${x},${y})`);
    }
    if (`${x},${y}` !== `${start[0]},${start[1]}`) throw new Error(`layout ${def.id}: the belt isn't one closed loop`);
    if (path.length !== beltTiles.length) throw new Error(`layout ${def.id}: belt tiles off the loop`);

    const chutes = find('C');
    if (chutes.length !== 1) throw new Error(`layout ${def.id}: needs one chute`);
    const c = chutes[0];
    const next = [[0, 1], [0, -1], [1, 0], [-1, 0]].map(([dx, dy]) => index.get(`${c.tx + dx},${c.ty + dy}`)).find((i) => i !== undefined);
    if (next === undefined) throw new Error(`layout ${def.id}: the chute isn't next to the belt`);

    const lanes = find('P').sort((a, b) => a.tx - b.tx);
    return {
      id: def.id, name: def.name, tier: def.tier || 1, rows, w: W, h: H, at,
      path, index, len: path.length * TILE, entry: next * TILE,
      chute: c, bays: find('B'), lanes, starts: find('S'),
    };
  }

  const solidTile = (lvl, tx, ty) => SOLID.has(lvl.at(tx, ty));

  const mod = (a, n) => ((a % n) + n) % n;
  // A point d px along the loop (between tile centres).
  function pointAt(lvl, d) {
    d = mod(d, lvl.len);
    const i = Math.floor(d / TILE), k = d / TILE - i;
    const a = lvl.path[i], b = lvl.path[(i + 1) % lvl.path.length];
    return { x: a.x + (b.x - a.x) * k, y: a.y + (b.y - a.y) * k, bridge: k < 0.5 ? a.bridge : b.bridge };
  }
  // speed: tiles per second; t: world seconds; pauses: [[from, to]] world times when the
  // belt was stopped (Belt Brake), so a bag's position is still exact.
  function running(t0, t, pauses) {
    let run = t - t0;
    for (const [a, b] of pauses || []) run -= Math.max(0, Math.min(b, t) - Math.max(a, t0));
    return run;
  }
  const bagD = (bag, t, speed, pauses) => bag.d0 + speed * TILE * running(bag.t0, t, pauses);
  const bagAt = (lvl, bag, t, speed, pauses) => pointAt(lvl, bagD(bag, t, speed, pauses));
  // How far (px) a bag has travelled since it went on the belt.
  const travelled = (bag, t, speed, pauses) => speed * TILE * running(bag.t0, t, pauses);
  // Is anything within `gap` px of distance d along the loop?
  function clearAt(lvl, bags, d, t, speed, gap = TILE, pauses) {
    return !bags.some((b) => {
      const dd = Math.abs(mod(bagD(b, t, speed, pauses) - d + lvl.len / 2, lvl.len) - lvl.len / 2);
      return dd < gap;
    });
  }
  // The loop distance of the belt tile centre nearest (x, y), and how far away it is.
  function nearestD(lvl, x, y) {
    let best = null;
    lvl.path.forEach((p, i) => {
      const dist = Math.hypot(p.x - x, p.y - y);
      if (!best || dist < best.dist) best = { d: i * TILE, dist };
    });
    return best;
  }

  return { TILE, W, H, ARROW, running, parse, solidTile, pointAt, bagD, bagAt, travelled, clearAt, nearestD, mod };
});
