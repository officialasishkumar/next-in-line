// A guard that plays through the real page: looks at who is running and clicks there with the mouse.
/** Plays until told to stop, or until the page is closed. */
export const robotGuard = (p, o) => guard(p, o).catch((e) => { if (!/closed/.test(String(e))) throw e; });
async function guard(p, { miss = 0.1, every = 120, until = () => false } = {}) {
  while (!(await until())) {
    const t = await p.evaluate(() => {
      const { booth: b, view: v } = window.nil; if (b.stage !== 'play') return null;
      const r = b.game.runners.filter((x) => x.phase === 'run').sort((a, c) => a.z - c.z)[0]; if (!r) return { wait: 1 };
      const prop = r.prop >= 0 ? b.game.hall.props[r.prop] : null, gx = (prop ? prop.x : 0) + r.tx, d = Math.hypot(gx - r.x, r.tz - r.z) || 1;
      const fly = (r.z + 1.2) / 46, s = 3.5 * 1.3 * (1 + b.game.time / 80) * fly, k = Math.min(1, s / d);
      const at = new v.look.constructor(r.x + (gx - r.x) * k, 0.8, r.z).project(v.camera);
      return { x: (at.x + 1) / 2 * innerWidth, y: (1 - at.y) / 2 * innerHeight, ready: b.game.reload <= 0 };
    });
    if (!t) return;
    if (!t.wait) { const e = () => (Math.random() - 0.5) * miss * 300; await p.mouse.move(t.x + e(), t.y + e() * 0.4, { steps: 3 }); if (t.ready) { await p.mouse.down(); await p.mouse.up(); } }
    await p.waitForTimeout(every * (0.6 + Math.random() * 0.8));
  }
}
/** A phone that runs when the cannon is likely to be empty. */
export async function robotPhone(p, until, r = Math.random) {
  while (!(await until())) {
    const v = await p.evaluate(() => document.body.dataset.view).catch(() => null); if (v === null) return;
    if (v === 'door' || v === 'hidden') { await p.waitForTimeout(200 + r() * 1100); await p.evaluate(() => window.nilPhone.hold(true)); }
    await p.waitForTimeout(90);
    const n = await p.evaluate(() => document.body.dataset.view).catch(() => null);
    if (n === 'hidden') await p.evaluate(() => window.nilPhone.hold(false));
  }
}
