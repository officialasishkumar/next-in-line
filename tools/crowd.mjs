// A booth full of phones. Joins N real WebSocket phones, drops some, and measures the screen.
// node tools/crowd.mjs http://localhost:4321 30 40
import WebSocket from 'ws';
import { launch, page } from './pw.mjs';
import { robotGuard } from './robot.mjs';
const [url = 'http://localhost:4321', n = '30', secs = '40'] = process.argv.slice(2);
const b = await launch(), p = await page(b, url + '/?seed=3', 1920, 1080), t0 = Date.now();
await p.waitForFunction(() => window.nil.join());
const room = await p.evaluate(() => window.nil.room()), ws = url.replace('http', 'ws') + '/ws?role=phone&room=' + room;
let drops = 0, msgs = 0, bytes = 0, most = 0;
const lag = [];
function phone(i) {
  const id = 'crowd-' + String(i).padStart(3, '0'); let view = '', s, sent = 0;
  const open = () => {
    s = new WebSocket(ws);
    s.on('open', () => s.send(JSON.stringify({ t: 'hi', id, name: 'P' + i })));
    s.on('message', (d) => { msgs++; bytes += d.length; const m = JSON.parse(d); if (m.t !== 'me') return; if (sent && m.view === 'run') { lag.push(performance.now() - sent); sent = 0; } view = m.view; if (view === 'hidden') hold(false); });
    s.on('error', () => {});
  };
  const hold = (on) => { if (s.readyState === 1) { s.send(JSON.stringify({ t: 'hold', on })); if (on && (view === 'door' || view === 'hidden')) sent = performance.now(); else if (!on) sent = 0; } };
  open();
  const a = setInterval(() => { if (view === 'door' || view === 'hidden') hold(true); }, 700 + Math.random() * 1500);
  const c = setInterval(() => { if (Math.random() < 0.12) { drops++; s.terminate(); setTimeout(open, 600); } }, 5000); // Wi-Fi in a hall
  return () => { clearInterval(a); clearInterval(c); s.close(); };
}
const all = Array.from({ length: +n }, (_, i) => phone(i));
await p.evaluate(() => { const f = (window.fr = []); let l = performance.now(); const t = (x) => { f.push(x - l); l = x; requestAnimationFrame(t); }; requestAnimationFrame(t); });
await p.waitForTimeout(800);
const until = async () => Date.now() - t0 > secs * 1000;
while (!(await until())) {
  const s = await p.evaluate(() => { const x = window.nil.booth; if (x.stage !== 'play') x.take(); return [x.stage, x.game.runners.length]; });
  most = Math.max(most, s[1]);
  if (s[0] === 'play') await robotGuard(p, { miss: 0.35, every: 160, until }); else await p.waitForTimeout(300);
}
const r = await p.evaluate(() => { const f = window.fr.slice(30).sort((a, b) => a - b), q = (k) => +f[Math.floor(f.length * k)].toFixed(1), b = window.nil.booth; return { frames: f.length, median: q(0.5), p95: q(0.95), p99: q(0.99), rounds: b.line.rounds, board: b.line.board.length, people: b.line.humans().length, draws: window.nil.view.renderer.info.render.calls }; });
lag.sort((a, c) => a - c);
console.log(JSON.stringify({ phones: +n, drops, inHall: most, ...r, pressToRunMs: lag.length ? { median: Math.round(lag[lag.length >> 1]), p95: Math.round(lag[Math.floor(lag.length * 0.95)]) } : null, kBps: +(bytes / 1024 / secs).toFixed(1), errors: p.errs }));
all.forEach((f) => f()); await b.close(); process.exit(0);
