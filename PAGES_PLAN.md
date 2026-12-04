# Plan: single-player builds on GitHub Pages

Goal: Fire & Water, Baggage Battle and Rummy Club playable on GitHub Pages as static files.
No Render server, no Supabase, no sockets: everything runs in the browser, single player.
The online (Render) version keeps working unchanged from the same code.

## 1. Where things stand

| | Fire & Water | Baggage Battle | Rummy Club |
|---|---|---|---|
| Game logic | `src/game.js`, `src/challenge.js`, `shared/*` | `server/room.js`, `server/run.js`, `shared/*` | `server/room.js`, `server/bot.js`, `shared/*` |
| Loop | server steps physics at 60 Hz, snapshots at 30 Hz | same (60 Hz / 30 Hz) | turn-based, events on demand |
| Solo today | one player can hold both roles (`myRoles`, Swap with Tab/Q) | `mode: 'solo'` (one porter, two trolleys) | `mode: 'solo'`, plus the AI partner for co-op |
| Node-only bits | `fs.readdirSync` of `levels/*.json`; `tools/levelcheck.js` required at runtime (its `fs` use is CLI-only) | `fs.readdirSync` of `data/belts` | none (`structuredClone` is in browsers) |
| Database | `src/db.js` logs rooms to Supabase (optional, no-op without env) | none | none |
| Client transport | `io('/fire-and-water')` from `/socket.io/socket.io.js` | `io('/baggage')` | `io('/rummy')` |

The logic modules are plain CommonJS with no server dependencies apart from the level and
belt loading. Each game's `index.js` is the glue: socket events, then game calls, then
`sync` / snapshot broadcasts. That glue is the only thing that has to change.

## 2. The approach: a local server in a Web Worker, behind a fake socket

Keep every client exactly as it is and swap only the transport.

```
 Render build:   client.js ── socket.io ──► index.js (glue) ──► game logic
 Pages build:    client.js ── LocalSocket ──► Worker: same glue ──► same game logic
```

1. **Split the glue from the transport.**
   - Move each `index.js`'s event handling into `games/<g>/server/host.js`.
   - It takes a small interface: `on(socket, name, fn)`, `emitTo(socket, name, data)`, `broadcast(room, name, data)`, plus timers.
   - `index.js` becomes a thin socket.io adapter over it.
   - Nothing is duplicated, so the Pages build can't drift from the online rules.
2. **A worker host (`lib/local/worker.js`).**
   - It runs `host.js` and the game logic in a Web Worker.
   - Messages over `postMessage` stand in for socket events.
   - The 60 Hz loops (`setInterval`) run in the worker, as on the server, so a slow frame on the page never slows the simulation.
3. **A drop-in `io()` (`lib/local/socket.js`).**
   - It exposes the subset of the socket.io client API the games use: `on`, `emit` (including ack callbacks, used for ping), `connected`, plus `connect` and `disconnect` events.
   - The Pages HTML loads it in place of `/socket.io/socket.io.js`, so `client.js` needs no changes.
4. **Bundle with esbuild.**
   - One entry per game bundles `host.js`, the logic, and the levels or belts as JSON into one worker file.
   - The `fs` loading is replaced by a generated `levels/index.js` and `data/belts/index.js`, which also replace `fs` on the server, so there's one way of loading.

Why a Worker rather than running the logic on the page: Fire & Water's physics and Baggage
Battle's sim then behave exactly as they do on the server (fixed 60 Hz steps, 30 Hz
snapshots). The clients' prediction and interpolation code keeps working (latency is just
~0 ms), and Rummy's AI delay (1.1 s) and timers need no special casing.

## 3. Per game

**Fire & Water**
- Solo is one player holding both roles; the client already supports this (`myRoles`, Swap, Tab/Q).
- The local host joins the one tab as both `fire` and `water`.
- Campaign, challenge runs and level select all work.
- Drop `src/db.js` from the bundle: it's a no-op without env vars, but the Supabase client is heavy, so the worker gets a stub.
- `challenge.js` requires `tools/levelcheck.js` for `analyse`. Move `analyse` into `shared/levelcheck.js`, leaving the CLI part in `tools/`, so `fs`/`path` stay out of the bundle.
- Optional: save campaign progress (levels reached) in `localStorage`, since there's no room to come back to.

**Baggage Battle**
- `mode: 'solo'` exists already (one porter, two trolleys). The local host always creates a solo room.
- Belts are bundled as JSON (`data/belts/index.js`).

**Rummy Club**
- Two Pages modes, both already supported by the logic:
  - **Solo**;
  - **Co-op with the AI partner**: the AI plays the second seat (`setBot`). The local host turns it on and schedules `botAct`, as `index.js` does now.
- Starting bag and difficulty come from the splash, as now.
- Drop the room code, share link and partner-joined UI in the Pages build.
- Optional: save a run in progress to `localStorage`, so a refresh doesn't lose it. The room state is plain data, apart from `rand`, whose state `rng.save()` / `load()` can already store.

## 4. The splash and paths

