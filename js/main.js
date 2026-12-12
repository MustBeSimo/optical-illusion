import { Field, ramp } from './noise.js';
import { MaskLayer, sources } from './masks.js';

{
  const $ = id => document.getElementById(id);
  const view = $('view'), ctx = view.getContext('2d'), screen = $('screen');

  const PALETTES = [
    { id: 'mono',  dark: '#000000', light: '#ffffff', figDark: '#3a0a00', fig: '#ff4b2b' },
    { id: 'paper', dark: '#15110d', light: '#efe6d2', figDark: '#3a0a00', fig: '#ff4b2b' },
    { id: 'ember', dark: '#1c0600', light: '#ff6a3d', figDark: '#2a2200', fig: '#ffe14d' },
    { id: 'ice',   dark: '#031a22', light: '#8be9ff', figDark: '#3a0016', fig: '#ff2e7e' },
  ];

  /* ---------- state, remembered per viewer ---------- */

  const KEY = 'vanishing-bird-v1';
  const DEFAULTS = {
    src: 'bird', motion: 'opposite', axis: 'v', speed: 40, cell: 3,
    grain: 'binary', pal: 'mono', text: 'HELLO', brush: 5, thr: 110, inv: false,
  };
  // Saved settings are untrusted input: keep only known keys with valid values.
  const ALLOWED = {
    src: ['bird', 'text', 'sketch'], motion: ['opposite', 'still', 'twinkle'], axis: ['v', 'h'],
    grain: ['binary', 'grey'], pal: PALETTES.map(p => p.id),
  };
  const RANGES = { speed: [4, 140], cell: [1, 10], brush: [2, 15], thr: [10, 245] };
  function clean(raw) {
    const out = {};
    if (!raw || typeof raw !== 'object') return out;
    for (const [k, list] of Object.entries(ALLOWED)) if (list.includes(raw[k])) out[k] = raw[k];
    for (const [k, [lo, hi]] of Object.entries(RANGES)) {
      if (Number.isFinite(raw[k])) out[k] = Math.min(hi, Math.max(lo, Math.round(raw[k])));
    }
    if (typeof raw.text === 'string') out.text = raw.text.slice(0, 40);
    if (typeof raw.inv === 'boolean') out.inv = raw.inv;
    return out;
  }
  const load = () => { try { return clean(JSON.parse(localStorage.getItem(KEY))); } catch { return {}; } };
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(state)); } catch {} };
  const state = { ...DEFAULTS, ...load() }; // an upload never survives a reload

  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
  let playing = !reduced, reveal = false;

  /* ---------- engine ---------- */

  const field = new Field(state.grain);
  const layer = new MaskLayer();
  let W = 0, H = 0, img = null, px = null, lut, figLut;
  let mask = new Uint8Array(1), carry = { x: 0, y: 0 };
  let t = 0, dirty = true, needs = true;

  function fit() {
    const r = screen.getBoundingClientRect();
    const w = Math.max(40, Math.round(r.width / state.cell));
    const h = Math.max(25, Math.round(r.height / state.cell));
    if (w === W && h === H) return;
    W = view.width = w; H = view.height = h;
    img = ctx.createImageData(W, H);
    px = new Uint32Array(img.data.buffer);
    layer.resize(W, H);
    dirty = needs = true;
  }

  function palette() {
    const p = PALETTES.find(p => p.id === state.pal) || PALETTES[0];
    lut = ramp(p.dark, p.light);
    figLut = ramp(p.figDark, p.fig);
    needs = true;
  }

  function updateMask() {
    const s = sources[state.src];
    if (!s.live && !dirty) return;
    carry = s.draw(layer, t);
    mask = s.read(layer);
    dirty = false;
  }

  function frame(dt) {
    if (!px) return;
    if (dt) {
      t += dt;
      field.step(dt, state.motion, state.axis, state.speed);
    }
    updateMask();
    field.paint(px, mask, W, H, carry, lut, reveal ? figLut : lut);
    ctx.putImageData(img, 0, 0);
  }

  let last = 0;
  function loop(now) {
    const dt = last ? Math.min(0.05, (now - last) / 1000) : 0;
    last = now;
    if (playing) frame(dt);
    else if (needs) frame(0);
    needs = false;
    requestAnimationFrame(loop);
  }

  /* ---------- play / pause ---------- */

  function setPlaying(on) {
    playing = on;
    $('play').textContent = on ? 'Pause' : 'Play';
    $('step').disabled = on;
    $('chip').hidden = on;
    const v = sources.media.el;
    if (v?.tagName === 'VIDEO' && state.src === 'media') on ? v.play().catch(() => {}) : v.pause();
    needs = true;
  }

  function step() {
    if (playing) return;
    const v = sources.media.el;
    if (v?.tagName === 'VIDEO' && state.src === 'media') v.currentTime += 1 / 30;
    frame(1 / 30);
  }

  /* ---------- controls ---------- */

  const outputs = {
    speed: v => v,
    cell: v => `${v} px`,
    brush: v => `${v}%`,
    thr: v => v,
  };

  function showOptions() {
    document.querySelectorAll('.opt').forEach(o => { o.hidden = o.dataset.for !== state.src; });
    screen.classList.toggle('drawing', state.src === 'sketch');
    $('axisSeg').style.opacity = state.motion === 'twinkle' ? 0.4 : 1;
    const v = sources.media.el;
    if (v?.tagName === 'VIDEO') state.src === 'media' && playing ? v.play().catch(() => {}) : v.pause();
  }

  function apply(name) {
    if (name === 'src') {
      if (state.src === 'sketch' && sources.sketch.empty()) seedSketch();
      showOptions();
    }
    if (name === 'motion') showOptions();
    if (name === 'grain') field.setGrain(state.grain);
    if (name === 'pal') palette();
    if (name === 'cell') fit();
    if (name === 'brush') sources.sketch.brush = state.brush / 100;
    if (name === 'thr') sources.media.threshold = state.thr;
    if (name === 'inv') sources.media.invert = state.inv;
    dirty = needs = true;
    save();
  }

  document.querySelectorAll('input[type=radio]').forEach(r => {
    r.checked = String(state[r.name]) === r.value;
    r.addEventListener('change', () => { state[r.name] = r.value; apply(r.name); });
  });

  Object.keys(outputs).forEach(id => {
    const el = $(id), out = $(id + 'Out');
    el.value = state[id];
    out.textContent = outputs[id](state[id]);
    el.addEventListener('input', () => {
      state[id] = +el.value;
      out.textContent = outputs[id](state[id]);
      apply(id);
    });
  });

  const txt = $('txt');
  txt.value = state.text;
  sources.text.value = state.text;
  txt.addEventListener('input', () => { state.text = sources.text.value = txt.value; apply('text'); });

  $('inv').checked = state.inv;
  $('inv').addEventListener('change', e => { state.inv = e.target.checked; apply('inv'); });

  $('reveal').addEventListener('change', e => { reveal = e.target.checked; needs = true; });
  $('play').addEventListener('click', () => setPlaying(!playing));
  $('step').addEventListener('click', step);
  $('wipe').addEventListener('click', () => { sources.sketch.wipe(); dirty = needs = true; });

  $('file').addEventListener('change', e => {
    const file = e.target.files?.[0];
    if (!file) return;
    // Files never leave the browser; still, only decode real media of sane size.
    const MAX_MB = 500;
    if (!/^(image|video)\//.test(file.type) || file.type === 'image/svg+xml') {
      $('fileNote').textContent = 'Please choose an image (JPEG, PNG, WebP, GIF) or a video (MP4, WebM).';
      e.target.value = '';
      return;
    }
    if (file.size > MAX_MB * 1024 * 1024) {
      $('fileNote').textContent = `That file is over ${MAX_MB} MB. Try a shorter or smaller clip.`;
      e.target.value = '';
      return;
    }
    $('fileNote').textContent = 'Loading…';
    sources.media.load(file, el => {
      const isVideo = el?.tagName === 'VIDEO';
      $('fileNote').textContent = el
        ? `${file.name}: drag the threshold until the figure is a clean silhouette.`
        : 'That file could not be opened. Try a JPEG, PNG, MP4 or WebM.';
      $('sound').disabled = !isVideo;
      $('sound').checked = false;
      if (isVideo && !playing) el.pause();
      dirty = needs = true;
    });
  });

  $('sound').addEventListener('change', e => {
    const v = sources.media.el;
    if (v?.tagName !== 'VIDEO') return;
    v.muted = !e.target.checked;
    if (playing) v.play().catch(() => {});
  });

  // Palette swatches, built from data.
  // Palette swatches, built with DOM calls (no innerHTML, no inline styles: CSP-safe).
  for (const p of PALETTES) {
    const label = document.createElement('label'), r = document.createElement('input');
    const dot = document.createElement('span');
    label.title = p.id;
    Object.assign(r, { type: 'radio', name: 'pal', value: p.id, checked: p.id === state.pal });
    r.setAttribute('aria-label', `${p.id} palette`);
    r.addEventListener('change', () => { state.pal = r.value; apply('pal'); });
    dot.style.background = `linear-gradient(135deg,${p.dark} 50%,${p.light} 50%)`;
    label.append(r, dot);
    $('pals').append(label);
  }

  /* ---------- drawing on the screen ---------- */

  function seedSketch() {
    const sk = sources.sketch, ring = 48;
    sk.brush = 0.06;
    for (let i = 0; i <= ring; i++) {
      const a = (i / ring) * Math.PI * 2;
      sk.stroke(0.5 + Math.cos(a) * 0.19, 0.5 + Math.sin(a) * 0.3, i === 0);
    }
    sk.end();
    [[0.43, 0.42], [0.57, 0.42]].forEach(([u, v]) => { sk.stroke(u, v, true); sk.end(); });
    for (let i = 0; i <= 20; i++) {
      const a = Math.PI * (0.2 + (i / 20) * 0.6);
      sk.stroke(0.5 + Math.cos(a) * 0.1, 0.5 + Math.sin(a) * 0.15, i === 0);
    }
    sk.end();
    sk.brush = state.brush / 100;
  }

  let pen = false;
  const uv = e => {
    const r = screen.getBoundingClientRect();
    return [(e.clientX - r.left) / r.width, (e.clientY - r.top) / r.height];
  };
  screen.addEventListener('pointerdown', e => {
    if (state.src !== 'sketch') return;
    pen = true;
    screen.setPointerCapture(e.pointerId);
    sources.sketch.stroke(...uv(e), true);
    dirty = needs = true;
  });
  screen.addEventListener('pointermove', e => {
    if (!pen) return;
    sources.sketch.stroke(...uv(e), false);
    dirty = needs = true;
  });
  const lift = () => { pen = false; sources.sketch.end(); };
  screen.addEventListener('pointerup', lift);
  screen.addEventListener('pointercancel', lift);

  /* ---------- keyboard ---------- */

  addEventListener('keydown', e => {
    if (e.target.matches('input[type=text]') || e.metaKey || e.ctrlKey || e.altKey) return;
    if (e.code === 'Space' && !e.target.matches('button')) { e.preventDefault(); setPlaying(!playing); }
    else if (e.key === 'ArrowRight' && !e.target.matches('input')) { e.preventDefault(); step(); }
    else if (e.key === 'r' || e.key === 'R') { $('reveal').click(); }
  });

  /* ---------- start ---------- */

  new ResizeObserver(fit).observe(screen);
  sources.sketch.brush = state.brush / 100;
  if (state.src === 'sketch') seedSketch();
  palette();
  fit();
  showOptions();
  setPlaying(playing);
  document.fonts?.load('900 100px "Archivo"').then(() => { dirty = needs = true; }).catch(() => {});
  requestAnimationFrame(loop);
}
