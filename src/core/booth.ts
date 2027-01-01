// The booth's day: attract round, someone takes the spot, round, replay, card, next person.
// No drawing and no network, so the tests can run a whole day in a second.

import { GuardBot, GUARDS, RunnerBots } from './bots.ts';
import { HALLS } from './halls.ts';
import { bonusFor, Line, type Person, type Score } from './line.ts';
import { rng, type Rng } from './rng.ts';
import { addRunner, DT, newGame, removeRunner, shoot, step, type Game, type GameEvent, type Runner } from './sim.ts';

export type Stage = 'open' | 'called' | 'play' | 'replay' | 'card';

/** One drawn moment. The live game and the replay are both drawn from these. */
export interface Frame {
  time: number;
  hall: string;
  belts: number;
  runners: { id: string; x: number; z: number; phase: Runner['phase']; timer: number; prop: number }[];
  shirts: { id: number; x: number; y: number; z: number }[];
  carts: number;
  cardDown: number[];
  aim: { x: number; y: number; z: number };
  reload: number;
  events: GameEvent[];
}

export interface Result {
  guard: string;
  human: boolean;
  seconds: number;
  tags: number;
  shots: number;
  by: string | null;
  byName: string;
  place: number;
  score: Score | null;
}

export const CALL_SECONDS = 20;
export const CARD_SECONDS = 8;
export const NAME_SECONDS = 20;
const TAPE_SECONDS = 2.6;
export const REPLAY_SPEED = 0.42;

export function frameOf(g: Game, aim: Frame['aim'], events: GameEvent[]): Frame {
  return {
    time: g.time, hall: g.hall.id, belts: g.belts, carts: g.time,
    runners: g.runners.map((r) => ({ id: r.id, x: r.x, z: r.z, phase: r.phase, timer: r.timer, prop: r.prop })),
    shirts: g.shirts.map((s) => ({ id: s.id, x: s.x, y: s.y, z: s.z })),
    cardDown: [...g.cardDown], aim: { ...aim }, reload: g.reloadFull ? g.reload / g.reloadFull : 0, events,
  };
}

export class Booth {
  line: Line;
  stage: Stage = 'open';
  game: Game;
  /** The person on the spot. Null with human=true is a walk-up without a phone. */
  guard: string | null = null;
  guardHuman = false;
  called: string | null = null;
  clock = 0;
  result: Result | null = null;
  tape: Frame[] = [];
  aim = { x: 0, y: 1, z: 14 };
  events: GameEvent[] = [];
  onStage: (s: Stage) => void = () => {};
  /** Cuts with the last belt: true while the winner's side is being replayed. */
  private next: string | null = null;
  private bots: RunnerBots;
  private guardBot: GuardBot;
  private readonly rand: Rng;
  private acc = 0;
  private seed: number;
  private named = false;

  constructor(line: Line, seed = 1) {
    this.line = line; this.seed = seed; this.rand = rng(seed);
    this.bots = new RunnerBots(this.rand);
    this.guardBot = new GuardBot(GUARDS.ok, this.rand);
    this.game = this.fresh();
  }

  private go(s: Stage): void { this.stage = s; this.clock = 0; this.onStage(s); }

  private fresh(): Game {
    const g = newGame(HALLS[this.line.rounds % HALLS.length]!.id, ++this.seed * 2654435761);
    for (const p of this.line.field(this.guard ?? this.called)) addRunner(g, p.id, { bot: p.bot, bonus: p.bot ? 0 : bonusFor(p) });
    this.tape = [];
    return g;
  }

  person(id: string | null): Person | null { return (id && this.line.people.get(id)) || null; }
  get guardName(): string { return this.guardHuman ? this.person(this.guard)?.name ?? 'GUEST' : 'BOT'; }

  /** Someone at the laptop clicks. Starts a round whenever one is not already running. */
  take(): boolean {
    if (this.stage === 'play') return false;
    if (this.stage === 'replay') { if (this.clock < 0.8) return false; this.card(); return true; }
    if (this.stage === 'card') { if (this.clock < 0.8) return false; this.after(); return true; }
    this.guard = this.stage === 'called' ? this.called : null;
    this.called = null; this.guardHuman = true;
    this.game = this.fresh();
    this.go('play');
    return true;
  }

  shoot(x: number, y: number, z: number): boolean {
    if (this.stage !== 'play' || !this.guardHuman) return false;
    return shoot(this.game, x, y, z);
  }

  /** Staff: drop the called person, or end the round now. */
  skip(): void {
    if (this.stage === 'called') this.noShow();
    else if (this.stage === 'replay' || this.stage === 'card') this.after();
    else if (this.stage === 'play') { this.guard = null; this.guardHuman = false; this.open(); }
  }

