// Baggage Battle: mounted by the app's server.js at /baggage/, with its own socket.io
// namespace (/baggage) and game loop. Nothing here is shared with other games.

const path = require('path');
const express = require('express');
const game = require('./server/room');

const GAME = 'baggage';
const SNAPSHOT_STEPS = 2;  // a snapshot every 2 steps = 30 Hz
const MAX_ROOMS = 200;
const MAX_MSGS_PER_S = 240; // inputs are 60/s; anything far beyond that is dropped
const ROOM_CODE_RE = /^[A-Z0-9]{4,8}$/;

// opts: dev (DEV=1), codes (the app's room-code registry), emptyRoomMs.
function mount(app, io, { dev = false, codes, emptyRoomMs = 60 * 1000 } = {}) {
  app.use(`/${GAME}`, express.static(path.join(__dirname, 'public')));
  app.use(`/${GAME}/shared`, express.static(path.join(__dirname, 'shared')));
  const nsp = io.of(`/${GAME}`);
  const rooms = new Map(); // code -> { state, emptyTimer }

  // Run a handler, but never let one bad message take the server down.
  const safe = (fn) => (...args) => { try { fn(...args); } catch (e) { console.error(`[${GAME}]`, e); } };

  nsp.on('connection', (socket) => {
    let room = null;
    let role = null;
    let msgs = 0, msgWindow = Date.now();
    const allow = () => {
      const now = Date.now();
      if (now - msgWindow > 1000) { msgWindow = now; msgs = 0; }
      return ++msgs <= MAX_MSGS_PER_S;
    };

    // msg: { code, mode?, v } — mode only applies when the room is new. Rooms can only be
    // created for codes the app reserved for this game (hosting from the splash).
    socket.on('join', safe((msg) => {
      if (room) return;
      if (!msg || msg.v !== game.PROTOCOL) return socket.emit('reload', 'A new version is out');
      const code = String(msg.code || '').toUpperCase();
      if (!ROOM_CODE_RE.test(code)) return socket.emit('error-msg', 'Invalid room code');
      let entry = rooms.get(code);
      if (!entry) {
        if (codes.gameOf(code) !== GAME) return socket.emit('error-msg', 'No game with that code');
        if (rooms.size >= MAX_ROOMS) return socket.emit('error-msg', 'The server is busy. Try again soon');
        codes.claim(code, GAME);
        entry = { state: game.createRoom(code, { mode: msg.mode === 'solo' ? 'solo' : 'coop' }) };
        rooms.set(code, entry);
      }
      room = entry;
      clearTimeout(room.emptyTimer);
      role = game.join(room.state, socket.id);
      socket.join(code);
      const s = room.state;
      socket.emit('joined', { code, role, mode: s.mode, dev, protocol: game.PROTOCOL, layout: s.shift.def });
    }));

    // One message per client tick: { s, d, a }.
    socket.on('i', safe((msg) => {
      if (!room || !role || !allow()) return;
      game.queueInput(room.state, role, msg);
    }));

    socket.on('p', (cb) => { if (typeof cb === 'function') cb(); });

    // Drop screen picks, and which active item to have equipped.
    socket.on('pick', safe((msg) => { if (room && role) game.pick(room.state, role, msg); }));
    socket.on('equip', safe((uid) => { if (room && role) game.equip(room.state, role, uid); }));

    // Dev only: give yourself (or the team) any drop.
    socket.on('dev-give', safe((id) => {
      if (!dev || !room || !role) return;
      game.grant(room.state, String(id), role);
    }));

    // Dev only: debug mode, 100 extra hearts for the team.
    socket.on('dev-hp', safe(() => {
      if (!dev || !room || !role) return;
      room.state.hearts += 100;
      room.state.maxHearts += 100;
      room.state.events.push({ type: 'debug', text: '🛠 Debug mode: +100 ❤' });
    }));

    // After a run ends: a new one in the same room.
    socket.on('newrun', safe(() => {
      if (!room || !role || room.state.phase !== 'over') return;
      const old = room.state;
      const fresh = game.createRoom(old.code, { mode: old.mode });
      for (const r of fresh.roles) if (old.players[r]) fresh.players[r].socketId = old.players[r].socketId;
      room.state = fresh;
    }));

    socket.on('disconnect', safe(() => {
      if (!room) return;
      game.leave(room.state, socket.id);
      if (game.isEmpty(room.state)) {
        const entry = room, code = room.state.code;
        clearTimeout(entry.emptyTimer);
        entry.emptyTimer = setTimeout(() => {
          if (rooms.get(code) !== entry || nsp.adapter.rooms.get(code) != null) return;
          rooms.delete(code);
          codes.release(code, GAME);
        }, emptyRoomMs);
      }
    }));
  });

  // Fixed 60 Hz steps, a snapshot every 2nd step, events as soon as they happen. A room
  // that throws is closed on its own; the others carry on.
  const DT = 1 / 60;
  let last = performance.now(), acc = 0, sinceSnap = 0;
  const loop = setInterval(() => {
    const now = performance.now();
    acc += Math.min(now - last, 250) / 1000;
    last = now;
    const each = (fn) => {
      for (const [code, entry] of rooms) {
        try { fn(entry.state); } catch (e) {
          console.error(`[${GAME}] room ${code} failed, closing it:`, e);
          nsp.to(code).emit('error-msg', 'Something went wrong in this room. Start a new game from the menu.');
          rooms.delete(code);
          codes.release(code, GAME);
        }
      }
    };
    while (acc >= DT) { each(game.step); acc -= DT; sinceSnap++; }
    each((s) => {
      for (const e of game.takeEvents(s)) nsp.to(s.code).emit('event', e);
    });
    if (sinceSnap >= SNAPSHOT_STEPS) {
      sinceSnap = 0;
      each((s) => nsp.to(s.code).emit('state', game.snapshot(s)));
    }
  }, 1000 / 120);

  return { name: GAME, rooms, stop: () => clearInterval(loop) };
}

module.exports = { mount, GAME };
