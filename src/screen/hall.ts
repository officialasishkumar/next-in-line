// Builds the hall: floor, walls, booths, lights, hiding places, belts and the cannon.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { BELT_Z, DOOR_Z, HALLS, propX, type Prop } from '../core/halls.ts';
import { banner, beltStrip, C, carpet, fitText, standee, texture } from './paint.ts';

const mat = (color: string, o: THREE.MeshStandardMaterialParameters = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.75, ...o });
export const M = {
  ink: mat(C.ink, { roughness: 0.5 }), steel: mat('#C9D2D4', { metalness: 0.7, roughness: 0.32 }), rubber: mat('#1A1F21', { roughness: 0.9 }),
  white: mat('#FFFFFF'), cream: mat(C.cream), case: mat('#26333B', { roughness: 0.55 }), card: mat('#C69C6D', { roughness: 0.95 }),
};

function box(w: number, h: number, d: number, m: THREE.Material, r = 0): THREE.Mesh {
  const g = r ? new RoundedBoxGeometry(w, h, d, 3, r) : new THREE.BoxGeometry(w, h, d);
  const b = new THREE.Mesh(g, m);
  b.castShadow = b.receiveShadow = true;
  return b;
}
const at = <T extends THREE.Object3D>(o: T, x: number, y: number, z: number): T => { o.position.set(x, y, z); return o; };

/** Joins everything that never moves into one piece per material, so a small laptop keeps up. */
function weld(g: THREE.Object3D): void {
  g.updateMatrixWorld(true);
  const back = g.matrixWorld.clone().invert(), sets = new Map<string, { m: THREE.Material; cast: boolean; got: boolean; list: THREE.BufferGeometry[] }>(), old: THREE.Mesh[] = [];
  g.traverse((o) => {
    if (!(o instanceof THREE.Mesh) || Array.isArray(o.material)) return;
    const k = `${o.material.uuid}${o.castShadow}${o.receiveShadow}`, geo = (o.geometry.index ? o.geometry.toNonIndexed() : o.geometry.clone()) as THREE.BufferGeometry;
    for (const n of Object.keys(geo.attributes)) if (!['position', 'normal', 'uv'].includes(n)) geo.deleteAttribute(n);
    geo.applyMatrix4(back.clone().multiply(o.matrixWorld));
    const s = sets.get(k) ?? { m: o.material, cast: o.castShadow, got: o.receiveShadow, list: [] as THREE.BufferGeometry[] };
    s.list.push(geo); sets.set(k, s); old.push(o);
  });
  for (const o of old) o.removeFromParent();
  for (const s of sets.values()) { const m = new THREE.Mesh(mergeGeometries(s.list), s.m); m.castShadow = s.cast; m.receiveShadow = s.got; g.add(m); }
}

export interface HallParts {
  group: THREE.Group;
  sun: THREE.DirectionalLight;
  sky: THREE.HemisphereLight;
  sign: { draw(big: string, small: string, hot: boolean, part?: number): void };
  glow: THREE.MeshBasicMaterial[];
  walls: THREE.MeshStandardMaterial[];
}

/** The board hanging over the door: a big word or number, a small one, and how much of the minute is gone. */
export interface Sign { draw(big: string, small: string, hot: boolean, part?: number): void }

