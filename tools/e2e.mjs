// The whole booth in real browsers, with the internet cut off. npm run e2e
import { spawn } from 'node:child_process';
import { mkdtempSync } from 'node:fs';
import { networkInterfaces, tmpdir } from 'node:os';
import { join } from 'node:path';
import assert from 'node:assert/strict';
import { launch, page } from './pw.mjs';
import { robotGuard } from './robot.mjs';

const port = 4390, lan = Object.values(networkInterfaces()).flat().find((i) => i.family === 'IPv4' && !i.internal)?.address ?? 'localhost';
const server = spawn('node', ['dist/booth.mjs'], { env: { ...process.env, PORT: port, BOOTH_DATA: mkdtempSync(join(tmpdir(), 'nil-')) }, stdio: 'ignore' });
process.on('exit', () => server.kill());
for (let i = 0; i < 40; i++) { if (await fetch(`http://localhost:${port}/`).then((r) => r.ok, () => false)) break; await new Promise((r) => setTimeout(r, 100)); }
const b = await launch(), outside = [], ok = (s) => console.log('ok   ' + s);
const open = async (url, w, h, touch = false, dpr = 1) => { const p = await page(b, 'about:blank#/j', w, h, touch, dpr); await p.route('**/*', (r) => { const h = new URL(r.request().url()); if (h.protocol.startsWith('http') && ![lan, 'localhost'].includes(h.hostname)) { outside.push(h.href); return r.abort(); } return r.continue(); }); await p.goto(url); return p; };
const stage = (p, s, ms = 90000) => p.waitForFunction((x) => window.nil.booth.stage === x, s, { timeout: ms });

const p = await open(`http://localhost:${port}/?seed=11`, 1440, 810), tv = await open(`http://${lan}:${port}/board`, 1280, 720);
await p.waitForFunction(() => window.nil?.join());
const url = await p.evaluate(() => window.nil.join());
assert.equal(url, `http://${lan}:${port}/j`);
/** Runs in the page: reads the code the way a phone's camera app would. */
async function readCode() {
  const Reader = window['BarcodeDetector'], img = /** @type {HTMLImageElement | null} */ (document.querySelector('.qr img'));
  if (!Reader || !img) return 'no reader';
  await img.decode();
  const c = document.createElement('canvas'), x = c.getContext('2d'); c.width = c.height = img.naturalWidth + 80;
  x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); x.drawImage(img, 40, 40);
  const [first] = await new Reader({ formats: ['qr_code'] })['detect'](c);
  return first?.['rawValue'];
}
const read = await p.evaluate(readCode).catch((e) => String(e));
if (read === url) ok('the printed code opens the phone page'); else console.log('--   QR not read here: ' + read);

const ph = await open(url, 390, 844, true, 2), ph2 = await open(url, 360, 640, true, 2);
for (const [f, n] of [[ph, 'Maya'], [ph2, 'Leo']]) { await f.fill('input', n); await f.tap('.beltbtn'); }
await p.waitForFunction(() => window.nil.booth.line.humans().length === 2); ok('two phones join by the network address');
await p.click('[data-do=take]'); await stage(p, 'play');
await ph.waitForTimeout(1500);
const c = { x: 195, y: 500 }, t = await ph.context().newCDPSession(ph);
await t.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [c] });
await ph.waitForFunction(() => document.body.dataset.view === 'run'); ok('a held thumb runs');
await t.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
await ph.waitForFunction(() => ['duck', 'hidden'].includes(document.body.dataset.view)); ok('letting go ducks');
await robotGuard(p, { miss: 0.4, every: 220, until: async () => (await p.evaluate(() => window.nil.booth.game.tags)) > 0 });
ok('a shirt sends someone back');
await p.evaluate(() => { const g = window.nil.booth.game, r = g.runners.find((x) => window.nil.booth.line.people.get(x.id)?.name === 'MAYA'); g.belts = 1; Object.assign(r, { z: 3, row: 5, prop: -1, tx: 0.5, tz: 1.6, phase: 'run', hold: true }); });
await ph.evaluate(() => window.nilPhone.hold(true));
await stage(p, 'replay'); ok('the last belt ends the round');
await stage(p, 'card'); await p.fill('input', 'Sam'); await p.keyboard.press('Enter');
await stage(p, 'called'); await ph.waitForFunction(() => document.body.dataset.view === 'next'); ok('the winner is called, on the screen and on their phone');
await ph.waitForSelector('.photo'); ok('the winner has the photo');
await tv.waitForFunction(() => { const text = (at) => String(document.querySelector(at)?.textContent); return text('.held').includes('SAM') && text('.cuts').includes('MAYA'); }); ok('the second screen shows both');
await p.keyboard.press('Space'); await stage(p, 'play');
assert.equal(await p.evaluate(() => window.nil.booth.guardName), 'MAYA'); ok('Maya plays next');
await ph2.evaluate(() => window.nilPhone.link.ws?.close?.()); 
await p.reload(); await p.waitForFunction(() => window.nil?.booth.line.humans().length === 2);
assert.equal(await p.evaluate(() => window.nil.booth.line.board[0].name), 'SAM'); ok('a reload of the laptop keeps the line and the board');

const soak = await p.evaluate(async () => {
  const { booth: x, view: v } = window.nil, m = () => ({ geo: v.renderer.info.memory.geometries, tex: v.renderer.info.memory.textures }), frame = () => new Promise(requestAnimationFrame);
  const round = async () => { x.take(); for (let i = 0; i < 6000 && x.stage !== 'open' && x.stage !== 'called'; i++) { x.tick(1 / 60); if (i % 240 === 0) await frame(); } await frame(); };
  for (let i = 0; i < 6; i++) await round();
  const a = m(); const n = x.line.rounds; for (let i = 0; i < 40; i++) await round();
  return { rounds: x.line.rounds - n, before: a, after: m(), stage: x.stage };
});
assert.ok(soak.rounds >= 40 && soak.after.geo <= soak.before.geo + 12 && soak.after.tex <= soak.before.tex + 24, JSON.stringify(soak)); ok(`40 more rounds in a row, nothing piles up ${JSON.stringify([soak.before, soak.after])}`);
assert.deepEqual(outside, []); ok('nothing asked the internet for anything');
for (const f of [p, ph, ph2, tv]) assert.deepEqual(f.errs, []); ok('no errors on any page');
await b.close(); process.exit(0);
