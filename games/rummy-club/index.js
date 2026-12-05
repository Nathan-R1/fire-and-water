// Rummy Club: mounted by the app's server.js at /rummy/, with its own socket.io namespace
// (/rummy). Turn-based, so there's no game loop: after every action each player is sent
// their own view (their hand only). Nothing here is shared with other games.

const path = require('path');
const express = require('express');
const game = require('./server/room');
const Cat = require('./shared/catalogue');

const GAME = 'rummy';
const MAX_ROOMS = 200;
const MAX_MSGS_PER_S = 30;
const ROOM_CODE_RE = /^[A-Z0-9]{4,8}$/;
const KEEP_EMPTY_MS = 30 * 60 * 1000;
const BOT_DELAY_MS = 1100; // the AI's moves, slow enough to follow

function mount(app, io, { dev = false, codes, emptyRoomMs = 60 * 1000 } = {}) {
  // no-cache: browsers check back every load (a cheap 304 when nothing changed), so a phone
  // never keeps playing with an old copy of the rules after an update
  const fresh = { setHeaders: (res) => res.set('Cache-Control', 'no-cache') };
  app.use(`/${GAME}`, express.static(path.join(__dirname, 'public'), fresh));
  app.use(`/${GAME}/shared`, express.static(path.join(__dirname, 'shared'), fresh));
  const nsp = io.of(`/${GAME}`);
  // turn-based, so an empty room (phones locked, apps switched) waits a long while for you
  // to come back to your seat; the app's default is for real-time games
  const keepEmptyMs = Math.max(emptyRoomMs, KEEP_EMPTY_MS);
  const rooms = new Map(); // code -> { state, sockets: Map(socketId -> role), emptyTimer }

  // Everyone in the room gets the events and their own view.
  function sync(entry) {
    const s = entry.state;
    const events = game.takeEvents(s);
    for (const [sid, role] of entry.sockets) {
      const sock = nsp.sockets.get(sid);
      if (!sock) continue;
      for (const e of events) sock.emit('event', e);
      sock.emit('state', game.snapshot(s, role));
    }
    scheduleBot(entry);
  }
  // The AI partner's next move, if it has one (only while someone's here to see it).
  function scheduleBot(entry) {
    if (entry.botTimer || !entry.sockets.size || !game.botDue(entry.state)) return;
    entry.botTimer = setTimeout(() => {
      entry.botTimer = null;
      try { if (game.botAct(entry.state)) sync(entry); } catch (e) { console.error(`[${GAME}] bot:`, e); }
    }, BOT_DELAY_MS);
  }

  nsp.on('connection', (socket) => {
    let entry = null, role = null;
    let msgs = 0, windowStart = Date.now();
    const allow = () => {
      const now = Date.now();
      if (now - windowStart > 1000) { windowStart = now; msgs = 0; }
      return ++msgs <= MAX_MSGS_PER_S;
    };
    // An action from a player: run it, then send everyone their view. Never throws out.
    const on = (name, fn) => socket.on(name, (...args) => {
      if (!entry || !allow()) return;
      try { fn(...args); sync(entry); } catch (e) { console.error(`[${GAME}] ${name}:`, e); }
    });

    socket.on('join', (msg) => {
      try {
        if (entry) return;
        if (!msg || msg.v !== game.PROTOCOL) return socket.emit('reload', 'A new version is out');
        const code = String(msg.code || '').toUpperCase();
        if (!ROOM_CODE_RE.test(code)) return socket.emit('error-msg', 'Invalid room code');
        let e = rooms.get(code);
        if (!e) {
          if (codes.gameOf(code) !== GAME) return socket.emit('error-msg', 'No game with that code');
          if (rooms.size >= MAX_ROOMS) return socket.emit('error-msg', 'The server is busy. Try again soon');
          codes.claim(code, GAME);
          e = { state: game.createRoom(code, { mode: msg.mode === 'solo' ? 'solo' : 'coop', bag: Cat.BAG_BY_ID[msg.bag] ? msg.bag : 'classic', diff: Number(msg.diff) | 0 }), sockets: new Map() };
          rooms.set(code, e);
        }
        entry = e;
        clearTimeout(entry.emptyTimer);
        const token = typeof msg.token === 'string' && /^[\w-]{8,64}$/.test(msg.token) ? msg.token : null;
        role = game.join(entry.state, socket.id, token);
        // back in your seat from a new connection: the old one (if it's still around) is done
        if (role) for (const [sid, r] of entry.sockets) {
          if (r !== role || sid === socket.id) continue;
          entry.sockets.delete(sid);
          const old = nsp.sockets.get(sid);
          if (old) { old.emit('error-msg', 'You\'re playing this game in another tab'); old.disconnect(true); }
        }
        entry.sockets.set(socket.id, role);
        socket.join(code);
        socket.emit('joined', { code, role, mode: entry.state.mode, dev, protocol: game.PROTOCOL });
        game.takeEvents(entry.state).length; // the opening events are covered by the state
        sync(entry);
      } catch (e) { console.error(`[${GAME}] join:`, e); }
    });

    const mine = (fn) => (...args) => { if (role) fn(...args); };
    // combat moves: undoable if they drew nothing (record); the rest end the undo (clearing)
    const rec = (fn) => () => game.record(entry.state, role, fn);
    const clr = (fn) => () => game.clearing(entry.state, fn);
    on('end-turn', mine((board) => rec(() => game.endTurn(entry.state, role, board))()));
    on('draw', mine(() => clr(() => game.draw(entry.state, role))()));
    on('put-back', mine((id) => clr(() => game.putBack(entry.state, role, id))()));
    on('pass', mine((id) => rec(() => game.pass(entry.state, role, id))()));
    on('recycle', mine((id) => clr(() => game.recycle(entry.state, role, id))()));
    on('undo', mine(() => game.undo(entry.state, role)));
    on('ai', mine((on) => game.setBot(entry.state, role, !!on)));
    on('show', mine(() => game.showHand(entry.state, role)));
    // (Growth draws chips, so like a draw it can't be undone)
    on('use', mine((m) => { const ch = m && entry.state.chips[m.id]; (ch && ch.enh === 'growth' ? clr : rec)(() => game.useAction(entry.state, role, m))(); }));
    on('scout-pick', mine((id) => clr(() => game.scoutPick(entry.state, role, id))()));
    on('explode', mine((id) => rec(() => game.explodePick(entry.state, role, id === null ? null : Number(id)))()));
    on('buy', mine((m) => (m && typeof m === 'object' ? game.buyPower(entry.state, role, m.i, m.type) : game.buyPower(entry.state, role, m))));
    on('sell', mine((id) => game.sell(entry.state, role, id)));
    on('starter', mine((k) => game.pickStarter(entry.state, role, Number(k))));
    on('open-pack', mine((i) => game.openPack(entry.state, role, i)));
    on('pick-pack', mine((m) => m && game.pickPack(entry.state, role, m.i, m.k)));
    on('service', mine((m) => game.service(entry.state, role, m)));
    on('reroll', mine(() => game.reroll(entry.state, role)));
    on('next', mine(() => game.next(entry.state, role)));
    on('endless', mine(() => game.goEndless(entry.state, role)));
    on('newrun', mine(() => {
      if (entry.state.phase !== 'over') return;
      const old = entry.state;
      entry.state = game.createRoom(old.code, { mode: old.mode, bag: old.bagType, diff: old.diff });
      for (const r of entry.state.roles) if (old.players[r]) Object.assign(entry.state.players[r], { socketId: old.players[r].socketId, token: old.players[r].token, bot: old.players[r].bot });
      entry.state.watching = { ...old.watching }; // a new run in the same lobby keeps your choices
    }));
    // In the shop: the offer you're looking at ('power0', 'pack1', 'svc0'… or null), for your
    // partner to see (view only).
    socket.on('shop-focus', (slot) => {
      if (!entry || !role || !allow() || entry.state.phase !== 'shop') return;
      if (slot !== null && !/^(power|pack|svc)[01]$/.test(String(slot))) return;
      socket.to(entry.state.code).emit('shop-focus', { role, slot });
    });
    // Your arrangement as you work on your turn, for your partner to watch (view only).
    socket.on('preview', (board) => {
      if (!entry || !role || !allow() || !Array.isArray(board)) return;
      const s = entry.state;
      if (s.phase !== 'combat' || s.combat.turn !== role) return;
      const ok = new Set([...s.combat.board.flat(), ...s.combat.hands[role]]);
      const melds = board.filter(Array.isArray).map((m) => m.filter((id) => ok.has(id)).map((id) => ({ ...s.chips[id] })));
      socket.to(s.code).emit('preview', { role, board: melds });
    });
    // Dev only: win the combat, coins, any power string.
    on('dev-win', mine(() => { if (dev && entry.state.phase === 'combat') game.winCombat(entry.state); }));
    on('dev-coins', mine(() => { if (dev) entry.state.coins += 50; }));
    on('dev-power', mine((id) => {
      const s = entry.state;
      if (dev && Cat.POWER_BY_ID[id] && !s.rack.includes(id)) { game.addPower(s, id); s.events.push({ type: 'bought', role, id }); }
    }));

    socket.on('disconnect', () => {
      try {
        if (!entry) return;
        game.leave(entry.state, socket.id);
        entry.sockets.delete(socket.id);
        sync(entry);
        if (game.isEmpty(entry.state)) {
          const e = entry, code = entry.state.code;
          clearTimeout(e.emptyTimer);
          e.emptyTimer = setTimeout(() => {
            if (rooms.get(code) !== e || e.sockets.size) return;
            clearTimeout(e.botTimer);
            rooms.delete(code);
            codes.release(code, GAME);
          }, keepEmptyMs);
        }
      } catch (e) { console.error(`[${GAME}] disconnect:`, e); }
    });
  });

  return { name: GAME, rooms, stop: () => { for (const e of rooms.values()) { clearTimeout(e.botTimer); clearTimeout(e.emptyTimer); } } };
}

module.exports = { mount, GAME };
