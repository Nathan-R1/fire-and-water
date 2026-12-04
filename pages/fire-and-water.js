// Fire & Water in the browser only (GitHub Pages): its own server code on the page. One
// player plays both characters (⇄ / Tab / Q to switch), campaign or challenge runs.
const { runLocally } = require('./local-game');
const { mount, GAME } = require('../games/fire-and-water');

runLocally(GAME, mount);
