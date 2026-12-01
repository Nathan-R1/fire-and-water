// The app's splash: host or join, then pick a game and its options. Each step is a #hash,
// so the browser's back button steps back too. Hosting asks the server for a fresh code;
// joining asks which game a code belongs to.
(() => {
  const $ = (id) => document.getElementById(id);
  const CODE_RE = /^[A-Z0-9]{4,8}$/;
  const PANELS = { '#host': 'host', '#fw': 'fw', '#bb': 'bb', '#rc': 'rc', '#rcbag': 'rcbag', '#rcdiff': 'rcdiff' };
  const PARENT = { host: '', fw: '#host', bb: '#host', rc: '#host', rcbag: '#rc', rcdiff: '#rcbag' };

  const showPanel = () => {
    const want = PANELS[location.hash] || 'home';
    for (const p of document.querySelectorAll('[data-panel]')) p.hidden = p.dataset.panel !== want;
  };
  addEventListener('hashchange', showPanel);
  showPanel();

  const error = (text) => { $('menuerror').textContent = text; $('menuerror').hidden = !text; };

  $('host').addEventListener('click', () => { location.hash = 'host'; });
  for (const b of document.querySelectorAll('[data-go]')) b.addEventListener('click', () => { location.hash = b.dataset.go; });
  for (const b of document.querySelectorAll('[data-back]')) {
    b.addEventListener('click', () => {
      history.replaceState(null, '', location.pathname + PARENT[b.closest('[data-panel]').dataset.panel]);
      showPanel();
    });
  }

  // Host: reserve a code for the game, then open it (with its options: mode, bag).
  const start = (b) => b.addEventListener('click', async () => {
    b.disabled = true;
    try {
      const res = await fetch('/api/room', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ game: b.dataset.start }) });
      const { code, game } = await res.json();
      const p = new URLSearchParams({ room: code });
      if (b.dataset.mode) p.set('mode', b.dataset.mode);
      if (b.dataset.bag) p.set('bag', b.dataset.bag);
      if (b.dataset.diff) p.set('diff', b.dataset.diff);
      location.href = `/${game}/?${p}`;
    } catch {
      b.disabled = false;
      alert('Could not reach the server. Try again.');
    }
  });
  for (const b of document.querySelectorAll('[data-start]')) start(b);

  // Rummy Club: co-op or solo, then the starting bag, then the difficulty (the lists are the
  // game's own catalogue).
  const option = (item, extra) => {
    const x = document.createElement('button');
    x.type = 'button'; x.className = 'bag-option';
    x.innerHTML = '<span class="bag-icon"></span><span class="bag-text"><b></b><small></small></span>';
    x.querySelector('.bag-icon').textContent = item.icon;
    x.querySelector('b').textContent = item.name;
    x.querySelector('small').textContent = extra || item.desc;
    return x;
  };
  const cat = self.RCCatalogue || { BAGS: [{ id: 'classic', icon: '🎒', name: 'Classic', desc: '' }], DIFFICULTIES: [{ id: 'sofa', icon: '🛋', name: 'Sofa', desc: '' }] };
  for (const b of document.querySelectorAll('[data-rcmode]')) {
    b.addEventListener('click', () => {
      const list = $('rcbags');
      list.innerHTML = '';
      for (const bag of cat.BAGS) {
        const x = option(bag);
        x.addEventListener('click', () => {
          const dl = $('rcdiffs');
          dl.innerHTML = '';
          cat.DIFFICULTIES.forEach((d, i) => {
            const y = option(d, i ? `${d.desc}${i > 1 ? ' And all the above.' : ''}` : d.desc);
            Object.assign(y.dataset, { start: 'rummy', mode: b.dataset.rcmode, bag: bag.id, diff: String(i) });
            y.classList.add(`diff-${i}`);
            start(y);
            dl.append(y);
          });
          location.hash = 'rcdiff';
        });
        list.append(x);
      }
      location.hash = 'rcbag';
    });
  }

  // Join: find out which game has this code.
  $('joincode').addEventListener('input', (e) => { e.target.value = e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ''); });
  $('joinform').addEventListener('submit', async (e) => {
    e.preventDefault();
    const code = $('joincode').value.trim().toUpperCase();
    if (!CODE_RE.test(code)) return error('Room codes are 4–8 letters or numbers.');
    try {
      const { game } = await (await fetch(`/api/room/${code}`)).json();
      if (!game) return error('No game with that code. Check it with your friend.');
      location.href = `/${game}/?room=${code}`;
    } catch {
      error('Could not reach the server. Try again.');
    }
  });
})();
