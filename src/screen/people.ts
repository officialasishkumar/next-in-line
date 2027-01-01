// A person in the hall is their own name badge, on legs.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { badge, badgeBack, C, canvas, FONT, texture } from './paint.ts';
import { M } from './hall.ts';

const W = 1.06, H = 1.22;
const geo = {
  card: new RoundedBoxGeometry(W, H, 0.09, 4, 0.045),
  face: (() => { // rounded rectangle with its own picture coordinates
    const s = new THREE.Shape(), w = W - 0.05, h = H - 0.05, r = 0.07, x = -w / 2, y = -h / 2;
    s.moveTo(x + r, y); s.lineTo(x + w - r, y); s.quadraticCurveTo(x + w, y, x + w, y + r); s.lineTo(x + w, y + h - r); s.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
    s.lineTo(x + r, y + h); s.quadraticCurveTo(x, y + h, x, y + h - r); s.lineTo(x, y + r); s.quadraticCurveTo(x, y, x + r, y);
    const g = new THREE.ShapeGeometry(s, 6), p = g.attributes.position!, uv = g.attributes.uv!;
    for (let i = 0; i < p.count; i++) uv.setXY(i, p.getX(i) / w + 0.5, p.getY(i) / h + 0.5);
    return g;
  })(),
  leg: new THREE.CapsuleGeometry(0.07, 0.26, 4, 12),
  shoe: new RoundedBoxGeometry(0.19, 0.14, 0.36, 3, 0.06),
  strap: new THREE.TubeGeometry(new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.1, 0.54, 0), new THREE.Vector3(-0.3, 0.84, 0.16), new THREE.Vector3(-0.2, 1.02, 0.42), new THREE.Vector3(0.1, 1.05, 0.5), new THREE.Vector3(0.3, 0.9, 0.3), new THREE.Vector3(0.1, 0.54, 0),
  ]), 28, 0.032, 6),
  roll: new THREE.CylinderGeometry(0.15, 0.15, 0.4, 18),
};

/** A folded-flat T-shirt, used when somebody is wrapped in one. */
const tee = (() => {
  const s = new THREE.Shape();
  const half: [number, number][] = [[0.15, 0.56], [0.36, 0.5], [0.72, 0.2], [0.52, -0.02], [0.4, 0.1], [0.42, -0.62]];
  s.moveTo(-0.15, 0.56); s.quadraticCurveTo(0, 0.42, 0.15, 0.56);
  for (const [x, y] of half.slice(1)) s.lineTo(x, y);
  for (const [x, y] of [...half].reverse().slice(0, -1)) s.lineTo(-x, y);
  s.closePath();
  const g = new THREE.ExtrudeGeometry(s, { depth: 0.05, bevelEnabled: true, bevelSize: 0.03, bevelThickness: 0.03, bevelSegments: 2 });
  const p = g.attributes.position!;
  for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i); p.setZ(i, p.getZ(i) + Math.sin(x * 7 + y * 3) * 0.03 + x * x * 0.32); }
  g.computeVertexNormals();
  return g;
})();
const teeMat = new THREE.MeshStandardMaterial({ color: '#FFFFFF', roughness: 0.95, side: THREE.DoubleSide });
const teeMark = new THREE.Mesh(new THREE.PlaneGeometry(0.62, 0.3), new THREE.MeshStandardMaterial({ transparent: true, roughness: 0.95, map: texture(canvas(310, 150, (c) => {
  c.fillStyle = C.belt; c.textAlign = 'center'; c.textBaseline = 'middle'; c.font = `900 74px ${FONT}`; c.fillText('BACK', 155, 42); c.font = `900 50px ${FONT}`; c.fillText('OF THE LINE', 155, 112, 300);
})) }));

export class BadgePerson {
  group = new THREE.Group();
  private readonly tilt = new THREE.Group();
  private readonly legs: THREE.Group[] = [];
  private readonly shirt: THREE.Mesh;
  private readonly strap: THREE.Mesh;
  private readonly face: THREE.Mesh;
  private readonly back: THREE.Mesh;
  private readonly tag: THREE.Sprite;
  private walk = 0;
  private low = 0;
  private fall = 0;
  private lastX = 0;
  private lastZ = 0;
  private shown = '';
  readonly ink: string;
  tags = true;

