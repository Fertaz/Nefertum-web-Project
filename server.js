const http = require('http');
const fs = require('fs');
const path = require('path');

const PORT = process.env.PORT || 3000;
const ROOT = __dirname;

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
  '.png': 'image/png',
  '.json': 'application/json; charset=utf-8',
  '.woff2': 'font/woff2',
  '.woff': 'font/woff'
};

const server = http.createServer((req, res) => {
  let cleanUrl = req.url.split('?')[0].split('#')[0];

  // Gracefully handle prefix mount points like /gesso or /corbel
  if (cleanUrl === '/gesso' || cleanUrl === '/corbel') {
    res.writeHead(301, { Location: cleanUrl + '/' });
    return res.end();
  }

  if (cleanUrl.startsWith('/gesso/')) {
    cleanUrl = cleanUrl.slice(6) || '/';
  } else if (cleanUrl.startsWith('/corbel/')) {
    cleanUrl = cleanUrl.slice(7) || '/';
  }

  let filePath;
  if (cleanUrl === '/admin' || cleanUrl === '/dashboard') {
    filePath = path.join(ROOT, 'admin.html');
  } else if (cleanUrl.startsWith('/admin/') || cleanUrl.startsWith('/dashboard/')) {
    filePath = path.join(ROOT, 'admin.html');
  } else {
    filePath = path.join(ROOT, cleanUrl === '/' ? 'index.html' : cleanUrl);
  }

  // Prevent directory traversal
  const safeRoot = ROOT.endsWith(path.sep) ? ROOT : ROOT + path.sep;
  if (filePath !== ROOT && !filePath.startsWith(safeRoot)) {
    res.statusCode = 403;
    return res.end('Forbidden');
  }

  fs.stat(filePath, (err, stats) => {
    if (err || !stats.isFile()) {
      const ext = path.extname(cleanUrl).toLowerCase();
      if (ext || cleanUrl.startsWith('/assets/')) {
        res.statusCode = 404;
        return res.end('Not Found');
      }
      // SPA fallback
      filePath = path.join(ROOT, 'index.html');
    }
    const ext = path.extname(filePath).toLowerCase();
    res.writeHead(200, {
      'Content-Type': MIME[ext] || 'application/octet-stream',
      'Cache-Control': 'no-cache'
    });
    fs.createReadStream(filePath).pipe(res);
  });
});

if (require.main === module) {
  server.listen(PORT, () => {
    console.log(`Nefertum Luxury Fragrance House running at http://localhost:${PORT}/`);
  });
}

module.exports = server;
