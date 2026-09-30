// Drives the real TerraVue app on a virtual clock and pipes every frame to ffmpeg.
import { chromium } from 'playwright';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const HERE = path.dirname(new URL(import.meta.url).pathname.slice(1));
const OUT = path.join(HERE, 'video.mp4');
const FPS = 30, W = 1536, H = 864;
const PREVIEW = process.argv.includes('--preview'); // stop after scene 01 for quick checks

const browser = await chromium.launch({
  channel: 'chromium', headless: true,
  args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist', '--hide-scrollbars'],
});
const ctx = await browser.newContext({ viewport: { width: W, height: H }, deviceScaleFactor: 1.25 });
await ctx.addInitScript({ path: path.join(HERE, 'clock.js') });
const page = await ctx.newPage();
page.on('pageerror', (e) => console.log('pageerror:', e.message));
page.on('console', (m) => m.type() === 'error' && console.log('console:', m.text()));
await page.goto('http://localhost:5199/', { waitUntil: 'networkidle' });
await page.evaluate(() => document.fonts.ready);
await page.addScriptTag({ path: path.join(HERE, 'overlay.js') });
const cdp = await ctx.newCDPSession(page);

// Let the app boot (thumbnails, sample preview) off-camera.
for (let i = 0; i < 12; i++) await page.evaluate(() => window.__vt.advance(1000 / 30));
await page.evaluate(() => document.fonts.ready);

const ff = spawn('ffmpeg', ['-y', '-loglevel', 'error', '-f', 'image2pipe', '-framerate', String(FPS), '-c:v', 'mjpeg', '-i', '-',
  '-c:v', 'libx264', '-preset', 'slow', '-crf', '15', '-pix_fmt', 'yuv420p', '-r', String(FPS), OUT], { stdio: ['pipe', 'inherit', 'inherit'] });

let frame = 0;
const events = [];
const T = () => frame / FPS;
const S = { rate: 1, x: W * 0.74, y: H * 1.04, on: false, press: 0, follow: false, duoI: null };

async function tick() {
  const n = Math.max(1, Math.ceil(S.rate - 0.001));
  const st = await page.evaluate(async ({ vms, n, x, y, on, press, follow, duoI }) => {
    for (let i = 0; i < n; i++) await window.__vt.advance(vms / n);
    window.__cursor(x, y, on, press);
    if (duoI !== null) window.__duoDraw(duoI);
    const $ = (s) => document.querySelector(s);
    const kStage = $('#kStage')?.textContent, kN = $('#kStageN')?.textContent || '';
    if (follow) {
      const m = kN.match(/Stage (\d+) of (\d+)/);
      if (kStage === 'Completed') window.__cap('Pipeline', 'DSM ready', 'all 8 stages complete');
      else if (m && +m[1] > 0) window.__cap(`Stage ${m[1]} / ${m[2]}`, kStage);
    }
    const v = window.__tv?.viewer;
    return { kStage, openDisabled: $('#openViewer').disabled, fly: !!v?.fly, hz: window.__tv?.hazards?.state };
  }, { vms: (1000 / FPS) * S.rate, n, x: S.x, y: S.y, on: S.on, press: S.press, follow: S.follow, duoI: S.duoI });
  const { data } = await cdp.send('Page.captureScreenshot', { format: 'jpeg', quality: 95, clip: { x: 0, y: 0, width: W, height: H, scale: 1.25 } });
  const buf = Buffer.from(data, 'base64');
  if (!ff.stdin.write(buf)) await new Promise((r) => ff.stdin.once('drain', r));
  frame++;
  if (frame % 150 === 0) console.log(`t=${T().toFixed(1)}s`);
  return st;
}
const hold = async (sec) => { for (let i = 0, n = Math.round(sec * FPS); i < n; i++) await tick(); };
const until = async (fn, max = 60) => { for (let i = 0; i < max * FPS; i++) if (fn(await tick())) return; console.log('until: timeout'); };
const ease = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);

