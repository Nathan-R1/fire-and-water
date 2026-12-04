// Runs a game's own server (its index.js mount) inside the page for the browser-only build,
// and hands its client a socket to it in place of socket.io's io(). One room, one player.
const { createLocalServer } = require('../lib/local/io');

function runLocally(game, mount, { dev = true } = {}) {
  const server = createLocalServer();
  const app = { use() {}, get() {}, post() {} }; // static files: the site already is them
  const codes = { claim: () => true, gameOf: () => game, release() {}, reserve: () => 'LOCAL' };
  mount(app, server.io, { dev, codes, emptyRoomMs: 60 * 1000 });
  self.io = (name) => server.connect(name);
  self.LOCAL_PLAY = true; // the client hides what needs a server (the room link)
}

module.exports = { runLocally };
