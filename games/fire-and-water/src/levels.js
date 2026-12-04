// The campaign's levels: levels/NN-*.json, in file order. Read from disk here; the browser-only
// build (tools/build-pages.js) swaps this module for one with the files bundled in.
const fs = require('fs');
const path = require('path');

const LEVEL_DIR = path.join(__dirname, '..', 'levels');
const PATTERN = /^\d{2}-.*\.json$/;

module.exports = fs.readdirSync(LEVEL_DIR)
  .filter((f) => PATTERN.test(f))
  .sort()
  .map((f) => JSON.parse(fs.readFileSync(path.join(LEVEL_DIR, f), 'utf8')));
module.exports.DIR = LEVEL_DIR;
module.exports.PATTERN = PATTERN;