export function buildHall(): HallParts {
  const group = new THREE.Group(), glow: THREE.MeshBasicMaterial[] = [];
  const lit = (color: string) => { const m = new THREE.MeshBasicMaterial({ color }); m.userData.base = new THREE.Color(color); glow.push(m); return m; };

  const floorTex = texture(carpet(), true);
  floorTex.repeat.set(5, 9);
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(40, 72), new THREE.MeshStandardMaterial({ map: floorTex, roughness: 0.96 }));
  floor.rotation.x = -Math.PI / 2; floor.receiveShadow = true;
  group.add(at(floor, 0, 0, 14));

  // Far wall with the doors people come in through.
  const wall = mat('#FFFFFF', { emissive: '#F2EFE6', emissiveIntensity: 0.34 });
  group.add(at(box(14, 9, 0.5, wall), -14, 4.5, DOOR_Z + 2), at(box(14, 9, 0.5, wall), 14, 4.5, DOOR_Z + 2), at(box(14, 4.6, 0.5, wall), 0, 6.7, DOOR_Z + 2));
  const out = new THREE.Mesh(new THREE.PlaneGeometry(14, 4.4), lit('#FFFDF2'));
  out.rotation.y = Math.PI;
  group.add(at(out, 0, 2.2, DOOR_Z + 2.4));
  for (const x of [-6.86, -3.5, 0, 3.5, 6.86]) group.add(at(box(0.22, 4.4, 0.3, M.ink), x, 2.2, DOOR_Z + 1.9));
  group.add(at(box(14.3, 0.3, 0.44, M.ink), 0, 4.4, DOOR_Z + 1.9));
  // The wall behind the spot. Only the replay looks this way.
  group.add(at(box(28, 9, 0.5, wall), 0, 4.5, -9.8));
  group.add(at(box(27, 0.5, 0.1, M.ink), 0, 0.25, -9.5));
  for (const [x, k] of [[-9, 2], [-3, 4], [3, 0], [9, 3]] as const) { const f = new THREE.Mesh(new THREE.PlaneGeometry(1.9, 3.3), new THREE.MeshStandardMaterial({ map: texture(banner(k)), roughness: 0.9 })); group.add(at(f, x, 5.6, -9.48)); }
  // Booths down both sides.
  const inks = [C.coral, C.mustard, C.sky, C.lilac, '#7ACB5B', '#F58FC0'];
  for (const side of [-1, 1]) for (let i = 0; i < 6; i++) {
    const z = 3.5 + i * 5, ink = inks[(i * 2 + (side > 0 ? 3 : 0)) % inks.length]!, b = new THREE.Group(), m = mat(ink);
    b.add(at(box(0.25, 3.5, 4.6, M.white), side * 3, 1.75, 0), at(box(3, 3.5, 0.14, m), side * 1.6, 1.75, -2.3), at(box(0.3, 0.85, 4.7, m, 0.06), side * 0.15, 3.3, 0));
    b.add(at(box(0.9, 1.05, 2.2, i % 2 ? M.white : M.ink, 0.06), side * 0.5, 0.52, 0.5));
    const scr = new THREE.Mesh(new THREE.PlaneGeometry(2.3, 1.3), lit(i % 2 ? '#DDF6FF' : '#FFF6D8'));
    scr.rotation.y = -side * Math.PI / 2;
    b.add(at(scr, side * 2.85, 2.05, 0));
    const disc = new THREE.Mesh(i % 3 === 0 ? new THREE.CylinderGeometry(0.26, 0.26, 0.06, 32) : i % 3 === 1 ? new THREE.BoxGeometry(0.42, 0.06, 0.42) : new THREE.CylinderGeometry(0.3, 0.3, 0.06, 3), M.white);
    disc.rotation.z = Math.PI / 2;
    b.add(at(disc, -side * 0.03, 3.3, 0));
    group.add(at(b, side * 9.7, 0, z));
  }
  for (const side of [-1, 1]) group.add(at(box(0.5, 9, 44, wall), side * 13.4, 4.5, 12));

  // Roof: white trusses and skylights.
  const roof = mat('#FFFFFF', { side: THREE.DoubleSide, emissive: '#DDE9EA', emissiveIntensity: 0.5 });
  const top = new THREE.Mesh(new THREE.PlaneGeometry(28, 46), roof);
  top.rotation.x = Math.PI / 2;
  group.add(at(top, 0, 9, 12));
  for (let z = -2; z <= 32; z += 5.6) {
    for (const y of [7.5, 8.4]) group.add(at(box(27, 0.14, 0.14, M.white), 0, y, z));
    for (let x = -12; x <= 12; x += 2) { const s = box(0.08, 1.35, 0.08, M.white); s.rotation.z = (x / 2) % 2 ? 0.8 : -0.8; s.castShadow = false; group.add(at(s, x, 7.95, z)); }
    for (const x of [-7, 0, 7]) { const s = new THREE.Mesh(new THREE.PlaneGeometry(4.6, 2.6), lit('#FFFFFF')); s.rotation.x = Math.PI / 2; group.add(at(s, x, 8.95, z + 2.8)); }
  }
  for (const o of group.children) if (o.position.y > 7) o.castShadow = false;

  // Banners over the booths.
  const flags: [number, number, number][] = [[-1, 3, 0], [1, 5.5, 1], [-1, 11.5, 2], [1, 14, 3], [-1, 20, 4], [1, 22.5, 5], [-1, 28.5, 1], [1, 30, 0]];
  for (const [side, z, k] of flags) {
    const f = new THREE.Mesh(new THREE.PlaneGeometry(2.3, 4), new THREE.MeshStandardMaterial({ map: texture(banner(k)), side: THREE.DoubleSide, roughness: 0.9 }));
    f.rotation.y = Math.PI - side * 0.28; f.castShadow = false;
    group.add(at(f, side * 10.4, 6.15, z));
  }

  weld(group);

  // Hanging sign. It carries the clock, so there is no panel over the game.
  const face = document.createElement('canvas'); face.width = 1120; face.height = 400;
  const signTex = texture(face), sg = new THREE.Group(), fm = new THREE.MeshBasicMaterial({ map: signTex });
  const front = new THREE.Mesh(new THREE.PlaneGeometry(5.6, 2), fm);
  front.rotation.y = Math.PI;
  sg.add(at(box(5.8, 2.2, 0.5, M.ink, 0.08), 0, 0, 0.3), front);
  for (const x of [-2.4, 2.4]) sg.add(at(box(0.04, 3, 0.04, M.steel), x, 2.4, 0.3));
  group.add(at(sg, 0, 5.2, 15));
  let was = '';
  const sign: Sign = {
    draw(big: string, small: string, hot: boolean, part = 0) {
      const k = big + '|' + small + hot; if (k === was) return; was = k;
      const c = face.getContext('2d')!;
      c.fillStyle = hot ? C.belt : C.ink; c.fillRect(0, 0, 1120, 400);
      c.fillStyle = '#fff'; c.textAlign = 'center'; c.textBaseline = 'middle';
      fitText(c, big, 1040, small ? 300 : 170, 880, small ? 'normal' : 'expanded'); c.fillText(big, 560, small ? 166 : 212);
      if (small) { c.fillStyle = hot ? '#fff' : C.mustard; fitText(c, small, 1000, 78, 760, 'expanded'); c.fillText(small, 560, 346); }
      if (part) { c.fillStyle = hot ? '#fff' : C.belt; c.fillRect(0, 382, 1120 * part, 18); }
      signTex.needsUpdate = true;
    },
  };

  const sky = new THREE.HemisphereLight('#FFFFFF', '#C9C2B0', 2.2), sun = new THREE.DirectionalLight('#FFF0D2', 3);
  sun.position.set(-9, 20, 2); sun.target.position.set(0, 0, 14);
  sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.03; sun.shadow.radius = 5;
  const s = sun.shadow.camera; s.left = -19; s.right = 19; s.top = 13; s.bottom = -13; s.near = 1; s.far = 45;
  group.add(sky, sun, sun.target);
  return { group, sun, sky, sign, glow, walls: [wall, roof] };
}

