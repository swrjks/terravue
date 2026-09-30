import { chromium } from 'playwright';
import fs from 'node:fs';
const browser = await chromium.launch({ channel: 'chromium', headless: true, args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] });
const ctx = await browser.newContext({ viewport: { width: 1536, height: 864 }, deviceScaleFactor: 1.25 });
const page = await ctx.newPage();
await page.goto('http://localhost:5199/?demo', { waitUntil: 'networkidle' });
await page.waitForTimeout(3000);
console.log('dpr', await page.evaluate(() => devicePixelRatio));
const cdp = await ctx.newCDPSession(page);
for (const [name, opts] of [['noopt', { optimizeForSpeed: false }], ['clip125', { clip: { x: 0, y: 0, width: 1536, height: 864, scale: 1.25 } }]]) {
  const t0=Date.now(); const { data } = await cdp.send('Page.captureScreenshot', { format: 'jpeg', quality: 95, ...opts }); console.log(name, Date.now()-t0);
  fs.writeFileSync(`stills/dpr_${name}.jpg`, Buffer.from(data, 'base64'));
}
fs.writeFileSync('stills/dpr_pw.jpg', await page.screenshot({ type: 'jpeg', quality: 95 }));
await browser.close();
