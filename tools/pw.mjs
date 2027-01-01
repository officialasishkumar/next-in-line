// Opens the real pages in a muted Chrome, for tests, pictures and the film.
import { chromium } from 'playwright-core';
import { readdirSync } from 'node:fs';
import { homedir } from 'node:os';
const root = homedir() + '/Library/Caches/ms-playwright/', ver = readdirSync(root).filter((x) => /^chromium-\d+$/.test(x)).sort().pop(), base = root + ver + '/';
const dir = readdirSync(base).find((x) => x.startsWith('chrome-')), app = readdirSync(base + dir).find((x) => x.endsWith('.app'));
export const launch = () => chromium.launch({ executablePath: `${base}${dir}/${app}/Contents/MacOS/${app.replace('.app', '')}`, args: ['--headless=new', '--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist', '--mute-audio', '--autoplay-policy=no-user-gesture-required'] });
export async function page(b, url, w = 1440, h = 810, touch = false, dpr = 1) {
  const c = await b.newContext({ viewport: { width: w, height: h }, hasTouch: touch, isMobile: touch, deviceScaleFactor: dpr }), p = await c.newPage();
  p.errs = [];
  p.on('pageerror', (e) => p.errs.push('PAGE ' + e.message));
  p.on('console', (m) => { if (['error', 'warning'].includes(m.type()) && !/GPU stall|GL Driver/.test(m.text())) p.errs.push(m.type() + ' ' + m.text()); });
  await p.goto(url);
  if (!/\/(j|board)\b/.test(url)) await p.waitForFunction(() => window.nil);
  return p;
}
