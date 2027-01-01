// Searches the fairness knobs so that a new guard holds ~22 s, an average one ~37 s and a
// good one ~52 s, whatever the size of the line. node tools/tune.ts [tries]
import { TUNE } from '../src/core/sim.ts';
import { play } from './balance.ts';
import { rng } from '../src/core/rng.ts';

const WANT = { new: 22, ok: 37, good: 52 } as const, SIZES = [8, 14, 24], R = rng(Number(process.argv[3] ?? 5));
const med = (a: number[]) => a.sort((x, y) => x - y)[a.length >> 1]!;
function cost(rounds: number, show = false): number {
  let c = 0;
  for (const g of ['new', 'ok', 'good'] as const) {
    const row = SIZES.map((n) => {
      const all = Array.from({ length: rounds }, (_, i) => play(['crates', 'cardboard', 'carts', 'dark'][i % 4]!, g, n, i * 7919 + n).seconds);
      const m = med(all), mean = all.reduce((a, b) => a + b, 0) / all.length;
      c += ((m + mean) / 2 - WANT[g]) ** 2;
      return m.toFixed(0).padStart(4);
    });
    if (show) console.log(g.padEnd(5), row.join(' '));
  }
  return c;
}
const keys = Object.keys(TUNE) as (keyof typeof TUNE)[];
const lim: Record<keyof typeof TUNE, [number, number]> = { pace8: [0.9, 1.5], pace24: [0.6, 1.2], reload8: [0.35, 1], reload24: [0.22, 0.6], down8: [1.2, 3.5], down24: [1.5, 5], rush: [0.3, 1] };
let best = cost(24), b = { ...TUNE };
for (let i = 0, n = Number(process.argv[2] ?? 120); i < n; i++) {
  const heat = 0.3 * (1 - i / n) + 0.04;
  for (const k of keys) if (R() < 0.45) TUNE[k] = Math.max(lim[k][0], Math.min(lim[k][1], b[k] + (R() - 0.5) * 2 * heat * (lim[k][1] - lim[k][0])));
  const c = cost(24);
  if (c < best) { best = c; b = { ...TUNE }; } else Object.assign(TUNE, b);
}
Object.assign(TUNE, b);
console.log('cost', cost(80, true).toFixed(0), JSON.stringify(b, (_, v) => typeof v === 'number' ? +v.toFixed(3) : v));
