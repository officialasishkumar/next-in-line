// The whole game as plain data, and one function that moves it on by a step. No drawing, no network, no clock.
// The big screen, the tests and the balance runs all use this same file.

import { BELT_Z, DOOR_Z, HALL_HW, HALLS, propX, type Hall, type Prop } from './halls.ts';
import { rng, type Rng } from './rng.ts';

export const DT = 1 / 60;
export const ROUND_SECONDS = 60;
export const BELTS = 3;
/** Bots fill the hall up to FIELD_MIN. */
export const FIELD_MIN = 8;
export const FIELD_MAX = 24;

export const RUN_SPEED = 3.5;
export const SHIRT_SPEED = 46;
export const SHIRT_G = 9;
export const MUZZLE = { x: 0, y: 1.55, z: -1.2 };
export const STAND_H = 1.5;
export const DUCK_H = 0.72;
/** How close a shirt has to pass. Wider than the badge, so a near miss is a hit. */
export const HIT_R = 0.72;
/** Knobs that keep a round fair for any size of line. Set by tools/tune.ts. */
export const TUNE = {
  pace8: 1.31, pace24: 0.67,      // running speed with 8 and with 24 in the hall
  reload8: 0.55, reload24: 0.5,   // seconds between shirts
  down8: 1.36, down24: 3.65,      // seconds wrapped in a shirt
  rush: 0.72,                     // how much faster everyone is by the last second
};
const mix = (a: number, b: number, n: number) => {
  const k = Math.max(0, Math.min(1, Math.log2(Math.max(1, n) / FIELD_MIN) / Math.log2(FIELD_MAX / FIELD_MIN)));
  return a + (b - a) * k;
};
export const paceFor = (n: number, time: number) => mix(TUNE.pace8, TUNE.pace24, n) * (1 + TUNE.rush * Math.min(1, time / ROUND_SECONDS));
export const reloadFor = (n: number) => mix(TUNE.reload8, TUNE.reload24, n);
export const downFor = (n: number) => mix(TUNE.down8, TUNE.down24, n);
const CARD_DOWN_SECONDS = 9;
const GRACE_SECONDS = 1.1;

export type Phase = 'door' | 'hidden' | 'run' | 'duck' | 'down' | 'through';

export interface Runner {
  id: string;
  bot: boolean;
  /** Waiting bonus, 0 to 0.3. People who have waited longer run faster. */
  bonus: number;
  phase: Phase;
  hold: boolean;
  x: number;
  z: number;
  /** Prop this runner is at or heading for. -1 is the door, ROWS.length is the belt. */
  row: number;
  prop: number;
  tx: number;
  tz: number;
  timer: number;
  dodging: number;
  cuts: number;
  hits: number;
}

export interface Shirt {
  id: number;
  x: number; y: number; z: number;
  vx: number; vy: number; vz: number;
  age: number;
}

export type GameEvent =
  | { t: 'shot'; id: number }
  | { t: 'hit'; runner: string; x: number; z: number; far: number }
  | { t: 'dodge'; runner: string }
  | { t: 'thud'; prop: number; x: number; y: number; z: number }
  | { t: 'floor'; x: number; z: number }
  | { t: 'card'; prop: number }
  | { t: 'belt'; runner: string; left: number }
  | { t: 'end'; by: string | null; seconds: number };

export interface Game {
  hall: Hall;
  time: number;
  runners: Runner[];
  shirts: Shirt[];
  cardDown: number[];
  belts: number;
  reload: number;
  reloadFull: number;
  shots: number;
  tags: number;
  over: boolean;
  by: string | null;
  seconds: number;
  events: GameEvent[];
  rand: Rng;
  nextShirt: number;
  doors: number;
}

export function newGame(hallId: string, seed: number): Game {
  const hall = HALLS.find((h) => h.id === hallId) ?? HALLS[0]!;
  return {
    hall, time: 0, runners: [], shirts: [], cardDown: hall.props.map(() => 0),
    belts: BELTS, reload: 0, reloadFull: 0.7, shots: 0, tags: 0,
    over: false, by: null, seconds: 0, events: [], rand: rng(seed), nextShirt: 1, doors: 0,
  };
}

/** Places along the door, spread out so name badges do not cover each other. */
const doorX = (g: Game) => (((g.doors++ * 0.618034 + 0.3) % 1) - 0.5) * 13;

