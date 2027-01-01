// Everything printed: carpet, name badges, belts, signs, cardboard. All drawn here, no image files.
import * as THREE from 'three';

import { C } from '../core/colors.ts';
export { BOT, C, colorOf, PEOPLE } from '../core/colors.ts';

export const FONT = '"Archivo Variable", "Noto Sans", system-ui, sans-serif';
type Ctx = CanvasRenderingContext2D;

export function canvas(w: number, h: number, draw: (c: Ctx) => void): HTMLCanvasElement {
  const el = document.createElement('canvas');
  el.width = w; el.height = h;
  draw(el.getContext('2d')!);
  return el;
}

export function texture(el: HTMLCanvasElement, repeat = false): THREE.CanvasTexture {
  const t = new THREE.CanvasTexture(el);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}

/** Sets the widest, heaviest type that fits. `stretch` is the font's own width axis. */
export function fitText(c: Ctx, text: string, w: number, max: number, weight = 850, stretch: CanvasFontStretch = 'normal'): number {
  let size = max;
  const set = () => { c.font = `${weight} ${size}px ${FONT}`; c.fontStretch = stretch; };
  set();
  const m = c.measureText(text).width;
  if (m > w) { size = Math.floor((size * w) / m); set(); }
  return size;
}

export function round(c: Ctx, x: number, y: number, w: number, h: number, r: number): void {
  c.beginPath(); c.roundRect(x, y, w, h, r); c.fill();
}

/** The loud convention carpet. Tiles edge to edge. */
export function carpet(): HTMLCanvasElement {
  const S = 1024;
  return canvas(S, S, (c) => {
    c.fillStyle = C.teal; c.fillRect(0, 0, S, S);
    let a = 77;
    const r = () => { a = (a * 1103515245 + 12345) & 0x7fffffff; return a / 0x7fffffff; };
    const inks = [C.coral, C.mustard, C.cream, C.lilac, '#1C7278', '#1C7278', '#0A4146'];
    const shape = (k: number, x: number, y: number, s: number, rot: number, ink: string) => {
      c.save(); c.translate(x, y); c.rotate(rot); c.fillStyle = c.strokeStyle = ink; c.lineWidth = s * 0.24; c.lineCap = 'round'; c.lineJoin = 'round';
      c.beginPath();
      if (k === 0) { c.moveTo(-s, 0); for (let i = 0; i < 4; i++) c.quadraticCurveTo(-s + (i + 0.25) * s * 0.5, i % 2 ? s * 0.55 : -s * 0.55, -s + (i + 1) * s * 0.5, 0); c.stroke(); }
      if (k === 1) { c.arc(0, 0, s * 0.62, 0, Math.PI); c.fill(); }
      if (k === 2) { c.arc(0, 0, s * 0.45, 0, 7); c.stroke(); }
      if (k === 3) { c.moveTo(-s * 0.5, s * 0.45); c.lineTo(0, -s * 0.5); c.lineTo(s * 0.5, s * 0.45); c.closePath(); c.fill(); }
      if (k === 4) { c.moveTo(-s * 0.6, 0); c.lineTo(s * 0.6, 0); c.moveTo(0, -s * 0.6); c.lineTo(0, s * 0.6); c.stroke(); }
      if (k === 5) for (let i = -1; i <= 1; i++) { c.moveTo(i * s * 0.5 + 9, 0); c.arc(i * s * 0.5, 0, 9, 0, 7); c.fill(); }
      c.restore();
    };
    const n = 8, cell = S / n;
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
      const x = (i + 0.5 + (r() - 0.5) * 0.5) * cell, y = (j + 0.5 + (r() - 0.5) * 0.5) * cell;
      const k = Math.floor(r() * 6), s = 34 + r() * 26, rot = r() * 6.3, ink = inks[Math.floor(r() * inks.length)]!;
      for (const dx of [-S, 0, S]) for (const dy of [-S, 0, S]) shape(k, x + dx, y + dy, s, rot, ink);
    }
    // Weave, so it reads as cloth and not as vinyl.
    c.globalAlpha = 0.06; c.fillStyle = '#000';
    for (let y = 0; y < S; y += 4) c.fillRect(0, y, S, 2);
  });
}

/** A conference badge. The whole person is this card. */
export function badge(name: string, ink: string, bot: boolean): HTMLCanvasElement {
  return canvas(384, 448, (c) => {
    c.fillStyle = bot ? '#DDE4E4' : '#FFFFFF'; c.fillRect(0, 0, 384, 448);
    c.fillStyle = ink; c.fillRect(0, 0, 384, 128);
    c.fillStyle = C.ink; round(c, 142, 26, 100, 24, 12);
    c.fillStyle = bot ? '#3B4A4D' : C.ink; c.textAlign = 'center'; c.textBaseline = 'middle';
    fitText(c, name, 344, 150, 860, name.length > 5 ? 'extra-condensed' : 'normal');
    c.fillText(name, 192, 262);
    // Bar code feet
    let x = 62;
    for (let i = 0; x < 318; i++) { const w = [6, 3, 10, 4, 8, 3, 5][i % 7]!; c.fillRect(x, 372, w, 42); x += w + [5, 7, 4][i % 3]!; }
  });
}

