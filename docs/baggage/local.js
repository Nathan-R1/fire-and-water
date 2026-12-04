(() => {
  var __getOwnPropNames = Object.getOwnPropertyNames;
  var __commonJS = (cb, mod) => function __require() {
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

  // games/baggage-battle/shared/belt.js
  var require_belt = __commonJS({
    "games/baggage-battle/shared/belt.js"(exports, module) {
      (function(root, factory) {
        if (typeof module === "object" && module.exports) module.exports = factory();
        else root.BBBelt = factory();
      })(typeof self !== "undefined" ? self : exports, function() {
        const TILE = 40;
        const W = 32, H = 15;
        const ARROW = { ">": [1, 0], "<": [-1, 0], "^": [0, -1], "v": [0, 1] };
        const SOLID = /* @__PURE__ */ new Set(["#", "_", "C", ">", "<", "^", "v"]);
        function parse(def) {
          const rows = def.rows;
          if (rows.length !== H || rows.some((r) => r.length !== W)) throw new Error(`layout ${def.id}: must be ${W}\xD7${H}`);
          const at = (x2, y2) => x2 >= 0 && y2 >= 0 && x2 < W && y2 < H ? rows[y2][x2] : "#";
          const find = (ch) => {
            const out = [];
            rows.forEach((r, y2) => {
              for (let x2 = 0; x2 < W; x2++) if (r[x2] === ch) out.push({ tx: x2, ty: y2 });
            });
            return out;
          };
          const isBelt = (c2) => c2 in ARROW || c2 === "=";
          const beltTiles = [];
          rows.forEach((r, y2) => {
            for (let x2 = 0; x2 < W; x2++) if (isBelt(r[x2])) beltTiles.push(`${x2},${y2}`);
          });
          let start = null;
          for (let y2 = 0; y2 < H && !start; y2++) for (let x2 = 0; x2 < W && !start; x2++) if (at(x2, y2) in ARROW) start = [x2, y2];
          if (!start) throw new Error(`layout ${def.id}: no belt`);
          const path = [];
          const index = /* @__PURE__ */ new Map();
          let [x, y] = start, dir = ARROW[at(x, y)];
          for (let k = 0; k <= beltTiles.length; k++) {
            const key = `${x},${y}`;
            if (index.has(key)) break;
            index.set(key, path.length);
            path.push({ tx: x, ty: y, x: (x + 0.5) * TILE, y: (y + 0.5) * TILE, bridge: at(x, y) === "=" });
            if (at(x, y) in ARROW) dir = ARROW[at(x, y)];
            x += dir[0];
            y += dir[1];
            if (!isBelt(at(x, y))) throw new Error(`layout ${def.id}: the belt runs off at (${x},${y})`);
          }
          if (`${x},${y}` !== `${start[0]},${start[1]}`) throw new Error(`layout ${def.id}: the belt isn't one closed loop`);
          if (path.length !== beltTiles.length) throw new Error(`layout ${def.id}: belt tiles off the loop`);
          const chutes = find("C");
          if (chutes.length !== 1) throw new Error(`layout ${def.id}: needs one chute`);
          const c = chutes[0];
          const next = [[0, 1], [0, -1], [1, 0], [-1, 0]].map(([dx, dy]) => index.get(`${c.tx + dx},${c.ty + dy}`)).find((i) => i !== void 0);
          if (next === void 0) throw new Error(`layout ${def.id}: the chute isn't next to the belt`);
          const lanes = find("P").sort((a, b) => a.tx - b.tx);
          return {
            id: def.id,
            name: def.name,
            tier: def.tier || 1,
            rows,
            w: W,
            h: H,
            at,
            path,
            index,
            len: path.length * TILE,
            entry: next * TILE,
            chute: c,
            bays: find("B"),
            lanes,
            starts: find("S")
          };
        }
        const solidTile = (lvl, tx, ty) => SOLID.has(lvl.at(tx, ty));
        const mod = (a, n) => (a % n + n) % n;
        function pointAt(lvl, d) {
          d = mod(d, lvl.len);
          const i = Math.floor(d / TILE), k = d / TILE - i;
          const a = lvl.path[i], b = lvl.path[(i + 1) % lvl.path.length];
          return { x: a.x + (b.x - a.x) * k, y: a.y + (b.y - a.y) * k, bridge: k < 0.5 ? a.bridge : b.bridge };
        }
        function running(t0, t, pauses) {
          let run = t - t0;
          for (const [a, b] of pauses || []) run -= Math.max(0, Math.min(b, t) - Math.max(a, t0));
          return run;
        }
        const bagD = (bag, t, speed, pauses) => bag.d0 + speed * TILE * running(bag.t0, t, pauses);
        const bagAt = (lvl, bag, t, speed, pauses) => pointAt(lvl, bagD(bag, t, speed, pauses));
        const travelled = (bag, t, speed, pauses) => speed * TILE * running(bag.t0, t, pauses);
        function clearAt(lvl, bags, d, t, speed, gap = TILE, pauses) {
          return !bags.some((b) => {
            const dd = Math.abs(mod(bagD(b, t, speed, pauses) - d + lvl.len / 2, lvl.len) - lvl.len / 2);
            return dd < gap;
          });
        }
        function nearestD(lvl, x, y) {
          let best = null;
          lvl.path.forEach((p, i) => {
            const dist = Math.hypot(p.x - x, p.y - y);
            if (!best || dist < best.dist) best = { d: i * TILE, dist };
          });
          return best;
        }
        return { TILE, W, H, ARROW, running, parse, solidTile, pointAt, bagD, bagAt, travelled, clearAt, nearestD, mod };
      });
    }
  });

  // games/baggage-battle/shared/sim.js
  var require_sim = __commonJS({
    "games/baggage-battle/shared/sim.js"(exports, module) {
      (function(root, factory) {
        if (typeof module === "object" && module.exports) module.exports = factory(require_belt());
        else root.BBSim = factory(root.BBBelt);
      })(typeof self !== "undefined" ? self : exports, function(Belt) {
        const T = Belt.TILE;
        const DT = 1 / 60;
        const DIRS = { 1: [0, -1], 2: [0, 1], 3: [-1, 0], 4: [1, 0] };
        const SIZE = { foot: 0.6 * T, trolley: 0.9 * T, parked: 0.8 * T };
        const MOVE = {
          foot: { speed: 5 * T, accel: 40 * T },
          one: { speed: 3.6 * T, accel: 10 * T, perBag: 0.15 * T },
          pair: { speed: 2.8 * T, accel: 7 * T, perBag: 0.1 * T }
        };
        const CAPACITY = 3;
        const REACH = 0.9 * T;
        const DASH = { speed: 15 * T, time: 0.2 };
        const SPRINT = { mul: 1.6, time: 3 };
        function createPorter(x, y, face = 2) {
          return { x, y, vx: 0, vy: 0, face, trolleys: [], speedMul: 1, footMul: 1, cap: CAPACITY, reach: REACH, handReach: REACH, accelMul: 1, twin: false, dashT: 0, sprintT: 0 };
        }
        function rectFor(p, face = p.face, n = p.trolleys.length, cx = p.x, cy = p.y) {
          let w, h;
          if (n === 0) w = h = SIZE.foot;
          else if (n === 1) w = h = SIZE.trolley;
          else if (face <= 2) {
            w = 2 * SIZE.trolley;
            h = SIZE.trolley;
          } else {
            w = SIZE.trolley;
            h = 2 * SIZE.trolley;
          }
          return { x: cx - w / 2, y: cy - h / 2, w, h };
        }
        const parkedRect = (t) => ({ x: t.x - SIZE.parked / 2, y: t.y - SIZE.parked / 2, w: SIZE.parked, h: SIZE.parked });
        const bayCentre = (b) => ({ x: (b.tx + 0.5) * T, y: (b.ty + 0.5) * T });
        const overlaps = (a, b) => a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
        function solidsIn(world, r, ignore = null) {
          const out = [];
          const tx0 = Math.floor(r.x / T), tx1 = Math.floor((r.x + r.w - 1e-3) / T);
          const ty0 = Math.floor(r.y / T), ty1 = Math.floor((r.y + r.h - 1e-3) / T);
          for (let ty = ty0; ty <= ty1; ty++) for (let tx = tx0; tx <= tx1; tx++) {
            if (Belt.solidTile(world.lvl, tx, ty)) out.push({ x: tx * T, y: ty * T, w: T, h: T });
          }
          for (const l of world.lanes || []) {
            if (!l.front) continue;
            const lr = { x: l.tx * T, y: l.ty * T, w: T, h: T };
            if (overlaps(r, lr)) out.push(lr);
          }
          for (const t of world.parked || []) if (t !== ignore) {
            const pr = parkedRect(t);
            if (overlaps(r, pr)) out.push(pr);
          }
          for (const b of world.bays || []) {
            if (!b.has || b === ignore) continue;
            const c = bayCentre(b), br = { x: c.x - SIZE.parked / 2, y: c.y - SIZE.parked / 2, w: SIZE.parked, h: SIZE.parked };
            if (overlaps(r, br)) out.push(br);
          }
          return out;
        }
        const blocked = (world, r, ignore) => solidsIn(world, r, ignore).length > 0;
        const approach = (v, target, a) => v < target ? Math.min(v + a, target) : Math.max(v - a, target);
        function moveAxis(world, p, axis, d) {
          if (!d) return;
          if (axis === "x") p.x += d;
          else p.y += d;
          const r = rectFor(p);
          const hits = solidsIn(world, r);
          if (!hits.length) return;
          if (axis === "x") {
            p.x = d > 0 ? Math.min(...hits.map((o) => o.x)) - r.w / 2 : Math.max(...hits.map((o) => o.x + o.w)) + r.w / 2;
            p.vx = 0;
          } else {
            p.y = d > 0 ? Math.min(...hits.map((o) => o.y)) - r.h / 2 : Math.max(...hits.map((o) => o.y + o.h)) + r.h / 2;
            p.vy = 0;
          }
        }
        function step(world, p, input) {
          const d = input && DIRS[input.d] ? input.d : 0;
          if (p.dashT > 0) {
            p.dashT = Math.max(0, p.dashT - DT);
            const [fx, fy] = DIRS[p.face];
            p.vx = fx * DASH.speed;
            p.vy = fy * DASH.speed;
            moveAxis(world, p, "x", p.vx * DT);
            moveAxis(world, p, "y", p.vy * DT);
            if (p.dashT === 0) {
              p.vx *= 0.2;
              p.vy *= 0.2;
            }
            return;
          }
          const n = p.trolleys.length;
          const m = n === 0 ? MOVE.foot : n === 1 ? MOVE.one : MOVE.pair;
          if (d && d !== p.face && (n < 2 || !blocked(world, rectFor(p, d)))) p.face = d;
          const bags = p.trolleys.reduce((a, t) => a + t.bags.length, 0);
          let speed = n === 0 ? m.speed * (p.footMul || 1) : Math.max(T, (m.speed - m.perBag * bags) * (p.speedMul || 1));
          if (p.sprintT > 0) {
            speed *= SPRINT.mul;
            p.sprintT = Math.max(0, p.sprintT - DT);
          }
          const accel = m.accel * (n ? p.accelMul || 1 : 1) * (p.sprintT > 0 ? SPRINT.mul : 1);
          const [dx, dy] = d ? DIRS[d] : [0, 0];
          p.vx = approach(p.vx, dx * speed, accel * DT);
          p.vy = approach(p.vy, dy * speed, accel * DT);
          moveAxis(world, p, "x", p.vx * DT);
          moveAxis(world, p, "y", p.vy * DT);
        }
        function frontPoint(p) {
          const [fx, fy] = DIRS[p.face];
          const half = p.trolleys.length === 0 ? SIZE.foot / 2 : SIZE.trolley / 2;
          return { x: p.x + fx * (half + 0.4 * T), y: p.y + fy * (half + 0.4 * T) };
        }
        function probes(p) {
          const r = rectFor(p), g = 0.4 * T;
          const at = { 1: { x: p.x, y: r.y - g }, 2: { x: p.x, y: r.y + r.h + g }, 3: { x: r.x - g, y: p.y }, 4: { x: r.x + r.w + g, y: p.y } };
          const order = { 1: [1, 3, 4, 2], 2: [2, 3, 4, 1], 3: [3, 1, 2, 4], 4: [4, 1, 2, 3] }[p.face] || [1, 2, 3, 4];
          return order.map((k) => at[k]);
        }
        function interactTarget(world, p, opts = {}) {
          const P = probes(p);
          const dist = (a) => Math.min(...P.map((q, i) => Math.hypot(a.x - q.x, a.y - q.y) + (i ? 0.05 * T : 0)));
          const n = p.trolleys.length;
          const trolleyInReach = () => {
            let best = null;
            for (const t of world.parked || []) {
              const dd = dist(t);
              if (dd <= 0.8 * T && (!best || dd < best.dd)) best = { kind: "parked", id: t.id, dd };
            }
            (world.bays || []).forEach((b, i) => {
              if (!b.has) return;
              const dd = dist(bayCentre(b));
              if (dd <= 0.8 * T && (!best || dd < best.dd)) best = { kind: "bay", bay: i, dd };
            });
            return best;
          };
          if (n === 0) {
            const t = trolleyInReach();
            return t ? { kind: "take", from: t } : null;
          }
          for (const f of opts.fronts || []) {
            if (dist({ x: (f.tx + 0.5) * T, y: (f.ty + 0.5) * T }) <= (p.handReach || REACH)) return { kind: "handover", lane: f.lane };
          }
          if ((opts.solo || p.twin) && n === 1) {
            const t = trolleyInReach();
            if (t) return { kind: "hook", from: t };
          }
          let near = null;
          for (const q of P) {
            const nd = Belt.nearestD(world.lvl, q.x, q.y);
            if (nd && nd.dist <= 0.75 * T && (!near || nd.dist < near.dist)) near = nd;
          }
          if (near) {
            const used = p.trolleys.reduce((a, t) => a + t.bags.length, 0);
            if (used < (p.cap || CAPACITY) * n) {
              let best = null;
              for (const b of opts.bags || []) {
                const dd = dist(b);
                if (dd <= (p.reach || REACH) && (!best || dd < best.dd)) best = { id: b.id, dd };
              }
              if (best) return { kind: "load", bag: best.id };
            }
            if (used > 0) return { kind: "putback", d: near.d };
          }
          return { kind: "leave" };
        }
        function leaveSpots(p) {
          const [fx, fy] = DIRS[p.face];
          const cx = p.x + fx * 0.55 * T, cy = p.y + fy * 0.55 * T;
          if (p.trolleys.length < 2) return [{ x: cx, y: cy }];
          const px = fy !== 0 ? 1 : 0, py = fx !== 0 ? 1 : 0;
          return [{ x: cx - px * 0.45 * T, y: cy - py * 0.45 * T }, { x: cx + px * 0.45 * T, y: cy + py * 0.45 * T }];
        }
        function afterLeave(p) {
          const [fx, fy] = DIRS[p.face];
          return { x: p.x - fx * 0.15 * T, y: p.y - fy * 0.15 * T };
        }
        return { T, DT, DIRS, SIZE, MOVE, CAPACITY, REACH, DASH, SPRINT, createPorter, rectFor, parkedRect, bayCentre, overlaps, solidsIn, blocked, step, frontPoint, interactTarget, leaveSpots, afterLeave };
      });
    }
  });

  // games/baggage-battle/shared/looks.js
  var require_looks = __commonJS({
    "games/baggage-battle/shared/looks.js"(exports, module) {
      (function(root, factory) {
        if (typeof module === "object" && module.exports) module.exports = factory();
        else root.BBLooks = factory();
      })(typeof self !== "undefined" ? self : exports, function() {
        const COLORS = {
          red: "#e5484d",
          blue: "#3e7bfa",
          green: "#30a46c",
          yellow: "#f5c518",
          purple: "#9b5de5",
          grey: "#8b8d98",
          white: "#eeeeee",
          black: "#222222"
        };
        const LETTER = { red: "R", blue: "B", green: "G", yellow: "Y", purple: "P", grey: "Gy", white: "W", black: "K" };
        const PLAIN = ["red", "blue", "green", "yellow", "purple", "grey"];
        const PATTERNS = ["stripes", "checks", "cross"];
        const PATTERN_NAME = { stripes: "stripes", checks: "checks", cross: "\xD7" };
        const parse = (key) => {
          const [c, p, c2] = String(key).split(".");
          return p ? { c, p, c2 } : { c };
        };
        const name = (key) => {
          const l = parse(key);
          return l.p ? `${l.c} ${PATTERN_NAME[l.p]} ${l.c2}` : l.c;
        };
        function palette(tier, rand) {
          const pick = (list, n2) => {
            const a = list.slice();
            for (let i = a.length - 1; i > 0; i--) {
              const j = Math.floor(rand() * (i + 1));
              [a[i], a[j]] = [a[j], a[i]];
            }
            return a.slice(0, n2);
          };
          const plain = pick(PLAIN, tier <= 1 ? 3 : 4);
          if (tier <= 1) return plain;
          const out = plain.slice();
          const pats = tier >= 3 ? PATTERNS : ["stripes", "checks"];
          const n = tier >= 3 ? 4 : 2;
          for (let k = 0; k < n; k++) {
            const [c, c2] = pick(PLAIN, 2);
            const p = pats[Math.floor(rand() * pats.length)];
            out.push(`${c}.${p}.${c2}`);
            if (tier >= 3 && k < 2) out.push(`${c2}.${p}.${c}`);
          }
          return [...new Set(out)];
        }
        function matches(bags, wants) {
          const need = /* @__PURE__ */ new Map();
          for (const w of wants) need.set(w.key, (need.get(w.key) || 0) + w.n);
          if (bags.length !== [...need.values()].reduce((a, b) => a + b, 0)) return false;
          for (const b of bags) {
            const left = need.get(b) || 0;
            if (!left) return false;
            need.set(b, left - 1);
          }
          return true;
        }
        return { COLORS, LETTER, PLAIN, PATTERNS, parse, name, palette, matches };
      });
    }
  });

  // games/baggage-battle/shared/drops.js
  var require_drops = __commonJS({
    "games/baggage-battle/shared/drops.js"(exports, module) {
      (function(root, factory) {
        if (typeof module === "object" && module.exports) module.exports = factory();
        else root.BBDrops = factory();
      })(typeof self !== "undefined" ? self : exports, function() {
        const LIST = [
          // ── personal, common ──
          {
            id: "turbo",
            scope: "personal",
            kind: "passive",
            rarity: "common",
            repeat: true,
            icon: "\u{1F6DE}",
            name: "Turbo Wheels",
            desc: "You push trolleys 15% faster. Stacks."
          },
          {
            id: "shoes",
            scope: "personal",
            kind: "passive",
            rarity: "common",
            repeat: true,
            icon: "\u{1F45F}",
            name: "Running Shoes",
            desc: "You walk 20% faster. Stacks."
          },
          {
            id: "grabber",
            scope: "personal",
            kind: "passive",
            rarity: "common",
            repeat: true,
            icon: "\u{1F9BE}",
            name: "Grabber Arm",
            desc: "You can load bags from half a tile further away. Stacks."
          },
          {
            id: "bigger",
            scope: "personal",
            kind: "passive",
            rarity: "common",
            repeat: true,
            icon: "\u{1F6D2}",
            name: "Bigger Trolley",
            desc: "Trolleys you push hold one more bag. Stacks."
          },
          {
            id: "recall",
            scope: "personal",
            kind: "active",
            rarity: "common",
            uses: "shift",
            icon: "\u21A9",
            name: "Recall",
            desc: "Back to your starting spot by the bays. Once per shift."
          },
          {
            id: "dash",
            scope: "personal",
            kind: "active",
            rarity: "common",
            uses: "cooldown",
            cooldown: 1.5,
            icon: "\u{1F4A8}",
            name: "Dash",
            desc: "A burst forward, about 3 tiles. Every 1.5 seconds."
          },
          // ── personal, uncommon ──
          {
            id: "sprint",
            scope: "personal",
            kind: "active",
            rarity: "uncommon",
            uses: "cooldown",
            cooldown: 8,
            icon: "\u26A1",
            name: "Sprint",
            desc: "60% faster for 3 seconds, walking or pushing. Every 8 seconds."
          },
          {
            id: "call",
            scope: "personal",
            kind: "active",
            rarity: "uncommon",
            uses: "shift",
            icon: "\u{1F4E3}",
            name: "Trolley Call",
            desc: "An empty trolley rolls up right in front of you. Once per shift."
          },
          {
            id: "beacon",
            scope: "personal",
            kind: "active",
            rarity: "uncommon",
            uses: "shift",
            coop: true,
            icon: "\u{1F4CD}",
            name: "Beacon",
            desc: "Teleport to your partner. Once per shift."
          },
          {
            id: "charm",
            scope: "personal",
            kind: "passive",
            rarity: "uncommon",
            icon: "\u{1F60A}",
            name: "Charm",
            desc: "Front passengers within 2 tiles of you lose patience half as fast."
          },
          {
            id: "eagle",
            scope: "personal",
            kind: "passive",
            rarity: "uncommon",
            icon: "\u{1F985}",
            name: "Eagle Eye",
            desc: "Bags on the belt that a front passenger is waiting for glow (for you)."
          },
          {
            id: "steady",
            scope: "personal",
            kind: "passive",
            rarity: "uncommon",
            icon: "\u{1F3AF}",
            name: "Steady Wheels",
            desc: "Trolleys start, stop and turn 50% quicker for you."
          },
          // ── personal, rare (after bosses) ──
          {
            id: "twin",
            scope: "personal",
            kind: "passive",
            rarity: "rare",
            coop: true,
            icon: "\u{1F517}",
            name: "Twin Hitch",
            desc: "Hook a second trolley on and push two at once, like in solo."
          },
          {
            id: "longarms",
            scope: "personal",
            kind: "passive",
            rarity: "rare",
            icon: "\u{1F64C}",
            name: "Long Arms",
            desc: "Load bags and hand trolleys over from twice as far away."
          },
          {
            id: "afterburner",
            scope: "personal",
            kind: "passive",
            rarity: "rare",
            icon: "\u{1F525}",
            name: "Afterburner",
            desc: "Your actives with a cooldown recharge twice as fast."
          },
          // ── team (boss drops) ──
          {
            id: "brake",
            scope: "team",
            kind: "active",
            rarity: "rare",
            uses: "shift",
            icon: "\u23F8",
            name: "Belt Brake",
            desc: "The belt stops for 5 seconds. Once per shift, for the team."
          },
          {
            id: "coffee",
            scope: "team",
            kind: "active",
            rarity: "rare",
            uses: "shift",
            icon: "\u2615",
            name: "Coffee Round",
            desc: "Every front passenger's patience is refilled. Once per shift, for the team."
          },
          {
            id: "wifi",
            scope: "team",
            kind: "passive",
            rarity: "rare",
            icon: "\u{1F4F6}",
            name: "Free Wi-Fi",
            desc: "Passengers are 25% more patient."
          },
          {
            id: "staff",
            scope: "team",
            kind: "instant",
            rarity: "rare",
            icon: "\u{1F9D1}\u200D\u2708\uFE0F",
            name: "Extra Staff",
            desc: "One more heart, and hearts refilled."
          },
          {
            id: "wrangler",
            scope: "team",
            kind: "passive",
            rarity: "rare",
            icon: "\u{1F920}",
            name: "Trolley Wrangler",
            desc: "Bays refill twice as fast."
          },
          {
            id: "slowbelt",
            scope: "team",
            kind: "passive",
            rarity: "rare",
            repeat: true,
            icon: "\u{1F422}",
            name: "Slow Belt",
            desc: "The belt runs 15% slower. Stacks."
          },
          {
            id: "breath",
            scope: "team",
            kind: "passive",
            rarity: "rare",
            icon: "\u{1F62E}\u200D\u{1F4A8}",
            name: "Catch Your Breath",
            desc: "One heart back after every shift."
          }
        ];
        const BY_ID = Object.fromEntries(LIST.map((d) => [d.id, d]));
        const RARITY_NAME = { common: "Common", uncommon: "Uncommon", rare: "Rare" };
        function mods(ids) {
          const n = (id) => ids.filter((x) => x === id).length;
          const T = 40;
          return {
            speedMul: 1 + 0.15 * n("turbo"),
            footMul: 1 + 0.2 * n("shoes"),
            cap: 3 + n("bigger"),
            reach: (0.9 + 0.5 * n("grabber")) * T * (n("longarms") ? 2 : 1),
            handReach: 0.9 * T * (n("longarms") ? 2 : 1),
            accelMul: n("steady") ? 1.5 : 1,
            twin: n("twin") > 0,
            coolMul: n("afterburner") ? 0.5 : 1
          };
        }
        return { LIST, BY_ID, RARITY_NAME, mods };
      });
    }
  });

  // games/baggage-battle/shared/actions.js
  var require_actions = __commonJS({
    "games/baggage-battle/shared/actions.js"(exports, module) {
      (function(root, factory) {
        if (typeof module === "object" && module.exports) module.exports = factory(require_belt(), require_sim(), require_looks(), require_drops());
        else root.BBActions = factory(root.BBBelt, root.BBSim, root.BBLooks, root.BBDrops);
      })(typeof self !== "undefined" ? self : exports, function(Belt, Sim, Looks, Drops) {
        const T = Belt.TILE;
        const bagsAt = (w) => w.bags.map((b) => ({ id: b.id, ...Belt.bagAt(w.lvl, b, w.wt, w.speed, w.pauses) }));
        const ready = (w, it) => it && it.ready && !(it.coolUntil > w.wt);
        function useActive(w, p) {
          const it = w.active;
          const d = it && Drops.BY_ID[it.id];
          if (!d || !ready(w, it)) return null;
          const [fx, fy] = Sim.DIRS[p.face];
          const free = (x, y) => !Sim.blocked(w, Sim.rectFor(p, p.face, p.trolleys.length, x, y));
          switch (it.id) {
            case "recall":
              if (!w.home || !free(w.home.x, w.home.y)) return null;
              p.x = w.home.x;
              p.y = w.home.y;
              p.vx = p.vy = 0;
              break;
            case "beacon": {
              if (!w.partner) return null;
              const spot = [[0, 0], [0.7, 0], [-0.7, 0], [0, 0.7], [0, -0.7]].map(([ox, oy]) => [w.partner.x + ox * T, w.partner.y + oy * T]).find(([x, y]) => free(x, y));
              if (!spot) return null;
              p.x = spot[0];
              p.y = spot[1];
              p.vx = p.vy = 0;
              break;
            }
            case "dash":
              p.dashT = Sim.DASH.time;
              break;
            case "sprint":
              p.sprintT = Sim.SPRINT.time;
              break;
            case "call": {
              const spot = { x: p.x + fx * 0.75 * T, y: p.y + fy * 0.75 * T };
              const r = Sim.parkedRect(spot);
              if (Sim.blocked(w, r) || Sim.overlaps(r, Sim.rectFor(p)) || (w.others || []).some((o) => Sim.overlaps(o, r))) return null;
              w.parked.push({ id: w.newId(), x: spot.x, y: spot.y, bags: [], emptySince: w.wt });
              break;
            }
            case "brake":
              w.pauses.push([w.wt, w.wt + 5]);
              break;
            case "coffee":
              for (const l of w.lanes) if (l.front) l.front.deadline = w.wt + l.front.patience;
              break;
            default:
              return null;
          }
          if (d.uses === "shift") it.ready = false;
          else it.coolUntil = w.wt + d.cooldown * (w.coolMul || 1);
          return { type: "active", id: it.id };
        }
        const fronts = (w) => w.lanes.filter((l) => l.front).map((l) => ({ lane: l.lane, tx: l.tx, ty: l.ty }));
        function interact(w, p) {
          const t = Sim.interactTarget(w, p, { solo: w.solo, bags: bagsAt(w), fronts: fronts(w) });
          if (!t) return p.trolleys.length ? null : useActive(w, p);
          const takeFrom = (from) => {
            if (from.kind === "bay") {
              const b = w.bays[from.bay];
              b.has = false;
              b.refillAt = w.wt + w.delay;
              return { trolley: { id: w.newId(), bags: [] }, undo: () => {
                b.has = true;
                b.refillAt = null;
              } };
            }
            const i = w.parked.findIndex((x2) => x2.id === from.id);
            const [x] = w.parked.splice(i, 1);
            return { trolley: { id: x.id, bags: x.bags }, undo: () => w.parked.splice(i, 0, x) };
          };
          const [fx, fy] = Sim.DIRS[p.face];
          switch (t.kind) {
            case "take": {
              const { trolley, undo } = takeFrom(t.from);
              const spots = [[p.x + fx * 0.15 * T, p.y + fy * 0.15 * T], [p.x, p.y]];
              const ok = spots.find(([x, y]) => !Sim.blocked(w, Sim.rectFor(p, p.face, 1, x, y)));
              if (!ok) {
                undo();
                return null;
              }
              p.trolleys = [trolley];
              p.x = ok[0];
              p.y = ok[1];
              p.vx = p.vy = 0;
              return { type: "take" };
            }
            case "hook": {
              const { trolley, undo } = takeFrom(t.from);
              const px = fy !== 0 ? 0.45 * T : 0, py = fx !== 0 ? 0.45 * T : 0;
              const spots = [[p.x, p.y], [p.x - px, p.y - py], [p.x + px, p.y + py]];
              const ok = spots.find(([x, y]) => !Sim.blocked(w, Sim.rectFor(p, p.face, 2, x, y)));
              if (!ok) {
                undo();
                return null;
              }
              p.trolleys.push(trolley);
              p.x = ok[0];
              p.y = ok[1];
              p.vx = p.vy = 0;
              return { type: "hook" };
            }
            case "handover": {
              const lane = w.lanes[t.lane];
              const wants = lane.front.wants;
              let give = null;
              if (Looks.matches(p.trolleys[0].bags, wants)) give = [0];
              else if (p.trolleys[1] && Looks.matches(p.trolleys[1].bags, wants)) give = [1];
              else if (p.trolleys.length === 2 && Looks.matches(p.trolleys.flatMap((x) => x.bags), wants)) give = [0, 1];
              if (!give) return { type: "refused", lane: t.lane };
              p.trolleys = p.trolleys.filter((_, i) => !give.includes(i));
              p.vx = p.vy = 0;
              return { type: "served", lane: t.lane, give };
            }
            case "load": {
              const i = w.bags.findIndex((b) => b.id === t.bag);
              const tr = p.trolleys.find((x) => x.bags.length < (p.cap || Sim.CAPACITY));
              if (i < 0 || !tr) return null;
              tr.bags.push(w.bags[i].key);
              w.bags.splice(i, 1);
              return { type: "load" };
            }
            case "putback": {
              if (!Belt.clearAt(w.lvl, w.bags, t.d, w.wt, w.speed, 0.8 * T, w.pauses)) return null;
              const tr = [...p.trolleys].reverse().find((x) => x.bags.length);
              w.bags.push({ id: w.newId(), key: tr.bags.pop(), d0: t.d, t0: w.wt });
              return { type: "putback" };
            }
            case "leave": {
              const placed = [];
              const withPlaced = () => ({ ...w, parked: w.parked.concat(placed) });
              for (const sp of Sim.leaveSpots(p)) {
                const r = Sim.parkedRect(sp);
                if (Sim.blocked(withPlaced(), r) || (w.others || []).some((o) => Sim.overlaps(o, r))) return { type: "cant-leave" };
                placed.push({ ...sp });
              }
              const foot = Sim.afterLeave(p);
              if (Sim.blocked(withPlaced(), Sim.rectFor(p, p.face, 0, foot.x, foot.y))) return { type: "cant-leave" };
              p.trolleys.forEach((tr, i) => w.parked.push({ id: tr.id, x: placed[i].x, y: placed[i].y, bags: tr.bags, emptySince: tr.bags.length ? null : w.wt }));
              p.trolleys = [];
              p.x = foot.x;
              p.y = foot.y;
              p.vx = p.vy = 0;
              return { type: "leave" };
            }
          }
          return null;
        }
        const HOLD_DROP = 2;
        function hold(w, p, held) {
          const tr = [...p.trolleys].reverse().find((t) => t.bags.length);
          if (!held || !tr || !w.started) {
            p.holdT = 0;
            return null;
          }
          p.holdT = (p.holdT || 0) + Sim.DT;
          if (p.holdT < HOLD_DROP - 1e-9) return null;
          p.holdT = 0;
          return { type: "dropbag", key: tr.bags.pop() };
        }
        const copy = (x) => JSON.parse(JSON.stringify(x));
        function fromSnapshot(snap, lvl, role) {
          const srv = snap.porters[role];
          const me = Sim.createPorter(srv.x, srv.y, srv.face);
          for (const k of PORTER_FIELDS) if (srv[k] !== void 0) me[k] = srv[k];
          me.trolleys = copy(srv.trolleys);
          let tmp = 0;
          const others = Object.keys(snap.porters).filter((r) => r !== role);
          const items = snap.items || { team: [], personal: {}, equip: {} };
          const equipped = [...items.personal[role] || [], ...items.team].find((i) => i.uid === items.equip[role]);
          const world = {
            lvl,
            parked: copy(snap.parked),
            bays: copy(snap.bays),
            bags: copy(snap.bags),
            lanes: copy(snap.lanes),
            speed: snap.speed,
            pauses: copy(snap.pauses || []),
            delay: snap.delay,
            wt: snap.wt,
            started: snap.started,
            solo: snap.mode === "solo",
            served: snap.served,
            others: others.map((r) => Sim.rectFor({ ...snap.porters[r], trolleys: snap.porters[r].trolleys })),
            partner: others.length ? { x: snap.porters[others[0]].x, y: snap.porters[others[0]].y } : null,
            home: srv.home || null,
            coolMul: srv.coolMul || 1,
            active: equipped ? copy(equipped) : null,
            newId: () => --tmp
          };
          return { world, me };
        }
        function apply(world, me, inp) {
          Sim.step(world, me, inp);
          if (!world.started && (inp.d || inp.a)) world.started = true;
          let ev = null;
          if (inp.a && world.started) {
            if (Number.isFinite(inp.wt)) world.wt = Math.max(world.wt, inp.wt);
            ev = interact(world, me);
            if (ev && ev.type === "served") {
              world.served++;
              world.lanes[ev.lane].front = null;
            }
          }
          return hold(world, me, !!inp.h) || ev;
        }
        const PORTER_FIELDS = ["vx", "vy", "speedMul", "footMul", "cap", "reach", "handReach", "accelMul", "twin", "dashT", "sprintT", "holdT"];
        return { interact, useActive, ready, hold, HOLD_DROP, fromSnapshot, apply, bagsAt, fronts, PORTER_FIELDS };
      });
    }
  });

  // games/baggage-battle/server/rng.js
  var require_rng = __commonJS({
    "games/baggage-battle/server/rng.js"(exports, module) {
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
      module.exports = { rng };
    }
  });

  // games/baggage-battle/server/run.js
  var require_run = __commonJS({
    "games/baggage-battle/server/run.js"(exports, module) {
      var STAGES = ["shift", "shift", "shift", "shift", "boss1", "shift", "shift", "shift", "shift", "boss2"];
      var LABELS = { boss1: "Boss: Rush Hour", boss2: "Boss: The Baggage Gremlin" };
      var HEARTS = 5;
      function dials(i, mode = "coop") {
        const k = Math.min(i, 9);
        const t = [
          { speed: 1, lanes: 2, maxBags: 1, looks: 1, tier: 1, quota: 6, bays: 3, delay: 5, patience: 40, clock: 150 },
          { speed: 1.2, lanes: 3, maxBags: 2, looks: 2, tier: 1, quota: 7, bays: 3, delay: 5, patience: 36, clock: 160 },
          { speed: 1.4, lanes: 3, maxBags: 2, looks: 2, tier: 2, quota: 8, bays: 3, delay: 6, patience: 32, clock: 170 },
          { speed: 1.6, lanes: 4, maxBags: 2, looks: 2, tier: 2, quota: 10, bays: 3, delay: 7, patience: 28, clock: 180 },
          { speed: 1.8, lanes: 5, maxBags: 2, looks: 2, tier: 2, quota: 12, bays: 4, delay: 6, patience: 26, clock: 200 },
          { speed: 1.8, lanes: 4, maxBags: 3, looks: 3, tier: 2, quota: 10, bays: 3, delay: 7, patience: 26, clock: 190 },
          { speed: 2, lanes: 5, maxBags: 3, looks: 3, tier: 3, quota: 11, bays: 3, delay: 8, patience: 24, clock: 200 },
          { speed: 2.2, lanes: 5, maxBags: 3, looks: 3, tier: 3, quota: 12, bays: 2, delay: 9, patience: 22, clock: 210 },
          { speed: 2.4, lanes: 6, maxBags: 3, looks: 3, tier: 3, quota: 14, bays: 2, delay: 10, patience: 20, clock: 220 },
          { speed: 2.4, lanes: 6, maxBags: 3, looks: 3, tier: 3, quota: 16, bays: 3, delay: 9, patience: 20, clock: 240 }
        ][k];
        if (mode !== "solo") return { ...t };
        return { ...t, lanes: Math.max(2, t.lanes - 1), quota: Math.max(4, Math.round(t.quota * 0.6)), patience: Math.round(t.patience * 1.3) };
      }
      module.exports = { STAGES, LABELS, HEARTS, dials };
    }
  });

  // games/baggage-battle/data/belts/double-hump.json
  var require_double_hump = __commonJS({
    "games/baggage-battle/data/belts/double-hump.json"(exports, module) {
      module.exports = {
        id: "double-hump",
        name: "Double Hump",
        tier: 3,
        rows: [
          "################################",
          "#...B.......B......B.......B...#",
          "#.............S..S.............#",
          "#..............................#",
          "#..............................#",
          "#..>>>>==>>>v......>>>>==>>>v..#",
          "#..^........v.C....^........v..#",
          "#..^........>>>==>>^........v..#",
          "#..^........................v..#",
          "#..^<<<<<==<<<<<<<<<<==<<<<<<..#",
          "#..............................#",
          "#..............................#",
          "#...P....P....P...P....P...P...#",
          "#______________________________#",
          "################################"
        ]
      };
    }
  });

  // games/baggage-battle/data/belts/oval.json
  var require_oval = __commonJS({
    "games/baggage-battle/data/belts/oval.json"(exports, module) {
      module.exports = {
        id: "oval",
        name: "Oval",
        tier: 1,
        rows: [
          "################################",
          "#...B.......B......B.......B...#",
          "#.............S..S.............#",
          "#..............................#",
          "#...............C..............#",
          "#...>>>>>==>>>>>>>>>>==>>>>v...#",
          "#...^......................v...#",
          "#...^......................v...#",
          "#...^......................v...#",
          "#...^<<<<<<<<<<==<<<<<<<<<<<...#",
          "#..............................#",
          "#..............................#",
          "#...P....P....P...P....P...P...#",
          "#______________________________#",
          "################################"
        ]
      };
    }
  });

  // games/baggage-battle/data/belts/u-bend.json
  var require_u_bend = __commonJS({
    "games/baggage-battle/data/belts/u-bend.json"(exports, module) {
      module.exports = {
        id: "u-bend",
        name: "U-Bend",
        tier: 2,
        rows: [
          "################################",
          "#...B.......B......B.......B...#",
          "#.............S..S.............#",
          "#..............................#",
          "#...............C..............#",
          "#..>>>>>==>>>>>>>>>>>>>==>>>v..#",
          "#..^........................v..#",
          "#..^.......v<<<==<<<<.......v..#",
          "#..^.......v........^.......v..#",
          "#..^<<==<<<<........^<<<==<<<..#",
          "#..............................#",
          "#..............................#",
          "#...P....P....P...P....P...P...#",
          "#______________________________#",
          "################################"
        ]
      };
    }
  });

  // bundled-json:/root/dev/fire-and-water/games/baggage-battle/server/layouts.js
  var require_layouts = __commonJS({
    "bundled-json:/root/dev/fire-and-water/games/baggage-battle/server/layouts.js"(exports, module) {
      module.exports = [
        require_double_hump(),
        require_oval(),
        require_u_bend()
      ];
    }
  });

  // games/baggage-battle/server/room.js
  var require_room = __commonJS({
    "games/baggage-battle/server/room.js"(exports, module) {
      var Belt = require_belt();
      var Sim = require_sim();
      var Looks = require_looks();
      var Actions = require_actions();
      var Drops = require_drops();
      var { rng } = require_rng();
      var Run = require_run();
      var T = Belt.TILE;
      var DT = Sim.DT;
      var PROTOCOL = 3;
      var ROLES = ["p1", "p2"];
      var TICKS = { clearedPause: 150, failedPause: 150 };
      var MAX_WAIT = 30;
      var CATCH_UP_AT = 3;
      var MAX_QUEUE = 120;
      var QUEUE_LEN = 1;
      var EMPTY_TROLLEY_S = 15;
      var LOST_LAPS = 3;
      var CHUTE_GAP_S = 0.6;
      var LAYOUTS = require_layouts();
      function newPlayer() {
        return { socketId: null, queue: [], lastSeq: 0, ack: 0, waited: 0 };
      }
      function createRoom(code, { mode = "coop", seed = Math.random() * 2 ** 32 >>> 0, layouts = LAYOUTS } = {}) {
        const roles = mode === "solo" ? ["p1"] : ROLES.slice();
        const room = {
          code,
          mode,
          roles,
          seed,
          rand: rng(seed),
          layouts,
          players: Object.fromEntries(roles.map((r) => [r, newPlayer()])),
          hearts: Run.HEARTS,
          maxHearts: Run.HEARTS,
          stage: 0,
          result: null,
          simTick: 0,
          phase: "playing",
          phaseTicks: 0,
          events: [],
          nextId: 1,
          // drops: team items, each porter's own, and which active each has equipped
          items: { team: [], personal: Object.fromEntries(roles.map((r) => [r, []])), equip: Object.fromEntries(roles.map((r) => [r, null])) },
          drops: null
          // the drop screen between shifts (see openDrops)
        };
        loadShift(room);
        return room;
      }
      var spread = (list, k) => k >= list.length ? list.slice() : Array.from({ length: k }, (_, i) => list[Math.round(i * (list.length - 1) / Math.max(1, k - 1))]);
      function loadShift(room) {
        const kind = Run.STAGES[room.stage];
        const dl = Run.dials(room.stage, room.mode);
        const options = room.layouts.filter((l) => (l.tier || 1) === dl.tier);
        const def = (options.length ? options : room.layouts)[Math.floor(room.rand() * (options.length || room.layouts.length))];
        const lvl = Belt.parse(def);
        const s = {
          def,
          lvl,
          dials: dl,
          kind,
          label: Run.LABELS[kind] || `Shift ${room.stage + 1 - (room.stage > 4 ? 1 : 0)}`,
          palette: Looks.palette(dl.looks, room.rand),
          wt: 0,
          started: false,
          served: 0,
          // team passives: Slow Belt, Trolley Wrangler, Free Wi-Fi
          speed: dl.speed * Math.pow(0.85, teamCount(room, "slowbelt")),
          delay: dl.delay * (teamCount(room, "wrangler") ? 0.5 : 1),
          patience: dl.patience * (teamCount(room, "wifi") ? 1.25 : 1),
          pauses: [],
          // when Belt Brake stopped the belt: [[from, to]]
          bags: [],
          chute: [],
          lastChute: -Infinity,
          parked: [],
          bays: spread(lvl.bays, dl.bays).map((b) => ({ tx: b.tx, ty: b.ty, has: true, refillAt: null })),
          lanes: spread(lvl.lanes, dl.lanes).map((l, i) => ({ lane: i, tx: l.tx, ty: l.ty, front: null, queue: [] }))
        };
        room.shift = s;
        room.porters = {};
        room.roles.forEach((r, i) => {
          const st = lvl.starts[i % lvl.starts.length];
          room.porters[r] = Sim.createPorter((st.tx + 0.5) * T, (st.ty + 0.5) * T, 2);
          room.porters[r].home = { x: room.porters[r].x, y: room.porters[r].y };
          applyMods(room, r);
        });
        for (const it of allItems(room)) {
          it.ready = true;
          it.coolUntil = 0;
        }
        for (const l of s.lanes) {
          for (let k = 0; k < QUEUE_LEN; k++) l.queue.push(newPassenger(room));
          nextFront(room, l);
        }
        topUp(room);
        const n = Math.min(s.chute.length, Math.floor(lvl.path.length / 3));
        for (let k = 0; k < n; k++) s.bags.push({ id: room.nextId++, key: s.chute.shift(), d0: s.lvl.entry - k * 3 * T, t0: 0 });
        room.events.push({ type: "shift", stage: room.stage, label: s.label, def });
      }
      var allItems = (room) => room.items.team.concat(...Object.values(room.items.personal));
      var teamCount = (room, id) => room.items.team.filter((i) => i.id === id).length;
      var ownedIds = (room, role) => (room.items.personal[role] || []).map((i) => i.id);
      function applyMods(room, role) {
        const p = room.porters && room.porters[role];
        if (p) Object.assign(p, Drops.mods(ownedIds(room, role)));
      }
      var activesFor = (room, role) => [...room.items.personal[role] || [], ...room.items.team].filter((i) => Drops.BY_ID[i.id].kind === "active");
      var equipped = (room, role) => activesFor(room, role).find((i) => i.uid === room.items.equip[role]) || null;
      function grant(room, id, role) {
        const d = Drops.BY_ID[id];
        if (!d) return false;
        if (d.kind === "instant") {
          if (id === "staff") {
            room.maxHearts++;
            room.hearts = room.maxHearts;
          }
        } else {
          const it = { uid: room.nextId++, id, ready: true, coolUntil: 0 };
          if (d.scope === "team") room.items.team.push(it);
          else room.items.personal[role].push(it);
          if (d.kind === "active") {
            const who = d.scope === "team" ? room.roles : [role];
            for (const r of who) if (!room.items.equip[r]) room.items.equip[r] = it.uid;
          }
          for (const r of room.roles) applyMods(room, r);
        }
        room.events.push({ type: "drop", id, role: d.scope === "team" ? null : role });
        return true;
      }
      function equip(room, role, uid) {
        if (!activesFor(room, role).some((i) => i.uid === uid)) return false;
        room.items.equip[role] = uid;
        return true;
      }
      function offer(room, role, scope, n, tiers) {
        const owned = new Set(scope === "team" ? room.items.team.map((i) => i.id) : ownedIds(room, role));
        const ok = (d) => d.scope === scope && (d.repeat || !owned.has(d.id)) && !(d.coop && room.mode === "solo");
        const out = [];
        for (const tier of tiers) {
          const pool = Drops.LIST.filter((d) => ok(d) && d.rarity === tier && !out.includes(d.id));
          while (out.length < n && pool.length) out.push(pool.splice(Math.floor(room.rand() * pool.length), 1)[0].id);
          if (out.length >= n) break;
        }
        return out;
      }
      function openDrops(room) {
        const s = room.shift;
        const boss = s.kind !== "shift";
        const chance = boss ? 0 : Math.max(0, Math.min(1, (s.dials.clock - s.wt) / s.dials.clock));
        const personal = {};
        for (const r of room.roles) personal[r] = offer(room, r, "personal", 2, boss ? ["rare", "uncommon", "common"] : room.rand() < chance ? ["uncommon", "common"] : ["common", "uncommon"]);
        room.drops = {
          boss,
          chance,
          personal,
          picked: Object.fromEntries(room.roles.map((r) => [r, personal[r].length ? null : "none"])),
          team: boss ? offer(room, null, "team", 2, ["rare"]) : null,
          votes: {},
          teamPick: null
        };
        if (room.drops.team && !room.drops.team.length) room.drops.team = null;
        room.phase = "drops";
        room.events.push({ type: "drops" });
      }
      function pick(room, role, msg) {
        const dr = room.drops;
        if (room.phase !== "drops" || !dr || !room.roles.includes(role) || !msg) return false;
        if (msg.kind === "personal") {
          if (dr.picked[role] || !dr.personal[role].includes(msg.id)) return false;
          dr.picked[role] = msg.id;
          grant(room, msg.id, role);
        } else if (msg.kind === "team") {
          if (!dr.team || dr.teamPick || !dr.team.includes(msg.id)) return false;
          dr.votes[role] = msg.id;
          const votes = room.roles.map((r) => dr.votes[r]);
          if (votes.every(Boolean)) {
            const split = new Set(votes).size > 1;
            dr.teamPick = split ? votes[Math.floor(room.rand() * votes.length)] : votes[0];
            if (split) room.events.push({ type: "vote-split", id: dr.teamPick });
            grant(room, dr.teamPick, null);
          }
        } else return false;
        if (room.roles.every((r) => dr.picked[r]) && (!dr.team || dr.teamPick)) {
          room.drops = null;
          room.stage++;
          room.phase = "playing";
          loadShift(room);
        }
        return true;
      }
      function newPassenger(room) {
        return { id: room.nextId++, hue: Math.floor(room.rand() * 360) };
      }
      function nextFront(room, lane) {
        const s = room.shift;
        const p = lane.queue.shift();
        lane.queue.push(newPassenger(room));
        const total = 1 + Math.floor(room.rand() * s.dials.maxBags);
        const counts = /* @__PURE__ */ new Map();
        for (let k = 0; k < total; k++) {
          const key = s.palette[Math.floor(room.rand() * s.palette.length)];
          counts.set(key, (counts.get(key) || 0) + 1);
        }
        lane.front = { ...p, wants: [...counts].map(([key, n]) => ({ key, n })), patience: s.patience, deadline: s.wt + s.patience };
      }
      function topUp(room) {
        const s = room.shift;
        const supply = /* @__PURE__ */ new Map();
        const add = (k) => supply.set(k, (supply.get(k) || 0) + 1);
        for (const b of s.bags) add(b.key);
        for (const k of s.chute) add(k);
        for (const t of s.parked) t.bags.forEach(add);
        for (const r of room.roles) for (const t of room.porters[r].trolleys) t.bags.forEach(add);
        const urgent = [];
        for (const l of s.lanes) {
          if (!l.front) continue;
          for (const w of l.front.wants) {
            const have = supply.get(w.key) || 0;
            const use = Math.min(have, w.n);
            supply.set(w.key, have - use);
            for (let k = use; k < w.n; k++) urgent.push(w.key);
          }
        }
        s.chute.unshift(...urgent);
        const target = Math.floor(s.lvl.path.length / 3);
        while (s.bags.length + s.chute.length < target) s.chute.push(s.palette[Math.floor(room.rand() * s.palette.length)]);
      }
      function join(room, socketId) {
        for (const r of room.roles) if (room.players[r].socketId === socketId) return r;
        const free = room.roles.find((r) => !room.players[r].socketId);
        if (!free) return null;
        const p = room.players[free];
        Object.assign(p, newPlayer(), { socketId });
        return free;
      }
      function leave(room, socketId) {
        for (const r of room.roles) if (room.players[r].socketId === socketId) room.players[r].socketId = null;
      }
      var isEmpty = (room) => room.roles.every((r) => !room.players[r].socketId);
      function queueInput(room, role, msg) {
        const p = room.players[role];
        if (!p || !msg) return;
        const { s, d } = msg;
        if (!Number.isInteger(s) || s <= p.lastSeq) return;
        if (!Number.isInteger(d) || d < 0 || d > 4) return;
        p.lastSeq = s;
        p.queue.push({ s, d, a: msg.a === true, h: msg.h === true });
        if (p.queue.length > MAX_QUEUE) p.queue.shift();
      }
      function discardInputs(room) {
        for (const r of room.roles) {
          const p = room.players[r];
          if (p.queue.length) p.ack = p.queue[p.queue.length - 1].s;
          p.queue = [];
          p.waited = 0;
        }
      }
      function nextSteps(room) {
        const steps = [];
        for (const role of room.roles) {
          const p = room.players[role];
          const n = p.queue.length > CATCH_UP_AT ? 2 : p.queue.length ? 1 : 0;
          if (n === 0) {
            if (p.socketId && ++p.waited <= MAX_WAIT) continue;
            steps.push([role, null]);
            continue;
          }
          p.waited = 0;
          for (let k = 0; k < n; k++) steps.push([role, p.queue.shift()]);
        }
        return steps;
      }
      var world = (room) => ({ lvl: room.shift.lvl, parked: room.shift.parked, bays: room.shift.bays, lanes: room.shift.lanes });
      function bagsNow(room) {
        const s = room.shift;
        return s.bags.map((b) => ({ id: b.id, ...Belt.bagAt(s.lvl, b, s.wt, s.speed, s.pauses) }));
      }
      var fronts = (room) => room.shift.lanes.filter((l) => l.front).map((l) => ({ lane: l.lane, tx: l.tx, ty: l.ty }));
      function interact(room, role) {
        const s = room.shift;
        const w = {
          lvl: s.lvl,
          parked: s.parked,
          bays: s.bays,
          bags: s.bags,
          lanes: s.lanes,
          speed: s.speed,
          pauses: s.pauses,
          delay: s.delay,
          wt: s.wt,
          started: s.started,
          solo: room.mode === "solo",
          others: room.roles.filter((r) => r !== role).map((r) => Sim.rectFor(room.porters[r])),
          partner: room.roles.filter((r) => r !== role).map((r) => ({ x: room.porters[r].x, y: room.porters[r].y }))[0] || null,
          home: room.porters[role].home,
          coolMul: room.porters[role].coolMul,
          active: equipped(room, role),
          newId: () => room.nextId++
        };
        const ev = Actions.interact(w, room.porters[role]);
        if (!ev) return;
        if (ev.type === "served") {
          s.served++;
          room.events.push({ type: "served", role, lane: ev.lane, served: s.served, quota: s.dials.quota });
          nextFront(room, s.lanes[ev.lane]);
          return;
        }
        room.events.push({ role, ...ev });
      }
      function separate(room) {
        if (room.roles.length < 2) return;
        const [a, b] = room.roles.map((r) => room.porters[r]);
        const ra = Sim.rectFor(a), rb = Sim.rectFor(b);
        if (!Sim.overlaps(ra, rb)) return;
        const ox = Math.min(ra.x + ra.w, rb.x + rb.w) - Math.max(ra.x, rb.x);
        const oy = Math.min(ra.y + ra.h, rb.y + rb.h) - Math.max(ra.y, rb.y);
        const w = world(room);
        const push = (p, dx, dy) => {
          const r = Sim.rectFor(p);
          if (!Sim.blocked(w, { ...r, x: r.x + dx, y: r.y + dy })) {
            p.x += dx;
            p.y += dy;
          }
        };
        const k = 1.5;
        if (ox < oy) {
          const s = a.x < b.x ? -1 : 1;
          push(a, s * k, 0);
          push(b, -s * k, 0);
        } else {
          const s = a.y < b.y ? -1 : 1;
          push(a, 0, s * k);
          push(b, 0, -s * k);
        }
      }
      function stepShift(room) {
        const s = room.shift;
        s.wt += DT;
        const speed = s.speed;
        const lost = s.bags.filter((b) => Belt.travelled(b, s.wt, speed, s.pauses) >= LOST_LAPS * s.lvl.len);
        if (lost.length) {
          s.bags = s.bags.filter((b) => !lost.includes(b));
          room.events.push({ type: "lost", n: lost.length });
        }
        topUp(room);
        if (s.chute.length && s.wt - s.lastChute >= CHUTE_GAP_S && Belt.clearAt(s.lvl, s.bags, s.lvl.entry, s.wt, speed, 1.1 * T, s.pauses)) {
          s.bags.push({ id: room.nextId++, key: s.chute.shift(), d0: s.lvl.entry, t0: s.wt });
          s.lastChute = s.wt;
        }
        for (const b of s.bays) {
          if (b.has || s.wt < b.refillAt) continue;
          const c = Sim.bayCentre(b), r = { x: c.x - Sim.SIZE.parked / 2, y: c.y - Sim.SIZE.parked / 2, w: Sim.SIZE.parked, h: Sim.SIZE.parked };
          if (room.roles.some((x) => Sim.overlaps(Sim.rectFor(room.porters[x]), r))) continue;
          b.has = true;
          b.refillAt = null;
        }
        s.parked = s.parked.filter((t) => t.bags.length || t.emptySince === null || s.wt - t.emptySince < EMPTY_TROLLEY_S);
        const charmers = room.roles.filter((r) => ownedIds(room, r).includes("charm")).map((r) => room.porters[r]);
        for (const l of s.lanes) {
          if (l.front && charmers.some((p) => Math.hypot(p.x - (l.tx + 0.5) * T, p.y - (l.ty + 0.5) * T) <= 2 * T)) l.front.deadline += DT / 2;
        }
        for (const l of s.lanes) {
          if (l.front && s.wt >= l.front.deadline) {
            room.events.push({ type: "stormoff", lane: l.lane });
            nextFront(room, l);
            if (loseHeart(room)) return;
          }
        }
        if (s.served >= s.dials.quota) {
          room.phase = "cleared";
          room.phaseTicks = 0;
          room.events.push({ type: "cleared", stage: room.stage });
          if (teamCount(room, "breath") && room.hearts < room.maxHearts) {
            room.hearts++;
            room.events.push({ type: "heart", hearts: room.hearts });
          }
          return;
        }
        if (s.wt >= s.dials.clock) {
          room.events.push({ type: "timeup" });
          if (loseHeart(room)) return;
          room.phase = "failed";
          room.phaseTicks = 0;
        }
      }
      function loseHeart(room) {
        room.hearts--;
        room.events.push({ type: "heart", hearts: room.hearts });
        if (room.hearts > 0) return false;
        room.phase = "over";
        room.result = "defeat";
        room.events.push({ type: "run-over", result: "defeat" });
        return true;
      }
      function step(room) {
        room.simTick++;
        if (room.phase !== "playing") {
          discardInputs(room);
          if (room.phase === "over") return;
          if (room.phase === "drops") {
            for (const r of room.roles) {
              if (room.players[r].socketId || !room.drops) continue;
              if (!room.drops.picked[r]) pick(room, r, { kind: "personal", id: room.drops.personal[r][0] });
              if (room.drops && room.drops.team && !room.drops.teamPick && !room.drops.votes[r]) pick(room, r, { kind: "team", id: room.drops.team[0] });
            }
            return;
          }
          if (room.phase === "cleared" && ++room.phaseTicks >= TICKS.clearedPause) {
            if (room.stage >= Run.STAGES.length - 1) {
              room.phase = "over";
              room.result = "victory";
              room.events.push({ type: "run-over", result: "victory" });
              return;
            }
            openDrops(room);
          } else if (room.phase === "failed" && ++room.phaseTicks >= TICKS.failedPause) {
            room.phase = "playing";
            loadShift(room);
          }
          return;
        }
        const s = room.shift;
        const w = world(room);
        for (const [role, inp] of nextSteps(room)) {
          const pl = room.players[role];
          if (inp) {
            pl.ack = inp.s;
            if (!s.started && (inp.d || inp.a)) s.started = true;
          }
          Sim.step(w, room.porters[role], inp || { d: 0 });
          if (inp && inp.a && s.started) interact(room, role);
          const dropped = Actions.hold(s, room.porters[role], !!(inp && inp.h));
          if (dropped) room.events.push({ role, ...dropped });
        }
        separate(room);
        if (s.started) stepShift(room);
      }
      function takeEvents(room) {
        const e = room.events;
        room.events = [];
        return e;
      }
      function snapshot(room) {
        const s = room.shift;
        const porter = (r) => {
          const p = room.porters[r];
          const out = { x: p.x, y: p.y, face: p.face, trolleys: p.trolleys.map((t) => ({ id: t.id, bags: t.bags.slice() })), ack: room.players[r].ack, home: p.home, coolMul: p.coolMul };
          for (const k of Actions.PORTER_FIELDS) out[k] = p[k];
          return out;
        };
        return {
          st: room.simTick,
          wt: s.wt,
          started: s.started,
          present: room.roles.filter((r) => room.players[r].socketId),
          phase: room.phase,
          result: room.result,
          mode: room.mode,
          stage: room.stage,
          stages: Run.STAGES.length,
          kind: s.kind,
          label: s.label,
          layout: s.def.id,
          hearts: room.hearts,
          maxHearts: room.maxHearts,
          served: s.served,
          quota: s.dials.quota,
          clock: s.dials.clock,
          speed: s.speed,
          delay: s.delay,
          pauses: s.pauses.map((x) => x.slice()),
          items: {
            team: room.items.team.map((i) => ({ ...i })),
            personal: Object.fromEntries(room.roles.map((r) => [r, room.items.personal[r].map((i) => ({ ...i }))])),
            equip: { ...room.items.equip }
          },
          drops: room.drops && JSON.parse(JSON.stringify(room.drops)),
          porters: Object.fromEntries(room.roles.map((r) => [r, porter(r)])),
          parked: s.parked.map((t) => ({ id: t.id, x: t.x, y: t.y, bags: t.bags.slice() })),
          bays: s.bays.map((b) => ({ tx: b.tx, ty: b.ty, has: b.has, refillAt: b.refillAt })),
          bags: s.bags.map((b) => ({ id: b.id, key: b.key, d0: b.d0, t0: b.t0 })),
          lanes: s.lanes.map((l) => ({ lane: l.lane, tx: l.tx, ty: l.ty, front: l.front && { id: l.front.id, hue: l.front.hue, wants: l.front.wants, patience: l.front.patience, deadline: l.front.deadline }, queue: l.queue.map((q) => q.hue) }))
        };
      }
      module.exports = {
        PROTOCOL,
        ROLES,
        TICKS,
        MAX_WAIT,
        LAYOUTS,
        createRoom,
        loadShift,
        join,
        leave,
        isEmpty,
        queueInput,
        step,
        snapshot,
        takeEvents,
        interact,
        topUp,
        world,
        bagsNow,
        fronts,
        grant,
        equip,
        pick,
        openDrops,
        offer,
        applyMods
      };
    }
  });

  // games/baggage-battle/index.js
  var require_baggage_battle = __commonJS({
    "games/baggage-battle/index.js"(exports, module) {
      var path = require_path();
      var express = require_express();
      var game = require_room();
      var GAME = "baggage";
      var SNAPSHOT_STEPS = 2;
      var MAX_ROOMS = 200;
      var MAX_MSGS_PER_S = 240;
      var ROOM_CODE_RE = /^[A-Z0-9]{4,8}$/;
      function mount(app, io, { dev = false, codes, emptyRoomMs = 60 * 1e3 } = {}) {
        app.use(`/${GAME}`, express.static(path.join("/", "public")));
        app.use(`/${GAME}/shared`, express.static(path.join("/", "shared")));
        const nsp = io.of(`/${GAME}`);
        const rooms = /* @__PURE__ */ new Map();
        const safe = (fn) => (...args) => {
          try {
            fn(...args);
          } catch (e) {
            console.error(`[${GAME}]`, e);
          }
        };
        nsp.on("connection", (socket) => {
          let room = null;
          let role = null;
          let msgs = 0, msgWindow = Date.now();
          const allow = () => {
            const now = Date.now();
            if (now - msgWindow > 1e3) {
              msgWindow = now;
              msgs = 0;
            }
            return ++msgs <= MAX_MSGS_PER_S;
          };
          socket.on("join", safe((msg) => {
            if (room) return;
            if (!msg || msg.v !== game.PROTOCOL) return socket.emit("reload", "A new version is out");
            const code = String(msg.code || "").toUpperCase();
            if (!ROOM_CODE_RE.test(code)) return socket.emit("error-msg", "Invalid room code");
            let entry = rooms.get(code);
            if (!entry) {
              if (codes.gameOf(code) !== GAME) return socket.emit("error-msg", "No game with that code");
              if (rooms.size >= MAX_ROOMS) return socket.emit("error-msg", "The server is busy. Try again soon");
              codes.claim(code, GAME);
              entry = { state: game.createRoom(code, { mode: msg.mode === "solo" ? "solo" : "coop" }) };
              rooms.set(code, entry);
            }
            room = entry;
            clearTimeout(room.emptyTimer);
            role = game.join(room.state, socket.id);
            socket.join(code);
            const s = room.state;
            socket.emit("joined", { code, role, mode: s.mode, dev, protocol: game.PROTOCOL, layout: s.shift.def });
          }));
          socket.on("i", safe((msg) => {
            if (!room || !role || !allow()) return;
            game.queueInput(room.state, role, msg);
          }));
          socket.on("p", (cb) => {
            if (typeof cb === "function") cb();
          });
          socket.on("pick", safe((msg) => {
            if (room && role) game.pick(room.state, role, msg);
          }));
          socket.on("equip", safe((uid) => {
            if (room && role) game.equip(room.state, role, uid);
          }));
          socket.on("dev-give", safe((id) => {
            if (!dev || !room || !role) return;
            game.grant(room.state, String(id), role);
          }));
          socket.on("dev-hp", safe(() => {
            if (!dev || !room || !role) return;
            room.state.hearts += 100;
            room.state.maxHearts += 100;
            room.state.events.push({ type: "debug", text: "\u{1F6E0} Debug mode: +100 \u2764" });
          }));
          socket.on("newrun", safe(() => {
            if (!room || !role || room.state.phase !== "over") return;
            const old = room.state;
            const fresh = game.createRoom(old.code, { mode: old.mode });
            for (const r of fresh.roles) if (old.players[r]) fresh.players[r].socketId = old.players[r].socketId;
            room.state = fresh;
          }));
          socket.on("disconnect", safe(() => {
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
        const DT = 1 / 60;
        let last = performance.now(), acc = 0, sinceSnap = 0;
        const loop = setInterval(() => {
          const now = performance.now();
          acc += Math.min(now - last, 250) / 1e3;
          last = now;
          const each = (fn) => {
            for (const [code, entry] of rooms) {
              try {
                fn(entry.state);
              } catch (e) {
                console.error(`[${GAME}] room ${code} failed, closing it:`, e);
                nsp.to(code).emit("error-msg", "Something went wrong in this room. Start a new game from the menu.");
                rooms.delete(code);
                codes.release(code, GAME);
              }
            }
          };
          while (acc >= DT) {
            each(game.step);
            acc -= DT;
            sinceSnap++;
          }
          each((s) => {
            for (const e of game.takeEvents(s)) nsp.to(s.code).emit("event", e);
          });
          if (sinceSnap >= SNAPSHOT_STEPS) {
            sinceSnap = 0;
            each((s) => nsp.to(s.code).emit("state", game.snapshot(s)));
          }
        }, 1e3 / 120);
        return { name: GAME, rooms, stop: () => clearInterval(loop) };
      }
      module.exports = { mount, GAME };
    }
  });

  // pages/baggage.js
  var require_baggage = __commonJS({
    "pages/baggage.js"() {
      var { runLocally } = require_local_game();
      var { mount, GAME } = require_baggage_battle();
      runLocally(GAME, mount);
    }
  });
  require_baggage();
})();
