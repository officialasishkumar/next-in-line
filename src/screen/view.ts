// Draws one Frame, live or replayed, from one of four cameras.
import * as THREE from 'three';
import type { Frame } from '../core/booth.ts';
import { BELT_Z, HALLS, propX } from '../core/halls.ts';
import { buildBelts, buildCannon, buildHall, buildProps, type Belts, type HallParts } from './hall.ts';
import { C, canvas, colorOf, fitText, FONT, PEOPLE } from './paint.ts';
import { BadgePerson, Bits, Shirts } from './people.ts';

export type Shot = 'guard' | 'attract' | 'chase' | 'finish' | 'crowd';
export interface Who { name: string; bot: boolean }

export class View {
  renderer: THREE.WebGLRenderer;
  scene = new THREE.Scene();
  camera = new THREE.PerspectiveCamera(48, 1.78, 0.1, 90);
  hall: HallParts;
  belts: Belts;
  cannon = buildCannon();
  bits = new Bits();
  private shirts = new Shirts();
  private people = new Map<string, BadgePerson>();
  private guard: BadgePerson | null = null;
  private guardKey = '';
  private props: ReturnType<typeof buildProps> | null = null;
  private propsFor = '';
  private built = new Map<string, ReturnType<typeof buildProps>>();
  private torch = new THREE.SpotLight('#FFF4D6', 0, 60, 0.2, 0.55, 0);
  private dark = 0;
  private shake = 0;
  private eye = new THREE.Vector3(0, 2.4, -3.6);
  private look = new THREE.Vector3(0, 0.9, 12);
  private shot: Shot = 'attract';
  private ray = new THREE.Raycaster();
  private ratio = 1;
  private slow = 0;
  private bg = new THREE.Color('#E9EFEA');
  you = '';
  who: (id: string) => Who = () => ({ name: 'BOT', bot: true });

  constructor(el: HTMLCanvasElement, beltText: string) {
    this.renderer = new THREE.WebGLRenderer({ canvas: el, antialias: true, powerPreference: 'high-performance' });
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.renderer.toneMapping = THREE.NeutralToneMapping;
    this.renderer.toneMappingExposure = 0.95;
    this.scene.background = this.bg;
    this.scene.fog = new THREE.Fog('#E9EFEA', 26, 70);
    this.hall = buildHall();
    this.belts = buildBelts(beltText);
    this.scene.add(this.hall.group, this.belts.group, this.cannon.group, this.shirts.group, this.bits.mesh, this.torch, this.torch.target);
    this.ratio = Math.min(devicePixelRatio, 1.75);
    this.resize();
    addEventListener('resize', () => this.resize());
  }

  resize(): void {
    const w = innerWidth, h = innerHeight;
    this.renderer.setPixelRatio(this.ratio);
    this.renderer.setSize(w, h, false);
    this.lens(w / h);
  }

  /** Keeps the whole width of the hall in view on any shape of screen. */
  private lens(aspect: number): void {
    const want = this.shot === 'guard' || this.shot === 'attract' ? 74 : 62;
    const v = 2 * Math.atan(Math.tan((want / 2) * Math.PI / 180) / aspect) * 180 / Math.PI;
    this.camera.fov = Math.max(34, Math.min(72, v));
    this.camera.aspect = aspect;
    this.camera.updateProjectionMatrix();
  }

  /** Where a click lands. Takes its depth from the runner the click is nearest to. */
  /** Where a point in the hall lands in the camera's picture, -1 to 1 both ways. */
  // noinspection JSUnusedGlobalSymbols (the robots in tools aim with it)
  toPicture(x: number, y: number, z: number): { x: number; y: number } { const p = new THREE.Vector3(x, y, z).project(this.camera); return { x: p.x, y: p.y }; }
  aimAt(px: number, py: number, f: Frame): { x: number; y: number; z: number } {
    this.ray.setFromCamera(new THREE.Vector2((px / innerWidth) * 2 - 1, 1 - (py / innerHeight) * 2), this.camera);
    const o = this.ray.ray.origin, d = this.ray.ray.direction;
    const atZ = (z: number) => { const k = (z - o.z) / d.z; return { x: o.x + d.x * k, y: o.y + d.y * k, z }; };
    let best: ReturnType<typeof atZ> | null = null, score = 1e9;
    for (const r of f.runners) {
      if (r.phase !== 'run' && r.phase !== 'duck') continue;
      const p = atZ(r.z), dx = Math.abs(p.x - r.x), dy = Math.abs(p.y - 0.9);
      if (dx > 2.6 || dy > 1.7) continue;
      const s = dx + dy * 0.8 + r.z * 0.02;
      if (s < score) { score = s; best = p; }
    }
    if (best) { best.y = Math.max(0.35, Math.min(1.5, best.y)); return best; }
    const hall = HALLS.find((h) => h.id === f.hall)!;
    for (const p of [...hall.props].sort((a, b) => a.z - b.z)) {
      const q = atZ(p.z); if (Math.abs(q.x - propX(p, f.carts)) < p.hw && q.y > 0 && q.y < p.h) return q;
    }
    const k = d.y < -0.01 ? -o.y / d.y : 1e9;
    return k * d.z + o.z < 32 ? { x: o.x + d.x * k, y: 0.05, z: o.z + d.z * k } : atZ(31);
  }