export function addRunner(g: Game, id: string, opts: { bot?: boolean; bonus?: number } = {}): Runner {
  const r: Runner = {
    id, bot: !!opts.bot, bonus: opts.bonus ?? 0, phase: 'door', hold: false,
    x: doorX(g), z: DOOR_Z, row: -1, prop: -1, tx: 0, tz: 0,
    timer: 0.2 + g.rand() * 0.8, dodging: 0, cuts: 0, hits: 0,
  };
  g.runners.push(r);
  return r;
}

export function removeRunner(g: Game, id: string): void {
  g.runners = g.runners.filter((r) => r.id !== id);
}

const standing = (g: Game, p: Prop) => p.kind !== 'card' || g.cardDown[p.id]! <= 0;

function aimNext(g: Game, r: Runner): void {
  const next = r.row + 1;
  const row = g.hall.props.filter((p) => p.row === next);
  if (!row.length) {
    r.row = next; r.prop = -1;
    r.tx = Math.max(-2.6, Math.min(2.6, r.x * 0.45)); r.tz = BELT_Z;
    return;
  }
  // Two nearest hiding places that are standing, one of them at random.
  const near = row
    .map((p) => ({ p, d: Math.abs(propX(p, g.time + 1.3) - r.x) + (standing(g, p) ? 0 : 9) }))
    .sort((a, b) => a.d - b.d);
  const pick = near[near.length > 1 && g.rand() < 0.38 ? 1 : 0]!.p;
  r.row = next; r.prop = pick.id;
  r.tx = (g.rand() - 0.5) * pick.hw; r.tz = pick.z + 0.75;
}

/** Guard clicks: throw a shirt so it passes through (x, y, z). Returns false while reloading. */
export function shoot(g: Game, x: number, y: number, z: number): boolean {
  if (g.over || g.reload > 0) return false;
  const dx = x - MUZZLE.x, dz = z - MUZZLE.z, d = Math.hypot(dx, dz) || 0.01;
  const t = d / SHIRT_SPEED;
  g.shirts.push({
    id: g.nextShirt, x: MUZZLE.x, y: MUZZLE.y, z: MUZZLE.z,
    vx: dx / t, vz: dz / t, vy: (y - MUZZLE.y) / t + 0.5 * SHIRT_G * t, age: 0,
  });
  g.reloadFull = reloadFor(g.runners.length);
  g.reload = g.reloadFull;
  g.shots++;
  g.events.push({ t: 'shot', id: g.nextShirt++ });
  return true;
}

export function exposed(g: Game, r: Runner): boolean {
  return r.phase === 'run' || r.phase === 'duck'
    || (r.phase === 'hidden' && r.prop >= 0 && !standing(g, g.hall.props[r.prop]!));
}

export const speedOf = (g: Game, r: Runner) => RUN_SPEED * (1 + r.bonus) * paceFor(g.runners.length, g.time);
export const heightOf = (r: Runner) => (r.phase === 'run' ? STAND_H : DUCK_H);

function stepRunner(g: Game, r: Runner): void {
  if (r.dodging > 0) r.dodging -= DT;
  switch (r.phase) {
    case 'door':
      r.timer -= DT;
      if (r.hold && r.timer <= 0) { aimNext(g, r); r.phase = 'run'; }
      return;
    case 'down':
    case 'through':
      r.timer -= DT;
      if (r.phase === 'down') r.z = Math.min(DOOR_Z, r.z + DT * 2.2);
      if (r.timer <= 0) {
        r.phase = 'door'; r.row = -1; r.prop = -1;
        r.x = doorX(g); r.z = DOOR_Z; r.timer = 0.9;
      }
      return;
    case 'hidden': {
      const p = g.hall.props[r.prop]!;
      r.x = propX(p, g.time) + r.tx; // ride along behind a cart
      if (r.hold) { aimNext(g, r); r.phase = 'run'; }
      return;
    }
    case 'run':
    case 'duck': {
      const p = r.prop >= 0 ? g.hall.props[r.prop]! : null;
      const gx = p ? propX(p, g.time) + r.tx : r.tx;
      const dx = gx - r.x, dz = r.tz - r.z, d = Math.hypot(dx, dz);
      if (!r.hold) {
        // Letting go close to cover finishes the step into it. Anywhere else it is a duck.
        if (p && d < 0.9) { r.phase = 'hidden'; r.z = r.tz; r.x = gx; } else if (r.phase === 'run') { r.phase = 'duck'; r.timer = 0; }
        else r.timer += DT;
        return;
      }
      if (r.phase === 'duck') { r.phase = 'run'; }
      const step = speedOf(g, r) * DT;
      if (d <= step) {
        r.x = gx; r.z = r.tz;
        if (p) { r.phase = 'hidden'; } else through(g, r);
        return;
      }
      r.x = Math.max(-HALL_HW, Math.min(HALL_HW, r.x + (dx / d) * step));
      r.z += (dz / d) * step;
    }
  }
}

