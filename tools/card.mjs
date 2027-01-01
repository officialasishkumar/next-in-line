// Draws the share picture (public/card.jpg) from the real game: node tools/card.mjs [url]
import { launch, page } from './pw.mjs';
const b = await launch(), p = await page(b, (process.argv[2] ?? 'http://localhost:4399') + '/?seed=4', 1200, 630, false, 1);
await p.evaluate(() => {
  const { booth: b, view: v } = window.nil;
  ['MAYA', 'LEO', 'PRIYA', 'TOMAS', 'JUN', 'ZED', 'NADIA', 'OKA'].forEach((n, i) => b.join('card' + i, n));
  const g = b.game, at = [[-2.9, 3.2], [-0.75, 2.5], [1.55, 4.1], [3.6, 2.9], [-4.6, 6.4], [0.5, 7.2], [3, 8], [-2, 9.5]];
  g.runners.filter((r) => r.id.startsWith('card')).forEach((r, i) => Object.assign(r, { x: at[i][0], z: at[i][1], phase: 'run', timer: 0 }));
  g.runners.splice(0, g.runners.length, ...g.runners.filter((r) => r.id.startsWith('card')));
  g.time = 23; g.belts = 3; b.tick = () => {}; // hold the moment still
  const draw = v.draw.bind(v); v.aimCamera = function (s) { this.shot = s; this.camera.position.set(-2.3, 2.15, -3.9); this.camera.lookAt(0.35, 1.35, 7); this.camera.fov = 50; this.camera.updateProjectionMatrix(); };
  v.draw = (f, s, t, dt) => draw(f, 'attract', 1.3, dt);
});
await p.addStyleTag({ content: '#ui,#cross,#sound{display:none!important}' });
await p.waitForTimeout(1200); await p.screenshot({ path: process.argv[3] ?? 'public/card.jpg', type: 'jpeg', quality: 88 });
console.log(p.errs); await b.close();
