// The app: the splash (host or join, then pick a game), the room-code registry, and each
// game mounted under its own path with its own socket.io namespace. Games never import
// each other (see test/app.test.js).

const path = require('path');
const http = require('http');
const express = require('express');
const { Server } = require('socket.io');
const { createCodes } = require('./lib/codes');

const GAMES = {
  'fire-and-water': require('./games/fire-and-water'),
  baggage: require('./games/baggage-battle'),
  rummy: require('./games/rummy-club'),
};
const ROOM_CODE_RE = /^[A-Z0-9]{4,8}$/;

function createApp({ dev = process.env.DEV === '1', emptyRoomMs = Number(process.env.EMPTY_ROOM_MS) || 60 * 1000 } = {}) {
  const app = express();
  app.disable('x-powered-by');
  const server = http.createServer(app);
  const io = new Server(server, { maxHttpBufferSize: 16 * 1024 });
  const codes = createCodes();

  // Old links (/?room=CODE, from before the games had their own pages) go to the game
  // that has that code; an unknown code was a Fire & Water link.
  app.get('/', (req, res, next) => {
    const code = String(req.query.room || '').toUpperCase();
    if (!ROOM_CODE_RE.test(code)) return next();
    const game = codes.gameOf(code) || 'fire-and-water';
    const qs = new URLSearchParams(req.query).toString();
    res.redirect(`/${game}/?${qs}`);
  });
  app.use(express.static(path.join(__dirname, 'public')));

  // Which game a code belongs to (Join), and a fresh code for hosting a game.
  app.get('/api/room/:code', (req, res) => {
    const code = String(req.params.code).toUpperCase();
    res.json({ game: ROOM_CODE_RE.test(code) ? codes.gameOf(code) : null });
  });
  app.post('/api/room', express.json({ limit: '1kb' }), (req, res) => {
    const game = req.body && req.body.game;
    if (!GAMES[game]) return res.status(400).json({ error: 'unknown game' });
    res.json({ code: codes.reserve(game), game });
  });

  const mounted = Object.values(GAMES).map((g) => g.mount(app, io, { dev, codes, emptyRoomMs }));
  const fw = mounted.find((m) => m.name === 'fire-and-water');
  app.get('/healthz', (_req, res) => res.json({ ok: true, db: fw.db.enabled, levels: fw.levels }));

  const stop = () => { for (const m of mounted) m.stop(); io.close(); server.close(); };
  return { app, server, io, codes, stop };
}

module.exports = { createApp, GAMES };

if (require.main === module) {
  const PORT = process.env.PORT || 3000;
  createApp().server.listen(PORT, () => console.log(`listening on :${PORT}`));
}
