// socket.io, both ends, inside one page: the browser-only (GitHub Pages) builds run a game's
// own server code (its index.js mount) on the page, and its client talks to it through this.
// Only what the games use: namespaces, rooms, emit (with ack callbacks), to(room).emit,
// join, connection / disconnect. Messages are delivered a moment later, as over a network,
// so no handler runs inside another.
function createLocalServer() {
  const later = (fn) => setTimeout(fn, 0);
  const spaces = new Map();
  let nextId = 1;

  function of(name) {
    if (spaces.has(name)) return spaces.get(name);
    const nsp = {
      name, sockets: new Map(), handlers: {}, adapter: { rooms: new Map() },
      on(event, fn) { (nsp.handlers[event] = nsp.handlers[event] || []).push(fn); return nsp; },
      // everyone in the room (except: a socket id left out, for socket.to)
      to(room, except = null) {
        return { emit: (event, ...args) => { for (const id of nsp.adapter.rooms.get(room) || []) if (id !== except) { const s = nsp.sockets.get(id); if (s) s._deliver(event, args); } } };
      },
      emit(event, ...args) { for (const s of nsp.sockets.values()) s._deliver(event, args); },
    };
    spaces.set(name, nsp);
    return nsp;
  }

  // A client connecting to a namespace: returns its client-side socket.
  function connect(name) {
    const nsp = of(name);
    const id = `local-${nextId++}`;
    const clientHandlers = {}, serverHandlers = {};
    const rooms = new Set();
    let open = true;
    const server = {
      id, rooms,
      on(event, fn) { (serverHandlers[event] = serverHandlers[event] || []).push(fn); return server; },
      emit(event, ...args) { server._deliver(event, args); return server; },
      _deliver(event, args) { if (open) later(() => { for (const fn of clientHandlers[event] || []) fn(...args); }); },
      join(room) { rooms.add(room); if (!nsp.adapter.rooms.has(room)) nsp.adapter.rooms.set(room, new Set()); nsp.adapter.rooms.get(room).add(id); },
      leave(room) { rooms.delete(room); const r = nsp.adapter.rooms.get(room); if (r) { r.delete(id); if (!r.size) nsp.adapter.rooms.delete(room); } },
      to(room) { return nsp.to(room, id); },
      disconnect() { client.disconnect(); },
    };
    const client = {
      id, connected: false,
      on(event, fn) { (clientHandlers[event] = clientHandlers[event] || []).push(fn); return client; },
      emit(event, ...args) { if (open) later(() => { for (const fn of serverHandlers[event] || []) fn(...args); }); return client; },
      // socket.timeout(ms).emit(event, …, ack): the ack gets (err, …) as in socket.io (never late here)
      timeout() {
        return { emit: (event, ...args) => {
          const ack = typeof args[args.length - 1] === 'function' ? args.pop() : null;
          return client.emit(event, ...args, ...(ack ? [(...r) => ack(null, ...r)] : []));
        } };
      },
      disconnect() {
        if (!open) return;
        open = false; client.connected = false;
        for (const room of [...rooms]) server.leave(room);
        nsp.sockets.delete(id);
        later(() => { for (const fn of serverHandlers.disconnect || []) fn('client namespace disconnect'); });
      },
    };
    nsp.sockets.set(id, server);
    later(() => {
      for (const fn of nsp.handlers.connection || []) fn(server);
      client.connected = true;
      for (const fn of clientHandlers.connect || []) fn();
    });
    return client;
  }

  return { io: { of }, connect };
}

module.exports = { createLocalServer };
