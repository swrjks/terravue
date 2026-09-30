import { chromium } from 'playwright';
import fs from 'node:fs';
const [lift = 22, demo = '', dur = 9000] = process.argv.slice(2);
const browser = await chromium.launch({ channel: 'chromium', headless: true, args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] });
const ctx = await browser.newContext({ viewport: { width: 1536, height: 864 }, deviceScaleFactor: 0.625 });
await ctx.addInitScript({ path: 'clock.js' });
const page = await ctx.newPage();
await page.goto(`http://localhost:5199/?demo${demo ? '=' + demo : ''}`, { waitUntil: 'networkidle' });
await page.addScriptTag({ path: 'overlay.js' });
for (let i = 0; i < 100; i++) await page.evaluate(() => window.__vt.advance(33.3));
await page.evaluate(({ lift, dur }) => {
  document.querySelector('.nav-item[data-nav="fly"]').click();
  const f = window.__tv.viewer.fly;
  f.dur = dur;
  f.pos.points.forEach((p) => (p.y += lift));
  window.__bleed(1);
}, { lift: +lift, dur: +dur });
const n = Math.round(+dur / 33.3);
for (let i = 0; i < n; i++) {
  await page.evaluate(() => window.__vt.advance(33.3));
  if (i % Math.round(n / 6) === 0) fs.writeFileSync(`stills/fly_${demo || 'valley'}_${lift}_${i}.jpg`, await page.screenshot({ type: 'jpeg', quality: 80 }));
}
await browser.close();