  join(id: string, name: string): Person {
    const p = this.line.join(id, name);
    if (this.stage === 'open' || this.stage === 'play') {
      if (!this.game.runners.some((r) => r.id === id) && id !== this.guard && this.game.runners.length < 24) {
        // A new person takes a bot's place.
        const bot = this.game.runners.find((r) => r.bot);
        if (bot) { removeRunner(this.game, bot.id); this.line.people.delete(bot.id); }
        addRunner(this.game, id, { bonus: bonusFor(p) });
      }
    }
    return p;
  }

  hold(id: string, on: boolean): void {
    const r = this.game.runners.find((q) => q.id === id);
    if (r) r.hold = on;
  }

  lost(id: string, now: number): void { this.line.lost(id, now); this.hold(id, false); }

  leave(id: string): void {
    this.line.leave(id);
    removeRunner(this.game, id);
    if (this.called === id) this.noShow();
  }

  private open(): void { this.guard = null; this.called = null; this.guardHuman = false; this.game = this.fresh(); this.go('open'); }

  private call(id: string): void { this.guard = null; this.guardHuman = false; this.called = id; this.game = this.fresh(); this.go('called'); }

  private noShow(): void {
    const gone = this.called;
    const p = this.person(gone);
    if (p) p.waited = 0;
    const next = this.line.humans().filter((q) => q.id !== gone).sort((a, b) => b.waited - a.waited)[0];
    if (next && next.waited > 0) this.call(next.id); else this.open();
  }

  private over(): void {
    const g = this.game, human = this.guardHuman;
    const best = [...g.runners].sort((a, b) => b.cuts - a.cuts || a.z - b.z).map((r) => r.id);
    const byName = g.by ? this.person(g.by)?.name ?? 'BOT' : '';
    // The attract round does not count as a wait, or the bonus would mean nothing.
    const name = this.guardName;
    const { place, next } = human || (g.by && !this.person(g.by)?.bot)
      ? this.line.finish({ guard: this.guard, name, human, seconds: g.seconds, tags: g.tags, by: g.by, best, at: Date.now() })
      : { place: 0, next: null };
    this.next = next;
    const score = human ? this.line.board[place - 1] ?? null : null;
    this.result = { guard: name, human, seconds: g.seconds, tags: g.tags, shots: g.shots, by: g.by, byName, place, score };
    this.named = !!this.guard && !this.guard.startsWith('key-'); // the keyboard runner has no name yet
    if (!human && !next) { this.line.rounds++; this.open(); return; }
    this.go('replay');
  }

  /** True while the card waits for a walk-up to type a name. */
  get wantsName(): boolean { return this.stage === 'card' && !!this.result?.human && !this.named; }
  nameScore(raw: string): void { if (this.result?.score) { this.line.rename(this.result.score, raw); this.result.guard = this.result.score.name; } this.named = true; this.clock = Math.max(this.clock, CARD_SECONDS - 4); }

  private card(): void { if (!this.result?.human) { this.after(); return; } this.go('card'); }
  private after(): void {
    const n = this.next && this.person(this.next)?.online ? this.next : null;
    this.guard = null;
    if (n) this.call(n); else this.open();
  }

  /** Who the spot goes to after this card. */
  get upNext(): Person | null { return this.person(this.stage === 'called' ? this.called : this.next); }

  get replayLength(): number { return this.tape.length ? (this.tape[this.tape.length - 1]!.time - this.tape[0]!.time) / REPLAY_SPEED : 0; }

  /** The drawn moment of the replay, or null when it has run out. */
  replayFrame(): Frame | null {
    if (!this.tape.length) return null;
    const t = this.tape[0]!.time + this.clock * REPLAY_SPEED;
    return this.tape.find((f) => f.time >= t) ?? this.tape[this.tape.length - 1]!;
  }

  tick(dt: number): void {
    this.clock += dt;
    if (this.stage === 'called') { if (this.clock > CALL_SECONDS) this.noShow(); return; }
    if (this.stage === 'replay') { if (this.clock > this.replayLength + 2.2) this.card(); return; }
    if (this.stage === 'card') { if (this.clock > (this.wantsName ? NAME_SECONDS : CARD_SECONDS)) this.after(); return; }
    this.acc = Math.min(this.acc + dt, 0.25);
    while (this.acc >= DT) {
      this.acc -= DT;
      const g = this.game;
      this.bots.step(g, DT);
      if (!this.guardHuman) { this.guardBot.step(g, DT); this.aim = this.guardBot.aim; }
      step(g);
      const ev = g.events.splice(0);
      this.events.push(...ev);
      for (const e of ev) if (e.t === 'belt') this.line.cut(e.runner);
      this.tape.push(frameOf(g, this.aim, ev));
      if (this.tape.length > TAPE_SECONDS / DT) this.tape.shift();
      if (g.over) { this.acc = 0; this.over(); return; }
    }
  }
}
