// Layout checker: the belt is one closed loop with a chute next to it (BBBelt.parse
// throws otherwise), and from the porters' start you can walk (tile by tile) to every
// bay, to the front of every lane, and alongside the belt from both its inside and
// outside, so every bag can be reached.
//
// Usage: node games/baggage-battle/tools/beltcheck.js [layout.json ...]

const Belt = require('../shared/belt');

function check(def) {
  const errors = [];
  let lvl;
  try { lvl = Belt.parse(def); } catch (e) { return { errors: [e.message] }; }
  if (!lvl.starts.length) errors.push('no start (S)');
  if (lvl.bays.length < 2) errors.push('fewer than 2 bays');
  if (lvl.lanes.length < 2) errors.push('fewer than 2 lanes');
  const open = (x, y) => !Belt.solidTile(lvl, x, y);
  const seen = new Set();
  const queue = lvl.starts.map((s) => [s.tx, s.ty]);
  for (const [x, y] of queue) seen.add(`${x},${y}`);
  while (queue.length) {
    const [x, y] = queue.shift();
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = x + dx, ny = y + dy, k = `${nx},${ny}`;
      if (!seen.has(k) && open(nx, ny)) { seen.add(k); queue.push([nx, ny]); }
    }
  }
  const nextTo = (t) => [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dy]) => seen.has(`${t.tx + dx},${t.ty + dy}`));
  for (const b of lvl.bays) if (!seen.has(`${b.tx},${b.ty}`) && !nextTo(b)) errors.push(`bay (${b.tx},${b.ty}) unreachable`);
  for (const l of lvl.lanes) if (!seen.has(`${l.tx},${l.ty - 1}`)) errors.push(`lane (${l.tx},${l.ty}) unreachable from above`);
  const stranded = lvl.path.filter((p) => !p.bridge && !nextTo(p));
  if (stranded.length) errors.push(`${stranded.length} belt tiles nobody can stand next to`);
  return { errors, lvl };
}

module.exports = { check };

if (require.main === module) {
  const fs = require('fs');
  const path = require('path');
  const dir = path.join(__dirname, '..', 'data', 'belts');
  const files = process.argv.slice(2).length ? process.argv.slice(2) : fs.readdirSync(dir).filter((f) => f.endsWith('.json')).map((f) => path.join(dir, f));
  let bad = 0;
  for (const f of files) {
    const def = JSON.parse(fs.readFileSync(f, 'utf8'));
    const { errors } = check(def);
    if (errors.length) bad++;
    console.log(`${errors.length ? 'FAIL' : 'ok  '} ${path.basename(f)}  ${def.name} (tier ${def.tier})`);
    for (const e of errors) console.log(`       - ${e}`);
  }
  process.exitCode = bad ? 1 : 0;
}