  constructor(name: string, ink: string, bot: boolean, you = false) {
    this.ink = ink;
    const card = new THREE.Mesh(geo.card, M.white); card.castShadow = true;
    this.face = new THREE.Mesh(geo.face, new THREE.MeshStandardMaterial({ roughness: 0.45 }));
    this.face.rotation.y = Math.PI; this.face.position.z = -0.05;
    this.back = new THREE.Mesh(geo.face, new THREE.MeshStandardMaterial({ roughness: 0.45 })); this.back.position.z = 0.05;
    const inkMat = new THREE.MeshStandardMaterial({ color: ink, roughness: 0.6 });
    this.strap = new THREE.Mesh(geo.strap, inkMat); this.strap.castShadow = true;
    this.shirt = new THREE.Mesh(tee, teeMat); this.shirt.castShadow = true; this.shirt.rotation.y = Math.PI; this.shirt.position.z = -0.14; this.shirt.visible = false;
    const mark = teeMark.clone(); mark.position.z = 0.13; this.shirt.add(mark);
    const body = new THREE.Group(); body.add(card, this.face, this.back, this.strap, this.shirt); body.position.y = H / 2 + 0.36; body.name = 'body';
    this.tilt.add(body);
    for (const sx of [-0.24, 0.24]) {
      const leg = new THREE.Group(), l = new THREE.Mesh(geo.leg, M.ink), s = new THREE.Mesh(geo.shoe, inkMat);
      l.position.y = -0.18; s.position.set(0, -0.36, -0.07); l.castShadow = s.castShadow = true;
      leg.add(l, s); leg.position.set(sx, 0.43, 0); this.tilt.add(leg); this.legs.push(leg);
    }
    this.group.add(this.tilt);
    // A small flag over people in hiding, so they can find themselves.
    this.tag = new THREE.Sprite(new THREE.SpriteMaterial({ transparent: true, depthTest: false }));
    this.tag.renderOrder = 5; this.tag.visible = false;
    this.group.add(this.tag);
    this.name(name, bot, you);
  }

  name(name: string, bot: boolean, you: boolean): void {
    const k = name + bot + you; if (k === this.shown) return; this.shown = k;
    const m = this.face.material as THREE.MeshStandardMaterial;
    m.map?.dispose(); m.map = texture(badge(name, this.ink, bot)); m.needsUpdate = true;
    const bm = this.back.material as THREE.MeshStandardMaterial; bm.map?.dispose(); bm.map = texture(badgeBack(name, this.ink, bot)); bm.needsUpdate = true;
    if (bot) { this.tag.visible = false; this.tag.userData.on = false; return; }
    this.tag.userData.on = true;
    const label = you ? 'YOU' : name;
    const el = canvas(512, 150, (c) => {
      c.font = `850 76px ${FONT}`; const w = Math.min(470, c.measureText(label).width + 56);
      c.fillStyle = you ? C.ink : this.ink; c.beginPath(); c.roundRect(256 - w / 2, 8, w, 104, 30); c.fill();
      c.beginPath(); c.moveTo(232, 110); c.lineTo(256, 142); c.lineTo(280, 110); c.fill();
      c.fillStyle = you ? '#fff' : C.ink; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(label, 256, 64, 440);
    });
    const tm = this.tag.material; tm.map?.dispose(); tm.map = texture(el); tm.needsUpdate = true;
    this.tag.userData.you = you;
  }

  /** `yaw` turns the whole person: 0 faces the spot. */
  pose(x: number, z: number, phase: string, timer: number, time: number, dt: number, yaw = 0): void {
    const g = this.group, moved = Math.hypot(x - this.lastX, z - this.lastZ);
    const jump = moved > 1.5; this.lastX = x; this.lastZ = z;
    g.position.set(x, 0, z); g.rotation.y = yaw;
    const running = phase === 'run' || phase === 'through', down = phase === 'down', low = phase === 'hidden' || phase === 'duck';
    if (running && !jump) this.walk += Math.min(0.5, moved * 2.5);
    const k = Math.min(1, dt * 16);
    this.low += ((low ? 1 : 0) - this.low) * k;
    this.fall += ((down ? 1 : 0) - this.fall) * Math.min(1, dt * (down ? 9 : 14));
    if (jump) { this.low = low ? 1 : 0; this.fall = down ? 1 : 0; }
    const swing = Math.sin(this.walk), stride = running ? 1 : 0;
    this.legs[0]!.rotation.x = swing * 0.95 * stride - this.fall * 0.7; this.legs[1]!.rotation.x = -swing * 0.95 * stride - this.fall * 1.2;
    for (const l of this.legs) { l.scale.y = 1 - this.low * 0.62; l.position.y = 0.43 * (1 - this.low * 0.62); }
    const idle = phase === 'door' ? Math.abs(Math.sin(time * 3 + x * 2)) * 0.05 : 0;
    const body = this.tilt.getObjectByName('body')!;
    body.position.y = (H / 2) * (1 - this.low * 0.34) + 0.36 * (1 - this.low * 0.55) + Math.abs(Math.cos(this.walk)) * 0.08 * stride + idle;
    body.scale.y = 1 - this.low * 0.34;
    body.rotation.z = swing * 0.07 * stride; body.rotation.x = -0.13 * stride * (1 - this.fall);
    this.strap.rotation.x = Math.sin(this.walk * 2) * 0.16 * stride + (running ? 0.35 : 0);
    this.tilt.rotation.x = this.fall * 1.28; this.tilt.position.y = this.fall * 0.16;
    this.tilt.rotation.z = this.fall * Math.sin(x * 5) * 0.4;
    this.shirt.visible = down; if (down) { const s = 0.5 + this.fall * 0.62; this.shirt.scale.set(s, s, 1); }
    this.tag.visible = this.tags && !!this.tag.userData.on && (this.tag.userData.you || low);
    if (this.tag.visible) { const s = 0.9 + z * 0.052; this.tag.scale.set(s * 1.5, s * 0.44, 1); this.tag.position.y = (low ? 1.6 : 1.95) + s * 0.24; }
    void timer;
  }