function through(g: Game, r: Runner): void {
  if (g.over) return;
  g.belts--; r.cuts++;
  g.events.push({ t: 'belt', runner: r.id, left: g.belts });
  r.phase = 'through'; r.timer = 1.6;
  if (g.belts <= 0) finish(g, r.id);
}

function finish(g: Game, by: string | null): void {
  g.over = true; g.by = by; g.seconds = Math.min(ROUND_SECONDS, g.time);
  g.events.push({ t: 'end', by, seconds: g.seconds });
}

function stepShirt(g: Game, s: Shirt): boolean {
  const px = s.x, py = s.y, pz = s.z;
  s.vy -= SHIRT_G * DT;
  s.x += s.vx * DT; s.y += s.vy * DT; s.z += s.vz * DT;
  s.age += DT;
  // Things the shirt could meet on this step, nearest first.
  let best = 2, what: (() => void) | null = null;
  for (const p of g.hall.props) {
    if (!standing(g, p)) continue;
    const k = (p.z - pz) / (s.z - pz);
    if (k < 0 || k > 1 || k >= best) continue;
    const x = px + (s.x - px) * k, y = py + (s.y - py) * k;
    if (Math.abs(x - propX(p, g.time)) < p.hw + 0.06 && y < p.h && y > 0) {
      best = k;
      what = () => {
        if (p.kind === 'card') { g.cardDown[p.id] = CARD_DOWN_SECONDS; g.events.push({ t: 'card', prop: p.id }); }
        else g.events.push({ t: 'thud', prop: p.id, x, y, z: p.z });
      };
    }
  }
  for (const r of g.runners) {
    if (r.phase !== 'run' && r.phase !== 'duck' && r.phase !== 'hidden') continue;
    // Runner and shirt close in on each other within one tick, so look a little behind as well.
    const k = (r.z - pz) / (s.z - pz);
    if (k < -0.2 || k > 1 || k >= best) continue;
    const x = px + (s.x - px) * k, y = py + (s.y - py) * k, h = heightOf(r);
    const near = Math.abs(x - r.x);
    if (near < HIT_R && y > -0.15 && y < h + 0.22) {
      best = k;
      what = () => {
        r.hits++; g.tags++;
        g.events.push({ t: 'hit', runner: r.id, x: r.x, z: r.z, far: r.z });
        r.phase = 'down'; r.timer = downFor(g.runners.length); r.hold = r.bot ? false : r.hold;
      };
    } else if (r.phase === 'duck' && near < HIT_R && y < STAND_H + 0.2 && r.dodging <= 0) {
      r.dodging = 0.8; g.events.push({ t: 'dodge', runner: r.id });
    }
  }
  if (what) { what(); return false; }
  if (s.y <= 0) { g.events.push({ t: 'floor', x: s.x, z: s.z }); return false; }
  return s.age < 2;
}

/** One sixtieth of a second. Read and clear `events` after each call. */
export function step(g: Game): void {
  if (g.over) return;
  g.time += DT;
  if (g.reload > 0) g.reload = Math.max(0, g.reload - DT);
  for (let i = 0; i < g.cardDown.length; i++) if (g.cardDown[i]! > 0) g.cardDown[i]! -= DT;
  // Nobody can move for the first beat, so the guard sees the hall before the rush.
  if (g.time > GRACE_SECONDS) for (const r of g.runners) { stepRunner(g, r); if (g.over) return; }
  g.shirts = g.shirts.filter((s) => stepShirt(g, s));
  if (g.time >= ROUND_SECONDS) finish(g, null);
}
