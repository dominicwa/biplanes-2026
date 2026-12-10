// The Biplanes 2026 server: online matches over WebSocket (/ws), the scoreboard (/api/scoreboard)
// and, if it has been built, the game itself, so one container is the whole stack.
//
//   PORT              where to listen (default 8787)
//   DB_PATH           the scoreboard's SQLite file (default ./data/biplanes.db)
//   STATIC_DIR        the built game to serve (default ../dist; nothing is served if it's missing)
//   ALLOWED_ORIGINS   pages allowed to connect, comma-separated (default: any)

import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { extname, join, normalize, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { WebSocketServer } from 'ws';
import { openDb } from './db.js';
import { makeLobby } from './lobby.js';
import { MODES } from '../src/config.js';
import { VERSION } from '../src/version.js';

const here = fileURLToPath(new URL('.', import.meta.url));

export function startServer({
  port = +(process.env.PORT || 8787),
  dbPath = process.env.DB_PATH || join(here, 'data', 'biplanes.db'),
  staticDir = process.env.STATIC_DIR || join(here, '..', 'dist'),
  origins = (process.env.ALLOWED_ORIGINS || '').split(',').map((s) => s.trim()).filter(Boolean),
  log = (...a) => console.log(new Date().toISOString(), ...a),
} = {}) {
  const db = openDb(dbPath);
  const lobby = makeLobby({ db, log });
  const root = resolve(staticDir);
  const serveGame = existsSync(join(root, 'index.html'));
  const types = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.svg': 'image/svg+xml', '.json': 'application/json', '.webmanifest': 'application/manifest+json' };

  const json = (res, code, body) => {
    res.writeHead(code, { 'content-type': 'application/json', 'access-control-allow-origin': '*', 'cache-control': 'no-store' });
    res.end(JSON.stringify(body));
  };

  const http = createServer(async (req, res) => {
    const url = new URL(req.url, 'http://x');
    if (req.method !== 'GET' && req.method !== 'HEAD') { res.writeHead(405).end(); return; }
    if (url.pathname === '/healthz') { json(res, 200, { ok: true }); return; }
    if (url.pathname === '/api/status') { json(res, 200, { version: VERSION, ...lobby.stats }); return; }
    if (url.pathname === '/api/scoreboard') {
      const mode = url.searchParams.get('mode');
      if (mode && !MODES.some((m) => m.id === mode)) { json(res, 400, { error: 'unknown mode' }); return; }
      try { json(res, 200, db.scoreboard(mode)); } catch (e) { log('scoreboard:', e.message); json(res, 500, { error: 'scoreboard unavailable' }); }
      return;
    }
    if (!serveGame) { res.writeHead(404, { 'content-type': 'text/plain' }).end('Biplanes 2026 server ' + VERSION); return; }
    const path = normalize(decodeURIComponent(url.pathname)).replace(/^(\.\.[/\\])+/, '');
    const file = join(root, path.endsWith('/') ? path + 'index.html' : path);
    if (!file.startsWith(root)) { res.writeHead(403).end(); return; }
    try {
      let body = await readFile(file);
      // the game served from here plays online here
      if (file.endsWith('index.html')) body = body.toString().replace(/<meta name="biplanes-server"[^>]*>/, '').replace('</head>', '<meta name="biplanes-server" content="">\n</head>');
      res.writeHead(200, { 'content-type': types[extname(file)] || 'application/octet-stream', 'cache-control': 'no-cache' });
      res.end(body);
    } catch {
      res.writeHead(404).end('not found');
    }
  });

  const wss = new WebSocketServer({ noServer: true, maxPayload: 4096 });
  http.on('upgrade', (req, socket, head) => {
    const { pathname } = new URL(req.url, 'http://x');
    if (pathname !== '/ws' || (origins.length && !origins.includes(req.headers.origin))) { socket.destroy(); return; }
    wss.handleUpgrade(req, socket, head, (ws) => {
      const pilot = lobby.connect({ send: (s) => ws.readyState === 1 && ws.send(s), close: () => ws.close() });
      let last = Date.now();
      ws.on('message', (data) => { last = Date.now(); pilot.message(String(data)); });
      ws.on('close', () => { clearInterval(idle); pilot.close(); });
      ws.on('error', () => ws.terminate());
      // the game pings every couple of seconds: a pilot gone quiet has gone
      const idle = setInterval(() => { if (Date.now() - last > 20000) ws.terminate(); }, 5000);
    });
  });

  const pump = setInterval(() => lobby.pump(), 1000 / 60);
  return new Promise((ok) => http.listen(port, () => {
    log(`Biplanes 2026 server ${VERSION} on port ${http.address().port}${serveGame ? ', serving the game' : ''}`);
    ok({
      port: http.address().port,
      lobby,
      close: () => new Promise((done) => { clearInterval(pump); for (const c of wss.clients) c.terminate(); wss.close(); http.close(() => { db.close(); done(); }); }),
    });
  }));
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const server = await startServer();
  const stop = async () => { await server.close(); process.exit(0); };
  process.on('SIGTERM', stop);
  process.on('SIGINT', stop);
}
