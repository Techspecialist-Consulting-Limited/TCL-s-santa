// Local testing only: node dev-server.js
// Greetings are held in memory and disappear when you stop the server.
const http = require('http');
const fs = require('fs');
const path = require('path');

const PORT = 3000;
const ORIGIN = `http://localhost:${PORT}`;
const root = path.join(__dirname, 'public');
const store = new Map();

process.env.CREATE_PASSCODE = 'test';
process.env.KV_REST_API_URL = `http://127.0.0.1:${PORT}/_db`;
process.env.KV_REST_API_TOKEN = 'local';
const greetings = require('./api/greetings.js');

const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css', '.jpg': 'image/jpeg', '.woff2': 'font/woff2' };

http.createServer((req, res) => {
  const url = new URL(req.url, ORIGIN);
  let body = '';
  req.on('data', chunk => (body += chunk));
  req.on('end', () => {
    if (url.pathname === '/_db/pipeline') {
      const results = JSON.parse(body).map(([command, key, value]) =>
        ({ result: command === 'SET' ? (store.set(key, value), 'OK') : store.get(key) ?? null }));
      return res.end(JSON.stringify(results));
    }
    if (url.pathname === '/api/greetings') {
      req.query = Object.fromEntries(url.searchParams);
      try { req.body = body ? JSON.parse(body) : undefined; } catch { req.body = undefined; }
      res.status = code => ((res.statusCode = code), res);
      res.json = data => { res.setHeader('Content-Type', 'application/json'); res.end(JSON.stringify(data)); };
      return greetings(req, res);
    }
    const name = url.pathname === '/' ? 'index.html' : url.pathname === '/create' ? 'create.html' : url.pathname.slice(1);
    const file = path.join(root, name);
    if (!file.startsWith(root + path.sep)) return res.writeHead(404).end('Not found');
    fs.readFile(file, (err, data) => {
      if (err) return res.writeHead(404).end('Not found');
      res.writeHead(200, { 'Content-Type': TYPES[path.extname(file)] || 'application/octet-stream' });
      res.end(data);
    });
  });
}).listen(PORT, '127.0.0.1', () => console.log(`Open ${ORIGIN}/create  (passcode: test)`));
