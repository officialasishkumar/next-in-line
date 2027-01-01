// The second screen. Shows the day to people walking past.
import '../style.css';
import './board.css';
import QR from 'qrcode';
import { Link, wsUrl } from '../net/link.ts';
import type { BoardView } from '../net/protocol.ts';

const ui = document.querySelector<HTMLElement>('#ui')!, esc = (s: string) => s.replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`);
const room = (new URLSearchParams(location.search).get('r') ?? 'BOOTH').toUpperCase();
let qr = '', joined = '', was = '', now = '', at = 0, base = 0;
ui.innerHTML = '<header><h1></h1><div class="now"><b></b><i></i></div></header><section><h2>Held</h2><ol class="held"></ol></section><section><h2>Cut in</h2><ol class="cuts"></ol></section><aside><img alt=""><b>Cut the line</b></aside>';
const $ = (s: string) => ui.querySelector<HTMLElement>(s)!;
const rows = (list: [string, string][]) => list.map(([n, v]) => `<li><span>${esc(n)}</span><b>${v}</b></li>`).join('');

const link = new Link(() => wsUrl({ role: 'board', room }));
link.on = async (raw) => {
  const b = raw as unknown as BoardView;
  if (b.t !== 'board') return;
  now = b.now; base = b.seconds; at = performance.now();
  $('h1').textContent = b.title;
  const s = JSON.stringify([b.held, b.cuts]);
  if (s !== was) { was = s; $('.held').innerHTML = rows(b.held.slice(0, 8).map((x) => [x.name, x.seconds.toFixed(1)])); $('.cuts').innerHTML = rows(b.cuts.slice(0, 8).map((x) => [x.name, String(x.cuts)])); }
  if (b.join && b.join !== joined) { joined = b.join; qr = await QR.toDataURL(b.join, { margin: 0, scale: 10, color: { dark: '#10262B', light: '#ffffff' } }); $('aside img').setAttribute('src', qr); }
  ui.classList.toggle('joinable', !!b.join);
};
link.start();
setInterval(() => {
  $('.now').hidden = !now; if (!now) return;
  $('.now b').textContent = now; $('.now i').textContent = Math.min(60, base + (performance.now() - at) / 1000).toFixed(0);
}, 100);
