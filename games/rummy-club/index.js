// Rummy Club: mounted by the app's server.js at /rummy/, with its own socket.io namespace
// (/rummy). Turn-based, so there's no game loop: after every action each player is sent
// their own view (their hand only). The rooms and the messages live in server/host.js
// (shared with the browser-only build); this file is the socket.io side.

const path = require('path');
const express = require('express');
const { createHost, GAME } = require('./server/host');

const KEEP_EMPTY_MS = 30 * 60 * 1000;

function mount(app, io, { dev = false, codes, emptyRoomMs = 60 * 1000 } = {}) {
  // no-cache: browsers check back every load (a cheap 304 when nothing changed), so a phone
  // never keeps playing with an old copy of the rules after an update
  const fresh = { setHeaders: (res) => res.set('Cache-Control', 'no-cache') };
  app.use(`/${GAME}`, express.static(path.join(__dirname, 'public'), fresh));
  app.use(`/${GAME}/shared`, express.static(path.join(__dirname, 'shared'), fresh));
  const host = createHost({
    dev,
    // turn-based, so an empty room (phones locked, apps switched) waits a long while for you
    // to come back to your seat; the app's default is for real-time games
    keepEmptyMs: Math.max(emptyRoomMs, KEEP_EMPTY_MS),
    canCreate: (code) => codes.gameOf(code) === GAME, // only codes reserved for Rummy Club
    claim: (code) => codes.claim(code, GAME),
    release: (code) => codes.release(code, GAME),
  });
  io.of(`/${GAME}`).on('connection', (socket) => host.connect({
    id: socket.id,
    emit: (name, data) => socket.emit(name, data),
    on: (name, fn) => socket.on(name, fn),
    kick: (msg) => { socket.emit('error-msg', msg); socket.disconnect(true); },
  }));
  return { name: GAME, rooms: host.rooms, stop: host.stop };
}

module.exports = { mount, GAME };
