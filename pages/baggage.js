// Baggage Battle in the browser only (GitHub Pages): its own server code on the page, solo.
const { runLocally } = require('./local-game');
const { mount, GAME } = require('../games/baggage-battle');

runLocally(GAME, mount);
