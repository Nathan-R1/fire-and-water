// Builds the GitHub Pages site (single player, browser only) into docs/, which GitHub Pages
// serves as it is (Settings → Pages: deploy from the `pages` branch, /docs folder). There's no
// workflow: build and commit docs/ whenever the game changes (npm run pages).
//   index.html, splash.js, splash.css, pages.css   the Pages splash (pages/)
//   rummy/                                         Rummy Club's client, its shared rules, and
//     local.js                                     the in-browser host (games/rummy-club/pages/local.js
//                                                  bundled with the server logic) in place of socket.io
// Run: npm run pages   (./run.sh --pages builds it and serves it locally)

const fs = require('fs');
const path = require('path');
const esbuild = require('esbuild');

const ROOT = path.join(__dirname, '..');
const OUT = path.join(ROOT, 'docs');
const RC = path.join(ROOT, 'games', 'rummy-club');

const copy = (from, to) => fs.cpSync(from, to, { recursive: true });

// out: where to write the site (the tests build into a temporary folder)
function build(out = OUT) {
  const OUT = out;
  fs.rmSync(OUT, { recursive: true, force: true });
  fs.mkdirSync(OUT, { recursive: true });

  // the splash
  for (const f of ['index.html', 'splash.js', 'pages.css']) copy(path.join(ROOT, 'pages', f), path.join(OUT, f));
  copy(path.join(ROOT, 'public', 'splash.css'), path.join(OUT, 'splash.css'));

  // Rummy Club: the client as it is, its shared rules, the saves, and the host bundled in
  const rc = path.join(OUT, 'rummy');
  copy(path.join(RC, 'public'), rc);
  copy(path.join(RC, 'shared'), path.join(rc, 'shared'));
  copy(path.join(RC, 'pages', 'save.js'), path.join(rc, 'save.js'));
  esbuild.buildSync({
    entryPoints: [path.join(RC, 'pages', 'local.js')],
    bundle: true, format: 'iife', platform: 'browser', target: 'es2020',
    outfile: path.join(rc, 'local.js'), legalComments: 'none', logLevel: 'warning',
  });
  const html = path.join(rc, 'index.html');
  const page = fs.readFileSync(html, 'utf8');
  const swapped = page.replace('<script src="/socket.io/socket.io.js"></script>', '<script src="local.js"></script>');
  if (swapped === page) throw new Error('rummy/index.html: the socket.io script tag to replace is missing');
  fs.writeFileSync(html, swapped);

  // GitHub Pages: serve files as they are (no Jekyll)
  fs.writeFileSync(path.join(OUT, '.nojekyll'), '');

  check(OUT);
  return OUT;
}

// Nothing may point at the server or at the site's root: Pages serves from /<repo>/.
function check(OUT) {
  const bad = [];
  const walk = (dir) => {
    for (const f of fs.readdirSync(dir, { withFileTypes: true })) {
      const p = path.join(dir, f.name);
      if (f.isDirectory()) walk(p);
      else if (/\.(html|css)$/.test(f.name)) {
        const text = fs.readFileSync(p, 'utf8');
        if (/socket\.io/.test(text)) bad.push(`${path.relative(OUT, p)}: socket.io`);
        if (/(src|href)="\/(?!\/)/.test(text)) bad.push(`${path.relative(OUT, p)}: a root-absolute path`);
      }
    }
  };
  walk(OUT);
  if (bad.length) throw new Error(`Pages build:\n  ${bad.join('\n  ')}`);
}

if (require.main === module) console.log(`Built ${path.relative(ROOT, build())}/`);
module.exports = { build, OUT };
