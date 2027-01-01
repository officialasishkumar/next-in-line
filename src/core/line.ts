// The line itself: who is waiting, who plays, who is next, and the day's board.
// Plain data again. The big screen owns one Line and saves it between rounds.

import { FIELD_MAX, FIELD_MIN } from './sim.ts';

export interface Person {
  id: string;
  name: string;
  bot: boolean;
  online: boolean;
  /** Rounds waited since joining or since last on the spot. */
  waited: number;
  cuts: number;
  turns: number;
  lostAt: number;
}

export interface Score { name: string; seconds: number; tags: number; at: number }

export interface LineState {
  people: Person[];
  board: Score[];
  cutters: { name: string; cuts: number }[];
  rounds: number;
}

export const GONE_MS = 20_000;
export const NAME_MAX = 10;

/** Each round you wait makes you 6% faster, up to 30%, so turns even out. */
export const bonusFor = (p: Person) => Math.min(0.3, p.waited * 0.06);

const letters = new Intl.Segmenter(undefined, { granularity: 'grapheme' });
/** Cuts by what a person sees as a letter, so no accent or vowel sign is torn off. */
const cut = (s: string, n: number) => [...letters.segment(s)].slice(0, n).map((g) => g.segment).join('');

export function cleanName(raw: unknown): string {
  const s = String(raw ?? '').normalize('NFC').replace(/[^\p{L}\p{M}\p{N} ._-]/gu, '').replace(/\s+/g, ' ').trim().toUpperCase();
  return cut(s, NAME_MAX).trim();
}

export class Line {
  people = new Map<string, Person>();
  board: Score[] = [];
  cutters = new Map<string, number>();
  rounds = 0;
  private botNo = 0;

  static from(s: Partial<LineState> | null): Line {
    const l = new Line();
    if (!s) return l;
    for (const p of s.people ?? []) if (!p.bot) l.people.set(p.id, { ...p, online: false, lostAt: Date.now() });
    l.board = s.board ?? [];
    for (const c of s.cutters ?? []) l.cutters.set(c.name, c.cuts);
    l.rounds = s.rounds ?? 0;
    return l;
  }

  save(): LineState {
    return {
      people: [...this.people.values()].filter((p) => !p.bot),
      board: this.board, rounds: this.rounds,
      cutters: [...this.cutters].map(([name, cuts]) => ({ name, cuts })),
    };
  }

  humans(): Person[] { return [...this.people.values()].filter((p) => !p.bot && p.online); }
  bots(): Person[] { return [...this.people.values()].filter((p) => p.bot); }

  join(id: string, rawName: string): Person {
    const old = this.people.get(id);
    const base = cleanName(rawName) || 'PLAYER';
    if (old) { old.online = true; old.lostAt = 0; if (base !== 'PLAYER') old.name = this.free(base, id); return old; }
    const p: Person = { id, name: this.free(base, id), bot: false, online: true, waited: 0, cuts: 0, turns: 0, lostAt: 0 };
    this.people.set(id, p);
    return p;
  }

  /** Two people called SAM become SAM and SAM 2. */
  private free(name: string, id: string): string {
    const used = new Set([...this.people.values()].filter((p) => p.id !== id).map((p) => p.name));
    if (!used.has(name)) return name;
    for (let i = 2; ; i++) {
      const n = `${cut(name, NAME_MAX - 2).trim()} ${i}`;
      if (!used.has(n)) return n;
    }
  }

  lost(id: string, now: number): void {
    const p = this.people.get(id);
    if (p) { p.online = false; p.lostAt = now; }
  }

  leave(id: string): void { this.people.delete(id); }

  /** Forget phones that have been gone for a while. Returns who left. */
  sweep(now: number): string[] {
    const out: string[] = [];
    for (const p of this.people.values()) if (!p.bot && !p.online && now - p.lostAt > GONE_MS) { this.people.delete(p.id); out.push(p.id); }
    return out;
  }

  /** Who is in the hall this round: everyone who fits, longest wait first, then bots. */
  field(guard: string | null): Person[] {
    const people = this.humans().filter((p) => p.id !== guard).sort((a, b) => b.waited - a.waited).slice(0, FIELD_MAX);
    const want = Math.max(0, FIELD_MIN - people.length);
    const bots = this.bots();
    while (bots.length < want) {
      const id = `bot${++this.botNo}`;
      const b: Person = { id, name: 'BOT', bot: true, online: true, waited: 0, cuts: 0, turns: 0, lostAt: 0 };
      this.people.set(id, b); bots.push(b);
    }
    for (const b of bots.splice(want)) this.people.delete(b.id);
    return [...people, ...bots];
  }

  cut(id: string): void {
    const p = this.people.get(id);
    if (!p || p.bot) return;
    p.cuts++;
    this.cutters.set(p.name, (this.cutters.get(p.name) ?? 0) + 1);
  }

  /**
   * A round is over. Returns the place on the board (1 = best) and who is called to the spot.
   * `best` is every runner this round, closest to the spot first.
   */
  finish(o: { guard: string | null; name: string; human: boolean; seconds: number; tags: number; by: string | null; best: string[]; at: number }): { place: number; next: string | null } {
    this.rounds++;
    for (const p of this.humans()) if (p.id !== o.guard) p.waited++;
    const g = o.guard ? this.people.get(o.guard) : undefined;
    if (g) { g.waited = 0; g.turns++; }
    let place = 0;
    if (o.human) {
      const s: Score = { name: o.name, seconds: Math.floor(o.seconds * 10) / 10, tags: o.tags, at: o.at };
      this.board.push(s);
      this.board.sort((a, b) => b.seconds - a.seconds || b.tags - a.tags || a.at - b.at);
      place = this.board.indexOf(s) + 1;
      this.board.length = Math.min(this.board.length, 200);
    }
    return { place, next: this.nextUp(o.by, o.best, o.guard) };
  }

  /** The winner if they are a person, else the person who got closest, else whoever waited longest. */
  nextUp(by: string | null, best: string[], not: string | null): string | null {
    const ok = (id: string | null) => { const p = id && id !== not ? this.people.get(id) : undefined; return p && !p.bot && p.online ? p.id : null; };
    if (ok(by)) return by;
    for (const id of best) if (ok(id)) return id;
    return this.humans().filter((p) => p.id !== not).sort((a, b) => b.waited - a.waited)[0]?.id ?? null;
  }

  rename(score: Score, raw: string): void {
    const n = cleanName(raw);
    if (n) score.name = n;
  }
}
