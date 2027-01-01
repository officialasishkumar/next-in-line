// Time from a thumb on a phone to the big screen knowing: node tools/ping.mjs https://host
import WebSocket from 'ws';
const u = (process.argv[2] ?? 'http://localhost:4321').replace(/^http/, 'ws') + '/ws?', room = u.includes('localhost') ? 'BOOTH' : 'PING' + Math.floor(Math.random() * 999);
const open = (q) => new Promise((ok, no) => { const s = new WebSocket(u + q + '&room=' + room); s.on('open', () => ok(s)); s.on('error', no); });
const scr = await open('role=screen&key=ping' + Math.random()), ph = await open('role=phone'), t = [];
let sent = 0, done;
scr.on('message', (d) => { if (JSON.parse(d).t === 'hold') { t.push(performance.now() - sent); done?.(); } });
ph.send(JSON.stringify({ t: 'hi', id: 'ping-phone', name: 'PING' }));
await new Promise((r) => setTimeout(r, 400));
for (let i = 0; i < 40; i++) { const p = new Promise((r) => { done = r; }); sent = performance.now(); ph.send(JSON.stringify({ t: 'hold', on: i % 2 === 0 })); await p; await new Promise((r) => setTimeout(r, 60)); }
t.sort((a, b) => a - b);
console.log(`phone to screen: median ${t[20].toFixed(1)} ms, worst ${t[39].toFixed(1)} ms`);
process.exit(0);
