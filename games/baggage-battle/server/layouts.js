// The belt layouts: data/belts/*.json, in file order. Read from disk here; the browser-only
// build (tools/build-pages.js) swaps this module for one with the files bundled in.
const fs = require('fs');
const path = require('path');

const LAYOUT_DIR = path.join(__dirname, '..', 'data', 'belts');
const PATTERN = /\.json$/;

module.exports = fs.readdirSync(LAYOUT_DIR).filter((f) => PATTERN.test(f)).sort()
  .map((f) => JSON.parse(fs.readFileSync(path.join(LAYOUT_DIR, f), 'utf8')));
module.exports.DIR = LAYOUT_DIR;
module.exports.PATTERN = PATTERN;
