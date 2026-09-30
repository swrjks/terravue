import { chromium } from 'playwright';
import fs from 'node:fs';

const mode = process.argv[2] || 'gpu';
const args = mode === 'gpu'
  ? ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist', '--enable-unsafe-webgpu']
  : [];
const browser = await chromium.launch({ channel: 'chromium', headless: true, args });
const ctx = await browser.newContext({ viewport: { width: 1536, height: 864 }, deviceScaleFactor: 1.25 });
await ctx.addInitScript({ path: new URL('./clock.js', import.meta.url).pathname.slice(1) });
const page = await ctx.newPage();
page.on('console', (m) => m.type() === 'error' && console.log('console:', m.text()));
page.on('pageerror', (e) => console.log('pageerror:', e.message));
await page.goto('http://localhost:5199/?demo', { waitUntil: 'networkidle' });
await page.evaluate(() => document.fonts.ready);
const renderer = await page.evaluate(() => {
  const gl = document.querySelector('canvas').getContext('webgl2');
  const ext = gl.getExtension('WEBGL_debug_renderer_info');
  return ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : 'unknown';
});
console.log('renderer', renderer);
const cdp = await ctx.newCDPSession(page);
fs.mkdirSync('frames_test', { recursive: true });
const t0 = Date.now();
for (let i = 0; i < 90; i++) {
  await page.evaluate(() => window.__vt.advance(1000 / 30));
  const { data } = await cdp.send('Page.captureScreenshot', { format: 'jpeg', quality: 92, optimizeForSpeed: true });
  if (i % 15 === 0) fs.writeFileSync(`frames_test/${mode}_${i}.jpg`, Buffer.from(data, 'base64'));
}
console.log('ms/frame', (Date.now() - t0) / 90);
await browser.close();