  setGuard(name: string, bot: boolean, ink: string): void {
    const k = name + bot + ink; if (k === this.guardKey) return; this.guardKey = k;
    if (this.guard) { this.scene.remove(this.guard.group); this.guard.dispose(); }
    this.guard = new BadgePerson(name, ink, bot);
    this.scene.add(this.guard.group);
  }

  private hero(f: Frame, id: string | null): { x: number; z: number } {
    const r = f.runners.find((q) => q.id === id) ?? [...f.runners].filter((q) => q.phase === 'run' || q.phase === 'hidden').sort((a, b) => a.z - b.z)[0];
    return r ?? { x: 0, z: 12 };
  }

  /** Where across the hall the finish happens. */
  private spot(f: Frame, hero: string | null): number { return hero ? this.hero(f, hero).x * 0.6 : 0; }

  private aimCamera(shot: Shot, f: Frame, t: number, dt: number, hero: string | null): void {
    const cut = shot !== this.shot, e = new THREE.Vector3(), l = new THREE.Vector3(), tall = this.camera.aspect < 1;
    this.shot = shot;
    if (shot === 'guard') { e.set(f.aim.x * 0.02, tall ? 3.4 : 2.45, tall ? -7.5 : -3.9); l.set(f.aim.x * 0.05, 1.0, 12); }
    if (shot === 'attract') { e.set(Math.sin(t * 0.16) * 3.4, (tall ? 4 : 3) + Math.sin(t * 0.11) * 0.5, tall ? -8 : -5.2); l.set(Math.sin(t * 0.13) * -1.4, 1.2, 12); }
    if (shot === 'chase') { const h = this.hero(f, hero); e.set(h.x * 0.9 + 0.9, 2.95, h.z + 3.9); l.set(h.x * 0.8, 0.45, h.z - 3); }
    if (shot === 'finish') { const x = this.spot(f, hero); e.set(x - 1.5 + Math.sin(t * 0.35) * 0.25, 1.15, tall ? -7.2 : -5.3); l.set(x + 0.15, hero ? 1.12 : 1.25, 2); }
    if (shot === 'crowd') { e.set(Math.sin(t * 0.5) * 0.45, 1.75, tall ? 15.5 : 18.9); l.set(0, tall ? 2.6 : 1.5, 31); }
    const k = cut ? 1 : 1 - Math.exp(-dt * (shot === 'chase' ? 7 : 9));
    this.eye.lerp(e, k); this.look.lerp(l, k);
    this.shake = Math.max(0, this.shake - dt * 4);
    this.camera.position.copy(this.eye); this.camera.position.y += Math.sin(t * 90) * 0.035 * this.shake;
    this.camera.lookAt(this.look);
    if (cut) this.lens(this.camera.aspect);
  }

  /** Puts the scene into the state of this frame. */
  private pose(f: Frame, dt: number, shot: Shot, hero: string | null, done: number): void {
    if (this.propsFor !== f.hall) {
      if (this.props) this.scene.remove(this.props.group);
      // Each hall is built once and kept, so a long day does not fill the memory.
      this.props = this.built.get(f.hall) ?? buildProps(f.hall);
      this.built.set(f.hall, this.props); this.propsFor = f.hall; this.scene.add(this.props.group);
    }
    this.props!.move(f.carts, f.cardDown, dt);
    this.props!.group.visible = shot !== 'crowd';
    const seen = new Set<string>();
    for (const r of f.runners) {
      seen.add(r.id);
      const w = this.who(r.id);
      let p = this.people.get(r.id);
      if (!p) { p = new BadgePerson(w.name, colorOf(r.id, w.bot), w.bot, r.id === this.you); this.people.set(r.id, p); this.scene.add(p.group); }
      p.name(w.name, w.bot, r.id === this.you);
      p.pose(r.x, r.z, r.phase, r.timer, f.time, dt);
      p.tags = shot === 'guard' || shot === 'attract';
    }
    // The finish: the winner leaps over the line into the spot and the guard is pushed out.
    const fin = shot === 'finish', k = fin ? 1 - (1 - Math.min(1, done)) ** 3 : 0, x = this.spot(f, hero), win = hero ? f.runners.find((r) => r.id === hero) : undefined;
    if (win && fin) { const p = this.people.get(win.id)!; p.pose(win.x + (x - win.x) * k, win.z + (-0.7 - win.z) * k, 'run', 0, f.time, dt); p.lean(0.2 * k, 0.1 * k, Math.sin(k * Math.PI * 0.72) * 0.55); }
    for (const [id, p] of this.people) if (!seen.has(id)) { this.scene.remove(p.group); p.dispose(); this.people.delete(id); }
    if (this.guard) { this.guard.group.visible = shot === 'chase' || shot === 'finish' || shot === 'crowd'; 
      if (fin && hero) { this.guard.pose(x + 0.5 + k * 1.15, -1.7 + k * 0.4, 'run', 0, f.time, dt, Math.PI * (1 - k) + 0.25 * k); this.guard.lean(0, -0.5 * k, 0.12 * k); }
      else if (fin) { this.guard.pose(0, -1.6, 'door', 0, f.time, dt, 0.1); this.guard.lean(0, Math.sin(f.time * 9 + done * 9) * 0.09, Math.abs(Math.sin(done * 7)) * 0.28); }
      else this.guard.pose(0.55, -2.5, 'door', 0, f.time, dt, Math.PI - 0.15);
    }
    this.cannon.group.position.set(fin ? (hero ? x + 2.6 * k : 1.5) : 0, 0, fin && !hero ? 0.3 : 0); this.cannon.group.rotation.z = fin && hero ? -0.9 * k : 0;
    this.shirts.set(f.shirts, f.time);
    this.cannon.aim(f.aim.x, f.aim.y, f.aim.z, f.reload, dt);
    const want = HALLS.find((h) => h.id === f.hall)!.dark && shot !== 'crowd' ? 1 : 0;
    this.dark += (want - this.dark) * Math.min(1, dt * 3);
    const d = this.dark;
    this.hall.sky.intensity = 2.2 - d * 2; this.hall.sun.intensity = 3 * (1 - d * 0.985);
    for (const m of this.hall.walls) m.emissiveIntensity = 0.4 * (1 - d);
    for (const m of this.hall.glow) m.color.copy(m.userData.base as THREE.Color).multiplyScalar(1 - d * 0.93);
    this.bg.set('#E9EFEA').lerp(new THREE.Color('#0B1719'), d); (this.scene.fog as THREE.Fog).color.copy(this.bg);
    this.torch.intensity = d * 7; this.torch.position.set(0, 3.2, -3); this.torch.target.position.lerp(new THREE.Vector3(f.aim.x, 0.8, f.aim.z), Math.min(1, dt * 14));
  }

