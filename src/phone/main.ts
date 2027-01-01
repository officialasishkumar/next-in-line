// The phone. One thumb: hold to run, let go to duck. Everything else comes from the big screen.
import '../style.css';
import './phone.css';
import { Link, wsUrl } from '../net/link.ts';
import type { PhoneView, ToPhone } from '../net/protocol.ts';
import { colorOf } from '../core/colors.ts';
import { mouse } from '../screen/icons.ts';

const ui = document.querySelector<HTMLElement>('#ui')!, q = new URLSearchParams(location.search);
const room = (q.get('r') ?? 'BOOTH').toUpperCase();
const esc = (s: string) => s.replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`);
// A phone keeps its place in line through reloads and dropped Wi-Fi.
const store = { get: (k: string) => { try { return localStorage.getItem(k); } catch { return null; } }, set: (k: string, v: string) => { try { localStorage.setItem(k, v); } catch { /* private mode */ } } };
const id = store.get('nil-id') ?? 'p' + Array.from(crypto.getRandomValues(new Uint8Array(9)), (b) => b.toString(16).padStart(2, '0')).join('');
store.set('nil-id', id);
let name = store.get('nil-name') ?? '', view: PhoneView | 'name' | 'lost' = 'name', row = 0, left = 0, held = false, joined = false, pic = '';
document.body.style.setProperty('--c', colorOf(id));

const runner = `<svg class="me" viewBox="0 0 200 250" aria-hidden="true"><g class="bob"><path class="strap" d="M88 40C60 4 78-8 104-6s40 20 10 46"/><g class="l1"><path d="M76 178v34"/><path class="shoe" d="M60 222h30"/></g><g class="l2"><path d="M124 178v34"/><path class="shoe" d="M108 222h30"/></g><rect x="36" y="36" width="128" height="146" rx="10" fill="#fff"/><path d="M36 46a10 10 0 0 1 10-10h108a10 10 0 0 1 10 10v32H36z" fill="var(--c)"/><rect x="84" y="46" width="32" height="9" rx="4.500" fill="#10262b"/><text x="100" y="128" text-anchor="middle"></text><g class="tee"><path d="M76 62 30 84l14 32 20-7v76h72v-76l20 7 14-32-46-22a26 26 0 0 1-48 0z"/></g></g></svg>`.replaceAll('.500', '.5');

const link = new Link(() => wsUrl({ role: 'phone', room }));
link.onUp = (up) => { if (up && joined) hi(); if (!up && joined) show('lost'); };
link.on = (raw) => {
  const m = raw as unknown as ToPhone;
  if (m.t === 'off') { if (joined) show('off'); return; }
  if (m.t === 'photo') { pic = m.jpg; photo(); return; }
  if (m.t !== 'me') return;
  if (m.name) { name = m.name; store.set('nil-name', name); }
  row = m.row; left = m.left ?? 0;
  show(m.view);
};
const hi = () => link.send({ t: 'hi', id, name });

const WORDS: Record<string, string> = { wait: 'Wait', door: 'Hold', hidden: 'Safe', run: 'Run', duck: 'Duck', down: 'Hit', through: 'You’re in', next: 'Your turn', guard: 'On the spot', full: 'Full', off: 'Look up', lost: 'Back soon' };
let built = '', nudge = 0;
function show(v: typeof view): void {
  const was = view; view = v;
  if (v === 'name') return;
  if (built !== 'pad') {
    built = 'pad';
    ui.innerHTML = `<button class="pad" aria-label="Hold to run"><span class="word"></span>${runner}<span class="how"></span><span class="steps">${'<i></i>'.repeat(6)}</span></button>`;
    ui.querySelector('text')!.textContent = name; 
  }
  const t = ui.querySelector('text')!; t.textContent = name; t.setAttribute('font-size', '44');
  const wide = t.getComputedTextLength(); if (wide > 112) t.setAttribute('font-size', String((44 * 112) / wide));
  document.body.dataset.view = v;
  ui.querySelector('.word')!.textContent = WORDS[v] ?? '';
  ui.querySelector('.how')!.innerHTML = v === 'next' ? `${mouse}${left ? `<b>${left}</b>` : ''}` : v === 'guard' ? mouse : '';
  ui.querySelectorAll('.steps i').forEach((el, i) => el.classList.toggle('on', i < row));
  clearTimeout(nudge); if (v === 'hidden') nudge = window.setTimeout(() => { ui.querySelector('.word')!.textContent = 'Hold'; }, 1100);
  if (was !== v) buzz(v === 'down' ? [90, 40, 90] : v === 'next' ? [200, 90, 200, 90, 300] : v === 'through' ? [40, 30, 40, 30, 120] : v === 'hidden' ? 15 : 0);
  if (v === 'run') document.querySelector('.photo.small')?.remove();
}
function buzz(p: number | number[]): void { if (p) navigator.vibrate?.(p); }

function hold(on: boolean): void {
  if (on === held) return;
  held = on; document.body.classList.toggle('held', on);
  link.send({ t: 'hold', on });
}
addEventListener('pointerdown', (e) => { if (built === 'pad' && !(e.target as HTMLElement).closest('.photo')) { e.preventDefault(); hold(true); } }, { passive: false });
for (const n of ['pointerup', 'pointercancel', 'blur', 'pagehide'] as const) addEventListener(n, () => hold(false));
document.addEventListener('visibilitychange', () => { if (document.hidden) hold(false); });
for (const n of ['contextmenu', 'selectstart', 'dragstart', 'gesturestart']) document.addEventListener(n, (e) => { if (!(e.target as HTMLElement).closest('.photo, input')) e.preventDefault(); });
document.addEventListener('touchmove', (e) => { if (!(e.target as HTMLElement).closest('.photo')) e.preventDefault(); }, { passive: false });
addEventListener('keydown', (e) => { if (e.code === 'Space' && built === 'pad') { e.preventDefault(); hold(true); } });
addEventListener('keyup', (e) => { if (e.code === 'Space') hold(false); });

function photo(): void {
  document.querySelector('.photo')?.remove();
  const d = document.createElement('div'); d.className = 'photo small';
  d.innerHTML = `<img src="${pic}" alt="The finish"><div><button class="beltbtn" data-a="save">Save</button><button class="beltbtn alt" data-a="close">Close</button></div>`;
  d.onclick = async (e: MouseEvent) => {
    if (d.classList.contains('small')) { d.classList.remove('small'); return; }
    const a = (e.target as HTMLElement).closest<HTMLElement>('[data-a]')?.dataset.a;
    if (a === 'close') { pic = ''; d.remove(); }
    if (a !== 'save') return;
    const file = new File([await (await fetch(pic)).blob()], 'next-in-line.jpg', { type: 'image/jpeg' });
    if (navigator.canShare?.({ files: [file] })) { await navigator.share({ files: [file] }).catch(() => {}); return; }
    const l = document.createElement('a'); l.href = pic; l.download = file.name; l.click();
  };
  document.body.append(d);
}

function join(n: string): void { name = n; store.set('nil-name', n); joined = true; hi(); show('door'); }
function askName(): void {
  built = 'name'; document.body.dataset.view = 'name';
  ui.innerHTML = `<form class="badge"><header></header><input maxlength="10" placeholder="Name" aria-label="Name" value="${esc(name)}" autocomplete="given-name" autocapitalize="characters" spellcheck="false" enterkeyhint="go"><button class="beltbtn">Cut the line</button></form>`;
  const f = ui.querySelector('form')!, i = ui.querySelector('input')!;
  f.onsubmit = (e) => { e.preventDefault(); const v = i.value.trim(); if (!v) { i.focus(); return; } i.blur(); join(v); };
}
askName();
link.start();
Object.assign(window, { nilPhone: { id, link, hold } });