async function center(sel, dx = 0, dy = 0) {
  const r = await page.evaluate((s) => { const b = document.querySelector(s).getBoundingClientRect(); return [b.x, b.y, b.width, b.height]; }, sel);
  return { x: r[0] + r[2] / 2 + dx, y: r[1] + r[3] / 2 + dy };
}
async function moveTo(target, dur = 0.6) {
  const p = typeof target === 'string' ? await center(target) : target;
  const x0 = S.x, y0 = S.y, n = Math.max(1, Math.round(dur * FPS));
  S.on = true;
  for (let i = 1; i <= n; i++) {
    const k = ease(i / n);
    S.x = x0 + (p.x - x0) * k;
    S.y = y0 + (p.y - y0) * k - Math.sin(Math.PI * k) * 18; // slight arc
    await page.mouse.move(S.x, S.y);
    await tick();
  }
}
async function click() {
  S.press = 1;
  await tick();
  await page.mouse.down();
  await page.mouse.up();
  await page.evaluate(({ x, y }) => window.__ripple(x, y), S);
  events.push({ t: T(), type: 'click' });
  await tick();
  S.press = 0;
  await tick();
}
const moveClick = async (target, dur) => { await moveTo(target, dur); await click(); };
const cap = (lbl, txt, sub = '') => page.evaluate(([a, b, c]) => window.__cap(a, b, c), [lbl, txt, sub]);
const parkMouse = async () => { S.on = false; await page.mouse.move(640, 26); };
const bleed = async (from, to, dur) => {
  const n = Math.round(dur * FPS);
  for (let i = 1; i <= n; i++) { await page.evaluate((k) => window.__bleed(k), from + (to - from) * (i / n)); await tick(); }
};

/* ===================================== INTRO ===================================== */
const profileSvg = await page.evaluate(() => window.__profileSvg());
await page.evaluate((svg) => {
  const c = document.getElementById('bCard');
  c.style.transition = 'none';
  window.__card('intro', true, { profileSvg: svg, delay: 200 });
  void c.offsetWidth;
  c.style.transition = '';
}, profileSvg);
events.push({ t: 0, type: 'intro' });
await hold(3.2);
await page.evaluate(() => window.__cardFadeContent());
await hold(0.55);
await page.evaluate(() => window.__card('intro', false));
events.push({ t: T(), type: 'dip' });
await page.evaluate(() => document.getElementById('page-ingest').scrollTo({ top: 250, behavior: 'smooth' }));
await hold(0.5);

/* ===================================== SCENE 01 ===================================== */
await page.evaluate(() => window.__capPos('top'));
await cap('Scene 01', 'Select the input image');
await hold(0.3);
await moveClick('#useSample', 1.0);
await hold(0.7);
await moveTo('[data-sample="valley"]', 0.6);
await hold(0.25);
await click();
await cap('Scene 01', 'scene_01.tif', 'Cartosat-3 MX · Upper Beas valley');
await hold(1.4);
console.log('MARK proc1', T().toFixed(1));
await moveClick('#processBtn', 0.7);
await parkMouse();
await cap('', '');
await page.evaluate(() => window.__capPos('bottom'));
S.rate = 1.0;
S.follow = true;
await until((s) => s.kStage === 'Completed', 40);
S.rate = 1;
await hold(1.3);
S.follow = false;
S.x = W * 0.62; S.y = H * 0.55;
console.log('MARK viewer1', T().toFixed(1));
await moveClick('#openViewer', 0.8);
await cap('3D viewer', 'Generated DSM → 3D terrain', 'scene_01.tif · 3.6 × 3.6 km');
await parkMouse();
await hold(2.6);

console.log('MARK fly1', T().toFixed(1));
// Fly-through, full-bleed
S.x = W * 0.55; S.y = H * 0.4;
await moveClick('.nav-item[data-nav="fly"]', 0.7);
await page.evaluate(() => { const f = window.__tv.viewer.fly; f.dur = 10000; f.start = performance.now(); f.pos.points.forEach((p) => (p.y += 26)); });
await parkMouse();
await cap('3D viewer', 'Fly-through', 'Upper Beas valley');
await bleed(0, 1, 1.0);
await hold(2.4);
await cap('', '');
await hold(3.0);
await page.evaluate(() => { const v = window.__tv.viewer; v.stopFly(); v.view('home'); });
await bleed(1, 0, 1.0);
await page.evaluate(() => window.__bleed(0));

