// Try the GitHub Pages build locally: builds docs/, then serves it at
// http://localhost:4000/fire-and-water/ (the same sub-path as on GitHub Pages, so a
// root-absolute link shows up broken here too). Run: ./run.sh --pages
const http = require('http');
const fs = require('fs');
const path = require('path');
const { build } = require('./build-pages');

const PORT = Number(process.env.PAGES_PORT) || 4000;
const BASE = '/fire-and-water/';
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png' };
build().then((site) => http.createServer((req, res) => {
  const url = decodeURIComponent(req.url.split('?')[0]);
  if (url === '/' || url === BASE.slice(0, -1)) { res.writeHead(302, { location: BASE }); return res.end(); }
  if (!url.startsWith(BASE)) { res.writeHead(404); return res.end('Not found (the site lives under /fire-and-water/)'); }
  let file = path.join(site, url.slice(BASE.length));
  if (!file.startsWith(site)) { res.writeHead(403); return res.end(); }
  if (fs.existsSync(file) && fs.statSync(file).isDirectory()) file = path.join(file, 'index.html');
  if (!fs.existsSync(file)) { res.writeHead(404); return res.end('Not found'); }
  res.writeHead(200, { 'content-type': TYPES[path.extname(file)] || 'application/octet-stream', 'cache-control': 'no-cache' });
  fs.createReadStream(file).pipe(res);
}).listen(PORT, () => console.log(`Pages build: http://localhost:${PORT}${BASE}  (Ctrl+C to stop)`)));
