// Rummy Club client. The server holds the game; on your turn you arrange chips on a local
// copy of the board and your hand (tap chips to select them, tap a meld to put them there,
// or "+ New meld"), and End turn sends the arrangement for the server to check and score.
(() => {
  const $ = (id) => document.getElementById(id);
  const { POWER_BY_ID, BOSS_BY_ID, ENH_BY_ID, ACTION_BY_ID, SERVICES, BLINDS, TARGETS } = RCCatalogue;
  const PROTOCOL = 3;

  const params = new URLSearchParams(location.search);
  const code = (params.get('room') || '').toUpperCase();
  if (!/^[A-Z0-9]{4,8}$/.test(code)) { location.replace('/#rc'); return; }
  const startMode = params.get('mode') === 'solo' ? 'solo' : 'coop';
  $('code').textContent = code;
  for (const id of ['back', 'menu']) $(id).addEventListener('click', () => { location.href = '/#rc'; });
  $('share').addEventListener('click', async () => {
    const url = `${location.origin}/?room=${code}`;
    try { await navigator.clipboard.writeText(url); flash('Link copied'); } catch { prompt('Room link', url); }
  });

  let flashTimer = null;
  function flash(html, ms = 1500) {
    const f = $('flash'); f.innerHTML = html; f.hidden = false;
    clearTimeout(flashTimer); flashTimer = setTimeout(() => { f.hidden = true; }, ms);
  }
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

  // ---- Settings ----
  const settings = $('settings');
  const setSettings = (open) => { settings.hidden = !open; };
  $('settingsbtn').addEventListener('click', (e) => { e.stopPropagation(); setSettings(settings.hidden); });
  document.addEventListener('pointerdown', (e) => { if (!settings.hidden && !e.target.closest('.settings-wrap')) setSettings(false); });
  settings.addEventListener('click', () => setSettings(false));
  let sortBy = 'colour';
  try { sortBy = localStorage.getItem('rc-sort') || 'colour'; } catch {}
  const showSort = () => { $('sortbtn').textContent = `Sort hand: by ${sortBy}`; };
  showSort();
  $('sortbtn').addEventListener('click', () => setSort(sortBy === 'colour' ? 'number' : 'colour'));

  // A list picker (debug power chips).
  function pickFrom(title, items, onPick) {
    $('pickertitle').textContent = title;
    const list = $('pickerlist'); list.innerHTML = '';
    for (const it of items) {
      const b = document.createElement('button'); b.type = 'button'; b.textContent = it.label;
      b.addEventListener('click', () => { onPick(it.value); $('picker').hidden = true; });
      list.append(b);
    }
    $('picker').hidden = false;
  }
  $('pickerclose').addEventListener('click', () => { $('picker').hidden = true; $('pickerlist').classList.remove('chips'); });
  // A picker of chips (Tutor, Scout); onPick null: just to look (the bag).
  function pickChip(title, list, onPick, mustPick = false) {
    $('pickerclose').hidden = mustPick;
    $('pickertitle').textContent = title;
    const box = $('pickerlist'); box.innerHTML = ''; box.classList.add('chips');
    for (const ch of list) box.append(chipEl(ch, { onClick: onPick ? () => { $('picker').hidden = true; box.classList.remove('chips'); onPick(ch.id); } : null }));
    if (!list.length) box.textContent = 'Empty.';
    $('picker').hidden = false;
  }

  // ---- Network ----
  const socket = io('/rummy', { transports: ['websocket', 'polling'], tryAllTransports: true });
  let me = null, S = null;
  socket.on('connect', () => socket.emit('join', { code, mode: startMode, v: PROTOCOL }));
  socket.on('reload', () => { $('over').hidden = false; $('overtitle').textContent = 'New version'; $('overtext').textContent = 'Reload to keep playing.'; $('newrun').textContent = 'Reload'; $('newrun').onclick = () => location.reload(); });
  socket.on('error-msg', (m) => flash(esc(m), 4000));
  socket.on('joined', (m) => {
    me = m.role;
    for (const id of ['devwin', 'devcoins', 'devpower']) $(id).hidden = !m.dev;
    if (!me) flash('This room is full: watching', 3000);
  });
  $('devwin').addEventListener('click', () => socket.emit('dev-win'));
  $('devcoins').addEventListener('click', () => socket.emit('dev-coins'));
  $('devpower').addEventListener('click', () => pickFrom('Give a power chip (debug)', RCCatalogue.POWER.map((p) => ({ label: `${p.icon} ${p.name} · ${p.rarity}`, value: p.id })), (id) => socket.emit('dev-power', id)));

  socket.on('event', (e) => {
    if (e.type === 'scored') {
      if (e.gained) bumpScore();
      flash(`${e.role === me ? 'You' : 'Partner'} played ${e.played} chip${e.played === 1 ? '' : 's'}: ${e.gained >= 0 ? '+' : ''}${e.gained} → <b>${e.score}</b><br>Momentum ×${e.momentum.toFixed(1)}`, 1500);
    } else if (e.type === 'rejected' && e.role === me) showMsg(e.reason);
    else if (e.type === 'drew') { if (e.lostMomentum) flash(`${e.role === me ? 'You' : 'Partner'} drew: momentum back to ×1.0`, 1300); else if (e.role !== me) flash('Partner drew a chip', 900); }
    else if (e.type === 'won') flash(`<b>Target beaten!</b> ${e.score} / ${e.target}<br>🪙 +${e.income.base + e.income.draws + e.income.interest + e.income.gold}${e.shattered ? `<br>${e.shattered} glass chip${e.shattered > 1 ? 's' : ''} shattered` : ''}`, 2800);
    else if (e.type === 'combat') flash(`<b>Ante ${e.ante + 1} · ${BLINDS[e.blind]}</b><br>Target ${e.target}${e.boss ? `<br>${BOSS_BY_ID[e.boss].icon} ${BOSS_BY_ID[e.boss].name}: ${BOSS_BY_ID[e.boss].desc}` : ''}`, 2600);
    else if (e.type === 'lucky') flash('☘ Lucky! A draw back', 1200);
    else if (e.type === 'tax') flash('🧾 The Tax takes a draw', 1200);
    else if (e.type === 'secondwind') flash('💨 Second Wind: 2 more draws', 1500);
    else if (e.type === 'passed') flash(e.to === me ? 'Your partner passed you a chip' : 'Chip passed', 1000);
    else if (e.type === 'action') { const a = ACTION_BY_ID[e.action]; flash(`${e.role === me ? 'You' : 'Partner'} used ${a.icon} ${a.name}`, 1000); }
  });
  function bumpScore() { const s = $('score'); s.classList.add('bump'); setTimeout(() => s.classList.remove('bump'), 250); }
  let msgTimer = null;
  function showMsg(text) { $('msg').textContent = text; $('msg').hidden = false; clearTimeout(msgTimer); msgTimer = setTimeout(() => { $('msg').hidden = true; }, 3000); }

  // ---- Your turn: a local copy of the board and your hand ----
  let work = null;      // { board: [[id]], hand: [id], fromHand: Set(id) }
  let workKey = null;   // the server state it came from
  let selected = new Set();
  let preview = null;   // your partner's arrangement in progress
  const chips = new Map(); // id -> chip, for everything you can see
  const myTurn = () => S && S.phase === 'combat' && me && S.combat.turn === me && !S.combat.putBack;

  socket.on('state', (s) => {
    S = s;
    if (s.combat) for (const ch of [...s.combat.board.flat(), ...s.combat.hand, ...(s.combat.partner && s.combat.partner.hand || [])]) chips.set(ch.id, ch);
    const c = s.combat;
    const base = c ? JSON.stringify([c.turn, c.turnNo, c.board.map((m) => m.map((x) => x.id))]) : null;
    const key = c ? JSON.stringify([base, c.hand.map((x) => x.id)]) : null;
    if (key !== workKey) {
      // only your hand changed (an action chip, a pass): keep the arrangement you've started
      if (work && workBase === base && myTurn()) mergeHand(); else resetWork();
      workKey = key; workBase = base;
      if (!myTurn()) preview = preview && c && preview.turnNo === c.turnNo ? preview : null;
    }
    render();
    // Scout: its top 5 are waiting for you to take one
    if (c && c.scout && !scouting) { scouting = true; pickChip('🔭 Scout: take one', c.scout, (id) => { scouting = false; socket.emit('scout-pick', id); }); }
    if (c && !c.scout) scouting = false;
    // drew with a full hand: put one back (can't be closed: the turn waits for it)
    if (c && c.putBack === me && !puttingBack) { puttingBack = true; pickChip(`✋ Hand full (${c.maxHand}): put one chip back in the bag`, c.hand, (id) => { puttingBack = false; socket.emit('put-back', id); }, true); }
    if (c && c.putBack !== me) puttingBack = false;
  });
  let workBase = null, scouting = false, puttingBack = false;
  function mergeHand() {
    const c = S.combat;
    const hand = new Set(c.hand.map((x) => x.id)), board = new Set(c.board.flat().map((x) => x.id));
    work.board = work.board.map((m) => m.filter((id) => hand.has(id) || board.has(id))).filter((m) => m.length);
    const placed = new Set(work.board.flat());
    work.hand = [...hand].filter((id) => !placed.has(id));
    work.fromHand = hand;
    for (const id of [...selected]) if (!hand.has(id) && !board.has(id)) selected.delete(id);
  }
  // Start (or start again) from the server's board and your hand.
  function resetWork() {
    const c = S && S.combat;
    selected.clear();
    work = c ? { board: c.board.map((m) => m.map((x) => x.id)), hand: c.hand.map((x) => x.id), fromHand: new Set(c.hand.map((x) => x.id)) } : null;
  }
  socket.on('preview', (p) => {
    if (!S || !S.combat) return;
    for (const ch of p.board.flat()) chips.set(ch.id, ch);
    preview = { board: p.board.map((m) => m.map((x) => x.id)), turnNo: S.combat.turnNo };
    render();
  });
  let previewTimer = null;
  function sendPreview() {
    clearTimeout(previewTimer);
    previewTimer = setTimeout(() => { if (myTurn() && work) socket.emit('preview', work.board); }, 150);
  }

  const rules = () => RCChips.rulesFor(S.rack, S.boss);
  // move the selected chips into a meld (index), a new meld (-1), or back to your hand ('hand')
  function moveSelected(to) {
    if (!myTurn() || !selected.size) return;
    const ids = [...selected];
    if (to === 'hand' && ids.some((id) => !work.fromHand.has(id))) return showMsg('Chips on the board stay on the board');
    work.board = work.board.map((m) => m.filter((id) => !selected.has(id)));
    work.hand = work.hand.filter((id) => !selected.has(id));
    if (to === 'hand') work.hand.push(...ids);
    else if (to === -1) work.board.push(ids);
    else work.board[to].push(...ids);
    work.board = work.board.filter((m) => m.length);
    selected.clear();
    sendPreview();
    render();
  }
  function toggle(id) {
    if (!myTurn()) return;
    if (selected.has(id)) selected.delete(id); else selected.add(id);
    render();
  }

  $('undo').addEventListener('click', () => { resetWork(); sendPreview(); render(); });
  $('end').addEventListener('click', () => {
    if (!myTurn()) return;
    const v = RCTurn.validate({ before: S.combat.board.map((m) => m.map((x) => x.id)), hand: S.combat.hand.map((x) => x.id), after: work.board, chips: Object.fromEntries(chips), rules: rules() });
    if (!v.ok) return showMsg(v.reason);
    socket.emit('end-turn', work.board);
  });
  $('draw').addEventListener('click', () => { if (myTurn()) socket.emit('draw'); });
  $('pass').addEventListener('click', () => {
    const ids = [...selected].filter((id) => work && work.fromHand.has(id) && work.hand.includes(id));
    if (ids.length !== 1) return showMsg('Select one chip from your hand to pass');
    socket.emit('pass', ids[0]);
  });
  $('recycle').addEventListener('click', () => {
    const ids = [...selected].filter((id) => work && work.hand.includes(id));
    if (ids.length !== 1) return showMsg('Select one chip from your hand to recycle');
    socket.emit('recycle', ids[0]);
  });
  $('show').addEventListener('click', () => socket.emit('show'));
  $('bagbtn').addEventListener('click', () => { if (S && S.combat) pickChip(`👜 Left in the bag (${S.combat.left.length})`, S.combat.left, null); });
  // The selected action chip (exactly one, in your hand), and the other chips selected with it.
  function selectedAction() {
    if (!myTurn() || !work) return null;
    const inHand = [...selected].filter((id) => work.hand.includes(id));
    const acts = inHand.filter((id) => chips.get(id).action);
    if (acts.length !== 1 || inHand.length !== selected.size) return null;
    return { id: acts[0], action: chips.get(acts[0]).action, others: inHand.filter((id) => id !== acts[0]) };
  }
  $('use').addEventListener('click', () => {
    const a = selectedAction();
    if (!a) return;
    const name = ACTION_BY_ID[a.action].name;
    if (a.action === 'tutor') return pickChip(`🔎 Tutor: take any chip from the bag`, S.combat.left, (pick) => socket.emit('use', { id: a.id, pick }));
    if (a.action === 'refresh') {
      if (a.others.length < 1 || a.others.length > 3) return showMsg('Refresh: select 1 to 3 chips from your hand with it');
      return socket.emit('use', { id: a.id, chips: a.others });
    }
    if (a.action === 'clone') {
      if (a.others.length !== 1 || chips.get(a.others[0]).action) return showMsg('Clone: select the chip to copy with it');
      return socket.emit('use', { id: a.id, target: a.others[0] });
    }
    if (a.others.length) return showMsg(`${name}: select just it`);
    socket.emit('use', { id: a.id });
  });
  $('hand').addEventListener('click', (e) => { if (e.target === $('hand')) moveSelected('hand'); });

  // Swipe along your hand: left sorts by colour, right by number.
  const setSort = (by) => {
    sortBy = by;
    try { localStorage.setItem('rc-sort', sortBy); } catch {}
    showSort(); render();
    flash(`Sorted by ${by}`, 700);
  };
  let swipe = null, swallowClick = 0;
  $('hand').addEventListener('pointerdown', (e) => { swipe = { x: e.clientX, y: e.clientY }; });
  $('hand').addEventListener('pointerup', (e) => {
    if (!swipe) return;
    const dx = e.clientX - swipe.x, dy = e.clientY - swipe.y;
    swipe = null;
    if (Math.abs(dx) < 50 || Math.abs(dx) < Math.abs(dy) * 1.5) return;
    swallowClick = Date.now();
    setSort(dx < 0 ? 'colour' : 'number');
  });
  $('hand').addEventListener('pointercancel', () => { swipe = null; });
  // the tap that ends a swipe isn't a tap on a chip
  $('hand').addEventListener('click', (e) => { if (Date.now() - swallowClick < 400) e.stopPropagation(); }, true);

  // ---- Moving a whole meld: hold it 2 s, then drag it to a new place on the board ----
  // (your turn only; the order goes with your End turn, and your partner sees it in the preview)
  const HOLD_MS = 2000;
  let hold = null, drag = null, renderPending = false, dragEndedAt = 0;
  function startHold(el, index, e) {
    if (!myTurn() || e.button > 0) return;
    cancelHold();
    el.classList.add('holding');
    hold = { el, index, x: e.clientX, y: e.clientY, timer: setTimeout(() => lift(e.pointerId), HOLD_MS) };
  }
  function cancelHold() {
    if (!hold) return;
    clearTimeout(hold.timer);
    hold.el.classList.remove('holding');
    hold = null;
  }
  function lift() {
    const { el, index, x, y } = hold;
    hold = null;
    el.classList.remove('holding');
    const r = el.getBoundingClientRect();
    const ghost = el.cloneNode(true);
    ghost.classList.add('ghost');
    Object.assign(ghost.style, { width: `${r.width}px`, left: `${r.left}px`, top: `${r.top}px` });
    document.body.append(ghost);
    el.classList.add('lifted');
    drag = { el, index, ghost, dx: x - r.left, dy: y - r.top, to: null };
    navigator.vibrate?.(30);
  }
  // Where would the meld land if dropped at (x, y)? Before or after the meld under the pointer.
  function dropTarget(x, y) {
    for (const m of $('board').querySelectorAll('.meld')) {
      m.classList.remove('drop-before', 'drop-after');
      const r = m.getBoundingClientRect();
      if (x >= r.left && x <= r.right && y >= r.top && y <= r.bottom && m !== drag.el) {
        const after = x > r.left + r.width / 2;
        m.classList.add(after ? 'drop-after' : 'drop-before');
        return Number(m.dataset.index) + (after ? 1 : 0);
      }
    }
    return null;
  }
  addEventListener('pointermove', (e) => {
    if (hold && Math.hypot(e.clientX - hold.x, e.clientY - hold.y) > 10) cancelHold(); // moving: it's a scroll or a tap
    if (!drag) return;
    drag.ghost.style.left = `${e.clientX - drag.dx}px`;
    drag.ghost.style.top = `${e.clientY - drag.dy}px`;
    drag.to = dropTarget(e.clientX, e.clientY);
  });
  const endDrag = (drop) => {
    cancelHold();
    if (!drag) return;
    const { index, ghost, to } = drag;
    ghost.remove();
    drag = null;
    dragEndedAt = Date.now();
    if (drop && to !== null && to !== index && to !== index + 1) {
      const [m] = work.board.splice(index, 1);
      work.board.splice(to > index ? to - 1 : to, 0, m);
      sendPreview();
    }
    renderPending = false;
    render();
  };
  addEventListener('pointerup', () => endDrag(true));
  addEventListener('pointercancel', () => endDrag(false));
  // while a meld is lifted, a finger moving mustn't scroll the page
  document.addEventListener('touchmove', (e) => { if (drag) e.preventDefault(); }, { passive: false });

  // ---- Drawing ----
  function chipEl(ch, opts = {}) {
    const d = document.createElement('div');
    const act = ch.action && ACTION_BY_ID[ch.action];
    d.className = `chip ${act ? 'action' : ch.wild ? 'wild' : ch.c}${ch.enh ? ` enh-${ch.enh}` : ''}${opts.small ? ' sm' : ''}`;
    d.textContent = act ? act.icon : ch.wild ? '★' : ch.n;
    if (act) d.title = `${act.name}: ${act.desc}`;
    if (opts.as && ch.wild) { const a = document.createElement('span'); a.className = 'as'; a.textContent = opts.as; d.append(a); }
    if (ch.enh) { const e = document.createElement('span'); e.className = 'enh'; e.textContent = ENH_BY_ID[ch.enh].icon; e.title = `${ENH_BY_ID[ch.enh].name}: ${ENH_BY_ID[ch.enh].desc}`; d.append(e); }
    if (opts.sel) d.classList.add('sel');
    if (opts.isNew) d.classList.add('new');
    if (opts.onClick) d.addEventListener('click', (e) => { e.stopPropagation(); opts.onClick(); });
    return d;
  }
  const ORDER = { r: 0, b: 1, y: 2, k: 3 };
  const sortChips = (ids) => ids.slice().sort((a, b) => {
    const x = chips.get(a), y = chips.get(b);
    if (x.wild !== y.wild) return x.wild ? 1 : -1;
    return sortBy === 'colour' ? (ORDER[x.c] - ORDER[y.c]) || (x.n - y.n) : (x.n - y.n) || (ORDER[x.c] - ORDER[y.c]);
  });

  function render() {
    if (!S) return;
    if (drag) { renderPending = true; return; } // don't rebuild the board under a meld being dragged
    // HUD
    const c = S.combat;
    $('blindname').textContent = `Ante ${S.ante + 1}/${S.antes} · ${BLINDS[S.blind]}`;
    const boss = S.boss && BOSS_BY_ID[S.boss];
    $('bossinfo').textContent = boss ? `${boss.icon} ${boss.name}: ${boss.desc}` : S.blind < 2 ? `Boss: ${BOSS_BY_ID[S.bosses[S.ante]].name}` : '';
    $('coins').textContent = `🪙 ${S.coins}`;
    const rack = $('rack'); rack.innerHTML = '';
    for (const id of S.rack) {
      const p = POWER_BY_ID[id];
      const d = document.createElement('div'); d.className = 'pchip'; d.textContent = p.icon; d.title = `${p.name}: ${p.desc}`;
      d.addEventListener('click', () => showInfo(p.icon, p.name, `${p.rarity} power chip`, p.desc, p.rarity));
      rack.append(d);
    }
    $('over').hidden = S.phase !== 'over';
    if (S.phase === 'over') {
      $('overtitle').textContent = S.result === 'victory' ? '🏆 Run complete!' : '🂠 Run over';
      $('overtext').textContent = S.result === 'victory' ? 'Every target beaten.' : `You reached Ante ${S.ante + 1} · ${BLINDS[S.blind]}.`;
      $('newrun').textContent = 'New run'; $('newrun').onclick = () => socket.emit('newrun');
    }
    renderShop();
    if (!c) return;
    $('score').textContent = c.score;
    $('momentum').textContent = `×${c.momentum.toFixed(1)} momentum`;
    $('momentum').classList.toggle('flat', c.momentum <= 1);
    $('target').textContent = c.target;
    const pips = $('draws'); pips.innerHTML = '';
    for (let i = 0; i < Math.max(c.drawsMax, c.drawsLeft); i++) { const p = document.createElement('i'); if (i >= c.drawsLeft) p.className = 'used'; pips.append(p); }
    pips.title = `${c.drawsLeft} draws left${c.freeDraw ? ' (the first is free: Hot Hand)' : ''}`;
    // partner
    const pt = $('partner'); pt.innerHTML = '';
    if (c.partner) {
      const lbl = document.createElement('span');
      lbl.textContent = `Partner${S.present.includes(c.partner.role) ? '' : ' (away)'}: ${c.partner.count} chips${c.partner.hand ? '' : ' · hidden'}`;
      pt.append(lbl);
      if (c.partner.hand) for (const ch of c.partner.hand) pt.append(chipEl(ch, { small: true }));
    } else pt.textContent = 'Solo';
    const mine = myTurn();
    $('turn').textContent = mine ? 'Your turn: lay chips, then End turn (or Draw)' : `Partner's turn${preview ? ': arranging…' : ''}`;
    $('turn').classList.toggle('mine', mine);
    // board: yours while you arrange, your partner's preview, or the server's
    const R = rules();
    const boardIds = mine && work ? work.board : preview ? preview.board : c.board.map((m) => m.map((x) => x.id));
    const b = $('board'); b.innerHTML = '';
    boardIds.forEach((ids, i) => {
      const list = ids.map((id) => chips.get(id)).filter(Boolean);
      const a = RCChips.analyse(list, R);
      const m = document.createElement('div');
      m.className = `meld ${a.ok ? 'good' : 'bad'}${!mine && preview ? ' preview' : ''}`;
      m.title = a.ok ? { set: 'Set', run: 'Run', flush: list.length >= 5 ? 'Big flush' : 'Flush' }[a.kind] : a.reason;
      const shown = a.ok ? a.display : list.map((ch) => ({ chip: ch, n: ch.n }));
      for (const d of shown) {
        const id = d.chip.id;
        m.append(chipEl(d.chip, { as: d.n, sel: selected.has(id), isNew: mine && work.fromHand.has(id), onClick: () => { if (Date.now() - dragEndedAt < 300) return; if (selected.size && !selected.has(id)) moveSelected(i); else toggle(id); } }));
      }
      m.addEventListener('click', () => { if (Date.now() - dragEndedAt > 300) moveSelected(i); });
      m.dataset.index = i;
      if (mine && a.ok) m.addEventListener('pointerdown', (e) => startHold(m, i, e));
      b.append(m);
    });
    if (mine) {
      const nm = document.createElement('button'); nm.type = 'button'; nm.id = 'newmeld'; nm.textContent = '+ New meld';
      nm.disabled = !selected.size;
      nm.addEventListener('click', () => moveSelected(-1));
      b.append(nm);
    }
    // hand
    const h = $('hand'); h.innerHTML = '';
    h.classList.toggle('target', mine && [...selected].some((id) => !work.hand.includes(id)));
    const handIds = mine && work ? work.hand : c.hand.map((x) => x.id);
    for (const id of sortChips(handIds)) h.append(chipEl(chips.get(id), { sel: selected.has(id), onClick: () => toggle(id) }));
    // peek
    $('peek').hidden = !c.peek;
    if (c.peek) { const pk = $('peek'); pk.innerHTML = '👀 Next in the bag: '; for (const ch of c.peek) pk.append(chipEl(ch, { small: true })); }
    // actions
    const changed = mine && work && (work.hand.length !== c.hand.length || JSON.stringify(work.board) !== JSON.stringify(c.board.map((m) => m.map((x) => x.id))));
    $('end').disabled = !mine || !work || work.hand.length === c.hand.length; // a turn plays at least one chip
    $('draw').disabled = !mine;
    $('draw').textContent = `${c.freeDraw ? 'Draw (free)' : `Draw (${c.drawsLeft} left)`}${c.hand.length >= c.maxHand ? ' · put 1 back' : ''}${c.momentum > 1 ? ' · resets momentum' : ''}`;
    $('undo').disabled = !changed;
    $('pass').hidden = S.mode === 'solo';
    $('pass').disabled = !mine || c.passesLeft === 0;
    $('pass').textContent = c.passesLeft === null ? '🤝 Pass' : `🤝 Pass (${c.passesLeft})`;
    $('show').hidden = S.mode === 'solo';
    $('show').textContent = c.shown ? '🙈 Hide hand' : '👁 Show hand';
    const sa = selectedAction();
    $('use').hidden = !sa;
    if (sa) {
      const extra = sa.action === 'refresh' ? ` (${sa.others.length} chip${sa.others.length === 1 ? '' : 's'})` : '';
      $('use').textContent = `Use ${ACTION_BY_ID[sa.action].icon} ${ACTION_BY_ID[sa.action].name}${extra}`;
    }
    $('recycle').hidden = !c.canRecycle;
    $('recycle').disabled = !mine;
  }

  // A card explaining something you tapped (a power chip).
  function showInfo(icon, name, tier, desc, tierClass) {
    $('infotop').textContent = `${icon} ${name}`;
    $('infotier').textContent = tier; $('infotier').className = `tier ${tierClass || ''}`;
    $('infodesc').textContent = desc;
    $('info').hidden = false;
  }
  $('info').addEventListener('click', () => { $('info').hidden = true; });

  // ---- Score breakdown (tap the score): the scored board by meld type ----
  function showBreakdown() {
    if (!S || !S.combat) return;
    const c = S.combat, R = rules();
    const rows = new Map(); // key -> { label, melds, chips, mult, value, order }
    const row = (key, label, mult, order) => { if (!rows.has(key)) rows.set(key, { label, melds: 0, chips: 0, base: 0, value: 0, mult, order }); return rows.get(key); };
    // every type, even with none on the board, so you can see what each is worth
    for (let n = 3; n <= 5; n++) row(`run${n}`, `Runs of ${n}`, RCChips.baseMult('run', n, R), n);
    row('set3', 'Sets of 3', RCChips.baseMult('set', 3, R), 20);
    row('set4', 'Sets of 4', RCChips.baseMult('set', 4, R), 21);
    // flushes are a discovery: listed once one has been played this run
    const seen = S.seen || [];
    if (seen.includes('flush')) row('flush', 'Flushes (3–4, one colour)', RCChips.baseMult('flush', 3, R), 22);
    if (seen.includes('bigflush')) row('bigflush', 'Big flushes (5–6, one colour)', RCChips.baseMult('flush', 5, R), 23);
    for (const m of c.board) {
      const a = RCChips.analyse(m, R);
      if (!a.ok) continue;
      const len = m.length;
      const key = a.kind === 'run' ? `run${len}` : a.kind === 'set' ? `set${len}` : len >= 5 ? 'bigflush' : 'flush';
      const label = { set3: 'Sets of 3', set4: 'Sets of 4', flush: 'Flushes (3–4, one colour)', bigflush: 'Big flushes (5–6, one colour)' }[key] || `Runs of ${len}`;
      const r = row(key, label, RCChips.baseMult(a.kind, len, R), { set3: 20, set4: 21, flush: 22, bigflush: 23 }[key] || len);
      const chipsTotal = RCChips.chipSum(m);
      r.melds++; r.chips += chipsTotal; r.base += chipsTotal * r.mult; r.value += a.value;
      // what moved it off chips × mult: enhanced chips (*), and/or power chips or the boss (**)
      if (m.some((ch) => ch.enh === 'bonus' || ch.enh === 'mult')) r.byChips = true;
      const plain = RCChips.analyse(m.map((ch) => ({ ...ch, enh: ch.enh === 'bonus' || ch.enh === 'mult' ? null : ch.enh })), R);
      if (plain.ok && plain.value !== chipsTotal * r.mult) r.byPowers = true;
    }
    const t = $('bdtable'); t.innerHTML = '';
    const tr = (cells, cls) => { const x = document.createElement('tr'); if (cls) x.className = cls; for (const [v, k] of cells) { const td = document.createElement(cls === 'head' ? 'th' : 'td'); td.textContent = v; if (k) td.className = k; x.append(td); } t.append(x); };
    tr([['Meld'], ['Melds'], ['Chips'], ['Mult'], ['Points']], 'head');
    // Points are what the melds are really worth; * marks a row where that isn't just
    // chips × mult (an enhanced chip, a power chip or the boss changed it)
    let value = 0, anyChips = false, anyPowers = false;
    for (const r of [...rows.values()].sort((a, b) => a.order - b.order)) {
      const marks = [r.byChips ? '*' : '', r.byPowers ? '**' : ''].filter(Boolean).join(' ');
      anyChips = anyChips || !!r.byChips; anyPowers = anyPowers || !!r.byPowers;
      tr([[r.label], [r.melds], [r.chips, 'chips'], [`×${r.mult}`, 'mult'], [`${r.value}${marks ? ` ${marks}` : ''}`]], r.melds ? null : 'none');
      value += r.value;
    }
    tr([['Board'], [''], [''], [''], [value]], 'sum');
    let board = value;
    if (R.multiplier) { board = Math.round(value * 1.25); tr([['✖ Multiplier power chip'], [''], [''], ['×1.25', 'mult'], [board]]); }
    tr([['Momentum'], [''], [''], [`×${c.momentum.toFixed(1)}`, 'mult'], [Math.round(board * c.momentum)]]);
    tr([['Score'], [''], [''], [''], [c.score]], 'total');
    if (Math.round(board * c.momentum) !== c.score) tr([['(a draw reset Momentum: the score updates at the next End turn)'], [''], [''], [''], ['']], 'none');
    tr([['Target'], [''], [''], [''], [c.target]]);
    if (anyChips) tr([['* special chips are modifying the score'], [''], [''], [''], ['']], 'note');
    if (anyPowers) tr([['** special powers are modifying the score'], [''], [''], [''], ['']], 'note');
    $('breakdown').hidden = false;
  }
  $('scorebox').addEventListener('click', showBreakdown);
  $('scorebox').addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') showBreakdown(); });
  $('bdclose').addEventListener('click', () => { $('breakdown').hidden = true; });
  $('breakdown').addEventListener('click', (e) => { if (e.target === $('breakdown')) $('breakdown').hidden = true; });

  // ---- Shop ----
  let svc = null; // { kind, id } while choosing a chip / option for a service
  function renderShop() {
    const sh = S.shop;
    const el = $('shop');
    el.hidden = S.phase !== 'shop' || !sh;
    if (el.hidden) { svc = null; return; }
    const nextBlind = (S.blind + 1) % 3, nextAnte = S.ante + (S.blind === 2 ? 1 : 0);
    const nb = nextBlind === 2 ? BOSS_BY_ID[S.bosses[nextAnte]] : null;
    el.innerHTML = '';
    const h = (tag, text, parent = el) => { const x = document.createElement(tag); if (text !== undefined) x.textContent = text; parent.append(x); return x; };
    h('h2', `Shop · 🪙 ${S.coins}`);
    h('div', `Next: Ante ${nextAnte + 1} · ${BLINDS[nextBlind]} · target ${TARGETS[nextAnte][nextBlind]}${nb ? ` · ${nb.icon} ${nb.name}: ${nb.desc}` : ''}`);
    if (!RCCatalogue.PRICES_ON) h('div', 'Everything is free for now (prices to come).').style.opacity = 0.7;
    const card = (icon, name, tier, desc, button, onClick, disabled) => {
      const c = document.createElement('div'); c.className = 'card';
      c.innerHTML = `<div class="top"><span></span><span></span></div>${tier ? '<div class="tier"></div>' : ''}<div class="desc"></div>`;
      c.querySelector('.top').children[0].textContent = icon; c.querySelector('.top').children[1].textContent = name;
      if (tier) { c.querySelector('.tier').textContent = tier; c.querySelector('.tier').classList.add(tier); }
      c.querySelector('.desc').textContent = desc;
      if (button) { const b = document.createElement('button'); b.type = 'button'; b.textContent = button; b.disabled = !!disabled; b.addEventListener('click', onClick); c.append(b); }
      return c;
    };
    h('h3', `Power chips (rack ${S.rack.length}/${RCCatalogue.RACK_SLOTS})`);
    const pr = h('div', undefined); pr.className = 'row';
    sh.power.forEach((id, i) => {
      if (!id) return;
      const p = POWER_BY_ID[id];
      pr.append(card(p.icon, p.name, p.rarity, p.desc, `Buy · 🪙 ${RCCatalogue.price(p.cost)}`, () => socket.emit('buy', i), S.rack.length >= RCCatalogue.RACK_SLOTS));
    });
    if (!sh.power.some(Boolean)) h('div', 'Sold out.', pr);
    h('h3', 'Action chips (go in the bag; play one on its own to use it, once per combat)');
    const ar = h('div', undefined); ar.className = 'row';
    (sh.actions || []).forEach((id, i) => {
      if (!id) return;
      const a = ACTION_BY_ID[id];
      ar.append(card(a.icon, a.name, null, a.desc, `Buy · 🪙 ${RCCatalogue.price(a.cost)}`, () => socket.emit('buy-action', i)));
    });
    if (!(sh.actions || []).some(Boolean)) h('div', 'Sold out.', ar);
    h('h3', 'Chip packs');
    const pk = h('div', undefined); pk.className = 'row';
    sh.packs.forEach((p, i) => {
      if (!p.options) { pk.append(card(RCCatalogue.PACK.icon, RCCatalogue.PACK.name, null, RCCatalogue.PACK.desc, `Open · 🪙 ${RCCatalogue.price(RCCatalogue.PACK.cost)}`, () => socket.emit('open-pack', i))); return; }
      const c = card(RCCatalogue.PACK.icon, p.taken ? 'Taken' : 'Pick one', null, p.taken ? 'Added to the bag.' : 'Tap a chip to add it to the bag.');
      const r = document.createElement('div'); r.className = 'row';
      p.options.forEach((o, k) => r.append(chipEl({ id: -1, ...o }, { onClick: p.taken ? null : () => socket.emit('pick-pack', { i, k }) })));
      c.append(r); pk.append(c);
    });
    h('h3', 'Services (pick one, then a chip from the bag)');
    const sv = h('div', undefined); sv.className = 'row';
    for (const s of SERVICES) {
      const b = document.createElement('button'); b.type = 'button'; b.className = `svc${svc && svc.kind === s.id ? ' on' : ''}`;
      b.textContent = `${s.icon} ${s.name} · 🪙 ${RCCatalogue.price(s.cost)}`; b.title = s.desc;
      b.addEventListener('click', () => { svc = svc && svc.kind === s.id ? null : { kind: s.id }; renderShop(); });
      sv.append(b);
    }
    if (svc) {
      const s = RCCatalogue.SERVICE_BY_ID[svc.kind];
      h('div', svc.id ? 'Now choose:' : `${s.name}: ${s.desc} Tap a chip.`).style.margin = '6px 0';
      if (svc.id) {
        const opts = h('div', undefined); opts.className = 'row';
        const ch = sh.bag.find((x) => x.id === svc.id);
        if (ch) opts.append(chipEl(ch));
        const choose = (label, arg) => { const b = document.createElement('button'); b.type = 'button'; b.textContent = label; b.addEventListener('click', () => { socket.emit('service', { kind: svc.kind, id: svc.id, arg }); svc = null; }); opts.append(b); };
        if (svc.kind === 'recolour') for (const c of RCChips.COLORS) choose(RCChips.COLOR_NAME[c], c);
        if (svc.kind === 'nudge') { choose('−1', -1); choose('+1', 1); }
        if (svc.kind === 'enhance') for (const e of sh.enh) choose(`${ENH_BY_ID[e].icon} ${ENH_BY_ID[e].name}: ${ENH_BY_ID[e].desc}`, e);
      }
    }
    h('h3', `The bag (${sh.bag.length} chips)`);
    const bag = h('div', undefined); bag.className = 'bag';
    const order = sh.bag.slice().sort((a, b) => (a.wild - b.wild) || (ORDER[a.c] - ORDER[b.c]) || (a.n - b.n));
    for (const ch of order) {
      bag.append(chipEl(ch, { small: true, sel: svc && svc.id === ch.id, onClick: svc ? () => {
        if (['remove', 'duplicate'].includes(svc.kind)) { socket.emit('service', { kind: svc.kind, id: ch.id }); svc = null; } else { svc = { kind: svc.kind, id: ch.id }; renderShop(); }
      } : null }));
    }
    h('h3', 'Your rack');
    const rk = h('div', undefined); rk.className = 'row';
    for (const id of S.rack) { const p = POWER_BY_ID[id]; rk.append(card(p.icon, p.name, p.rarity, p.desc, 'Sell', () => socket.emit('sell', id))); }
    if (!S.rack.length) h('div', 'Empty.', rk);
    const end = h('div', undefined); end.className = 'row'; end.style.marginTop = '16px';
    const rr = document.createElement('button'); rr.type = 'button'; rr.textContent = `🎲 Reroll · 🪙 ${sh.rerollCost}`; rr.addEventListener('click', () => socket.emit('reroll')); end.append(rr);
    const ready = me && sh.ready[me];
    const nx = document.createElement('button'); nx.type = 'button'; nx.className = 'primary';
    nx.textContent = ready ? 'Waiting for your partner…' : 'Next combat ▶'; nx.disabled = !!ready;
    nx.addEventListener('click', () => socket.emit('next')); end.append(nx);
  }
})();