/** The hiding places of one hall. `move` places them for a moment in time. */
export function buildProps(hallId: string): { group: THREE.Group; move(time: number, down: number[], dt: number): void } {
  const hall = HALLS.find((h) => h.id === hallId)!, group = new THREE.Group(), lean: number[] = [];
  const inks = [C.coral, C.mustard, C.sky, C.lilac];
  const items = hall.props.map((p) => {
    const g = new THREE.Group();
    if (p.kind === 'case') roadCase(g, p, inks[p.id % 4]!);
    else if (p.kind === 'card') {
      const t = texture(standee(inks[p.id % 4]!));
      const f = new THREE.Mesh(new THREE.PlaneGeometry(p.hw * 2.25, p.h * 1.08), new THREE.MeshStandardMaterial({ map: t, alphaTest: 0.5, roughness: 0.95, side: THREE.DoubleSide }));
      f.rotation.y = Math.PI; f.castShadow = true; f.receiveShadow = true;
      g.add(at(f, 0, p.h * 0.54, 0));
      const leg = box(0.05, p.h * 0.8, 0.5, M.card); g.add(at(leg, 0, p.h * 0.4, 0.26));
    } else cart(g, p);
    weld(g);
    g.position.set(p.x, 0, p.z); group.add(g); lean.push(0);
    return g;
  });
  return {
    group,
    move(time, down, dt) {
      hall.props.forEach((p, i) => {
        const g = items[i]!;
        g.position.x = propX(p, time);
        if (p.kind === 'cart') g.rotation.y = Math.sin(time * 3 + i) * 0.03;
        if (p.kind === 'card') { lean[i]! += ((down[i]! > 0.35 ? 1 : 0) - lean[i]!) * Math.min(1, dt * 11); g.rotation.x = lean[i]! * 1.52; }
      });
    },
  };
}

