// Page-side helpers for the capture: cursor, captions, title cards, full-bleed viewport, closing grab.
(() => {
  const css = `
  #bOverlay { position: fixed; inset: 0; pointer-events: none; z-index: 9990; font-family: Geist, system-ui, sans-serif; }
  #bCursor { position: absolute; left: 0; top: 0; width: 26px; height: 26px; transform-origin: 3px 2px; opacity: 0;
    transition: opacity 260ms ease; filter: drop-shadow(0 3px 6px rgba(0,0,0,.55)); z-index: 3; }
  #bCursor.on { opacity: 1; }
  #bCursor svg { width: 26px; height: 26px; display: block; }
  .bRipple { position: absolute; width: 34px; height: 34px; margin: -17px 0 0 -17px; border-radius: 50%;
    border: 1.5px solid rgba(61,220,151,.9); animation: bRip 520ms cubic-bezier(.23,1,.32,1) forwards; z-index: 2; }
  @keyframes bRip { from { transform: scale(.35); opacity: .9 } to { transform: scale(1.35); opacity: 0 } }

  #bCap { position: absolute; left: 50%; bottom: 64px; transform: translate(-50%, 10px); opacity: 0;
    display: flex; align-items: center; gap: 0; padding: 13px 22px 13px 18px; border-radius: 14px;
    background: rgba(13,13,16,.8); backdrop-filter: blur(16px) saturate(1.15); -webkit-backdrop-filter: blur(16px);
    border: 1px solid rgba(255,255,255,.11); box-shadow: 0 20px 60px rgba(0,0,0,.6), 0 1px 0 rgba(255,255,255,.05) inset;
    color: #ececef; white-space: nowrap; transition: opacity 300ms ease, transform 420ms cubic-bezier(.23,1,.32,1); }
  #bCap.on { opacity: 1; transform: translate(-50%, 0); }
  #bCap .lbl { font: 500 12.5px/1 'Geist Mono', monospace; letter-spacing: .1em; text-transform: uppercase; color: #3ddc97;
    padding-right: 16px; margin-right: 16px; border-right: 1px solid rgba(255,255,255,.14); display: flex; align-items: center; gap: 9px; }
  #bCap .lbl i { width: 7px; height: 7px; border-radius: 50%; background: #3ddc97; box-shadow: 0 0 10px #3ddc97; }
  #bCap .txt { font: 500 20px/1.2 Geist, sans-serif; letter-spacing: -.01em; }
  #bCap .sub { font: 400 15px/1.2 Geist, sans-serif; color: #8a8a94; margin-left: 12px; }
  #bCap.hidelbl .lbl { display: none; }
  #bCap.top { bottom: auto; top: 72px; }

  #bCard { position: absolute; inset: 0; background: #0c0c0e; opacity: 0; transition: opacity 650ms ease; display: grid; place-items: center; overflow: hidden; }
  #bCard.on { opacity: 1; }
  #bCard .glow { position: absolute; inset: -20%; background: radial-gradient(ellipse 50% 40% at 50% 46%, rgba(61,220,151,.07), transparent 70%); }
  #bCard .inner { position: relative; display: flex; flex-direction: column; align-items: center; text-align: center; }
  #bCard .fx { opacity: 0; transform: translateY(12px); transition: opacity 800ms ease, transform 1100ms cubic-bezier(.23,1,.32,1); }
  #bCard.show .fx { opacity: 1; transform: none; }
  #bCard.show .fx.d1 { transition-delay: 250ms; } #bCard.show .fx.d2 { transition-delay: 600ms; } #bCard.show .fx.d3 { transition-delay: 950ms; }
  .bLogo { display: flex; align-items: center; gap: 22px; }
  .bMark { width: 64px; height: 64px; border-radius: 16px; background: #ededed; display: grid; place-items: center; }
  .bMark svg { width: 42px; height: 42px; fill: #111113; }
  .bWord { font: 600 68px/1 Geist, sans-serif; letter-spacing: .2em; margin-right: -.2em; color: #f2f2f4; }
  .bTag { margin-top: 30px; font: 400 27px/1.3 Geist, sans-serif; color: #c4c4cc; letter-spacing: -.005em; }
  .bTag b { color: #3ddc97; font-weight: 500; }
  .bMeta { margin-top: 22px; font: 400 14px/1 'Geist Mono', monospace; letter-spacing: .14em; text-transform: uppercase; color: #7c7c86; }
  .bSecLbl { font: 500 14px/1 'Geist Mono', monospace; letter-spacing: .16em; text-transform: uppercase; color: #3ddc97; }
  .bSecTitle { margin-top: 18px; font: 500 46px/1.1 Geist, sans-serif; letter-spacing: -.02em; color: #f2f2f4; }
  .bSecSub { margin-top: 16px; font: 400 16px/1 'Geist Mono', monospace; color: #7c7c86; letter-spacing: .04em; }
  #bProfile { position: absolute; left: 0; right: 0; bottom: 0; height: 42%; width: 100%; }
  #bProfile path.l { fill: none; stroke: #3ddc97; stroke-width: 1.6; stroke-opacity: .75; stroke-dasharray: 3000; stroke-dashoffset: 3000;
    transition: stroke-dashoffset 3200ms cubic-bezier(.45,0,.2,1); }
  #bProfile path.f { opacity: 0; transition: opacity 1600ms ease 900ms; }
  #bCard.show #bProfile path.l { stroke-dashoffset: 0; }
  #bCard.show #bProfile path.f { opacity: 1; }
  #bProfile .grid line { stroke: rgba(255,255,255,.045); }

  .bDuo { display: grid; grid-template-columns: 1fr 1fr; gap: 22px; width: 1400px; }
  .bDuo figure { margin: 0; }
  .bDuo .pane { position: relative; border-radius: 14px; overflow: hidden; border: 1px solid rgba(255,255,255,.1); background: #0e0f11; aspect-ratio: 689 / 470; }
  .bDuo canvas { width: 100%; height: 100%; display: block; }
  .bDuo figcaption { display: flex; justify-content: space-between; align-items: baseline; margin-top: 14px; padding: 0 4px; }
  .bDuo figcaption strong { font: 500 18px/1 Geist, sans-serif; color: #ececef; }
  .bDuo figcaption span { font: 400 13px/1 'Geist Mono', monospace; color: #7c7c86; letter-spacing: .04em; }
  .bDuoHead { margin-bottom: 26px; }
  `;
  const style = document.createElement('style');
  style.textContent = css;
  document.head.appendChild(style);

  const root = document.createElement('div');
  root.id = 'bOverlay';
  root.innerHTML = `
    <div id="bCard"><div class="glow"></div><div class="inner" id="bCardInner"></div></div>
    <div id="bCap"><span class="lbl"><i></i><span id="bCapLbl"></span></span><span class="txt" id="bCapTxt"></span><span class="sub" id="bCapSub"></span></div>
    <div id="bCursor"><svg viewBox="0 0 26 26"><path d="M4 2.5 L4 21 L8.6 16.8 L11.8 23.6 L15 22.1 L11.9 15.5 L18.2 15.3 Z" fill="#fff" stroke="#111" stroke-width="1.3" stroke-linejoin="round"/></svg></div>`;
  document.body.appendChild(root);
  const $ = (s) => document.querySelector(s);

  /* ---------- cursor ---------- */
  window.__cursor = (x, y, on, press = 0) => {
    const c = $('#bCursor');
    c.classList.toggle('on', on);
    c.style.transform = `translate(${x - 3}px, ${y - 2}px) scale(${1 - press * 0.14})`;
  };
  window.__ripple = (x, y) => {
    const r = document.createElement('div');
    r.className = 'bRipple';
    r.style.left = `${x}px`; r.style.top = `${y}px`;
    root.appendChild(r);
    setTimeout(() => r.remove(), 700);
  };

  /* ---------- captions ---------- */
  let capKey = '', capTimer = null;
  window.__cap = (lbl, txt, sub = '') => {
    const key = `${lbl}|${txt}|${sub}`;
    if (key === capKey) return;
    const cap = $('#bCap');
    const wasOn = cap.classList.contains('on') && capKey !== '';
    capKey = key;
    clearTimeout(capTimer);
    const apply = () => {
      if (!txt) { cap.classList.remove('on'); return; }
      $('#bCapLbl').textContent = lbl;
      $('#bCapTxt').textContent = txt;
      $('#bCapSub').textContent = sub;
      cap.classList.toggle('hidelbl', !lbl);
      cap.classList.add('on');
    };
    if (wasOn) {
      // Same pill, swap content with a quick dip, so consecutive labels do not jump.
      if (txt) {
        const inner = [$('#bCapLbl'), $('#bCapTxt'), $('#bCapSub')];
        inner.forEach((e) => { e.style.transition = 'opacity 160ms ease'; e.style.opacity = 0; });
        capTimer = setTimeout(() => { apply(); inner.forEach((e) => (e.style.opacity = 1)); }, 170);
      } else cap.classList.remove('on');
    } else apply();
  };

  window.__capPos = (pos) => document.getElementById('bCap').classList.toggle('top', pos === 'top');

  /* ---------- title / section cards ---------- */
  const MARK = '<svg viewBox="0 0 32 32"><path d="M5 23l7-10 5 6 3-4 7 8z"/></svg>';
  window.__card = (kind, on, opts = {}) => {
    const card = $('#bCard'), inner = $('#bCardInner');
    if (on) {
      card.querySelector('#bProfile')?.remove();
      if (kind === 'intro') {
        inner.innerHTML = `
          <div class="bLogo fx"><div class="bMark">${MARK}</div><div class="bWord">TERRAVUE</div></div>
          <div class="bTag fx d1">Single satellite image <b>→</b> 3D terrain.</div>
          <div class="bMeta fx d2">Smart India Hackathon 2026 · ISRO · DepthWizard</div>`;
        card.insertAdjacentHTML('afterbegin', opts.profileSvg || '');
      } else if (kind === 'section') {
        inner.innerHTML = `
          <div class="bSecLbl fx">${opts.lbl}</div>
          <div class="bSecTitle fx d1">${opts.title}</div>
          <div class="bSecSub fx d2">${opts.sub}</div>`;
      } else if (kind === 'outro') {
        inner.innerHTML = `
          <div class="bLogo fx"><div class="bMark">${MARK}</div><div class="bWord">TERRAVUE</div></div>
          <div class="bTag fx d1">Single satellite image <b>→</b> 3D terrain.</div>
          <div class="bMeta fx d2" style="font-size:17px;color:#a4a4ae;margin-top:26px">Team SynapSixx · SIH 2026</div>`;
      } else if (kind === 'duo') {
        inner.innerHTML = `
          <div class="bDuoHead fx"><span class="bSecLbl">Same pipeline · two terrains</span></div>
          <div class="bDuo fx d1">
            <figure><div class="pane"><canvas id="duoA"></canvas></div><figcaption><strong>scene_01.tif</strong><span>Upper Beas valley · 217–1162 m</span></figcaption></figure>
            <figure><div class="pane"><canvas id="duoB"></canvas></div><figcaption><strong>scene_02.tif</strong><span>Barak valley forest · 54–385 m</span></figcaption></figure>
          </div>
          <div class="bMeta fx d2" style="margin-top:26px">Satellite drape · Flood +6 m</div>`;
      }
      card.classList.add('on');
      card.classList.remove('show');
      void card.offsetWidth;
      setTimeout(() => card.classList.add('show'), opts.delay ?? 120);
    } else {
      card.classList.remove('on');
    }
  };
  window.__cardFadeContent = () => $('#bCard').classList.remove('show');

  // Elevation cross-section of the real scene_01 DSM, for the intro card.
  window.__profileSvg = async () => {
    const m = await import('/src/terrainData.js');
    const d = m.generateTerrain();
    const W = 1536, H = 363, n = 220;
    const pts = [];
    for (let i = 0; i <= n; i++) {
      const u = 0.02 + (i / n) * 0.96;
      // Walk the same diagonal the app's profile tool uses.
      const pp = d.profilePath;
      const s = u * (pp.length - 1), k = Math.min(pp.length - 2, Math.floor(s)), f = s - k;
      const uu = pp[k][0] + (pp[k + 1][0] - pp[k][0]) * f, vv = pp[k][1] + (pp[k + 1][1] - pp[k][1]) * f;
      pts.push(m.sampleGrid(d.heights, uu, vv));
    }
    const lo = Math.min(...pts), hi = Math.max(...pts);
    const xy = pts.map((e, i) => [(i / n) * W, H - 20 - ((e - lo) / (hi - lo)) * (H * 0.72)]);
    const line = xy.map(([x, y], i) => `${i ? 'L' : 'M'}${x.toFixed(1)},${y.toFixed(1)}`).join('');
    let grid = '';
    for (let x = 0; x <= W; x += 96) grid += `<line x1="${x}" y1="0" x2="${x}" y2="${H}"/>`;
    for (let y = H; y >= 0; y -= 60) grid += `<line x1="0" y1="${y}" x2="${W}" y2="${y}"/>`;
    return `<svg id="bProfile" viewBox="0 0 ${W} ${H}" preserveAspectRatio="none">
      <defs><linearGradient id="bpg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#3ddc97" stop-opacity=".10"/><stop offset="1" stop-color="#3ddc97" stop-opacity="0"/></linearGradient></defs>
      <g class="grid">${grid}</g>
      <path class="f" d="${line}L${W},${H}L0,${H}Z" fill="url(#bpg)"/>
      <path class="l" d="${line}"/></svg>`;
  };

  /* ---------- full-bleed viewport ---------- */
  let r0 = null;
  window.__bleed = (k) => {
    const vp = $('#viewport');
    if (k <= 0) {
      vp.removeAttribute('style');
      r0 = null;
    } else {
      if (!r0) r0 = vp.getBoundingClientRect();
      const W = innerWidth, H = innerHeight;
      const e = k < 0.5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2;
      const L = r0.left * (1 - e), T = r0.top * (1 - e);
      const Wd = r0.width + (W - r0.width) * e, Hd = r0.height + (H - r0.height) * e;
      Object.assign(vp.style, { position: 'fixed', left: `${L}px`, top: `${T}px`, width: `${Wd}px`, height: `${Hd}px`,
        zIndex: 80, borderRadius: `${12 * (1 - e)}px`, margin: 0 });
    }
  };

  // Keep the WebGL canvas sized to its container on the virtual clock (a resize clears the canvas).
  window.__preRender = () => {
    const v = window.__tv?.viewer;
    if (!v) return;
    if (!v.__guarded) {
      const orig = v.resize.bind(v);
      v.resize = () => {
        const w = v.container.clientWidth, h = v.container.clientHeight;
        if (w === v.width && h === v.height) return;
        orig();
      };
      v.__guarded = true;
    }
    v.resize();
  };

  /* ---------- closing: pre-render a slow orbit of the current scene ---------- */
  window.__grab = async (n, w, h, stepMs) => {
    const v = window.__tv.viewer;
    const vp = $('#viewport');
    Object.assign(vp.style, { position: 'fixed', left: '0px', top: '0px', width: `${w}px`, height: `${h}px`, zIndex: 1, borderRadius: 0 });
    v.resize();
    v.controls.autoRotate = false;
    v.stopFly();
    v.tween = null;
    const THREE_home = v.camera.position.clone();
    // Home view, slightly closer
    v.camera.position.set(-104, 98, 104);
    v.controls.target.set(0, 4, 0);
    v.controls.autoRotate = true;
    v.controls.autoRotateSpeed = 1.6;
    const frames = [];
    for (let i = 0; i < n; i++) {
      await window.__vt.advance(stepMs);
      frames.push(v.renderer.domElement.toDataURL('image/jpeg', 0.93));
    }
    v.controls.autoRotateSpeed = 0.6;
    v.controls.autoRotate = false;
    vp.removeAttribute('style');
    v.resize();
    const imgs = await Promise.all(frames.map(async (src) => { const im = new Image(); im.src = src; await im.decode(); return im; }));
    return imgs;
  };
  window.__duo = { a: null, b: null };
  window.__duoDraw = (i) => {
    for (const [id, arr] of [['duoA', window.__duo.a], ['duoB', window.__duo.b]]) {
      const c = document.getElementById(id);
      if (!c || !arr) continue;
      const im = arr[Math.min(arr.length - 1, i)];
      if (c.width !== im.width) { c.width = im.width; c.height = im.height; }
      c.getContext('2d').drawImage(im, 0, 0);
    }
  };
})();
