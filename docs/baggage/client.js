// Baggage Battle client: input, prediction, interpolation of your partner, and drawing
// the hall. The netcode follows Fire & Water's (see spec.md §7): one input per 60 Hz
// tick, replayed on top of each snapshot until the server acks it; snapshots placed on
// the server's step clock; small corrections eased out. Interacts are predicted too:
// each replay runs them through shared/actions.js against a copy of the world (bays,
// parked trolleys, belt bags, passengers), so taking, loading, leaving and handing over
// show the moment you press, and correct themselves if the server disagrees.
(() => {
  const $ = (id) => document.getElementById(id);
  const { TILE: T } = BBBelt;
  const PROTOCOL = 3;
  const DT = BBSim.DT;
  const STEP_MS = DT * 1000;

  const params = new URLSearchParams(location.search);
  const code = (params.get('room') || '').toUpperCase();
  if (!/^[A-Z0-9]{4,8}$/.test(code)) { location.replace('../#bb'); return; }
  const startMode = self.LOCAL_PLAY || params.get('mode') === 'solo' ? 'solo' : 'coop'; // (no server: solo only)
  $('code').textContent = code;
  $('back').addEventListener('click', () => { location.href = '../#bb'; });
  $('menu').addEventListener('click', () => { location.href = '../#bb'; });
  if (self.LOCAL_PLAY) $('share').hidden = true; // no server (the GitHub Pages build): nothing to share
  $('share').addEventListener('click', async () => {
    const url = `${location.origin}/?room=${code}`;
    try { await navigator.clipboard.writeText(url); flash('Link copied'); } catch { prompt('Room link', url); }
  });
  let letters = false;
  try { letters = localStorage.getItem('bb-letters') === '1'; } catch {}
  const setLetters = (on) => {
    letters = on;
    $('letters').textContent = `Aa Colour letters: ${on ? 'on' : 'off'}`;
    try { localStorage.setItem('bb-letters', on ? '1' : '0'); } catch {}
  };
  setLetters(letters);
  $('letters').addEventListener('click', () => setLetters(!letters));

  // ---- Settings (⚙): camera, colour letters, and in dev mode the debug hearts ----
  const settings = $('settings');
  const setSettings = (open) => { settings.hidden = !open; $('settingsbtn').setAttribute('aria-expanded', String(open)); };
  $('settingsbtn').addEventListener('click', (e) => { e.stopPropagation(); setSettings(settings.hidden); });
  document.addEventListener('pointerdown', (e) => { if (!settings.hidden && !e.target.closest('.settings-wrap')) setSettings(false); });
  settings.addEventListener('click', () => setSettings(false));
  $('camera').addEventListener('click', () => setCam(camMode === 'follow' ? 'fit' : 'follow'));
  $('debughp').addEventListener('click', () => socket.emit('dev-hp'));
  // Debug: a list of every drop; tap one to get it (team drops go to the team).
  $('debuggive').addEventListener('click', () => {
    const list = $('givelist');
    list.innerHTML = '';
    for (const d of BBDrops.LIST) {
      const b = document.createElement('button');
      b.type = 'button';
      b.textContent = `${d.icon} ${d.name} · ${d.scope === 'team' ? 'team' : BBDrops.RARITY_NAME[d.rarity].toLowerCase()} ${d.kind}`;
      b.addEventListener('click', () => socket.emit('dev-give', d.id));
      list.append(b);
    }
    $('give').hidden = false;
  });
  $('giveclose').addEventListener('click', () => { $('give').hidden = true; });

  // ---- Canvas: fills the screen; the 32 × 15-tile hall is scaled to fit and centred,
  // with the wall colour round any spare edge ----
  const canvas = $('game');
  const ctx = canvas.getContext('2d');
  const VW = BBBelt.W * T, VH = BBBelt.H * T;
  // Camera: 'fit' shows the whole hall; 'follow' zooms in 300% and follows your porter.
  const ZOOM = 3;
  let view = 1, scr = { w: VW, h: VH, dpr: 1, ox: 0, oy: 0 };
  let camMode = 'fit', cam = null; // cam: the point the follow camera is centred on (eased)
  try { if (localStorage.getItem('bb-camera') === 'follow') camMode = 'follow'; } catch {}
  function fit() {
    const st = $('stage').getBoundingClientRect();
    view = Math.min(st.width / VW, st.height / VH);
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.style.width = `${st.width}px`; canvas.style.height = `${st.height}px`;
    canvas.width = Math.round(st.width * dpr); canvas.height = Math.round(st.height * dpr);
    scr = { w: st.width, h: st.height, dpr, ox: (st.width - VW * view) / 2, oy: (st.height - VH * view) / 2 };
    staticLayer = null;
  }
  addEventListener('resize', fit);
  // The world-to-screen transform for this frame. Following: centred on `focus`, but
  // never showing past the hall's edges when the zoomed hall is bigger than the screen.
  function cameraTransform(focus) {
    if (camMode !== 'follow' || !focus) { cam = null; return { z: view, tx: scr.ox, ty: scr.oy }; }
    cam = cam ? { x: cam.x + (focus.x - cam.x) * 0.2, y: cam.y + (focus.y - cam.y) * 0.2 } : { ...focus };
    const z = view * ZOOM;
    const axis = (size, world, c) => (world * z <= size ? (size - world * z) / 2 : Math.min(0, Math.max(size - world * z, size / 2 - c * z)));
    return { z, tx: axis(scr.w, VW, cam.x), ty: axis(scr.h, VH, cam.y) };
  }
  const setCam = (m) => {
    camMode = m;
    $('camera').textContent = `🎥 Camera: ${m === 'follow' ? 'follow (300%)' : 'whole hall'}`;
    try { localStorage.setItem('bb-camera', m); } catch {}
  };

  // ---- Banners ----
  let bannerTimer = null;
  function flash(html, ms = 1600) {
    const b = $('banner');
    b.innerHTML = html; b.hidden = false;
    clearTimeout(bannerTimer);
    bannerTimer = setTimeout(() => { b.hidden = true; }, ms);
  }

  // ---- Network ----
  const socket = io('/baggage', { transports: ['websocket', 'polling'], tryAllTransports: true });
  let myRole = null, mode = startMode;
  const layouts = new Map(); // id -> parsed layout
  let lvl = null;
  let snaps = [];  // [{ t: arrival, s }]
  let target = null; // latest snapshot
  socket.on('connect', () => socket.emit('join', { code, mode: startMode, v: PROTOCOL }));
  socket.on('reload', () => {
    $('over').hidden = false; $('overtitle').textContent = 'New version';
    $('overtext').textContent = 'Reload to keep playing.';
    $('newrun').textContent = 'Reload'; $('newrun').onclick = () => location.reload();
  });
  socket.on('error-msg', (m) => flash(m, 4000));
  socket.on('joined', (m) => {
    myRole = m.role; mode = m.mode;
    $('debughp').hidden = !m.dev;
    $('debuggive').hidden = !m.dev;
    addLayout(m.layout);
    if (!myRole) flash('This room is full: watching', 3000);
  });
  function addLayout(def) {
    if (!layouts.has(def.id)) layouts.set(def.id, BBBelt.parse(def));
  }

  let rtt = 80;
  setInterval(() => {
    const t0 = performance.now();
    socket.timeout(2000).emit('p', () => { rtt = rtt * 0.7 + (performance.now() - t0) * 0.3; $('ping').textContent = `${Math.round(rtt)} ms`; });
  }, 2000);

  socket.on('event', (e) => {
    if (e.type === 'shift') { addLayout(e.def); me = null; pending = []; flash(`<b>${e.label}</b>`, 2200); }
    else if (e.type === 'served') { if (e.role !== myRole) flash(`✔ Served! ${e.served}/${e.quota}`, 900); }
    else if (e.type === 'stormoff') flash('😠 A passenger stormed off: −1 ❤', 1800);
    else if (e.type === 'timeup') flash('⏰ Time up: −1 ❤', 2200);
    else if (e.type === 'cleared') flash('<b>Shift cleared!</b>', 2800);
    else if (e.type === 'debug') flash(e.text, 1500);
    else if (e.type === 'drop') { const d = BBDrops.BY_ID[e.id]; if (d && (!e.role || e.role === myRole)) flash(`${d.icon} ${d.name}`, 1200); }
    else if (e.type === 'vote-split') { const d = BBDrops.BY_ID[e.id]; flash(`You voted differently: the coin says ${d ? d.name : 'that one'}`, 2200); }
    else if (e.type === 'active' && e.role !== myRole) { const d = BBDrops.BY_ID[e.id]; if (d && d.scope === 'team') flash(`${d.icon} ${d.name}!`, 1200); }
  });

  socket.on('state', (s) => {
    const now = performance.now();
    snaps.push({ t: now, s });
    while (snaps.length > 2 && snaps[0].t < now - 1000) snaps.shift();
    noteClock(s.st, now);
    target = s;
    lvl = layouts.get(s.layout) || lvl;
    if (myRole && s.porters[myRole] && s.phase === 'playing') reconcile(s);
    updateHud(s);
  });

  // ---- Server clock (as Fire & Water): least-delayed snapshot over 3 s, eased ----
  let clockSamples = [], clockOff = null;
  function noteClock(st, t) {
    if (!Number.isFinite(st)) return;
    const off = t - st * STEP_MS;
    clockSamples.push([t, off]);
    while (clockSamples[0][0] < t - 3000) clockSamples.shift();
    let best = off;
    for (const c of clockSamples) best = Math.min(best, c[1]);
    clockOff = clockOff === null ? best : clockOff + (best - clockOff) * 0.1;
  }
  const INTERP_MS = 100;
  function snapPair(now) {
    const last = snaps[snaps.length - 1].s;
    const ms = now - clockOff - INTERP_MS;
    if (clockOff === null || !Number.isFinite(ms)) return { a: last, b: last, k: 0 };
    if (ms >= last.st * STEP_MS) return { a: last, b: last, k: 0 };
    for (let i = snaps.length - 1; i > 0; i--) {
      const a = snaps[i - 1].s, b = snaps[i].s;
      const ta = a.st * STEP_MS, tb = b.st * STEP_MS;
      if (ms < ta) continue;
      if (a.layout !== b.layout) return { a: b, b, k: 0 };
      return { a, b, k: Math.min(1, (ms - ta) / (tb - ta || 1)) };
    }
    return { a: snaps[0].s, b: snaps[0].s, k: 0 };
  }
  // World time (s) to draw the belt and timers at: the server's, plus about the time an
  // input takes to reach it, so a bag in front of you is where the server will see it.
  function worldTime(now) {
    if (!target) return 0;
    if (!target.started || target.phase !== 'playing' || clockOff === null) return target.wt;
    const estSt = (now - clockOff) / STEP_MS;
    return target.wt + Math.max(0, estSt - target.st) * DT + Math.min(rtt, 300) / 2000;
  }

  // ---- Input ----
  const keyDirs = [];
  const KEYS = { ArrowUp: 1, KeyW: 1, ArrowDown: 2, KeyS: 2, ArrowLeft: 3, KeyA: 3, ArrowRight: 4, KeyD: 4 };
  let padDir = 0, actQueued = false, keyHeld = false, padHeld = false; // held: hold to drop a bag
  addEventListener('keydown', (e) => {
    const d = KEYS[e.code];
    if (d) { e.preventDefault(); if (!e.repeat) { const i = keyDirs.indexOf(d); if (i >= 0) keyDirs.splice(i, 1); keyDirs.push(d); } }
    if (e.code === 'Space' || e.code === 'Enter') { e.preventDefault(); if (!e.repeat) { actQueued = true; keyHeld = true; } }
  });
  addEventListener('keyup', (e) => {
    if (e.code === 'Space' || e.code === 'Enter') keyHeld = false; const d = KEYS[e.code]; if (d) { const i = keyDirs.indexOf(d); if (i >= 0) keyDirs.splice(i, 1); } });
  addEventListener('blur', () => { keyDirs.length = 0; padDir = 0; keyHeld = padHeld = false; });
  const currentDir = () => keyDirs[keyDirs.length - 1] || padDir || 0;

  // The pad: touch anywhere on it; the direction is the strongest axis from its centre.
  const pad = $('pad');
  function padFrom(e) {
    const r = pad.getBoundingClientRect();
    const dx = e.clientX - (r.left + r.width / 2), dy = e.clientY - (r.top + r.height / 2);
    if (Math.hypot(dx, dy) < r.width * 0.12) return 0;
    return Math.abs(dx) > Math.abs(dy) ? (dx < 0 ? 3 : 4) : (dy < 0 ? 1 : 2);
  }
  const showPad = () => { for (const s of pad.children) s.classList.toggle('on', Number(s.dataset.d) === padDir); };
  pad.addEventListener('pointerdown', (e) => { pad.setPointerCapture(e.pointerId); padDir = padFrom(e); showPad(); });
  pad.addEventListener('pointermove', (e) => { if (pad.hasPointerCapture(e.pointerId)) { padDir = padFrom(e); showPad(); } });
  for (const t of ['pointerup', 'pointercancel', 'lostpointercapture']) pad.addEventListener(t, () => { padDir = 0; showPad(); });
  const act = $('act');
  act.addEventListener('pointerdown', (e) => { e.preventDefault(); act.setPointerCapture(e.pointerId); actQueued = true; padHeld = true; act.classList.add('on'); navigator.vibrate?.(8); });
  for (const t of ['pointerup', 'pointercancel', 'lostpointercapture']) act.addEventListener(t, () => { padHeld = false; act.classList.remove('on'); });
  document.addEventListener('contextmenu', (e) => e.preventDefault());
  // A hidden tab stops ticking: tell the server to stop us rather than wait.
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden || !myRole) return;
    keyDirs.length = 0; padDir = 0;
    socket.emit('i', { s: ++seq, d: 0, a: false });
    pending = [];
  });

  // ---- Prediction ----
  let seq = 0, pending = [], me = null;
  let errX = 0, errY = 0;
  const playing = () => target && target.phase === 'playing';
  let localWorld = null;

  function reconcile(s) {
    if (!lvl) return;
    const before = me && { x: me.x, y: me.y };
    ({ world: localWorld, me } = BBActions.fromSnapshot(s, lvl, myRole));
    pending = pending.filter((p) => p.s > s.porters[myRole].ack);
    for (const p of pending) BBActions.apply(localWorld, me, p);
    if (before) {
      const dx = before.x - me.x + errX, dy = before.y - me.y + errY;
      if (Math.hypot(dx, dy) < 2 * T) { errX = dx; errY = dy; } else { errX = errY = 0; }
    }
  }

  setInterval(() => {
    if (!myRole) return;
    const inp = { s: ++seq, d: currentDir(), a: actQueued, h: keyHeld || padHeld, wt: worldTime(performance.now()) };
    actQueued = false;
    socket.emit('i', { s: inp.s, d: inp.d, a: inp.a, h: inp.h });
    if (!playing()) return;
    pending.push(inp);
    if (pending.length > 120) pending.shift();
    if (me && localWorld) feedback(BBActions.apply(localWorld, me, inp));
  }, 1000 / 60);

  // Your own interacts get their buzz and message straight away, from the prediction.
  function feedback(ev) {
    if (!ev) return;
    if (ev.type === 'served') { navigator.vibrate?.(20); flash(`✔ Served! ${localWorld.served}/${target.quota}`, 900); }
    else if (ev.type === 'refused') flash('✖ Not what they want', 1100);
    else if (ev.type === 'cant-leave') flash('No room to leave the trolley here', 1000);
    else if (ev.type === 'dropbag') { flash('Bag dropped off', 700); navigator.vibrate?.(25); }
    else if (ev.type === 'active') { const d = BBDrops.BY_ID[ev.id]; flash(`${d.icon} ${d.name}`, 700); navigator.vibrate?.(15); }
    else navigator.vibrate?.(10);
  }

  // ---- HUD ----
  function updateHud(s) {
    $('label').textContent = `${s.label} · ${s.stage + 1}/${s.stages}`;
    $('hearts').textContent = s.maxHearts > 10 ? `❤ ${s.hearts}` : '❤'.repeat(Math.max(0, s.hearts)) + '♡'.repeat(Math.max(0, s.maxHearts - s.hearts));
    $('served').textContent = `🧳 ${s.served}/${s.quota}`;
    renderDrops(s);
    renderItems(s);
    const over = s.phase === 'over';
    $('over').hidden = !over;
    if (over) {
      $('overtitle').textContent = s.result === 'victory' ? '🏆 Run complete!' : '💼 Run over';
      $('overtext').textContent = s.result === 'victory' ? 'Every passenger went home with their bags.' : `You made it to ${s.label}.`;
      $('newrun').textContent = 'New run';
      $('newrun').onclick = () => socket.emit('newrun');
    }
  }
  // ---- Drop screen ----
  let dropsKey = null;
  function card(id, opts) {
    const d = BBDrops.BY_ID[id];
    const b = document.createElement('button');
    b.type = 'button'; b.className = 'card';
    b.innerHTML = `<div class="top"><span class="icon"></span><span class="nm"></span></div><div class="rar ${d.rarity}"></div><div class="desc"></div>`;
    b.querySelector('.icon').textContent = d.icon;
    b.querySelector('.nm').textContent = d.name;
    b.querySelector('.rar').textContent = `${d.scope === 'team' ? 'Team · ' : ''}${BBDrops.RARITY_NAME[d.rarity]} · ${d.kind}${d.repeat ? ' · stacks' : ''}`;
    b.querySelector('.desc').textContent = d.desc;
    if (opts.cls) b.classList.add(opts.cls);
    b.disabled = !!opts.disabled;
    b.addEventListener('click', opts.onClick);
    return b;
  }
  function renderDrops(s) {
    const dr = s.phase === 'drops' && s.drops;
    $('drops').hidden = !dr;
    if (!dr || !myRole) { dropsKey = null; return; }
    const key = JSON.stringify(dr);
    if (key === dropsKey) return;
    dropsKey = key;
    $('dropstitle').textContent = dr.boss ? 'Boss beaten! Pick your rewards' : 'Shift cleared! Pick a drop';
    $('dropshint').textContent = dr.boss ? 'Rare drops for everyone, and one for the team.'
      : `You finished with ${Math.round(dr.chance * 100)}% of the clock left: that's the chance of an uncommon offer.`;
    const mine = dr.picked[myRole];
    const pl = $('dropspersonal'); pl.innerHTML = '';
    for (const id of dr.personal[myRole] || []) {
      pl.append(card(id, { cls: mine === id ? 'picked' : null, disabled: !!mine, onClick: () => socket.emit('pick', { kind: 'personal', id }) }));
    }
    const tl = $('dropsteam'); tl.innerHTML = '';
    $('dropsteamtitle').hidden = !dr.team;
    $('dropsteamtitle').textContent = s.mode === 'solo' ? 'Team drop' : 'Team drop (you both vote; a split vote is a coin toss)';
    for (const id of dr.team || []) {
      const mineVote = dr.votes[myRole] === id;
      tl.append(card(id, { cls: dr.teamPick === id ? 'picked' : mineVote ? 'voted' : null, disabled: !!dr.votes[myRole] || !!dr.teamPick, onClick: () => socket.emit('pick', { kind: 'team', id }) }));
    }
    const waiting = (mine && (!dr.team || dr.votes[myRole])) ? 'Waiting for your partner…' : '';
    $('dropswait').textContent = waiting;
  }

  // ---- Items bar: your drops (and the team's); tap an active to equip it ----
  let itemsKey = null;
  const myActives = (s) => {
    const it = s.items; if (!it || !myRole) return [];
    return [...(it.personal[myRole] || []), ...it.team].filter((i) => BBDrops.BY_ID[i.id].kind === 'active');
  };
  function renderItems(s) {
    const it = s.items;
    if (!it || !myRole) return;
    const wt = Math.floor(worldTime(performance.now()));
    const key = JSON.stringify([it, wt]);
    if (key === itemsKey) return;
    itemsKey = key;
    const bar = $('items'); bar.innerHTML = '';
    const counts = new Map();
    const list = [...(it.personal[myRole] || []), ...it.team];
    for (const i of list) {
      const d = BBDrops.BY_ID[i.id];
      if (d.kind !== 'active' && d.repeat) { if (counts.has(i.id)) { counts.get(i.id).n++; counts.get(i.id).el.lastChild.textContent = `×${counts.get(i.id).n}`; continue; } }
      const c = document.createElement('span');
      c.className = 'chip';
      c.title = `${d.name}: ${d.desc}`;
      c.textContent = d.icon;
      const sub = document.createElement('small'); c.append(sub);
      if (d.kind === 'active') {
        c.classList.add('active');
        if (it.equip[myRole] === i.uid) c.classList.add('on');
        const left = i.coolUntil - worldTime(performance.now());
        if (!i.ready) { c.classList.add('spent'); sub.textContent = '✓'; } else if (left > 0) { c.classList.add('spent'); sub.textContent = Math.ceil(left); }
        c.addEventListener('pointerdown', (e) => { e.stopPropagation(); socket.emit('equip', i.uid); });
      }
      if (d.repeat && d.kind !== 'active') counts.set(i.id, { n: 1, el: c });
      bar.append(c);
    }
  }
  // Z / C: equip the previous / next active.
  addEventListener('keydown', (e) => {
    if (e.repeat || !target || (e.code !== 'KeyZ' && e.code !== 'KeyC')) return;
    const list = myActives(target);
    if (!list.length) return;
    const i = Math.max(0, list.findIndex((x) => x.uid === target.items.equip[myRole]));
    socket.emit('equip', list[(i + (e.code === 'KeyC' ? 1 : list.length - 1)) % list.length].uid);
  });

  const fmt = (sec) => { sec = Math.max(0, Math.ceil(sec)); return `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, '0')}`; };

  // ---- Drawing ----
  const PORTER_COLORS = { p1: '#ff8a3d', p2: '#33c3b0' };
  const WALL = '#3a4656';
  let staticLayer = null, staticFor = null, staticK = 0;

  // The hall's tiles, drawn once per layout (and camera zoom) at screen resolution.
  function renderStatic(k) {
    const c = document.createElement('canvas');
    c.width = Math.ceil(VW * k); c.height = Math.ceil(VH * k);
    const g = c.getContext('2d');
    g.setTransform(k, 0, 0, k, 0, 0);
    for (let ty = 0; ty < BBBelt.H; ty++) for (let tx = 0; tx < BBBelt.W; tx++) {
      const ch = lvl.at(tx, ty), x = tx * T, y = ty * T;
      if (ch === '#') { g.fillStyle = WALL; g.fillRect(x, y, T, T); continue; }
      if (ch === '_') { g.fillStyle = '#4b3b55'; g.fillRect(x, y, T, T); continue; }
      g.fillStyle = (tx + ty) % 2 ? '#c9c4b8' : '#d3cec2'; // floor tiles
      g.fillRect(x, y, T, T);
      if (ch === 'B') { g.strokeStyle = '#e0b000'; g.lineWidth = 3; g.setLineDash([6, 4]); g.strokeRect(x + 3, y + 3, T - 6, T - 6); g.setLineDash([]); }
      if (ch === 'C') {
        g.fillStyle = '#5d6b7c'; g.fillRect(x + 2, y + 2, T - 4, T - 4);
        g.fillStyle = '#222'; g.fillRect(x + 8, y + T - 12, T - 16, 10);
      }
    }
    // the belt bed
    for (const p of lvl.path) {
      g.fillStyle = '#30353d'; g.fillRect(p.tx * T, p.ty * T, T, T);
      g.fillStyle = '#596270';
      const n = (dx, dy) => lvl.index.has(`${p.tx + dx},${p.ty + dy}`);
      if (!n(0, -1)) g.fillRect(p.tx * T, p.ty * T, T, 3);
      if (!n(0, 1)) g.fillRect(p.tx * T, p.ty * T + T - 3, T, 3);
      if (!n(-1, 0)) g.fillRect(p.tx * T, p.ty * T, 3, T);
      if (!n(1, 0)) g.fillRect(p.tx * T + T - 3, p.ty * T, 3, T);
    }
    return c;
  }

  // Moving chevrons show which way the belt runs.
  function drawBeltMotion(wt, speed) {
    ctx.strokeStyle = 'rgba(255,255,255,0.10)'; ctx.lineWidth = 2;
    const shift = BBBelt.mod(wt * speed * T, T);
    for (let i = 0; i < lvl.path.length; i++) {
      const a = lvl.path[i], b = lvl.path[(i + 1) % lvl.path.length];
      const dx = Math.sign(b.x - a.x), dy = Math.sign(b.y - a.y);
      const cx = a.x + dx * (shift - T / 2), cy = a.y + dy * (shift - T / 2);
      ctx.beginPath();
      ctx.moveTo(cx - dx * 5 - dy * 9, cy - dy * 5 - dx * 9);
      ctx.lineTo(cx + dx * 3, cy + dy * 3);
      ctx.lineTo(cx - dx * 5 + dy * 9, cy - dy * 5 + dx * 9);
      ctx.stroke();
    }
  }
  function drawBridges() {
    for (const p of lvl.path) {
      if (!p.bridge) continue;
      const x = p.tx * T, y = p.ty * T;
      ctx.fillStyle = 'rgba(205, 170, 110, 0.85)'; ctx.fillRect(x, y, T, T);
      ctx.fillStyle = 'rgba(120, 85, 40, 0.6)';
      for (let k = 6; k < T; k += 10) ctx.fillRect(x, y + k, T, 2);
    }
  }

  // A bag's look in a square of side n at (x, y) (top-left).
  function drawLook(key, x, y, n, opts = {}) {
    const l = BBLooks.parse(key), C = BBLooks.COLORS;
    ctx.save();
    ctx.beginPath(); ctx.roundRect ? ctx.roundRect(x, y, n, n, n * 0.18) : ctx.rect(x, y, n, n); ctx.clip();
    if (!l.p) { ctx.fillStyle = C[l.c]; ctx.fillRect(x, y, n, n); }
    else {
      ctx.fillStyle = C[l.c2]; ctx.fillRect(x, y, n, n);
      ctx.fillStyle = C[l.c]; ctx.strokeStyle = C[l.c];
      if (l.p === 'stripes') { ctx.lineWidth = n * 0.14; for (let k = -n; k < 2 * n; k += n * 0.33) { ctx.beginPath(); ctx.moveTo(x + k, y); ctx.lineTo(x + k + n, y + n); ctx.stroke(); } }
      else if (l.p === 'checks') { const q = n / 3; for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) if ((i + j) % 2 === 0) ctx.fillRect(x + i * q, y + j * q, q, q); }
      else if (l.p === 'cross') { ctx.lineWidth = n * 0.16; ctx.beginPath(); ctx.moveTo(x + n * 0.2, y + n * 0.2); ctx.lineTo(x + n * 0.8, y + n * 0.8); ctx.moveTo(x + n * 0.8, y + n * 0.2); ctx.lineTo(x + n * 0.2, y + n * 0.8); ctx.stroke(); }
    }
    ctx.restore();
    ctx.strokeStyle = opts.outline || 'rgba(0,0,0,0.55)'; ctx.lineWidth = 1.5;
    ctx.strokeRect(x + 0.5, y + 0.5, n - 1, n - 1);
    if (letters && n >= 14) {
      const txt = l.p ? `${BBLooks.LETTER[l.c]}${l.p === 'cross' ? '×' : l.p === 'stripes' ? '/' : '#'}${BBLooks.LETTER[l.c2]}` : BBLooks.LETTER[l.c];
      ctx.font = `bold ${Math.round(n * (l.p ? 0.32 : 0.5))}px system-ui`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(0,0,0,0.75)'; ctx.strokeText(txt, x + n / 2, y + n / 2 + 1);
      ctx.fillStyle = '#fff'; ctx.fillText(txt, x + n / 2, y + n / 2 + 1);
    }
  }
  function drawBag(key, cx, cy, n) {
    drawLook(key, cx - n / 2, cy - n / 2, n);
    ctx.fillStyle = 'rgba(0,0,0,0.6)'; ctx.fillRect(cx - n * 0.18, cy - n / 2 - 4, n * 0.36, 4); // handle
  }

  // A trolley (frame and wheels) centred at (cx, cy), its bags stacked on it.
  function drawTrolley(cx, cy, bags, size = 0.78 * T) {
    const h = size / 2;
    ctx.fillStyle = '#1f2329';
    for (const [ox, oy] of [[-h + 3, -h + 3], [h - 3, -h + 3], [-h + 3, h - 3], [h - 3, h - 3]]) { ctx.beginPath(); ctx.arc(cx + ox, cy + oy, 3.2, 0, 7); ctx.fill(); }
    ctx.strokeStyle = '#aab4c0'; ctx.lineWidth = 3; ctx.strokeRect(cx - h + 2, cy - h + 2, size - 4, size - 4);
    const n = bags.length, s = n <= 1 ? size * 0.62 : size * 0.44;
    bags.forEach((b, i) => {
      const off = n <= 1 ? [0, 0] : n === 2 ? [[-0.22, 0], [0.22, 0]][i] : [[-0.22, -0.2], [0.22, -0.2], [0, 0.2]][i];
      drawLook(b, cx + off[0] * size - s / 2, cy + off[1] * size - s / 2, s);
    });
  }

  function drawPorter(role, p, alpha = 1) {
    const [fx, fy] = BBSim.DIRS[p.face] || [0, 1];
    const n = p.trolleys.length;
    ctx.globalAlpha = alpha;
    let bx = p.x, by = p.y;
    if (n === 1) {
      drawTrolley(p.x + fx * 0.18 * T, p.y + fy * 0.18 * T, p.trolleys[0].bags, 0.6 * T);
      bx = p.x - fx * 0.27 * T; by = p.y - fy * 0.27 * T;
    } else if (n === 2) {
      const px = fy !== 0 ? 1 : 0, py = fx !== 0 ? 1 : 0;
      for (const [i, sgn] of [[0, -1], [1, 1]]) drawTrolley(p.x + fx * 0.18 * T + sgn * px * 0.45 * T, p.y + fy * 0.18 * T + sgn * py * 0.45 * T, p.trolleys[i].bags, 0.6 * T);
      bx = p.x - fx * 0.27 * T; by = p.y - fy * 0.27 * T;
    }
    ctx.fillStyle = PORTER_COLORS[role] || '#ccc';
    ctx.beginPath(); ctx.arc(bx, by, 0.24 * T, 0, 7); ctx.fill();
    ctx.strokeStyle = role === myRole ? '#fff' : 'rgba(0,0,0,0.5)'; ctx.lineWidth = 2.5; ctx.stroke();
    ctx.fillStyle = '#1b1b1b'; // cap peak shows which way they face
    ctx.beginPath(); ctx.arc(bx + fx * 0.14 * T, by + fy * 0.14 * T, 0.08 * T, 0, 7); ctx.fill();
    ctx.globalAlpha = 1;
  }

  function drawPerson(cx, cy, hue, r) {
    ctx.fillStyle = `hsl(${hue} 45% 45%)`; ctx.beginPath(); ctx.arc(cx, cy + r * 0.9, r * 1.05, Math.PI, 0); ctx.fill();
    ctx.fillStyle = `hsl(${(hue + 30) % 360} 35% 75%)`; ctx.beginPath(); ctx.arc(cx, cy, r * 0.62, 0, 7); ctx.fill();
  }

  // The front passenger: patience ring and thought bubble (with ticks for bags on your trolley).
  function drawLane(l, wt, mine) {
    const cx = (l.tx + 0.5) * T, cy = (l.ty + 0.5) * T;
    l.queue.forEach((hue, i) => drawPerson(cx, (l.ty + 1.5 + i * 0.95) * T, hue, 0.3 * T));
    if (!l.front) return;
    const f = l.front;
    drawPerson(cx, cy, f.hue, 0.4 * T);
    const left = Math.max(0, Math.min(1, (f.deadline - wt) / f.patience));
    ctx.lineWidth = 4; ctx.strokeStyle = left > 0.5 ? '#30a46c' : left > 0.25 ? '#f5a524' : '#e5484d';
    ctx.beginPath(); ctx.arc(cx, cy, 0.42 * T, -Math.PI / 2, -Math.PI / 2 + left * 2 * Math.PI); ctx.stroke();
    drawBubble(f, cx, cy - 0.55 * T - 8, mine, { maxX: VW });
  }

  // Bubbles for passengers the follow camera can't see, at the edge of the screen (the
  // bottom, as they're below you) where the line from the screen's centre to that
  // passenger crosses it, so the bubble sits on a straight line to who wants it; its tail
  // points at them. Drawn in screen pixels.
  function drawOffscreenBubbles(world, wt, mine, camT) {
    ctx.setTransform(scr.dpr, 0, 0, scr.dpr, 0, 0);
    const W = scr.w, H = scr.h, m = 8, C = { x: W / 2, y: H / 2 };
    for (const l of world.lanes) {
      const f = l.front;
      if (!f) continue;
      const px = camT.tx + (l.tx + 0.5) * T * camT.z, py = camT.ty + (l.ty + 0.5) * T * camT.z;
      if (px >= 0 && px <= W && py >= 0 && py <= H) continue; // on screen: its own bubble shows
      const { w: bw, h: bh } = bubbleSize(f);
      const dx = px - C.x, dy = py - C.y;
      const ts = [];
      if (dy > 0) ts.push((H - m - bh / 2 - C.y) / dy);
      if (dy < 0) ts.push((m + bh / 2 - C.y) / dy);
      if (dx > 0) ts.push((W - m - bw / 2 - C.x) / dx);
      if (dx < 0) ts.push((m + bw / 2 - C.x) / dx);
      const t = Math.min(...ts.filter((x) => x > 0));
      if (!Number.isFinite(t)) continue;
      const ax = C.x + dx * t, ay = C.y + dy * t;
      const left = Math.max(0, Math.min(1, (f.deadline - wt) / f.patience));
      drawBubble(f, ax, ay + bh / 2, mine, { maxX: W, tail: { x: px, y: py }, left });
    }
    ctx.setTransform(camT.z * scr.dpr, 0, 0, camT.z * scr.dpr, camT.tx * scr.dpr, camT.ty * scr.dpr);
  }

  const BUBBLE = { n: 20, gap: 6 };
  const bubbleSize = (f) => ({ w: f.wants.length * (22 + BUBBLE.n) + BUBBLE.gap * 2, h: BUBBLE.n + 14 });
  // A thought bubble whose bottom is at `bottom`, centred on cx (kept within 0..maxX).
  // opts.tail: { x, y } to point the tail at (off-screen bubbles), else the little dots.
  // opts.left: patience left (0..1), drawn as a bar along the bottom.
  function drawBubble(f, cx, bottom, mine, opts = {}) {
    const have = new Map();
    if (mine) for (const k of mine) have.set(k, (have.get(k) || 0) + 1);
    const n = BUBBLE.n, gap = BUBBLE.gap, entryW = 22 + n;
    const { w: bw, h: bh } = bubbleSize(f);
    const bx = Math.min(opts.maxX - bw - 4, Math.max(4, cx - bw / 2)), by = bottom - bh;
    ctx.fillStyle = 'rgba(255,255,255,0.95)';
    ctx.beginPath(); ctx.roundRect ? ctx.roundRect(bx, by, bw, bh, 10) : ctx.rect(bx, by, bw, bh); ctx.fill();
    if (opts.tail) {
      const ang = Math.atan2(opts.tail.y - (by + bh / 2), opts.tail.x - (bx + bw / 2));
      const ex = bx + bw / 2 + Math.cos(ang) * (bw / 2 + 4), ey = by + bh / 2 + Math.sin(ang) * (bh / 2 + 4);
      ctx.beginPath(); ctx.arc(ex, ey, 4, 0, 7); ctx.arc(ex + Math.cos(ang) * 9, ey + Math.sin(ang) * 9, 2.5, 0, 7); ctx.fill();
    } else {
      ctx.beginPath(); ctx.arc(cx - 4, by + bh + 4, 4, 0, 7); ctx.arc(cx - 8, by + bh + 11, 2.5, 0, 7); ctx.fill();
    }
    if (opts.left !== undefined) {
      ctx.fillStyle = opts.left > 0.5 ? '#30a46c' : opts.left > 0.25 ? '#f5a524' : '#e5484d';
      ctx.fillRect(bx + 6, by + bh - 4, (bw - 12) * opts.left, 3);
    }
    f.wants.forEach((w, i) => {
      const x = bx + gap + i * entryW, y = by + 7;
      const got = Math.min(w.n, have.get(w.key) || 0);
      if (got) have.set(w.key, (have.get(w.key) || 0) - got);
      ctx.globalAlpha = got >= w.n ? 0.35 : 1;
      ctx.fillStyle = '#111'; ctx.font = 'bold 16px system-ui'; ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
      ctx.fillText(String(w.n), x, y + n / 2 + 1);
      drawLook(w.key, x + 14, y, n);
      if (got >= w.n) { ctx.globalAlpha = 1; ctx.strokeStyle = '#30a46c'; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(x + 15, y + 10); ctx.lineTo(x + 22, y + 17); ctx.lineTo(x + 33, y + 3); ctx.stroke(); }
      ctx.globalAlpha = 1;
    });
  }

  function drawBays(bays, wt, delay) {
    for (const b of bays) {
      const c = BBSim.bayCentre(b);
      if (b.has) { drawTrolley(c.x, c.y, []); continue; }
      const k = b.refillAt ? 1 - Math.max(0, Math.min(1, (b.refillAt - wt) / delay)) : 0;
      ctx.strokeStyle = 'rgba(0,0,0,0.2)'; ctx.lineWidth = 4; ctx.beginPath(); ctx.arc(c.x, c.y, 0.3 * T, 0, 7); ctx.stroke();
      ctx.strokeStyle = '#e0b000'; ctx.beginPath(); ctx.arc(c.x, c.y, 0.3 * T, -Math.PI / 2, -Math.PI / 2 + k * 2 * Math.PI); ctx.stroke();
    }
  }

  const ACT_LABEL = { take: 'Take', handover: 'Hand over', hook: 'Hook on', load: 'Load', putback: 'Put back', leave: 'Leave' };

  function frame(now) {
    requestAnimationFrame(frame);
    if (!lvl || !target) return;
    const s = target;
    // where everyone is drawn: you where you predict, others ~100 ms back
    errX *= 0.85; errY *= 0.85;
    const { a, b, k } = snapPair(now);
    const drawn = {};
    for (const r of Object.keys(s.porters)) {
      if (r === myRole && predicting()) { drawn[r] = { ...me, x: me.x + errX, y: me.y + errY }; continue; }
      const pa = a.porters[r] || s.porters[r], pb = b.porters[r] || s.porters[r];
      drawn[r] = { ...pb, x: pa.x + (pb.x - pa.x) * k, y: pa.y + (pb.y - pa.y) * k };
    }
    const camT = cameraTransform(drawn[myRole]);
    const kRes = Math.min(camT.z * scr.dpr, 3); // static layer resolution (capped)
    if (!staticLayer || staticFor !== lvl.id || Math.abs(staticK - kRes) > 0.01) { staticLayer = renderStatic(kRes); staticFor = lvl.id; staticK = kRes; }
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = WALL; ctx.fillRect(0, 0, canvas.width, canvas.height); // round the hall
    ctx.setTransform(camT.z * scr.dpr, 0, 0, camT.z * scr.dpr, camT.tx * scr.dpr, camT.ty * scr.dpr);
    ctx.drawImage(staticLayer, 0, 0, VW, VH);
    const wt = worldTime(now);
    drawBeltMotion(wt - (s.pauses || []).reduce((a, [x, y]) => a + Math.max(0, Math.min(y, wt) - x), 0), s.speed);
    const world = predicting() ? localWorld : s; // what you predict, or the server's when watching
    const bagsNow = world.bags.map((b) => ({ id: b.id, key: b.key, ...BBBelt.bagAt(lvl, b, wt, s.speed, s.pauses) }));
    // Eagle Eye: bags a front passenger is waiting for glow
    const eagle = s.items && myRole && (s.items.personal[myRole] || []).some((i) => i.id === 'eagle');
    const wanted = eagle ? new Set(world.lanes.flatMap((l) => (l.front ? l.front.wants.map((w) => w.key) : []))) : null;
    for (const b of bagsNow) {
      if (wanted && wanted.has(b.key)) { ctx.fillStyle = `rgba(255, 230, 90, ${0.35 + 0.2 * Math.sin(now / 150)})`; ctx.beginPath(); ctx.arc(b.x, b.y, 0.5 * T, 0, 7); ctx.fill(); }
      drawBag(b.key, b.x, b.y, 0.6 * T);
    }
    drawBridges();
    for (const b of bagsNow) if (b.bridge) { ctx.globalAlpha = 0.35; drawBag(b.key, b.x, b.y, 0.6 * T); ctx.globalAlpha = 1; }
    drawBays(world.bays, wt, s.delay);
    for (const t of world.parked) drawTrolley(t.x, t.y, t.bags);
    // my bags, for the bubbles' ticks
    const mine = predicting() ? me.trolleys.flatMap((t) => t.bags) : (s.porters[myRole] ? s.porters[myRole].trolleys.flatMap((t) => t.bags) : []);
    for (const l of world.lanes) drawLane(l, wt, mine);
    for (const r of Object.keys(drawn)) drawPorter(r, drawn[r], !s.present || s.present.includes(r) ? 1 : 0.35);
    // holding interact: a ring fills over 2 s, then the top bag drops off
    if (predicting() && me.holdT > 0) {
      const p = drawn[myRole];
      ctx.strokeStyle = 'rgba(0,0,0,0.35)'; ctx.lineWidth = 5; ctx.beginPath(); ctx.arc(p.x, p.y, 0.62 * T, 0, 7); ctx.stroke();
      ctx.strokeStyle = '#f5c518'; ctx.beginPath(); ctx.arc(p.x, p.y, 0.62 * T, -Math.PI / 2, -Math.PI / 2 + (me.holdT / BBActions.HOLD_DROP) * 2 * Math.PI); ctx.stroke();
    }
    // following: passengers off screen still show their bubbles, at the screen's edge
    if (camT.z > view + 1e-6) drawOffscreenBubbles(world, wt, mine, camT);
    // HUD clock, interact hint, waiting messages
    $('clock').textContent = `⏱ ${fmt(s.clock - wt)}`;
    if (predicting()) {
      const t = BBSim.interactTarget(localWorld, me, { solo: mode === 'solo', bags: bagsNow, fronts: BBActions.fronts(localWorld) });
      const act = !t && !me.trolleys.length && localWorld.active;
      const ready = act && BBActions.ready({ wt }, localWorld.active);
      $('actlabel').textContent = t ? ACT_LABEL[t.kind] : act ? `${BBDrops.BY_ID[act.id].icon} ${BBDrops.BY_ID[act.id].name}` : '✋';
      $('act').classList.toggle('idle', !t && !ready);
    }
    let msg = null;
    if (s.mode === 'coop' && s.present && s.present.length < 2 && s.phase === 'playing') msg = `Waiting for your partner: share code <b>${code}</b>`;
    else if (!s.started && s.phase === 'playing') msg = 'Move to start the shift';
    if (msg) {
      ctx.setTransform(view * scr.dpr, 0, 0, view * scr.dpr, scr.ox * scr.dpr, scr.oy * scr.dpr); // on screen, not in the hall
      ctx.fillStyle = 'rgba(10,14,20,0.75)'; ctx.fillRect(VW / 2 - 260, 2.4 * T, 520, 44);
      ctx.fillStyle = '#fff'; ctx.font = '20px system-ui'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText(msg.replace(/<[^>]+>/g, ''), VW / 2, 2.4 * T + 22);
    }
  }
  const predicting = () => me && localWorld && playing() && myRole;

  fit();
  setCam(camMode);
  requestAnimationFrame(frame);
})();