function roadCase(g: THREE.Group, p: Prop, ink: string): void {
  const w = p.hw * 2, h = p.h - 0.16, d = 0.95;
  g.add(at(box(w, h, d, M.case, 0.03), 0, h / 2 + 0.16, 0));
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    g.add(at(box(0.07, h, 0.07, M.steel, 0.02), sx * w / 2, h / 2 + 0.16, sz * d / 2), at(box(0.17, 0.17, 0.17, M.steel, 0.06), sx * w / 2, h + 0.14, sz * d / 2), at(box(0.17, 0.17, 0.17, M.steel, 0.06), sx * w / 2, 0.2, sz * d / 2));
    const wh = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, 0.07, 16), M.rubber); wh.rotation.z = Math.PI / 2; g.add(at(wh, sx * (w / 2 - 0.15), 0.09, sz * (d / 2 - 0.12)));
  }
  for (const sz of [-1, 1]) g.add(at(box(w, 0.07, 0.07, M.steel, 0.02), 0, h + 0.15, sz * d / 2), at(box(w, 0.06, 0.05, M.steel), 0, h * 0.68, sz * d / 2));
  for (const x of [-w * 0.27, w * 0.27]) g.add(at(box(0.16, 0.2, 0.05, M.steel, 0.02), x, h * 0.68, -d / 2 - 0.01));
  const label = box(w * 0.42, h * 0.32, 0.02, mat(ink), 0); label.castShadow = false;
  g.add(at(label, 0, h * 0.37, -d / 2 - 0.02));
}

function cart(g: THREE.Group, p: Prop): void {
  const w = p.hw * 2, cloth = mat('#FFF8EC'), trim = mat(C.coral);
  g.add(at(box(w, 1.05, 0.85, cloth, 0.05), 0, 0.72, 0), at(box(w + 0.1, 0.1, 0.95, M.steel, 0.03), 0, 1.28, 0), at(box(w + 0.02, 0.2, 0.87, trim, 0.03), 0, 1.1, 0));
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) { const wh = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.13, 0.08, 18), M.rubber); wh.rotation.z = Math.PI / 2; wh.castShadow = true; g.add(at(wh, sx * (w / 2 - 0.2), 0.13, sz * 0.3)); }
  const cup = new THREE.CylinderGeometry(0.1, 0.075, 0.26, 14), dome = new THREE.SphereGeometry(0.33, 24, 12, 0, Math.PI * 2, 0, Math.PI / 2);
  const cm = mat(C.mustard);
  for (let i = 0; i < 5; i++) { const m = new THREE.Mesh(cup, i % 2 ? cm : M.white); m.castShadow = true; g.add(at(m, -w / 2 + 0.24 + i * 0.22, 1.46, i % 2 ? 0.12 : -0.14)); }
  const d = new THREE.Mesh(dome, M.steel); d.castShadow = true; g.add(at(d, w / 2 - 0.55, 1.34, 0));
}

/** Print that reads the right way round from either side. */
function bothWays<T extends THREE.Material>(m: T): T {
  m.onBeforeCompile = (sh) => { sh.fragmentShader = sh.fragmentShader.replace('#include <map_fragment>', 'vec2 mapAt = vMapUv; if (!gl_FrontFacing) mapAt.x = 1.0 - mapAt.x; diffuseColor *= texture2D(map, mapAt);'); };
  return m;
}

export interface Belts { group: THREE.Group; set(left: number, dt: number, snap?: boolean): void; text(t: string): void }

