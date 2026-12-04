// The Pages splash: Rummy Club only for now (the others are coming). Continue the saved run,
// or pick a starting bag and a difficulty: a difficulty opens on a bag once the one before it
// has been won with that bag (saved in this browser, see rummy/save.js).
(() => {
  const $ = (id) => document.getElementById(id);
  const PANELS = { '#rc': 'rc', '#rcbag': 'rcbag', '#rcdiff': 'rcdiff' };
  const PARENT = { rc: '', rcbag: '#rc', rcdiff: '#rcbag' };
  const showPanel = () => {
    const want = PANELS[location.hash] || 'home';
    for (const p of document.querySelectorAll('[data-panel]')) p.hidden = p.dataset.panel !== want;
    if (want === 'rc') showContinue();
  };
  addEventListener('hashchange', showPanel);
  for (const b of document.querySelectorAll('[data-go]')) b.addEventListener('click', () => { location.hash = b.dataset.go; });
  for (const b of document.querySelectorAll('[data-back]')) {
    b.addEventListener('click', () => {
      history.replaceState(null, '', location.pathname + PARENT[b.closest('[data-panel]').dataset.panel]);
      showPanel();
    });
  }

  const Cat = self.RCCatalogue, Save = self.RCSave;
  const LEVELS = Cat.DIFFICULTIES.length;
  const play = (p) => { location.href = `rummy/?${new URLSearchParams({ room: 'LOCAL', mode: 'solo', ...p })}`; };

  // Continue: the saved run, if there is one
  function showContinue() {
    const run = Save.runSummary();
    const b = $('rccontinue');
    b.hidden = !run;
    $('rcreplace').hidden = !run;
    if (!run) return;
    const bag = Cat.BAG_BY_ID[run.bag], d = Cat.DIFFICULTIES[run.diff];
    const where = run.phase === 'over' ? 'run over' : `Ante ${run.ante + 1} · ${Cat.BLINDS[run.blind]}`;
    b.innerHTML = '';
    b.append('Continue run');
    const s = document.createElement('small'); s.className = 'cont';
    s.textContent = `${bag ? `${bag.icon} ${bag.name}` : ''} · ${d ? `${d.icon} ${d.name}` : ''} · ${where}`;
    b.append(s);
    b.onclick = () => play({ resume: '1', bag: run.bag, diff: String(run.diff) });
  }

  const option = (item, extra) => {
    const x = document.createElement('button');
    x.type = 'button'; x.className = 'bag-option';
    x.innerHTML = '<span class="bag-icon"></span><span class="bag-text"><b></b><small></small></span>';
    x.querySelector('.bag-icon').textContent = item.icon;
    x.querySelector('b').textContent = item.name;
    x.querySelector('small').textContent = extra || item.desc;
    return x;
  };
  $('rcnew').addEventListener('click', () => {
    const list = $('rcbags');
    list.innerHTML = '';
    for (const bag of Cat.BAGS) {
      const x = option(bag);
      x.addEventListener('click', () => showDiffs(bag));
      list.append(x);
    }
    location.hash = 'rcbag';
  });
  // the difficulties for a bag: open ones to play, the rest locked until the one before is won
  function showDiffs(bag) {
    const dl = $('rcdiffs');
    dl.innerHTML = '';
    const best = Save.wins()[bag.id] ?? -1;
    Cat.DIFFICULTIES.forEach((d, i) => {
      const open = Save.unlocked(bag.id, i, LEVELS);
      const y = option(d, open ? (i ? `${d.desc}${i > 1 ? ' And all the above.' : ''}` : d.desc) : `Win ${Cat.DIFFICULTIES[i - 1].name} with ${bag.name} to open this.`);
      y.classList.add(`diff-${i}`);
      const tag = document.createElement('span');
      if (!open) { y.classList.add('locked'); y.disabled = true; tag.className = 'lock'; tag.textContent = '🔒'; }
      else if (i <= best) { tag.className = 'won'; tag.textContent = '🏆'; tag.title = 'Won with this bag'; }
      y.append(tag);
      if (open) y.addEventListener('click', () => play({ bag: bag.id, diff: String(i) }));
      dl.append(y);
    });
    location.hash = 'rcdiff';
  }
  showPanel();
})();
