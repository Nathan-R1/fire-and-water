// The app's splash: host or join, then pick a game and its options. Each step is a #hash,
// so the browser's back button steps back too. Hosting asks the server for a fresh code;
// joining asks which game a code belongs to.
(() => {
  const $ = (id) => document.getElementById(id);
  const CODE_RE = /^[A-Z0-9]{4,8}$/;
  const PANELS = { '#host': 'host', '#fw': 'fw', '#bb': 'bb', '#rc': 'rc' };
  const PARENT = { host: '', fw: '#host', bb: '#host', rc: '#host' };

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

  // Host: reserve a code for the game, then open it.
  for (const b of document.querySelectorAll('[data-start]')) {
    b.addEventListener('click', async () => {
      b.disabled = true;
      try {
        const res = await fetch('/api/room', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ game: b.dataset.start }) });
        const { code, game } = await res.json();
        const p = new URLSearchParams({ room: code });
        if (b.dataset.mode) p.set('mode', b.dataset.mode);
        location.href = `/${game}/?${p}`;
      } catch {
        b.disabled = false;
        alert('Could not reach the server. Try again.');
      }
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