console.log('MARK layers1', T().toFixed(1));
// Layers
S.x = W * 0.5; S.y = H * 0.3;
await moveClick('.nav-item[data-nav="rotate"]', 0.6);
const LAYERS = [
  ['slope', 'Slope', '0–60° from the DSM'],
  ['uncertainty', 'Uncertainty', 'per-pixel height σ'],
  ['contours', 'Contours', 'derived from the DSM'],
  ['satellite', 'Satellite drape', 'source image on the terrain'],
];
for (let i = 0; i < LAYERS.length; i++) {
  const [id, name, sub] = LAYERS[i];
  await moveClick(`.switch[data-layer="${id}"]`, i === 0 ? 0.5 : 0.4);
  await cap(`Layer ${i + 1} / ${LAYERS.length}`, name, sub);
  await hold(0.35);
  if (i > 0) await moveClick(`.switch[data-layer="${LAYERS[i - 1][0]}"]`, 0.3);
  await hold(i === LAYERS.length - 1 ? 0.95 : 0.75);
}

console.log('MARK sims1', T().toFixed(1));
// Hazard simulations
const SIMS = [
  ['flood', 'Flood', 'water-level rise', '#floodPlay', 3.2, 2.2],
  ['rain', 'Localized rainfall', 'storm cell · runoff routing', '#hzPlay', 6.5, 2.2],
  ['fire', 'Wildfire', 'fuel · wind · slope spread', '#hzPlay', 4, 2.2],
  ['landslide', 'Landslide', 'susceptibility · debris runout', '#hzPlay', 2.4, 2.5],
];
for (let i = 0; i < SIMS.length; i++) {
  const [id, name, sub, play, rate, dur] = SIMS[i];
  await moveClick('#hzBtn', i === 0 ? 0.6 : 0.35);
  if (i === 0) await cap('Hazard simulation', 'Choose a scenario');
  await hold(i === 0 ? 0.6 : 0.3);
  await moveClick(`[data-hz="${id}"]`, 0.35);
  await cap(`Simulation ${i + 1} / ${SIMS.length}`, name, sub);
  await moveClick(play, 0.35);
  await moveTo({ x: S.x + 30, y: S.y + 110 }, 0.5);
  S.rate = rate;
  await hold(dur - 0.5);
  S.rate = 1;
}
await cap('', '');

if (PREVIEW) { ff.stdin.end(); await new Promise((r) => ff.on('close', r)); await browser.close(); process.exit(0); }

console.log('MARK dip', T().toFixed(1));
/* ===================================== DIP → SCENE 02 ===================================== */
await page.evaluate(() => window.__card('section', true, { lbl: 'Scene 02', title: 'Barak valley forest, Assam', sub: 'scene_02.tif · Cartosat-3 MX · different terrain, same pipeline' }));
events.push({ t: T(), type: 'dip' });
S.on = false;
await hold(0.7);
// Under the card: pre-render scene 01 for the closing (satellite drape + flood +6 m), then reset.
const setState = async (sat, flood) => page.evaluate(({ sat, flood }) => {
  document.querySelector('[data-hz="flood"]').click();
  for (const id of ['slope', 'uncertainty', 'contours', 'satellite']) {
    const sw = document.querySelector(`.switch[data-layer="${id}"]`);
    const want = id === 'satellite' && sat;
    if ((sw.getAttribute('aria-checked') === 'true') !== want) sw.click();
  }
  const r = document.querySelector('#floodRange');
  r.value = flood;
  r.dispatchEvent(new Event('input'));
}, { sat, flood });
await setState(true, 6);
await page.evaluate(async () => { window.__duo.a = await window.__grab(130, 689, 470, 1000 / 30); });
await setState(false, 0);
await page.evaluate(() => { location.hash = '#ingest'; document.getElementById('page-ingest').scrollTop = 0; });
await hold(0.9);
await page.evaluate(() => window.__cardFadeContent());
await hold(0.5);
await page.evaluate(() => { window.__card('section', false); document.getElementById('page-ingest').scrollTo({ top: 250, behavior: 'smooth' }); });
await hold(0.45);

