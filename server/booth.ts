#!/usr/bin/env node
// The booth server. Runs on the demo laptop, needs no internet.
//   npm run booth            serves the built game on port 4321
//   PORT=8080 npm run booth  another port
// The build bundles this file to dist/booth.mjs, which runs on its own with any Node from 20 up.
import { createServer } from 'node:http';
import { createReadStream, existsSync, mkdirSync, readFileSync, renameSync, statSync, writeFileSync } from 'node:fs';
import { networkInterfaces } from 'node:os';
import { dirname, extname, join, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';
import { WebSocketServer, type WebSocket } from 'ws';
import QR from 'qrcode';
import { Room, type Role, type Sock } from './room.ts';

const here = dirname(fileURLToPath(import.meta.url));
const built = existsSync(join(here, 'index.html'));
const dist = built ? here : join(here, '..', 'dist'), data = process.env.BOOTH_DATA ?? join(process.cwd(), 'booth-data');
const port = Number(process.env.PORT ?? 4321);
const TYPES: Record<string, string> = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.woff2': 'font/woff2', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.json': 'application/json', '.webmanifest': 'application/manifest+json' };

/** Wi-Fi and cable addresses a phone can reach, home and hall networks first. */
export function addresses(): string[] {
  const rank = (a: string) => (a.startsWith('192.168.') ? 0 : a.startsWith('10.') ? 1 : /^172\.(1[6-9]|2\d|3[01])\./.test(a) ? 2 : 3);
  return Object.entries(networkInterfaces())
    .filter(([n]) => !/^(utun|tun|tap|docker|br-|bridge|vmnet|veth|awdl|llw)/.test(n))
    .flatMap(([, v]) => v ?? []).filter((i) => i.family === 'IPv4' && !i.internal && !i.address.startsWith('169.254.'))
    .map((i) => i.address).sort((a, b) => rank(a) - rank(b));
}

mkdirSync(data, { recursive: true });
const file = join(data, 'board.json');
const room = new Room('BOOTH', existsSync(file) ? readFileSync(file, 'utf8') : '');
room.onBoard = (json) => { writeFileSync(file + '.tmp', json); renameSync(file + '.tmp', file); };

const pages: Record<string, string> = { '/': '/index.html', '/j': '/join.html', '/board': '/board.html' };
const server = createServer((req, res) => {
  const path = new URL(req.url ?? '/', 'http://x').pathname.replace(/(.)\/$/, '$1');
  if (path === '/api/booth') {
    res.writeHead(200, { 'content-type': 'application/json', 'cache-control': 'no-store' });
    res.end(JSON.stringify({ code: 'BOOTH', origin: `http://${process.env.BOOTH_HOST ?? addresses()[0] ?? 'localhost'}:${port}` }));
    return;
  }
  let f: string;
  try { f = join(dist, normalize(decodeURIComponent(pages[path] ?? path))); } catch { res.writeHead(400).end(); return; }
  if (!f.startsWith(dist) || f.endsWith('.mjs') || !existsSync(f) || !statSync(f).isFile()) { res.writeHead(404).end('Not found'); return; }
  res.writeHead(200, { 'content-type': TYPES[extname(f)] ?? 'application/octet-stream', 'cache-control': f.includes('/assets/') ? 'max-age=31536000, immutable' : 'no-cache' });
  createReadStream(f).pipe(res);
});

const wss = new WebSocketServer({ server, path: '/ws', maxPayload: 1_000_000 });
const alive = new WeakMap<WebSocket, boolean>();
wss.on('connection', (ws, req) => {
  const q = new URL(req.url ?? '/', 'http://x').searchParams;
  const role = (['screen', 'phone', 'board'].includes(q.get('role') ?? '') ? q.get('role') : 'phone') as Role;
  const sock: Sock = { send: (s) => { if (ws.readyState === 1) ws.send(s); }, close: (c, w) => ws.close(c, w) };
  alive.set(ws, true);
  ws.on('pong', () => alive.set(ws, true));
  ws.on('error', () => {});
  if (!room.open(sock, role, q.get('key') ?? '')) return;
  ws.on('message', (d) => { const s = d.toString(); if (s === 'ping') sock.send('pong'); else room.message(sock, role, s); });
  ws.on('close', () => room.closed(sock));
});
setInterval(() => { for (const ws of wss.clients) { if (!alive.get(ws)) { ws.terminate(); continue; } alive.set(ws, false); ws.ping(); } }, 5000).unref();

server.on('error', (e: NodeJS.ErrnoException) => {
  console.error(e.code === 'EADDRINUSE' ? `Port ${port} is busy. Try: PORT=${port + 1} npm run booth` : e.message);
  process.exit(1);
});
server.listen(port, async () => {
  if (!existsSync(join(dist, 'index.html'))) console.log('Build the game first: npm run build');
  const host = process.env.BOOTH_HOST ?? addresses()[0];
  console.log(`\n  Booth laptop    http://localhost:${port}`);
  console.log(`  Second screen   http://${host ?? 'localhost'}:${port}/board`);
  if (host) { console.log(`  Phones          http://${host}:${port}/j\n`); console.log(await QR.toString(`http://${host}:${port}/j`, { type: 'terminal', small: true })); }
  else console.log('  No network found. Turn on Wi-Fi or a hotspot so phones can join.\n');
});
