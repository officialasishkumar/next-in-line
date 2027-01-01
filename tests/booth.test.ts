import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Booth, CALL_SECONDS } from '../src/core/booth.ts';
import { Line, cleanName } from '../src/core/line.ts';
import { GuardBot, GUARDS, RunnerBots } from '../src/core/bots.ts';
import { addRunner, DT, newGame, removeRunner, shoot, step, FIELD_MIN } from '../src/core/sim.ts';
import { rng } from '../src/core/rng.ts';

/** Runs a booth with people on phones for some rounds. People run like the bots do. */
function day(people: number, rounds: number, seed = 3) {
  const b = new Booth(new Line(), seed), r = rng(seed), minds = new RunnerBots(r), turns = new Map<string, number>();
  for (let i = 0; i < people; i++) { b.join(`phone-${i}`, `P${i}`); turns.set(`phone-${i}`, 0); minds.set(`phone-${i}`, i % 3 ? 'reload' : 'eager'); }
  let gb = new GuardBot(GUARDS.ok, r), last = b.stage;
  const end = b.line.rounds + rounds;
  for (let guard = 0; b.line.rounds < end && guard < 60 * 200 * rounds; guard++) {
    if (b.stage !== last) { last = b.stage; gb = new GuardBot(r() < 0.5 ? GUARDS.new : GUARDS.ok, r); }
    if (b.stage === 'called' && b.clock > 1) { turns.set(b.called!, turns.get(b.called!)! + 1); b.take(); }
    if (b.stage === 'play' || b.stage === 'open') {
      for (const q of b.game.runners) q.bot = true; // borrow the bots' hands for everyone
      minds.step(b.game, DT);
      for (const q of b.game.runners) q.bot = b.line.people.get(q.id)?.bot ?? true;
      if (b.stage === 'play') gb.step(b.game, DT);
    }
    b.tick(DT);
  }
  return { b, turns };
}

test('a full day runs without getting stuck, and the board keeps every round', () => {
  const { b, turns } = day(10, 60);
  assert.ok(b.line.rounds >= 60);
  assert.ok(b.line.board.length >= 55, `board ${b.line.board.length}`);
  const t = [...turns.values()];
  assert.ok(t.every((n) => n > 0), 'everyone in a line of ten plays: ' + t.join(' '));
});

test('a called person who does not come is skipped', () => {
  const b = new Booth(new Line(), 9);
  b.join('phone-a', 'Ana'); b.join('phone-b', 'Ben');
  b.take();
  const run = (s: number) => { for (let i = 0; i < s / DT; i++) b.tick(DT); };
  b.hold('phone-a', true);
  while (b.stage === 'play') b.tick(DT);
  while (b.stage !== 'called') b.tick(DT);
  const first = b.called;
  run(CALL_SECONDS + 0.5);
  assert.notEqual(b.called, first);
});

test('a booth with nobody on a phone goes back to the open spot', () => {
  const b = new Booth(new Line(), 4);
  b.take();
  while (b.stage === 'play') b.tick(DT);
  assert.equal(b.stage, 'replay');
  assert.ok(b.replayFrame());
  while (b.stage === 'replay') b.tick(DT);
  assert.equal(b.wantsName, true);
  b.nameScore('  zoë <b>  ');
  assert.equal(b.line.board[0]!.name, 'ZOË B');
  for (let i = 0; i < 60 * 30 && b.stage === 'card'; i++) b.tick(DT);
  assert.equal(b.stage, 'open');
});

test('bots make room for people, and the hall never has fewer than the minimum', () => {
  const b = new Booth(new Line(), 2);
  assert.equal(b.game.runners.length, FIELD_MIN);
  for (let i = 0; i < 3; i++) b.join('phone-' + i, 'P' + i);
  assert.equal(b.game.runners.length, FIELD_MIN);
  assert.equal(b.game.runners.filter((r) => r.bot).length, FIELD_MIN - 3);
});

test('a bot never takes the spot from a person', () => {
  const l = new Line();
  l.join('phone-a', 'Ana');
  assert.equal(l.nextUp('bot1', ['bot1', 'phone-a'], null), 'phone-a');
});

test('names are cleaned and made unique', () => {
  assert.equal(cleanName('<script>'), 'SCRIPT');
  assert.equal(cleanName('असीम'), 'असीम', 'vowel signs stay');
  const l = new Line();
  assert.equal(l.join('phone-a', 'Sam').name, 'SAM');
  assert.equal(l.join('phone-b', 'sam').name, 'SAM 2');
  assert.equal(l.join('phone-a', '').name, 'SAM');
});

test('a saved line comes back with its board, without bots', () => {
  const { b } = day(4, 6);
  const l = Line.from(JSON.parse(JSON.stringify(b.line.save())));
  assert.deepEqual(l.board, b.line.board);
  assert.equal(l.bots().length, 0);
  assert.equal(l.humans().length, 0, 'phones count as gone until they reconnect');
});

/** Nothing between the cannon and the runner. */
const bare = (g: ReturnType<typeof newGame>) => { g.hall = { ...g.hall, props: g.hall.props.map((p) => ({ ...p, h: 0 })) }; return g; };

test('letting go in the open ducks under a shirt aimed at the chest', () => {
  for (const hold of [true, false]) {
    const g = bare(newGame('crates', 1)), r = addRunner(g, 'a');
    Object.assign(r, { phase: 'run', hold, x: 1, z: 20, row: 0, prop: 5, tz: 5 });
    r.tx = 1 - g.hall.props[5]!.x;
    g.time = 2;
    shoot(g, 1, 1.1, 20);
    for (let i = 0; i < 40; i++) step(g);
    assert.equal(r.hits, hold ? 1 : 0);
  }
});

test('leaving mid-round is safe', () => {
  const g = newGame('carts', 1);
  for (let i = 0; i < 5; i++) addRunner(g, 'r' + i).hold = true;
  for (let i = 0; i < 200; i++) { step(g); if (i % 40 === 0) removeRunner(g, 'r' + i / 40); }
  assert.equal(g.runners.length, 0);
});

test('no shirt slips through a runner, whatever the timing', () => {
  for (let i = 0; i < 60; i++) {
    const g = bare(newGame('crates', 1)), r = addRunner(g, 'a');
    Object.assign(r, { phase: 'run', hold: true, x: 1, z: 20 + i * 0.03, row: 0, prop: 5, tx: 1 - g.hall.props[5]!.x, tz: 5 });
    g.time = 2;
    shoot(g, 1, 0.9, 19);
    for (let k = 0; k < 40; k++) step(g);
    assert.equal(r.hits, 1, `start ${i}`);
  }
});

test('a crowd that joins mid-round all gets in, up to the limit', () => {
  const b = new Booth(new Line(), 2);
  b.take();
  for (let i = 0; i < 40; i++) b.join('phone-' + i, 'P' + i);
  assert.equal(b.game.runners.length, 24);
  assert.equal(b.game.runners.filter((r) => r.bot).length, 0);
});