console.log('MARK s02', T().toFixed(1));
/* ===================================== SCENE 02 ===================================== */
S.x = W * 0.74; S.y = H * 1.04;
await page.evaluate(() => window.__capPos('top'));
await cap('Scene 02', 'Select the input image');
await moveClick('#useSample', 0.7);
await hold(0.35);
await moveTo('[data-sample="forest"]', 0.45);
await click();
await cap('Scene 02', 'scene_02.tif', 'Cartosat-3 MX · Barak valley forest');
await hold(1.0);
console.log('MARK proc2', T().toFixed(1));
await moveClick('#processBtn', 0.55);
await parkMouse();
await cap('', '');
await page.evaluate(() => window.__capPos('bottom'));
await cap('Time-lapse ×3', 'Processing · 8 stages');
S.rate = 3.2;
await until((s) => s.kStage !== 'Completed', 5);
await until((s) => s.kStage === 'Completed', 20);
S.rate = 1;
await cap('Pipeline', 'DSM ready', 'all 8 stages complete');
await hold(1.3);
S.x = W * 0.62; S.y = H * 0.55;
console.log('MARK viewer2', T().toFixed(1));
await moveTo('#openViewer', 0.55);
await click();
await cap('3D viewer', 'Barak valley forest', 'scene_02.tif · 54–385 m');
await parkMouse();
await hold(2.2);
S.x = W * 0.55; S.y = H * 0.4;
await moveClick('.nav-item[data-nav="fly"]', 0.5);
if (!(await page.evaluate(() => !!window.__tv.viewer.fly))) {
  await page.screenshot({ path: 'stills/debug_fly.png' });
  console.log('fly missing', await page.evaluate(({ x, y }) => ({ hash: location.hash, data: !!window.__tv.data, el: document.elementFromPoint(x, y)?.className, active: document.querySelector('.nav-item.active')?.dataset.nav }), S));
  await page.evaluate(() => document.querySelector('.nav-item[data-nav="fly"]').click());
}
await page.evaluate(() => { const f = window.__tv.viewer.fly; f.dur = 6000; f.start = performance.now(); f.pos.points.forEach((p) => (p.y += 18)); });
await parkMouse();
await cap('3D viewer', 'Fly-through', 'along the river');
await bleed(0, 1, 0.8);
await hold(1.5);
await cap('', '');
await hold(0.8);
await page.evaluate(() => { const v = window.__tv.viewer; v.stopFly(); v.view('home'); });
await bleed(1, 0, 0.8);
await page.evaluate(() => window.__bleed(0));

S.x = W * 0.5; S.y = H * 0.3;
console.log('MARK layers2', T().toFixed(1));
await moveClick('.nav-item[data-nav="rotate"]', 0.45);
for (let i = 0; i < LAYERS.length; i++) {
  const [id, name] = LAYERS[i];
  await moveClick(`.switch[data-layer="${id}"]`, i === 0 ? 0.5 : 0.3);
  await cap(`Layer ${i + 1} / ${LAYERS.length}`, name);
  if (i > 0) await moveClick(`.switch[data-layer="${LAYERS[i - 1][0]}"]`, 0.22);
  await hold(0.45);
}
console.log('MARK sims2', T().toFixed(1));
const SIMS2 = [
  ['flood', '#floodPlay', 6],
  ['rain', '#hzPlay', 8],
  ['fire', '#hzPlay', 6],
  ['landslide', '#hzPlay', 5],
];
for (let i = 0; i < SIMS2.length; i++) {
  const [id, play, rate] = SIMS2[i];
  const [, name, sub] = SIMS.find((s) => s[0] === id);
  await moveClick('#hzBtn', 0.3);
  await hold(0.15);
  await moveClick(`[data-hz="${id}"]`, 0.25);
  await cap(`Simulation ${i + 1} / ${SIMS2.length}`, name, sub);
  await moveClick(play, 0.25);
  S.rate = rate;
  await moveTo({ x: S.x + 30, y: S.y + 110 }, 0.35);
  await hold(0.4);
  S.rate = 1;
}
await cap('', '');

console.log('MARK closing', T().toFixed(1));
/* ===================================== CLOSING ===================================== */
await page.evaluate(() => window.__card('duo', true, { delay: 1e9 }));
events.push({ t: T(), type: 'dip' });
S.on = false;
await hold(0.7);
await setState(true, 6);
await page.evaluate(async () => { window.__duo.b = await window.__grab(130, 689, 470, 1000 / 30); });
S.duoI = 0;
await page.evaluate(() => { window.__duoDraw(0); document.getElementById('bCard').classList.add('show'); });
for (let i = 0; i < 88; i++) { S.duoI = i; await tick(); }
await page.evaluate(() => window.__cardFadeContent());
for (let i = 88; i < 103; i++) { S.duoI = i; await tick(); }
S.duoI = null;
await page.evaluate(() => window.__card('outro', true, { delay: 80 }));
events.push({ t: T(), type: 'outro' });
await hold(2.4);

ff.stdin.end();
await new Promise((r) => ff.on('close', r));
fs.writeFileSync(path.join(HERE, 'events.json'), JSON.stringify({ duration: T(), events }, null, 1));
console.log('done, duration', T().toFixed(2), 's, frames', frame);
await browser.close();
