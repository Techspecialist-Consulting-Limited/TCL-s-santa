// Local testing only: npm run dev
// Greetings, settings and photos are kept in the .dev-data folder.
const http = require('http');
const fs = require('fs');
const path = require('path');
const { createStore } = require('./dev-store');

const PORT = Number(process.env.PORT) || 3000;
const ORIGIN = `http://localhost:${PORT}`;
const root = path.join(__dirname, 'public');
const dataDir = process.env.DEV_DATA_DIR || path.join(__dirname, '.dev-data');
const uploads = path.join(dataDir, 'uploads');
fs.mkdirSync(uploads, { recursive: true });
const store = createStore(path.join(dataDir, 'store.json'));

process.env.CREATE_PASSCODE = 'test';
process.env.KV_REST_API_URL = `http://127.0.0.1:${PORT}/_db`;
process.env.KV_REST_API_TOKEN = 'local';
process.env.LOCAL_UPLOAD_DIR = uploads;
const API = { '/api/greetings': require('./api/greetings.js'), '/api/admin': require('./api/admin.js') };

const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css', '.jpg': 'image/jpeg', '.png': 'image/png', '.webp': 'image/webp', '.woff2': 'font/woff2' };

function sendFile(res, base, name) {
  const file = path.join(base, name);
  if (!file.startsWith(base + path.sep)) return res.writeHead(404).end('Not found');
  fs.readFile(file, (err, data) => {
    if (err) return res.writeHead(404).end('Not found');
    res.writeHead(200, { 'Content-Type': TYPES[path.extname(file)] || 'application/octet-stream' });
    res.end(data);
  });
}

http.createServer((req, res) => {
  const url = new URL(req.url, ORIGIN);
  const chunks = [];
  req.on('data', chunk => chunks.push(chunk));
  req.on('end', () => {
    const body = Buffer.concat(chunks).toString();
    if (url.pathname === '/_db/pipeline') return res.end(JSON.stringify(store.pipeline(JSON.parse(body))));
    if (API[url.pathname]) {
      req.query = Object.fromEntries(url.searchParams);
      try { req.body = body ? JSON.parse(body) : {}; } catch { req.body = {}; }
      res.status = code => ((res.statusCode = code), res);
      res.json = data => { res.setHeader('Content-Type', 'application/json'); res.end(JSON.stringify(data)); };
      return API[url.pathname](req, res);
    }
    if (url.pathname.startsWith('/uploads/')) return sendFile(res, uploads, url.pathname.slice('/uploads/'.length));
    const name = url.pathname === '/' ? 'index.html' : url.pathname === '/create' ? 'create.html' : url.pathname.slice(1);
    sendFile(res, root, name);
  });
}).listen(PORT, '127.0.0.1', () => console.log(`Open ${ORIGIN}/create  (passcode: test)`));
