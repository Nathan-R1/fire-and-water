// Rummy Club client. The server holds the game; on your turn you arrange chips on a local
// copy of the board and your hand (tap chips to select them, tap a meld to put them there,
// or "+ New meld"), and End turn sends the arrangement for the server to check and score.
(() => {
  const $ = (id) => document.getElementById(id);
  const { POWER_BY_ID, BOSS_BY_ID, ENH_BY_ID, ACTION_BY_ID, SERVICES, BLINDS, TARGETS } = RCCatalogue;
  const PROTOCOL = 14;

  const params = new URLSearchParams(location.search);
  const code = (params.get('room') || '').toUpperCase();
  // the menu: one level up (online /rummy/ → /, on Pages …/rummy/ → …/)
  const MENU = '../#rc';
  // no server (the GitHub Pages build): solo only, nothing to share
  const LOCAL = !!self.RC_LOCAL;
  if (!/^[A-Z0-9]{4,8}$/.test(code)) { location.replace(MENU); return; }
  const startMode = LOCAL || params.get('mode') === 'solo' ? 'solo' : 'coop';
  if (LOCAL) $('share').hidden = true;
  $('code').textContent = code;
  $('endless').addEventListener('click', () => socket.emit('endless'));
  for (const id of ['back', 'menu']) $(id).addEventListener('click', () => { location.href = MENU; });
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

  // Tap does one thing, holding (~0.45 s) another: shop boxes, chips in the bag and packs.
  function tapHold(el, onTap, onHold, ms = 450) {
    let t = null, held = false, sx = 0, sy = 0;
    const cancel = () => { clearTimeout(t); t = null; };
    el.addEventListener('pointerdown', (e) => { held = false; sx = e.clientX; sy = e.clientY; cancel(); t = setTimeout(() => { t = null; held = true; onHold(); }, ms); });
    el.addEventListener('pointermove', (e) => { if (t && Math.hypot(e.clientX - sx, e.clientY - sy) > 10) cancel(); });
    el.addEventListener('pointerleave', cancel);
    el.addEventListener('pointercancel', cancel);
    el.addEventListener('pointerup', cancel);
    el.addEventListener('contextmenu', (e) => e.preventDefault());
    el.addEventListener('click', (e) => { e.stopPropagation(); if (held) { held = false; return; } if (onTap) onTap(); });
  }
  // What a chip is and does, on a card.
  function chipInfo(ch) {
    const act = ch.action && ACTION_BY_ID[ch.action];
    const enh = ch.enh && ENH_BY_ID[ch.enh];
    const T = RCCatalogue.TIMER;
    const extra = (enh ? ` ${enh.icon} ${enh.name}: ${enh.desc}` : '') + (ch.plus ? ` Polished: +${ch.plus} points.` : '') + (ch.timer ? ` ${T.icon} ${T.name}: ${T.desc}` : '');
    if (ch.brick) return showInfo(RCCatalogue.BRICK.icon, RCCatalogue.BRICK.name, 'dud chip', RCCatalogue.BRICK.desc, '');
    if (act) return showInfo(act.icon, act.name, 'action chip', `${act.desc} Play it on its own (tap it, then Use); used up for that combat.${extra}`, 'action');
    if (ch.wild) return showInfo('★', 'Wild', 'wild chip', `Stands in for any chip in a meld. Worth ${1 + (ch.plus || 0)} points.${extra}`, 'wild');
    showInfo(String(ch.n), `${RCChips.COLOR_NAME[ch.c]} ${ch.n}`, enh ? `${enh.name} chip` : 'chip', `Worth ${ch.n + (ch.plus || 0)} points.${extra}`, enh ? 'uncommon' : '');
  }
  // A growing power string's value now: "×2.5" or "+16 chips" (null for the others).
  function growthText(id) {
    if (!S) return null;
    if (id === 'trophycase') return `+${S.trophies || 0} hand`;
    if (id === 'crowd') return S.phase === 'combat' && S.combat ? `×${RCChips.crowdX({ crowd: true }, S.combat.board.length)} board mult (${S.combat.board.length} meld${S.combat.board.length === 1 ? '' : 's'})` : null;
    if (id === 'bigcatch') return `+${S.catches || 0} max hand`;
    if (id === 'openhouse') return S.phase === 'combat' && S.combat ? `+${S.combat.board.length} max hand` : null;
    // the table's +mult power strings: what they give now
    if (RCChips.COND[id]) { const on = (rules().cond.find((x) => x.id === id) || {}).mult || 0; return S.phase === 'combat' && S.combat ? `+${on} mult` : null; }
    if (id === 'moneytalks') return `+${Math.max(0, S.coins || 0)} points`;
    const v = RCChips.powerValue(id, { counts: S.counts, at: S.powerAt, combatCounts: S.combat ? S.combat.counts : {} });
    if (!v || !v.grows) return null;
    return v.x !== undefined ? `×${v.x}` : `+${v.chips} points`;
  }
  // A power string's card (in the shop you can sell it from here).
  // flags: an offer's { permanent, glass } (owned ones use the room's)
  function powerInfo(id, buy, flags) {
    const p = POWER_BY_ID[id];
    const owned = S && S.rack.includes(id);
    const permanent = owned ? S.permanent.includes(id) : flags && flags.permanent;
    const glass = owned ? S.glass[id] : flags && flags.glass ? RCCatalogue.GLASS_LIFE : 0;
    const sell = S && S.phase === 'shop' && owned && !permanent ? { label: `Sell · 🪙 ${Math.floor(RCCatalogue.price(p.cost) / 2)}`, fn: () => socket.emit('sell', id) } : null;
    // the growing ones: how far they've got
    const g = owned ? growthText(id) : null;
    const now = (g ? ` Now ${g}.` : '') + (permanent ? ' 🔒 Permanent: it can\'t be sold.' : '') + (glass ? ` ⏳ Glass: breaks after ${glass} more combat${glass === 1 ? '' : 's'}.` : '');
    showInfo(p.icon, p.name, `${p.rarity} power string`, p.desc + now, p.rarity, buy || sell);
  }

  // A list picker (debug power strings, a service's options).
  function pickFrom(title, items, onPick) {
    pickArgs = null;
    $('pickertitle').textContent = title;
    $('pickerclose').hidden = false;
    const list = $('pickerlist'); list.innerHTML = ''; list.classList.remove('chips');
    for (const it of items) {
      const b = document.createElement('button'); b.type = 'button'; b.textContent = it.label;
      b.addEventListener('click', () => { onPick(it.value); $('picker').hidden = true; });
      list.append(b);
    }
    $('picker').hidden = false;
  }
  $('pickerclose').addEventListener('click', () => { $('picker').hidden = true; $('pickerlist').classList.remove('chips'); if (exploding) { exploding = false; socket.emit('explode', null); } });
  // A picker of chips (Tutor, Scout, a chip pack): tap to pick, hold to see what one does.
  let pickArgs = null; // to re-sort an open chip picker after a swipe
  function pickChip(title, list, onPick, mustPick = false) {
    pickArgs = [title, list, onPick, mustPick];
    list = sortObjs(list);
    $('pickerclose').hidden = mustPick;
    $('pickertitle').textContent = title;
    const box = $('pickerlist'); box.innerHTML = ''; box.classList.add('chips');
    for (const ch of list) box.append(chipEl(ch, { onHold: () => chipInfo(ch), onClick: onPick ? () => { $('picker').hidden = true; box.classList.remove('chips'); onPick(ch.id); } : () => chipInfo(ch) }));
    if (!list.length) box.textContent = 'Empty.';
    $('picker').hidden = false;
  }

  // ---- Network ----
  const socket = io('/rummy', { transports: ['websocket', 'polling'], tryAllTransports: true });
  let me = null, S = null;
  // this tab's id: after a dropped connection you get your seat back, not a watcher's view
  let token = null;
  try { token = sessionStorage.getItem('rc-token'); } catch {}
  if (!token) {
    token = (self.crypto && crypto.randomUUID) ? crypto.randomUUID() : `t${Date.now().toString(36)}${Math.random().toString(36).slice(2)}`;
    try { sessionStorage.setItem('rc-token', token); } catch {}
  }
  const startBag = params.get('bag') || 'classic';
  const startDiff = Number(params.get('diff')) || 0;
  socket.on('connect', () => socket.emit('join', { code, mode: startMode, bag: startBag, diff: startDiff, v: PROTOCOL, token }));
  socket.on('reload', () => { $('over').hidden = false; $('overtitle').textContent = 'New version'; $('overtext').textContent = 'Reload to keep playing.'; $('newrun').textContent = 'Reload'; $('newrun').onclick = () => location.reload(); });
  socket.on('error-msg', (m) => flash(esc(m), 4000));
  socket.on('joined', (m) => {
    me = m.role;
    for (const id of ['devwin', 'devcoins', 'devpower']) $(id).hidden = !m.dev;
    if (!me) flash('This room is full: watching', 3000);
  });
  // the AI partner: plays your partner's seat while it's empty (co-op)
  const partnerRole = () => S && S.roles.find((r) => r !== me);
  const aiOn = () => !!(S && S.bots && S.bots.includes(partnerRole()));
  $('aibtn').addEventListener('click', () => {
    if (!S || !me) return;
    const p = partnerRole();
    if (!aiOn() && S.present.includes(p)) return flash('Your partner\'s seat is taken by a player', 1800);
    socket.emit('ai', !aiOn());
  });
  // hold (or tap) the boss name at the top for what this ante's boss does
  // A boss's rule (kept as a function: some rules may depend on the ante).
  const bossText = (b) => b.desc;
  // Tap the ante (top bar): this ante's three targets and where you are; then the boss and the
  // difficulty, each folding open.
  const esch = (t) => esc(t).replace(/\n/g, '<br>');
  function anteCard() {
    if (!S || !S.bosses) return;
    const endless = S.ante >= S.antes;
    const rows = BLINDS.map((name, i) => {
      const t = RCCatalogue.target(S.ante, i, S.diff);
      const state = i < S.blind || (i === S.blind && S.phase !== 'combat') ? 'done' : i === S.blind ? 'now' : 'next';
      const mark = { done: '✓', now: '📍', next: '' }[state];
      const bossName = i === 2 && BOSS_BY_ID[S.bosses[S.ante]] ? ` <small>${BOSS_BY_ID[S.bosses[S.ante]].icon}</small>` : '';
      return `<tr class="${state}"><td>${mark}</td><td>${name}${bossName}${state === 'now' ? ' <span class="nowtag">you are here</span>' : ''}</td><td>${t.toLocaleString()}</td></tr>`;
    }).join('');
    let html = `<div class="antehead">${endless ? '♾ ' : ''}Ante ${S.ante + 1}${endless ? ' · endless' : `/${S.antes}`}<span>🪙 ${S.coins}</span></div>
      <table class="antetable"><tr><th></th><th>Combat</th><th>Target</th></tr>${rows}</table>`;
    const b = BOSS_BY_ID[S.bosses[S.ante]];
    if (b) {
      const when = S.blind < 2 ? `up in ${2 - S.blind} combat${S.blind === 1 ? '' : 's'}` : S.boss ? 'this combat' : 'this combat · cancelled by Dealer\'s Error';
      const off = b.id === 'heartbreaker' && S.combat && S.combat.off ? ` Off this turn: ${POWER_BY_ID[S.combat.off].icon} ${POWER_BY_ID[S.combat.off].name}.` : '';
      html += `<details${S.blind === 2 ? ' open' : ''}><summary>${b.icon} Boss: ${esch(b.name)}</summary><p class="pool">${when[0].toUpperCase() + when.slice(1)}</p><p>${esch(bossText(b) + off)}</p><p class="pool">${b.final ? 'A final boss' : 'A normal boss'}</p></details>`;
    }
    const D = RCCatalogue.DIFFICULTIES, d = D[S.diff || 0], bag = RCCatalogue.BAG_BY_ID[S.bagType];
    const rules = D.slice(1, (S.diff || 0) + 1).map((x) => `${x.icon} ${x.name}: ${x.desc}`);
    html += `<details><summary>${d.icon} Difficulty: ${esch(d.name)} <small>· level ${(S.diff || 0) + 1} of ${D.length}</small></summary><p>${esch(rules.length ? rules.join('\n') : 'No modifiers.')}</p></details>`;
    // the starting bag picked when hosting
    const B = bag || RCCatalogue.BAG_BY_ID.classic;
    html += `<details><summary>${B.icon} Bag: ${esch(B.name)}</summary><p>${esch(B.desc)}</p></details>`;
    $('antebody').innerHTML = html;
    $('antepanel').hidden = false;
  }
  tapHold($('runinfo'), () => anteCard(), () => anteCard());
  $('anteclose').addEventListener('click', () => { $('antepanel').hidden = true; });
  $('antepanel').addEventListener('click', (e) => { if (e.target === $('antepanel')) $('antepanel').hidden = true; });
  $('devwin').addEventListener('click', () => socket.emit('dev-win'));
  $('devcoins').addEventListener('click', () => socket.emit('dev-coins'));
  $('devpower').addEventListener('click', () => pickFrom('Give a power string (debug)', RCCatalogue.POWER.map((p) => ({ label: `${p.icon} ${p.name} · ${p.rarity}`, value: p.id })), (id) => socket.emit('dev-power', id)));

  const who = (role) => (role === me ? 'You' : S && S.bots && S.bots.includes(role) ? 'AI' : 'Partner');
  // After a turn is played: who, the points gained counting up, and a bar sliding from the
  // old score to the new one against the target (red when it went down).
  let toastTimer = null, toastAnim = null;
  // the toast sits centred on your hand (not over the board, so the chips just played show),
  // kept on screen
  function placeToast() {
    const t = $('scoretoast'), h = $('hand').getBoundingClientRect();
    const half = t.offsetHeight / 2 || 80;
    const y = Math.min(innerHeight - half - 8, Math.max(half + 8, h.top + h.height / 2));
    t.style.top = `${y}px`;
  }
  // a tap on the toast closes it at once (to play on faster); the tap goes no further, so it
  // can't pick a chip under it by mistake
  function hideToast() { clearTimeout(toastTimer); cancelAnimationFrame(toastAnim); $('scoretoast').hidden = true; }
  $('scoretoast').addEventListener('click', (ev) => { ev.stopPropagation(); hideToast(); });
  function scoreToast(e, notes, ms) {
    const t = $('scoretoast');
    const target = (S && S.combat && S.combat.target) || Math.max(1, e.score);
    const from = e.score - e.gained, down = e.gained < 0;
    const pct = (v) => `${Math.max(0, Math.min(100, (v / target) * 100))}%`;
    t.classList.toggle('down', down);
    $('stwho').textContent = `${who(e.role)} played ${e.played} chip${e.played === 1 ? '' : 's'}`;
    $('stnotes').innerHTML = notes.map((n) => `<div>${n}</div>`).join('');
    $('stmore').innerHTML = '';
    $('sttarget').textContent = target.toLocaleString();
    const fill = $('stfill'), ghost = $('stghost');
    // the bar slides from the old score to the new; a band marks what was gained (gold, the
    // bar fills into it) or lost (red, shrinking away)
    const ins = (el, w) => { el.style.transition = 'none'; el.style.width = w; };
    ins(fill, pct(down ? e.score : from)); ins(ghost, pct(down ? from : e.score));
    t.hidden = false;
    placeToast();
    void fill.offsetWidth; // apply the start before animating
    fill.style.transition = ''; ghost.style.transition = '';
    requestAnimationFrame(() => { if (down) ghost.style.width = pct(e.score); else fill.style.width = pct(e.score); });
    // the numbers count up (or down) alongside
    cancelAnimationFrame(toastAnim);
    const start = performance.now() + 150, dur = 800;
    const tick = (now) => {
      const k = Math.max(0, Math.min(1, (now - start) / dur)), ease = 1 - Math.pow(1 - k, 3);
      $('stgain').textContent = `${down ? '−' : '+'}${Math.round(Math.abs(e.gained) * ease).toLocaleString()}`;
      $('stscore').textContent = Math.round(from + e.gained * ease).toLocaleString();
      if (k < 1) toastAnim = requestAnimationFrame(tick);
    };
    toastAnim = requestAnimationFrame(tick);
    clearTimeout(toastTimer); toastTimer = setTimeout(() => { t.hidden = true; }, ms);
  }
  // a line added under the score toast if it's up (free draw, fresh hand, target beaten), else a flash
  function toastMore(html, ms) {
    const t = $('scoretoast');
    if (t.hidden) return flash(html, ms);
    const d = document.createElement('div'); d.innerHTML = html; $('stmore').append(d);
    placeToast(); // (taller now)
    clearTimeout(toastTimer); toastTimer = setTimeout(() => { t.hidden = true; }, ms + 600);
  }
  socket.on('event', (e) => {
    // the chip you just drew stays greyed in your hand until you next pick a chip
    if ((e.type === 'drew' || e.type === 'freedraw') && e.role === me && e.chip != null) { lastDrawn = e.chip; if (S) render(); }
    if (e.role && e.role !== me && ['bought', 'levelup', 'sold', 'added', 'service'].includes(e.type)) partnerBought(e);
    if (e.type === 'levelup' && e.role === me && e.meld === 'all') flash(`⏫ Every meld type +1 level<br>+${RCChips.LEVEL.mult} mult, +${RCChips.LEVEL.chips} points each`, 1600);
    else if (e.type === 'levelup' && e.role === me) flash(`⬆ ${RCChips.TYPE_NAME[e.meld]} · Lv ${e.level}<br>+${RCChips.LEVEL.mult} mult, +${RCChips.LEVEL.chips} points`, 1600);
    else if (e.type === 'ai') flash(e.why === 'joined' ? 'A player took the AI\'s seat' : `🤖 AI partner ${e.on ? 'on' : 'off'}`, 1400);
    else if (e.type === 'scored') {
      if (e.gained) bumpScore();
      const notes = [`Momentum ×${e.momentum.toFixed(1)}`, ...(e.grew || []).map((x) => `${POWER_BY_ID[x.id].icon} ${POWER_BY_ID[x.id].name} grew: ${x.x ? `×${x.x}` : `+${x.chips} points`}`), ...(e.polished ? [`🧽 ${e.polished} chip${e.polished > 1 ? 's' : ''} polished: +10 for good`] : [])];
      // the winning turn: no toast, it goes in the cash-out (the one end-of-round box)
      if (S && S.combat && e.score >= S.combat.target) lastPlay = { e, notes };
      else scoreToast(e, notes, (e.grew && e.grew.length) || e.polished ? 2600 : 2000);
    } else if (e.type === 'rejected' && e.role === me) showMsg(e.reason);
    else if (e.type === 'drew') { if (e.lostMomentum) flash(`${who(e.role)} drew: momentum ${e.momentum > 1 ? 'halved' : 'back'} to ×${(e.momentum || 1).toFixed(1)}`, 1300); else if (e.role !== me) flash(`${who(e.role)} drew ${e.chips && e.chips.length > 1 ? `${e.chips.length} chips` : 'a chip'}`, 900); }
    else if (e.type === 'won') lastWon = e; // shown in the cash-out (or, at the end of the run, a flash)
    else if (e.type === 'power-broke') flash(`⏳ ${POWER_BY_ID[e.id].icon} ${POWER_BY_ID[e.id].name} was glass: it broke`, 2400);
    else if (e.type === 'combat') flash(`<b>Ante ${e.ante + 1} · ${BLINDS[e.blind]}</b><br>Target ${e.target.toLocaleString()}${S && S.mode === 'coop' && e.first ? `<br>${e.first === me ? 'You start' : `${aiOn() ? 'The AI' : 'Your partner'} starts`}` : ''}${e.spiked ? `<br>💎 ${e.spiked} draw${e.spiked > 1 ? 's' : ''} fewer (Diamond Spike)` : ''}${e.boss ? `<br>${BOSS_BY_ID[e.boss].icon} ${BOSS_BY_ID[e.boss].name}: ${bossText(BOSS_BY_ID[e.boss], e.ante)}` : ''}`, 2600);
    else if (e.type === 'freedraw' && e.first) toastMore(`🎁 <b>Free solo draw</b><br><small>In solo, every turn you play draws you a chip: no draw spent, Momentum kept.</small>`, 3200);
    else if (e.type === 'refilled') toastMore(`🎉 ${who(e.role)} played out the whole hand: ${e.count} fresh chips`, 2600);
    else if (e.type === 'undone') flash(`↶ ${e.role === me ? 'You' : who(e.role)} undid ${e.by === e.role ? (e.role === me ? 'your' : 'their') : e.by === me ? 'your' : who(e.by) === 'AI' ? 'the AI\'s' : 'your partner\'s'} last move`, 1500);
    else if (e.type === 'tax') flash('🧾 The Tax takes a draw', 1200);
    else if (e.type === 'heartbreak' && !e.start) toastMore(`💔 ${POWER_BY_ID[e.id].icon} ${POWER_BY_ID[e.id].name} is off this turn`, 1600);
    else if (e.type === 'withered') toastMore(`🥀 The Wither: ${e.types.map((t) => RCChips.TYPE_NAME[t]).join(', ')} lost a level`, 2000);
    else if (e.type === 'secondwind') flash('💨 Second Wind: 2 more draws', 1500);
    else if (e.type === 'passed') flash(e.to === me ? 'Your partner passed you a chip' : 'Chip passed', 1000);
    else if (e.type === 'action') {
      const a = ACTION_BY_ID[e.action], x = e.enh && e.enh !== 'starting' ? ENH_BY_ID[e.enh] : null;
      const what = { replay: 'back in the bag', fire: '+0.5 Momentum', exploding: 'take a chip out', growth: 'hand filled' }[e.enh];
      flash(`${e.role === me ? 'You' : 'Partner'} used ${a.icon} ${a.name}${x ? `<br>${x.icon} ${x.name}: ${what}` : ''}`, x ? 1600 : 1000);
    }
    else if (e.type === 'exploded' && e.role !== me) flash(`💥 Partner took a chip out of the bag for good`, 1600);
  });
  function bumpScore() { const s = $('score'); s.classList.add('bump'); setTimeout(() => s.classList.remove('bump'), 250); }
  let msgTimer = null;
  function showMsg(text) { $('msg').textContent = text; $('msg').hidden = false; clearTimeout(msgTimer); msgTimer = setTimeout(() => { $('msg').hidden = true; }, 3000); }

  // ---- Your turn: a local copy of the board and your hand ----
  let work = null;      // { board: [[id]], hand: [id], fromHand: Set(id) }
  let workKey = null;   // the server state it came from
  let selected = new Set();
  let lastDrawn = null; // the chip you last drew (draw or solo free draw): shown greyed until you select a chip
  let preview = null;   // your partner's arrangement in progress
  const chips = new Map(); // id -> chip, for everything you can see
  const myTurn = () => S && S.phase === 'combat' && me && S.combat.turn === me && !S.combat.putBack;

  // A combat just won: the table stays up with the winning board and the cash-out under
  // "Target beaten" until you tap To the shop (the score breakdown still opens meanwhile).
  // The end of the run (no shop) holds for a moment instead.
  const SHOW_WIN_MS = 3000;
  let holdUntil = 0, held = null, cashing = false, lastPlay = null, lastWon = null;
  socket.on('state', (s) => {
    const prev = S;
    if (prev && prev.phase === 'combat' && prev.combat && s.phase !== 'combat' && s.last) {
      const onBoard = new Set(s.last.board.flat().map((x) => x.id));
      const keep = (list) => list && list.filter((x) => !onBoard.has(x.id));
      const pc = prev.combat;
      applyState({ ...prev, coins: s.coins, combat: { ...pc, board: s.last.board, score: s.last.score, momentum: s.last.momentum, won: s.last, turn: null, putBack: null, scout: null,
        hand: keep(pc.hand), partner: pc.partner && { ...pc.partner, hand: keep(pc.partner.hand) } } });
      if (s.phase === 'shop' && s.last.income) { cashing = true; held = s; cashOut(s.last.income, s.blind); return; }
      if (lastWon) flash(`<b>Target beaten!</b> ${lastWon.score} / ${lastWon.target}`, SHOW_WIN_MS);
      lastPlay = null; lastWon = null;
      holdUntil = Date.now() + SHOW_WIN_MS;
      setTimeout(() => { if (held && !cashing) { const h = held; held = null; applyState(h); } }, SHOW_WIN_MS);
    }
    if (cashing || Date.now() < holdUntil) { held = s; return; }
    applyState(s);
  });
  // The cash-out: each source of coins in turn (the interest highlighted), then the total.
  function cashOut(inc, blind) {
    const box = $('cashout'); box.innerHTML = '';
    const add = (cls, html) => { const d = document.createElement('div'); d.className = cls; d.innerHTML = html; box.append(d); return d; };
    const I = RCCatalogue.INTEREST;
    // the title: the target beaten; then the winning turn: who played what, and what grew
    const won = lastWon || (S && S.combat && S.combat.won);
    if (won) add('cohead', `🏆 Target beaten <b>${won.score.toLocaleString()} / ${won.target.toLocaleString()}</b>`);
    if (lastPlay) {
      const { e, notes } = lastPlay;
      add('coplay', `<span>${who(e.role)} played ${e.played} chip${e.played === 1 ? '' : 's'}</span><b>+${e.gained.toLocaleString()}</b>`);
      add('conotes', notes.map((n) => `<div>${n}</div>`).join(''));
    }
    // the growing power strings: how much each grew this combat
    if (lastWon && lastWon.grew && lastWon.grew.length) {
      add('conotes', lastWon.grew.map((g) => { const p = POWER_BY_ID[g.id]; return `<div>${p.icon} ${p.name} grew ${g.x !== undefined ? `+${g.by} this round: now ×${g.x}` : `+${g.by} points this round: now +${g.chips}`}</div>`; }).join(''));
    }
    if (lastWon && lastWon.shattered) add('conotes', `<div>💥 ${lastWon.shattered} glass chip${lastWon.shattered > 1 ? 's' : ''} shattered</div>`);
    lastPlay = null; lastWon = null;
    add('cotitle', '🪙 Cash out');
    const rows = [
      [`🏆 ${BLINDS[blind]} blind${inc.noReward ? ' <small>(🪑 Dining Chair: no reward)</small>' : ''}`, inc.base],
      [`🎴 Unused draws <small>(${inc.drawsLeft} left)</small>`, inc.draws],
      [`🏦 Interest <small>(🪙 ${inc.held} held: +1 per ${I.per}, at most ${inc.interestMax || I.max})</small>`, inc.interest, 'int'],
      ...(inc.gold ? [['🟨 Gold chips', inc.gold]] : []),
    ];
    const els = rows.map(([label, v, cls]) => add(`corow wait${cls ? ` ${cls}` : ''}`, `<span>${label}</span><b>+${v}</b>`));
    const total = add('cototal wait', `<span>Total</span><b>+0</b>`);
    const go = document.createElement('button'); go.type = 'button'; go.className = 'primary'; go.textContent = 'To the shop ▶';
    go.addEventListener('click', () => {
      box.hidden = true; cashing = false;
      if (held) { const h = held; held = null; applyState(h); }
    });
    box.append(go);
    box.hidden = false;
    els.forEach((r, i) => setTimeout(() => { r.classList.remove('wait'); r.classList.add('in'); }, 250 + i * 380));
    setTimeout(() => {
      total.classList.remove('wait'); total.classList.add('in');
      const b = total.querySelector('b'), start = performance.now();
      const tick = (now) => { const k = Math.max(0, Math.min(1, (now - start) / 600)); b.textContent = `+${Math.round(inc.total * k)}`; if (k < 1) requestAnimationFrame(tick); };
      requestAnimationFrame(tick);
    }, 250 + els.length * 380);
  }
  function applyState(s) {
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
    // Exploding: pick a chip from your hand to take out of the bag for good (close: none)
    if (c && c.explode && !exploding) { exploding = true; pickChip('💥 Exploding: tap a chip to take out of your bag for good (close to keep them all)', c.hand, (id) => { exploding = false; socket.emit('explode', id); }); }
    if (c && !c.explode) exploding = false;
    // drew with a full hand: put one back (can't be closed: the turn waits for it)
    if (c && me && c.putBack === me && !puttingBack) { puttingBack = true; pickChip(`✋ Hand full (${c.maxHand}): put ${c.putBackN > 1 ? `${c.putBackN} chips` : 'one chip'} back in the bag · swipe to sort`, c.hand, (id) => { puttingBack = false; socket.emit('put-back', id); }, true); }
    if (c && (!me || c.putBack !== me)) puttingBack = false;
  }
  let workBase = null, scouting = false, puttingBack = false, exploding = false;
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

  // the table, for the +mult power strings that depend on it: the board and hand as you're
  // arranging them (or as they stand), and whether a power string slot is free
  const table = () => {
    const c = S && S.combat;
    if (!c) return { board: [], hand: [], freeSlot: !!S && S.rack.length < S.rackSlots, coins: S ? S.coins : 0 };
    const arranging = myTurn() && work;
    return {
      board: arranging ? work.board.map((m) => m.map((id) => chips.get(id)).filter(Boolean)) : c.board,
      hand: arranging ? work.hand.map((id) => chips.get(id)).filter(Boolean) : c.hand,
      freeSlot: S.rack.length < S.rackSlots,
      coins: S.coins,
    };
  };
  const rules = () => RCChips.rulesFor(S.rack.filter((id) => !(S.combat && S.combat.off === id)), S.boss, { levels: S.levels, counts: S.counts, at: S.powerAt, combatCounts: S.combat ? S.combat.counts : {} }, table());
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
  // A chip on the board tapped: a double tap sends it back to your hand (if it came from your
  // hand this turn); with only chips of this meld selected it joins them (pick out any number,
  // then tap where they go); with other chips selected, they move into this meld.
  const DOUBLE_TAP_MS = 350;
  let lastTap = { id: null, t: 0 };
  function boardTap(id, meld) {
    if (Date.now() - dragEndedAt < 300 || !myTurn()) return;
    const now = Date.now();
    if (lastTap.id === id && now - lastTap.t < DOUBLE_TAP_MS) {
      lastTap = { id: null, t: 0 };
      selected.delete(id);
      if (!work.fromHand.has(id)) { render(); return showMsg('Chips that were on the board stay on the board: only chips from your hand this turn can go back'); }
      selected.clear(); selected.add(id);
      return moveSelected('hand');
    }
    const here = new Set(work.board[meld] || []);
    if (!selected.size || selected.has(id) || [...selected].every((x) => here.has(x))) { lastTap = { id, t: now }; return toggle(id); }
    lastTap = { id: null, t: 0 };
    moveSelected(meld);
  }
  function toggle(id) {
    if (!myTurn()) return;
    lastDrawn = null;
    if (selected.has(id)) selected.delete(id); else selected.add(id);
    render();
  }

  // ⚙ → Undo: first your arrangement this turn (back to how the board was), otherwise the last
  // move made (if it drew nothing; in co-op, whoever made it)
  const arranged = () => {
    const c = S && S.phase === 'combat' && S.combat;
    return !!(c && myTurn() && work && (work.hand.length !== c.hand.length || JSON.stringify(work.board) !== JSON.stringify(c.board.map((m) => m.map((x) => x.id)))));
  };
  $('undo').addEventListener('click', () => {
    if (S && S.canUndo) socket.emit('undo');
    setSettings(false);
  });
  // ⟲ Reset (by Pass, while you have changes on the board): back to how this turn started
  $('reset').addEventListener('click', () => { if (arranged()) { resetWork(); sendPreview(); render(); } });
  // your arrangement as it stands: { ok } or { ok: false, reason } (End turn is dimmed if not ok)
  const checkTurn = () => RCTurn.validate({ before: S.combat.board.map((m) => m.map((x) => x.id)), hand: S.combat.hand.map((x) => x.id), after: work.board, chips: Object.fromEntries(chips), rules: rules() });
  $('end').addEventListener('click', () => {
    if (!myTurn() || !work) return;
    const v = checkTurn();
    if (!v.ok) return showMsg(v.reason);
    socket.emit('end-turn', work.board);
  });
  $('draw').addEventListener('click', () => { if (myTurn()) socket.emit('draw'); });
  // the Pass arrow spans from the top of your hand's tray to the bottom of your partner's strip
  function placePass() {
    const p = $('pass');
    if (p.hidden) return;
    const top = $('table').getBoundingClientRect().top + 6; // (the seat row sits just above the board)
    const bottom = $('tray').getBoundingClientRect().top - 6;
    p.style.top = `${top}px`;
    p.style.height = `${Math.max(80, bottom - top)}px`;
  }
  addEventListener('resize', placePass);
  $('pass').addEventListener('click', () => {
    const c = S && S.combat;
    if (c && c.passesLeft === 0 && !c.freePass) return showMsg('No passes left this combat');
    const ids = [...selected].filter((id) => work && work.fromHand.has(id) && work.hand.includes(id));
    if (ids.length !== 1) return showMsg('Select one chip from your hand to pass');
    socket.emit('pass', ids[0]);
  });
  $('recycle').addEventListener('click', () => {
    const ids = [...selected].filter((id) => work && work.hand.includes(id));
    if (ids.length !== 1) return showMsg('Select one chip from your hand to recycle');
    socket.emit('recycle', ids[0]);
  });
  $('bagbtn').addEventListener('click', () => { if (S && S.combat) openBag(); });
  // tap the felt (not a meld, a chip or a button) with chips selected: they make a new meld,
  // like + New meld
  $('table').addEventListener('click', (e) => {
    if (!myTurn() || !work || !selected.size || Date.now() - dragEndedAt <= 300) return;
    if (e.target.closest('.meld, .chip, button, #cashout, #msg')) return;
    moveSelected(-1);
  });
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
    if (pickArgs && !$('picker').hidden) pickChip(...pickArgs);
    flash(`Sorted by ${by}`, 700);
  };
  // The same swipe sorts the chip pickers (put one back, Tutor, a pack…) and the bag.
  function swipeSorts(el) {
    let swipe = null, swallowClick = 0;
    el.addEventListener('pointerdown', (e) => { swipe = { x: e.clientX, y: e.clientY }; });
    el.addEventListener('pointerup', (e) => {
      if (!swipe) return;
      const dx = e.clientX - swipe.x, dy = e.clientY - swipe.y;
      swipe = null;
      if (Math.abs(dx) < 50 || Math.abs(dx) < Math.abs(dy) * 1.5) return;
      swallowClick = Date.now();
      setSort(dx < 0 ? 'colour' : 'number');
    });
    el.addEventListener('pointercancel', () => { swipe = null; });
    // the tap that ends a swipe isn't a tap on a chip
    el.addEventListener('click', (e) => { if (Date.now() - swallowClick < 400) e.stopPropagation(); }, true);
  }
  swipeSorts($('hand'));
  swipeSorts($('pickerlist'));
  swipeSorts($('bagchips'));
  swipeSorts($('partnerhand'));

  // ---- Moving a whole meld: drag it (press on it and move) to a new place on the board ----
  // (your turn only; the order goes with your End turn, and your partner sees it in the preview)
  const DRAG_PX = 8; // this far from where you pressed: it's a drag, not a tap
  let hold = null, drag = null, renderPending = false, dragEndedAt = 0;
  function startHold(el, index, e) {
    if (!myTurn() || e.button > 0) return;
    hold = { el, index, x: e.clientX, y: e.clientY };
  }
  function cancelHold() { hold = null; }
  function lift() {
    const { el, index, x, y } = hold;
    $('info').hidden = true; // (a chip's card from holding it goes)
    hold = null;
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
    if (hold && !drag && Math.hypot(e.clientX - hold.x, e.clientY - hold.y) > DRAG_PX) lift(); // pressed and moved: pick the meld up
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
    d.className = `chip ${ch.brick ? 'brick' : act ? 'action' : ch.wild ? 'wild' : ch.c}${ch.enh ? ` enh-${ch.enh}` : ''}${opts.small ? ' sm' : ''}`;
    d.textContent = ch.brick ? RCCatalogue.BRICK.icon : act ? act.icon : ch.wild ? '★' : ch.n;
    if (act) d.title = `${act.name}: ${act.desc}`;
    if (opts.as && ch.wild) { const a = document.createElement('span'); a.className = 'as'; a.textContent = opts.as; d.append(a); }
    if (ch.plus) { const p = document.createElement('span'); p.className = 'plus'; p.textContent = `+${ch.plus}`; d.append(p); }
    if (ch.timer) { const t = document.createElement('span'); t.className = 'timer'; t.textContent = RCCatalogue.TIMER.icon; t.title = `${RCCatalogue.TIMER.name}: ${RCCatalogue.TIMER.desc}`; d.append(t); }
    if (ch.enh) { const e = document.createElement('span'); e.className = 'enh'; e.textContent = ENH_BY_ID[ch.enh].icon; e.title = `${ENH_BY_ID[ch.enh].name}: ${ENH_BY_ID[ch.enh].desc}`; d.append(e); }
    if (opts.sel) d.classList.add('sel');
    if (opts.isNew) d.classList.add('new');
    if (opts.drawn) d.classList.add('drawn');
    if (opts.onHold) tapHold(d, opts.onClick, opts.onHold);
    else if (opts.onClick) d.addEventListener('click', (e) => { e.stopPropagation(); opts.onClick(); });
    if (opts.off) d.classList.add('off');
    return d;
  }
  const ORDER = { r: 0, b: 1, y: 2, k: 3 };
  // chip objects (the bag, pickers) in the hand's order: numbers, then wilds, then action chips
  const sortObjs = (list) => list.slice().sort((x, y) => (x.brick ? 1 : 0) - (y.brick ? 1 : 0) || (x.action ? 1 : 0) - (y.action ? 1 : 0) || (x.wild - y.wild)
    || (sortBy === 'colour' ? (ORDER[x.c] - ORDER[y.c]) || (x.n - y.n) : (x.n - y.n) || (ORDER[x.c] - ORDER[y.c])));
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
    $('aibtn').hidden = S.mode !== 'coop' || !me;
    $('aibtn').textContent = `🤖 AI partner: ${aiOn() ? 'on' : 'off'}`;
    $('aibtn').title = aiOn() ? 'Turn the AI off (you\'ll play alone until a partner joins)' : S.present.includes(partnerRole()) ? 'Your partner\'s seat is taken by a player' : 'Let the AI play your partner\'s seat until someone joins';
    $('blindname').textContent = S.ante >= S.antes ? `♾ Ante ${S.ante + 1} · ${BLINDS[S.blind]}` : `Ante ${S.ante + 1}/${S.antes} · ${BLINDS[S.blind]}`;
    // where you are in the ante: Small, Big, Boss (done, now, to come)
    $('blindpips').innerHTML = BLINDS.map((n, i) => `<i class="${i < S.blind ? 'done' : i === S.blind ? 'now' : ''}${i === 2 ? ' boss' : ''}" title="${n}"></i>`).join('');
    const boss = S.boss && BOSS_BY_ID[S.boss];
    $('bossinfo').textContent = boss ? `${boss.icon} ${boss.name}: ${boss.short || boss.desc}` : S.blind < 2 ? `Boss: ${BOSS_BY_ID[S.bosses[S.ante]].name}` : '';
    const rack = $('rack'); rack.innerHTML = '';
    for (const id of S.rack) {
      const p = POWER_BY_ID[id];
      const d = document.createElement('div'); d.className = 'pchip'; d.textContent = p.icon; d.title = `${p.name}: ${p.desc}`;
      const gt = growthText(id);
      if (gt) { const b = document.createElement('span'); b.className = 'grow'; b.textContent = gt.replace(' points', ''); d.append(b); }
      const off = S.phase === 'combat' && S.combat && S.combat.off === id; // The Heartbreaker
      if (off) { d.classList.add('off'); d.title = `${p.name}: switched off this turn (The Heartbreaker)`; }
      const tag = off ? '💔' : S.permanent.includes(id) ? '🔒' : S.glass[id] ? `⏳${S.glass[id]}` : '';
      if (tag) { const b = document.createElement('span'); b.className = 'ptag'; b.textContent = tag; d.append(b); }
      d.addEventListener('click', () => powerInfo(id));
      rack.append(d);
    }
    $('over').hidden = S.phase !== 'over';
    if (S.phase === 'over') {
      $('overtitle').textContent = S.result === 'victory' ? '🏆 Run complete!' : '🂠 Run over';
      $('overtext').textContent = S.result === 'victory'
        ? `Every target beaten. Keep going in endless: targets grow fast (next boss ${RCCatalogue.target(S.ante + 1, 2, S.diff).toLocaleString()}).`
        : `You reached Ante ${S.ante + 1} · ${BLINDS[S.blind]}${S.endless ? ' in endless' : ''}.`;
      $('endless').hidden = S.result !== 'victory' || !me;
      $('newrun').textContent = 'New run'; $('newrun').onclick = () => socket.emit('newrun');
    }
    renderShop();
    if (!$('bagview').hidden) renderBag();
    if (!c) return;
    $('score').textContent = c.score;
    $('momentum').textContent = `×${c.momentum.toFixed(1)} momentum`;
    $('momentum').classList.toggle('flat', c.momentum <= 1);
    $('target').textContent = c.target;
    // the draws left: a dash each under the Draw button, darkening as they're used
    const pips = $('draws'); pips.innerHTML = '';
    for (let i = 0; i < Math.max(c.drawsMax, c.drawsLeft); i++) { const p = document.createElement('i'); if (i >= c.drawsLeft) p.className = 'used'; pips.append(p); }
    $('draw').title = `${c.drawsLeft} draw${c.drawsLeft === 1 ? '' : 's'} left this combat${c.sleeves ? ' (2 chips each: Chips up Sleeves)' : ''}`;
    // partner
    // The seat row: your partner on the left, the team's power strings on the right (solo: just
    // the power strings; nothing to show, no row). Your partner: a tag (who, how many), then
    // their chips face down, shrinking to fit; tap the row to see them face up on a line of
    // their own underneath (tap the tag or 🙈 to hide).
    const pt = $('partner'); pt.innerHTML = '';
    pt.hidden = !c.partner;
    $('seat').hidden = !c.partner && !S.rack.length;
    const ph = $('partnerhand'); ph.innerHTML = '';
    ph.hidden = !(c.partner && c.partner.hand);
    if (c.partner) {
      const shown = !!c.partner.hand;
      const away = !aiOn() && !S.present.includes(c.partner.role);
      const tag = document.createElement('button'); tag.type = 'button'; tag.className = `ptag2${away ? ' away' : ''}`;
      tag.textContent = `${aiOn() ? '🤖' : '🤝'} ${c.partner.count}`;
      tag.title = `${aiOn() ? 'AI partner' : `Partner${away ? ' (away)' : ''}`}: ${c.partner.count} chips · tap to ${shown ? 'hide' : 'show'} them`;
      tag.addEventListener('click', (e) => { e.stopPropagation(); socket.emit('show'); });
      pt.append(tag);
      const row = document.createElement('div'); row.className = 'prow';
      if (shown) for (const ch of sortObjs(c.partner.hand)) ph.append(chipEl(ch, { small: true, onClick: () => chipInfo(ch), onHold: () => chipInfo(ch) }));
      else for (let k = 0; k < c.partner.count; k++) { const d = document.createElement('div'); d.className = 'chip sm back'; row.append(d); }
      row.addEventListener('click', () => socket.emit('show'));
      if (!shown) pt.append(row); // (face up, they're on their own line underneath)
      const eye = document.createElement('button'); eye.type = 'button'; eye.className = 'peye'; eye.textContent = shown ? '🙈' : '👁';
      eye.title = shown ? 'Hide your partner\'s chips' : 'Show your partner\'s chips';
      eye.addEventListener('click', (e) => { e.stopPropagation(); socket.emit('show'); });
      pt.append(eye);
    }
    const mine = myTurn();
    $('turn').textContent = c.won ? '' : mine ? 'Your turn: lay chips, then End turn (or Draw)' : aiOn() && c.turn === partnerRole() ? '🤖 AI\'s turn: thinking…' : `Partner's turn${preview ? ': arranging…' : ''}`;
    $('turn').classList.toggle('mine', mine);
    // board: yours while you arrange, your partner's preview, or the server's
    const R = rules();
    const boardIds = mine && work ? work.board : preview ? preview.board : c.board.map((m) => m.map((x) => x.id));
    const b = $('board'); b.innerHTML = '';
    b.classList.toggle('arranging', mine); // (melds drag instead of scrolling the page)
    boardIds.forEach((ids, i) => {
      const list = ids.map((id) => chips.get(id)).filter(Boolean);
      const a = RCChips.analyse(list, R);
      const m = document.createElement('div');
      // green / red only while a board is being arranged (yours, or your partner's preview)
      m.className = `meld${mine || preview ? (a.ok ? ' good' : ' bad') : ''}${!mine && preview ? ' preview' : ''}`;
      m.title = a.ok ? { set: 'Set', run: 'Run', flush: list.length >= 5 ? 'Big flush' : 'Flush' }[a.kind] : a.reason;
      const shown = a.ok ? a.display : list.map((ch) => ({ chip: ch, n: ch.n }));
      for (const d of shown) {
        const id = d.chip.id;
        m.append(chipEl(d.chip, { as: d.n, sel: selected.has(id), isNew: mine && work.fromHand.has(id), onHold: () => chipInfo(d.chip), onClick: () => boardTap(id, i) }));
      }
      m.addEventListener('click', () => { if (Date.now() - dragEndedAt > 300) moveSelected(i); });
      m.dataset.index = i;
      if (mine) m.addEventListener('pointerdown', (e) => startHold(m, i, e));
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
    for (const id of sortChips(handIds)) h.append(chipEl(chips.get(id), { sel: selected.has(id), drawn: id === lastDrawn, onHold: () => chipInfo(chips.get(id)), onClick: () => toggle(id) }));
    // peek
    $('peek').hidden = !c.peek;
    if (c.peek) { const pk = $('peek'); pk.innerHTML = '👀 Next in the bag: '; for (const ch of c.peek) pk.append(chipEl(ch, { small: true })); }
    // actions
    const changed = mine && work && (work.hand.length !== c.hand.length || JSON.stringify(work.board) !== JSON.stringify(c.board.map((m) => m.map((x) => x.id))));
    // End turn: off when it's not your go; dimmed (but tappable, to say why) when the board isn't a valid turn
    $('end').disabled = !mine || !work;
    $('end').classList.toggle('dim', !!(mine && work && !checkTurn().ok));
    $('draw').disabled = !mine;
    const backs = Math.max(0, c.hand.length + (c.sleeves ? 2 : 1) - Math.max(c.hand.length, c.maxHand));
    $('drawlabel').textContent = `${c.sleeves ? 'Draw 2' : 'Draw'}${c.drawCost > 1 ? ` (costs ${c.drawCost})` : ''}${backs ? ` · put ${backs} back` : ''}${c.momentum > 1 ? ' · resets momentum' : ''}`;
    $('undo').disabled = !!c.won || !S.canUndo; // (target beaten: no undoing)
    $('reset').hidden = !changed;
    // Pass: only with exactly one chip selected, and it's in your hand
    const passable = mine && work && selected.size === 1 && work.hand.includes([...selected][0]);
    $('pass').hidden = S.mode === 'solo' || !passable;
    $('pass').classList.toggle('dim', c.passesLeft === 0 && !c.freePass);
    $('passcount').textContent = c.freePass ? `free · ${c.passesLeft}` : `${c.passesLeft} left`;
    placePass();
    const sa = selectedAction();
    $('use').hidden = !sa;
    if (sa) {
      const extra = sa.action === 'refresh' ? ` (${sa.others.length} chip${sa.others.length === 1 ? '' : 's'})` : '';
      $('use').textContent = `Use ${ACTION_BY_ID[sa.action].icon} ${ACTION_BY_ID[sa.action].name}${extra}`;
    }
    $('recycle').hidden = !c.canRecycle;
    $('recycle').disabled = !mine;
  }

  // A card explaining something you tapped or held (a power string, a chip, a shop offer).
  let infoAt = 0, infoAct = null;
  function showInfo(icon, name, tier, desc, tierClass, action) {
    $('infotop').textContent = `${icon} ${name}`;
    $('infotier').textContent = tier; $('infotier').className = `tier ${tierClass || ''}`;
    $('infodesc').textContent = desc;
    infoAct = action || null;
    $('infoact').hidden = !infoAct;
    if (infoAct) $('infoact').textContent = infoAct.label;
    $('info').hidden = false;
    infoAt = Date.now();
  }
  // any tap closes it (not the lift of the finger that held something down to open it)
  $('info').addEventListener('click', () => { if (Date.now() - infoAt > 350) $('info').hidden = true; });
  $('infoact').addEventListener('click', (e) => { e.stopPropagation(); const a = infoAct; $('info').hidden = true; if (a) a.fn(); });

  // ---- Score breakdown (tap the score): the scored board by meld type ----
  function showBreakdown() {
    if (!S || !S.combat) return;
    const c = S.combat, R = rules();
    const rows = new Map(); // meld type -> { label, melds, chips, mult, value, order }
    const lv = (t) => (R.levels[t] ? ` · Lv ${R.levels[t]}` : '');
    const KIND = { run3: ['run', 3], run4: ['run', 4], run5: ['run', 5], set3: ['set', 3], set4: ['set', 4], flush: ['flush', 3], bigflush: ['flush', 5] };
    const row = (t) => {
      if (!rows.has(t)) { const [k, n] = KIND[t]; const m = RCChips.typeMult(k, n, R); rows.set(t, { type: t, label: RCChips.TYPE_NAME[t] + lv(t), melds: 0, chips: 0, value: 0, lo: m, hi: m, order: RCChips.TYPES.indexOf(t), used: false }); }
      return rows.get(t);
    };
    // every type, even with none on the board, so you can see what each is worth;
    // flushes are a discovery: listed once one has been played this run
    const seen = S.seen || [];
    for (const t of RCChips.TYPES) if (!['flush', 'bigflush'].includes(t) || seen.includes(t)) row(t);
    for (const m of c.board) {
      const a = RCChips.analyse(m, R);
      if (!a.ok) continue;
      const len = m.length;
      const r = row(RCChips.meldType(a.kind, len));
      const mult = RCChips.typeMult(a.kind, len, R);
      const chipsTotal = RCChips.chipSum(m) + RCChips.typeChips(a.kind, len, R);
      if (!r.used) { r.lo = r.hi = mult; r.used = true; } else { r.lo = Math.min(r.lo, mult); r.hi = Math.max(r.hi, mult); }
      r.melds++; r.chips += chipsTotal; r.value += a.value;
      // what moved it off chips × mult: enhanced chips (*), and/or power strings or the boss (**)
      if (m.some((ch) => ['bonus', 'mult', 'glass'].includes(ch.enh))) r.byChips = true;
      // the same meld without what Bonus, Mult and Glass add (Glass still fits any colour)
      const plain = RCChips.analyse(m.map((ch) => ({ ...ch, enh: ch.enh === 'glass' ? 'plastic' : ['bonus', 'mult'].includes(ch.enh) ? null : ch.enh })), R);
      if (plain.ok && plain.value !== chipsTotal * mult) r.byPowers = true;
    }
    const t = $('bdtable'); t.innerHTML = '';
    // ⓘ: two more columns for the whole run (extra: those cells; blank for the other rows)
    const tr = (cells, cls, extra) => { if (showRun) cells = [...cells, ...(extra || [[''], ['']])]; const x = document.createElement('tr'); if (cls) x.className = cls; for (const [v, k] of cells) { const td = document.createElement(cls === 'head' ? 'th' : 'td'); td.textContent = v; if (k) td.className = k; x.append(td); } t.append(x); };
    tr([['Meld'], ['Melds'], ['Points'], ['Mult'], ['Score']], 'head', [['Played (run)', 'run'], ['Run score', 'run']]);
    // Points are what the melds are really worth; * marks a row where that isn't just
    // chips × mult (an enhanced chip, a power string or the boss changed it)
    let value = 0, anyChips = false, anyPowers = false;
    for (const r of [...rows.values()].sort((a, b) => a.order - b.order)) {
      const marks = [r.byChips ? '*' : '', r.byPowers ? '**' : ''].filter(Boolean).join(' ');
      anyChips = anyChips || !!r.byChips; anyPowers = anyPowers || !!r.byPowers;
      // the run so far: melds of this type played, and what they've scored (the winning boards, plus this board)
      const runPlayed = (S.counts || {})[r.type] || 0, runScore = ((S.scored || {})[r.type] || 0) + r.value;
      tr([[r.label], [r.melds], [r.chips, 'chips'], [r.lo === r.hi ? `×${r.lo}` : `×${r.lo}–${r.hi}`, 'mult'], [`${r.value}${marks ? ` ${marks}` : ''}`]], r.melds || runPlayed ? null : 'none', [[runPlayed, 'run'], [runScore, 'run']]);
      value += r.value;
    }
    tr([['Board'], [''], [''], [''], [value]], 'sum');
    let board = value;
    if (R.multiplier) { board = value * 1.25; tr([['✖ Multiplier'], [''], [''], ['×1.25', 'mult'], [Math.round(board)]]); }
    // the growing power strings: × the board
    for (const { id, x } of R.xs) { board *= x; tr([[`${POWER_BY_ID[id].icon} ${POWER_BY_ID[id].name}`], [''], [''], [`×${x}`, 'mult'], [Math.round(board)]]); }
    if (R.crowd) { const n = [...rows.values()].reduce((a, r) => a + r.melds, 0), x = RCChips.crowdX(R, n); board *= x; tr([[`👥 Crowd (${n} melds)`], [''], [''], [`×${x}`, 'mult'], [Math.round(board)]]); }
    board = Math.round(board);
    tr([['Momentum'], [''], [''], [`×${c.momentum.toFixed(1)}`, 'mult'], [Math.round(board * c.momentum)]]);
    tr([['Score'], [''], [''], [''], [c.score]], 'total');
    if (Math.round(board * c.momentum) !== c.score) tr([['(a draw reset Momentum: the score updates at the next End turn)'], [''], [''], [''], ['']], 'none');
    tr([['Target'], [''], [''], [''], [c.target]]);
    if (anyChips) tr([['* special chips are modifying the score'], [''], [''], [''], ['']], 'note');
    if (anyPowers) tr([['** special powers are modifying the score'], [''], [''], [''], ['']], 'note');
    $('bdrun').setAttribute('aria-pressed', String(showRun));
    $('breakdown').hidden = false;
  }
  $('scorebox').addEventListener('click', showBreakdown);
  $('scorebox').addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') showBreakdown(); });
  $('bdclose').addEventListener('click', () => { $('breakdown').hidden = true; });
  let showRun = false;
  try { showRun = localStorage.getItem('rc-bdrun') === '1'; } catch {}
  $('bdrun').addEventListener('click', (e) => {
    e.stopPropagation();
    showRun = !showRun;
    try { localStorage.setItem('rc-bdrun', showRun ? '1' : '0'); } catch {}
    $('bdrun').setAttribute('aria-pressed', String(showRun));
    showBreakdown();
  });
  $('breakdown').addEventListener('click', (e) => { if (e.target === $('breakdown')) $('breakdown').hidden = true; });

  // ---- The bag: power strings along the top, then the chips ----
  // In a combat, tap the title to switch between what's left in the bag and the full bag
  // (every chip, in play or not). pick: { title, ok(chip) → reason | null, onPick(id) }.
  let bagFull = false, bagPick = null;
  function openBag(pick = null) {
    bagPick = pick;
    bagFull = false;
    $('bagview').hidden = false;
    renderBag();
  }
  function closeBag() { $('bagview').hidden = true; bagPick = null; }
  $('bagclose').addEventListener('click', closeBag);
  $('bagview').addEventListener('click', (e) => { if (e.target === $('bagview')) closeBag(); });
  $('bagtitle').addEventListener('click', () => { if (S && S.combat && !bagPick) { bagFull = !bagFull; renderBag(); } });
  function renderBag() {
    if (!S) return;
    const pw = $('bagpowers'); pw.innerHTML = '';
    for (const id of S.rack) {
      const p = POWER_BY_ID[id];
      const d = document.createElement('div'); d.className = `pstring ${p.rarity}`;
      d.innerHTML = '<span class="i"></span><span class="n"></span>';
      d.children[0].textContent = p.icon; d.children[1].textContent = p.name;
      d.addEventListener('click', () => powerInfo(id));
      pw.append(d);
    }
    if (!S.rack.length) { const e = document.createElement('div'); e.className = 'none'; e.textContent = 'No power strings yet'; pw.append(e); }
    const inCombat = !!S.combat && !bagPick;
    const list = inCombat && !bagFull ? S.combat.left : S.bag;
    $('bagtitle').classList.toggle('toggle', inCombat);
    $('bagtitle').innerHTML = '';
    const t = document.createElement('b');
    t.textContent = inCombat ? (bagFull ? `👜 Full bag · ${S.bag.length} chips` : `👜 ${list.length} left in the bag`) : `👜 Your bag · ${S.bag.length} chips${S.bagType && RCCatalogue.BAG_BY_ID[S.bagType] ? ` · started as ${RCCatalogue.BAG_BY_ID[S.bagType].icon} ${RCCatalogue.BAG_BY_ID[S.bagType].name}` : ''}`;
    $('bagtitle').append(t);
    const k = document.createElement('small');
    k.textContent = `${inCombat ? (bagFull ? 'every chip, in play or not · tap for what\'s left · ' : 'tap for the full bag · ') : ''}swipe to sort by ${sortBy === 'colour' ? 'number →' : '← colour'}`;
    $('bagtitle').append(k);
    $('bagprompt').hidden = !bagPick;
    $('bagprompt').textContent = bagPick ? bagPick.title : '';
    const box = $('bagchips'); box.innerHTML = '';
    for (const ch of sortObjs(list)) {
      const why = bagPick && bagPick.ok ? bagPick.ok(ch) : null;
      box.append(chipEl(ch, {
        small: true, off: !!why, onHold: () => chipInfo(ch),
        onClick: bagPick ? () => { if (why) return flash(esc(why), 1500); const p = bagPick; closeBag(); p.onPick(ch.id); } : () => chipInfo(ch),
      }));
    }
    $('bagchips').classList.toggle('picking', !!bagPick);
  }

  // ---- Shop: what your partner is looking at, and what they buy ----
  const PARTNER_FOCUS_MS = 6000;
  let partnerFocus = null, myFocus = null, myFocusAt = 0;
  function focusSlot(key) {
    if (key === myFocus && Date.now() - myFocusAt < 2000) return;
    myFocus = key; myFocusAt = Date.now();
    socket.emit('shop-focus', key);
  }
  socket.on('shop-focus', (m) => {
    partnerFocus = m.slot ? { slot: m.slot, until: Date.now() + PARTNER_FOCUS_MS } : null;
    if (S && S.phase === 'shop') renderShop();
    setTimeout(() => { if (partnerFocus && Date.now() >= partnerFocus.until) { partnerFocus = null; if (S && S.phase === 'shop') renderShop(); } }, PARTNER_FOCUS_MS + 50);
  });
  // a pop-up for what your partner just got in the shop
  function partnerBought(e) {
    const name = aiOn() ? 'The AI' : 'Your partner';
    const chipText = (ch) => (ch.action ? `${ACTION_BY_ID[ch.action].icon} ${ACTION_BY_ID[ch.action].name}` : ch.wild ? '★ Wild' : `${RCChips.COLOR_NAME[ch.c]} ${ch.n}`) + (ch.enh ? ` ${ENH_BY_ID[ch.enh].icon} ${ENH_BY_ID[ch.enh].name}` : '');
    let html = null;
    if (e.type === 'bought') { const p = POWER_BY_ID[e.id]; html = `${name} bought<br><b>${p.icon} ${p.name}</b><br><small>${esc(p.desc)}</small>`; }
    else if (e.type === 'levelup' && e.meld === 'all') html = `${name} levelled up<br><b>⏫ Every meld type +1</b><br><small>+${RCChips.LEVEL.mult} mult, +${RCChips.LEVEL.chips} points each</small>`;
    else if (e.type === 'levelup') html = `${name} levelled up<br><b>⬆ ${RCChips.TYPE_NAME[e.meld]} · Lv ${e.level}</b><br><small>+${RCChips.LEVEL.mult} mult, +${RCChips.LEVEL.chips} points</small>`;
    else if (e.type === 'sold') { const p = POWER_BY_ID[e.id]; html = `${name} sold<br><b>${p.icon} ${p.name}</b>`; }
    else if (e.type === 'added') html = `${name} added to the bag<br><b>${chipText(e.chip)}</b>`;
    else if (e.type === 'service') {
      const x = RCCatalogue.SERVICE_BY_ID[e.kind];
      html = e.kind === 'morph' ? `${name} used ${x.icon} ${x.name}<br><b>${e.chips.length} chip${e.chips.length === 1 ? '' : 's'} changed</b>`
        : `${name} used ${x.icon} ${x.name}<br><b>${e.kind === 'remove' ? 'took out ' : e.kind === 'duplicate' ? 'copied ' : ''}${chipText(e.chip)}</b>`;
    }
    if (html) { flash(html, 2600); partnerFocus = null; }
  }

  // ---- Shop: 2 power strings, 2 chip packs, 2 services. Tap to buy, hold for details ----
  let myPack = null; // the pack you just opened: show its chips when they arrive
  function renderShop() {
    if (S.phase !== 'combat') { $('undo').disabled = true; $('pass').hidden = true; } // (only in a combat)
    const sh = S.shop;
    const el = $('shop');
    el.hidden = S.phase !== 'shop' || !sh;
    if (el.hidden) { myPack = null; return; }
    const nextBlind = (S.blind + 1) % 3, nextAnte = S.ante + (S.blind === 2 ? 1 : 0);
    const nb = nextBlind === 2 ? BOSS_BY_ID[S.bosses[nextAnte]] : null;
    el.innerHTML = '';
    const h = (tag, text, parent = el, cls) => { const x = document.createElement(tag); if (text !== undefined) x.textContent = text; if (cls) x.className = cls; parent.append(x); return x; };
    const head = h('div', undefined, el, 'shophead');
    h('h2', 'Shop', head); h('span', `🪙 ${S.coins}`, head, 'coins');
    h('div', interestLine(S.coins), el, 'interest');
    h('div', `Next: ${BLINDS[nextBlind]} · target ${RCCatalogue.target(nextAnte, nextBlind, S.diff).toLocaleString()}${nb ? ` · ${nb.icon} ${nb.name}: ${bossText(nb, nextAnte)}` : ''}`, el, 'nextup');
    h('div', `Tap to buy · hold for details${RCCatalogue.PRICES_ON ? '' : ' · everything is free for now'}`, el, 'hint');
    const cost = (n) => `🪙 ${RCCatalogue.price(n)}`;
    // a square offer: icon, name, price (or "Sold" / "Used")
    // price: what it costs (dimmed, and a tap says so, when you can't afford it)
    const offer = (parent, icon, name, sub, { tap, hold, done, tier, key, price }) => {
      const watched = key && partnerFocus && partnerFocus.slot === key && Date.now() < partnerFocus.until;
      const poor = !done && price !== undefined && RCCatalogue.price(price) > S.coins;
      if (poor) tap = () => flash(`Not enough coins: it costs 🪙 ${RCCatalogue.price(price)}, you have 🪙 ${S.coins}`, 1800);
      const b = h('div', undefined, parent, `offer${done ? ' done' : ''}${poor ? ' poor' : ''}${tier ? ` ${tier}` : ''}${watched ? ' partner-focus' : ''}`);
      h('div', icon, b, 'icon'); h('div', name, b, 'name'); h('div', done || sub, b, 'sub');
      if (watched) h('div', `👀 ${aiOn() ? 'AI' : 'Partner'}`, b, 'watcher');
      if (key) b.addEventListener('pointerdown', () => focusSlot(key));
      tapHold(b, done ? null : tap, hold);
    };
    const section = (title) => { h('h3', title); return h('div', undefined, el, 'offers'); };

    const full = S.rack.length >= S.rackSlots;
    const pr = section(`Power strings · ${S.rack.length}/${S.rackSlots}`);
    sh.power.forEach((id, i) => {
      if (!id) return offer(pr, '✓', 'Bought', '', { done: 'Sold', hold: () => {}, key: `power${i}` });
      if (id === RCCatalogue.LEVELALL.id) {
        const L = RCCatalogue.LEVELALL;
        const buy = () => socket.emit('buy', { i });
        return offer(pr, L.icon, L.name, cost(L.cost), { key: `power${i}`, price: L.cost, tier: 'rare', tap: buy, hold: () => showInfo(L.icon, L.name, 'meld levels', L.desc, 'rare', { label: `Buy · ${cost(L.cost)}`, fn: buy }) });
      }
      if (id === RCCatalogue.LEVELUP.id) {
        const L = RCCatalogue.LEVELUP;
        const pick = () => pickFrom(`${L.icon} Level up which meld type? (+${RCChips.LEVEL.mult} mult, +${RCChips.LEVEL.chips} points)`,
          RCChips.TYPES.map((t) => ({ label: `${RCChips.TYPE_NAME[t]} · Lv ${S.levels[t] || 0} → ${(S.levels[t] || 0) + 1}`, value: t })),
          (type) => socket.emit('buy', { i, type }));
        const lc = sh.freeLevelUps ? 0 : L.cost;
        return offer(pr, L.icon, L.name, lc ? cost(lc) : 'Free', { key: `power${i}`, price: lc, tier: 'uncommon', tap: pick, hold: () => showInfo(L.icon, L.name, 'meld level', L.desc, 'uncommon', { label: `Pick a meld type · ${lc ? cost(lc) : 'free'}`, fn: pick }) });
      }
      const p = POWER_BY_ID[id];
      const fl = (sh.flags || [])[i] || {};
      const tagged = `${fl.permanent ? '🔒 ' : ''}${fl.glass ? '⏳ ' : ''}`;
      const buy = () => (full ? flash(`Your power strings are full (${S.rackSlots}): open the bag and tap one to sell it`, 2500) : socket.emit('buy', i));
      offer(pr, p.icon, tagged + p.name, cost(p.cost), { key: `power${i}`, price: p.cost, tier: p.rarity, tap: buy, hold: () => powerInfo(id, { label: `Buy · ${cost(p.cost)}`, fn: buy }, fl) });
    });
    // a bag's starter pack (the first shop): free, one of exactly these
    if (sh.starter) {
      const St = RCCatalogue.STARTER, st = sh.starter;
      const pick = () => (full ? flash(`Your power strings are full (${S.rackSlots}): open the bag and tap one to sell it`, 2500)
        : pickFrom(`${St.icon} ${St.name}: pick one, free`, st.options.map((id, k) => { const x = POWER_BY_ID[id]; return { label: `${x.icon} ${x.name} · ${x.rarity}: ${x.desc}`, value: k }; }), (k) => socket.emit('starter', k)));
      if (st.taken) offer(pr, St.icon, St.name, '', { done: 'Taken', hold: () => {}, key: 'starter' });
      else offer(pr, St.icon, St.name, 'Free · pick 1', { key: 'starter', tier: 'rare', price: 0, tap: pick,
        hold: () => showInfo(St.icon, St.name, 'free pack', `${St.desc}\n\n${st.options.map((id) => `${POWER_BY_ID[id].icon} ${POWER_BY_ID[id].name}: ${POWER_BY_ID[id].desc}`).join('\n')}`, 'rare', { label: 'Pick one · free', fn: pick }) });
    } else if (!sh.power.length) h('div', 'Nothing left to offer.', pr, 'none');

    const pk = sh.packs.length ? section('Packs') : null;
    sh.packs.forEach((p, i) => {
      const power = p.kind === 'power';
      const P = power ? RCCatalogue.POWERBAG : RCCatalogue.PACK;
      const n = p.big ? RCCatalogue.BIG_PACK.options : 3, price = RCCatalogue.packCost(P, p.big);
      const name = `${p.big ? 'Big ' : ''}${P.name}`;
      const info = () => (power
        ? showInfo(P.icon, name, p.big ? 'big power pack' : 'power pack', `Pick 1 of ${n} power strings (rolled like the shop's: common, uncommon, rare). Needs a free slot.`, 'rare')
        : showInfo(P.icon, name, p.big ? 'big chip pack' : 'chip pack', `Open it and pick ${p.big ? RCCatalogue.BIG_PACK.chipPicks : 1} of ${n} chips to add to your bag: enhanced chips, wilds or action chips. Hold a chip inside to see what it does.`, p.big ? 'rare' : 'uncommon'));
      const tier = p.big ? 'rare' : undefined;
      if (p.taken) return offer(pk, P.icon, name, '', { done: 'Opened', hold: info, key: `pack${i}`, tier });
      if (p.options) return offer(pk, P.icon, name, p.got && p.got.length ? 'Open: pick 1 more' : `Open: pick ${p.kind === 'chip' && p.big ? RCCatalogue.BIG_PACK.chipPicks : 'one'}`, { tap: () => showPack(i), hold: info, key: `pack${i}`, tier });
      offer(pk, P.icon, name, cost(price), { price, tier, tap: () => { myPack = i; socket.emit('open-pack', i); }, hold: info, key: `pack${i}` });
    });

    const sv = sh.services.length ? section('Services') : null;
    sh.services.forEach((o, i) => {
      const x = RCCatalogue.SERVICE_BY_ID[o.id];
      const names = (list) => list.map((e) => `${ENH_BY_ID[e].icon} ${ENH_BY_ID[e].name}`).join(' or ');
      const desc = o.enh ? `${x.desc} On offer: ${names(o.enh)}${o.enhAction && o.enhAction.length ? `; for an action chip, ${names(o.enhAction)}` : ''}.` : x.desc;
      offer(sv, x.icon, x.name, cost(x.cost), { key: `svc${i}`, price: x.cost, done: o.used ? 'Used' : null, tap: () => useService(i), hold: () => showInfo(x.icon, x.name, 'service', `${desc} Pick from ${o.deal.length} random chips from your bag (the same ones each time you open it).`, '') });
    });

    const end = h('div', undefined, el, 'shopfoot');
    const btn = (text, fn, cls) => { const b = h('button', text, end, cls); b.type = 'button'; b.addEventListener('click', fn); return b; };
    btn(`🎲 Reroll · 🪙 ${sh.rerollCost}`, () => (sh.rerollCost > S.coins ? flash(`Not enough coins: a reroll is 🪙 ${sh.rerollCost}`, 1600) : socket.emit('reroll')), 'small').disabled = !!sh.noReroll;
    btn('👜 Bag', () => openBag());
    const ready = me && sh.ready[me];
    const nx = btn(ready ? 'Waiting for your partner…' : 'Next combat ▶', () => socket.emit('next'), 'primary');
    nx.disabled = !!ready;

    // the pack you opened has its chips: show them
    if (myPack !== null && sh.packs[myPack] && sh.packs[myPack].options) { const i = myPack; myPack = null; if (!sh.packs[i].taken) showPack(i); }
  }
  // Interest: what you'll get for the coins you keep, and how far to the next coin.
  function interestLine(coins) {
    const I = RCCatalogue.INTEREST, max = RCCatalogue.interestMax(S ? S.rack : []), now = RCCatalogue.interest(coins, max);
    if (now >= max) return `🏦 Keep 🪙 ${coins}: +${now} interest when you win (the most there is)`;
    const more = I.per * (now + 1) - coins;
    return `🏦 Keep 🪙 ${coins}: +${now} interest when you win · ${more} more for +${now + 1}`;
  }
  function showPack(i) {
    const p = S.shop.packs[i];
    if (!p || !p.options || p.taken) return;
    if (p.kind === 'power') {
      const B = RCCatalogue.POWERBAG;
      return pickFrom(`${B.icon} ${p.big ? 'Big ' : ''}Power Pack: pick one of ${p.options.length} power strings`, p.options.map((o, k) => {
        const x = POWER_BY_ID[o.power];
        return { label: `${x.icon} ${x.name} · ${x.rarity}${o.permanent ? ' · 🔒 permanent' : ''}${o.glass ? ` · ⏳ glass (breaks after ${RCCatalogue.GLASS_LIFE} combats)` : ''}: ${x.desc}`, value: k };
      }), (k) => (S.rack.length >= S.rackSlots
        ? flash(`Your power strings are full (${S.rackSlots}): sell one first (open the bag and tap it), then open this again`, 3000)
        : socket.emit('pick-pack', { i, k })));
    }
    // a Big Chip Pack: pick 2 (it reopens after the first, without the one taken)
    const left = p.big ? RCCatalogue.BIG_PACK.chipPicks - (p.got || []).length : 1;
    const opts = p.options.map((o, k) => ({ id: -1 - k, ...o })).filter((o) => !(p.got || []).includes(-1 - o.id));
    pickChip(`${RCCatalogue.PACK.icon} ${p.big ? `Big Chip Pack: pick ${left} more` : 'Pick one'} of ${opts.length} for your bag · hold to see what it does`, opts, (id) => { if (left > 1) myPack = i; socket.emit('pick-pack', { i, k: -1 - id }); });
  }
  // Morph: every chip of its deal with ▲ / ▼ (each by 1 at most), then Morph to change them all.
  function useMorph(i, o, x) {
    const deal = sortObjs((o.deal || []).map((id) => S.bag.find((c) => c.id === id)).filter(Boolean));
    const dirs = {};
    const draw = () => {
      $('pickerclose').hidden = false;
      const n = Object.keys(dirs).length;
      $('pickertitle').textContent = `${x.icon} Morph: ▲ / ▼ any of these by 1 · ${n} changed`;
      const box = $('pickerlist'); box.innerHTML = ''; box.classList.add('chips');
      for (const ch of deal) {
        const now = dirs[ch.id] ? RCCatalogue.morphed(ch, dirs[ch.id]) : ch;
        const col = document.createElement('div'); col.className = `morphcol${dirs[ch.id] ? ' changed' : ''}`;
        const arrow = (t, dir) => {
          const b = document.createElement('button'); b.type = 'button'; b.textContent = t;
          b.className = dirs[ch.id] === dir ? 'on' : '';
          b.addEventListener('click', () => { if (dirs[ch.id] === dir) delete dirs[ch.id]; else dirs[ch.id] = dir; draw(); });
          return b;
        };
        col.append(arrow('▲', 1), chipEl(now, { onHold: () => chipInfo(now), onClick: () => chipInfo(now) }), arrow('▼', -1));
        box.append(col);
      }
      const go = document.createElement('button'); go.type = 'button'; go.className = 'primary morphgo';
      go.textContent = n ? `${x.icon} Morph ${n} chip${n === 1 ? '' : 's'} · 🪙 ${x.cost}` : 'Pick ▲ or ▼ on a chip';
      go.disabled = !n;
      go.addEventListener('click', () => {
        if (x.cost > S.coins) return flash(`Not enough coins: Morph is 🪙 ${x.cost}`, 1600);
        $('picker').hidden = true; box.classList.remove('chips');
        socket.emit('service', { i, changes: dirs });
      });
      box.append(go);
      $('picker').hidden = false;
    };
    pickArgs = null;
    draw();
  }
  // A service: pick a chip from its deal (14 random chips from the bag, the same each time you
  // open it this visit), then (for Enhance) the enhancement.
  function useService(i) {
    const o = S.shop.services[i];
    const x = RCCatalogue.SERVICE_BY_ID[o.id];
    const send = (id, arg) => socket.emit('service', { i, id, arg });
    if (o.id === 'morph') return useMorph(i, o, x);
    const verbs = { remove: 'take out of the bag for good', duplicate: 'copy', enhance: 'enhance' };
    const ok = {
      remove: () => (S.bag.length <= S.minBag ? `The bag can't go under ${S.minBag} chips` : null),
      enhance: (ch) => (enhFor(ch).length ? null : 'Nothing on offer fits that chip'),
    }[o.id];
    const enhFor = (ch) => ((ch.action ? o.enhAction : o.enh) || []).filter((e) => RCCatalogue.enhFits(e, ch));
    const deal = (o.deal || []).map((id) => S.bag.find((c) => c.id === id)).filter(Boolean);
    pickChip(`${x.icon} ${x.name}: tap one of these ${deal.length} to ${verbs[o.id]} · hold to see it`, deal, (id) => {
      const ch = S.bag.find((c) => c.id === id);
      const why = ok && ok(ch);
      if (why) return flash(why, 2500);
      if (o.id === 'enhance') return pickFrom(`${x.icon} Enhance with…`, enhFor(ch).map((e) => ({ label: `${ENH_BY_ID[e].icon} ${ENH_BY_ID[e].name}: ${ENH_BY_ID[e].desc}`, value: e })), (e) => send(id, e));
      send(id);
    });
  }
})();
