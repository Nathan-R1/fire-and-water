// Just enough of Node's path for code that builds folder names it then doesn't use in the
// browser (express.static folders).
const join = (...parts) => parts.filter(Boolean).join('/').replace(/\/+/g, '/');
module.exports = { join, resolve: join, dirname: (p) => p.replace(/\/[^/]*$/, '') || '/', basename: (p) => p.replace(/^.*\//, ''), sep: '/' };