  /** Lean over, for the finish: the guard is pushed aside, the winner leaps. */
  lean(x: number, z: number, up: number): void { this.tilt.rotation.x += x; this.tilt.rotation.z += z; this.tilt.position.y += up; }

  dispose(): void { (this.back.material as THREE.MeshStandardMaterial).map?.dispose(); (this.face.material as THREE.MeshStandardMaterial).map?.dispose(); this.tag.material.map?.dispose(); }
}

/** Shirts in the air, with a soft trail. */
export class Shirts {
  group = new THREE.Group();
  private pool: THREE.Group[] = [];
  private make(): THREE.Group {
    const g = new THREE.Group(), r = new THREE.Mesh(geo.roll, teeMat); r.rotation.z = Math.PI / 2; r.castShadow = true;
    const band = new THREE.Mesh(new THREE.CylinderGeometry(0.156, 0.156, 0.11, 18), new THREE.MeshStandardMaterial({ color: C.belt, roughness: 0.8 })); band.rotation.z = Math.PI / 2;
    const roll = new THREE.Group(); roll.add(r, band);
    const trail = new THREE.Mesh(new THREE.ConeGeometry(0.15, 2.6, 12, 1, true), new THREE.MeshBasicMaterial({ color: '#fff', transparent: true, opacity: 0.3, depthWrite: false, side: THREE.DoubleSide }));
    trail.rotation.x = -Math.PI / 2; trail.position.z = -1.35;
    g.add(roll, trail); this.group.add(g); this.pool.push(g);
    return g;
  }
  set(list: { id: number; x: number; y: number; z: number }[], time: number): void {
    list.forEach((s, i) => {
      const g = this.pool[i] ?? this.make();
      g.visible = true; g.position.set(s.x, s.y, s.z);
      g.lookAt(s.x + (s.x / (s.z + 2)), s.y - 0.05, s.z + 1);
      g.children[0]!.rotation.x = time * 26 + s.id;
    });
    for (let i = list.length; i < this.pool.length; i++) this.pool[i]!.visible = false;
  }
}

/** Bits of cloth, dust and confetti. One draw call. */
export class Bits {
  mesh: THREE.InstancedMesh;
  private v: { p: THREE.Vector3; v: THREE.Vector3; r: THREE.Euler; w: number; life: number; s: number; g: number }[] = [];
  private at = 0;
  constructor() {
    const n = 260;
    this.mesh = new THREE.InstancedMesh(new THREE.PlaneGeometry(0.15, 0.11), new THREE.MeshStandardMaterial({ side: THREE.DoubleSide, roughness: 0.9 }), n);
    this.mesh.frustumCulled = false;
    for (let i = 0; i < n; i++) { this.v.push({ p: new THREE.Vector3(0, -9, 0), v: new THREE.Vector3(), r: new THREE.Euler(), w: 0, life: 0, s: 1, g: 9 }); this.mesh.setColorAt(i, new THREE.Color('#fff')); }
    this.step(0);
  }
  burst(x: number, y: number, z: number, n: number, inks: string[], power: number, life: number, g = 9): void {
    for (let i = 0; i < n; i++) {
      const k = this.at++ % this.v.length, b = this.v[k]!, a = Math.random() * 6.3, up = Math.random();
      b.p.set(x, y, z); b.v.set(Math.cos(a) * power * Math.random(), power * (0.35 + up * 0.8), Math.sin(a) * power * Math.random());
      b.r.set(a, up * 6, a * 2); b.w = (Math.random() - 0.5) * 16; b.life = life * (0.6 + Math.random() * 0.6); b.s = 0.7 + Math.random() * 1.1; b.g = g;
      this.mesh.setColorAt(k, new THREE.Color(inks[i % inks.length]!));
    }
    if (this.mesh.instanceColor) this.mesh.instanceColor.needsUpdate = true;
  }
  private m = new THREE.Matrix4();
  private q = new THREE.Quaternion();
  private sc = new THREE.Vector3();
  step(dt: number): void {
    this.v.forEach((b, i) => {
      b.life -= dt;
      b.v.y -= b.g * dt; b.v.multiplyScalar(1 - dt * 1.6); b.p.addScaledVector(b.v, dt);
      if (b.p.y < 0.02 && b.life > 0) { b.p.y = 0.02; b.v.set(0, 0, 0); b.w = 0; }
      b.r.x += b.w * dt; b.r.y += b.w * 0.7 * dt;
      const s = b.life > 0 ? b.s * Math.min(1, b.life * 3) : 0;
      this.m.compose(b.p, this.q.setFromEuler(b.r), this.sc.setScalar(s)); this.mesh.setMatrixAt(i, this.m);
    });
    this.mesh.instanceMatrix.needsUpdate = true;
  }
}
