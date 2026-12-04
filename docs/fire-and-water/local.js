(() => {
  var __getOwnPropNames = Object.getOwnPropertyNames;
  var __require = /* @__PURE__ */ ((x) => typeof require !== "undefined" ? require : typeof Proxy !== "undefined" ? new Proxy(x, {
    get: (a, b) => (typeof require !== "undefined" ? require : a)[b]
  }) : x)(function(x) {
    if (typeof require !== "undefined") return require.apply(this, arguments);
    throw Error('Dynamic require of "' + x + '" is not supported');
  });
  var __commonJS = (cb, mod) => function __require2() {
    try {
      return mod || (0, cb[__getOwnPropNames(cb)[0]])((mod = { exports: {} }).exports, mod), mod.exports;
    } catch (e) {
      throw mod = 0, e;
    }
  };

  // lib/local/io.js
  var require_io = __commonJS({
    "lib/local/io.js"(exports, module) {
      function createLocalServer() {
        const later = (fn) => setTimeout(fn, 0);
        const spaces = /* @__PURE__ */ new Map();
        let nextId = 1;
        function of(name) {
          if (spaces.has(name)) return spaces.get(name);
          const nsp = {
            name,
            sockets: /* @__PURE__ */ new Map(),
            handlers: {},
            adapter: { rooms: /* @__PURE__ */ new Map() },
            on(event, fn) {
              (nsp.handlers[event] = nsp.handlers[event] || []).push(fn);
              return nsp;
            },
            // everyone in the room (except: a socket id left out, for socket.to)
            to(room, except = null) {
              return { emit: (event, ...args) => {
                for (const id of nsp.adapter.rooms.get(room) || []) if (id !== except) {
                  const s = nsp.sockets.get(id);
                  if (s) s._deliver(event, args);
                }
              } };
            },
            emit(event, ...args) {
              for (const s of nsp.sockets.values()) s._deliver(event, args);
            }
          };
          spaces.set(name, nsp);
          return nsp;
        }
        function connect(name) {
          const nsp = of(name);
          const id = `local-${nextId++}`;
          const clientHandlers = {}, serverHandlers = {};
          const rooms = /* @__PURE__ */ new Set();
          let open = true;
          const server = {
            id,
            rooms,
            on(event, fn) {
              (serverHandlers[event] = serverHandlers[event] || []).push(fn);
              return server;
            },
            emit(event, ...args) {
              server._deliver(event, args);
              return server;
            },
            _deliver(event, args) {
              if (open) later(() => {
                for (const fn of clientHandlers[event] || []) fn(...args);
              });
            },
            join(room) {
              rooms.add(room);
              if (!nsp.adapter.rooms.has(room)) nsp.adapter.rooms.set(room, /* @__PURE__ */ new Set());
              nsp.adapter.rooms.get(room).add(id);
            },
            leave(room) {
              rooms.delete(room);
              const r = nsp.adapter.rooms.get(room);
              if (r) {
                r.delete(id);
                if (!r.size) nsp.adapter.rooms.delete(room);
              }
            },
            to(room) {
              return nsp.to(room, id);
            },
            disconnect() {
              client.disconnect();
            }
          };
          const client = {
            id,
            connected: false,
            on(event, fn) {
              (clientHandlers[event] = clientHandlers[event] || []).push(fn);
              return client;
            },
            emit(event, ...args) {
              if (open) later(() => {
                for (const fn of serverHandlers[event] || []) fn(...args);
              });
              return client;
            },
            // socket.timeout(ms).emit(event, …, ack): the ack gets (err, …) as in socket.io (never late here)
            timeout() {
              return { emit: (event, ...args) => {
                const ack = typeof args[args.length - 1] === "function" ? args.pop() : null;
                return client.emit(event, ...args, ...ack ? [(...r) => ack(null, ...r)] : []);
              } };
            },
            disconnect() {
              if (!open) return;
              open = false;
              client.connected = false;
              for (const room of [...rooms]) server.leave(room);
              nsp.sockets.delete(id);
              later(() => {
                for (const fn of serverHandlers.disconnect || []) fn("client namespace disconnect");
              });
            }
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
    }
  });

  // pages/local-game.js
  var require_local_game = __commonJS({
    "pages/local-game.js"(exports, module) {
      var { createLocalServer } = require_io();
      function runLocally(game, mount, { dev = true } = {}) {
        const server = createLocalServer();
        const app = { use() {
        }, get() {
        }, post() {
        } };
        const codes = { claim: () => true, gameOf: () => game, release() {
        }, reserve: () => "LOCAL" };
        mount(app, server.io, { dev, codes, emptyRoomMs: 60 * 1e3 });
        self.io = (name) => server.connect(name);
        self.LOCAL_PLAY = true;
      }
      module.exports = { runLocally };
    }
  });

  // lib/local/stubs/path.js
  var require_path = __commonJS({
    "lib/local/stubs/path.js"(exports, module) {
      var join = (...parts) => parts.filter(Boolean).join("/").replace(/\/+/g, "/");
      module.exports = { join, resolve: join, dirname: (p) => p.replace(/\/[^/]*$/, "") || "/", basename: (p) => p.replace(/^.*\//, ""), sep: "/" };
    }
  });

  // lib/local/stubs/express.js
  var require_express = __commonJS({
    "lib/local/stubs/express.js"(exports, module) {
      module.exports = { static: () => null };
    }
  });

  // games/fire-and-water/shared/physics.js
  var require_physics = __commonJS({
    "games/fire-and-water/shared/physics.js"(exports, module) {
      (function(root, factory) {
        if (typeof module === "object" && module.exports) module.exports = factory();
        else root.Physics = factory();
      })(typeof self !== "undefined" ? self : exports, function() {
        const TILE = 24;
        const DT = 1 / 60;
        const EPS = 1e-6;
        const CHAR = {
          width: 20,
          height: 30,
          maxSpeed: 180,
          groundAccel: 1800,
          airAccel: 1100,
          friction: 2e3,
          gravity: 1800,
          maxFall: 900,
          jumpVel: 560,
          // peak height = jumpVel² / 2g ≈ 87px ≈ 3.6 tiles
          coyote: 0.1,
          // seconds you can still jump after walking off a ledge
          jumpBuffer: 0.12,
          // seconds a jump press is remembered before landing
          pushSpeed: 100
          // walking speed while pushing a box
        };
        const FAN = { speed: 260, accel: 2600 };
        const FLY = { speed: 110, accel: 1500 };
        const DASH = { speed: 600, time: 0.16 };
        const LADDER = { speed: 300 };
        const BOX = { size: TILE };
        const PULLEY = { speed: 80, thickness: 12 };
        const T = { EMPTY: 0, SOLID: 1, LAVA: 2, WATER: 3, ACID: 4, FAN: 5 };
        const TILE_CHARS = { "#": T.SOLID, L: T.LAVA, "~": T.WATER, A: T.ACID, "^": T.FAN, T: T.SOLID, G: T.SOLID };
        const SWAY = { rise: TILE, period: 4 };
        const swayOffset = (t) => -SWAY.rise * (1 - Math.cos(2 * Math.PI * t / SWAY.period)) / 2;
        const SOLID_TYPES = /* @__PURE__ */ new Set([T.SOLID, T.LAVA, T.WATER, T.ACID]);
        function parseLevel(def) {
          const height = def.rows.length;
          const width = def.rows[0].length;
          const tiles = new Uint8Array(width * height);
          const spawns = {};
          const exits = {};
          const gems = [];
          const boxes = [];
          const wood = /* @__PURE__ */ new Map();
          const leaves = [];
          const branches = [];
          def.rows.forEach((row, ty) => {
            if (row.length !== width) throw new Error(`level ${def.id}: row ${ty} has length ${row.length}, expected ${width}`);
            for (let tx = 0; tx < width; tx++) {
              const ch = row[tx];
              if (ch in TILE_CHARS) {
                tiles[ty * width + tx] = TILE_CHARS[ch];
                if (ch === "T" || ch === "G") wood.set(ty * width + tx, "trunk");
                if (ch === "G") leaves.push({ tx, ty });
              } else if (ch === "g") leaves.push({ tx, ty });
              else if (ch === "=") {
                const last = branches[branches.length - 1];
                if (last && last.ty === ty && last.tx + last.tw === tx) last.tw++;
                else branches.push({ tx, ty, tw: 1 });
              } else if (ch === "F") spawns.fire = spawnAt(tx, ty);
              else if (ch === "W") spawns.water = spawnAt(tx, ty);
              else if (ch === "f") exits.fire = { tx, ty };
              else if (ch === "w") exits.water = { tx, ty };
              else if (ch === "r") gems.push({ el: "fire", tx, ty });
              else if (ch === "b") gems.push({ el: "water", tx, ty });
              else if (ch === "X") boxes.push({ tx, ty, x: tx * TILE, y: ty * TILE });
              else if (ch !== ".") throw new Error(`level ${def.id}: unknown tile '${ch}' at ${tx},${ty}`);
            }
          });
          if (!spawns.fire || !spawns.water) throw new Error(`level ${def.id}: needs F and W spawns`);
          if (!exits.fire || !exits.water) throw new Error(`level ${def.id}: needs f and w exits`);
          const inBounds = (tx, ty) => tx >= 0 && ty >= 0 && tx < width && ty < height;
          const plates = [], levers = [], gates = [], pulleys = [], ladders = [];
          for (const o of def.objects || []) {
            if (o.type === "pulley") {
              const [ax, ay] = o.a, [bx, by] = o.b;
              const w = o.w || 3, travel = o.travel || 4;
              const min = o.min !== void 0 ? o.min : -travel;
              const max = o.max !== void 0 ? o.max : travel;
              if (!inBounds(ax, ay) || !inBounds(bx, by)) throw new Error(`level ${def.id}: pulley out of bounds`);
              if (min > 0 || max < 0 || min === max) throw new Error(`level ${def.id}: pulley needs min <= 0 <= max`);
              pulleys.push({
                a: { tx: ax, ty: ay, x: ax * TILE, y: ay * TILE },
                b: { tx: bx, ty: by, x: bx * TILE, y: by * TILE },
                tw: w,
                w: w * TILE,
                minT: min,
                maxT: max,
                min: min * TILE,
                max: max * TILE
              });
              continue;
            }
            const [tx, ty] = o.at;
            if (!inBounds(tx, ty)) throw new Error(`level ${def.id}: ${o.type} out of bounds`);
            if (o.type === "plate") {
              plates.push({ ch: o.ch, tx, ty, rect: { x: tx * TILE + 2, y: (ty + 1) * TILE - 6, w: TILE - 4, h: 6 } });
            } else if (o.type === "lever") {
              levers.push({ ch: o.ch, tx, ty, dir: o.dir || 1, toggle: !!o.toggle, start: !!o.on, rect: { x: tx * TILE, y: ty * TILE, w: TILE, h: TILE } });
            } else if (o.type === "box") {
              boxes.push({ tx: Math.floor(tx), ty, x: tx * TILE, y: ty * TILE });
            } else if (o.type === "ladder") {
              ladders.push({ tx, ty, th: o.h, rect: { x: tx * TILE, y: ty * TILE, w: TILE, h: o.h * TILE } });
            } else if (o.type === "gate") {
              const [w, h] = o.size || [1, 1];
              gates.push({ ch: o.ch, invert: !!o.invert, tx, ty, tw: w, th: h, rect: { x: tx * TILE, y: ty * TILE, w: w * TILE, h: h * TILE } });
            } else {
              throw new Error(`level ${def.id}: unknown object type ${o.type}`);
            }
          }
          return {
            id: def.id,
            name: def.name,
            width,
            height,
            pxWidth: width * TILE,
            pxHeight: height * TILE,
            tiles,
            spawns,
            exits,
            gems,
            plates,
            levers,
            gates,
            boxes,
            pulleys,
            ladders,
            wood,
            leaves,
            branches
          };
        }
        function spawnAt(tx, ty) {
          return { x: tx * TILE + (TILE - CHAR.width) / 2, y: (ty + 1) * TILE - CHAR.height };
        }
        function tileAt(level, tx, ty) {
          if (tx < 0 || tx >= level.width || ty < 0 || ty >= level.height) return T.SOLID;
          return level.tiles[ty * level.width + tx];
        }
        function isSolid(level, tx, ty) {
          return SOLID_TYPES.has(tileAt(level, tx, ty));
        }
        function newBox(b) {
          return { x: b.x, y: b.y, w: BOX.size, h: BOX.size, vy: 0, onGround: false };
        }
        function createLevelState(level) {
          return {
            gems: level.gems.map(() => false),
            plates: level.plates.map(() => false),
            levers: level.levers.map((l) => l.start),
            gates: level.gates.map((g) => g.invert),
            // inverted gates start open
            boxes: level.boxes.map(newBox),
            pulleys: level.pulleys.map(() => ({ o: 0 })),
            geysers: [],
            // temporary updrafts (Challenge mode): { x, y, w, h, t }
            blocks: [],
            // extra solid rects that don't move (Challenge mode mimics): { x, y, w, h }
            safePools: [],
            // pool tiles made safe for everyone (Solidify): "x,y"
            sway: 0,
            // seconds the branches have been swaying
            ladders: []
            // ladders placed during play (Challenge mode): { x, y, w, h }
          };
        }
        function cloneState(s) {
          return {
            gems: s.gems.slice(),
            plates: s.plates.slice(),
            levers: s.levers.slice(),
            gates: s.gates.slice(),
            boxes: (s.boxes || []).map((b) => ({ x: b.x, y: b.y, w: BOX.size, h: BOX.size, vy: b.vy || 0, onGround: !!b.onGround })),
            pulleys: (s.pulleys || []).map((p) => ({ o: typeof p === "number" ? p : p.o })),
            geysers: (s.geysers || []).map((g) => ({ ...g })),
            blocks: (s.blocks || []).map((b) => ({ ...b })),
            safePools: (s.safePools || []).slice(),
            sway: s.sway || 0,
            ladders: (s.ladders || []).map((l) => ({ ...l }))
          };
        }
        function createBody(spawn) {
          return { x: spawn.x, y: spawn.y, vx: 0, vy: 0, onGround: false, coyoteT: 0, bufferT: 0 };
        }
        function pressJump(body) {
          body.bufferT = CHAR.jumpBuffer;
        }
        function overlaps(a, b) {
          return a.x < b.x + b.w - EPS && a.x + a.w > b.x + EPS && a.y < b.y + b.h - EPS && a.y + a.h > b.y + EPS;
        }
        function rectOf(body) {
          return { x: body.x, y: body.y, w: body.w || CHAR.width, h: body.h || CHAR.height };
        }
        function tileRange(r) {
          return {
            tx0: Math.floor(r.x / TILE),
            tx1: Math.floor((r.x + r.w - EPS) / TILE),
            ty0: Math.floor(r.y / TILE),
            ty1: Math.floor((r.y + r.h - EPS) / TILE)
          };
        }
        function platformRects(level, state) {
          const out = [];
          if (!state || !state.pulleys) return out;
          level.pulleys.forEach((p, i) => {
            const o = state.pulleys[i].o;
            out.push({ x: p.a.x, y: p.a.y + o, w: p.w, h: PULLEY.thickness, pulley: i, side: "a" });
            out.push({ x: p.b.x, y: p.b.y - o, w: p.w, h: PULLEY.thickness, pulley: i, side: "b" });
          });
          if (level.branches && level.branches.length) out.push(...branchRects(level, state.sway || 0));
          return out;
        }
        function branchRects(level, t) {
          const dy = swayOffset(t);
          return level.branches.map((b, i) => ({ x: b.tx * TILE, y: b.ty * TILE + dy, w: b.tw * TILE, h: TILE, branch: i }));
        }
        function stepBranches(level, state, chars, dt) {
          if (!level.branches || !level.branches.length) return;
          const before = branchRects(level, state.sway || 0);
          state.sway = (state.sway || 0) + dt;
          const after = branchRects(level, state.sway);
          const d = after[0].y - before[0].y;
          const all = chars.concat(state.boxes || []);
          const riders = /* @__PURE__ */ new Set();
          for (const r of before) for (const b of ridersOf(r, all)) riders.add(b);
          const onRock = (b) => {
            const r = { ...rectOf(b), y: b.y + d };
            const t = tileRange(r);
            for (let ty = t.ty0; ty <= t.ty1; ty++) for (let tx = t.tx0; tx <= t.tx1; tx++) if (isSolid(level, tx, ty)) return true;
            return false;
          };
          for (const b of riders) if (!(d > 0 && onRock(b))) b.y += d;
          for (const b of all) {
            if (riders.has(b)) continue;
            for (const r of after) {
              const br = rectOf(b);
              if (!overlaps(br, r)) continue;
              if (br.y + br.h / 2 < r.y + r.h / 2) {
                b.y = r.y - br.h;
                if (b.vy > 0) b.vy = 0;
              } else {
                b.y = r.y + r.h;
                if (b.vy < 0) b.vy = 0;
              }
            }
          }
        }
        function solidsIn(level, r, bodies, state) {
          const out = [];
          const { tx0, tx1, ty0, ty1 } = tileRange(r);
          for (let ty = ty0; ty <= ty1; ty++) {
            for (let tx = tx0; tx <= tx1; tx++) {
              if (isSolid(level, tx, ty)) out.push({ x: tx * TILE, y: ty * TILE, w: TILE, h: TILE });
            }
          }
          if (state) {
            level.gates.forEach((g, i) => {
              if (!state.gates[i] && overlaps(r, g.rect)) out.push(g.rect);
            });
            for (const p of platformRects(level, state)) if (overlaps(r, p)) out.push(p);
            if (state.blocks) {
              for (const b of state.blocks) if (overlaps(r, b)) out.push(b);
            }
          }
          for (const b of bodies) {
            const br = rectOf(b);
            if (overlaps(r, br)) {
              br.body = b;
              out.push(br);
            }
          }
          return out;
        }
        function touchesTile(level, r, type) {
          const { tx0, tx1, ty0, ty1 } = tileRange(r);
          for (let ty = ty0; ty <= ty1; ty++) {
            for (let tx = tx0; tx <= tx1; tx++) if (tileAt(level, tx, ty) === type) return true;
          }
          return false;
        }
        const isBox = (b) => !!b.w;
        function inGeyser(state, r) {
          return !!(state && state.geysers && state.geysers.some((g) => overlaps(r, g)));
        }
        function moveAxis(level, body, axis, d, bodies, state, canPush) {
          if (!d) return { hit: false, pushed: false };
          if (body.phase) {
            state = null;
            bodies = [];
            canPush = false;
          }
          const before = rectOf(body);
          body[axis] += d;
          let hits = solidsIn(level, rectOf(body), bodies, state).filter((o) => !overlaps(before, o));
          let pushed = false;
          if (canPush && axis === "x" && hits.length && hits.every((o) => o.body && isBox(o.body))) {
            const after = rectOf(body);
            for (const o of hits) {
              const box = o.body;
              const need = d > 0 ? after.x + after.w - box.x : after.x - (box.x + box.w);
              const boxOthers = bodies.filter((b) => b !== box).concat([body]);
              const before2 = box.x;
              moveAxis(level, box, "x", need, boxOthers, state, false);
              if (box.x !== before2) pushed = true;
            }
            hits = solidsIn(level, rectOf(body), bodies, state).filter((o) => !overlaps(before, o));
          }
          if (!hits.length) return { hit: false, pushed };
          const { w, h } = rectOf(body);
          if (axis === "x") {
            body.x = d > 0 ? Math.min(...hits.map((o) => o.x)) - w : Math.max(...hits.map((o) => o.x + o.w));
          } else {
            body.y = d > 0 ? Math.min(...hits.map((o) => o.y)) - h : Math.max(...hits.map((o) => o.y + o.h));
          }
          return { hit: true, pushed };
        }
        function approach(v, target, amount) {
          return v < target ? Math.min(v + amount, target) : Math.max(v - amount, target);
        }
        function ladderRects(level, state) {
          const out = (level.ladders || []).map((l) => l.rect);
          if (state && state.ladders) out.push(...state.ladders);
          return out;
        }
        function stepBody(level, body, input, others, dt = DT, state = null) {
          const ladders = ladderRects(level, state);
          if (!body.climb && body.bufferT > 0 && ladders.length) {
            const i = ladders.findIndex((l) => overlaps(rectOf(body), l));
            if (i >= 0) {
              body.climb = i + 1;
              body.bufferT = 0;
              body.dashT = 0;
            }
          }
          if (body.climb && !ladders[body.climb - 1]) body.climb = 0;
          if (body.climb) {
            const l = ladders[body.climb - 1];
            body.x = l.x + (TILE - CHAR.width) / 2;
            body.vx = 0;
            body.vy = -LADDER.speed;
            body.onGround = false;
            body.pushing = false;
            body.y -= LADDER.speed * dt;
            if (body.y + CHAR.height <= l.y) {
              body.y = l.y - CHAR.height;
              body.vy = 0;
              body.climb = 0;
              body.onGround = true;
              body.coyoteT = CHAR.coyote;
            }
            return;
          }
          const dir = (input.right ? 1 : 0) - (input.left ? 1 : 0);
          if (dir) body.facing = dir;
          const cap = (body.pushing ? CHAR.pushSpeed : CHAR.maxSpeed) * (body.speedMul || 1);
          if (dir) {
            const accel = body.onGround ? CHAR.groundAccel : CHAR.airAccel;
            const turning = Math.sign(body.vx) === -dir;
            body.vx = approach(body.vx, dir * cap, (accel + (turning ? CHAR.friction : 0)) * dt);
          } else {
            body.vx = approach(body.vx, 0, (body.onGround ? CHAR.friction : CHAR.airAccel * 0.5) * dt);
          }
          const dashing = body.dashT > 0;
          if (dashing) {
            body.dashT = Math.max(0, body.dashT - dt);
            body.vx = body.dashDir * (body.dashT > 0 ? DASH.speed : cap);
          }
          body.coyoteT = body.onGround ? CHAR.coyote : Math.max(0, body.coyoteT - dt);
          if (body.onGround) body.airJumps = body.maxAirJumps || 0;
          const jumpVel = Math.min(CHAR.jumpVel * (body.jumpMul || 1), (TILE - 1) / DT);
          if (body.bufferT > 0 && body.coyoteT > 0) {
            body.vy = -jumpVel;
            body.bufferT = 0;
            body.coyoteT = 0;
          } else if (body.bufferT > 0 && !body.onGround && body.airJumps > 0 && !(body.flyT > 0)) {
            body.vy = -jumpVel;
            body.airJumps--;
            body.bufferT = 0;
          }
          body.bufferT = Math.max(0, body.bufferT - dt);
          if (dashing) body.vy = 0;
          else if (body.flyT > 0) {
            body.flyT = Math.max(0, body.flyT - dt);
            body.vy = approach(body.vy, -FLY.speed, FLY.accel * dt);
          } else if (touchesTile(level, rectOf(body), T.FAN) || inGeyser(state, rectOf(body))) body.vy = approach(body.vy, -FAN.speed, FAN.accel * dt);
          else body.vy = Math.min(body.vy + CHAR.gravity * dt, CHAR.maxFall);
          const boxes = state && state.boxes ? state.boxes : [];
          const mx = moveAxis(level, body, "x", body.vx * dt, boxes, state, true);
          body.pushing = mx.pushed;
          if (mx.pushed) body.vx = Math.max(-CHAR.pushSpeed, Math.min(CHAR.pushSpeed, body.vx));
          else if (mx.hit) body.vx = 0;
          if (mx.hit || mx.pushed) body.dashT = 0;
          const feet = body.y + CHAR.height;
          const heads = body.vy > 0 ? others.filter((o) => !o.phase && feet <= o.y + EPS) : [];
          const my = moveAxis(level, body, "y", body.vy * dt, boxes.concat(heads), state, false);
          body.onGround = my.hit && body.vy > 0;
          if (my.hit) body.vy = 0;
        }
        function restsOn(b, s) {
          const r = rectOf(b);
          return Math.abs(r.y + r.h - s.y) < 0.75 && r.x < s.x + s.w - EPS && r.x + r.w > s.x + EPS;
        }
        function ridersOf(s, all) {
          const out = [];
          const frontier = [s];
          while (frontier.length) {
            const surface = frontier.pop();
            for (const b of all) {
              if (out.includes(b) || !restsOn(b, surface)) continue;
              out.push(b);
              frontier.push(rectOf(b));
            }
          }
          return out;
        }
        function blocked(level, r, all, state, ignore, ignorePlatform) {
          return solidsIn(level, r, all.filter((b) => !ignore.includes(b)), state).some((o) => !(o.pulley === ignorePlatform.pulley && o.side === ignorePlatform.side));
        }
        function stepPulleys(level, state, chars, dt) {
          const all = chars.concat(state.boxes);
          level.pulleys.forEach((p, i) => {
            const ps = state.pulleys[i];
            const plats = platformRects(level, state).filter((r) => r.pulley === i);
            const [A, B] = plats;
            const ra = ridersOf(A, all), rb = ridersOf(B, all);
            const dir = Math.sign(ra.length - rb.length);
            if (!dir) return;
            const target = Math.max(p.min, Math.min(p.max, ps.o + dir * PULLEY.speed * dt));
            const d = target - ps.o;
            if (!d) return;
            const moves = [[A, ra, d], [B, rb, -d]];
            const riders = ra.concat(rb);
            for (const [plat, rs, dy] of moves) {
              const np = { x: plat.x, y: plat.y + dy, w: plat.w, h: plat.h };
              if (blocked(level, np, all, state, riders, plat)) return;
              for (const b of rs) {
                const r = rectOf(b);
                r.y += dy;
                if (blocked(level, r, all, state, riders, plat) || overlaps(r, np)) return;
              }
            }
            ps.o = target;
            for (const [, rs, dy] of moves) for (const b of rs) b.y += dy;
          });
        }
        function stepBoxes(level, state, chars, dt) {
          for (const box of state.boxes) {
            box.vy = Math.min(box.vy + CHAR.gravity * dt, CHAR.maxFall);
            const others = chars.filter((c) => !c.phase).concat(state.boxes.filter((b) => b !== box));
            const my = moveAxis(level, box, "y", box.vy * dt, others, state, false);
            box.onGround = my.hit && box.vy > 0;
            if (my.hit) box.vy = 0;
          }
        }
        function updateMechanisms(level, state, bodies) {
          const rects = bodies.map(rectOf);
          const heavy = rects.concat((state.boxes || []).map(rectOf));
          level.plates.forEach((p, i) => {
            state.plates[i] = heavy.some((r) => overlaps(r, p.rect));
          });
          level.levers.forEach((l, i) => {
            bodies.forEach((b, j) => {
              if (!overlaps(rects[j], l.rect)) return;
              if (b.vx * l.dir > 20) state.levers[i] = true;
              else if (l.toggle && b.vx * l.dir < -20) state.levers[i] = false;
            });
          });
          const active = /* @__PURE__ */ new Set();
          level.plates.forEach((p, i) => {
            if (state.plates[i]) active.add(p.ch);
          });
          level.levers.forEach((l, i) => {
            if (state.levers[i]) active.add(l.ch);
          });
          level.gates.forEach((g, i) => {
            const open = active.has(g.ch) !== g.invert;
            if (!open && heavy.some((r) => overlaps(r, g.rect))) return;
            state.gates[i] = open;
          });
        }
        function stepEnv(level, state, chars, dt = DT) {
          if (state.geysers && state.geysers.length) {
            for (const g of state.geysers) g.t -= dt;
            state.geysers = state.geysers.filter((g) => g.t > 0);
          }
          updateMechanisms(level, state, chars);
          stepPulleys(level, state, chars, dt);
          stepBranches(level, state, chars, dt);
          stepBoxes(level, state, chars, dt);
        }
        function isDeadly(type, element) {
          return type === T.ACID || type === T.LAVA && element === "water" || type === T.WATER && element === "fire";
        }
        function hazardUnder(level, body, element, state = null) {
          const safe = state && state.safePools && state.safePools.length ? new Set(state.safePools) : null;
          if (!body.onGround) return 0;
          const feet = body.y + CHAR.height;
          if (Math.abs(feet - Math.round(feet / TILE) * TILE) > 0.5) return 0;
          const ty = Math.round(feet / TILE);
          const tx0 = Math.floor((body.x + 4) / TILE), tx1 = Math.floor((body.x + CHAR.width - 4) / TILE);
          for (let tx = tx0; tx <= tx1; tx++) {
            const t = tileAt(level, tx, ty);
            if (t === T.ACID && body.acidImmune) continue;
            if (safe && safe.has(`${tx},${ty}`)) continue;
            if (isDeadly(t, element)) return t;
          }
          return 0;
        }
        function collectGems(level, state, body, element) {
          const r = rectOf(body);
          const m = body.magnet || 0;
          const got = [];
          level.gems.forEach((g, i) => {
            if (state.gems[i] || g.el !== element) return;
            const gr = { x: g.tx * TILE + 4 - m, y: g.ty * TILE + 4 - m, w: TILE - 8 + 2 * m, h: TILE - 8 + 2 * m };
            if (overlaps(r, gr)) {
              state.gems[i] = true;
              got.push(i);
            }
          });
          return got;
        }
        function doorRect(level, element) {
          const e = level.exits[element];
          return { x: e.tx * TILE - 2, y: (e.ty - 1) * TILE - 2, w: TILE + 4, h: TILE * 2 + 2 };
        }
        function atExit(level, body, element) {
          const r = rectOf(body), d = doorRect(level, element);
          return r.x <= d.x + d.w && r.x + r.w >= d.x && r.y <= d.y + d.h && r.y + r.h >= d.y;
        }
        function stepWorld(level, bodies, inputs, dt = DT, state = null) {
          if (state) stepEnv(level, state, bodies, dt);
          bodies.forEach((b, i) => stepBody(level, b, inputs[i], bodies.filter((_, j) => j !== i), dt, state));
        }
        return {
          TILE,
          DT,
          CHAR,
          FAN,
          FLY,
          DASH,
          LADDER,
          BOX,
          PULLEY,
          SWAY,
          T,
          swayOffset,
          parseLevel,
          tileAt,
          isSolid,
          isDeadly,
          createLevelState,
          cloneState,
          createBody,
          pressJump,
          stepBody,
          stepWorld,
          ladderRects,
          stepEnv,
          updateMechanisms,
          platformRects,
          hazardUnder,
          collectGems,
          atExit,
          doorRect
        };
      });
    }
  });

  // games/fire-and-water/shared/bonuses.js
  var require_bonuses = __commonJS({
    "games/fire-and-water/shared/bonuses.js"(exports, module) {
      (function(root, factory) {
        if (typeof module === "object" && module.exports) module.exports = factory();
        else root.Bonuses = factory();
      })(typeof self !== "undefined" ? self : exports, function() {
        const svg = (body) => `<svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${body}</svg>`;
        const LIST = [
          // ── team, common (from chests) ──
          {
            id: "heal2",
            type: "instant",
            scope: "team",
            rarity: "common",
            name: "Heal 2",
            desc: "The team gets 2 hearts back.",
            icon: svg('<path d="M12 20s-7-4.5-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.5-7 10-7 10z"/><path d="M12 9v6M9 12h6"/>')
          },
          {
            id: "blast",
            type: "item",
            scope: "team",
            color: "yellow",
            rarity: "common",
            uses: "combat",
            name: "Blast",
            desc: "Destroys enemies and shots close to you and stuns bosses for a moment. Once per room.",
            icon: svg('<circle cx="12" cy="12" r="3"/><path d="M12 2v4M12 18v4M2 12h4M18 12h4M5 5l3 3M16 16l3 3M19 5l-3 3M8 16l-3 3"/>')
          },
          {
            id: "crate",
            type: "item",
            scope: "team",
            color: "yellow",
            rarity: "common",
            uses: "combat",
            name: "Create Box",
            desc: "Drops a box right in front of you. Once per room.",
            icon: svg('<rect x="4" y="6" width="16" height="14" rx="1"/><path d="M4 6l8 6 8-6M12 2v4"/>')
          },
          {
            id: "ladder",
            type: "item",
            scope: "team",
            color: "yellow",
            rarity: "common",
            uses: "combat",
            name: "Ladder",
            desc: "Puts up a ladder right in front of you, from the ground to the next surface or platform above. Jump on it to climb. Once per room.",
            icon: svg('<path d="M7 2v20M17 2v20M7 6h10M7 11h10M7 16h10"/>')
          },
          {
            id: "geyser",
            type: "item",
            scope: "team",
            color: "yellow",
            rarity: "common",
            uses: "combat",
            name: "Geyser",
            desc: "An updraft bursts up where you're standing for 5 seconds, carrying anyone in it upwards. Once per room.",
            icon: svg('<path d="M8 21v-6M12 21V9M16 21v-6"/><path d="M9 6l3-3 3 3M6 10l2-2 2 2M14 10l2-2 2 2"/>')
          },
          {
            id: "keeneye",
            type: "item",
            scope: "team",
            color: "green",
            rarity: "common",
            name: "Keen Eye",
            desc: "Decoys can't fool you: mimic boxes and fake chests show their eyes and can't hurt you.",
            icon: svg('<path d="M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>')
          },
          // ── team, uncommon (from rare chests) ──
          {
            id: "guardian",
            type: "item",
            scope: "team",
            color: "green",
            rarity: "uncommon",
            name: "Guardian",
            desc: "Each room, the first time either of you takes damage you're shielded for 1 second instead: nothing can hurt you.",
            icon: svg('<path d="M12 3l7 3v5c0 5-3.5 8.5-7 10-3.5-1.5-7-5-7-10V6z"/>')
          },
          {
            id: "reroll",
            type: "item",
            scope: "team",
            color: "yellow",
            rarity: "uncommon",
            uses: "once",
            name: "Reroll",
            desc: "Swaps the current room for a different one. One use for the whole team. Not in boss rooms.",
            icon: svg('<rect x="4" y="4" width="16" height="16" rx="3"/><circle cx="9" cy="9" r="1"/><circle cx="15" cy="15" r="1"/><circle cx="15" cy="9" r="1"/><circle cx="9" cy="15" r="1"/>')
          },
          {
            id: "fullheal",
            type: "instant",
            scope: "team",
            rarity: "uncommon",
            name: "Second Wind",
            desc: "Hearts refilled to the maximum, and the maximum goes up by 1.",
            icon: svg('<path d="M12 20s-7-4.5-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.5-7 10-7 10z"/><path d="M12 8v6M9.5 10.5L12 8l2.5 2.5"/>')
          },
          {
            id: "umbrella",
            type: "item",
            scope: "team",
            color: "green",
            rarity: "uncommon",
            name: "Umbrellas",
            desc: "You both carry an umbrella: rainstorms, droughts and bombs can't hurt you.",
            icon: svg('<path d="M3 12a9 9 0 0 1 18 0z"/><path d="M12 12v7a2 2 0 0 1-4 0"/>')
          },
          {
            id: "rest",
            type: "item",
            scope: "team",
            color: "green",
            rarity: "uncommon",
            name: "Catch Your Breath",
            desc: "The team gets 1 heart back at the end of every room.",
            icon: svg('<path d="M12 20s-7-4.5-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.5-7 10-7 10z"/><path d="M12 10v4"/>')
          },
          {
            id: "lifesteal",
            type: "item",
            scope: "team",
            color: "green",
            rarity: "uncommon",
            name: "Lifesteal",
            desc: "Each enemy you destroy has a 30% chance of giving the team 1 heart back.",
            icon: svg('<path d="M12 20s-7-4.5-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.5-7 10-7 10z"/><path d="M9 11l2 2 4-4"/>')
          },
          // ── team, rare (after bosses) ──
          {
            id: "slowtime",
            type: "item",
            scope: "team",
            color: "green",
            rarity: "rare",
            repeat: true,
            name: "Slow Time",
            desc: "Enemies and their shots move 25% slower. Stacks.",
            icon: svg('<circle cx="12" cy="13" r="8"/><path d="M12 9v4l2 2M9 2h6"/>')
          },
          {
            id: "lastchance",
            type: "item",
            scope: "team",
            color: "green",
            rarity: "rare",
            name: "Last Chance",
            desc: "Once per room, when one of you would die they turn intangible for 5 seconds instead: get back to your start in time and the room restarts with no heart lost.",
            icon: svg('<path d="M12 20s-7-4.5-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.5-7 10-7 10z"/><path d="M12 8v4l2 1"/>')
          },
          {
            id: "swap",
            type: "item",
            scope: "team",
            color: "yellow",
            rarity: "rare",
            uses: "cooldown",
            cooldown: 1,
            name: "Swap",
            desc: "You and your partner swap places instantly. As often as you like.",
            icon: svg('<path d="M4 8h13l-3-3M20 16H7l3 3"/>')
          },
          // ── personal, common ──
          {
            id: "spring",
            type: "item",
            scope: "personal",
            color: "green",
            rarity: "common",
            repeat: true,
            name: "Spring",
            desc: "You jump 15% higher. Stacks.",
            icon: svg('<path d="M6 20h12M8 16l8-2-8-2 8-2-8-2 8-2"/><path d="M12 4V2"/>')
          },
          {
            id: "acidskin",
            type: "item",
            scope: "personal",
            color: "green",
            rarity: "common",
            name: "Acid Skin",
            desc: "Acid can't hurt you, including the boss's acid floor.",
            icon: svg('<path d="M12 3c3 4 6 7 6 11a6 6 0 0 1-12 0c0-4 3-7 6-11z"/><path d="M9 14l2 2 4-4"/>')
          },
          {
            id: "magnet",
            type: "item",
            scope: "personal",
            color: "green",
            rarity: "common",
            repeat: true,
            name: "Magnet",
            desc: "You collect stars from further away. Stacks.",
            icon: svg('<path d="M6 4v8a6 6 0 0 0 12 0V4"/><path d="M6 8h4M14 8h4"/>')
          },
          {
            id: "swift",
            type: "item",
            scope: "personal",
            color: "green",
            rarity: "common",
            repeat: true,
            name: "Swift",
            desc: "You run 15% faster. Stacks.",
            icon: svg('<path d="M4 12h10M6 8h8M6 16h8"/><path d="M15 6l5 6-5 6"/>')
          },
          {
            id: "recall",
            type: "item",
            scope: "personal",
            color: "yellow",
            rarity: "common",
            uses: "combat",
            name: "Recall",
            desc: "Teleport back to your starting spot. Once per room.",
            icon: svg('<path d="M4 12a8 8 0 1 0 3-6.2"/><path d="M4 4v4h4"/><circle cx="12" cy="12" r="2"/>')
          },
          {
            id: "dash",
            type: "item",
            scope: "personal",
            color: "yellow",
            rarity: "common",
            uses: "cooldown",
            cooldown: 1.5,
            name: "Dash",
            desc: "Shoot forward about 4 tiles in a straight line, far enough to clear a medium gap. Unlimited, with 1.5 seconds between dashes.",
            icon: svg('<path d="M14 6l6 6-6 6"/><path d="M4 12h15M4 8h6M4 16h6"/>')
          },
          // ── personal, uncommon (stars raise the chance) ──
          {
            id: "gun",
            type: "item",
            scope: "personal",
            color: "yellow",
            rarity: "uncommon",
            uses: "cooldown",
            cooldown: 0.35,
            name: "Blaster",
            desc: "Fires a short-range shot the way you're facing: destroys sentries, stuns bosses. Unlimited ammo.",
            icon: svg('<path d="M3 9h13l3 2-3 2H9l-2 5H4l1-5H3z"/><path d="M21 11h1"/>')
          },
          {
            id: "cloak",
            type: "item",
            scope: "personal",
            color: "yellow",
            rarity: "uncommon",
            uses: "combat",
            duration: 10,
            name: "Cloak",
            desc: "For 10 seconds enemies can't see you: the turret won't aim at you and touching enemies is harmless. Pools and stray shots still count. Once per room.",
            icon: svg('<path d="M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12z"/><path d="M4 20L20 4"/>')
          },
          {
            id: "shield",
            type: "item",
            scope: "personal",
            color: "yellow",
            rarity: "uncommon",
            uses: "combat",
            duration: 5,
            name: "Shield",
            desc: "Invulnerable to everything for 5 seconds. Once per room.",
            icon: svg('<circle cx="12" cy="12" r="9"/><path d="M12 7v10M7 12h10"/>')
          },
          {
            id: "ward",
            type: "item",
            scope: "personal",
            color: "green",
            rarity: "uncommon",
            repeat: true,
            name: "Element Ward",
            desc: "Stepping into your own element (lava for Fire, water for Water) shields you from everything for 1 second. Stacks: +1 second per copy.",
            icon: svg('<path d="M12 3l7 3v5c0 5-3.5 8.5-7 10-3.5-1.5-7-5-7-10V6z"/><path d="M12 8c1.5 2 2.5 3 2.5 4.5a2.5 2.5 0 0 1-5 0C9.5 11 10.5 10 12 8z"/>')
          },
          {
            id: "stomp",
            type: "item",
            scope: "personal",
            color: "green",
            rarity: "uncommon",
            name: "Stomp",
            desc: "Land on an enemy from above to destroy it (bigger ones and bosses are stunned instead) and bounce off.",
            icon: svg('<path d="M7 3h6l1 9h4v4H6z"/><path d="M4 21h16M8 18l-2 3M16 18l2 3"/>')
          },
          {
            id: "solidify",
            type: "item",
            scope: "personal",
            color: "green",
            rarity: "uncommon",
            name: "Solidify",
            desc: "The first pool of your own element you step into each room hardens, so your teammate can walk on it, for the rest of the room.",
            icon: svg('<path d="M3 17h18M5 17l2-5h10l2 5"/><path d="M8 12l1-3h6l1 3"/>')
          },
          {
            id: "beacon",
            type: "item",
            scope: "personal",
            color: "yellow",
            rarity: "uncommon",
            uses: "combat",
            name: "Beacon",
            desc: "Teleport to your teammate. Once per room.",
            icon: svg('<circle cx="12" cy="8" r="3"/><path d="M12 11v10M8 21h8"/><path d="M5 5a10 10 0 0 0 0 6M19 5a10 10 0 0 1 0 6"/>')
          },
          // ── personal, rare (after bosses) ──
          {
            id: "doublejump",
            type: "item",
            scope: "personal",
            color: "green",
            rarity: "rare",
            name: "Double Jump",
            desc: "Jump again in mid-air.",
            icon: svg('<path d="M12 21V11M8 15l4-4 4 4"/><path d="M12 11V3M8 7l4-4 4 4"/>')
          },
          {
            id: "dualwield",
            type: "item",
            scope: "personal",
            color: "green",
            rarity: "rare",
            name: "Dual Wield",
            desc: "A second active slot with its own button: two active items ready at once.",
            icon: svg('<rect x="3" y="7" width="8" height="10" rx="2"/><rect x="13" y="7" width="8" height="10" rx="2"/>')
          },
          {
            id: "phase",
            type: "item",
            scope: "personal",
            color: "yellow",
            rarity: "rare",
            uses: "toggle",
            exclusive: true,
            name: "Phase",
            desc: "Toggle on to pass through boxes, gates, platforms, mimics and your teammate (not walls or floors). You still take damage. Replaces your other actives: once you have it, it's your only one.",
            icon: svg('<circle cx="12" cy="12" r="8" stroke-dasharray="3 3"/><path d="M8 12h8"/>')
          },
          {
            id: "wings",
            type: "item",
            scope: "personal",
            color: "yellow",
            rarity: "rare",
            uses: "cooldown",
            cooldown: 5,
            duration: 3,
            name: "Wings",
            desc: "Fly upwards for 3 seconds. Unlimited, with 5 seconds between flights.",
            icon: svg('<path d="M12 12c-3-6-8-6-10-5 1 4 4 7 10 7"/><path d="M12 12c3-6 8-6 10-5-1 4-4 7-10 7"/><path d="M12 12v8"/>')
          }
        ];
        const BY_ID = Object.fromEntries(LIST.map((b) => [b.id, b]));
        const pool = (scope, rarity) => LIST.filter((b) => b.scope === scope && b.rarity === rarity);
        function mods(ids) {
          const count = (id) => ids.filter((x) => x === id).length;
          return {
            jumpMul: 1 + 0.15 * count("spring"),
            speedMul: 1 + 0.15 * count("swift"),
            maxAirJumps: count("doublejump") ? 1 : 0,
            acidImmune: count("acidskin") > 0,
            magnet: 30 * count("magnet")
          };
        }
        return { LIST, BY_ID, pool, mods, WINGS_SECONDS: 3 };
      });
    }
  });

  // games/fire-and-water/shared/enemies.js
  var require_enemies = __commonJS({
    "games/fire-and-water/shared/enemies.js"(exports, module) {
      (function(root, factory) {
        if (typeof module === "object" && module.exports) module.exports = factory(require_physics());
        else root.Enemies = factory(root.Physics);
      })(typeof self !== "undefined" ? self : exports, function(P) {
        const T = P.TILE;
        const PREDICTED = /* @__PURE__ */ new Set(["sentry", "flyer", "walker", "patrol", "bomber", "mimic", "shooter", "leaf"]);
        const LEAF_SWAY = { amp: T, period: 3 };
        const SHOT_SIZE = 10;
        const GUN_SIZE = 8;
        const MIMIC = { shakeEvery: 5, shake: 0.6 };
        const ACID = { period: 9, countdown: 3, burn: 0.1, firstAt: 4 };
        const WEATHER = {
          firstMin: 10,
          firstMax: 20,
          gapMin: 10,
          gapMax: 20,
          lead: 5,
          drought: 0.5,
          rain: 1,
          rise: 1.5,
          hold: 5,
          drain: 1,
          depth: 2
          // the flood rises this many tiles above the lowest floor you can stand on
        };
        const overlaps = (a, b) => a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
        function enemyRect(e) {
          if (e.type === "walker") return { x: e.x, y: e.floor - e.size, w: e.size, h: e.size };
          return { x: e.x, y: e.y, w: e.w, h: e.h };
        }
        function liveRect(e) {
          return e.type === "flyer" ? { x: e.x, y: e.yNow ?? e.y, w: e.w, h: e.h } : enemyRect(e);
        }
        function blockedRects(level, state, r) {
          const out = [];
          const tx0 = Math.floor(r.x / T), tx1 = Math.floor((r.x + r.w - 1e-3) / T);
          const ty0 = Math.floor(r.y / T), ty1 = Math.floor((r.y + r.h - 1e-3) / T);
          for (let ty = ty0; ty <= ty1; ty++) for (let tx = tx0; tx <= tx1; tx++) if (P.isSolid(level, tx, ty)) out.push({ x: tx * T, y: ty * T, w: T, h: T });
          level.gates.forEach((g, i) => {
            if (!state.gates[i] && overlaps(r, g.rect)) out.push(g.rect);
          });
          for (const p of P.platformRects(level, state)) if (overlaps(r, p)) out.push(p);
          for (const b of (state.boxes || []).concat(state.blocks || [])) if (overlaps(r, b)) out.push(b);
          return out;
        }
        function walk(level, state, e, dt) {
          const now = enemyRect(e);
          const next = { ...now, x: now.x + e.dir * e.speed * dt };
          if (blockedRects(level, state, next).some((o) => !overlaps(now, o))) {
            e.dir = -e.dir;
            return;
          }
          e.x = next.x;
        }
        function move(e, dt, time, level, state) {
          if (e.stunT > 0) {
            e.stunT -= dt;
            return false;
          }
          if (e.type === "flyer") {
            e.x += e.dir * e.speed * dt;
            if (e.x < e.x0) {
              e.x = e.x0;
              e.dir = 1;
            } else if (e.x > e.x1) {
              e.x = e.x1;
              e.dir = -1;
            }
            e.yNow = e.y + Math.sin(time * 1.7) * e.amp;
          } else if (e.type === "walker") {
            const before = enemyRect(e);
            e.size = e.size0 + (e.size1 - e.size0) * Math.min(1, time / e.grow);
            for (const o of blockedRects(level, state, enemyRect(e))) {
              if (overlaps(before, o)) continue;
              if (o.x >= before.x + before.w - 1e-3) e.x = Math.min(e.x, o.x - e.size);
              else if (o.x + o.w <= before.x + 1e-3) e.x = Math.max(e.x, o.x + o.w);
            }
            walk(level, state, e, dt);
            if (e.x < e.x0) {
              e.x = e.x0;
              e.dir = 1;
            } else if (e.x + e.size > e.x1) {
              e.x = e.x1 - e.size;
              e.dir = -1;
            }
          } else if (e.type === "patrol") {
            walk(level, state, e, dt);
            if (e.x < e.x0) {
              e.x = e.x0;
              e.dir = 1;
            } else if (e.x > e.x1) {
              e.x = e.x1;
              e.dir = -1;
            }
          } else if (e.type === "bomber") {
            e.x += e.dir * e.speed * dt;
            if (e.x < e.x0) {
              e.x = e.x0;
              e.dir = 1;
            } else if (e.x > e.x1) {
              e.x = e.x1;
              e.dir = -1;
            }
            e.cool = Math.max(0, (e.cool ?? 0) - dt);
          } else if (e.type === "mimic") {
            e.shakeT = (e.shakeT + dt) % MIMIC.shakeEvery;
          } else if (e.type === "leaf") {
            e.dx = Math.sin(2 * Math.PI * time / LEAF_SWAY.period + (e.clump || 0) * 1.7) * LEAF_SWAY.amp;
          }
          return true;
        }
        function hitsSolid(level, state, x0, y0, x1, y1, size) {
          return blockedRects(level, state, {
            x: Math.min(x0, x1),
            y: Math.min(y0, y1),
            w: Math.abs(x1 - x0) + size,
            h: Math.abs(y1 - y0) + size
          }).length > 0;
        }
        function stepShots(shots, dt, level, state) {
          return shots.filter((sh) => {
            if (sh.g) sh.vy += sh.g * dt;
            const x0 = sh.x, y0 = sh.y;
            sh.x += sh.vx * dt;
            sh.y += sh.vy * dt;
            return !hitsSolid(level, state, x0, y0, sh.x, sh.y, SHOT_SIZE) && sh.x > -50 && sh.x < level.pxWidth + 50 && sh.y < level.pxHeight + 50;
          });
        }
        function stepBullets(bullets, dt, level, state) {
          return bullets.filter((b) => {
            const bx0 = b.x;
            b.x += b.vx * dt;
            b.left -= Math.abs(b.vx * dt);
            return b.left > 0 && !hitsSolid(level, state, bx0, b.y, b.x, b.y, GUN_SIZE);
          });
        }
        function stepAcid(a, dt) {
          if (a.burning > 0) {
            a.burning -= dt;
            if (a.burning <= 0) a.next = ACID.period - ACID.countdown - ACID.burn;
          } else if (a.countdown > 0) {
            a.countdown -= dt;
            if (a.countdown <= 0) {
              a.burning = ACID.burn;
              return "acid";
            }
          } else {
            a.next -= dt;
            if (a.next <= 0) {
              a.countdown = ACID.countdown;
              return "countdown";
            }
          }
          return null;
        }
        function stepWeather(w, dt, pxHeight, gap) {
          w.t += dt;
          let started = null;
          if (w.t >= w.dur) {
            const next = (state, dur) => {
              w.state = state;
              w.t = 0;
              w.dur = dur;
            };
            if (w.state === "idle") {
              next("lead", WEATHER.lead);
              started = "lead";
            } else if (w.state === "lead") next("strike", w.kind === "flood" ? WEATHER.rise + WEATHER.hold + WEATHER.drain : WEATHER[w.kind]);
            else next("idle", gap());
          }
          w.level = floodLevel(w, pxHeight);
          return started;
        }
        function floodLevel(w, pxHeight) {
          if (w.kind !== "flood" || w.state !== "strike") return pxHeight;
          const bottom = pxHeight - T;
          const k = w.t < WEATHER.rise ? w.t / WEATHER.rise : w.t < WEATHER.rise + WEATHER.hold ? 1 : Math.max(0, (w.dur - w.t) / WEATHER.drain);
          return bottom - k * (bottom - w.floodY);
        }
        function predict(pr, dt, level, state) {
          if (!pr.started) return;
          const edt = dt * (pr.slow || 1);
          pr.time += edt;
          for (const e of pr.enemies) if (!e.dead && PREDICTED.has(e.type)) move(e, edt, pr.time, level, state);
          pr.shots = stepShots(pr.shots, edt, level, state);
          pr.bullets = stepBullets(pr.bullets, dt, level, state);
          if (pr.acid) stepAcid(pr.acid, edt);
          if (pr.weather) stepWeather(pr.weather, dt, level.pxHeight, () => Infinity);
        }
        function leafClumps(level) {
          if (level._clumps) return level._clumps;
          const key = (c) => c.ty * level.width + c.tx;
          const at = new Map(level.leaves.map((c) => [key(c), c]));
          const seen = /* @__PURE__ */ new Set(), out = [];
          for (const c of level.leaves) {
            if (seen.has(key(c))) continue;
            const clump = [], todo = [c];
            seen.add(key(c));
            while (todo.length) {
              const k = todo.pop();
              clump.push(k);
              for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
                const n = at.get(key({ tx: k.tx + dx, ty: k.ty + dy }));
                if (n && !seen.has(key(n))) {
                  seen.add(key(n));
                  todo.push(n);
                }
              }
            }
            out.push(clump);
          }
          level._clumps = out;
          return out;
        }
        function view(e) {
          const r = liveRect(e);
          return {
            id: e.id,
            type: e.type,
            x: r.x,
            y: r.y,
            w: r.w,
            h: r.h,
            stun: e.stunT > 0,
            chest: !!e.chest,
            rare: !!e.rare,
            // a fake chest: a mimic drawn as a chest
            phase: e.phase,
            shake: e.type === "mimic" && e.shakeT > MIMIC.shakeEvery - MIMIC.shake || e.type === "leaf" && e.mode === "shake",
            mode: e.mode,
            dir: e.dir,
            clump: e.clump,
            dx: e.dx || 0
          };
        }
        return {
          PREDICTED,
          SHOT_SIZE,
          GUN_SIZE,
          MIMIC,
          ACID,
          WEATHER,
          LEAF_SWAY,
          overlaps,
          enemyRect,
          liveRect,
          blockedRects,
          walk,
          move,
          hitsSolid,
          stepShots,
          stepBullets,
          stepAcid,
          stepWeather,
          floodLevel,
          predict,
          view,
          leafClumps
        };
      });
    }
  });

  // games/fire-and-water/levels/boss-1-oak.json
  var require_boss_1_oak = __commonJS({
    "games/fire-and-water/levels/boss-1-oak.json"(exports, module) {
      module.exports = {
        id: "boss-1-oak",
        name: "Old Oak",
        world: 9,
        rows: [
          "########################################",
          "#......................................#",
          "#..............gggggggggg..............#",
          "#............gggggggggggggg............#",
          "#............gggggggggggggg............#",
          "#..............gggggggggg..............#",
          "#......................................#",
          "#......................................#",
          "#......................................#",
          "#...........gg............gg...........#",
          "#...........gg............gg...........#",
          "#.................TTTT.................#",
          "#...............==TTTT==...............#",
          "#........gg.......TTGG.................#",
          "#........gg.......TTGG.................#",
          "#.............====TTTT====.............#",
          "#.................GGTT.......gg........#",
          "#.................GGTT.......gg........#",
          "#..........=======TTTT======...........#",
          "#.................TTTT.................#",
          "#.WF..............TTTT.............w.f.#",
          "########################################",
          "########################################"
        ],
        objects: [
          {
            type: "box",
            at: [19.5, 10]
          }
        ],
        boss: {
          type: "oak"
        }
      };
    }
  });

  // games/fire-and-water/levels/boss-1.json
  var require_boss_1 = __commonJS({
    "games/fire-and-water/levels/boss-1.json"(exports, module) {
      module.exports = {
        id: "boss-1",
        name: "The Twins",
        world: 9,
        rows: [
          "########################################",
          "#......................................#",
          "#................................w.f...#",
          "#..............................######^^#",
          "#...................................#^^#",
          "#...................................#^^#",
          "#...................................#^^#",
          "#...................................#^^#",
          "#...................................#^^#",
          "#...................................#^^#",
          "#...................................#^^#",
          "#...................................#^^#",
          "#...................................#^^#",
          "#...................................#^^#",
          "#..............#####.........####...#^^#",
          "#...................................#^^#",
          "#.......................X...........#^^#",
          "#.......#####.........#####.........#^^#",
          "#...................................#^^#",
          "#....................................^^#",
          "#.WF.................................^^#",
          "#############LL############~~###########",
          "########################################"
        ],
        objects: [
          {
            type: "plate",
            at: [34, 20],
            ch: 1
          },
          {
            type: "gate",
            at: [36, 19],
            size: [1, 2],
            ch: 1
          }
        ],
        boss: {
          flyer: {
            x0: 4,
            x1: 34,
            y: 9.5,
            amp: 3
          },
          walker: {
            x0: 6,
            x1: 33,
            x: 6
          }
        }
      };
    }
  });

  // games/fire-and-water/levels/boss-1b.json
  var require_boss_1b = __commonJS({
    "games/fire-and-water/levels/boss-1b.json"(exports, module) {
      module.exports = {
        id: "boss-1b",
        name: "The Twins: Three Layers",
        world: 9,
        rows: [
          "########################################",
          "#......................................#",
          "#......................................#",
          "#......................................#",
          "#......................................#",
          "#......................................#",
          "#......................................#",
          "#..................................w.f.#",
          "#.....############LL######~~############",
          "#......................................#",
          "#......................................#",
          "#.###..................................#",
          "#......................................#",
          "#......................................#",
          "#.....###AA###AA###AAA###AA###AA####...#",
          "#....................................###",
          "#......................................#",
          "#......................................#",
          "#...................................####",
          "#......................................#",
          "#.WF...................................#",
          "########################################",
          "########################################"
        ],
        objects: [],
        boss: {
          flyer: {
            x0: 6,
            x1: 36,
            y: 4.5,
            amp: 2
          },
          walker: {
            x0: 1,
            x1: 38,
            x: 14
          }
        }
      };
    }
  });

  // games/fire-and-water/levels/boss-1c.json
  var require_boss_1c = __commonJS({
    "games/fire-and-water/levels/boss-1c.json"(exports, module) {
      module.exports = {
        id: "boss-1c",
        name: "The Twins: Half Walls",
        world: 9,
        rows: [
          "########################################",
          "#......................................#",
          "#......................................#",
          "#......................................#",
          "#......................................#",
          "#......................................#",
          "#......................................#",
          "#...............####.........####......#",
          "#......................................#",
          "#......................................#",
          "#.......##############LL##########~~####",
          "#...........#..............#...........#",
          "#.####......#..............#...........#",
          "#...........#..............#...........#",
          "#...........#..............#...........#",
          "#......####.#..............#...........#",
          "#...........#..............#...........#",
          "#......................................#",
          "#.####.................................#",
          "#......................................#",
          "#.WF...............................w.f.#",
          "########################################",
          "########################################"
        ],
        objects: [
          {
            type: "gate",
            at: [12, 17],
            size: [1, 4],
            ch: 1
          },
          {
            type: "gate",
            at: [27, 17],
            size: [1, 4],
            ch: 2
          },
          {
            type: "lever",
            at: [17, 6],
            ch: 1
          },
          {
            type: "lever",
            at: [30, 6],
            ch: 2
          }
        ],
        boss: {
          flyer: {
            x0: 4,
            x1: 36,
            y: 5,
            amp: 2.5
          },
          walker: {
            x0: 1,
            x1: 38,
            x: 18
          }
        }
      };
    }
  });

  // games/fire-and-water/levels/boss-2.json
  var require_boss_2 = __commonJS({
    "games/fire-and-water/levels/boss-2.json"(exports, module) {
      module.exports = {
        id: "boss-2",
        name: "Acid Rain",
        world: 9,
        rows: [
          "########################################",
          "#......................................#",
          "#......................................#",
          "#......................................#",
          "#......................................#",
          "#.................................w..f.#",
          "#..............................#########",
          "#......................................#",
          "#......................................#",
          "#........................#####.........#",
          "#......................................#",
          "#......................................#",
          "#..................##~~#...............#",
          "#......................................#",
          "#......................................#",
          "#............##LL#.....................#",
          "#......................................#",
          "#......................................#",
          "#......#####...........................#",
          "#......................................#",
          "#.WF...................................#",
          "########################################",
          "########################################"
        ],
        objects: []
      };
    }
  });

  // games/fire-and-water/tools/levelcheck.js
  var require_levelcheck = __commonJS({
    "games/fire-and-water/tools/levelcheck.js"(exports, module) {
      var P = require_physics();
      var { T } = P;
      var REACH = { 0: 4, 1: 4, 2: 4, 3: 3, 4: 2 };
      function analyse(def) {
        if (def.rows.some((r) => r.includes("="))) def = { ...def, rows: def.rows.map((r) => r.replace(/=/g, "#")) };
        const level = P.parseLevel(def);
        const errors = [];
        const info = [];
        const gateCells = /* @__PURE__ */ new Set();
        for (const g of level.gates) {
          for (let y = g.ty; y < g.ty + g.th; y++) for (let x = g.tx; x < g.tx + g.tw; x++) gateCells.add(`${x},${y}`);
        }
        const platFloor = /* @__PURE__ */ new Set();
        level.pulleys.forEach((p, i) => {
          for (const [side, sign] of [[p.a, 1], [p.b, -1]]) {
            for (let k = p.minT; k <= p.maxT; k++) {
              const row = side.ty + sign * k;
              for (let x = side.tx; x < side.tx + p.tw; x++) {
                platFloor.add(`${x},${row}`);
                if (P.isSolid(level, x, row)) errors.push(`pulley ${i} side ${side === p.a ? "a" : "b"} hits rock at (${x},${row})`);
              }
            }
          }
        });
        for (const b of level.boxes) {
          if (P.isSolid(level, b.tx, b.ty)) errors.push(`box at (${b.tx},${b.ty}) starts inside rock`);
        }
        for (const b of level.boxes) {
          const c0 = Math.floor(b.x / P.TILE), c1 = Math.floor((b.x + P.BOX.size - 1) / P.TILE);
          let y = b.ty;
          while (y + 1 < level.height && ![c0, c1].some((c) => P.isSolid(level, c, y + 1))) y++;
          for (let c = c0; c <= c1; c++) platFloor.add(`${c},${y}`);
        }
        if (level.boxes.length) {
          for (let y = 1; y < level.height; y++) for (let x = 0; x < level.width; x++) {
            const t = P.tileAt(level, x, y);
            if ((t === T.LAVA || t === T.WATER || t === T.ACID) && !P.isSolid(level, x, y - 1)) platFloor.add(`${x},${y - 1}`);
          }
        }
        function reach(element, { boost, gatesSolid }) {
          const tile = (x, y) => P.tileAt(level, x, y);
          const solid = (x, y) => P.isSolid(level, x, y) || gatesSolid && gateCells.has(`${x},${y}`);
          const empty = (x, y) => !solid(x, y);
          const clear = (x, y) => empty(x, y) && empty(x, y - 1);
          const fanAt = (x, y) => tile(x, y) === T.FAN || tile(x, y - 1) === T.FAN;
          const floorAt = (x, y) => solid(x, y) || platFloor.has(`${x},${y}`);
          const stand = (x, y) => clear(x, y) && floorAt(x, y + 1) && !fanAt(x, y);
          const safe = (x, y) => !P.isDeadly(tile(x, y + 1), element);
          const seen = /* @__PURE__ */ new Set();
          const fanCells = /* @__PURE__ */ new Set();
          const queue = [];
          const add = (x, y) => {
            const k = `${x},${y}`;
            if (seen.has(k) || !stand(x, y) || !safe(x, y)) return;
            seen.add(k);
            queue.push([x, y]);
          };
          function fall(x, y) {
            for (let yy = y; yy < level.height; yy++) {
              if (!clear(x, yy)) return;
              if (fanAt(x, yy)) return ride(x, yy);
              if (stand(x, yy)) return add(x, yy);
            }
          }
          const ridden = /* @__PURE__ */ new Set();
          function ride(x, y) {
            if (ridden.has(`${x},${y}`)) return;
            ridden.add(`${x},${y}`);
            let top = tile(x, y) === T.FAN ? y : y - 1;
            while (!solid(x, top - 1) && (tile(x, top - 1) === T.FAN || tile(x, top - 2) === T.FAN)) top--;
            for (let yy = top; yy <= y; yy++) fanCells.add(`${x},${yy}`);
            const hover = top - 1;
            for (const d of [-1, 1]) {
              for (let k = 1; k <= 3; k++) {
                const nx = x + d * k;
                if (!clear(nx, hover)) break;
                if (stand(nx, hover)) {
                  add(nx, hover);
                  break;
                }
                if (tile(nx, hover) === T.FAN || tile(nx, hover - 1) === T.FAN) {
                  ride(nx, hover);
                  break;
                }
                fall(nx, hover + 1);
              }
            }
          }
          const sp = level.spawns[element];
          const sx = Math.floor((sp.x + P.CHAR.width / 2) / P.TILE);
          const sy = Math.floor((sp.y + P.CHAR.height - 1) / P.TILE);
          if (!stand(sx, sy)) errors.push(`${element} spawn (${sx},${sy}) is not on solid ground`);
          add(sx, sy);
          const maxUp = boost ? 4 : 3;
          while (queue.length) {
            const [x, y] = queue.shift();
            if (platFloor.has(`${x},${y + 1}`) && !solid(x, y + 1)) {
              for (let yy = 1; yy < level.height - 1; yy++) if (platFloor.has(`${x},${yy + 1}`)) add(x, yy);
              fall(x, y + 1);
            }
            for (const d of [-1, 1]) {
              const nx = x + d;
              if (clear(nx, y)) {
                if (stand(nx, y)) add(nx, y);
                else if (fanAt(nx, y)) ride(nx, y);
                else for (let k = 0; k <= 2; k++) {
                  if (!clear(x + d * (1 + k), y)) break;
                  fall(x + d * (1 + k), y);
                }
              }
              for (let dy = 0; dy <= maxUp; dy++) {
                let headroom = true;
                for (let k = 1; k <= dy + 1; k++) if (!empty(x, y - k)) headroom = false;
                if (!headroom) break;
                for (let dx = 1; dx <= REACH[dy]; dx++) {
                  const tx = x + d * dx, ty = y - dy;
                  if (!empty(tx, ty) || !empty(tx, ty - 1)) break;
                  if (stand(tx, ty)) add(tx, ty);
                  else if (fanAt(tx, ty)) ride(tx, ty);
                  else if (dy === 0) fall(tx, ty);
                }
              }
            }
          }
          return { nodes: seen, fanCells };
        }
        function gemReachable(g, r) {
          if (r.fanCells.has(`${g.tx},${g.ty}`)) return true;
          for (const k of r.nodes) {
            const [x, y] = k.split(",").map(Number);
            if (Math.abs(x - g.tx) <= 2 && g.ty >= y - 3 && g.ty <= y) return true;
          }
          return false;
        }
        const result = {};
        for (const el of ["fire", "water"]) {
          const coop = reach(el, { boost: true, gatesSolid: false });
          const solo = reach(el, { boost: false, gatesSolid: false });
          const locked = reach(el, { boost: true, gatesSolid: true });
          result[el] = coop;
          const e = level.exits[el];
          const ek = `${e.tx},${e.ty}`;
          if (!coop.nodes.has(ek)) errors.push(`${el} exit (${e.tx},${e.ty}) unreachable`);
          else {
            if (!solo.nodes.has(ek)) info.push(`${el} needs a partner boost`);
            if (locked.nodes.has(ek) && level.gates.length) info.push(`${el} exit reachable without opening any gate`);
          }
          level.gems.forEach((g) => {
            if (g.el === el && !gemReachable(g, coop)) errors.push(`${el} gem (${g.tx},${g.ty}) unreachable`);
          });
        }
        const triggers = [...level.plates.map((p) => ["plate", p]), ...level.levers.map((l) => ["lever", l])];
        for (const [kind, t] of triggers) {
          const k = `${t.tx},${t.ty}`;
          if (!result.fire.nodes.has(k) && !result.water.nodes.has(k)) errors.push(`${kind} ch${t.ch} at (${t.tx},${t.ty}) unreachable`);
          if (!level.gates.some((g) => g.ch === t.ch)) errors.push(`${kind} ch${t.ch} controls no gate`);
        }
        for (const g of level.gates) {
          if (!triggers.some(([, t]) => t.ch === g.ch)) errors.push(`gate ch${g.ch} has no plate or lever`);
        }
        for (const el of ["fire", "water"]) {
          const e = level.exits[el];
          if (!P.isSolid(level, e.tx, e.ty + 1)) errors.push(`${el} exit has no floor`);
        }
        return { errors, info, reach: { fire: result.fire.nodes, water: result.water.nodes } };
      }
      module.exports = { analyse };
      if (__require.main === module) {
        const fs = __require("fs");
        const path = require_path();
        const dir = path.join("/", "..", "levels");
        const files = process.argv.slice(2).length ? process.argv.slice(2) : fs.readdirSync(dir).filter((f) => /^\d{2}-.*\.json$/.test(f)).sort().map((f) => path.join(dir, f));
        let bad = 0;
        for (const f of files) {
          const def = JSON.parse(fs.readFileSync(f, "utf8"));
          let r;
          try {
            r = analyse(def);
          } catch (e) {
            r = { errors: [e.message], info: [] };
          }
          const tag = r.errors.length ? "FAIL" : "ok  ";
          if (r.errors.length) bad++;
          console.log(`${tag} ${path.basename(f)}  ${def.name}${r.info.length ? `  [${r.info.join("; ")}]` : ""}`);
          for (const e of r.errors) console.log(`       - ${e}`);
        }
        process.exitCode = bad ? 1 : 0;
      }
    }
  });

  // games/fire-and-water/src/challenge.js
  var require_challenge = __commonJS({
    "games/fire-and-water/src/challenge.js"(exports, module) {
      var P = require_physics();
      var B = require_bonuses();
      var E = require_enemies();
      var ROLES = ["fire", "water"];
      var STAGES = ["room", "room", "room", "room", "boss1", "room", "room", "room", "room", "boss2"];
      var HEARTS = { start: 5, max: 8 };
      var HEART_PICKUP = { below: 3, w: 20, h: 18 };
      var GUARDIAN_SECONDS = 1;
      var LAST_CHANCE_SECONDS = 5;
      var { ACID, WEATHER, MIMIC } = E;
      var GUN = { speed: 480, range: 5 * 24, size: 8 };
      var PATROL = { size: 20, speed: 45, minRun: 3 };
      var BOMBER = { w: 30, h: 18, speed: 80, cooldown: 1.2, gravity: 900, size: 10 };
      var BURROW = { hideMin: 5, hideMax: 10, warn: 2, out: 0.6, radius: 1.5 * 24 };
      var CHARGER = { size: 22, sight: 6 * 24, height: 1.5 * 24, charge: 1.6, back: 0.35, maxRun: 10 * 24, tired: 5, minRun: 5 };
      var SHOOTER = { period: 1.6, speed: 200, size: 10 };
      var CHEST = { chance: 0.5, rare: 0.1, rarePlatform: 0.7, w: 20, h: 16 };
      var FAKE_CHEST = { chance: 0.25 };
      var UNDERGROUND = { depths: [5, 10], maxDist: 16 };
      var ROOMS_3_4 = [11, 16, 22, 25, 26, 27, 30, 31, 32, 35, 36, 37];
      var LEAF = { near: 24, shake: 1, rest: 2, speed: 230 };
      var LIFESTEAL = 0.3;
      var OAK = require_boss_1_oak();
      var BOSS_DEFS = {
        boss1: [require_boss_1(), require_boss_1b(), require_boss_1c()],
        boss2: [require_boss_2()]
      };
      var T = P.TILE;
      function rng(seed) {
        let a = seed >>> 0;
        return () => {
          a = a + 1831565813 >>> 0;
          let t = a;
          t = Math.imul(t ^ t >>> 15, t | 1);
          t ^= t + Math.imul(t ^ t >>> 7, t | 61);
          return ((t ^ t >>> 14) >>> 0) / 4294967296;
        };
      }
      var pickN = (rand, arr, n) => {
        const a = arr.slice();
        for (let i = a.length - 1; i > 0; i--) {
          const j = Math.floor(rand() * (i + 1));
          [a[i], a[j]] = [a[j], a[i]];
        }
        return a.slice(0, n);
      };
      function createRun(seed = Math.random() * 2 ** 32 >>> 0) {
        return {
          seed,
          rand: rng(seed),
          stage: -1,
          hearts: HEARTS.start,
          maxHearts: HEARTS.max,
          items: [],
          // team inventory: { uid, id, ready, spent, coolT }
          personal: { fire: [], water: [] },
          // each player's own items, same shape
          nextUid: 1,
          equip: { fire: null, water: null },
          // uid of the active item in each player's ✦ slot
          equip2: { fire: null, water: null },
          // second slot (Dual Wield)
          ghost: { fire: 0, water: 0 },
          // Last Chance countdown (s): intangible, get back to the start
          lastChanceUsed: false,
          effects: { fire: { cloakT: 0, shieldT: 0 }, water: { cloakT: 0, shieldT: 0 } },
          inElement: { fire: false, water: false },
          // for Element Ward: were you in your element last tick?
          bullets: [],
          // Blaster shots
          used: /* @__PURE__ */ new Set(),
          // campaign levels already played this run
          map: null,
          // the between-rooms screen (votes and picks)
          result: null,
          // 'victory' | 'defeat'
          guardUsed: { fire: false, water: false },
          invuln: { fire: 0, water: 0 },
          time: 0,
          // seconds into the current attempt (enemy clocks)
          enemies: [],
          shots: [],
          acid: null,
          // { next, countdown, burning }
          chest: null,
          // this room's chest: { x, y, w, h, rare, open }
          solidUsed: { fire: false, water: false }
          // Solidify: first own pool this attempt done
        };
      }
      var span = (a, b) => Array.from({ length: b - a }, (_, k) => a + k);
      function pickLevel(run, levels, fits = null) {
        let pool = run.stage < 2 ? span(0, 16) : run.stage < 4 ? ROOMS_3_4.map((n) => levels.findIndex((l) => parseInt(l.id, 10) === n)).filter((i2) => i2 >= 0) : span(16, 48);
        pool = pool.filter((i2) => i2 < levels.length);
        let options = pool.filter((i2) => !run.used.has(i2));
        if (fits) {
          options = options.filter((i2) => fits(levels[i2]));
          if (!options.length) return -1;
        }
        const i = options.length ? options[Math.floor(run.rand() * options.length)] : pool[0] ?? 0;
        run.used.add(i);
        return i;
      }
      function sentrySpots(level, ug = null) {
        const busy = ug ? ug.busy.slice() : [];
        const mark = (tx, ty, r = 4) => busy.push({ tx, ty, r });
        const sp = (s) => ({ tx: Math.floor((s.x + 10) / T), ty: Math.floor((s.y + 29) / T) });
        for (const el of ROLES) {
          const s = sp(level.spawns[el]);
          mark(s.tx, s.ty, 5);
          mark(level.exits[el].tx, level.exits[el].ty, 4);
        }
        for (const o of [...level.plates, ...level.levers, ...level.boxes]) mark(o.tx, o.ty, 3);
        for (const g of level.gates) for (let y = g.ty; y < g.ty + g.th; y++) for (let x = g.tx; x < g.tx + g.tw; x++) mark(x, y, 2);
        for (const p of level.pulleys) for (const s of [p.a, p.b]) for (let i = 0; i < p.tw; i++) mark(s.tx + i, s.ty, 3);
        const solid = (x, y) => P.tileAt(level, x, y) === P.T.SOLID;
        const empty = (x, y) => P.tileAt(level, x, y) === P.T.EMPTY;
        const spots = [];
        for (let y = 2; y < (ug ? ug.top : level.height - 1); y++) {
          for (let x = 2; x < level.width - 2; x++) {
            if (!empty(x, y) || !solid(x, y + 1)) continue;
            if (!(solid(x - 1, y + 1) && solid(x + 1, y + 1) && empty(x - 1, y) && empty(x + 1, y))) continue;
            let open = true;
            for (let k = 1; k <= 3; k++) for (let dx = -1; dx <= 1; dx++) if (!empty(x + dx, y - k)) open = false;
            if (!open) continue;
            if (busy.some((b) => Math.abs(b.tx - x) <= b.r && Math.abs(b.ty - y) <= b.r)) continue;
            spots.push({ tx: x, ty: y });
          }
        }
        return spots;
      }
      function withPools(def) {
        const level = P.parseLevel(def);
        const has = (type) => level.tiles.some((t) => t === type);
        const rows = def.rows.slice();
        const set = (tx, ty, str) => {
          rows[ty] = rows[ty].slice(0, tx) + str + rows[ty].slice(tx + str.length);
        };
        let changed = false;
        for (const [el, type, ch] of [["fire", P.T.LAVA, "L"], ["water", P.T.WATER, "~"]]) {
          if (has(type)) continue;
          const corner = poolCorners(P.parseLevel({ ...def, rows }), el)[0];
          if (corner) {
            set(corner.tx, corner.ty + 1, ch);
            changed = true;
          }
        }
        return changed ? { ...def, rows } : def;
      }
      function poolCorners(level, el) {
        const solid = (x, y) => P.tileAt(level, x, y) === P.T.SOLID;
        const empty = (x, y) => P.tileAt(level, x, y) === P.T.EMPTY;
        const ground = (x, y) => [P.T.SOLID, P.T.LAVA, P.T.WATER, P.T.ACID].includes(P.tileAt(level, x, y));
        const floor = (x, y) => empty(x, y) && ground(x, y + 1);
        const wall = (x, y) => solid(x, y) && solid(x, y - 1);
        const sp = (s) => ({ tx: Math.floor((s.x + 10) / T), ty: Math.floor((s.y + 29) / T) });
        const other = el === "fire" ? "water" : "fire";
        const things = [
          ...ROLES.map((r) => sp(level.spawns[r])),
          ...ROLES.map((r) => level.exits[r]),
          ...level.plates,
          ...level.levers,
          ...level.boxes
        ];
        const out = [];
        for (const g of [[sp(level.spawns[el]), sp(level.spawns[other])], [level.exits[el], level.exits[other]]]) {
          for (const a of g) {
            for (const dir of [-1, 1]) {
              const tiles = [];
              let x = a.tx + dir;
              for (; Math.abs(x - a.tx) <= 8 && floor(x, a.ty); x += dir) tiles.push(x);
              if (!wall(x, a.ty) || !tiles.length) continue;
              const beyond = (t) => g.some((m) => m.ty === a.ty && Math.sign(m.tx - t) === dir);
              const theirs = [sp(level.spawns[other]), level.exits[other]];
              const besideTheirs = (t) => theirs.some((m) => m.ty === a.ty && Math.abs(m.tx - t) <= 1);
              for (const t of tiles.reverse()) {
                if (solid(t, a.ty + 1) && !beyond(t) && !besideTheirs(t) && !things.some((o) => o.tx === t && o.ty === a.ty)) out.push({ tx: t, ty: a.ty });
              }
            }
          }
        }
        return out;
      }
      var hasChests = (run) => STAGES[run.stage] === "room" && run.stage !== 0;
      function busyTiles(level, extra = []) {
        const sp = (s) => ({ tx: Math.floor((s.x + 10) / T), ty: Math.floor((s.y + 29) / T) });
        const out = extra.slice();
        for (const el of ROLES) {
          out.push({ ...sp(level.spawns[el]), r: 3 }, { ...level.exits[el], r: 3 });
        }
        for (const o of [...level.plates, ...level.levers, ...level.boxes, ...level.gems]) out.push({ tx: o.tx, ty: o.ty, r: 1 });
        for (const g of level.gates) for (let y = g.ty; y < g.ty + g.th; y++) for (let x = g.tx; x < g.tx + g.tw; x++) out.push({ tx: x, ty: y, r: 1 });
        return out;
      }
      var nearBusy = (busy, x, y) => busy.some((b) => Math.abs(b.tx - x) <= b.r && Math.abs(b.ty - y) <= b.r);
      function chestPlatform(run, def) {
        const level = P.parseLevel(def);
        const empty = (x, y) => P.tileAt(level, x, y) === P.T.EMPTY;
        const shafts = /* @__PURE__ */ new Set();
        for (const p of level.pulleys) for (const s of [p.a, p.b]) for (let i = -1; i <= p.tw; i++) shafts.add(s.tx + i);
        const busy = busyTiles(level);
        const spots = [];
        for (let y = 4; y <= Math.floor(level.height / 2); y++) {
          for (let x = 3; x + 5 < level.width - 1; x++) {
            let ok = true;
            for (let yy = y - 3; yy <= y + 2 && ok; yy++) for (let xx = x - 2; xx <= x + 4 && ok; xx++) {
              if (!empty(xx, yy) || shafts.has(xx) || nearBusy(busy, xx, yy)) ok = false;
            }
            if (ok) spots.push({ x, y });
          }
        }
        if (!spots.length) return null;
        const top = Math.min(...spots.map((s) => s.y));
        const high = spots.filter((s) => s.y <= top + 2);
        const at = high[Math.floor(run.rand() * high.length)];
        const rows = def.rows.slice();
        rows[at.y] = rows[at.y].slice(0, at.x) + "###" + rows[at.y].slice(at.x + 3);
        return { def: { ...def, rows }, chest: chestAt(at.x + 1, at.y - 1, true) };
      }
      function chestFloor(run, level, enemies, extra = []) {
        const empty = (x, y) => P.tileAt(level, x, y) === P.T.EMPTY;
        const busy = busyTiles(level, extra);
        const spots = [];
        for (let y = 2; y < level.height - 1; y++) for (let x = 1; x < level.width - 1; x++) {
          if (!empty(x, y) || !empty(x, y - 1) || !P.isSolid(level, x, y + 1) || nearBusy(busy, x, y)) continue;
          const r = { x: (x - 2) * T, y: (y - 2) * T, w: 5 * T, h: 4 * T };
          if (enemies.some((e) => e.x !== void 0 && e.y !== void 0 && overlaps(r, { x: e.x ?? e.x0, y: e.y, w: e.w || T, h: e.h || T }))) continue;
          spots.push({ x, y });
        }
        if (!spots.length) return null;
        const at = spots[Math.floor(run.rand() * spots.length)];
        return at;
      }
      function underground(run, def, N = 10) {
        const src = def.rows, H = src.length, W = src[0].length;
        for (let y = 1; y <= N; y++) if (src[y] !== src[N + 1] || !/^[#.]+$/.test(src[y])) return null;
        const reach = (o) => o.type === "pulley" ? Math.max(o.travel || 4, -(o.min ?? 0), o.max ?? 0) : 0;
        const objs = def.objects || [];
        if (objs.some((o) => ["at", "a", "b"].some((k) => o[k] && o[k][1] - reach(o) <= N))) return null;
        const level = P.parseLevel(def);
        const busy = busyTiles(level);
        for (const p of level.pulleys) for (const s of [p.a, p.b]) for (let i = -1; i <= p.tw; i++) busy.push({ tx: s.tx + i, ty: H - 3, r: 0 });
        let site = null;
        for (const r of ROLES) {
          const sx = Math.floor((level.spawns[r].x + 10) / T), sy = Math.floor((level.spawns[r].y + 29) / T);
          if (sy !== H - 3) continue;
          for (let x2 = 2; x2 + 2 <= W - 5; x2++) {
            const d = Math.abs(x2 + 0.5 - sx);
            if (d > UNDERGROUND.maxDist || site && site.d <= d) continue;
            let ok = true;
            for (let xx = x2 - 1; xx <= x2 + 2 && ok; xx++) if (src[H - 2][xx] !== "#" || src[H - 1][xx] !== "#") ok = false;
            for (let xx = x2; xx <= x2 + 1 && ok; xx++) for (const y of [sy, sy - 1]) if (src[y][xx] !== "." || nearBusy(busy, xx, y)) ok = false;
            if (ok) site = { x: x2, d };
          }
        }
        if (!site) return null;
        const x = site.x;
        const deep = N >= 10, reachOut = deep ? 6 : 3;
        let dir = x + 1 < W / 2 ? 1 : -1;
        if (dir > 0 && x + reachOut > W - 5) dir = -1;
        if (dir < 0 && x + 1 - reachOut < 1) return null;
        const rows = [src[0], ...src.slice(N + 1)];
        const top = rows.length;
        while (rows.length < H - 1) rows.push("#" + ".".repeat(W - 2) + "#");
        rows.push("#".repeat(W));
        const set = (tx, ty, str) => {
          rows[ty] = rows[ty].slice(0, tx) + str + rows[ty].slice(tx + str.length);
        };
        set(x, top - 2, "..");
        set(x, top - 1, "..");
        const ledge = dir > 0 ? x : x + 1, s1 = dir > 0 ? x + 1 : x - 2, s2 = deep ? dir > 0 ? x + 4 : x - 5 : null;
        set(ledge, top, "#");
        set(s1, top + 3, "###");
        if (deep) set(s2, top + 6, "###");
        const last = deep ? s2 : s1;
        const lo = Math.min(x, last), hi = Math.max(x + 1, last + 2);
        if (lo > 1) for (let y = top; y < H - 1; y++) set(1, y, "#".repeat(lo - 1));
        if (dir > 0) for (let y = top + 1; y < H - 1; y++) set(ledge, y, "#");
        const [a, b] = [hi + 2, W - 5];
        const len = b - a + 1;
        if (len < 8) return null;
        const pools = run.rand() < 0.5 ? ["LL", "~~"] : ["~~", "LL"];
        const px = [a + Math.floor(len / 3) - 1, a + Math.floor(2 * len / 3) - 1];
        set(px[0], H - 1, pools[0]);
        set(px[1], H - 1, pools[1]);
        const blocked = /* @__PURE__ */ new Set([px[0], px[0] + 1, px[1], px[1] + 1, ...deep ? [] : [s1, s1 + 1, s1 + 2]]);
        for (let c = 1; c < (dir > 0 ? lo + 1 : lo); c++) blocked.add(c);
        const runs = [];
        for (let c = 1, start2 = null; c <= W - 1; c++) {
          const open = c <= W - 2 && !blocked.has(c);
          if (open && start2 === null) start2 = c;
          if (!open && start2 !== null) {
            if (c - start2 >= PATROL.minRun) runs.push([start2, c - 1]);
            start2 = null;
          }
        }
        runs.sort((p, q) => q[1] - q[0] - (p[1] - p[0]));
        const walkers = runs.slice(0, 2).map(([s0, e]) => {
          const x0 = s0 * T, x1 = (e + 1) * T - PATROL.size;
          return { type: "patrol", x0, x1, x: x0 + run.rand() * (x1 - x0), y: (H - 1) * T - PATROL.size, w: PATROL.size, h: PATROL.size, speed: PATROL.speed };
        });
        const busyOut = [];
        for (let xx = x - 1; xx <= x + 2; xx++) busyOut.push({ tx: xx, ty: top - 3, r: 2 });
        for (let yy = top; yy < H; yy++) for (let xx = lo; xx <= hi; xx++) busyOut.push({ tx: xx, ty: yy, r: 1 });
        for (const p of px) for (let k = 0; k < 2; k++) busyOut.push({ tx: p + k, ty: H - 2, r: 0 });
        const objects = objs.map((o) => {
          const c = { ...o };
          for (const k of ["at", "a", "b"]) if (o[k]) c[k] = [o[k][0], o[k][1] - N];
          return c;
        });
        const lx = W - 3;
        const gateAt = (y) => objects.some((o) => o.type === "gate" && lx >= o.at[0] && lx < o.at[0] + (o.size || [1, 1])[0] && y >= o.at[1] && y < o.at[1] + (o.size || [1, 1])[1]);
        const clear = (y) => !"#LA~X".includes(rows[y][lx]) && !gateAt(y);
        if (rows[top - 2][lx] !== "#" || rows[top - 1][lx] !== "#" || !clear(top - 3) || !clear(top - 4)) return null;
        objects.push({ type: "ladder", at: [lx, top - 2], h: H - 1 - (top - 2) });
        busyOut.push({ tx: lx, ty: top - 3, r: 2 }, { tx: lx, ty: H - 2, r: 1 });
        return { def: { ...def, rows, objects }, top, depth: N, busy: busyOut, walkers, shaft: { x, dir, ledge, s1, s2 }, ladder: { tx: lx, top: top - 2 } };
      }
      var fitsCache = /* @__PURE__ */ new Map();
      function fitsUnderground(def, depth) {
        const key = `${def.id}|${depth}|${def.rows.join("")}`;
        if (!fitsCache.has(key)) fitsCache.set(key, !!underground({ rand: () => 0.5 }, def, depth));
        return fitsCache.get(key);
      }
      var chestAt = (tx, ty, rare) => ({ x: tx * T + (T - CHEST.w) / 2, y: (ty + 1) * T - CHEST.h, w: CHEST.w, h: CHEST.h, rare, open: false });
      function enemySpecs(run, kind, level, def = {}, ug = null) {
        if (kind === "boss1" && def.boss && def.boss.type === "oak") {
          return E.leafClumps(level).map((cells, clump) => {
            const xs = cells.map((c) => c.tx), ys = cells.map((c) => c.ty);
            const x0 = Math.min(...xs), y0 = Math.min(...ys);
            return { type: "leaf", clump, x: x0 * T, y: y0 * T, w: (Math.max(...xs) - x0 + 1) * T, h: (Math.max(...ys) - y0 + 1) * T };
          });
        }
        if (kind === "boss1") {
          const b = def.boss || { flyer: { x0: 4, x1: 36, y: 9.5, amp: 3 }, walker: { x0: 6, x1: 33, x: 6 } };
          return [
            { type: "flyer", x0: b.flyer.x0 * T, x1: b.flyer.x1 * T, y: b.flyer.y * T, amp: b.flyer.amp * T, speed: 95, w: 34, h: 24 },
            { type: "walker", x0: b.walker.x0 * T, x1: b.walker.x1 * T, x: b.walker.x * T, floor: 21 * T, speed: 70, size0: 22, size1: 72, grow: 15 }
          ];
        }
        if (kind === "boss2") {
          return [{ type: "shooter", x: 19.5 * T - 14, y: 1.2 * T, w: 28, h: 22 }, { type: "acid" }];
        }
        if (run.stage === 0) return [];
        const spots = sentrySpots(level, ug);
        if (run.stage < 4) {
          const sentries = sentrySpecs(run, spots, 1 + Math.floor(run.rand() * 2));
          const at = sentries.map((e) => ({ tx: Math.floor(e.x / T), ty: Math.round((e.y + 18) / T) - 1 }));
          const free = spots.filter((s) => !at.some((a) => a.ty === s.ty && Math.abs(a.tx - s.tx) <= 2));
          const walkers = patrolSpecs(run, free, run.rand() < 0.5 ? 1 : 0);
          return sentries.concat(walkers, ug ? ug.walkers : []);
        }
        const count = 2 + Math.floor(run.rand() * 2);
        const types = ["sentry", "patrol", "burrower", "mimic", "charger"];
        const type = types[Math.floor(run.rand() * types.length)];
        let specs = [];
        if (type === "patrol") specs = patrolSpecs(run, spots, count);
        else if (type === "burrower") specs = [{ type: "burrower", w: 30, h: 26 }];
        else if (type === "mimic") specs = sentrySpecs(run, spots, count).map((e) => ({ type: "mimic", x: e.x - 3, y: e.y - 6, w: T, h: T }));
        else if (type === "charger") specs = chargerSpecs(run, spots, Math.max(1, count - 1));
        if (!specs.length) specs = sentrySpecs(run, spots, count);
        if (run.stage >= 5) {
          const lane = bomberLane(level);
          if (lane) specs.push({ type: "bomber", ...lane, w: BOMBER.w, h: BOMBER.h, speed: BOMBER.speed, x: run.rand() < 0.5 ? lane.x0 : lane.x1 });
        }
        return specs;
      }
      var BOMBER_MIN_RUN = 6;
      function bomberLane(level) {
        for (let ty = 1; ty <= Math.floor(level.height / 2); ty++) {
          let best = null, start2 = null;
          for (let tx = 1; tx <= level.width - 1; tx++) {
            const open = tx < level.width - 1 && !P.isSolid(level, tx, ty);
            if (open && start2 === null) start2 = tx;
            if (!open && start2 !== null) {
              if (!best || tx - start2 > best.len) best = { tx0: start2, len: tx - start2 };
              start2 = null;
            }
          }
          if (best && best.len >= BOMBER_MIN_RUN) {
            return { x0: best.tx0 * T, x1: (best.tx0 + best.len) * T - BOMBER.w, y: ty * T + (T - BOMBER.h) / 2 };
          }
        }
        return null;
      }
      function sentrySpecs(run, spots, count) {
        const chosen = [];
        for (const s of pickN(run.rand, spots, spots.length)) {
          if (chosen.length >= count) break;
          if (chosen.some((c) => Math.abs(c.tx - s.tx) < 5 && c.ty === s.ty)) continue;
          chosen.push(s);
        }
        return chosen.map((s) => ({ type: "sentry", x: s.tx * T + 3, y: (s.ty + 1) * T - 18, w: 18, h: 18 }));
      }
      function chargerSpecs(run, spots, count) {
        return floorRuns(spots, CHARGER.minRun).length ? pickN(run.rand, floorRuns(spots, CHARGER.minRun), count).map((r) => {
          const x = (r.tx0 + Math.floor((r.tx1 - r.tx0) / 2)) * T + 1;
          return { type: "charger", x, y: (r.ty + 1) * T - CHARGER.size, w: CHARGER.size, h: CHARGER.size };
        }) : [];
      }
      function floorRuns(spots, min) {
        const key = new Set(spots.map((s) => `${s.tx},${s.ty}`));
        const runs = [];
        for (const s of spots) {
          if (key.has(`${s.tx - 1},${s.ty}`)) continue;
          let end = s.tx;
          while (key.has(`${end + 1},${s.ty}`)) end++;
          if (end - s.tx + 1 >= min) runs.push({ ty: s.ty, tx0: s.tx, tx1: end });
        }
        return runs;
      }
      function patrolSpecs(run, spots, count) {
        const key = new Set(spots.map((s) => `${s.tx},${s.ty}`));
        const runs = [];
        for (const s of spots) {
          if (key.has(`${s.tx - 1},${s.ty}`)) continue;
          let end = s.tx;
          while (key.has(`${end + 1},${s.ty}`)) end++;
          if (end - s.tx + 1 >= PATROL.minRun) runs.push({ ty: s.ty, tx0: s.tx, tx1: end });
        }
        return pickN(run.rand, runs, count).map((r) => {
          const x0 = r.tx0 * T, x1 = (r.tx1 + 1) * T - PATROL.size;
          return { type: "patrol", x0, x1, x: x0 + run.rand() * (x1 - x0), y: (r.ty + 1) * T - PATROL.size, w: PATROL.size, h: PATROL.size, speed: PATROL.speed };
        });
      }
      var weatherCache = /* @__PURE__ */ new Map();
      function weatherOptions(def) {
        const key = def.id + "|" + def.rows.join("");
        if (weatherCache.has(key)) return weatherCache.get(key);
        const level = P.parseLevel(def);
        const { reach } = require_levelcheck().analyse(def);
        const cells = (el) => [...reach[el]].map((k) => k.split(",").map(Number));
        const drought = cells("water").some(([x, y]) => P.tileAt(level, x, y + 1) === P.T.WATER);
        const covered2 = (x, y) => {
          for (let yy = 1; yy <= y - 2; yy++) if (P.isSolid(level, x, yy)) return true;
          return false;
        };
        const rain = cells("fire").some(([x, y]) => covered2(x, y));
        const lowest = Math.max(...cells("fire").concat(cells("water")).map(([, y]) => y));
        const top = lowest + 1 - WEATHER.depth;
        const flood = ROLES.every((el) => cells(el).some(([, y]) => y + 1 <= top)) ? top * T : null;
        const out = { drought, rain, flood };
        weatherCache.set(key, out);
        return out;
      }
      function rollWeather(run, def) {
        if (run.stage < 5) return null;
        const kind = ["none", "drought", "rain", "flood"][Math.floor(run.rand() * 4)];
        const seed = Math.floor(run.rand() * 2 ** 31);
        const opts = weatherOptions(def);
        if (kind === "none" || !opts[kind]) return null;
        return { kind, floodY: opts.flood, rand: rng(seed) };
      }
      function resetWeather(room) {
        const w = room.weatherDef;
        if (!w) {
          room.run.weather = null;
          return;
        }
        const gap = WEATHER.firstMin + w.rand() * (WEATHER.firstMax - WEATHER.firstMin);
        room.run.weather = { kind: w.kind, floodY: w.floodY, state: "idle", t: 0, dur: gap, level: room.level.pxHeight };
      }
      var covered = (room, b) => blockedRects(room, { x: b.x + P.CHAR.width / 2 - 4, y: T, w: 8, h: Math.max(0, b.y - T) }).length > 0;
      function updateWeather(room, dt, hits) {
        const run = room.run, w = run.weather;
        if (!w) return;
        const gap = () => WEATHER.gapMin + room.weatherDef.rand() * (WEATHER.gapMax - WEATHER.gapMin);
        if (E.stepWeather(w, dt, room.level.pxHeight, gap) === "lead") room.events.push({ type: "weather", kind: w.kind });
        if (w.state !== "strike") return;
        const umbrella = teamCount(run, "umbrella") > 0;
        for (const r of ROLES) {
          const b = room.players[r].body;
          if (umbrella && w.kind !== "flood") continue;
          if (w.kind === "drought" && r === "water" && !onOwnPool(room.level, b, "water")) hits.push({ role: r, cause: "drought" });
          if (w.kind === "rain" && r === "fire" && !covered(room, b)) hits.push({ role: r, cause: "rain" });
          if (w.kind === "flood" && !b.acidImmune && b.y + P.CHAR.height > w.level + 2) hits.push({ role: r, cause: "flood" });
        }
      }
      function resetEnemies(room) {
        const run = room.run;
        run.time = 0;
        run.shots = [];
        run.bullets = [];
        run.acid = null;
        run.enemies = room.enemySpecs.filter((e) => e.type !== "acid").map((e, i) => ({ ...e, id: i, stunT: 0, dead: false, dir: 1, x: e.x ?? e.x0, size: e.size0, yNow: e.y }));
        run.shotId = 0;
        room.state.blocks = [];
        for (const e of run.enemies) {
          if (e.type === "mimic") {
            e.block = { x: e.x, y: e.y, w: e.w, h: e.h };
            room.state.blocks.push(e.block);
            e.shakeT = run.rand() * MIMIC.shakeEvery;
          }
          if (e.type === "leaf") {
            Object.assign(e, { mode: "idle", t: 0, rest: 0, target: null });
            E.move(e, 0, 0, room.level, room.state);
          }
          if (e.type === "burrower") {
            e.phase = "hidden";
            e.t = BURROW.hideMin * 0.6;
            e.x = 0;
            e.y = 0;
          }
          if (e.type === "charger") {
            Object.assign(e, { mode: "ready", homeX: e.x, vx: 0, vy: 0, onGround: false, coyoteT: 0, bufferT: 0, w: CHARGER.size, h: CHARGER.size });
          }
        }
        if (room.enemySpecs.some((e) => e.type === "acid")) run.acid = { next: ACID.firstAt, countdown: 0, burning: 0 };
        resetWeather(room);
      }
      var shrink = (r, by) => ({ x: r.x + by, y: r.y + by, w: r.w - 2 * by, h: r.h - 2 * by });
      var overlaps = (a, b) => a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
      var charRect = (b) => ({ x: b.x, y: b.y, w: P.CHAR.width, h: P.CHAR.height });
      var { enemyRect, liveRect } = E;
      function updateEnemies(room, dt) {
        const run = room.run;
        const playerDt = dt;
        dt *= Math.pow(0.75, teamCount(run, "slowtime"));
        run.time += dt;
        lastChanceTick(room, playerDt);
        for (const r of ROLES) {
          run.invuln[r] = Math.max(0, run.invuln[r] - playerDt);
          run.effects[r].cloakT = Math.max(0, run.effects[r].cloakT - playerDt);
          run.effects[r].shieldT = Math.max(0, run.effects[r].shieldT - playerDt);
        }
        for (const it of allItems(run)) if (it.coolT > 0) it.coolT = Math.max(0, it.coolT - playerDt);
        const cloaked = (r) => run.effects[r].cloakT > 0;
        for (const r of ROLES) {
          const inside = onOwnPool(room.level, room.players[r].body, r);
          const wards = run.personal[r].filter((i) => i.id === "ward").length;
          if (inside && !run.inElement[r] && wards) {
            run.effects[r].shieldT = Math.max(run.effects[r].shieldT, wards);
            room.events.push({ type: "ward", role: r, seconds: wards });
          }
          run.inElement[r] = inside;
          if (inside && !run.solidUsed[r] && run.personal[r].some((i) => i.id === "solidify")) {
            run.solidUsed[r] = true;
            harden(room, room.players[r].body, r);
            room.events.push({ type: "solidify", role: r });
          }
          const hp = shownHeart(run);
          if (hp && overlaps(charRect(room.players[r].body), hp)) {
            hp.taken = true;
            heal(room, 1, "heart");
          }
          const c = run.chest;
          if (c && !c.open && overlaps(charRect(room.players[r].body), c)) {
            c.open = true;
            room.events.push({ type: "chest", role: r, rare: c.rare });
          }
        }
        for (const e of run.enemies) {
          if (e.dead) continue;
          if (!E.move(e, dt, run.time, room.level, room.state)) continue;
          if (e.type === "bomber") {
            const cx = e.x + e.w / 2;
            const below = ROLES.filter((r) => !cloaked(r)).some((r) => {
              const b = room.players[r].body;
              return Math.abs(b.x + P.CHAR.width / 2 - cx) < 12 && b.y > e.y;
            });
            if (below && e.cool === 0) {
              e.cool = BOMBER.cooldown;
              run.shots.push({ id: ++run.shotId, x: cx - BOMBER.size / 2, y: e.y + e.h, vx: 0, vy: 40, g: BOMBER.gravity, kind: "bomb" });
            }
          } else if (e.type === "burrower") {
            e.t -= dt;
            if (e.phase === "hidden" && e.t <= 0) {
              const targets = ROLES.filter((r) => !cloaked(r) && onRealGround(room, room.players[r].body));
              if (!targets.length) {
                e.t = 0.5;
                continue;
              }
              const b = room.players[targets[Math.floor(run.rand() * targets.length)]].body;
              e.x = b.x + P.CHAR.width / 2 - e.w / 2;
              e.y = b.y + P.CHAR.height - e.h;
              e.phase = "warning";
              e.t = BURROW.warn;
            } else if (e.phase === "warning" && e.t <= 0) {
              e.phase = "out";
              e.t = BURROW.out;
              room.events.push({ type: "burrow" });
            } else if (e.phase === "out" && e.t <= 0) {
              e.phase = "hidden";
              e.t = BURROW.hideMin + run.rand() * (BURROW.hideMax - BURROW.hideMin);
            }
          } else if (e.type === "charger") {
            stepCharger(room, e, dt, cloaked);
          } else if (e.type === "leaf") {
            stepLeaf(room, e, dt, cloaked);
          } else if (e.type === "shooter") {
            e.cool = (e.cool ?? SHOOTER.period) - dt;
            if (e.cool <= 0) {
              e.cool = SHOOTER.period;
              const cx = e.x + e.w / 2, cy = e.y + e.h;
              const targets = ROLES.filter((r) => !cloaked(r)).map((r) => room.players[r].body).map((b) => ({ b, d: Math.hypot(b.x + 10 - cx, b.y + 15 - cy) })).sort((a2, b) => a2.d - b.d);
              if (targets.length) {
                const t = targets[0].b;
                const dx = t.x + 10 - cx, dy = t.y + 15 - cy, d = Math.hypot(dx, dy) || 1;
                run.shots.push({ id: ++run.shotId, x: cx - SHOOTER.size / 2, y: cy, vx: dx / d * SHOOTER.speed, vy: dy / d * SHOOTER.speed });
              }
            }
          }
        }
        run.shots = E.stepShots(run.shots, dt, room.level, room.state);
        run.bullets = E.stepBullets(run.bullets, playerDt, room.level, room.state).filter((b) => {
          const br = { x: b.x, y: b.y, w: GUN.size, h: GUN.size };
          for (const e of run.enemies) {
            if (e.dead || !(e.type === "leaf" ? leafCells(room, e).some((c) => overlaps(br, c)) : overlaps(br, liveRect(e)))) continue;
            if (e.type === "burrower" && e.phase !== "out") continue;
            if (killable(e)) kill(room, e);
            else e.stunT = Math.max(e.stunT, 1.5);
            return false;
          }
          return true;
        });
        const hits = [];
        const a = run.acid;
        if (a) {
          const started = E.stepAcid(a, dt);
          if (started) room.events.push({ type: started });
          if (a.burning > 0) {
            for (const r of ROLES) {
              const p = room.players[r];
              if (p.body.onGround && !p.body.acidImmune) hits.push({ role: r, cause: "acid floor" });
            }
          }
        }
        updateWeather(room, playerDt, hits);
        stomps(room);
        for (const r of ROLES) {
          const cr = shrink(charRect(room.players[r].body), 2);
          if (!cloaked(r) && !(run.ghost[r] > 0)) {
            const p = room.players[r];
            for (const e of run.enemies) {
              if (e.dead || e.stunT > 0) continue;
              if (e.type === "burrower") {
                if (e.phase !== "out") continue;
                const c = { x: e.x + e.w / 2, y: e.y + e.h };
                const me = { x: p.body.x + P.CHAR.width / 2, y: p.body.y + P.CHAR.height / 2 };
                if (Math.hypot(me.x - c.x, me.y - c.y) < BURROW.radius + 12) {
                  hits.push({ role: r, cause: "burrower" });
                  break;
                }
                continue;
              }
              if (e.type === "leaf") {
                if (leafCells(room, e).some((c) => overlaps(cr, c))) {
                  hits.push({ role: r, cause: "leaf" });
                  break;
                }
                continue;
              }
              if (e.type === "mimic") {
                if (teamCount(run, "keeneye")) continue;
                const b = p.body, er = liveRect(e);
                const level = b.y + P.CHAR.height > er.y + 2 && b.y < er.y + er.h;
                const pushRight = p.input.right && Math.abs(b.x + P.CHAR.width - er.x) < 1.5;
                const pushLeft = p.input.left && Math.abs(b.x - (er.x + er.w)) < 1.5;
                if (level && (pushRight || pushLeft)) {
                  hits.push({ role: r, cause: e.chest ? "fakechest" : "mimic" });
                  break;
                }
                continue;
              }
              if (overlaps(cr, shrink(liveRect(e), 2))) {
                hits.push({ role: r, cause: e.type });
                break;
              }
            }
          }
          const umbrella = teamCount(run, "umbrella") > 0;
          for (const sh of run.shots) if (!(umbrella && sh.kind === "bomb") && overlaps(cr, { x: sh.x, y: sh.y, w: SHOOTER.size, h: SHOOTER.size })) {
            hits.push({ role: r, cause: sh.kind === "bomb" ? "bomb" : sh.kind === "leaf" ? "leaf shot" : "shot" });
            break;
          }
        }
        return hits;
      }
      function onRealGround(room, b) {
        if (!b.onGround) return false;
        const feet = b.y + P.CHAR.height;
        if (Math.abs(feet - Math.round(feet / T) * T) > 0.5) return false;
        const ty = Math.round(feet / T);
        const under = { x: b.x, y: feet, w: P.CHAR.width, h: 2 };
        if (room.state.boxes.concat(room.state.blocks || []).some((o) => overlaps(under, o))) return false;
        if (P.platformRects(room.level, room.state).some((o) => overlaps(under, o))) return false;
        const tx0 = Math.floor((b.x + 4) / T), tx1 = Math.floor((b.x + P.CHAR.width - 4) / T);
        for (let tx = tx0; tx <= tx1; tx++) if (P.isSolid(room.level, tx, ty)) return true;
        return false;
      }
      var blockedRects = (room, r) => E.blockedRects(room.level, room.state, r);
      function onOwnPool(level, body, role) {
        if (!body.onGround) return false;
        const own = role === "fire" ? P.T.LAVA : P.T.WATER;
        const ty = Math.round((body.y + P.CHAR.height) / T);
        const tx0 = Math.floor((body.x + 4) / T), tx1 = Math.floor((body.x + P.CHAR.width - 4) / T);
        for (let tx = tx0; tx <= tx1; tx++) if (P.tileAt(level, tx, ty) === own) return true;
        return false;
      }
      function stepCharger(room, e, dt, cloaked) {
        const run = room.run;
        const input = { left: false, right: false };
        if (e.mode === "ready") {
          for (const r of ROLES) {
            if (cloaked(r)) continue;
            const b = room.players[r].body;
            const dx = b.x + P.CHAR.width / 2 - (e.x + e.w / 2);
            const dy = b.y + P.CHAR.height - (e.y + e.h);
            if (Math.abs(dx) < CHARGER.sight && Math.abs(dy) < CHARGER.height) {
              e.mode = "charging";
              e.dir = Math.sign(dx) || 1;
              e.run0 = e.x;
              e.blockedT = 0;
              room.events.push({ type: "charge" });
              break;
            }
          }
        }
        if (e.mode === "charging") {
          e.speedMul = CHARGER.charge;
          input[e.dir > 0 ? "right" : "left"] = true;
        } else if (e.mode === "tired") {
          e.t -= dt;
          if (e.t <= 0) {
            e.mode = "returning";
            e.bestD = Math.abs(e.x - e.homeX);
            e.stuckT = 0;
          }
        } else if (e.mode === "returning") {
          e.speedMul = CHARGER.back;
          const d = e.homeX - e.x;
          if (Math.abs(d) < 2) {
            e.mode = "ready";
            e.vx = 0;
          } else input[d > 0 ? "right" : "left"] = true;
        }
        const x0 = e.x;
        P.stepBody(room.level, e, input, [], dt, room.state);
        if (e.mode === "charging") {
          const blocked = Math.abs(e.x - x0) < 0.2 && Math.abs(e.vx) < 1;
          e.blockedT = blocked ? e.blockedT + dt : 0;
          if (e.blockedT > 0.1 || Math.abs(e.x - e.run0) >= CHARGER.maxRun) {
            e.mode = "tired";
            e.t = CHARGER.tired;
            e.vx = 0;
          }
        } else if (e.mode === "returning") {
          const d = Math.abs(e.x - e.homeX);
          if (d < e.bestD - 0.5) {
            e.bestD = d;
            e.stuckT = 0;
          } else e.stuckT += dt;
          if (e.stuckT > 1) {
            e.mode = "ready";
            e.homeX = e.x;
            e.vx = 0;
          }
        } else if (e.mode === "ready") e.vx = 0;
        void run;
      }
      function leafCells(room, e) {
        const dx = e.dx || 0;
        return E.leafClumps(room.level)[e.clump].map((c) => ({ x: c.tx * T + dx + 2, y: c.ty * T + 2, w: T - 4, h: T - 4 }));
      }
      function stepLeaf(room, e, dt, cloaked) {
        const run = room.run;
        e.rest = Math.max(0, e.rest - dt);
        const cells = leafCells(room, e);
        const centre = (b) => ({ x: b.x + P.CHAR.width / 2, y: b.y + P.CHAR.height / 2 });
        if (e.mode === "shake") {
          e.t -= dt;
          if (e.t > 0) return;
          e.mode = "idle";
          e.rest = LEAF.rest;
          if (cloaked(e.target)) return;
          const c = centre(room.players[e.target].body);
          const from = cells.map((k) => ({ x: k.x + k.w / 2, y: k.y + k.h / 2 })).sort((a, b) => Math.hypot(a.x - c.x, a.y - c.y) - Math.hypot(b.x - c.x, b.y - c.y))[0];
          const dx = c.x - from.x, dy = c.y - from.y, d = Math.hypot(dx, dy) || 1;
          const h2 = SHOOTER.size / 2 + 1;
          const inWood = () => [[-h2, -h2], [h2, -h2], [-h2, h2], [h2, h2]].some(([ox, oy]) => P.isSolid(room.level, Math.floor((from.x + ox) / T), Math.floor((from.y + oy) / T)));
          for (let k = 0; k < 16 && inWood(); k++) {
            from.x += dx / d * T / 4;
            from.y += dy / d * T / 4;
          }
          run.shots.push({ id: ++run.shotId, x: from.x - SHOOTER.size / 2, y: from.y - SHOOTER.size / 2, vx: dx / d * LEAF.speed, vy: dy / d * LEAF.speed, kind: "leaf" });
          room.events.push({ type: "leaf" });
          return;
        }
        if (e.rest > 0) return;
        for (const r of ROLES) {
          if (cloaked(r) || run.ghost[r] > 0) continue;
          const b = room.players[r].body;
          const near = { x: b.x - LEAF.near, y: b.y - LEAF.near, w: P.CHAR.width + 2 * LEAF.near, h: P.CHAR.height + 2 * LEAF.near };
          if (cells.some((k) => overlaps(near, k))) {
            e.mode = "shake";
            e.t = LEAF.shake;
            e.target = r;
            return;
          }
        }
      }
      function stomps(room) {
        const run = room.run;
        for (const r of ROLES) {
          const b = room.players[r].body;
          const feet = b.y + P.CHAR.height;
          const prev = run.prevFeet[r] ?? feet;
          run.prevFeet[r] = feet;
          if (!run.personal[r].some((i) => i.id === "stomp") || feet < prev - 0.01) continue;
          for (const e of run.enemies) {
            if (e.dead || e.type === "leaf" || e.type === "burrower" && e.phase !== "out") continue;
            const er = liveRect(e);
            const across = b.x < er.x + er.w && b.x + P.CHAR.width > er.x;
            if (!across || prev > er.y + 6 || feet < er.y - 2) continue;
            if (killable(e)) kill(room, e);
            else e.stunT = Math.max(e.stunT, 2.5);
            b.vy = -P.CHAR.jumpVel * 0.7;
            b.onGround = false;
            room.events.push({ type: "stomp", role: r });
            break;
          }
        }
      }
      var teamCount = (run, id) => run.items.filter((i) => i.id === id).length;
      function lastChanceTick(room, dt) {
        const run = room.run;
        for (const r of ROLES) {
          if (!(run.ghost[r] > 0)) continue;
          const b = room.players[r].body, s = room.level.spawns[r];
          if (Math.hypot(b.x - s.x, b.y - s.y) < T) {
            run.ghost[r] = 0;
            b.phase = false;
            room.events.push({ type: "lastchance-saved", role: r });
            room.resetRequested = true;
            return;
          }
          run.ghost[r] -= dt;
          if (run.ghost[r] <= 0) {
            run.ghost[r] = 0;
            b.phase = false;
            run.ghostFailed = r;
          }
        }
      }
      function absorb(room, role) {
        const run = room.run;
        if (run.invuln[role] > 0 || run.effects[role].shieldT > 0 || run.ghost[role] > 0) return true;
        if (!run.guardUsed[role] && run.items.some((i) => i.id === "guardian")) {
          run.guardUsed[role] = true;
          run.effects[role].shieldT = Math.max(run.effects[role].shieldT, GUARDIAN_SECONDS);
          room.events.push({ type: "guardian", role });
          return true;
        }
        if (!run.lastChanceUsed && teamCount(run, "lastchance")) {
          run.lastChanceUsed = true;
          run.ghost[role] = LAST_CHANCE_SECONDS;
          room.players[role].body.phase = true;
          room.events.push({ type: "lastchance", role });
          return true;
        }
        return false;
      }
      function toStart(room, role) {
        const s = room.level.spawns[role];
        Object.assign(room.players[role].body, { x: s.x, y: s.y, vx: 0, vy: 0, flyT: 0 });
      }
      var killable = (e) => ["sentry", "patrol", "mimic", "burrower"].includes(e.type);
      function kill(room, e) {
        const run = room.run;
        e.dead = true;
        if (e.block) room.state.blocks = room.state.blocks.filter((b) => b !== e.block);
        if (teamCount(run, "lifesteal") && run.rand() < LIFESTEAL) heal(room, 1, "lifesteal");
      }
      var shownHeart = (run) => run.heart && !run.heart.taken && run.hearts <= HEART_PICKUP.below && run.hearts < run.maxHearts ? run.heart : null;
      function heal(room, n, source) {
        const run = room.run;
        const before = run.hearts;
        run.hearts = Math.min(run.maxHearts, run.hearts + n);
        if (run.hearts > before) room.events.push({ type: "heal", source, hearts: run.hearts - before });
      }
      var allItems = (run) => run.items.concat(run.personal.fire, run.personal.water);
      var ownedIds = (run, role) => run.personal[role].map((i) => i.id);
      function bodyMods(run, role) {
        return { ...B.mods(ownedIds(run, role)), flyT: 0, dashT: 0, airJumps: 0, phase: false };
      }
      function onAttempt(room) {
        const run = room.run;
        run.started = false;
        run.guardUsed = { fire: false, water: false };
        run.invuln = { fire: 0, water: 0 };
        run.effects = { fire: { cloakT: 0, shieldT: 0 }, water: { cloakT: 0, shieldT: 0 } };
        run.inElement = { fire: false, water: false };
        run.ghost = { fire: 0, water: 0 };
        run.ghostFailed = null;
        run.lastChanceUsed = false;
        run.prevFeet = {};
        run.solidUsed = { fire: false, water: false };
        if (run.chest) run.chest.open = false;
        room.resetRequested = false;
        for (const it of allItems(run)) {
          if (!it.spent) it.ready = true;
          it.coolT = 0;
        }
        for (const r of ROLES) Object.assign(room.players[r].body, bodyMods(run, r));
        resetEnemies(room);
      }
      var OAK_SHIFT = { lowUp: 1, aboveDown: 1 };
      var oakBranches = (def) => {
        const out = [];
        def.rows.forEach((row, y) => {
          for (const m of row.matchAll(/=+/g)) {
            const x = m.index, w = m[0].length;
            out.push({ x, y, w, side: row[x + w] === "T" || row[x + w] === "G" ? "left" : "right" });
          }
        });
        return out;
      };
      function withoutBranches(def, gone) {
        const rows = def.rows.slice();
        const objects = (def.objects || []).slice();
        const set = (x, y, str) => {
          rows[y] = rows[y].slice(0, x) + str + rows[y].slice(x + str.length);
        };
        const all = oakBranches(def);
        const ys = [...new Set(all.map((b) => b.y))].sort((a, b) => a - b);
        const isGone = (b) => gone.some((g) => g.x === b.x && g.y === b.y);
        const placed = all.map((b) => {
          const tier = ys.indexOf(b.y);
          const mine = (t) => all.find((o) => o.side === b.side && o.y === ys[t]);
          let y = b.y;
          if (tier === 2 && mine(1) && isGone(mine(1))) y -= OAK_SHIFT.lowUp;
          if ([1, 2].some((t) => t > tier && mine(t) && isGone(mine(t)))) y += OAK_SHIFT.aboveDown;
          return { ...b, y, tier, gone: isGone(b) };
        });
        for (const b of all) set(b.x, b.y, ".".repeat(b.w));
        for (const b of placed) {
          if (!b.gone) {
            set(b.x, b.y, "=".repeat(b.w));
            continue;
          }
          const stub = b.side === "left" ? b.x + b.w - 1 : b.x;
          const x0 = b.side === "left" ? b.x : b.x + 1;
          set(stub, b.y, "=");
          objects.push({ type: "box", at: [x0 + (b.w - 2) / 2, b.y] });
          if (b.tier === 1) {
            const c = Math.floor(x0 + (b.w - 2) / 2);
            let gy = rows.length - 1;
            while (gy > 0 && rows[gy][c] !== ".") gy--;
            objects.push({ type: "box", at: [x0 + (b.w - 2) / 2, gy] });
          }
        }
        return { ...def, rows, objects };
      }
      var oakPairs = null;
      function oakVariant(run, def) {
        const br = oakBranches(def);
        if (!oakPairs) {
          const { analyse } = require_levelcheck();
          oakPairs = [];
          for (let a2 = 0; a2 < br.length; a2++) for (let b2 = a2 + 1; b2 < br.length; b2++) {
            if (!analyse(withoutBranches(def, [br[a2], br[b2]])).errors.length) oakPairs.push([a2, b2]);
          }
        }
        if (!oakPairs.length) return def;
        const [a, b] = oakPairs[Math.floor(run.rand() * oakPairs.length)];
        return withoutBranches(def, [br[a], br[b]]);
      }
      function stageKind(run) {
        return STAGES[run.stage];
      }
      function loadStage(room, load) {
        const run = room.run;
        const kind = stageKind(run);
        let def, label;
        let depth = null;
        if (kind === "room") {
          let i = -1;
          if (run.stage >= 1 && run.stage <= 3) {
            depth = [null, ...UNDERGROUND.depths][Math.floor(run.rand() * 3)];
            for (const d of depth ? [depth, ...UNDERGROUND.depths.filter((x) => x !== depth)] : []) {
              i = pickLevel(run, room.levels, (l) => fitsUnderground(l, d));
              if (i >= 0) {
                depth = d;
                break;
              }
            }
            if (i < 0) depth = null;
          }
          if (i < 0) i = pickLevel(run, room.levels);
          def = room.levels[i];
          label = `Room ${run.stage + 1}/${STAGES.length}`;
        } else {
          const arenas = BOSS_DEFS[kind];
          def = kind === "boss1" && run.rand() < 0.5 ? oakVariant(run, OAK) : arenas[Math.floor(run.rand() * arenas.length)];
          label = `Boss ${kind === "boss1" ? 1 : 2}`;
        }
        const ug = depth ? underground(run, def, depth) : null;
        if (ug) def = ug.def;
        room.underground = ug;
        if (run.stage > 0) def = withPools(def);
        run.chest = null;
        let chest = null;
        if (hasChests(run) && run.rand() < CHEST.chance) {
          chest = run.rand() < CHEST.rare ? "rare" : "common";
          if (chest === "rare" && run.rand() < CHEST.rarePlatform) {
            const placed = chestPlatform(run, def);
            if (placed) {
              def = placed.def;
              chest = placed.chest;
            }
          }
        }
        room.enemySpecs = [];
        load(def, { index: run.stage, total: STAGES.length, label });
        room.enemySpecs = enemySpecs(run, kind, room.level, def, ug);
        const keepClear = ug ? ug.busy : [];
        if (typeof chest === "string") {
          const at = chestFloor(run, room.level, room.enemySpecs, keepClear);
          if (at) run.chest = chestAt(at.x, at.y, chest === "rare");
        } else run.chest = chest;
        if (hasChests(run) && run.rand() < FAKE_CHEST.chance) {
          const rare = run.rand() < CHEST.rare;
          const at = chestFloor(run, room.level, room.enemySpecs.concat(run.chest ? [run.chest] : []), keepClear);
          if (at) room.enemySpecs.push({ type: "mimic", chest: true, rare, ...chestAt(at.x, at.y, rare), open: void 0 });
        }
        run.heart = null;
        if (kind !== "room") {
          const at = chestFloor(run, room.level, room.enemySpecs, keepClear);
          if (at) run.heart = { x: at.x * T + (T - HEART_PICKUP.w) / 2, y: (at.y + 1) * T - HEART_PICKUP.h, w: HEART_PICKUP.w, h: HEART_PICKUP.h, taken: false };
        }
        room.weatherDef = rollWeather(run, def);
        onAttempt(room);
      }
      function start(room, load) {
        room.run.stage = 0;
        loadStage(room, load);
      }
      function offer(run, scope, n, exclude, uncommonChance, boss) {
        return offerFrom(run, scope, n, exclude, () => boss ? ["rare"] : run.rand() < uncommonChance ? ["uncommon", "common"] : ["common"]);
      }
      var TEAM_TIERS = { common: ["common"], uncommon: ["uncommon", "common"], rare: ["rare", "uncommon", "common"] };
      function offerTeam(run, n, exclude, tier) {
        return offerFrom(run, "team", n, exclude, () => TEAM_TIERS[tier]);
      }
      function offerFrom(run, scope, n, exclude, tiersFor) {
        const avail = (rarity) => B.pool(scope, rarity).filter((b) => !exclude.has(b.id));
        const out = [];
        for (let k = 0; k < n; k++) {
          const tiers = tiersFor();
          for (const tier of tiers) {
            const left = avail(tier).filter((b) => !out.includes(b.id));
            if (left.length) {
              out.push(left[Math.floor(run.rand() * left.length)].id);
              break;
            }
          }
        }
        return out;
      }
      function onComplete(room) {
        const run = room.run;
        if (run.stage === STAGES.length - 1) {
          run.result = "victory";
          room.phase = "over";
          room.events.push({ type: "run-over", result: "victory" });
          return;
        }
        const boss = stageKind(run) !== "room";
        if (teamCount(run, "rest")) heal(room, 1, "rest");
        const teamFrom = boss ? "boss" : run.chest && run.chest.open ? run.chest.rare ? "rarechest" : "chest" : null;
        const teamTier = { boss: "rare", rarechest: "uncommon", chest: "common" }[teamFrom];
        const total = room.level.gems.length;
        const stars = room.state.gems.filter(Boolean).length;
        const chance = total ? Math.min(1, stars / total) : 0;
        const teamOwned = new Set(run.items.map((i) => i.id));
        const personal = {};
        const notRepeat = (ids) => new Set(ids.filter((id) => !B.BY_ID[id].repeat));
        const useless = B.LIST.filter((b) => b.scope === "personal" && b.color === "yellow").map((b) => b.id).concat("dualwield");
        for (const r of ROLES) {
          const exclude = notRepeat(ownedIds(run, r));
          if (exclusiveOf(run, r)) for (const id of useless) exclude.add(id);
          personal[r] = offer(run, "personal", 2, exclude, chance, boss);
        }
        run.map = {
          rarity: boss ? "rare" : "common",
          uncommonChance: boss ? 0 : chance,
          step: "shared",
          teamFrom,
          shared: { options: teamTier ? offerTeam(run, 2, teamOwned, teamTier) : [], votes: {} },
          rps: null,
          personal: { options: personal, picks: {} }
        };
        room.phase = "map";
        autoAct(room);
      }
      function grant(room, id, role) {
        const run = room.run;
        const b = B.BY_ID[id];
        if (!b) return;
        if (id === "heal2") run.hearts = Math.min(run.maxHearts, run.hearts + 2);
        else if (id === "fullheal") {
          run.maxHearts += 1;
          run.hearts = run.maxHearts;
        } else {
          const it = { uid: run.nextUid++, id, ready: true, spent: false, coolT: 0 };
          if (b.scope === "personal") run.personal[role].push(it);
          else run.items.push(it);
          if (b.exclusive) {
            run.equip[role] = it.uid;
            run.equip2[role] = null;
          } else if (b.color === "yellow") {
            const who = b.scope === "personal" ? [role] : role ? [role, ...ROLES] : ROLES;
            for (const r of who) {
              if (exclusiveOf(run, r)) continue;
              if (!run.equip[r]) {
                run.equip[r] = it.uid;
                break;
              }
              if (hasSecondSlot(run, r) && !run.equip2[r]) {
                run.equip2[r] = it.uid;
                break;
              }
            }
          }
          if (b.scope === "personal") Object.assign(room.players[role].body, B.mods(ownedIds(run, role)));
        }
        room.events.push({ type: "bonus", id, role: role || null });
      }
      var controllerOf = (room, role) => room.players[role].socketId;
      function autoAct(room) {
        const m = room.run.map;
        if (!m) return;
        const [a, b] = ROLES;
        const sa = controllerOf(room, a), sb = controllerOf(room, b);
        const solo = !sa || !sb || sa === sb;
        if (m.step === "shared" && solo) {
          const v = m.shared.votes[a] ?? m.shared.votes[b];
          if (v !== void 0) {
            m.shared.votes[a] = v;
            m.shared.votes[b] = v;
          }
        }
        if (m.step === "shared" && !m.shared.options.length) {
          m.step = "personal";
        }
        if (m.step === "personal") {
          for (const r of ROLES) if (!controllerOf(room, r) && !m.personal.picks[r]) m.personal.picks[r] = m.personal.options[r][0] || "none";
        }
        advance(room);
      }
      function advance(room) {
        const run = room.run;
        const m = run.map;
        if (m.step === "shared") {
          const v = m.shared.votes;
          if (v.fire === void 0 || v.water === void 0) return;
          if (v.fire === v.water) {
            grant(room, v.fire, null);
            m.step = "personal";
          } else {
            m.step = "rps";
            m.rps = { picks: {}, round: 1, last: null };
          }
        }
        if (m.step === "personal") {
          const p = m.personal.picks;
          if (!p.fire || !p.water) return;
          for (const r of ROLES) if (p[r] !== "none") grant(room, p[r], r);
          run.map = null;
          run.stage++;
          room.phase = "playing";
          room.loadStage();
        }
      }
      function devGoto(room, stage) {
        const run = room.run;
        if (!Number.isInteger(stage) || stage < 0 || stage >= STAGES.length) return false;
        run.map = null;
        run.result = null;
        run.stage = stage;
        room.phase = "playing";
        room.loadStage();
        return true;
      }
      function devReroll(room) {
        if (room.phase !== "playing") return false;
        const before = room.levelDef.id;
        for (let k = 0; k < 20; k++) {
          room.loadStage();
          if (room.levelDef.id !== before) return true;
        }
        return false;
      }
      function devInvincible(room, roles, seconds = 30) {
        if (room.phase !== "playing") return false;
        const rs = roles.filter((r) => ROLES.includes(r));
        for (const r of rs) room.run.effects[r].shieldT = Math.max(room.run.effects[r].shieldT, seconds);
        return rs.length > 0;
      }
      var BEATS = { rock: "scissors", paper: "rock", scissors: "paper" };
      function act(room, role, msg) {
        const run = room.run;
        const m = run.map;
        if (room.phase !== "map" || !m || !ROLES.includes(role) || !msg) return false;
        if (msg.type === "vote" && m.step === "shared" && m.shared.options.includes(msg.pick)) {
          m.shared.votes[role] = msg.pick;
        } else if (msg.type === "rps" && m.step === "rps" && BEATS[msg.hand]) {
          m.rps.picks[role] = msg.hand;
          const { fire, water } = m.rps.picks;
          if (fire && water) {
            m.rps.last = { fire, water };
            if (fire === water) {
              m.rps.round++;
              m.rps.picks = {};
            } else {
              const winner = BEATS[fire] === water ? "fire" : "water";
              m.rps.winner = winner;
              grant(room, m.shared.votes[winner], null);
              m.step = "personal";
            }
          }
        } else if (msg.type === "pick" && m.step === "personal" && (m.personal.options[role].includes(msg.pick) || msg.pick === "none" && !m.personal.options[role].length)) {
          m.personal.picks[role] = msg.pick;
        } else return false;
        autoAct(room);
        return true;
      }
      function findEquippable(run, role, uid) {
        const team = run.items.find((i) => i.uid === uid);
        if (team) return B.BY_ID[team.id].color === "yellow" && !team.spent ? team : null;
        const own = run.personal[role].find((i) => i.uid === uid);
        return own && B.BY_ID[own.id].color === "yellow" ? own : null;
      }
      var exclusiveOf = (run, role) => run.personal[role].find((i) => B.BY_ID[i.id].exclusive) || null;
      var hasSecondSlot = (run, role) => run.personal[role].some((i) => i.id === "dualwield") && !exclusiveOf(run, role);
      var slotsOf = (run, slot) => slot === 2 ? run.equip2 : run.equip;
      function equip(room, role, uid, slot = 1) {
        const run = room.run;
        if (!ROLES.includes(role) || !findEquippable(run, role, uid)) return false;
        if (exclusiveOf(run, role)) return false;
        if (slot === 2 && !hasSecondSlot(run, role)) return false;
        for (const r of ROLES) for (const sl of [run.equip, run.equip2]) if (sl[r] === uid) sl[r] = null;
        slotsOf(run, slot)[role] = uid;
        return true;
      }
      function boxSpot(room, body) {
        const facing = body.facing || 1;
        const feet = body.y + P.CHAR.height;
        const ty = Math.round(feet / T) - 1;
        const cx = Math.floor((body.x + P.CHAR.width / 2) / T);
        const free = (tx, ty2) => {
          const r = { x: tx * T, y: ty2 * T, w: T, h: T };
          if (P.isSolid(room.level, tx, ty2)) return false;
          const bodies = ROLES.map((r2) => room.players[r2].body);
          return !bodies.some((b) => overlaps(r, charRect(b))) && !room.state.boxes.some((b) => overlaps(r, b));
        };
        for (const [tx, ty2] of [[cx + facing, ty], [cx + 2 * facing, ty], [cx, ty - 2]]) if (free(tx, ty2)) return { x: tx * T, y: ty2 * T };
        return null;
      }
      function ladderSpot(room, body) {
        const level = room.level;
        const solid = (tx, ty) => P.isSolid(level, tx, ty);
        const feet = body.y + P.CHAR.height;
        const fy = Math.floor((feet - 1) / T);
        const cx = Math.floor((body.x + P.CHAR.width / 2) / T);
        const facing = body.facing || 1;
        for (const tx of [cx + facing, cx]) {
          if (tx < 1 || tx >= level.width - 1 || solid(tx, fy) || solid(tx, fy - 1)) continue;
          let bot = fy;
          while (bot + 1 < level.height && !solid(tx, bot + 1)) bot++;
          if (bot + 1 >= level.height) continue;
          let y = fy - 1;
          while (y >= 0 && !solid(tx, y)) y--;
          let top = null, under = -Infinity;
          if (y >= 0) {
            let s2 = y;
            while (s2 > 0 && solid(tx, s2 - 1)) s2--;
            if (s2 >= 2 && !solid(tx, s2 - 2)) {
              top = s2 * T;
              under = (y + 1) * T;
            }
          }
          for (const r of P.platformRects(level, room.state)) {
            if (r.x >= (tx + 1) * T || r.x + r.w <= tx * T || r.y + r.h > feet - P.CHAR.height || r.y + r.h <= under) continue;
            top = r.y;
            under = r.y + r.h;
          }
          if (top === null) continue;
          return { x: tx * T, y: top, w: T, h: (bot + 1) * T - top };
        }
        return null;
      }
      function harden(room, me, role) {
        const own = role === "fire" ? P.T.LAVA : P.T.WATER;
        const ty = Math.round((me.y + P.CHAR.height) / T);
        const start2 = [];
        for (let tx = Math.floor((me.x + 4) / T); tx <= Math.floor((me.x + P.CHAR.width - 4) / T); tx++) if (P.tileAt(room.level, tx, ty) === own) start2.push([tx, ty]);
        const seen = new Set(room.state.safePools);
        while (start2.length) {
          const [x, y] = start2.pop();
          const k = `${x},${y}`;
          if (seen.has(k) || P.tileAt(room.level, x, y) !== own) continue;
          seen.add(k);
          start2.push([x + 1, y], [x - 1, y], [x, y + 1], [x, y - 1]);
        }
        room.state.safePools = [...seen];
      }
      function use(room, role, slot = 1) {
        const run = room.run;
        if (room.phase !== "playing" || !ROLES.includes(role)) return false;
        const excl = exclusiveOf(run, role);
        if (excl && (slot !== 1 || run.equip[role] !== excl.uid)) return false;
        if (slot === 2 && !hasSecondSlot(run, role)) return false;
        const it = findEquippable(run, role, slotsOf(run, slot)[role]);
        if (it) run.started = true;
        if (!it) return false;
        const b = B.BY_ID[it.id];
        if (it.spent || !it.ready || it.coolT > 0) return false;
        const me = room.players[role].body;
        const other = room.players[role === "fire" ? "water" : "fire"].body;
        const cx = me.x + P.CHAR.width / 2, cy = me.y + P.CHAR.height / 2;
        const near = (r, dist) => Math.hypot(r.x + r.w / 2 - cx, r.y + r.h / 2 - cy) < dist;
        switch (it.id) {
          case "blast":
            for (const e of run.enemies) {
              if (e.type === "burrower" && e.phase !== "out") continue;
              if (killable(e) && near(liveRect(e), 80)) kill(room, e);
              else if (near(liveRect(e), 140)) e.stunT = 2.5;
            }
            run.shots = run.shots.filter((sh) => !near({ x: sh.x, y: sh.y, w: 10, h: 10 }, 110));
            break;
          case "crate": {
            const spot = boxSpot(room, me);
            if (!spot) return false;
            room.state.boxes.push({ x: spot.x, y: spot.y, w: P.BOX.size, h: P.BOX.size, vy: 0, onGround: false });
            break;
          }
          case "ladder": {
            const spot = ladderSpot(room, me);
            if (!spot) return false;
            room.state.ladders.push(spot);
            break;
          }
          case "geyser": {
            const tx = Math.floor(cx / T);
            const feet = me.y + P.CHAR.height;
            room.state.geysers.push({ x: (tx - 0.5) * T, y: feet - 7 * T, w: 2 * T, h: 7 * T, t: 5 });
            break;
          }
          case "swap": {
            const a = { x: me.x, y: me.y, vx: me.vx, vy: me.vy };
            Object.assign(me, { x: other.x, y: other.y, vx: other.vx, vy: other.vy });
            Object.assign(other, a);
            break;
          }
          case "reroll":
            if (stageKind(run) !== "room") return false;
            break;
          case "recall":
            toStart(room, role);
            break;
          case "beacon": {
            const top = { x: other.x, y: other.y - P.CHAR.height };
            const tx0 = Math.floor(top.x / T), tx1 = Math.floor((top.x + P.CHAR.width - 1) / T);
            const tyTop = Math.floor(top.y / T);
            const clear = [tx0, tx1].every((tx) => !P.isSolid(room.level, tx, tyTop));
            Object.assign(me, clear ? top : { x: other.x, y: other.y }, { vx: 0, vy: 0 });
            break;
          }
          case "gun": {
            const dir = me.facing || 1;
            run.bullets.push({ id: ++run.shotId, x: dir > 0 ? me.x + P.CHAR.width : me.x - GUN.size, y: me.y + 10, vx: dir * GUN.speed, left: GUN.range });
            break;
          }
          case "cloak":
            run.effects[role].cloakT = b.duration;
            break;
          case "shield":
            run.effects[role].shieldT = b.duration;
            break;
          case "wings":
            me.flyT = b.duration;
            break;
          case "phase":
            me.phase = !me.phase;
            break;
          case "dash":
            me.dashT = P.DASH.time;
            me.dashDir = me.facing || 1;
            break;
          default:
            return false;
        }
        if (b.uses === "combat") it.ready = false;
        if (b.uses === "cooldown") it.coolT = b.cooldown;
        if (b.uses === "once") {
          it.spent = true;
          it.ready = false;
          for (const r of ROLES) for (const sl of [run.equip, run.equip2]) if (sl[r] === it.uid) sl[r] = null;
        }
        room.events.push({ type: "used", id: it.id, role });
        if (it.id === "reroll") room.loadStage();
        return true;
      }
      function view(room) {
        const run = room.run;
        const item = (i) => ({ uid: i.uid, id: i.id, ready: i.ready, spent: i.spent, cool: i.coolT > 0 });
        return {
          stage: run.stage,
          stages: STAGES,
          started: !!run.started,
          hearts: run.hearts,
          maxHearts: run.maxHearts,
          items: run.items.map(item),
          personal: { fire: run.personal.fire.map(item), water: run.personal.water.map(item) },
          equip: run.equip,
          equip2: run.equip2,
          secondSlot: { fire: hasSecondSlot(run, "fire"), water: hasSecondSlot(run, "water") },
          locked: { fire: !!exclusiveOf(run, "fire"), water: !!exclusiveOf(run, "water") },
          ghost: run.ghost,
          keenEye: teamCount(run, "keeneye") > 0,
          umbrella: teamCount(run, "umbrella") > 0,
          heart: shownHeart(run) && (({ x, y, w, h }) => ({ x, y, w, h }))(run.heart),
          chest: run.chest && { x: run.chest.x, y: run.chest.y, w: run.chest.w, h: run.chest.h, rare: run.chest.rare, open: run.chest.open },
          effects: run.effects,
          map: run.map && {
            rarity: run.map.rarity,
            teamFrom: run.map.teamFrom,
            uncommonChance: run.map.uncommonChance,
            step: run.map.step,
            shared: run.map.shared,
            rps: run.map.rps,
            personal: run.map.personal
          },
          result: run.result,
          invuln: run.invuln,
          guardianReady: ROLES.filter((r) => run.items.some((i) => i.id === "guardian") && !run.guardUsed[r]),
          // Full enemy state: the client predicts the fixed-rule ones forward (shared/enemies.js)
          // and smooths the rest between snapshots.
          time: run.time,
          slow: Math.pow(0.75, teamCount(run, "slowtime")),
          enemies: run.enemies.filter((e) => !e.dead).map(({ block, ...e }) => e),
          shots: run.shots.map((sh) => ({ ...sh })),
          bullets: run.bullets.map((b) => ({ ...b })),
          weather: run.weather && { ...run.weather },
          acid: run.acid && { ...run.acid }
        };
      }
      module.exports = {
        STAGES,
        HEARTS,
        HEART_PICKUP,
        oakBranches,
        withoutBranches,
        oakVariant,
        ladderSpot,
        ACID,
        WEATHER,
        LEAF,
        OAK,
        devGoto,
        devReroll,
        devInvincible,
        weatherOptions,
        withPools,
        createRun,
        start,
        loadStage,
        onAttempt,
        onComplete,
        updateEnemies,
        absorb,
        act,
        equip,
        use,
        view,
        grant,
        sentrySpots,
        enemySpecs,
        rng,
        offer,
        offerTeam,
        kill,
        CHEST,
        underground,
        fitsUnderground,
        UNDERGROUND,
        ROOMS_3_4
      };
    }
  });

  // games/fire-and-water/levels/01-first-steps.json
  var require_first_steps = __commonJS({
    "games/fire-and-water/levels/01-first-steps.json"(exports, module) {
      module.exports = {
        id: "01-first-steps",
        name: "First Steps",
        world: 1,
        rows: [
          "########################################",
          "#......................................#",
          "#......................................#",
          "#......................................#",
          "#......................................#",
          "#......................................#",
          "#......................................#",
          "#......................................#",
          "#......................................#",
          "#......................................#",
          "#......................................#",
          "#......................................#",
          "#......................................#",
          "#................b.....................#",
          "#......................................#",
          "#..............#####...................#",
          "#.........r................r.b.........#",
          "#......................................#",
          "#.......#####.............#####........#",
          "#.....................##...............#",
          "#.F.W.................##..........f.w..#",
          "########################################",
          "########################################"
        ],
        objects: []
      };
    }
  });

  // games/fire-and-water/levels/02-hot-and-cold.json
  var require_hot_and_cold = __commonJS({
    "games/fire-and-water/levels/02-hot-and-cold.json"(exports, module) {
      module.exports = {
        id: "02-hot-and-cold",
        name: "Hot and Cold",
        world: 1,
        rows: [
          "########################################",
          "#......................................#",
          "#......................................#",
          "#......................................#",
          "#......................................#",
          "#......................................#",
          "#......................................#",
          "#......................................#",
          "#......................................#",
          "#......................................#",
          "#......................................#",
          "#......................................#",
          "#......................................#",
          "#......................................#",
          "#......................................#",
          "#......................................#",
          "#......................................#",
          "#......................................#",
          "#..........................r...........#",
          "#..........r.......b...................#",
          "#.F.W..............................f.w.#",
          "##########LLL#####~~~#####LLL###########",
          "########################################"
        ],
        objects: []
      };
    }
  });

  // games/fire-and-water/levels/03-separate-ways.json
  var require_separate_ways = __commonJS({
    "games/fire-and-water/levels/03-separate-ways.json"(exports, module) {
      module.exports = {
        id: "03-separate-ways",
        name: "Separate Ways",
        world: 1,
        rows: [
          "########################################",
          "#......................................#",
          "#......................................#",
          "#......................................#",
          "#......................................#",
          "#......................................#",
          "#......................................#",
          "#......................................#",
          "#......................................#",
          "#......................................#",
          "#......................................#",
          "#......................................#",
          "#......................................#",
          "#.....................b................#",
          "#................................w.....#",
          "#.............######~~~~~~#########....#",
          "#.........b............................#",
          "#......................................#",
          "#........###...........................#",
          "#.....................r................#",
          "#.FW................................f..#",
          "#####AA##########LLLLLLLLLLL############",
          "########################################"
        ],
        objects: []
      };
    }
  });

  // games/fire-and-water/levels/04-shoulder-stand.json
  var require_shoulder_stand = __commonJS({
    "games/fire-and-water/levels/04-shoulder-stand.json"(exports, module) {
      module.exports = {
        id: "04-shoulder-stand",
        name: "Shoulder Stand",
        world: 1,
        rows: [
          "########################################",
          "#......................................#",
          "#......................................#",
          "#......................................#",
          "#......................................#",
          "#......................................#",
          "#......................................#",
          "#......................................#",
          "#......................................#",
          "#......................................#",
          "#......................................#",
          "#......................................#",
          "#......................................#",
          "#......................................#",
          "#......................................#",
          "#.................................b....#",
          "#...................................w..#",
          "#.............................##########",
          "#.........b......r.....................#",
          "#......................................#",
          "#.F.W.....................f............#",
          "#########LLL####~~~#####################",
          "########################################"
        ],
        objects: []
      };
    }
  });

  // games/fire-and-water/levels/05-acid-steps.json
  var require_acid_steps = __commonJS({
    "games/fire-and-water/levels/05-acid-steps.json"(exports, module) {
      module.exports = {
        id: "05-acid-steps",
        name: "Acid Steps",
        world: 1,
        rows: [
          "########################################",
          "#......................................#",
          "#......................................#",
          "#......................................#",
          "#......................................#",
          "#......................................#",
          "#......................................#",
          "#......................................#",
          "#......................................#",
          "#......................................#",
          "#......................................#",
          "#......................................#",
          "#......................................#",
          "#......................................#",
          "#..................b...................#",
          "#......................................#",
          "#.............r...###...r....b.........#",
          "#......................................#",
          "#.......###..###.......###..###........#",
          "#......................................#",
          "#.F.W..............................f.w.#",
          "######AAAAAAAAAAAAAAAAAAAAAAAAAAAA######",
          "########################################"
        ],
        objects: []
      };
    }
  });

  // games/fire-and-water/levels/06-crossover.json
  var require_crossover = __commonJS({
    "games/fire-and-water/levels/06-crossover.json"(exports, module) {
      module.exports = {
        id: "06-crossover",
        name: "Crossover",
        world: 1,
        rows: [
          "########################################",
          "#......................................#",
          "#......................................#",
          "#......................................#",
          "#......................................#",
          "#......................................#",
          "#......................................#",
          "#......................................#",
          "#......................................#",
          "#......................................#",
          "#......................................#",
          "#......................................#",
          "#......................................#",
          "#......................................#",
          "#......................................#",
          "#......................................#",
          "#....r............................b....#",
          "#..f................................w..#",
          "#######........b........r........#######",
          "#......................................#",
          "#.W..................................F.#",
          "##############LLL##AA##~~~##############",
          "########################################"
        ],
        objects: []
      };
    }
  });

  // games/fire-and-water/levels/07-the-climb.json
  var require_the_climb = __commonJS({
    "games/fire-and-water/levels/07-the-climb.json"(exports, module) {
      module.exports = {
        id: "07-the-climb",
        name: "The Climb",
        world: 1,
        rows: [
          "########################################",
          "#......................................#",
          "#......................................#",
          "#......................................#",
          "#......................................#",
          "#...................................f.w#",
          "#..................................#####",
          "#..............................b.......#",
          "#......................................#",
          "#...........................##LL##.....#",
          "#.....................b................#",
          "#......................................#",
          "#...................##AA##.............#",
          "#.............r........................#",
          "#......................................#",
          "#...........##~~##.....................#",
          "#.....b................................#",
          "#......................................#",
          "#...##LL##.............................#",
          "#......................................#",
          "#.FW...................................#",
          "###########AAAAAAAAAAAAAAAAAAAAAAAAAAAA#",
          "########################################"
        ],
        objects: []
      };
    }
  });

  // games/fire-and-water/levels/08-pressure.json
  var require_pressure = __commonJS({
    "games/fire-and-water/levels/08-pressure.json"(exports, module) {
      module.exports = {
        id: "08-pressure",
        name: "Pressure Plate",
        world: 1,
        rows: [
          "########################################",
          "#...................#..................#",
          "#...................#..................#",
          "#...................#..................#",
          "#...................#..................#",
          "#...................#..................#",
          "#...................#..................#",
          "#...................#..................#",
          "#...................#..................#",
          "#...................#..................#",
          "#...................#..................#",
          "#...................#..................#",
          "#...................#..................#",
          "#...................#..................#",
          "#...................#..................#",
          "#...................#..................#",
          "#.............r.....#..................#",
          "#...................#..................#",
          "#............####...#....b.............#",
          "#......................................#",
          "#.F.W..............................f.w.#",
          "########################LLL#############",
          "########################################"
        ],
        objects: [
          {
            type: "plate",
            at: [10, 20],
            ch: 1
          },
          {
            type: "gate",
            at: [20, 19],
            size: [1, 2],
            ch: 1
          },
          {
            type: "plate",
            at: [30, 20],
            ch: 1
          }
        ]
      };
    }
  });

  // games/fire-and-water/levels/09-the-lever.json
  var require_the_lever = __commonJS({
    "games/fire-and-water/levels/09-the-lever.json"(exports, module) {
      module.exports = {
        id: "09-the-lever",
        name: "The Lever",
        world: 2,
        rows: [
          "########################################",
          "#.......................#..............#",
          "#.......................#..............#",
          "#.......................#..............#",
          "#.......................#..............#",
          "#.......................#..............#",
          "#.......................#..............#",
          "#.......................#..............#",
          "#.......................#..............#",
          "#.......................#..............#",
          "#.......................#..............#",
          "#.......................#..............#",
          "#.......................#..............#",
          "#.......................#..............#",
          "#.......................#..............#",
          "#.......................#..............#",
          "#.......................#..............#",
          "#......................................#",
          "#..............r.............b.........#",
          "#......................................#",
          "#.F.W..............................f.w.#",
          "##############~~~###########LLL#########",
          "########################################"
        ],
        objects: [
          {
            type: "lever",
            at: [8, 20],
            ch: 1
          },
          {
            type: "gate",
            at: [24, 17],
            size: [1, 4],
            ch: 1
          }
        ]
      };
    }
  });

  // games/fire-and-water/levels/10-upstairs-plate.json
  var require_upstairs_plate = __commonJS({
    "games/fire-and-water/levels/10-upstairs-plate.json"(exports, module) {
      module.exports = {
        id: "10-upstairs-plate",
        name: "Upstairs Plate",
        world: 2,
        rows: [
          "########################################",
          "#.....................#................#",
          "#.....................#................#",
          "#.....................#................#",
          "#.....................#................#",
          "#.....................#................#",
          "#.....................#................#",
          "#.....................#................#",
          "#.....................#................#",
          "#.....................#................#",
          "#.....................#................#",
          "#.....................#................#",
          "#.....................#................#",
          "#.....................#................#",
          "#.....................#................#",
          "#............r........#................#",
          "#.....................#................#",
          "#.....................#................#",
          "#.........#####.......#...b............#",
          "#......................................#",
          "#.F.W.............................f.w..#",
          "################AA######################",
          "########################################"
        ],
        objects: [
          {
            type: "plate",
            at: [12, 17],
            ch: 1
          },
          {
            type: "gate",
            at: [22, 19],
            size: [1, 2],
            ch: 1
          },
          {
            type: "lever",
            at: [28, 20],
            ch: 1
          }
        ]
      };
    }
  });

  // games/fire-and-water/levels/11-pool-keepers.json
  var require_pool_keepers = __commonJS({
    "games/fire-and-water/levels/11-pool-keepers.json"(exports, module) {
      module.exports = {
        id: "11-pool-keepers",
        name: "Pool Keepers",
        world: 2,
        rows: [
          "########################################",
          "#.............................#........#",
          "#.............................#........#",
          "#.............................#........#",
          "#.............................#........#",
          "#.............................#........#",
          "#.............................#........#",
          "#.............................#........#",
          "#.............................#........#",
          "#.............................#........#",
          "#.............................#........#",
          "#......................................#",
          "#......................................#",
          "#...............r......................#",
          "#....................................f.#",
          "#.......####LLLLLLLLL###################",
          "#......................................#",
          "#......................................#",
          "#...###................................#",
          "#...............b......................#",
          "#.FW.................................w.#",
          "############~~~~~~~~~###################",
          "########################################"
        ],
        objects: [
          {
            type: "plate",
            at: [24, 14],
            ch: 1
          },
          {
            type: "gate",
            at: [30, 11],
            size: [1, 4],
            ch: 2
          },
          {
            type: "plate",
            at: [33, 14],
            ch: 1
          },
          {
            type: "plate",
            at: [24, 20],
            ch: 2
          },
          {
            type: "gate",
            at: [30, 16],
            size: [1, 5],
            ch: 1
          }
        ]
      };
    }
  });

  // games/fire-and-water/levels/12-flip-switch.json
  var require_flip_switch = __commonJS({
    "games/fire-and-water/levels/12-flip-switch.json"(exports, module) {
      module.exports = {
        id: "12-flip-switch",
        name: "Flip Switch",
        world: 2,
        rows: [
          "########################################",
          "#...........#...............#..........#",
          "#...........#...............#..........#",
          "#...........#...............#..........#",
          "#...........#...............#..........#",
          "#...........#...............#..........#",
          "#...........#...............#..........#",
          "#...........#...............#..........#",
          "#...........#...............#..........#",
          "#...........#...............#..........#",
          "#...........#...............#..........#",
          "#...........#...............#..........#",
          "#...........#...............#..........#",
          "#...........#...............#..........#",
          "#...........#...............#..........#",
          "#...........#...............#..........#",
          "#...........#...............#..........#",
          "#......................................#",
          "#...............b..............r.......#",
          "#......................................#",
          "#.F.W..............................f.w.#",
          "###############LLL#############~~#######",
          "########################################"
        ],
        objects: [
          {
            type: "gate",
            at: [12, 17],
            size: [1, 4],
            ch: 1,
            invert: true
          },
          {
            type: "lever",
            at: [21, 20],
            ch: 1,
            toggle: true
          },
          {
            type: "gate",
            at: [28, 17],
            size: [1, 4],
            ch: 1
          }
        ]
      };
    }
  });

  // games/fire-and-water/levels/13-hot-plate.json
  var require_hot_plate = __commonJS({
    "games/fire-and-water/levels/13-hot-plate.json"(exports, module) {
      module.exports = {
        id: "13-hot-plate",
        name: "Hot Plate",
        world: 2,
        rows: [
          "########################################",
          "#...........................#..........#",
          "#...........................#..........#",
          "#...........................#..........#",
          "#...........................#..........#",
          "#...........................#..........#",
          "#...........................#..........#",
          "#...........................#..........#",
          "#...........................#..........#",
          "#...........................#..........#",
          "#...........................#..........#",
          "#...........................#..........#",
          "#...........................#..........#",
          "#...........................#..........#",
          "#...........................#..........#",
          "#...........................#..........#",
          "#...........................#..........#",
          "#..............b.......................#",
          "#.......###############................#",
          "#......................................#",
          "#.F.W.....r........................f.w.#",
          "########LLLLL##LLLLL####################",
          "########################################"
        ],
        objects: [
          {
            type: "plate",
            at: [13, 20],
            ch: 1
          },
          {
            type: "gate",
            at: [28, 17],
            size: [1, 4],
            ch: 1
          },
          {
            type: "plate",
            at: [32, 20],
            ch: 1
          }
        ]
      };
    }
  });

  // games/fire-and-water/levels/14-lever-ledge.json
  var require_lever_ledge = __commonJS({
    "games/fire-and-water/levels/14-lever-ledge.json"(exports, module) {
      module.exports = {
        id: "14-lever-ledge",
        name: "Lever on the Ledge",
        world: 2,
        rows: [
          "########################################",
          "#...................#..................#",
          "#...................#..................#",
          "#...................#..................#",
          "#...................#..................#",
          "#...................#..................#",
          "#...................#..................#",
          "#...................#..................#",
          "#...................#..................#",
          "#...................#..................#",
          "#...................#..................#",
          "#...................#..................#",
          "#...................#..................#",
          "#...................#..................#",
          "#...................#..................#",
          "#...r..................................#",
          "#......................................#",
          "######.................................#",
          "#........................r.....b.......#",
          "#......................................#",
          "#.......F.W........................f.w.#",
          "########################~~~###LLL#######",
          "########################################"
        ],
        objects: [
          {
            type: "lever",
            at: [2, 16],
            ch: 1,
            dir: -1
          },
          {
            type: "gate",
            at: [20, 15],
            size: [1, 6],
            ch: 1
          }
        ]
      };
    }
  });

  // games/fire-and-water/levels/15-twin-pits.json
  var require_twin_pits = __commonJS({
    "games/fire-and-water/levels/15-twin-pits.json"(exports, module) {
      module.exports = {
        id: "15-twin-pits",
        name: "Twin Pits",
        world: 2,
        rows: [
          "########################################",
          "#..........................#...#.......#",
          "#..........................#...#.......#",
          "#..........................#...#.......#",
          "#..........................#...#.......#",
          "#..........................#...#.......#",
          "#..........................#...#.......#",
          "#..........................#...#.......#",
          "#..........................#...#.......#",
          "#..........................#...#.......#",
          "#..........................#...#.......#",
          "#..........................#...#.......#",
          "#..........................#...#.......#",
          "#..........................#...#.......#",
          "#..........................#...#.......#",
          "#..........................#...#.......#",
          "#..........................#...#.......#",
          "#......................................#",
          "#......######...#######................#",
          "#......................................#",
          "#.F.W...r...........b..............f.w.#",
          "#######LLLLLL###~~~~~~##################",
          "########################################"
        ],
        objects: [
          {
            type: "lever",
            at: [10, 20],
            ch: 1
          },
          {
            type: "lever",
            at: [18, 20],
            ch: 2
          },
          {
            type: "gate",
            at: [27, 17],
            size: [1, 4],
            ch: 1
          },
          {
            type: "gate",
            at: [31, 17],
            size: [1, 4],
            ch: 2
          }
        ]
      };
    }
  });

  // games/fire-and-water/levels/16-three-chambers.json
  var require_three_chambers = __commonJS({
    "games/fire-and-water/levels/16-three-chambers.json"(exports, module) {
      module.exports = {
        id: "16-three-chambers",
        name: "Three Chambers",
        world: 2,
        rows: [
          "########################################",
          "#............#............#............#",
          "#............#............#............#",
          "#............#............#............#",
          "#............#............#............#",
          "#............#............#............#",
          "#............#............#............#",
          "#............#............#............#",
          "#............#............#............#",
          "#............#............#............#",
          "#............#............#............#",
          "#............#............#............#",
          "#............#............#............#",
          "#............#............#............#",
          "#............#............#............#",
          "#............#..br........#............#",
          "#............#............#............#",
          "#............######.......#............#",
          "#............#............#..r..b......#",
          "#......................................#",
          "#.F.W..............................f.w.#",
          "############################~~~#LL######",
          "########################################"
        ],
        objects: [
          {
            type: "plate",
            at: [7, 20],
            ch: 1
          },
          {
            type: "gate",
            at: [13, 19],
            size: [1, 2],
            ch: 1
          },
          {
            type: "plate",
            at: [22, 20],
            ch: 1
          },
          {
            type: "lever",
            at: [15, 16],
            ch: 2,
            dir: -1
          },
          {
            type: "gate",
            at: [26, 19],
            size: [1, 2],
            ch: 2
          }
        ]
      };
    }
  });

  // games/fire-and-water/levels/17-updraft.json
  var require_updraft = __commonJS({
    "games/fire-and-water/levels/17-updraft.json"(exports, module) {
      module.exports = {
        id: "17-updraft",
        name: "Updraft",
        world: 3,
        rows: [
          "########################################",
          "#......................................#",
          "#......................................#",
          "#......................................#",
          "#......................................#",
          "#......................................#",
          "#......................................#",
          "#................................f..w..#",
          "#.................^^####################",
          "#.................^^...................#",
          "#.................^b...................#",
          "#.................^^...................#",
          "#.................r^...................#",
          "#.................^^...................#",
          "#.................^^...................#",
          "#.................^^...................#",
          "#.................^^...................#",
          "#.................^^...................#",
          "#.................^^...................#",
          "#.................^^...................#",
          "#.F.W.............^^...................#",
          "#######LLL##~~~#########################",
          "########################################"
        ],
        objects: []
      };
    }
  });

  // games/fire-and-water/levels/18-twin-drafts.json
  var require_twin_drafts = __commonJS({
    "games/fire-and-water/levels/18-twin-drafts.json"(exports, module) {
      module.exports = {
        id: "18-twin-drafts",
        name: "Twin Drafts",
        world: 3,
        rows: [
          "########################################",
          "#..................##..................#",
          "#..................##..................#",
          "#..................##..................#",
          "#..................##..................#",
          "#..................##..................#",
          "#..................##..................#",
          "#..................##..................#",
          "#..................##..................#",
          "#.............f....##....w.............#",
          "#........^^#######.##.#######^^........#",
          "#........^^..................^^........#",
          "#........^^..................^^........#",
          "#........^^..................^^........#",
          "#........r^..................^b........#",
          "#........^^..................^^........#",
          "#........^^..................^^........#",
          "#........^^..................^^........#",
          "#........^^..................^^........#",
          "#........^^..................^^........#",
          "#........^^.......F..W.......^^........#",
          "########LLLLL##############~~~~~########",
          "########################################"
        ],
        objects: []
      };
    }
  });

  // games/fire-and-water/levels/19-gate-in-the-wind.json
  var require_gate_in_the_wind = __commonJS({
    "games/fire-and-water/levels/19-gate-in-the-wind.json"(exports, module) {
      module.exports = {
        id: "19-gate-in-the-wind",
        name: "Gate in the Wind",
        world: 3,
        rows: [
          "########################################",
          "#......................................#",
          "#......................................#",
          "#......................................#",
          "#......................................#",
          "#...............................f..w...#",
          "#.................^^####################",
          "#.................^^...................#",
          "#.................^^...................#",
          "#.................rb...................#",
          "#.................^^...................#",
          "#.................^^...................#",
          "#.................^^...................#",
          "#.................^^...................#",
          "#.................^^...................#",
          "#.................^^...................#",
          "#.................^^...................#",
          "#.................^^...................#",
          "#.................^^...................#",
          "#.................^^...................#",
          "#.F.W.............^^...................#",
          "###########AAA##########################",
          "########################################"
        ],
        objects: [
          {
            type: "plate",
            at: [8, 20],
            ch: 1
          },
          {
            type: "gate",
            at: [18, 13],
            size: [2, 1],
            ch: 1
          },
          {
            type: "plate",
            at: [24, 5],
            ch: 1
          }
        ]
      };
    }
  });

  // games/fire-and-water/levels/20-stairs-of-air.json
  var require_stairs_of_air = __commonJS({
    "games/fire-and-water/levels/20-stairs-of-air.json"(exports, module) {
      module.exports = {
        id: "20-stairs-of-air",
        name: "Stairs of Air",
        world: 3,
        rows: [
          "########################################",
          "#......................................#",
          "#......................................#",
          "#.............................r........#",
          "#................................f..w..#",
          "#......................^^###############",
          "#......................^^..............#",
          "#......................b^..............#",
          "#......................^^..............#",
          "#......................^^..............#",
          "#.............^^##~~#####..............#",
          "#.............^^.......................#",
          "#.............r^.......................#",
          "#.............^^.......................#",
          "#.............^^.......................#",
          "#.....^^##LL####.......................#",
          "#.....^^...............................#",
          "#.....b^...............................#",
          "#.....^^...............................#",
          "#.....^^...............................#",
          "#.F.W.^^...............................#",
          "#########AAAAAAAAAAAAAAAAAAAAAAAAAAAAAA#",
          "########################################"
        ],
        objects: []
      };
    }
  });

  // games/fire-and-water/levels/21-crosswind.json
  var require_crosswind = __commonJS({
    "games/fire-and-water/levels/21-crosswind.json"(exports, module) {
      module.exports = {
        id: "21-crosswind",
        name: "Crosswind",
        world: 3,
        rows: [
          "########################################",
          "#..........#..........#................#",
          "#.....................#................#",
          "#.....................#................#",
          "#.....................#................#",
          "#............f........#................#",
          "#.^^###########.......#................#",
          "#.^^..................#................#",
          "#.^^..................#................#",
          "#.^^..................#................#",
          "#.r^..................#................#",
          "#.^^..................#................#",
          "#.^^..................#................#",
          "#.^^..................#................#",
          "#.^^..................#................#",
          "#.^^...................................#",
          "#.^^...................................#",
          "#.^^...................................#",
          "#.^^..........................b........#",
          "#.^^...................................#",
          "#.^^..F.W...........................w..#",
          "#LLLLL#######################LLL########",
          "########################################"
        ],
        objects: [
          {
            type: "lever",
            at: [8, 5],
            ch: 1
          },
          {
            type: "gate",
            at: [11, 2],
            size: [1, 4],
            ch: 2
          },
          {
            type: "gate",
            at: [22, 15],
            size: [1, 6],
            ch: 1
          },
          {
            type: "lever",
            at: [26, 20],
            ch: 2
          }
        ]
      };
    }
  });

  // games/fire-and-water/levels/22-mirror-halls.json
  var require_mirror_halls = __commonJS({
    "games/fire-and-water/levels/22-mirror-halls.json"(exports, module) {
      module.exports = {
        id: "22-mirror-halls",
        name: "Mirror Halls",
        world: 3,
        rows: [
          "########################################",
          "#...............#..##..#...............#",
          "#...............#..##..#...............#",
          "#...............#..##..#...............#",
          "#...............#..##..#...............#",
          "#...............#..##..#...............#",
          "#...............#..##..#...............#",
          "#...............#..##..#...............#",
          "#...............#..##..#...............#",
          "#...............#..##..#...............#",
          "#...............#..##..#...............#",
          "#...............#..##..#...............#",
          "#...............#..##..#...............#",
          "#...............#..##..#...............#",
          "#...............#..##..#...............#",
          "#...#####.......#..##..#.......#####...#",
          "#...............#..##..#...............#",
          "#..................##..................#",
          "#.....r...#####....##....#####...b.....#",
          "#..................##..................#",
          "#.F..............f.##.w..............W.#",
          "#####~~~########################LLL#####",
          "########################################"
        ],
        objects: [
          {
            type: "lever",
            at: [5, 14],
            ch: 1,
            dir: -1
          },
          {
            type: "gate",
            at: [16, 17],
            size: [1, 4],
            ch: 2
          },
          {
            type: "lever",
            at: [34, 14],
            ch: 2,
            dir: 1
          },
          {
            type: "gate",
            at: [23, 17],
            size: [1, 4],
            ch: 1
          }
        ]
      };
    }
  });

  // games/fire-and-water/levels/23-lift-and-shift.json
  var require_lift_and_shift = __commonJS({
    "games/fire-and-water/levels/23-lift-and-shift.json"(exports, module) {
      module.exports = {
        id: "23-lift-and-shift",
        name: "Lift and Shift",
        world: 3,
        rows: [
          "########################################",
          "#......................................#",
          "#......................................#",
          "#......................................#",
          "#..............................f.w.....#",
          "#.............................######^^.#",
          "#...................................^^.#",
          "#...................................^^.#",
          "#...................................^^.#",
          "#.....................^^######......^b.#",
          "#.....................^^............^^.#",
          "#.....................^^............^^.#",
          "#.....................^^............^^.#",
          "#.....................^^............^^.#",
          "#.....................r^............^^.#",
          "#.....................^^............^^.#",
          "#.....................^^............^^.#",
          "#.....................^^............^^.#",
          "#.....................^^............^^.#",
          "#.....................^^............^^.#",
          "#...F.W...............^^............^^.#",
          "############AAA###########LLL###########",
          "########################################"
        ],
        objects: [
          {
            type: "lever",
            at: [34, 4],
            ch: 1
          },
          {
            type: "gate",
            at: [36, 12],
            size: [2, 1],
            ch: 1
          }
        ]
      };
    }
  });

  // games/fire-and-water/levels/24-gale-finale.json
  var require_gale_finale = __commonJS({
    "games/fire-and-water/levels/24-gale-finale.json"(exports, module) {
      module.exports = {
        id: "24-gale-finale",
        name: "Gale Finale",
        world: 3,
        rows: [
          "########################################",
          "#......................................#",
          "#......................................#",
          "#...............r......b...............#",
          "#.................f..w.................#",
          "#.............############.............#",
          "#......................................#",
          "#......................................#",
          "#..^^########..............########^^..#",
          "#..^^..............................^^..#",
          "#..^^..............................^^..#",
          "#..^^..............................^^..#",
          "#..r^..............................^b..#",
          "#..^^..............................^^..#",
          "#..^^..............................^^..#",
          "#..^^..............................^^..#",
          "#..^^..............................^^..#",
          "#..^^..............................^^..#",
          "#..^^..............................^^..#",
          "#..^^..............................^^..#",
          "#..^^.............F..W.............^^..#",
          "##LLLLL##########################~~~~~##",
          "########################################"
        ],
        objects: [
          {
            type: "lever",
            at: [9, 7],
            ch: 1
          },
          {
            type: "lever",
            at: [30, 7],
            ch: 2,
            dir: -1
          },
          {
            type: "gate",
            at: [13, 1],
            size: [1, 7],
            ch: 2
          },
          {
            type: "gate",
            at: [26, 1],
            size: [1, 7],
            ch: 1
          }
        ]
      };
    }
  });

  // games/fire-and-water/levels/25-long-way-round.json
  var require_long_way_round = __commonJS({
    "games/fire-and-water/levels/25-long-way-round.json"(exports, module) {
      module.exports = {
        id: "25-long-way-round",
        name: "Long Way Round",
        world: 4,
        rows: [
          "########################################",
          "#...........#..............#...........#",
          "#...........#..............#...........#",
          "#...........#..............#...........#",
          "#...........#..............#...........#",
          "#...........#..............#...........#",
          "#...........#..............#...........#",
          "#...........#..............#...........#",
          "#......................................#",
          "#......................................#",
          "#......................................#",
          "#..............f........w..............#",
          "#.....###########......###########.....#",
          "#.r..................................b.#",
          "#......................................#",
          "#####..............................#####",
          "#.......r......................b.......#",
          "#......#~~#..................#LL#......#",
          "#......................................#",
          "#............####......####............#",
          "#.................F..W.................#",
          "#AAAAAAAAAAA################AAAAAAAAAAA#",
          "########################################"
        ],
        objects: [
          {
            type: "lever",
            at: [4, 14],
            ch: 1,
            dir: -1
          },
          {
            type: "gate",
            at: [12, 8],
            size: [1, 4],
            ch: 2
          },
          {
            type: "lever",
            at: [35, 14],
            ch: 2,
            dir: 1
          },
          {
            type: "gate",
            at: [27, 8],
            size: [1, 4],
            ch: 1
          }
        ]
      };
    }
  });

  // games/fire-and-water/levels/26-acid-run.json
  var require_acid_run = __commonJS({
    "games/fire-and-water/levels/26-acid-run.json"(exports, module) {
      module.exports = {
        id: "26-acid-run",
        name: "Acid Run",
        world: 4,
        rows: [
          "########################################",
          "#......................................#",
          "#......................................#",
          "#......................................#",
          "#......................................#",
          "#......................................#",
          "#......................................#",
          "#......................................#",
          "#......................................#",
          "#......................................#",
          "#......................................#",
          "#......................................#",
          "#......................................#",
          "#....................b....r............#",
          "#.........r............................#",
          "#...............................b......#",
          "#...........##.........##..............#",
          "#...........................#~#........#",
          "#......##........#L#...................#",
          "#......................................#",
          "#.FW................................fw.#",
          "############AAAAAAAAAAAAAAAAAAAAAA######",
          "########################################"
        ],
        objects: []
      };
    }
  });

  // games/fire-and-water/levels/27-leapfrog.json
  var require_leapfrog = __commonJS({
    "games/fire-and-water/levels/27-leapfrog.json"(exports, module) {
      module.exports = {
        id: "27-leapfrog",
        name: "Leapfrog",
        world: 4,
        rows: [
          "########################################",
          "#..........#........#.........#........#",
          "#..........#........#.........#........#",
          "#..........#........#.........#........#",
          "#..........#........#.........#........#",
          "#..........#........#.........#........#",
          "#..........#........#.........#........#",
          "#..........#........#.........#........#",
          "#..........#........#.........#........#",
          "#..........#........#.........#........#",
          "#..........#........#.........#........#",
          "#..........#........#.........#........#",
          "#..........#........#.........#........#",
          "#..........#........#.........#........#",
          "#..........#........#.........#........#",
          "#..........#........#.........#........#",
          "#..........#........#.........#........#",
          "#..............b.........r.............#",
          "#......................................#",
          "#......................................#",
          "#.F.W...............................fw.#",
          "###############L#########~########A#####",
          "########################################"
        ],
        objects: [
          {
            type: "plate",
            at: [10, 20],
            ch: 1
          },
          {
            type: "gate",
            at: [11, 17],
            size: [1, 4],
            ch: 1
          },
          {
            type: "plate",
            at: [13, 20],
            ch: 1
          },
          {
            type: "plate",
            at: [17, 20],
            ch: 2
          },
          {
            type: "gate",
            at: [20, 17],
            size: [1, 4],
            ch: 2
          },
          {
            type: "plate",
            at: [22, 20],
            ch: 2
          },
          {
            type: "plate",
            at: [27, 20],
            ch: 3
          },
          {
            type: "gate",
            at: [30, 17],
            size: [1, 4],
            ch: 3
          },
          {
            type: "plate",
            at: [32, 20],
            ch: 3
          }
        ]
      };
    }
  });

  // games/fire-and-water/levels/28-switchback.json
  var require_switchback = __commonJS({
    "games/fire-and-water/levels/28-switchback.json"(exports, module) {
      module.exports = {
        id: "28-switchback",
        name: "Switchback",
        world: 4,
        rows: [
          "########################################",
          "#.............................#........#",
          "#.............................#........#",
          "#.............................#........#",
          "#.............................#........#",
          "#.............................#........#",
          "#.............................#........#",
          "#.............................#........#",
          "#.............................#........#",
          "#.............................#........#",
          "#.............................#........#",
          "#......................................#",
          "#......................................#",
          "#..................r...................#",
          "#...................................f..#",
          "#.......########LLLLLLL#################",
          "#......................................#",
          "#......................................#",
          "#...###................................#",
          "#..................b...................#",
          "#.FW................................w..#",
          "################~~~~~~~#################",
          "########################################"
        ],
        objects: [
          {
            type: "lever",
            at: [26, 14],
            ch: 1,
            toggle: true
          },
          {
            type: "gate",
            at: [30, 11],
            size: [1, 4],
            ch: 1
          },
          {
            type: "gate",
            at: [30, 16],
            size: [1, 5],
            ch: 1,
            invert: true
          }
        ]
      };
    }
  });

  // games/fire-and-water/levels/29-fan-relay.json
  var require_fan_relay = __commonJS({
    "games/fire-and-water/levels/29-fan-relay.json"(exports, module) {
      module.exports = {
        id: "29-fan-relay",
        name: "Fan Relay",
        world: 4,
        rows: [
          "########################################",
          "#......................................#",
          "#......................................#",
          "#.....................f.......w........#",
          "#.........^^#############...######^^...#",
          "#.........^^......................^^...#",
          "#.........^^......................^^...#",
          "#.........^^......................^^...#",
          "#.........r^......................^b...#",
          "#.........^^......................^^...#",
          "#.........^^......................^^...#",
          "#.........^^......................^^...#",
          "#.........^^......................^^...#",
          "#.........^^......................^^...#",
          "#.........^^......................^^...#",
          "#.........^^......................^^...#",
          "#.........^^......................^^...#",
          "#.........^^......................^^...#",
          "#.........^^......................^^...#",
          "#.........^^......................^^...#",
          "#.........^^....F.......W.........^^...#",
          "#######LLLLLLL############AA####~~~~~~##",
          "########################################"
        ],
        objects: [
          {
            type: "gate",
            at: [10, 14],
            size: [2, 1],
            ch: 1
          },
          {
            type: "plate",
            at: [16, 3],
            ch: 2
          },
          {
            type: "plate",
            at: [20, 20],
            ch: 1
          },
          {
            type: "gate",
            at: [34, 14],
            size: [2, 1],
            ch: 2
          }
        ]
      };
    }
  });

  // games/fire-and-water/levels/30-mirror-core.json
  var require_mirror_core = __commonJS({
    "games/fire-and-water/levels/30-mirror-core.json"(exports, module) {
      module.exports = {
        id: "30-mirror-core",
        name: "Mirror Core",
        world: 4,
        rows: [
          "########################################",
          "#......................................#",
          "#......................................#",
          "#......................................#",
          "#......................................#",
          "#......................................#",
          "#......................................#",
          "#......................................#",
          "#......................................#",
          "#......................................#",
          "#.................f..w.................#",
          "#.......^^####################^^.......#",
          "#.......r^.........##.........^b.......#",
          "#.......^^.........##.........^^.......#",
          "#.......^^.........##.........^^.......#",
          "#.......^^.........##.........^^.......#",
          "#.......^^.........##.........^^.......#",
          "#.......^^.........##.........^^.......#",
          "#.......^^.r.......##.......b.^^.......#",
          "#.......^^.........##.........^^.......#",
          "#.......^^.....F...##...W.....^^.......#",
          "###########~~##############LL###########",
          "########################################"
        ],
        objects: [
          {
            type: "lever",
            at: [4, 20],
            ch: 1,
            dir: -1
          },
          {
            type: "gate",
            at: [8, 13],
            size: [2, 1],
            ch: 2
          },
          {
            type: "lever",
            at: [35, 20],
            ch: 2,
            dir: 1
          },
          {
            type: "gate",
            at: [30, 13],
            size: [2, 1],
            ch: 1
          }
        ]
      };
    }
  });

  // games/fire-and-water/levels/31-every-trick.json
  var require_every_trick = __commonJS({
    "games/fire-and-water/levels/31-every-trick.json"(exports, module) {
      module.exports = {
        id: "31-every-trick",
        name: "Every Trick",
        world: 4,
        rows: [
          "########################################",
          "#...........#.............#............#",
          "#...........#.............#............#",
          "#...........#.............#............#",
          "#...........#.............#............#",
          "#...........#.............#............#",
          "#...........#.............#............#",
          "#...........#.............#............#",
          "#...........#.............#............#",
          "#...........#.............#............#",
          "#...........#...........r.#............#",
          "#...........#.............#............#",
          "#...........#...^^#########............#",
          "#...........#...b^........#............#",
          "#...........#...^^........#............#",
          "#.r.............^^.....................#",
          "#...............^^.....................#",
          "######..........^^.....................#",
          "#...............^^.............r..b....#",
          "#...............^^.....................#",
          "#......F.W......^^...................fw#",
          "##############################~~~#LL####",
          "########################################"
        ],
        objects: [
          {
            type: "lever",
            at: [3, 16],
            ch: 1,
            dir: -1
          },
          {
            type: "gate",
            at: [12, 15],
            size: [1, 6],
            ch: 1
          },
          {
            type: "plate",
            at: [22, 11],
            ch: 2
          },
          {
            type: "gate",
            at: [26, 15],
            size: [1, 6],
            ch: 2
          },
          {
            type: "lever",
            at: [28, 20],
            ch: 2
          }
        ]
      };
    }
  });

  // games/fire-and-water/levels/32-twin-core.json
  var require_twin_core = __commonJS({
    "games/fire-and-water/levels/32-twin-core.json"(exports, module) {
      module.exports = {
        id: "32-twin-core",
        name: "Twin Core",
        world: 4,
        rows: [
          "########################################",
          "#......................................#",
          "#......................................#",
          "#......................................#",
          "#......................................#",
          "#......................................#",
          "#......................................#",
          "#......................................#",
          "#..........w................f..........#",
          "#.........#########^^#########.........#",
          "#..................^^..................#",
          "#..................br..................#",
          "#..................^^..................#",
          "#..................^^..................#",
          "#..^^########..##########..########^^..#",
          "#..^^..............................^^..#",
          "#..^^..............................^^..#",
          "#..^^..............................^^..#",
          "#..b^..............................r^..#",
          "#..^^..............................^^..#",
          "#..^^............F....W............^^..#",
          "##~~~~~~####AA############AA####LLLLLL##",
          "########################################"
        ],
        objects: [
          {
            type: "lever",
            at: [9, 13],
            ch: 1
          },
          {
            type: "lever",
            at: [30, 13],
            ch: 2,
            dir: -1
          },
          {
            type: "gate",
            at: [19, 12],
            size: [2, 1],
            ch: 1
          },
          {
            type: "gate",
            at: [19, 10],
            size: [2, 1],
            ch: 2
          },
          {
            type: "plate",
            at: [16, 8],
            ch: 4
          },
          {
            type: "gate",
            at: [14, 6],
            size: [1, 3],
            ch: 3
          },
          {
            type: "plate",
            at: [23, 8],
            ch: 3
          },
          {
            type: "gate",
            at: [25, 6],
            size: [1, 3],
            ch: 4
          },
          {
            type: "plate",
            at: [27, 8],
            ch: 3
          }
        ]
      };
    }
  });

  // games/fire-and-water/levels/33-first-crate.json
  var require_first_crate = __commonJS({
    "games/fire-and-water/levels/33-first-crate.json"(exports, module) {
      module.exports = {
        id: "33-first-crate",
        name: "First Crate",
        world: 5,
        rows: [
          "########################################",
          "#......................................#",
          "#......................................#",
          "#......................................#",
          "#......................................#",
          "#......................................#",
          "#......................................#",
          "#......................................#",
          "#......................................#",
          "#......................................#",
          "#......................................#",
          "#......................................#",
          "#......................................#",
          "#......................................#",
          "#.......................r..b...........#",
          "#......................................#",
          "#...............................f..w...#",
          "#...................####################",
          "#............r.b....####################",
          "#...................####################",
          "#.F.W.....X.........####################",
          "########################################",
          "########################################"
        ],
        objects: []
      };
    }
  });

  // games/fire-and-water/levels/34-hold-the-door.json
  var require_hold_the_door = __commonJS({
    "games/fire-and-water/levels/34-hold-the-door.json"(exports, module) {
      module.exports = {
        id: "34-hold-the-door",
        name: "Hold the Door",
        world: 5,
        rows: [
          "########################################",
          "#...................#..................#",
          "#...................#..................#",
          "#...................#..................#",
          "#...................#..................#",
          "#...................#..................#",
          "#...................#..................#",
          "#...................#..................#",
          "#...................#..................#",
          "#...................#..................#",
          "#...................#..................#",
          "#...................#..................#",
          "#...................#..................#",
          "#...................#..................#",
          "#...................#..................#",
          "#...................#..................#",
          "#...................#..................#",
          "#......................................#",
          "#.......................b.....r........#",
          "#......................................#",
          "#.F.W...X.........................f.w..#",
          "########################LL###~~#########",
          "########################################"
        ],
        objects: [
          {
            type: "plate",
            at: [12, 20],
            ch: 1
          },
          {
            type: "gate",
            at: [20, 17],
            size: [1, 4],
            ch: 1
          }
        ]
      };
    }
  });

  // games/fire-and-water/levels/35-stairway.json
  var require_stairway = __commonJS({
    "games/fire-and-water/levels/35-stairway.json"(exports, module) {
      module.exports = {
        id: "35-stairway",
        name: "Crate Stairway",
        world: 5,
        rows: [
          "########################################",
          "#......................................#",
          "#......................................#",
          "#......................................#",
          "#......................................#",
          "#......................................#",
          "#......................................#",
          "#......................................#",
          "#......................................#",
          "#......................................#",
          "#......................................#",
          "#...........................r..b.......#",
          "#......................................#",
          "#.................................f.w..#",
          "#......................#################",
          "#......................#################",
          "#......................#################",
          "#..................X...#################",
          "#............b.r.#######################",
          "#................#######################",
          "#.F.W............#######################",
          "#############L#~########################",
          "########################################"
        ],
        objects: []
      };
    }
  });

  // games/fire-and-water/levels/36-wedge-it.json
  var require_wedge_it = __commonJS({
    "games/fire-and-water/levels/36-wedge-it.json"(exports, module) {
      module.exports = {
        id: "36-wedge-it",
        name: "Wedge It",
        world: 5,
        rows: [
          "########################################",
          "#...............#............#.........#",
          "#...............#............#.........#",
          "#...............#............#.........#",
          "#...............#............#.........#",
          "#...............#............#.........#",
          "#...............#............#.........#",
          "#...............#............#.........#",
          "#...............#............#.........#",
          "#...............#............#.........#",
          "#...............#............#.........#",
          "#...............#............#.........#",
          "#...............#............#.........#",
          "#...............#............#.........#",
          "#...............#............#.........#",
          "#...............#............#.........#",
          "#...............#............#.........#",
          "#......................................#",
          "#..................b.............r.....#",
          "#......................................#",
          "#.F.W..........X..........X........f.w.#",
          "###################LL###########~~######",
          "########################################"
        ],
        objects: [
          {
            type: "plate",
            at: [13, 20],
            ch: 1
          },
          {
            type: "gate",
            at: [16, 17],
            size: [1, 4],
            ch: 1
          },
          {
            type: "plate",
            at: [23, 20],
            ch: 2
          },
          {
            type: "gate",
            at: [29, 17],
            size: [1, 4],
            ch: 2
          }
        ]
      };
    }
  });

  // games/fire-and-water/levels/37-special-delivery.json
  var require_special_delivery = __commonJS({
    "games/fire-and-water/levels/37-special-delivery.json"(exports, module) {
      module.exports = {
        id: "37-special-delivery",
        name: "Special Delivery",
        world: 5,
        rows: [
          "########################################",
          "#...................#..................#",
          "#...................#..................#",
          "#...................#..................#",
          "#...................#..................#",
          "#...................#..................#",
          "#...................#..................#",
          "#...................#..................#",
          "#...................#..................#",
          "#...................#..................#",
          "#...................#..................#",
          "#...................#..................#",
          "#...................#..................#",
          "#..r.b..............#..................#",
          "#.......X...........#..................#",
          "##########..........#..................#",
          "#...................#..................#",
          "#......................................#",
          "#.........###.............b...r........#",
          "#......................................#",
          "#.F.W..............................f.w.#",
          "#########################LLL##~~########",
          "########################################"
        ],
        objects: [
          {
            type: "plate",
            at: [10, 17],
            ch: 1
          },
          {
            type: "plate",
            at: [11, 20],
            ch: 1
          },
          {
            type: "gate",
            at: [20, 17],
            size: [1, 4],
            ch: 1
          }
        ]
      };
    }
  });

  // games/fire-and-water/levels/38-box-train.json
  var require_box_train = __commonJS({
    "games/fire-and-water/levels/38-box-train.json"(exports, module) {
      module.exports = {
        id: "38-box-train",
        name: "Box Train",
        world: 5,
        rows: [
          "########################################",
          "#.............#.........#..............#",
          "#.............#.........#..............#",
          "#.............#.........#..............#",
          "#.............#.........#..............#",
          "#.............#.........#..............#",
          "#.............#.........#..............#",
          "#.............#.........#..............#",
          "#.............#.........#..............#",
          "#.............#.........#..............#",
          "#.............#.........#..............#",
          "#.............#.........#..............#",
          "#.............#.........#..............#",
          "#.............#.........#..............#",
          "#.............#.........#..............#",
          "#.............#.........#..............#",
          "#.............#.........#..............#",
          "#......................................#",
          "#................r...b.....b....r......#",
          "#......................................#",
          "#.FW..X....X.......................f.w.#",
          "###########################LL##~~#######",
          "########################################"
        ],
        objects: [
          {
            type: "plate",
            at: [8, 20],
            ch: 1
          },
          {
            type: "gate",
            at: [14, 17],
            size: [1, 4],
            ch: 1
          },
          {
            type: "plate",
            at: [19, 20],
            ch: 2
          },
          {
            type: "gate",
            at: [24, 17],
            size: [1, 4],
            ch: 2
          }
        ]
      };
    }
  });

  // games/fire-and-water/levels/39-crate-divide.json
  var require_crate_divide = __commonJS({
    "games/fire-and-water/levels/39-crate-divide.json"(exports, module) {
      module.exports = {
        id: "39-crate-divide",
        name: "Crate Divide",
        world: 5,
        rows: [
          "########################################",
          "#..................##..................#",
          "#..................##..................#",
          "#..................##..................#",
          "#..................##..................#",
          "#..................##..................#",
          "#..................##..................#",
          "#..................##..................#",
          "#..................##..................#",
          "#..................##..................#",
          "#..................##..................#",
          "#..................##..................#",
          "#..................##..................#",
          "#..............r...##...b..............#",
          "#..................##..................#",
          "#..................##..................#",
          "#................f.##.w................#",
          "#.............############.............#",
          "#.....r.......############.......b.....#",
          "#.............############.............#",
          "#.F.......X...############...X.......W.#",
          "#####~~~########################LLL#####",
          "########################################"
        ],
        objects: []
      };
    }
  });

  // games/fire-and-water/levels/40-crate-escape.json
  var require_crate_escape = __commonJS({
    "games/fire-and-water/levels/40-crate-escape.json"(exports, module) {
      module.exports = {
        id: "40-crate-escape",
        name: "Crate Escape",
        world: 5,
        rows: [
          "########################################",
          "#............#................#........#",
          "#............#................#........#",
          "#............#................#........#",
          "#............#................#........#",
          "#............#................#........#",
          "#............#................#........#",
          "#............#................#........#",
          "#............#................#........#",
          "#............#................#........#",
          "#............#................#........#",
          "#............#................#........#",
          "#............#................#........#",
          "#............#.............b..#........#",
          "#............#...................r.....#",
          "#............#.........................#",
          "#............#......................f.w#",
          "#........................########~~#####",
          "#..................b.....###############",
          "#........................###############",
          "#.F.W..X.............X...###############",
          "################AA######################",
          "########################################"
        ],
        objects: [
          {
            type: "plate",
            at: [10, 20],
            ch: 1
          },
          {
            type: "gate",
            at: [13, 17],
            size: [1, 4],
            ch: 1
          },
          {
            type: "gate",
            at: [30, 14],
            size: [1, 3],
            ch: 2
          },
          {
            type: "plate",
            at: [27, 16],
            ch: 2
          }
        ]
      };
    }
  });

  // games/fire-and-water/levels/41-going-down.json
  var require_going_down = __commonJS({
    "games/fire-and-water/levels/41-going-down.json"(exports, module) {
      module.exports = {
        id: "41-going-down",
        name: "Going Down",
        world: 6,
        rows: [
          "########################################",
          "#...........#..........................#",
          "#...........#..........................#",
          "#...........#..........................#",
          "#...........#..........................#",
          "#...........#..........................#",
          "#...........#..........................#",
          "#...........#..........................#",
          "#...........#..........................#",
          "#.F.W.......#..........................#",
          "#########...#..........................#",
          "#########...#..........................#",
          "#########...#..........................#",
          "#########...#..........................#",
          "#########...#..........................#",
          "#########...#..........................#",
          "#########...#..r......b................#",
          "#########..............................#",
          "#########............####..###.........#",
          "#########...######.....................#",
          "#########..........................f.w.#",
          "#AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA######",
          "########################################"
        ],
        objects: [
          {
            type: "pulley",
            a: [9, 10],
            b: [30, 12],
            w: 3,
            min: -8,
            max: 9
          }
        ]
      };
    }
  });

  // games/fire-and-water/levels/42-one-at-a-time.json
  var require_one_at_a_time = __commonJS({
    "games/fire-and-water/levels/42-one-at-a-time.json"(exports, module) {
      module.exports = {
        id: "42-one-at-a-time",
        name: "One at a Time",
        world: 6,
        rows: [
          "########################################",
          "#......................................#",
          "#......................................#",
          "#......................................#",
          "#......................................#",
          "#......................................#",
          "#......................................#",
          "#......................................#",
          "#......................................#",
          "#......................................#",
          "#......................................#",
          "#......................................#",
          "#......................................#",
          "#.................rb...................#",
          "#.............r........b...............#",
          "#......................................#",
          "#........X.FW....................f..w..#",
          "###......####............###############",
          "###......####............###############",
          "###......####............###############",
          "###......####............###############",
          "#############AAAAAAAAAAAA###############",
          "########################################"
        ],
        objects: [
          {
            type: "pulley",
            a: [3, 17],
            b: [16, 20],
            w: 6,
            min: 0,
            max: 3
          }
        ]
      };
    }
  });

  // games/fire-and-water/levels/43-counterweight.json
  var require_counterweight = __commonJS({
    "games/fire-and-water/levels/43-counterweight.json"(exports, module) {
      module.exports = {
        id: "43-counterweight",
        name: "Counterweight",
        world: 6,
        rows: [
          "########################################",
          "#......................................#",
          "#......................................#",
          "#......................................#",
          "#.............................b........#",
          "#......................b...............#",
          "#......................................#",
          "#..............................w.......#",
          "#........................###############",
          "#........................###############",
          "#........................###############",
          "#........................###############",
          "#........................###############",
          "#.F.W....X...............###############",
          "#############...######...###############",
          "#############...########################",
          "#############...########################",
          "#############...########################",
          "#############..........................#",
          "#############.......r......r...........#",
          "#############.....................f....#",
          "################LLLLLLLLLLLLLLLLLLLLLLL#",
          "########################################"
        ],
        objects: [
          {
            type: "pulley",
            a: [13, 14],
            b: [22, 14],
            w: 3,
            min: 0,
            max: 6
          }
        ]
      };
    }
  });

  // games/fire-and-water/levels/44-pulley-step.json
  var require_pulley_step = __commonJS({
    "games/fire-and-water/levels/44-pulley-step.json"(exports, module) {
      module.exports = {
        id: "44-pulley-step",
        name: "Pulley Step",
        world: 6,
        rows: [
          "########################################",
          "#......................................#",
          "#......................................#",
          "#......................................#",
          "#......................................#",
          "#......................................#",
          "#......................................#",
          "#......................................#",
          "#...........................b....r.....#",
          "#......................................#",
          "#..................................f.w.#",
          "#......................b.###LL##~~######",
          "#......................r.###############",
          "#........................###############",
          "#........................###############",
          "#........................###############",
          "#.F.W....X...............###############",
          "#############...######...###############",
          "#############...######...###############",
          "#############...######...###############",
          "#############...######...###############",
          "########################################",
          "########################################"
        ],
        objects: [
          {
            type: "pulley",
            a: [13, 17],
            b: [22, 17],
            w: 3,
            min: 0,
            max: 3
          }
        ]
      };
    }
  });

  // games/fire-and-water/levels/45-seesaw.json
  var require_seesaw = __commonJS({
    "games/fire-and-water/levels/45-seesaw.json"(exports, module) {
      module.exports = {
        id: "45-seesaw",
        name: "Seesaw",
        world: 6,
        rows: [
          "########################################",
          "#......................................#",
          "#......................................#",
          "#......................................#",
          "#......................................#",
          "#......................................#",
          "#......................................#",
          "#......................................#",
          "#......................................#",
          "#......................................#",
          "#......................................#",
          "#......................................#",
          "#......r.....b........b.....r..........#",
          "#......................................#",
          "#.FW..............................f.w..#",
          "#####...........######LL###~~###########",
          "#####...........########################",
          "#####...........########################",
          "#####...........########################",
          "#####...........########################",
          "#####...........########################",
          "#AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA#",
          "########################################"
        ],
        objects: [
          {
            type: "pulley",
            a: [6, 16],
            b: [12, 16],
            w: 3,
            min: -3,
            max: 3
          }
        ]
      };
    }
  });

  // games/fire-and-water/levels/46-heavy-lifting.json
  var require_heavy_lifting = __commonJS({
    "games/fire-and-water/levels/46-heavy-lifting.json"(exports, module) {
      module.exports = {
        id: "46-heavy-lifting",
        name: "Heavy Lifting",
        world: 6,
        rows: [
          "########################################",
          "#......................................#",
          "#......................................#",
          "#......................................#",
          "#.............................r........#",
          "#......................r...............#",
          "#......................................#",
          "#..............................f.......#",
          "#........................###############",
          "#........................###############",
          "#........................###############",
          "#........................###############",
          "#........................###############",
          "#.W.F....X...............###############",
          "#############...######...###############",
          "#############...########################",
          "#############...########################",
          "#############...########################",
          "#############..........................#",
          "#############.......b......b...........#",
          "#############.....................w....#",
          "################~~~~~~~~~~~~~~~~~~~~~~~#",
          "########################################"
        ],
        objects: [
          {
            type: "pulley",
            a: [13, 14],
            b: [22, 14],
            w: 3,
            min: 0,
            max: 6
          }
        ]
      };
    }
  });

  // games/fire-and-water/levels/47-seesaw-crossing.json
  var require_seesaw_crossing = __commonJS({
    "games/fire-and-water/levels/47-seesaw-crossing.json"(exports, module) {
      module.exports = {
        id: "47-seesaw-crossing",
        name: "Seesaw Crossing",
        world: 6,
        rows: [
          "########################################",
          "#......................................#",
          "#......................................#",
          "#......................................#",
          "#......................................#",
          "#......................................#",
          "#......................................#",
          "#......................................#",
          "#......................................#",
          "#......................................#",
          "#......................................#",
          "#......................................#",
          "#......r.....b..r.b..b.....r...........#",
          "#......................................#",
          "#.FW..............................f.w..#",
          "#####...........###...........##########",
          "#####...........###...........##########",
          "#####...........###...........##########",
          "#####...........###...........##########",
          "#####...........###...........##########",
          "#####...........###...........##########",
          "#AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA#",
          "########################################"
        ],
        objects: [
          {
            type: "pulley",
            a: [6, 16],
            b: [12, 16],
            w: 3,
            min: -3,
            max: 3
          },
          {
            type: "pulley",
            a: [20, 16],
            b: [26, 16],
            w: 3,
            min: -3,
            max: 3
          }
        ]
      };
    }
  });

  // games/fire-and-water/levels/48-mill-finale.json
  var require_mill_finale = __commonJS({
    "games/fire-and-water/levels/48-mill-finale.json"(exports, module) {
      module.exports = {
        id: "48-mill-finale",
        name: "Mill Finale",
        world: 6,
        rows: [
          "########################################",
          "#......................................#",
          "#......................................#",
          "#......................................#",
          "#......................................#",
          "#......................................#",
          "#......................................#",
          "#......................................#",
          "#................................rb....#",
          "#......................................#",
          "#.........................X..........fw#",
          "#......................b.###.........###",
          "#......................r.###.........###",
          "#........................###.........###",
          "#........................###.........###",
          "#........................######......###",
          "#.F.W....X...............######......###",
          "#############...######...######......###",
          "#############...######...######......###",
          "#############...######...######......###",
          "#############...######...######......###",
          "###############################AAAAAA###",
          "########################################"
        ],
        objects: [
          {
            type: "pulley",
            a: [13, 17],
            b: [22, 17],
            w: 3,
            min: 0,
            max: 3
          },
          {
            type: "pulley",
            a: [28, 11],
            b: [32, 14],
            w: 3,
            min: 0,
            max: 3
          }
        ]
      };
    }
  });

  // games/fire-and-water/levels/49-wedge-and-lift.json
  var require_wedge_and_lift = __commonJS({
    "games/fire-and-water/levels/49-wedge-and-lift.json"(exports, module) {
      module.exports = {
        id: "49-wedge-and-lift",
        name: "Wedge and Lift",
        world: 7,
        rows: [
          "########################################",
          "#...........#..........................#",
          "#...........#..........................#",
          "#...........#..........................#",
          "#...........#..........................#",
          "#...........#..........................#",
          "#...........#..........................#",
          "#...........#..........................#",
          "#...........#..........................#",
          "#...........#..........................#",
          "#...........#....................f..w..#",
          "#...........#...........b.##############",
          "#...........#...........r.##############",
          "#.......r.b...............##############",
          "#.........................##############",
          "#.........................##############",
          "#.F.W....X................##############",
          "##############...######...##############",
          "##############...######...##############",
          "##############...######...##############",
          "##############...######...##############",
          "########################################",
          "########################################"
        ],
        objects: [
          {
            type: "plate",
            at: [6, 16],
            ch: 1
          },
          {
            type: "gate",
            at: [12, 13],
            size: [1, 4],
            ch: 1
          },
          {
            type: "pulley",
            a: [14, 17],
            b: [23, 17],
            w: 3,
            min: 0,
            max: 3
          }
        ]
      };
    }
  });

  // games/fire-and-water/levels/50-lever-lift.json
  var require_lever_lift = __commonJS({
    "games/fire-and-water/levels/50-lever-lift.json"(exports, module) {
      module.exports = {
        id: "50-lever-lift",
        name: "Lever Lift",
        world: 7,
        rows: [
          "########################################",
          "#...............................#......#",
          "#...............................#......#",
          "#...............................#......#",
          "#..........................b....#......#",
          "#......................b...............#",
          "#......................................#",
          "#..................................w...#",
          "#........................###############",
          "#........................###############",
          "#........................###############",
          "#........................###############",
          "#........................###############",
          "#.F.W....X...............###############",
          "#############...######...###############",
          "#############...########################",
          "#############...########################",
          "#############...########################",
          "#############..........................#",
          "#############.......r.........r........#",
          "#############.......................f..#",
          "################LLLLLLLLLLLLLLLLLLLLLLL#",
          "########################################"
        ],
        objects: [
          {
            type: "pulley",
            a: [13, 14],
            b: [22, 14],
            w: 3,
            min: 0,
            max: 6
          },
          {
            type: "lever",
            at: [28, 20],
            ch: 1
          },
          {
            type: "gate",
            at: [32, 5],
            size: [1, 3],
            ch: 1
          }
        ]
      };
    }
  });

  // games/fire-and-water/levels/51-crate-on-the-lift.json
  var require_crate_on_the_lift = __commonJS({
    "games/fire-and-water/levels/51-crate-on-the-lift.json"(exports, module) {
      module.exports = {
        id: "51-crate-on-the-lift",
        name: "Crate on the Lift",
        world: 7,
        rows: [
          "########################################",
          "#............#............#............#",
          "#............#............#............#",
          "#............#............#............#",
          "#............#............#............#",
          "#............#............#............#",
          "#............#............#............#",
          "#............#............#............#",
          "#............#............#............#",
          "#............#............#............#",
          "#.F.W..X.....#............#............#",
          "##########...#............#............#",
          "##########...#............#............#",
          "##########...#............#............#",
          "##########...#............#............#",
          "##########...#............#............#",
          "##########.......r.....b..#............#",
          "##########.............................#",
          "##########.........................f.w.#",
          "##########....################...#######",
          "##########....################...#######",
          "#AAAAAAAAAAAAA##########################",
          "########################################"
        ],
        objects: [
          {
            type: "pulley",
            a: [10, 11],
            b: [30, 11],
            w: 3,
            min: -7,
            max: 7
          },
          {
            type: "plate",
            at: [20, 18],
            ch: 1
          },
          {
            type: "gate",
            at: [26, 17],
            size: [1, 2],
            ch: 1
          }
        ]
      };
    }
  });

  // games/fire-and-water/levels/52-balancing-act.json
  var require_balancing_act = __commonJS({
    "games/fire-and-water/levels/52-balancing-act.json"(exports, module) {
      module.exports = {
        id: "52-balancing-act",
        name: "Balancing Act",
        world: 7,
        rows: [
          "########################################",
          "#........................#.............#",
          "#........................#.............#",
          "#........................#.............#",
          "#........................#.............#",
          "#........................#.............#",
          "#........................#.............#",
          "#........................#.............#",
          "#........................#.............#",
          "#........................#.............#",
          "#........................#.............#",
          "#......................................#",
          "#......r.....b..............b...r......#",
          "#......................................#",
          "#.FW..................X............f.w.#",
          "#####...........############LL#~~#######",
          "#####...........########################",
          "#####...........########################",
          "#####...........########################",
          "#####...........########################",
          "#####...........########################",
          "#AAAAAAAAAAAAAAAA#######################",
          "########################################"
        ],
        objects: [
          {
            type: "pulley",
            a: [6, 16],
            b: [12, 16],
            w: 3,
            min: -3,
            max: 3
          },
          {
            type: "plate",
            at: [19, 14],
            ch: 1
          },
          {
            type: "gate",
            at: [25, 11],
            size: [1, 4],
            ch: 1
          }
        ]
      };
    }
  });

  // games/fire-and-water/levels/53-split-decision.json
  var require_split_decision = __commonJS({
    "games/fire-and-water/levels/53-split-decision.json"(exports, module) {
      module.exports = {
        id: "53-split-decision",
        name: "Split Decision",
        world: 7,
        rows: [
          "########################################",
          "#............#.....##.....#............#",
          "#............#.....##.....#............#",
          "#............#.....##.....#............#",
          "#............#.....##.....#............#",
          "#............#.....##.....#............#",
          "#............#.....##.....#............#",
          "#............#.....##.....#............#",
          "#............#.....##.....#............#",
          "#............#.....##.....#............#",
          "#............#.....##.....#............#",
          "#............#.....##.....#............#",
          "#............#.....##.....#............#",
          "#............#.....##.....#............#",
          "#............#.....##.....#............#",
          "#............#.....##.....#............#",
          "#............#.....##.....#............#",
          "#..................##..................#",
          "#...............r..##..b...............#",
          "#..................##..................#",
          "#.F..X...........f.##.w...........X..W.#",
          "###############~~######LL###############",
          "########################################"
        ],
        objects: [
          {
            type: "plate",
            at: [9, 20],
            ch: 1
          },
          {
            type: "gate",
            at: [13, 17],
            size: [1, 4],
            ch: 2
          },
          {
            type: "plate",
            at: [30, 20],
            ch: 2
          },
          {
            type: "gate",
            at: [26, 17],
            size: [1, 4],
            ch: 1
          }
        ]
      };
    }
  });

  // games/fire-and-water/levels/54-weighty-matters.json
  var require_weighty_matters = __commonJS({
    "games/fire-and-water/levels/54-weighty-matters.json"(exports, module) {
      module.exports = {
        id: "54-weighty-matters",
        name: "Weighty Matters",
        world: 7,
        rows: [
          "########################################",
          "#............................#.........#",
          "#............................#.........#",
          "#............................#.........#",
          "#............................#.........#",
          "#............................#.........#",
          "#............................#.........#",
          "#............................#.........#",
          "#..........................b...r.......#",
          "#......................................#",
          "#.................................f..w.#",
          "#......................b.###############",
          "#......................r.###############",
          "#........................###############",
          "#........................###############",
          "#........................###############",
          "#.FW.X....X..............###############",
          "#############...######...###############",
          "#############...######...###############",
          "#############...######...###############",
          "#############...######...###############",
          "########################################",
          "########################################"
        ],
        objects: [
          {
            type: "pulley",
            a: [13, 17],
            b: [22, 17],
            w: 3,
            min: 0,
            max: 3
          },
          {
            type: "plate",
            at: [7, 16],
            ch: 1
          },
          {
            type: "gate",
            at: [29, 8],
            size: [1, 3],
            ch: 1
          }
        ]
      };
    }
  });

  // games/fire-and-water/levels/55-bridges.json
  var require_bridges = __commonJS({
    "games/fire-and-water/levels/55-bridges.json"(exports, module) {
      module.exports = {
        id: "55-bridges",
        name: "Bridges",
        world: 7,
        rows: [
          "########################################",
          "#......................................#",
          "#......................................#",
          "#......................................#",
          "#......................................#",
          "#......................................#",
          "#......................................#",
          "#......................................#",
          "#......................................#",
          "#......................................#",
          "#......................................#",
          "#......................................#",
          "#......................................#",
          "#......................................#",
          "#..............rb..............rb......#",
          "#......................................#",
          "#.......X.FW.........X..............f.w#",
          "###....#####........###...##.......#####",
          "###....#####........###...##.......#####",
          "###....#####........###...##.......#####",
          "###....#####........###...##.......#####",
          "############AAAAAAAA########AAAAAAA#####",
          "########################################"
        ],
        objects: [
          {
            type: "pulley",
            a: [3, 17],
            b: [14, 20],
            w: 4,
            min: 0,
            max: 3
          },
          {
            type: "pulley",
            a: [23, 17],
            b: [30, 20],
            w: 3,
            min: 0,
            max: 3
          }
        ]
      };
    }
  });

  // games/fire-and-water/levels/56-down-and-across.json
  var require_down_and_across = __commonJS({
    "games/fire-and-water/levels/56-down-and-across.json"(exports, module) {
      module.exports = {
        id: "56-down-and-across",
        name: "Down and Across",
        world: 7,
        rows: [
          "########################################",
          "#...........#..........................#",
          "#...........#..........................#",
          "#...........#..........................#",
          "#...........#..........................#",
          "#.....rb....#..........................#",
          "#...........#..........................#",
          "#.F.W.......#..........................#",
          "#########...#..........................#",
          "#########...#..........................#",
          "#########...#..........................#",
          "#########...#..........................#",
          "#########...#..........................#",
          "#########...#..........................#",
          "#########.................rb...........#",
          "#########..............................#",
          "#########......X..............f.w......#",
          "#########...######...##......#####...###",
          "#########...######...##......#####...###",
          "#########...######...##......#####...###",
          "#########...######...##......#####...###",
          "#AAAAAAAAAAA###########AAAAAAAAAAA######",
          "########################################"
        ],
        objects: [
          {
            type: "pulley",
            a: [9, 8],
            b: [34, 14],
            w: 3,
            min: -5,
            max: 9
          },
          {
            type: "pulley",
            a: [18, 17],
            b: [25, 20],
            w: 3,
            min: 0,
            max: 3
          }
        ]
      };
    }
  });

  // games/fire-and-water/levels/57-fan-and-crate.json
  var require_fan_and_crate = __commonJS({
    "games/fire-and-water/levels/57-fan-and-crate.json"(exports, module) {
      module.exports = {
        id: "57-fan-and-crate",
        name: "Fan and Crate",
        world: 8,
        rows: [
          "########################################",
          "#......................................#",
          "#......................................#",
          "#......................................#",
          "#......................................#",
          "#......................................#",
          "#......................................#",
          "#.................................f.w..#",
          "#...............^^##LLL###~~~###########",
          "#...............^^.....................#",
          "#...............rb.....................#",
          "#...............^^.....................#",
          "#...............^^.....................#",
          "#...............^^.....................#",
          "#...............^^.....................#",
          "#...............^^.....................#",
          "#...............^^.....................#",
          "#...............^^.....................#",
          "#...............^^.....................#",
          "#...............^^.....................#",
          "#.F.W...X.......^^.....................#",
          "########################################",
          "########################################"
        ],
        objects: [
          {
            type: "plate",
            at: [12, 20],
            ch: 1
          },
          {
            type: "gate",
            at: [16, 13],
            size: [2, 1],
            ch: 1
          }
        ]
      };
    }
  });

  // games/fire-and-water/levels/58-lava-works.json
  var require_lava_works = __commonJS({
    "games/fire-and-water/levels/58-lava-works.json"(exports, module) {
      module.exports = {
        id: "58-lava-works",
        name: "Lava Works",
        world: 8,
        rows: [
          "########################################",
          "#..........#...........................#",
          "#..........#...........................#",
          "#..........#...........................#",
          "#..........#..............b............#",
          "#..........#...........b...............#",
          "#..........#...........................#",
          "#..........#................w......f...#",
          "#..........#.............#####^^########",
          "#..........#.............#####^^########",
          "#........................#####^^########",
          "#........................#####^^########",
          "#........................#####r^########",
          "#.FW....X................#####^^########",
          "#############...######...#####^^########",
          "#############...##############^^########",
          "#############...##############^^########",
          "#############...##############^^########",
          "#############.................^^.......#",
          "#############.......r.........^^.......#",
          "#############.................^^.......#",
          "################LLLLLLLLLLLLLLLLLLLLLLL#",
          "########################################"
        ],
        objects: [
          {
            type: "pulley",
            a: [13, 14],
            b: [22, 14],
            w: 3,
            min: 0,
            max: 6
          },
          {
            type: "plate",
            at: [5, 13],
            ch: 1
          },
          {
            type: "gate",
            at: [11, 10],
            size: [1, 4],
            ch: 1
          }
        ]
      };
    }
  });

  // games/fire-and-water/levels/59-stepping-stones.json
  var require_stepping_stones = __commonJS({
    "games/fire-and-water/levels/59-stepping-stones.json"(exports, module) {
      module.exports = {
        id: "59-stepping-stones",
        name: "Stepping Stones",
        world: 8,
        rows: [
          "########################################",
          "#......................................#",
          "#......................................#",
          "#......................................#",
          "#......................................#",
          "#......................................#",
          "#......................................#",
          "#......................................#",
          "#......................................#",
          "#......................................#",
          "#......................................#",
          "#......................................#",
          "#......................................#",
          "#......................................#",
          "#......................................#",
          "#......................................#",
          "#..................................w.f.#",
          "#.........r..............b.......#######",
          "#...............b..r.............#######",
          "#................................#######",
          "#.WF.............X.............X.#######",
          "#######LLLLLLL########~~~~~~~###########",
          "########################################"
        ],
        objects: []
      };
    }
  });

  // games/fire-and-water/levels/60-three-tiers.json
  var require_three_tiers = __commonJS({
    "games/fire-and-water/levels/60-three-tiers.json"(exports, module) {
      module.exports = {
        id: "60-three-tiers",
        name: "Three Tiers",
        world: 8,
        rows: [
          "########################################",
          "#...b.r.....#..........................#",
          "#...........#..........................#",
          "#.fw........#..........................#",
          "########^^..#..........................#",
          "#.......^^.............................#",
          "#.......^^...........r......b..........#",
          "#.......^^.............................#",
          "#.......^^.............................#",
          "#.......#############LL#####~~#####....#",
          "#......................................#",
          "#......................................#",
          "#..............b.....r.............###.#",
          "#......................................#",
          "#......................................#",
          "#........#####LLL###~~~###AA############",
          "#......................................#",
          "#......................................#",
          "#....###............r...b..............#",
          "#......................................#",
          "#.WF........X..........................#",
          "########################################",
          "########################################"
        ],
        objects: [
          {
            type: "plate",
            at: [30, 20],
            ch: 1
          },
          {
            type: "gate",
            at: [33, 10],
            size: [1, 5],
            ch: 1
          },
          {
            type: "plate",
            at: [15, 8],
            ch: 2
          },
          {
            type: "gate",
            at: [12, 5],
            size: [1, 4],
            ch: 2
          },
          {
            type: "lever",
            at: [5, 3],
            ch: 2,
            dir: -1
          }
        ]
      };
    }
  });

  // games/fire-and-water/levels/61-ratchet.json
  var require_ratchet = __commonJS({
    "games/fire-and-water/levels/61-ratchet.json"(exports, module) {
      module.exports = {
        id: "61-ratchet",
        name: "Ratchet",
        world: 8,
        rows: [
          "########################################",
          "#......................................#",
          "#......................................#",
          "#......................................#",
          "#......................................#",
          "#......................................#",
          "#......................................#",
          "#...............................r......#",
          "#......................................#",
          "#.......w.....................X........#",
          "#......#########.............#####.....#",
          "#....b.................................#",
          "#..................................r####",
          "#....b...............................#.#",
          "#....................................#.#",
          "#.................................##.#.#",
          "#......................................#",
          "#.....X................................#",
          "#.............................###......#",
          "#.........r............................#",
          "#.....................W.F.............f#",
          "########################################",
          "########################################"
        ],
        objects: [
          {
            type: "pulley",
            a: [26, 10],
            b: [4, 18],
            w: 3,
            min: 0,
            max: 8
          },
          {
            type: "plate",
            at: [11, 9],
            ch: 1
          },
          {
            type: "gate",
            at: [37, 16],
            size: [1, 5],
            ch: 1
          }
        ]
      };
    }
  });

  // games/fire-and-water/levels/62-lids.json
  var require_lids = __commonJS({
    "games/fire-and-water/levels/62-lids.json"(exports, module) {
      module.exports = {
        id: "62-lids",
        name: "Lids",
        world: 8,
        rows: [
          "########################################",
          "#.................................#....#",
          "#.................................#....#",
          "#.................................#....#",
          "#.................................#....#",
          "#.................................#....#",
          "#.................................#....#",
          "#.................................#....#",
          "#......................................#",
          "#.................b.........b..r.......#",
          "#......................................#",
          "#..F......W..X......................w.f#",
          "######...###...#########...###^^^#######",
          "######...###############...###^^^#######",
          "#.............................^^^......#",
          "#.............................^^^......#",
          "#.............................^^^......#",
          "#.............................^^^......#",
          "#..............r.........r....^^^......#",
          "#.............................^^^......#",
          "#.............................^^^......#",
          "#LLLLLLLLLLLLLLLLLLLLLLLLLLLLLLLLLLLLLL#",
          "########################################"
        ],
        objects: [
          {
            type: "pulley",
            a: [6, 12],
            b: [12, 12],
            w: 3,
            min: 0,
            max: 8
          },
          {
            type: "lever",
            at: [20, 20],
            ch: 1
          },
          {
            type: "pulley",
            a: [30, 12],
            b: [24, 12],
            w: 3,
            min: -2,
            max: 0
          },
          {
            type: "gate",
            at: [34, 8],
            size: [1, 4],
            ch: 1
          }
        ]
      };
    }
  });

  // games/fire-and-water/levels/63-box-doors.json
  var require_box_doors = __commonJS({
    "games/fire-and-water/levels/63-box-doors.json"(exports, module) {
      module.exports = {
        id: "63-box-doors",
        name: "Box Doors",
        world: 8,
        rows: [
          "########################################",
          "#.......########################.......#",
          "#.......########################.......#",
          "#.......########################.......#",
          "#.......########################.......#",
          "#.......########################.......#",
          "#..........b................r..........#",
          "#............X....W..F....X............#",
          "#.......~~~~~~~~~######LLLLLLLLL.......#",
          "#......................................#",
          "#......................................#",
          "#......................................#",
          "#......................................#",
          "#......................................#",
          "#......................................#",
          "#......................................#",
          "#......................................#",
          "#....r............................b....#",
          "#......................................#",
          "#......................................#",
          "#f....................................w#",
          "##~~~~~~~######################LLLLLLL##",
          "########################################"
        ],
        objects: []
      };
    }
  });

  // games/fire-and-water/levels/64-grand-machine.json
  var require_grand_machine = __commonJS({
    "games/fire-and-water/levels/64-grand-machine.json"(exports, module) {
      module.exports = {
        id: "64-grand-machine",
        name: "The Grand Machine",
        world: 8,
        rows: [
          "########################################",
          "#......................................#",
          "#..........r...........................#",
          "#......................................#",
          "#...........X..........................#",
          "#.........####....................w....#",
          "#.................................######",
          "#....b.###...........................#.#",
          "#....................................#.#",
          "#...............................b......#",
          "#...###................................#",
          "#...........................r..........#",
          "#.........................X...........f#",
          "#########################^^^###...######",
          "#########################^^^############",
          "#........................^^^...........#",
          "#........................^^^...........#",
          "#........r...............^^^...........#",
          "#........................^^^...........#",
          "#.....................b..^^^...........#",
          "#.WF...........X.........^^^...........#",
          "######LLLLLLL###########################",
          "########################################"
        ],
        objects: [
          {
            type: "pulley",
            a: [25, 13],
            b: [19, 18],
            w: 3,
            min: -2,
            max: 0
          },
          {
            type: "pulley",
            a: [14, 5],
            b: [31, 13],
            w: 3,
            min: 0,
            max: 7
          },
          {
            type: "plate",
            at: [36, 5],
            ch: 1
          },
          {
            type: "gate",
            at: [37, 9],
            size: [1, 4],
            ch: 1
          }
        ]
      };
    }
  });

  // bundled-json:/root/dev/fire-and-water/games/fire-and-water/src/levels.js
  var require_levels = __commonJS({
    "bundled-json:/root/dev/fire-and-water/games/fire-and-water/src/levels.js"(exports, module) {
      module.exports = [
        require_first_steps(),
        require_hot_and_cold(),
        require_separate_ways(),
        require_shoulder_stand(),
        require_acid_steps(),
        require_crossover(),
        require_the_climb(),
        require_pressure(),
        require_the_lever(),
        require_upstairs_plate(),
        require_pool_keepers(),
        require_flip_switch(),
        require_hot_plate(),
        require_lever_ledge(),
        require_twin_pits(),
        require_three_chambers(),
        require_updraft(),
        require_twin_drafts(),
        require_gate_in_the_wind(),
        require_stairs_of_air(),
        require_crosswind(),
        require_mirror_halls(),
        require_lift_and_shift(),
        require_gale_finale(),
        require_long_way_round(),
        require_acid_run(),
        require_leapfrog(),
        require_switchback(),
        require_fan_relay(),
        require_mirror_core(),
        require_every_trick(),
        require_twin_core(),
        require_first_crate(),
        require_hold_the_door(),
        require_stairway(),
        require_wedge_it(),
        require_special_delivery(),
        require_box_train(),
        require_crate_divide(),
        require_crate_escape(),
        require_going_down(),
        require_one_at_a_time(),
        require_counterweight(),
        require_pulley_step(),
        require_seesaw(),
        require_heavy_lifting(),
        require_seesaw_crossing(),
        require_mill_finale(),
        require_wedge_and_lift(),
        require_lever_lift(),
        require_crate_on_the_lift(),
        require_balancing_act(),
        require_split_decision(),
        require_weighty_matters(),
        require_bridges(),
        require_down_and_across(),
        require_fan_and_crate(),
        require_lava_works(),
        require_stepping_stones(),
        require_three_tiers(),
        require_ratchet(),
        require_lids(),
        require_box_doors(),
        require_grand_machine()
      ];
    }
  });

  // games/fire-and-water/src/game.js
  var require_game = __commonJS({
    "games/fire-and-water/src/game.js"(exports, module) {
      var P = require_physics();
      var C = require_challenge();
      var ROLES = ["fire", "water"];
      var TICKS = { exitHold: 30, deathPause: 60, completePause: 180 };
      var MAX_WAIT = 30;
      var CATCH_UP_AT = 3;
      var MAX_QUEUE = 120;
      var LEVELS = require_levels();
      function createRoom(code, { levels = LEVELS, startIndex = 0, mode = "campaign", seed } = {}) {
        const room = {
          code,
          mode,
          levels,
          levelIndex: Math.max(0, Math.min(startIndex, levels.length - 1)),
          loadId: 0,
          // bumps on every level load, so clients can drop stale snapshots
          players: {},
          events: []
        };
        for (const role of ROLES) room.players[role] = newPlayer();
        if (mode === "challenge") {
          room.run = C.createRun(seed);
          room.loadStage = () => C.loadStage(room, (def, info) => loadDef(room, def, info));
          C.start(room, (def, info) => loadDef(room, def, info));
        } else {
          loadLevel(room, room.levelIndex);
        }
        return room;
      }
      function loadLevel(room, index) {
        room.levelIndex = index;
        loadDef(room, room.levels[index], { index, total: room.levels.length });
      }
      function loadDef(room, def, info) {
        room.levelDef = def;
        room.level = P.parseLevel(def);
        room.deaths = 0;
        room.loadId++;
        room.levelInfo = { ...info, load: room.loadId };
        resetAttempt(room);
        room.events.push({ type: "level", ...room.levelInfo, def });
      }
      function resetAttempt(room) {
        room.state = P.createLevelState(room.level);
        room.tick = 0;
        room.phase = "playing";
        room.phaseTicks = 0;
        room.exitTicks = 0;
        room.result = null;
        for (const role of ROLES) {
          room.players[role].body = P.createBody(room.level.spawns[role]);
        }
        if (room.mode === "challenge" && room.enemySpecs) C.onAttempt(room);
      }
      function newPlayer() {
        return { socketId: null, input: { left: false, right: false }, body: null, queue: [], lastSeq: 0, ack: 0, waited: 0 };
      }
      function claim(room, role, socketId) {
        if (!ROLES.includes(role)) return false;
        const p = room.players[role];
        if (p.socketId) return p.socketId === socketId;
        p.socketId = socketId;
        p.queue = [];
        p.lastSeq = 0;
        p.ack = 0;
        return true;
      }
      function release(room, role) {
        if (!ROLES.includes(role)) return;
        const p = room.players[role];
        p.socketId = null;
        p.input = { left: false, right: false };
        p.queue = [];
      }
      function join(room, socketId) {
        return ROLES.find((role) => claim(room, role, socketId)) || null;
      }
      function leave(room, socketId) {
        for (const role of ROLES) if (room.players[role].socketId === socketId) release(room, role);
      }
      function isEmpty(room) {
        return ROLES.every((r) => !room.players[r].socketId);
      }
      function setInput(room, role, dir) {
        if (!ROLES.includes(role)) return;
        if (dir !== -1 && dir !== 0 && dir !== 1) return;
        room.players[role].input = { left: dir === -1, right: dir === 1 };
      }
      function queueInput(room, role, msg) {
        if (!ROLES.includes(role) || !msg) return;
        const p = room.players[role];
        const { s, d } = msg;
        if (!Number.isInteger(s) || s <= p.lastSeq) return;
        if (d !== -1 && d !== 0 && d !== 1) return;
        p.lastSeq = s;
        p.queue.push({ s, d, j: msg.j === true });
        if (p.queue.length > MAX_QUEUE) p.queue.shift();
      }
      function discardInputs(room) {
        for (const role of ROLES) {
          const p = room.players[role];
          if (p.queue.length) p.ack = p.queue[p.queue.length - 1].s;
          p.queue = [];
          p.waited = 0;
        }
      }
      function nextSteps(room) {
        const steps = [];
        for (const role of ROLES) {
          const p = room.players[role];
          const n = p.queue.length > CATCH_UP_AT ? 2 : p.queue.length ? 1 : 0;
          if (n === 0) {
            if (p.socketId) {
              if (++p.waited <= MAX_WAIT) continue;
              p.input = { left: false, right: false };
            }
            steps.push([role, null]);
            continue;
          }
          p.waited = 0;
          for (let k = 0; k < n; k++) steps.push([role, p.queue.shift()]);
        }
        return steps;
      }
      function jump(room, role) {
        if (!ROLES.includes(role) || room.phase !== "playing") return;
        P.pressJump(room.players[role].body);
      }
      function restart(room) {
        if (room.phase !== "playing") return;
        resetAttempt(room);
        room.events.push({ type: "restart" });
      }
      function step(room) {
        room.simTick = (room.simTick || 0) + 1;
        if (room.phase !== "playing") discardInputs(room);
        if (room.phase === "map" || room.phase === "over") return;
        if (room.phase === "dead") {
          if (++room.phaseTicks >= TICKS.deathPause) {
            if (room.mode === "challenge" && room.run.hearts <= 0) {
              room.run.result = "defeat";
              room.phase = "over";
              room.events.push({ type: "run-over", result: "defeat" });
              return;
            }
            resetAttempt(room);
            room.events.push({ type: "restart" });
          }
          return;
        }
        if (room.phase === "complete") {
          if (room.skipPause || ++room.phaseTicks >= TICKS.completePause) {
            room.skipPause = false;
            if (room.mode === "challenge") C.onComplete(room);
            else loadLevel(room, (room.levelIndex + 1) % room.levels.length);
          }
          return;
        }
        const waiting = room.mode === "challenge" && !room.run.started;
        if (!waiting) room.tick++;
        const bodies = ROLES.map((r) => room.players[r].body);
        P.stepEnv(room.level, room.state, bodies);
        for (const [role, inp] of nextSteps(room)) {
          const p = room.players[role];
          if (inp) {
            p.ack = inp.s;
            p.input = { left: inp.d === -1, right: inp.d === 1 };
            if (inp.j) P.pressJump(p.body);
            if (waiting && (inp.d !== 0 || inp.j)) room.run.started = true;
          }
          P.stepBody(room.level, p.body, p.input, bodies.filter((b) => b !== p.body), P.DT, room.state);
        }
        const hits = room.mode === "challenge" && room.run.started ? C.updateEnemies(room, P.DT) : [];
        if (room.resetRequested) {
          resetAttempt(room);
          room.events.push({ type: "restart" });
          return;
        }
        if (room.mode === "challenge" && room.run.ghostFailed) {
          const role = room.run.ghostFailed;
          room.run.ghostFailed = null;
          hits.push({ role, cause: "lastchance" });
        }
        for (const role of ROLES) {
          const body = room.players[role].body;
          const hazard = P.hazardUnder(room.level, body, role, room.state);
          const hit = (hits.find((h) => h.role === role) || {}).cause;
          const killer = hit === "lastchance" ? hit : hazard || hit;
          if (killer && !(room.mode === "challenge" && killer !== "lastchance" && C.absorb(room, role))) {
            room.phase = "dead";
            room.phaseTicks = 0;
            room.deaths++;
            if (room.mode === "challenge") room.run.hearts--;
            room.events.push({ type: "death", role, cause: killer });
            return;
          }
          for (const i of P.collectGems(room.level, room.state, body, role)) room.events.push({ type: "gem", role, index: i });
        }
        const bothIn = ROLES.every((r) => P.atExit(room.level, room.players[r].body, r));
        room.exitTicks = bothIn ? room.exitTicks + 1 : 0;
        if (room.exitTicks >= TICKS.exitHold) {
          room.phase = "complete";
          room.phaseTicks = 0;
          room.result = {
            index: room.levelIndex,
            label: room.levelInfo.label,
            timeMs: Math.round(room.tick * P.DT * 1e3),
            gems: room.state.gems.filter(Boolean).length,
            totalGems: room.level.gems.length,
            deaths: room.deaths,
            last: room.mode === "campaign" && room.levelIndex === room.levels.length - 1
          };
          room.events.push({ type: "complete", ...room.result });
        }
      }
      function snapshot(room) {
        const chars = {};
        for (const role of ROLES) {
          const { body, socketId, ack } = room.players[role];
          chars[role] = {
            x: body.x,
            y: body.y,
            vx: body.vx,
            vy: body.vy,
            onGround: body.onGround,
            coyoteT: body.coyoteT,
            bufferT: body.bufferT,
            pushing: !!body.pushing,
            jumpMul: body.jumpMul || 1,
            speedMul: body.speedMul || 1,
            maxAirJumps: body.maxAirJumps || 0,
            airJumps: body.airJumps || 0,
            flyT: body.flyT || 0,
            dashT: body.dashT || 0,
            dashDir: body.dashDir || 0,
            acidImmune: !!body.acidImmune,
            magnet: body.magnet || 0,
            phase: !!body.phase,
            climb: body.climb || 0,
            ack,
            connected: !!socketId
          };
        }
        return {
          ...chars,
          mode: room.mode,
          level: room.loadId,
          run: room.mode === "challenge" ? C.view(room) : void 0,
          tick: room.tick,
          st: room.simTick || 0,
          // server step count: the client lines snapshots up by it, not by arrival time
          phase: room.phase,
          timeMs: Math.round(room.tick * P.DT * 1e3),
          gems: room.state.gems,
          plates: room.state.plates,
          levers: room.state.levers,
          gates: room.state.gates,
          boxes: room.state.boxes.map((b) => ({ x: b.x, y: b.y, vy: b.vy, onGround: b.onGround })),
          pulleys: room.state.pulleys.map((p) => p.o),
          geysers: room.state.geysers || [],
          blocks: room.state.blocks || [],
          safePools: room.state.safePools || [],
          sway: room.state.sway || 0,
          ladders: room.state.ladders || []
        };
      }
      function takeEvents(room) {
        const e = room.events;
        room.events = [];
        return e;
      }
      module.exports = {
        ROLES,
        TICKS,
        LEVELS,
        MAX_WAIT,
        C,
        createRoom,
        loadLevel,
        claim,
        release,
        join,
        leave,
        isEmpty,
        setInput,
        queueInput,
        jump,
        restart,
        step,
        snapshot,
        takeEvents
      };
    }
  });

  // lib/local/stubs/supabase.js
  var require_supabase = __commonJS({
    "lib/local/stubs/supabase.js"(exports, module) {
      module.exports = { createClient: () => null };
    }
  });

  // games/fire-and-water/src/db.js
  var require_db = __commonJS({
    "games/fire-and-water/src/db.js"(exports, module) {
      var { createClient } = require_supabase();
      var url = void 0;
      var key = void 0;
      var supabase = url && key ? createClient(url, key, { auth: { persistSession: false } }) : null;
      if (!supabase) console.log("[db] SUPABASE_URL / SUPABASE_SECRET_KEY not set; persistence disabled");
      async function roomCreated(code) {
        if (!supabase) return null;
        const { data, error } = await supabase.from("rooms").insert({ code }).select("id").single();
        if (error) {
          console.error("[db] roomCreated failed:", error.message);
          return null;
        }
        return data.id;
      }
      async function roomEnded(id) {
        if (!supabase || !id) return;
        const { error } = await supabase.from("rooms").update({ ended_at: (/* @__PURE__ */ new Date()).toISOString() }).eq("id", id);
        if (error) console.error("[db] roomEnded failed:", error.message);
      }
      module.exports = { enabled: !!supabase, roomCreated, roomEnded };
    }
  });

  // games/fire-and-water/index.js
  var require_fire_and_water = __commonJS({
    "games/fire-and-water/index.js"(exports, module) {
      var path = require_path();
      var express = require_express();
      var P = require_physics();
      var game = require_game();
      var db = require_db();
      var GAME = "fire-and-water";
      var SNAPSHOT_STEPS = 2;
      var ROOM_CODE_RE = /^[A-Z0-9]{4,8}$/;
      function mount(app, io, { dev = false, codes, emptyRoomMs = 60 * 1e3 } = {}) {
        app.use(`/${GAME}`, express.static(path.join("/", "public")));
        app.use(`/${GAME}/shared`, express.static(path.join("/", "shared")));
        const nsp = io.of(`/${GAME}`);
        const rooms = /* @__PURE__ */ new Map();
        const other = (role) => role === "fire" ? "water" : "fire";
        function sendRoles(ctl) {
          ctl.socket.emit("roles", { roles: [...ctl.roles], active: ctl.active });
        }
        nsp.on("connection", (socket) => {
          let room = null;
          let ctl = null;
          socket.on("join", (msg) => {
            if (room) return;
            const code = String(msg && msg.code || "").toUpperCase();
            if (!ROOM_CODE_RE.test(code)) return socket.emit("error-msg", "Invalid room code");
            let entry = rooms.get(code);
            if (!entry) {
              const startIndex = msg && Number.isInteger(msg.level) ? msg.level - 1 : 0;
              const mode = msg && msg.mode === "challenge" ? "challenge" : "campaign";
              if (!codes.claim(code, GAME)) return socket.emit("error-msg", "That code belongs to another game");
              entry = { state: game.createRoom(code, { startIndex, mode }), dbId: null, controllers: /* @__PURE__ */ new Map() };
              game.takeEvents(entry.state);
              rooms.set(code, entry);
              db.roomCreated(code).then((id) => {
                entry.dbId = id;
              });
            }
            room = entry;
            clearTimeout(room.emptyTimer);
            room.emptyTimer = null;
            let role = game.join(room.state, socket.id);
            if (!role) {
              for (const c of room.controllers.values()) {
                if (c.roles.size < 2) continue;
                const spare = other(c.active);
                game.release(room.state, spare);
                c.roles.delete(spare);
                sendRoles(c);
                if (game.claim(room.state, spare, socket.id)) role = spare;
                break;
              }
            }
            ctl = { socket, roles: new Set(role ? [role] : []), active: role };
            room.controllers.set(socket.id, ctl);
            socket.join(code);
            const s = room.state;
            socket.emit("joined", {
              code,
              role,
              roles: [...ctl.roles],
              char: P.CHAR,
              tile: P.TILE,
              mode: s.mode,
              dev,
              level: { ...s.levelInfo, def: s.levelDef },
              levels: s.mode === "campaign" ? s.levels.map((l) => ({ name: l.name, world: l.world })) : []
            });
          });
          socket.on("i", (msg) => {
            if (!ctl || !msg) return;
            const role = msg.r || ctl.active;
            if (ctl.roles.has(role)) game.queueInput(room.state, role, msg);
          });
          socket.on("swap", () => {
            if (!ctl) return;
            const want = ctl.active ? other(ctl.active) : game.ROLES.find((r) => !room.state.players[r].socketId);
            if (!want) return socket.emit("notice", "Both characters are taken");
            if (!ctl.roles.has(want)) {
              if (!game.claim(room.state, want, socket.id)) {
                return socket.emit("notice", `Your partner is playing ${want === "fire" ? "\u{1F525} Fire" : "\u{1F4A7} Water"}`);
              }
              ctl.roles.add(want);
            }
            ctl.active = want;
            sendRoles(ctl);
          });
          socket.on("p", (cb) => {
            if (typeof cb === "function") cb();
          });
          socket.on("restart", () => {
            if (ctl && ctl.roles.size) game.restart(room.state);
          });
          const owns = (r) => ctl && ctl.roles.has(r);
          socket.on("use", (msg) => {
            if (room && room.state.mode === "challenge" && owns(msg && msg.r)) game.C.use(room.state, msg.r, msg.slot === 2 ? 2 : 1);
          });
          socket.on("equip", (msg) => {
            if (room && room.state.mode === "challenge" && msg && owns(msg.r)) game.C.equip(room.state, msg.r, msg.uid, msg.slot === 2 ? 2 : 1);
          });
          socket.on("map", (msg) => {
            if (room && room.state.mode === "challenge" && msg && owns(msg.r)) game.C.act(room.state, msg.r, msg);
          });
          socket.on("dev-skip", () => {
            if (!dev || !room || room.state.phase !== "playing") return;
            const s = room.state;
            for (const r of game.ROLES) {
              const e = s.level.exits[r];
              Object.assign(s.players[r].body, { x: e.tx * 24 + 2, y: (e.ty + 1) * 24 - 30, vx: 0, vy: 0, onGround: true });
            }
            s.exitTicks = game.TICKS.exitHold;
            s.skipPause = true;
            if (s.run) {
              s.run.enemies = [];
              s.run.shots = [];
              s.run.acid = null;
            }
          });
          socket.on("dev-goto", (stage) => {
            if (!dev || !room || room.state.mode !== "challenge") return;
            game.C.devGoto(room.state, stage);
          });
          socket.on("dev-reroll", () => {
            if (!dev || !room || room.state.mode !== "challenge") return;
            if (!game.C.devReroll(room.state)) socket.emit("error-msg", "Nothing else to reroll to");
          });
          socket.on("dev-invincible", () => {
            if (!dev || !room || room.state.mode !== "challenge" || !ctl || !ctl.roles.size) return;
            if (game.C.devInvincible(room.state, [...ctl.roles])) socket.emit("dev-msg", "\u{1F6E1} Invincible for 30 s");
          });
          socket.on("newrun", () => {
            if (!room || room.state.mode !== "challenge" || room.state.phase !== "over" || !ctl.roles.size) return;
            const old = room.state;
            const fresh = game.createRoom(old.code, { mode: "challenge" });
            for (const r of game.ROLES) Object.assign(fresh.players[r], { socketId: old.players[r].socketId });
            room.state = fresh;
            nsp.to(old.code).emit("event", { type: "level", ...fresh.levelInfo, def: fresh.levelDef });
            game.takeEvents(fresh);
          });
          socket.on("goto", (n) => {
            if (!ctl || !ctl.roles.size || room.state.mode !== "campaign") return;
            if (!Number.isInteger(n) || n < 0 || n >= room.state.levels.length) return;
            game.loadLevel(room.state, n);
          });
          socket.on("disconnect", () => {
            if (!room) return;
            game.leave(room.state, socket.id);
            room.controllers.delete(socket.id);
            if (game.isEmpty(room.state) && nsp.adapter.rooms.get(room.state.code) == null) {
              const entry = room;
              clearTimeout(entry.emptyTimer);
              entry.emptyTimer = setTimeout(() => {
                const code = entry.state.code;
                if (rooms.get(code) !== entry || nsp.adapter.rooms.get(code) != null) return;
                rooms.delete(code);
                codes.release(code, GAME);
                db.roomEnded(entry.dbId);
              }, emptyRoomMs);
            }
          });
        });
        let last = performance.now();
        let acc = 0;
        let stepsSinceSnapshot = 0;
        const loop = setInterval(() => {
          const now = performance.now();
          acc += Math.min(now - last, 250) / 1e3;
          last = now;
          while (acc >= P.DT) {
            for (const { state } of rooms.values()) game.step(state);
            acc -= P.DT;
            stepsSinceSnapshot++;
          }
          for (const { state } of rooms.values()) {
            for (const e of game.takeEvents(state)) nsp.to(state.code).emit("event", e);
          }
          if (stepsSinceSnapshot >= SNAPSHOT_STEPS) {
            stepsSinceSnapshot = 0;
            for (const { state } of rooms.values()) nsp.to(state.code).emit("state", game.snapshot(state));
          }
        }, 1e3 / 120);
        return { name: GAME, rooms, levels: game.LEVELS.length, db, stop: () => clearInterval(loop) };
      }
      module.exports = { mount, GAME };
    }
  });

  // pages/fire-and-water.js
  var require_fire_and_water2 = __commonJS({
    "pages/fire-and-water.js"() {
      var { runLocally } = require_local_game();
      var { mount, GAME } = require_fire_and_water();
      runLocally(GAME, mount);
    }
  });
  require_fire_and_water2();
})();