/** Three belts in front of the spot. They unhook one by one and wind back into the post. */
export function buildBelts(words: string): Belts {
  const group = new THREE.Group(), W = 7.4, out = [0, 0, 0];
  let tex = texture(beltStrip(words));
  const strips = [0, 1, 2].map((i) => {
    const z = BELT_Z - i * 0.62, y = 0.98;
    for (const sx of [-1, 1]) {
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 1.1, 18), M.ink), foot = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.3, 0.06, 28), M.ink), cap = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.085, 0.2, 18), M.steel);
      for (const m of [post, foot, cap]) m.castShadow = true;
      group.add(at(post, sx * W / 2, 0.55, z), at(foot, sx * W / 2, 0.03, z), at(cap, sx * W / 2, 1, z));
    }
    const geo = new THREE.PlaneGeometry(W, 0.17, 40, 1);
    geo.translate(-W / 2, 0, 0);
    const m = new THREE.Mesh(geo, bothWays(new THREE.MeshStandardMaterial({ map: tex, side: THREE.DoubleSide, roughness: 0.6 })));
    m.rotation.y = Math.PI; m.castShadow = true;
    group.add(at(m, -W / 2, y, z));
    return { m, geo, flat: geo.attributes.position!.array.slice() };
  });
  return {
    group,
    set(left, dt, snap) {
      strips.forEach((s, i) => {
        const want = i < 3 - left ? 1 : 0;
        out[i]! = snap ? want : want ? Math.min(1, out[i]! + dt * 2.6) : Math.max(0, out[i]! - dt * 4);
        const k = out[i]!, pos = s.geo.attributes.position!;
        s.m.visible = k < 0.995;
        for (let v = 0; v < pos.count; v++) {
          const x = s.flat[v * 3]!, far = -x / W; // 0 at the post it winds into, 1 at the free end
          pos.setX(v, x * (1 - k));
          pos.setY(v, s.flat[v * 3 + 1]! - Math.sin(far * Math.PI) * 0.05 - (k > 0 ? far * far * 0.6 * Math.sin(Math.min(1, k * 1.4) * Math.PI) : 0));
          pos.setZ(v, k > 0 && k < 1 ? Math.sin(far * 9 + k * 22) * 0.12 * far : 0);
        }
        pos.needsUpdate = true;
      });
    },
    text(t) { const n = texture(beltStrip(t)); for (const s of strips) { (s.m.material as THREE.MeshStandardMaterial).map = n; } tex.dispose(); tex = n; },
  };
}

/** T-shirt cannon on a stand. Points where the guard points. */
export function buildCannon(): { group: THREE.Group; aim(x: number, y: number, z: number, reload: number, dt: number): void; kick(): void } {
  const group = new THREE.Group(), head = new THREE.Group();
  const tube = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.17, 1.15, 32, 1, true), mat(C.mustard, { side: THREE.DoubleSide, roughness: 0.4 }));
  tube.rotation.x = Math.PI / 2;
  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.175, 0.03, 12, 32), M.ink), ring2 = ring.clone();
  const tank = new THREE.Mesh(new THREE.CapsuleGeometry(0.13, 0.5, 8, 20), M.steel); tank.rotation.x = Math.PI / 2;
  const roll = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 0.34, 20), M.white); roll.rotation.x = Math.PI / 2;
  head.add(at(tube, 0, 0, 0.2), at(ring, 0, 0, 0.78), at(ring2, 0, 0, -0.36), at(tank, 0, -0.29, 0.05), at(box(0.07, 0.3, 0.2, M.ink, 0.02), 0, -0.2, -0.2), roll);
  head.traverse((o) => { o.castShadow = true; });
  group.add(at(head, 0, 1.12, -1.5));
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.9, 12), M.ink);
  group.add(at(pole, 0, 0.45, -1.5), at(new THREE.Mesh(new THREE.CylinderGeometry(0.4, 0.44, 0.07, 28), M.ink), 0, 0.04, -1.5));
  let back = 0;
  const to = new THREE.Vector3(0, 1, 14), look = new THREE.Object3D();
  return {
    group,
    aim(x, y, z, reload, dt) {
      to.lerp(new THREE.Vector3(x, y, z), Math.min(1, dt * 22));
      look.position.set(0, 1.12, -1.5); look.lookAt(to);
      head.quaternion.copy(look.quaternion);
      back = Math.max(0, back - dt * 5);
      head.position.set(0, 1.12 + back * 0.03, -1.5 - back * 0.16);
      roll.position.z = -0.62 + (1 - reload) * 0.72; roll.visible = reload < 0.9;
    },
    kick() { back = 1; },
  };
}
