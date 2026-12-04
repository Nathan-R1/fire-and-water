// Builds the GitHub Pages site (single player, browser only) into docs/, which GitHub Pages
// serves as it is (Settings → Pages: deploy from the `pages` branch, /docs folder). There's no
// workflow: build and commit docs/ whenever a game changes (npm run pages).
//
//   index.html, splash.js, splash.css, pages.css   the Pages splash (pages/)
//   rummy/            Rummy Club: client, shared rules, save.js, and local.js (its host,
//                     games/rummy-club/pages/local.js, bundled in) in place of socket.io
//   fire-and-water/   Fire & Water: client, shared rules, and local.js (the game's own
//   baggage/          server, index.js, running on the page: pages/<game>.js) in place of socket.io
//
// Run: npm run pages   (./run.sh --pages builds it and serves it locally)

const fs = require('fs');
const path = require('path');
const esbuild = require('esbuild');

const ROOT = path.join(__dirname, '..');
const OUT = path.join(ROOT, 'docs');
const GAMES = path.join(ROOT, 'games');
const STUBS = path.join(ROOT, 'lib', 'local', 'stubs');

// Each game: its folder, where it goes on the site, and the entry that runs it on the page.
const SITE_GAMES = [
  { dir: 'rummy-club', at: 'rummy', entry: path.join(GAMES, 'rummy-club', 'pages', 'local.js'), extra: [['pages/save.js', 'save.js']] },
  { dir: 'fire-and-water', at: 'fire-and-water', entry: path.join(ROOT, 'pages', 'fire-and-water.js') },
  { dir: 'baggage-battle', at: 'baggage', entry: path.join(ROOT, 'pages', 'baggage.js') },
];

// Bundling a game's server code for the browser: the level and belt files are bundled in
// (src/levels.js, server/layouts.js read them from disk), and the server-only packages
// (express, Supabase, path) become stubs. fs is only used by command-line tools.
const forBrowser = {
  name: 'for-browser',
  setup(b) {
    b.onResolve({ filter: /^(express|path|@supabase\/supabase-js)$/ }, (a) => ({ path: path.join(STUBS, a.path === '@supabase/supabase-js' ? 'supabase.js' : `${a.path}.js`) }));
    b.onResolve({ filter: /^fs$/ }, () => ({ path: 'fs', external: true }));
    b.onResolve({ filter: /^\.\/(levels|layouts)$/ }, (a) => {
      const real = path.join(a.resolveDir, `${a.path}.js`);
      const mod = require(real); // (exports DIR and PATTERN: which files, from where)
      return { path: real, namespace: 'bundled-json', pluginData: { dir: mod.DIR, pattern: mod.PATTERN } };
    });
    b.onLoad({ filter: /.*/, namespace: 'bundled-json' }, ({ pluginData: { dir, pattern } }) => {
      const files = fs.readdirSync(dir).filter((f) => pattern.test(f)).sort();
      return { contents: `module.exports = [\n${files.map((f) => `  require(${JSON.stringify(path.join(dir, f))}),`).join('\n')}\n];`, resolveDir: dir, loader: 'js' };
    });
  },
};

const copy = (from, to) => fs.cpSync(from, to, { recursive: true });

// out: where to write the site (the tests build into a temporary folder)
async function build(out = OUT) {
  fs.rmSync(out, { recursive: true, force: true });
  fs.mkdirSync(out, { recursive: true });

  // the splash
  for (const f of ['index.html', 'splash.js', 'pages.css']) copy(path.join(ROOT, 'pages', f), path.join(out, f));
  copy(path.join(ROOT, 'public', 'splash.css'), path.join(out, 'splash.css'));

  // each game: its client as it is, its shared rules, and its server bundled into local.js
  for (const g of SITE_GAMES) {
    const home = path.join(GAMES, g.dir), site = path.join(out, g.at);
    copy(path.join(home, 'public'), site);
    copy(path.join(home, 'shared'), path.join(site, 'shared'));
    for (const [from, to] of g.extra || []) copy(path.join(home, from), path.join(site, to));
    await esbuild.build({
      entryPoints: [g.entry], bundle: true, format: 'iife', platform: 'browser', target: 'es2020',
      outfile: path.join(site, 'local.js'), legalComments: 'none', logLevel: 'warning',
      plugins: [forBrowser],
      define: { __dirname: '"/"', 'process.env.SUPABASE_URL': 'undefined', 'process.env.SUPABASE_SECRET_KEY': 'undefined' },
    });
    const html = path.join(site, 'index.html');
    const page = fs.readFileSync(html, 'utf8');
    const swapped = page.replace('<script src="/socket.io/socket.io.js"></script>', '<script src="local.js"></script>');
    if (swapped === page) throw new Error(`${g.at}/index.html: the socket.io script tag to replace is missing`);
    fs.writeFileSync(html, swapped);
  }

  // GitHub Pages: serve files as they are (no Jekyll)
  fs.writeFileSync(path.join(out, '.nojekyll'), '');

  check(out);
  return out;
}

// Nothing may point at the server or at the site's root: Pages serves from /<repo>/.
function check(out) {
  const bad = [];
  const walk = (dir) => {
    for (const f of fs.readdirSync(dir, { withFileTypes: true })) {
      const p = path.join(dir, f.name);
      if (f.isDirectory()) walk(p);
      else if (/\.(html|css)$/.test(f.name)) {
        const text = fs.readFileSync(p, 'utf8');
        if (/socket\.io/.test(text)) bad.push(`${path.relative(out, p)}: socket.io`);
        if (/(src|href)="\/(?!\/)/.test(text)) bad.push(`${path.relative(out, p)}: a root-absolute path`);
      }
    }
  };
  walk(out);
  if (bad.length) throw new Error(`Pages build:\n  ${bad.join('\n  ')}`);
}

if (require.main === module) build().then((out) => console.log(`Built ${path.relative(ROOT, out)}/`), (e) => { console.error(e.message || e); process.exitCode = 1; });
module.exports = { build, OUT, SITE_GAMES };
