// Bots fill the hall when the line is short, and guard the spot when nobody is on it.

import { BELT_Z, propX } from './halls.ts';
import { exposed, heightOf, MUZZLE, SHIRT_SPEED, shoot, speedOf, type Game, type Runner } from './sim.ts';
import type { Rng } from './rng.ts';

/** How a runner plays. 'reload' is the good habit: go while the cannon is empty. */
export type RunnerStyle = 'reload' | 'eager' | 'shy' | 'random';

interface Mind { style: RunnerStyle; wait: number; dodge: number; seen: number }

export class RunnerBots {
  private minds = new Map<string, Mind>();
  private readonly rand: Rng;
  constructor(rand: Rng) { this.rand = rand; }

  private mind(r: Runner): Mind {
    let m = this.minds.get(r.id);
    if (!m) {
      const k = this.rand();
      m = { style: k < 0.4 ? 'reload' : k < 0.7 ? 'eager' : 'shy', wait: 0.3 + this.rand(), dodge: 0, seen: -1 };
      this.minds.set(r.id, m);
    }
    return m;
  }

  set(id: string, style: RunnerStyle): void {
    this.minds.set(id, { style, wait: 0.3 + this.rand(), dodge: 0, seen: -1 });
  }

  step(g: Game, dt: number): void {
    for (const r of g.runners) if (r.bot) this.one(g, r, dt);
  }

  private one(g: Game, r: Runner, dt: number): void {
    const m = this.mind(r);
    if (m.dodge > 0) { m.dodge -= dt; r.hold = m.dodge <= 0; return; }
    if (r.phase === 'run') {
      r.hold = true;
      // Sometimes duck under a shirt that is coming.
      const s = g.shirts[g.shirts.length - 1];
      if (s && s.id !== m.seen && m.style !== 'eager' && r.z > 9) {
        m.seen = s.id;
        const k = (r.z - s.z) / s.vz;
        if (k > 0.2 && Math.abs(s.x + s.vx * k - r.x) < 0.8 && this.rand() < 0.22) { m.dodge = 0.5; r.hold = false; }
      }
      return;
    }
    if (r.phase !== 'hidden' && r.phase !== 'door' && r.phase !== 'duck') { r.hold = false; return; }
    m.wait -= dt;
    const empty = g.reload > g.reloadFull * 0.55;
    const uncovered = exposed(g, r);
    const go = m.style === 'random' ? this.rand() < dt * 1.2
      : m.style === 'reload' ? (m.wait <= 0 && empty) || m.wait < -2.6
      : m.wait <= 0;
    if (go || uncovered) {
      r.hold = true;
      m.wait = m.style === 'eager' ? 0.15 + this.rand() * 0.8 : m.style === 'shy' ? 0.9 + this.rand() * 2.2 : 0.4 + this.rand() * 1.1;
    } else r.hold = false;
  }
}

/** A guard with a person's limits: time to react, and a hand that is not exact. */
export interface GuardSkill { react: number; error: number; lead: number; pick: 'near' | 'any' }

export const GUARDS: Record<'new' | 'ok' | 'good', GuardSkill> = {
  new: { react: 0.62, error: 0.95, lead: 0.25, pick: 'any' },
  ok: { react: 0.4, error: 0.55, lead: 0.65, pick: 'near' },
  good: { react: 0.26, error: 0.3, lead: 0.95, pick: 'near' },
};

export class GuardBot {
  private target = '';
  private wait = 0;
  private skill: GuardSkill;
  private readonly rand: Rng;
  aim = { x: 0, y: 1, z: 15 };
  constructor(skill: GuardSkill, rand: Rng) { this.skill = skill; this.rand = rand; }

  private gauss(): number { return (this.rand() + this.rand() + this.rand() - 1.5) * 1.15; }

  step(g: Game, dt: number): void {
    const open = g.runners.filter((r) => exposed(g, r));
    let t = open.find((r) => r.id === this.target);
    if (!t) {
      if (!open.length) { this.target = ''; return; }
      const near = [...open].sort((a, b) => a.z - b.z);
      t = this.skill.pick === 'near' ? near[0]! : near[Math.floor(this.rand() * near.length)]!;
      this.target = t.id;
      this.wait = this.skill.react * (0.75 + this.rand() * 0.6);
    }
    this.wait -= dt;
    this.aim.x += (t.x - this.aim.x) * Math.min(1, dt * 9);
    this.aim.z += (t.z - this.aim.z) * Math.min(1, dt * 9);
    if (this.wait > 0 || g.reload > 0) return;
    const fly = Math.hypot(t.x - MUZZLE.x, t.z - MUZZLE.z) / SHIRT_SPEED;
    const p = t.prop >= 0 ? g.hall.props[t.prop]! : null;
    const gx = p ? propX(p, g.time) + t.tx : t.tx, gz = p ? t.tz : BELT_Z;
    const d = Math.hypot(gx - t.x, gz - t.z) || 1, v = t.phase === 'run' ? speedOf(g, t) * fly * this.skill.lead : 0;
    const far = 0.35 + t.z / 24;
    shoot(g,
      t.x + ((gx - t.x) / d) * Math.min(d, v) + this.gauss() * this.skill.error * far,
      heightOf(t) * 0.55 + this.gauss() * this.skill.error * far * 0.5,
      Math.max(1, t.z + ((gz - t.z) / d) * Math.min(d, v)));
    this.wait = this.skill.react * 0.6;
    if (this.rand() < 0.5) this.target = '';
  }
}