  /** Cloth, dust and belts for things that just happened. */
  effects(events: Frame['events'], live: boolean): void {
    for (const e of events) {
      if (e.t === 'shot') { this.cannon.kick(); if (live) this.shake = 1; }
      if (e.t === 'hit') this.bits.burst(e.x, 1, e.z, 14, ['#fff', '#fff', C.belt], 4.2, 0.9);
      if (e.t === 'thud') this.bits.burst(e.x, e.y, e.z - 0.55, 5, ['#fff', C.belt], 2, 0.5);
      if (e.t === 'floor') this.bits.burst(e.x, 0.1, e.z, 3, ['#fff'], 1.5, 0.4);
      if (e.t === 'belt') this.bits.burst(0, 1, BELT_Z, 10, [C.belt, C.mustard], 3, 0.7);
      if (e.t === 'end') { this.bits.burst(-1.5, 0.6, 1, 65, PEOPLE, 7, 4, 4.2); this.bits.burst(1.8, 0.6, 1, 65, PEOPLE, 7, 4, 4.2); }
    }
  }

  /** `done` counts seconds since the finish. */
  draw(f: Frame, shot: Shot, t: number, dt: number, hero: string | null = null, done = 0): void {
    this.pose(f, dt, shot, hero, done);
    this.belts.set(f.belts, dt);
    this.bits.step(dt);
    this.aimCamera(shot, f, t, dt, hero);
    this.renderer.render(this.scene, this.camera);
    // Give up sharpness before smoothness on a slow laptop.
    if (dt > 0.024) this.slow++; else this.slow = Math.max(0, this.slow - 0.5);
    if (this.slow > 90 && this.ratio > 0.8) { this.ratio = Math.max(0.8, this.ratio * 0.8); this.slow = 0; this.resize(); }
  }

  /** The finish as a picture for the phones. */
  photo(f: Frame, hero: string | null, done: number, line: string, sub: string): string {
    const W = 1080, H = 1080, size = new THREE.Vector2(); this.renderer.getSize(size);
    this.renderer.setPixelRatio(1); this.renderer.setSize(W, H, false);
    const a = this.camera.aspect;
    this.aimCamera('finish', f, 0, 1, hero); this.camera.fov = 45; this.camera.aspect = 1; this.camera.updateProjectionMatrix();
    this.pose(f, 0.001, 'finish', hero, done); this.renderer.render(this.scene, this.camera);
    const out = canvas(W, 1350, (c) => {
      c.fillStyle = '#fff'; c.fillRect(0, 0, W, 1350);
      c.drawImage(this.renderer.domElement, 0, 0, W, H, 36, 36, W - 72, W - 72);
      c.fillStyle = C.ink; c.textAlign = 'left'; c.textBaseline = 'alphabetic';
      fitText(c, line, W - 84, 120, 880, 'semi-expanded'); c.fillText(line, 40, 1180);
      c.fillStyle = C.belt; c.font = `750 54px ${FONT}`; c.fillText(sub, 42, 1270);
    });
    this.camera.aspect = a; this.resize();
    return out.toDataURL('image/jpeg', 0.84);
  }
}