- **Paths:** Pages serves the site from `https://<user>.github.io/fire-and-water/`, so absolute paths break. Examples: `/rummy/shared/catalogue.js`, `/#rc`, `location.href = '/…'`, `/socket.io/...`.
  - Make them relative, or read a `BASE` from a `<base href>` that the build sets.
  - Grep for `'/` and `"/` in `public/` and `games/*/public/`.
- **Splash:**
  - **Remove:** Host/Join (room codes), the share link, and `/api/room/*` calls.
  - **Keep:** pick a game, then its options (Rummy's bag and difficulty, solo or with the AI; F&W's campaign or challenge and level).
  - A `PAGES` flag (set by the build in a tiny `config.js`) switches the splash between the two.
- `lib/codes.js`, `server.js` and `render.yaml` stay for the Render build only.

## 5. Build and deploy

- `tools/build-pages.js` (`npm run pages`, Node with esbuild as a dev dependency) writes the site into `docs/`:
  - copies `public/` and each game's `public` and `shared` folders;
  - bundles each game's host;
  - swaps the socket.io script tag in each game's `index.html` for the bundled host.
- **No workflow.** The built `docs/` is committed on the `pages` branch, and GitHub Pages serves it as it is.
  - Repository settings: Pages → Deploy from a branch → `pages` / `/docs`.
  - After changing a game: run `npm run pages`, then commit `docs/` with the change.
- `./run.sh --pages` builds `docs/` and serves it at `localhost:4000/fire-and-water/`, the same sub-path as on GitHub.

## 6. Tests

- Existing tests are unchanged; the logic doesn't move.
- `host.js` gets tests through a fake transport (the same one the worker uses), covering join, a move, a snapshot, and the AI's turn.
- One smoke test per game:
  - build the worker bundle and run it in Node's `worker_threads`;
  - drive it through `LocalSocket`: join solo, make one move, get a `state`.
- A path check: the built site must not reference `/socket.io/` or a root-absolute game path.

## 7. Steps, in order

1. `host.js` split for Rummy Club (simplest: turn-based); `index.js` becomes the socket.io adapter; tests green.
2. `lib/local/socket.js` and `lib/local/worker.js`; build script; Rummy Club playable from the built site.
3. Splash `PAGES` mode and relative paths; GitHub Actions deploy; the first Pages release with Rummy Club only.
4. Baggage Battle: `host.js` split, belts index, worker bundle.
5. Fire & Water: `host.js` split, levels index, `shared/levelcheck.js`, db stub, both roles in one tab.
6. Nice to have: `localStorage` saves (Rummy run, F&W campaign progress) and an offline-ready service worker.

## 8. Later: multiplayer without a server (not in this plan)

WebRTC peer-to-peer would put the host in one player's browser and the other player in
theirs, reusing the same `host.js`. It still needs a signalling step: a small public
broker (e.g. PeerJS) or copy-pasted connection codes. Decide separately. Single player
doesn't need it.

## Decisions

- **Pages publishes from the `pages` branch, `/docs` folder.** There's no workflow (the token can't push one); `docs/` is built with `npm run pages` and committed.
- **Rummy Club on Pages is solo only.**
- **Saved in the browser** (`games/rummy-club/pages/save.js`):
  - the run in progress, after every move, so a reload or "Continue run" picks it up exactly, dice included;
  - each bag's best difficulty won.
- **Difficulty unlocks per bag:**
  - Sofa is always open;
  - each next level opens once the one before it has been won with that bag;
  - a locked level asked for in the URL falls back to the highest open one.

## Status

- [x] Step 1: Rummy Club's `server/host.js` (rooms and messages, transport-agnostic); `index.js` is now the socket.io adapter over it.
- [x] Step 2, done in-page rather than in a Worker:
  - Rummy Club is turn-based and light, and the page can use `localStorage` directly; a Worker can't.
  - `games/rummy-club/pages/local.js` is the stand-in `io()` plus the host.
  - esbuild bundles it into `rummy/local.js`.
- [x] Step 3:
  - Pages splash (`pages/`): Rummy Club with Continue, then bag, then difficulty with 🔒 and 🏆;
  - relative menu links in the client;
  - `npm run pages` builds `docs/`;
  - `./run.sh --pages` to try it at `localhost:4000/fire-and-water/`.
- [x] Steps 4 and 5: Baggage Battle (solo) and Fire & Water (campaign and challenge; one player plays both characters).
  - **No refactor:** each game's own `index.js` runs on the page, unchanged.
    - `lib/local/io.js` stands in for socket.io on both ends: namespaces, rooms, acks, `timeout()`.
    - `pages/<game>.js` mounts the game with a fake app and code registry.
  - **The build:**
    - bundles the level and belt JSON in place of `src/levels.js` / `server/layouts.js`, which read the disk on the server;
    - stubs express, path and Supabase.
  - **In-page, not a Worker:** the 60 Hz loop runs on the page, as the server's does. It's simpler, and it pauses with the tab.
  - Debug is on in all three Pages builds.
