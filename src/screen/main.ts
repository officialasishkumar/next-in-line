// The big screen. Runs the game, draws it, listens to the phones.
import '../style.css';
import QR from 'qrcode';
import { Booth, CALL_SECONDS, CARD_SECONDS, frameOf, NAME_SECONDS, type Frame, type Stage } from '../core/booth.ts';
import { Line } from '../core/line.ts';
import { ROUND_SECONDS } from '../core/sim.ts';
import type { BoardView, PhoneView, ToPhone } from '../net/protocol.ts';
import { Link, wsUrl } from '../net/link.ts';
import * as icon from './icons.ts';
import { colorOf, C } from './paint.ts';
import { Sound } from './sound.ts';
import { View, type Shot } from './view.ts';

const q = new URLSearchParams(location.search), $ = <T extends HTMLElement>(s: string) => document.querySelector<T>(s)!;
const ui = $('#ui'), cross = $('#cross'), KEY = 'key-player', SAVE = 'nil-day';
const esc = (s: string) => s.replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`);

/** Staff can print their own words on the belts. */
const beltWords = (s: string) => s.trim().slice(0, 24).toUpperCase() || 'NEXT IN LINE';
let belt = beltWords(q.get('belt') ?? localStorage.getItem('nil-belt') ?? '');
if (q.has('belt')) localStorage.setItem('nil-belt', belt);

const today = new Date().toDateString();
function load(): Line {
  try { const s = JSON.parse(localStorage.getItem(SAVE) ?? 'null'); return Line.from(s?.day === today ? s.line : null); } catch { return new Line(); }
}
const booth = new Booth(load(), Number(q.get('seed') ?? (Math.random() * 1e6) | 0));
const save = () => { try { localStorage.setItem(SAVE, JSON.stringify({ day: today, line: booth.line.save() })); } catch { /* storage full or blocked: the day still runs */ } };

const sound = new Sound();
await document.fonts.load('850 40px "Archivo Variable"').catch(() => {});
const view = new View($<HTMLCanvasElement>('#hall'), belt);
view.who = (id) => { const p = booth.line.people.get(id); return { name: id === KEY ? 'YOU' : p?.name ?? 'BOT', bot: p?.bot ?? true }; };
view.you = KEY;

// ---- phones -------------------------------------------------------------------------------
let joinUrl = '', qr = '';
const key = sessionStorage.getItem('nil-key') ?? Array.from(crypto.getRandomValues(new Uint8Array(12)), (n) => n.toString(36)).join(''); sessionStorage.setItem('nil-key', key);
const letters = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
const newCode = () => Array.from(crypto.getRandomValues(new Uint8Array(5)), (n) => letters[n % letters.length]).join('');
let room = sessionStorage.getItem('nil-room') ?? newCode(), origin = location.origin, local = false;
try {
  const r = await fetch('/api/booth', { signal: AbortSignal.timeout(2500) });
  if (r.ok && r.headers.get('content-type')?.includes('json')) { const b = await r.json() as { code?: string; origin?: string }; if (b.code && b.origin) { room = b.code; origin = b.origin; local = true; } }
} catch { /* not on a booth server: use the online rooms */ }

async function ready(): Promise<void> {
  sessionStorage.setItem('nil-room', room);
  joinUrl = `${origin}/j${local ? '' : `?r=${room}`}`;
  qr = await QR.toDataURL(joinUrl, { margin: 0, scale: 8, color: { dark: C.ink, light: '#ffffff' } });
  paint();
}
const link = new Link(() => wsUrl({ role: 'screen', room, key }));
link.onUp = (up) => { if (!up) { qr = ''; paint(); } };
link.on = (m) => {
  const id = String(m.id ?? '');
  if (m.t === 'room') void ready();
  if (m.t === 'taken') { room = newCode(); }
  if (m.t === 'join') { booth.join(id, String(m.name ?? '')); told.delete(id); paint(); }
  if (m.t === 'hold') booth.hold(id, m.on === true);
  if (m.t === 'lost') booth.lost(id, Date.now());
  if (m.t === 'bye') booth.leave(id);
};
link.start();

const told = new Map<string, string>();
function tell(): void {
  for (const p of booth.line.humans()) {
    if (p.id === KEY) continue;
    const r = booth.game.runners.find((x) => x.id === p.id);
    let v: PhoneView = r ? r.phase : 'wait', left: number | undefined;
    if (booth.stage === 'called') { v = booth.called === p.id ? 'next' : 'wait'; if (v === 'next') left = Math.ceil(CALL_SECONDS - booth.clock); }
    else if (booth.guard === p.id) v = 'guard';
    else if (booth.stage === 'replay' || booth.stage === 'card') v = booth.upNext?.id === p.id ? 'next' : 'wait';
    const row = r && r.phase !== 'door' && r.phase !== 'down' ? (r.phase === 'through' ? 6 : Math.max(0, r.row + (r.phase === 'hidden' ? 1 : 0))) : 0;
    const m: ToPhone = { t: 'me', name: p.name, view: v, row, place: 0, color: colorOf(p.id), ...(left === undefined ? {} : { left }) };
    const s = JSON.stringify(m);
    if (told.get(p.id) !== s) { told.set(p.id, s); link.send({ to: p.id, m }); }
  }
}
function tellBoard(): void {
  const b: BoardView = {
    t: 'board', title: belt, join: joinUrl, now: booth.stage === 'play' ? booth.guardName : '', seconds: booth.game.time,
    waiting: booth.line.humans().filter((p) => p.id !== booth.guard).length, next: booth.stage === 'called' ? booth.upNext?.name ?? '' : '',
    held: booth.line.board.slice(0, 10).map(({ name, seconds, tags }) => ({ name, seconds, tags })),
    cuts: [...booth.line.cutters].map(([name, cuts]) => ({ name, cuts })).sort((a, c) => c.cuts - a.cuts).slice(0, 10),
  };
  link.send({ to: 'board', m: b });
}

// ---- words on the screen --------------------------------------------------------------------
let painted = '';
function put(html: string): void { if (html !== painted) { painted = html; ui.innerHTML = html; } }
const qrCard = (small = false) => (qr ? `<div class="qr${small ? ' small' : ''}"><img src="${qr}" alt="${esc(joinUrl)}"><b>Cut the line</b></div>` : '');
const touch = matchMedia('(pointer: coarse)').matches;

function paint(): void {
  const b = booth, me = b.line.people.has(KEY), r = b.result, top = b.line.board.slice(0, 5);
  document.body.classList.toggle('aiming', b.stage === 'play');
  if (b.stage === 'open') {
    put(me ? `<div class="hint low">${touch ? '' : '<kbd>SPACE</kbd>'}Hold to run</div>`
      : `${top.length ? `<ol class="top">${top.map((s) => `<li>${esc(s.name)}<b>${s.seconds.toFixed(1)}</b></li>`).join('')}</ol>` : ''}
         <div class="choose"><button class="beltbtn" data-do="take">${touch ? '' : icon.mouse}Stop the line</button><button class="beltbtn alt" data-do="sneak">Cut the line${touch ? '' : '<kbd>SPACE</kbd>'}</button></div>${qrCard()}`);
  } else if (b.stage === 'called') {
    const p = b.upNext, name = p?.id === KEY ? 'YOU' : p?.name ?? '';
    put(`<div class="pass side" style="--c:${colorOf(p?.id ?? '')}"><header>Next in line</header><div class="big" style="font-size:${fit(name)}">${esc(name)}</div>
      <footer><button class="beltbtn" data-do="take">${icon.mouse}Take the spot</button></footer><div class="drain"></div></div>`);
  } else if (b.stage === 'play') {
    put(`${b.game.shots ? '' : `<div class="hint">${touch ? icon.tap : icon.mouse}${icon.shirt}</div>`}${qrCard(true)}`);
  } else if (b.stage === 'replay') {
    put(r?.by ? `<div class="stamp">${r.by === KEY ? 'You' : esc(r.byName)} cut in</div>` : '<div class="stamp">Held the line</div>');
  } else if (b.stage === 'card' && r) {
    put(`<div class="pass side" style="--c:${b.guard && b.guard !== KEY ? colorOf(b.guard) : C.mustard}"><header>${r.seconds >= ROUND_SECONDS ? 'Held the line' : esc(r.guard === 'GUEST' || b.guard === KEY ? 'You held' : r.guard)}</header>
      <div class="big">${r.seconds.toFixed(r.seconds >= ROUND_SECONDS ? 0 : 1)}<small>s</small></div>
      <div class="row"><span>${icon.shirt}${r.tags}</span>${r.shots ? `<span>${icon.aim}${Math.min(100, Math.round(r.tags / r.shots * 100))}%</span>` : ''}<span>${icon.cup}#${r.place}</span></div>
      <footer>${b.wantsName ? '<form><input maxlength="10" placeholder="Name" aria-label="Name" autocomplete="off" spellcheck="false"></form>' : ''}<button class="beltbtn" data-do="next">${b.upNext ? 'Next' : 'Again'}</button></footer><div class="drain"></div></div>`);
    if (b.wantsName && !touch) ui.querySelector('input')?.focus();
  }
}
/** The biggest type that fits the card. The card is as wide as `.pass` in style.css. */
const ruler = document.createElement('canvas').getContext('2d')!;
function fit(n: string): string {
  ruler.font = '870 100px "Archivo Variable", "Noto Sans", sans-serif';
  const card = Math.min(560, innerWidth * 0.88, innerHeight * 0.74);
  return `${Math.floor(Math.min(innerHeight * 0.17, card * 0.84 / (ruler.measureText(n).width / 100)))}px`;
}

ui.addEventListener('click', (e) => {
  const d = (e.target as HTMLElement).closest<HTMLElement>('[data-do]')?.dataset.do;
  if (d === 'take') take();
  if (d === 'sneak') sneak();
  if (d === 'next') { nameFromCard(); after(); }
});
ui.addEventListener('submit', (e) => { e.preventDefault(); nameFromCard(); after(); });
function nameFromCard(): void { const v = ui.querySelector('input')?.value ?? ''; if (booth.wantsName) { booth.nameScore(v); save(); } }
function after(): void { sound.wake(); booth.take(); if (booth.stage === 'open') { /* Again means again */ booth.take(); } }
function take(): void { sound.wake(); if (booth.take()) paint(); }

// ---- playing a runner on this keyboard ---------------------------------------------------------
let keyIdle = 0;
function sneak(): void { sound.wake(); keyIdle = 0; if (!booth.line.people.has(KEY)) { booth.join(KEY, 'YOU'); paint(); } }
function press(on: boolean): void { keyIdle = 0; booth.hold(KEY, on); }

addEventListener('keydown', (e) => {
  if ((e.target as HTMLElement).tagName === 'INPUT' || panel.open) return;
  sound.wake();
  if (e.code === 'Space') {
    e.preventDefault(); if (e.repeat) return;
    if (booth.stage === 'open' || (booth.stage === 'play' && booth.line.people.has(KEY) && booth.guard !== KEY)) { sneak(); press(true); } else if (booth.stage !== 'play') take();
    return;
  }
  if (e.repeat || e.metaKey || e.ctrlKey || e.altKey) return;
  if (e.code === 'Enter') { if (!(e.target as HTMLElement).closest('button')) take(); }
  if (e.key === 'm' || e.key === 'M') mute();
  if (e.key === 'n' || e.key === 'N') booth.skip();
  if (e.key === 'f' || e.key === 'F') void (document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen());
  if (e.key === '?' || e.key === 'h' || e.key === 'H') { e.preventDefault(); staff(true); }
  if (e.key === 'b' || e.key === 'B') open(local ? '/board' : `/board?r=${room}`, 'board');
  if (e.key === 'e' || e.key === 'E') csv();
  if (e.key === 'R') { booth.line.board = []; booth.line.cutters.clear(); save(); painted = ''; paint(); }
});
addEventListener('keyup', (e) => { if (e.code === 'Space') press(false); });
addEventListener('blur', () => press(false));
const soundBtn = $('#sound');
function mute(): void { sound.mute(); soundBtn.innerHTML = sound.on ? icon.loud : icon.quiet; }
soundBtn.innerHTML = sound.on ? icon.loud : icon.quiet;
soundBtn.onclick = () => { sound.wake(); mute(); soundBtn.blur(); };

// ---- staff ----------------------------------------------------------------------------------------
const panel = document.createElement('dialog'); panel.className = 'staff';
panel.innerHTML = `<form method="dialog"><label>Belts<input maxlength="24"></label><dl>${[['N', 'Skip'], ['B', 'Second screen'], ['E', 'Export scores'], ['⇧R', 'Clear the day'], ['F', 'Full screen'], ['M', 'Sound']].map(([k, w]) => `<div><dt><kbd>${k}</kbd></dt><dd>${w}</dd></div>`).join('')}</dl><button class="beltbtn">Done</button></form>`;
document.body.append(panel);
function staff(on: boolean): void { const i = panel.querySelector('input')!; i.value = belt; if (on && !panel.open) panel.showModal(); }
panel.addEventListener('close', () => { belt = beltWords(panel.querySelector('input')!.value); localStorage.setItem('nil-belt', belt); view.belts.text(belt); });
function csv(): void {
  const rows = [['name', 'seconds', 'sent back', 'time'], ...booth.line.board.map((s) => [s.name, s.seconds, s.tags, new Date(s.at).toISOString()])];
  const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([rows.map((r) => r.map((c) => `"${String(c).replace(/^([=+@-])/, "'$1").replaceAll('"', '""')}"`).join(',')).join('\n')], { type: 'text/csv' }));
  a.download = `next-in-line-${new Date().toISOString().slice(0, 10)}.csv`; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

// ---- aiming --------------------------------------------------------------------------------------
const hallEl = $('#hall'); let mx = innerWidth / 2, my = innerHeight / 2;
const moveTo = (e: PointerEvent) => { mx = e.clientX; my = e.clientY; cross.style.transform = `translate(${mx}px,${my}px)`; };
addEventListener('pointermove', moveTo);
hallEl.addEventListener('pointerdown', (e) => {
  sound.wake(); moveTo(e);
  if (booth.stage === 'play' && booth.guardHuman) {
    const a = view.aimAt(mx, my, live!); booth.aim = a;
    if (booth.shoot(a.x, a.y, a.z)) { cross.classList.remove('pop'); void cross.offsetWidth; cross.classList.add('pop'); if (booth.game.shots === 1) paint(); } else sound.play('empty');
  } else if (booth.stage === 'open' && booth.line.people.has(KEY)) press(true);
  else if (booth.stage === 'replay') take();
});
addEventListener('pointerup', () => { if (booth.stage === 'open') press(false); });
hallEl.addEventListener('contextmenu', (e) => e.preventDefault());

// ---- stages ------------------------------------------------------------------------------------
let photoDone = false, ended: Frame | null = null;
booth.onStage = (s: Stage) => {
  paint();
  if (s === 'play') { sound.play('go'); told.clear(); }
  if (s === 'called') sound.play('call');
  if (s === 'replay') { photoDone = false; ended = booth.tape[booth.tape.length - 1] ?? null; sound.play(booth.result?.by ? 'cut' : 'held'); replayed = 0; save(); }
  if (s === 'open' || s === 'called') view.setGuard('BOT', true, '#9AA9AC');
  if (s === 'play') view.setGuard(booth.guardName, false, booth.guard ? colorOf(booth.guard) : C.mustard);
};
view.setGuard('BOT', true, '#9AA9AC');

function sendPhoto(): void {
  const r = booth.result; if (!r || !ended || photoDone) return;
  photoDone = true;
  const win = r.by && !booth.line.people.get(r.by)?.bot ? r.by : null, g = booth.guard;
  const to = [win, g].filter((id): id is string => !!id && id !== KEY);
  if (!to.length || !link.up) return;
  const secs = `${r.seconds.toFixed(1)} s`;
  const jpg = view.photo(ended, r.by, booth.clock - booth.replayLength, r.by ? `${r.byName} CUT IN` : `${r.guard} HELD`, r.by ? `${r.guard} held ${secs}` : `${r.tags} sent back`);
  for (const id of to) link.send({ to: id, m: { t: 'photo', jpg } satisfies ToPhone });
}

/** The person called up stands in front of the others. */
const steppedOut = (id: string): Frame['runners'][number] => ({ ...(booth.game.runners[0]!), id, x: 1.1, z: 23.5, phase: 'door', timer: 0 });

// ---- the loop -----------------------------------------------------------------------------------
let live: Frame | null = null, last = performance.now(), replayed = 0, since = 0, lastSecond = 99, sentAt = 0, boardAt = 0, sweepAt = 0;
function loop(now: number): void {
  const dt = Math.min(0.1, (now - last) / 1000), t = now / 1000; last = now;
  const b = booth;
  if (b.stage === 'play' && b.guardHuman && live) { const a = view.aimAt(mx, my, live); b.aim = a; }
  b.tick(dt);
  const ev = b.events.splice(0);
  for (const e of ev) {
    if (e.t === 'end') continue;
    if (e.t === 'floor') sound.play('thud'); else sound.play(e.t);
    if (e.t === 'belt' || e.t === 'hit') paint();
  }
  let f: Frame, shot: Shot, hero: string | null = null, effects = ev, rate = 1;
  if (b.stage === 'replay' || b.stage === 'card') {
    f = (b.stage === 'replay' ? b.replayFrame() : ended) ?? live!;
    hero = b.result?.by ?? null;
    shot = !hero || b.clock > b.replayLength * 0.8 || b.stage === 'card' ? 'finish' : 'chase';
    since = b.stage === 'card' ? since + dt : Math.max(0, b.clock - b.replayLength);
    effects = []; rate = 0.5;
    if (b.stage === 'replay') for (const x of b.tape) if (x.time > replayed && x.time <= f.time) { effects.push(...x.events); replayed = x.time; }
    if (!photoDone && b.stage === 'replay' && b.clock > b.replayLength + 0.75) sendPhoto();
  } else {
    live = f = frameOf(b.game, b.aim, []);
    if (b.stage === 'called' && b.called) { hero = b.called; f.runners.push(steppedOut(hero)); }
    shot = b.stage === 'play' ? 'guard' : b.stage === 'called' ? 'crowd' : b.line.people.has(KEY) ? 'guard' : 'attract';
  }
  view.effects(effects, b.stage === 'play');
  view.draw(f, shot, t, dt * rate, hero, since);

  const left = Math.max(0, ROUND_SECONDS - b.game.time), s = Math.floor(b.game.time);
  if (b.stage === 'play') {
    view.hall.sign.draw(String(s), b.guardName, left <= 10, b.game.time / ROUND_SECONDS);
    if (left <= 10 && s !== lastSecond) sound.play('tick');
    lastSecond = s;
    cross.style.setProperty('--r', String(f.reload));
    (cross.querySelector('.load') as SVGCircleElement).style.strokeDashoffset = String(f.reload * 100);
    cross.classList.toggle('ready', f.reload <= 0);
    sound.crowd(1 - b.game.belts / 3);
  } else { view.hall.sign.draw(b.stage === 'replay' || b.stage === 'card' ? b.result!.seconds.toFixed(1) : 'NEXT IN LINE', b.stage === 'replay' || b.stage === 'card' ? b.result!.guard : '', false); }
  const drain = ui.querySelector<HTMLElement>('.drain');
  if (drain) drain.style.transform = `scaleX(${Math.max(0, 1 - b.clock / (b.stage === 'called' ? CALL_SECONDS : b.wantsName ? NAME_SECONDS : CARD_SECONDS))})`;

  if (now - sentAt > 24 && link.up && link.queued < 200_000) { sentAt = now; tell(); }
  if (now - boardAt > 1000) { boardAt = now; tellBoard(); keyIdle++; if (keyIdle > 40 && b.line.people.has(KEY) && b.stage === 'open') { b.leave(KEY); paint(); } }
  if (now - sweepAt > 4000) { sweepAt = now; for (const id of b.line.sweep(Date.now())) b.leave(id); }
  requestAnimationFrame(loop);
}
paint();
requestAnimationFrame(loop);
void navigator.wakeLock?.request('screen').catch(() => {});

// For the tests and the film: reads the state, never changes the rules.
Object.assign(window, { nil: { booth, view, sound, link, paint, room: () => room, join: () => joinUrl } });
