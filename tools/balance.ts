// Plays many rounds with bots and prints how long the spot is held.
// node tools/balance.ts [rounds] [hall ids, comma separated]
import { HALLS } from '../src/core/halls.ts';
import { GuardBot, GUARDS, RunnerBots } from '../src/core/bots.ts';
import { addRunner, DT, newGame, step } from '../src/core/sim.ts';
import { rng } from '../src/core/rng.ts';

const rounds = Number(process.argv[2] ?? 120);
const only = process.argv[3]?.split(',');
const q = (a: number[], p: number) => a.sort((x, y) => x - y)[Math.floor((a.length - 1) * p)]!;

export function play(hall: string, guard: keyof typeof GUARDS | 'idle' | 'random', n: number, seed: number) {
  const g = newGame(hall, seed), r = rng(seed ^ 0x9e37), bots = new RunnerBots(r);
  for (let i = 0; i < n; i++) addRunner(g, 'b' + i, { bot: true });
  const skill = guard === 'idle' ? null : guard === 'random' ? { react: 0.2, error: 7, lead: 0, pick: 'any' as const } : GUARDS[guard];
  const gb = skill && new GuardBot(skill, r);
  while (!g.over) { bots.step(g, DT); gb?.step(g, DT); step(g); g.events.length = 0; }
  return g;
}

if (process.argv[1]?.endsWith('balance.ts')) {
  console.log('median seconds held (10% to 90%), tags, accuracy');
  for (const hall of HALLS.filter((h) => !only || only.includes(h.id))) {
    console.log('\n' + hall.name);
    for (const guard of ['idle', 'random', 'new', 'ok', 'good'] as const) {
      const row = [8, 14, 24].map((n) => {
        const all = Array.from({ length: rounds }, (_, i) => play(hall.id, guard, n, i * 7919 + n));
        const s = all.map((g) => g.seconds), tags = q(all.map((g) => g.tags), 0.5);
        const acc = all.reduce((a, g) => a + g.tags, 0) / Math.max(1, all.reduce((a, g) => a + g.shots, 0));
        return `${n}: ${q(s, 0.5).toFixed(0)}s (${q(s, 0.1).toFixed(0)}-${q(s, 0.9).toFixed(0)}) ${tags}t ${(acc * 100).toFixed(0)}%`.padEnd(28);
      });
      console.log(guard.padEnd(7), row.join(''));
    }
  }
}