export function beltStrip(text: string): HTMLCanvasElement {
  return canvas(2048, 96, (c) => {
    c.fillStyle = C.belt; c.fillRect(0, 0, 2048, 96);
    c.fillStyle = 'rgba(0,0,0,.18)'; c.fillRect(0, 0, 2048, 7); c.fillRect(0, 89, 2048, 7);
    c.fillStyle = '#fff'; c.textBaseline = 'middle'; c.textAlign = 'center';
    const n = 3;
    for (let i = 0; i < n; i++) { fitText(c, text, 2048 / n - 90, 62, 850, 'expanded'); c.fillText(text, ((i + 0.5) * 2048) / n, 51); }
  });
}

/** Cardboard standee: a player at a desk with a headset, drawn as flat print. */
export function standee(ink: string): HTMLCanvasElement {
  return canvas(512, 512, (c) => {
    c.clearRect(0, 0, 512, 512);
    const body = () => {
      c.beginPath(); c.moveTo(40, 512); c.lineTo(40, 380); c.quadraticCurveTo(52, 292, 170, 276); c.lineTo(178, 246);
      c.quadraticCurveTo(128, 200, 134, 132); c.quadraticCurveTo(146, 24, 256, 22); c.quadraticCurveTo(366, 24, 378, 132);
      c.quadraticCurveTo(384, 200, 334, 246); c.lineTo(342, 276); c.quadraticCurveTo(460, 292, 472, 380); c.lineTo(472, 512); c.closePath();
    };
    body(); c.fillStyle = '#fff'; c.fill();
    c.save(); body(); c.clip();
    c.lineWidth = 30; c.strokeStyle = '#fff';
    c.fillStyle = ink; c.fillRect(0, 300, 512, 212);
    c.fillStyle = C.ink; c.beginPath(); c.moveTo(256, 300); c.lineTo(206, 282); c.lineTo(256, 380); c.lineTo(306, 282); c.fill();
    c.fillStyle = '#F0B58C'; round(c, 170, 74, 172, 196, 78);
    c.fillStyle = '#2B2340'; c.beginPath(); c.moveTo(156, 150); c.quadraticCurveTo(164, 44, 256, 44); c.quadraticCurveTo(352, 44, 356, 150); c.quadraticCurveTo(300, 92, 222, 118); c.quadraticCurveTo(180, 126, 156, 150); c.fill();
    c.fillStyle = C.ink; round(c, 138, 128, 42, 78, 18); round(c, 332, 128, 42, 78, 18);
    c.beginPath(); c.arc(218, 164, 11, 0, 7); c.arc(294, 164, 11, 0, 7); c.fill();
    c.lineWidth = 9; c.strokeStyle = C.ink; c.lineCap = 'round';
    c.beginPath(); c.arc(256, 196, 30, 0.25, Math.PI - 0.25); c.stroke();
    c.beginPath(); c.moveTo(160, 206); c.quadraticCurveTo(168, 244, 222, 238); c.stroke();
    c.restore();
    body(); c.lineWidth = 12; c.strokeStyle = '#fff'; c.stroke();
  });
}

/** Hanging banner with one big shape from the carpet. */
export function banner(k: number): HTMLCanvasElement {
  const pairs: [string, string][] = [[C.coral, C.cream], [C.teal, C.mustard], [C.mustard, C.ink], [C.lilac, C.ink], [C.sky, '#fff'], [C.ink, C.coral]];
  const [bg, ink] = pairs[k % pairs.length]!;
  return canvas(345, 600, (c) => {
    c.fillStyle = bg; c.fillRect(0, 0, 345, 600); c.fillStyle = c.strokeStyle = ink; c.lineWidth = 44; c.lineCap = c.lineJoin = 'round'; c.beginPath();
    if (k === 0) { c.moveTo(172, 110); for (let i = 0; i < 4; i++) c.quadraticCurveTo(i % 2 ? 60 : 285, 110 + (i + 0.5) * 95, 172, 110 + (i + 1) * 95); c.stroke(); }
    if (k === 1) { c.arc(172, 300, 92, 0, 7); c.stroke(); }
    if (k === 2) for (const y of [150, 300, 450]) { c.beginPath(); c.arc(172, y - 40, 84, 0, Math.PI); c.fill(); }
    if (k === 3) { c.moveTo(172, 190); c.lineTo(172, 410); c.moveTo(62, 300); c.lineTo(282, 300); c.stroke(); }
    if (k === 4) for (const y of [170, 330, 490]) { c.beginPath(); c.moveTo(82, y); c.lineTo(172, y - 110); c.lineTo(262, y); c.closePath(); c.fill(); }
    if (k === 5) for (let j = 0; j < 4; j++) for (let i = 0; i < 2; i++) { c.beginPath(); c.arc(112 + i * 120, 130 + j * 114, 34, 0, 7); c.fill(); }
  });
}

/** Back of a badge: the name again, like a shirt. */
export function badgeBack(name: string, ink: string, bot: boolean): HTMLCanvasElement {
  return canvas(384, 448, (c) => {
    c.fillStyle = bot ? '#C5CFD0' : ink; c.fillRect(0, 0, 384, 448);
    c.fillStyle = bot ? '#3B4A4D' : C.ink; round(c, 142, 26, 100, 24, 12);
    c.textAlign = 'center'; c.textBaseline = 'middle';
    fitText(c, name, 344, 150, 860, name.length > 5 ? 'extra-condensed' : 'normal'); c.fillText(name, 192, 232);
  });
}
